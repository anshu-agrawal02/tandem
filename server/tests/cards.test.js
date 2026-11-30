jest.setTimeout(20000);
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/modules/auth/user.model');
const RefreshToken = require('../src/modules/auth/refreshToken.model');
const Board = require('../src/modules/boards/board.model');
const BoardMember = require('../src/modules/boards/boardMember.model');
const Column = require('../src/modules/columns/column.model');
const Card = require('../src/modules/cards/card.model');
const { createUser, auth } = require('./helpers');

const API = '/api/v1';
const MODELS = [User, RefreshToken, Board, BoardMember, Column, Card];
let asha, ravi, meera, dev, boardId, todoId, doingId;

const addCard = (token, columnId, body) =>
  request(app).post(`${API}/columns/${columnId}/cards`).set(auth(token)).send(body);
const patchCard = (token, id, body) =>
  request(app).patch(`${API}/cards/${id}`).set(auth(token)).send(body);
const getBoard = () => request(app).get(`${API}/boards/${boardId}`).set(auth(asha.token));
const deleteColumn = (token, id, query = '') =>
  request(app).delete(`${API}/columns/${id}${query}`).set(auth(token));
const seed = async () => {
  await addCard(asha.token, doingId, { title: 'D1' });
  await addCard(asha.token, todoId, { title: 'T1' });
  await addCard(asha.token, todoId, { title: 'T2' });
};

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all(MODELS.map((M) => M.init()));
  await Promise.all(MODELS.map((M) => M.deleteMany({})));
  asha = await createUser('Asha'); // owner
  ravi = await createUser('Ravi'); // editor
  meera = await createUser('Meera'); // viewer
  dev = await createUser('Dev'); // outsider
});
afterAll(() => mongoose.disconnect());

beforeEach(async () => {
  await Promise.all([Board, BoardMember, Column, Card].map((M) => M.deleteMany({})));
  const res = await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Team board' });
  boardId = res.body.data.board.id;
  const add = (email, role) =>
    request(app).post(`${API}/boards/${boardId}/members`).set(auth(asha.token)).send({ email, role });
  await add('ravi@example.com', 'editor');
  await add('meera@example.com', 'viewer');
  const col = async (title) =>
    (await request(app).post(`${API}/boards/${boardId}/columns`).set(auth(asha.token)).send({ title })).body.data.column.id;
  todoId = await col('To Do');
  doingId = await col('Doing');
});

describe('creating cards', () => {
  it('appends cards to the end of a column, starting at version 1', async () => {
    const first = await addCard(asha.token, todoId, { title: 'First' });
    await addCard(ravi.token, todoId, { title: 'Second' });
    expect(first.status).toBe(201);
    expect(first.body.data.card).toMatchObject({
      title: 'First', version: 1, labels: [], assigneeId: null, dueDate: null,
    });
    const cards = (await getBoard()).body.data.board.cards.filter((c) => c.columnId === todoId);
    expect(cards.map((c) => c.title)).toEqual(['First', 'Second']);
    expect(cards[0].position < cards[1].position).toBe(true);
  });

  it('only editors and owners can create (viewer 403, outsider 404)', async () => {
    expect((await addCard(meera.token, todoId, { title: 'Nope' })).status).toBe(403);
    expect((await addCard(dev.token, todoId, { title: 'Nope' })).status).toBe(404);
  });

  it('validates input (400)', async () => {
    expect((await addCard(asha.token, todoId, { title: '' })).status).toBe(400);
    expect((await addCard(asha.token, todoId, { title: 'x', version: 9 })).status).toBe(400);
    expect((await addCard(asha.token, todoId, { title: 'x', dueDate: 'not a date' })).status).toBe(400);
  });

  it('only allows board members as assignees (400)', async () => {
    const bad = await addCard(asha.token, todoId, { title: 'x', assigneeId: dev.user.id });
    const good = await addCard(asha.token, todoId, { title: 'y', assigneeId: ravi.user.id });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ASSIGNEE');
    expect(good.status).toBe(201);
  });

  it('survives simultaneous creates with unique positions', async () => {
    const results = await Promise.all(['A', 'B', 'C', 'D'].map((t) => addCard(asha.token, todoId, { title: t })));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    const cards = (await getBoard()).body.data.board.cards;
    expect(new Set(cards.map((c) => c.position)).size).toBe(4);
  });
});

