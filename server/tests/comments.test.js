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
const Comment = require('../src/modules/comments/comment.model');
const { createUser, auth } = require('./helpers');

const API = '/api/v1';
const MODELS = [User, RefreshToken, Board, BoardMember, Column, Card, Comment];
let asha, ravi, meera, dev, boardId, todoId, doingId, card;

const comment = (token, cardId, text) =>
  request(app).post(`${API}/cards/${cardId}/comments`).set(auth(token)).send({ text });
const comments = (token, cardId) =>
  request(app).get(`${API}/cards/${cardId}/comments`).set(auth(token));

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
  await Promise.all([Board, BoardMember, Column, Card, Comment].map((M) => M.deleteMany({})));
  boardId = (await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'Team board' })).body.data.board.id;
  const add = (email, role) =>
    request(app).post(`${API}/boards/${boardId}/members`).set(auth(asha.token)).send({ email, role });
  await add('ravi@example.com', 'editor');
  await add('meera@example.com', 'viewer');
  const col = async (title) =>
    (await request(app).post(`${API}/boards/${boardId}/columns`).set(auth(asha.token)).send({ title })).body.data.column.id;
  todoId = await col('To Do');
  doingId = await col('Doing');
  card = (await request(app).post(`${API}/columns/${todoId}/cards`).set(auth(asha.token)).send({ title: 'Task' })).body.data.card;
});

describe('comments', () => {
  it('lets editors comment, returning the author and a timestamp', async () => {
    const res = await comment(ravi.token, card.id, 'Looks good');
    expect(res.status).toBe(201);
    expect(res.body.data.comment).toMatchObject({
      text: 'Looks good', authorId: ravi.user.id, authorName: 'Ravi', cardId: card.id,
    });
    expect(res.body.data.comment.createdAt).toBeDefined();
  });

  it('lists comments oldest first, including for viewers', async () => {
    await comment(asha.token, card.id, 'one');
    await comment(ravi.token, card.id, 'two');
    const res = await comments(meera.token, card.id);
    expect(res.status).toBe(200);
    expect(res.body.data.comments.map((c) => c.text)).toEqual(['one', 'two']);
    expect(res.body.data.comments.map((c) => c.authorName)).toEqual(['Asha', 'Ravi']);
  });

  it('blocks viewers from writing (403) and outsiders from everything (404)', async () => {
    expect((await comment(meera.token, card.id, 'hi')).status).toBe(403);
    expect((await comment(dev.token, card.id, 'hi')).status).toBe(404);
    expect((await comments(dev.token, card.id)).status).toBe(404);
  });

  it('validates the text (400)', async () => {
    expect((await comment(ravi.token, card.id, '')).status).toBe(400);
    expect((await comment(ravi.token, card.id, '   ')).status).toBe(400);
    expect((await comment(ravi.token, card.id, 'x'.repeat(2001))).status).toBe(400);
    const extra = await request(app)
      .post(`${API}/cards/${card.id}/comments`)
      .set(auth(ravi.token))
      .send({ text: 'hi', authorId: asha.user.id });
    expect(extra.status).toBe(400);
  });

  it('returns 404 for a card that does not exist', async () => {
    expect((await comments(asha.token, '0'.repeat(24))).status).toBe(404);
    expect((await comments(asha.token, 'nope')).status).toBe(404);
  });

  it('keeps comments when the card moves to another column', async () => {
    await comment(asha.token, card.id, 'stays');
    await request(app)
      .patch(`${API}/cards/${card.id}/move`)
      .set(auth(asha.token))
      .send({ version: 1, columnId: doingId, afterId: null });
    expect((await comments(asha.token, card.id)).body.data.comments).toHaveLength(1);
  });
});

describe('cascades', () => {
  it('deleting a card removes its comments', async () => {
    await comment(asha.token, card.id, 'bye');
    await request(app).delete(`${API}/cards/${card.id}`).set(auth(asha.token));
    expect(await Comment.countDocuments({ boardId })).toBe(0);
  });

  it('deleting a column with cards=delete removes their comments', async () => {
    await comment(asha.token, card.id, 'bye');
    const res = await request(app).delete(`${API}/columns/${todoId}?cards=delete`).set(auth(asha.token));
    expect(res.status).toBe(204);
    expect(await Comment.countDocuments({ boardId })).toBe(0);
  });

  it('deleting a board removes its comments', async () => {
    await comment(asha.token, card.id, 'bye');
    await request(app).delete(`${API}/boards/${boardId}`).set(auth(asha.token));
    expect(await Comment.countDocuments({ boardId })).toBe(0);
  });
});