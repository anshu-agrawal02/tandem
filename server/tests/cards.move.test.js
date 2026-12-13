jest.setTimeout(30000);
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

const mk = async (columnId, title) =>
  (await request(app).post(`${API}/columns/${columnId}/cards`).set(auth(asha.token)).send({ title })).body.data.card;
const move = (token, id, body) =>
  request(app).patch(`${API}/cards/${id}/move`).set(auth(token)).send(body);
const patchCard = (token, id, body) =>
  request(app).patch(`${API}/cards/${id}`).set(auth(token)).send(body);
const getBoard = () => request(app).get(`${API}/boards/${boardId}`).set(auth(asha.token));
const cardsIn = (res, columnId) =>
  res.body.data.board.cards.filter((c) => c.columnId === columnId).map((c) => c.title);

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

describe('moving cards', () => {
  it('reorders within a column', async () => {
    const a = await mk(todoId, 'A');
    await mk(todoId, 'B');
    const c = await mk(todoId, 'C');
    const first = await move(asha.token, c.id, { version: 1, columnId: todoId, afterId: null });
    expect(first.status).toBe(200);
    expect(first.body.data.card).toMatchObject({ version: 2, columnId: todoId });
    expect(cardsIn(await getBoard(), todoId)).toEqual(['C', 'A', 'B']);
    await move(asha.token, c.id, { version: 2, columnId: todoId, afterId: a.id });
    expect(cardsIn(await getBoard(), todoId)).toEqual(['A', 'C', 'B']);
  });

  it('moves a card to another column at the chosen spot', async () => {
    const x = await mk(doingId, 'X');
    await mk(doingId, 'Y');
    const a = await mk(todoId, 'A');
    const res = await move(ravi.token, a.id, { version: 1, columnId: doingId, afterId: x.id });
    expect(res.status).toBe(200);
    const board = await getBoard();
    expect(cardsIn(board, doingId)).toEqual(['X', 'A', 'Y']);
    expect(cardsIn(board, todoId)).toEqual([]);
  });

  it('moves a card into an empty column', async () => {
    const a = await mk(todoId, 'A');
    const res = await move(asha.token, a.id, { version: 1, columnId: doingId, afterId: null });
    expect(res.status).toBe(200);
    expect(cardsIn(await getBoard(), doingId)).toEqual(['A']);
  });

  it('rejects bad targets without changing anything (400)', async () => {
    const a = await mk(todoId, 'A');
    const b = await mk(doingId, 'B');
    const other = (await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Other' })).body.data.board;
    const foreign = (await request(app).post(`${API}/boards/${other.id}/columns`).set(auth(asha.token)).send({ title: 'X' })).body.data.column;
    const base = { version: 1, columnId: todoId, afterId: null };
    expect((await move(asha.token, a.id, { ...base, columnId: foreign.id })).status).toBe(400); // another board
    expect((await move(asha.token, a.id, { ...base, afterId: a.id })).status).toBe(400); // after itself
    expect((await move(asha.token, a.id, { ...base, afterId: b.id })).status).toBe(400); // wrong column
    expect((await move(asha.token, a.id, { version: 1, columnId: todoId })).status).toBe(400); // afterId missing
    expect((await move(asha.token, a.id, { ...base, afterId: 'nope' })).status).toBe(400); // malformed
    expect((await Card.findById(a.id)).version).toBe(1);
  });

  it('requires editor rights (viewer 403, outsider 404)', async () => {
    const a = await mk(todoId, 'A');
    const body = { version: 1, columnId: doingId, afterId: null };
    expect((await move(meera.token, a.id, body)).status).toBe(403);
    expect((await move(dev.token, a.id, body)).status).toBe(404);
  });
});

describe('conflicts', () => {
  it('returns 409 with the latest card when the version is stale', async () => {
    const a = await mk(todoId, 'A');
    const won = await move(asha.token, a.id, { version: 1, columnId: doingId, afterId: null });
    expect(won.status).toBe(200);
    const stale = await move(ravi.token, a.id, { version: 1, columnId: todoId, afterId: null });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
    expect(stale.body.error.details.card).toMatchObject({ columnId: doingId, version: 2 });
    expect(String((await Card.findById(a.id)).columnId)).toBe(doingId);
  });

  it('conflicts with an edit to the same card', async () => {
    const a = await mk(todoId, 'A');
    await patchCard(asha.token, a.id, { version: 1, title: 'Renamed' });
    const res = await move(ravi.token, a.id, { version: 1, columnId: doingId, afterId: null });
    expect(res.status).toBe(409);
    expect(res.body.error.details.card.title).toBe('Renamed');
  });

  it('lets exactly one of 50 parallel moves win', async () => {
    const a = await mk(todoId, 'Race');
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, n) =>
        move(asha.token, a.id, { version: 1, columnId: n % 2 ? todoId : doingId, afterId: null })
      )
    );
    const winners = results.filter((r) => r.status === 200);
    const conflicts = results.filter((r) => r.status === 409 && r.body.error.code === 'VERSION_CONFLICT');
    expect(winners).toHaveLength(1);
    expect(conflicts).toHaveLength(49);
    const stored = await Card.findById(a.id);
    expect(stored.version).toBe(2);
    expect(String(stored.columnId)).toBe(winners[0].body.data.card.columnId);
  });

  it('keeps positions unique when different cards move to the same spot at once', async () => {
    const cards = [await mk(todoId, 'A'), await mk(todoId, 'B'), await mk(todoId, 'C')];
    const results = await Promise.all(
      cards.map((c) => move(asha.token, c.id, { version: 1, columnId: doingId, afterId: null }))
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const inDoing = (await getBoard()).body.data.board.cards.filter((c) => c.columnId === doingId);
    expect(inDoing).toHaveLength(3);
    expect(new Set(inDoing.map((c) => c.position)).size).toBe(3);
  });
});