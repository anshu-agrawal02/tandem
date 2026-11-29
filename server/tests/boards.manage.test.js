jest.setTimeout(20000);
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/modules/auth/user.model');
const RefreshToken = require('../src/modules/auth/refreshToken.model');
const Board = require('../src/modules/boards/board.model');
const BoardMember = require('../src/modules/boards/boardMember.model');
const { createUser, auth } = require('./helpers');

const API = '/api/v1/boards';
let asha, ravi, meera, dev, boardId;
const url = () => `${API}/${boardId}`;

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.init()));
  await Promise.all([User, RefreshToken, Board, BoardMember].map((M) => M.deleteMany({})));
  asha = await createUser('Asha'); // owner
  ravi = await createUser('Ravi'); // editor
  meera = await createUser('Meera'); // viewer
  dev = await createUser('Dev'); // outsider
});
afterAll(() => mongoose.disconnect());

beforeEach(async () => {
  await Promise.all([Board, BoardMember].map((M) => M.deleteMany({})));
  const res = await request(app).post(API).set(auth(asha.token)).send({ title: 'Team board' });
  boardId = res.body.data.board.id;
  const add = (email, role) =>
    request(app).post(`${url()}/members`).set(auth(asha.token)).send({ email, role });
  await add('ravi@example.com', 'editor');
  await add('meera@example.com', 'viewer');
});

describe('updating a board', () => {
  it('lets the owner rename and archive it', async () => {
    const res = await request(app).patch(url()).set(auth(asha.token)).send({ title: 'Renamed', archived: true });
    expect(res.status).toBe(200);
    expect(res.body.data.board).toMatchObject({ title: 'Renamed', archived: true });
    expect((await Board.findById(boardId)).archived).toBe(true);
  });

  it('rejects empty bodies and unknown fields (400)', async () => {
    const empty = await request(app).patch(url()).set(auth(asha.token)).send({});
    const extra = await request(app).patch(url()).set(auth(asha.token)).send({ ownerId: ravi.user.id });
    expect(empty.status).toBe(400);
    expect(extra.status).toBe(400);
  });
});

describe('permissions', () => {
  it('forbids non-owners from updating or deleting (403)', async () => {
    const patch = await request(app).patch(url()).set(auth(ravi.token)).send({ title: 'Hacked' });
    const del = await request(app).delete(url()).set(auth(meera.token));
    expect(patch.status).toBe(403);
    expect(del.status).toBe(403);
  });

  it('hides the board from outsiders (404)', async () => {
    const patch = await request(app).patch(url()).set(auth(dev.token)).send({ title: 'x' });
    const del = await request(app).delete(url()).set(auth(dev.token));
    expect(patch.status).toBe(404);
    expect(del.status).toBe(404);
  });
});

describe('deleting a board', () => {
  it('removes the board and all its memberships', async () => {
    const del = await request(app).delete(url()).set(auth(asha.token));
    expect(del.status).toBe(204);
    expect(await Board.countDocuments({ _id: boardId })).toBe(0);
    expect(await BoardMember.countDocuments({ boardId })).toBe(0);
    const get = await request(app).get(url()).set(auth(ravi.token));
    expect(get.status).toBe(404);
  });
});