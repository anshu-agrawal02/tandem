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
const { createUser, auth } = require('./helpers');

const API = '/api/v1';
const MODELS = [User, RefreshToken, Board, BoardMember, Column];
let asha, ravi, meera, dev, boardId;

const addColumn = (token, title, id = boardId) =>
  request(app).post(`${API}/boards/${id}/columns`).set(auth(token)).send({ title });
const getBoard = (token = asha.token) =>
  request(app).get(`${API}/boards/${boardId}`).set(auth(token));
const titles = (res) => res.body.data.board.columns.map((c) => c.title);
const patchColumn = (token, id, body) =>
  request(app).patch(`${API}/columns/${id}`).set(auth(token)).send(body);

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
  await Promise.all([Board, BoardMember, Column].map((M) => M.deleteMany({})));
  const res = await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Team board' });
  boardId = res.body.data.board.id;
  const add = (email, role) =>
    request(app).post(`${API}/boards/${boardId}/members`).set(auth(asha.token)).send({ email, role });
  await add('ravi@example.com', 'editor');
  await add('meera@example.com', 'viewer');
});

describe('creating columns', () => {
  it('appends columns in order and returns them with the board', async () => {
    const first = await addColumn(asha.token, 'To Do');
    await addColumn(asha.token, 'Doing');
    await addColumn(ravi.token, 'Done');
    expect(first.status).toBe(201);
    const board = await getBoard();
    expect(titles(board)).toEqual(['To Do', 'Doing', 'Done']);
    const positions = board.body.data.board.columns.map((c) => c.position);
    expect([...positions].sort()).toEqual(positions);
  });

  it('only editors and owners can create (viewer 403, outsider 404)', async () => {
    expect((await addColumn(meera.token, 'Nope')).status).toBe(403);
    expect((await addColumn(dev.token, 'Nope')).status).toBe(404);
  });

  it('validates the title (400)', async () => {
    expect((await addColumn(asha.token, '')).status).toBe(400);
  });

  it('survives simultaneous creates with unique positions', async () => {
    const results = await Promise.all(['A', 'B', 'C', 'D'].map((t) => addColumn(asha.token, t)));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    const columns = (await getBoard()).body.data.board.columns;
    expect(columns).toHaveLength(4);
    expect(new Set(columns.map((c) => c.position)).size).toBe(4);
  });
});

describe('updating columns', () => {
  it('renames without changing the position', async () => {
    const col = (await addColumn(asha.token, 'Todo')).body.data.column;
    const res = await patchColumn(ravi.token, col.id, { title: 'To Do' });
    expect(res.status).toBe(200);
    expect(res.body.data.column).toMatchObject({ title: 'To Do', position: col.position });
  });

  it('reorders: to the start, into the middle, and to the end', async () => {
    const ids = {};
    for (const t of ['A', 'B', 'C']) ids[t] = (await addColumn(asha.token, t)).body.data.column.id;

    expect((await patchColumn(asha.token, ids.C, { afterId: null })).status).toBe(200);
    expect(titles(await getBoard())).toEqual(['C', 'A', 'B']);

    await patchColumn(asha.token, ids.C, { afterId: ids.A });
    expect(titles(await getBoard())).toEqual(['A', 'C', 'B']);

    await patchColumn(asha.token, ids.A, { afterId: ids.B });
    expect(titles(await getBoard())).toEqual(['C', 'B', 'A']);
  });

  it('rejects a bad afterId (self, another board, malformed)', async () => {
    const a = (await addColumn(asha.token, 'A')).body.data.column;
    const other = (await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Other' })).body.data.board;
    const foreign = (await addColumn(asha.token, 'X', other.id)).body.data.column;
    expect((await patchColumn(asha.token, a.id, { afterId: a.id })).status).toBe(400);
    expect((await patchColumn(asha.token, a.id, { afterId: foreign.id })).status).toBe(400);
    expect((await patchColumn(asha.token, a.id, { afterId: 'nope' })).status).toBe(400);
  });
});

describe('deleting', () => {
  it('lets editors delete a column but not viewers', async () => {
    const col = (await addColumn(asha.token, 'Temp')).body.data.column;
    const asViewer = await request(app).delete(`${API}/columns/${col.id}`).set(auth(meera.token));
    const asEditor = await request(app).delete(`${API}/columns/${col.id}`).set(auth(ravi.token));
    expect(asViewer.status).toBe(403);
    expect(asEditor.status).toBe(204);
    expect(titles(await getBoard())).toEqual([]);
  });

  it('removes a board’s columns when the board is deleted', async () => {
    await addColumn(asha.token, 'A');
    await request(app).delete(`${API}/boards/${boardId}`).set(auth(asha.token));
    expect(await Column.countDocuments({ boardId })).toBe(0);
  });
});