describe('editing cards', () => {
  it('edits fields, bumps the version, and can clear assignee and due date', async () => {
    const card = (await addCard(asha.token, todoId, { title: 'Old' })).body.data.card;
    const res = await patchCard(ravi.token, card.id, {
      version: 1, title: 'New', labels: ['bug'], dueDate: '2026-12-31', assigneeId: ravi.user.id,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.card).toMatchObject({
      title: 'New', labels: ['bug'], version: 2, assigneeId: ravi.user.id,
      dueDate: new Date('2026-12-31').toISOString(),
    });
    const cleared = await patchCard(ravi.token, card.id, { version: 2, assigneeId: null, dueDate: null });
    expect(cleared.body.data.card).toMatchObject({ version: 3, assigneeId: null, dueDate: null });
  });

  it('returns 409 with the latest card when the version is stale', async () => {
    const card = (await addCard(asha.token, todoId, { title: 'Original' })).body.data.card;
    expect((await patchCard(asha.token, card.id, { version: 1, title: 'Asha edit' })).status).toBe(200);
    const stale = await patchCard(ravi.token, card.id, { version: 1, title: 'Ravi edit' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
    expect(stale.body.error.details.card).toMatchObject({ title: 'Asha edit', version: 2 });
    expect((await Card.findById(card.id)).title).toBe('Asha edit');
  });

  it('lets exactly one of several simultaneous edits win', async () => {
    const card = (await addCard(asha.token, todoId, { title: 'Race' })).body.data.card;
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => patchCard(asha.token, card.id, { version: 1, title: `Edit ${n}` }))
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect((await Card.findById(card.id)).version).toBe(2);
  });
});

describe('deleting cards', () => {
  it('lets editors delete a card but not viewers', async () => {
    const card = (await addCard(asha.token, todoId, { title: 'Temp' })).body.data.card;
    const asViewer = await request(app).delete(`${API}/cards/${card.id}`).set(auth(meera.token));
    const asEditor = await request(app).delete(`${API}/cards/${card.id}`).set(auth(ravi.token));
    expect(asViewer.status).toBe(403);
    expect(asEditor.status).toBe(204);
    expect(await Card.countDocuments({ boardId })).toBe(0);
  });
});

describe('deleting a column that has cards', () => {
  it('refuses until you choose what to do (409)', async () => {
    await seed();
    const res = await deleteColumn(asha.token, todoId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COLUMN_NOT_EMPTY');
    expect(res.body.error.details.cardCount).toBe(2);
  });

  it('moves the cards, keeping their order, when asked', async () => {
    await seed();
    const res = await deleteColumn(asha.token, todoId, `?cards=move&moveTo=${doingId}`);
    expect(res.status).toBe(204);
    const cards = (await getBoard()).body.data.board.cards;
    expect(cards.map((c) => c.title)).toEqual(['D1', 'T1', 'T2']);
    expect(cards.every((c) => c.columnId === doingId)).toBe(true);
    expect(cards.map((c) => c.version)).toEqual([1, 2, 2]);
  });

  it('deletes the cards when asked', async () => {
    await seed();
    const res = await deleteColumn(asha.token, todoId, '?cards=delete');
    expect(res.status).toBe(204);
    expect(await Card.countDocuments({ columnId: todoId })).toBe(0);
    expect((await getBoard()).body.data.board.cards).toHaveLength(1);
  });

  it('rejects bad choices without changing anything (400)', async () => {
    await seed();
    const other = (await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Other' })).body.data.board;
    const foreign = (await request(app).post(`${API}/boards/${other.id}/columns`).set(auth(asha.token)).send({ title: 'X' })).body.data.column;
    expect((await deleteColumn(asha.token, todoId, '?cards=move')).status).toBe(400);
    expect((await deleteColumn(asha.token, todoId, `?cards=move&moveTo=${todoId}`)).status).toBe(400);
    expect((await deleteColumn(asha.token, todoId, `?cards=move&moveTo=${foreign.id}`)).status).toBe(400);
    expect((await deleteColumn(asha.token, todoId, '?foo=1')).status).toBe(400);
    const board = (await getBoard()).body.data.board;
    expect(board.columns).toHaveLength(2);
    expect(board.cards).toHaveLength(3);
  });
});

describe('cascade', () => {
  it('deleting a board removes its cards', async () => {
    await seed();
    await request(app).delete(`${API}/boards/${boardId}`).set(auth(asha.token));
    expect(await Card.countDocuments({ boardId })).toBe(0);
  });
});