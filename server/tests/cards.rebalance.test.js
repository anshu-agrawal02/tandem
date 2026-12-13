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
const cardsService = require('../src/modules/cards/cards.service');
const { createUser, auth } = require('./helpers');

const API = '/api/v1';
const MODELS = [User, RefreshToken, Board, BoardMember, Column, Card];
let asha, boardId, columnId, cards;

const getCards = async () =>
  (await request(app).get(`${API}/boards/${boardId}`).set(auth(asha.token))).body.data.board.cards;
const setPositions = async (positions) => {
  for (let i = 0; i < cards.length; i++) {
    await Card.updateOne({ _id: cards[i].id }, { $set: { position: positions[i] } });
  }
};

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all(MODELS.map((M) => M.init()));
  await Promise.all(MODELS.map((M) => M.deleteMany({})));
  asha = await createUser('Asha');
});
afterAll(() => mongoose.disconnect());

beforeEach(async () => {
  await Promise.all([Board, BoardMember, Column, Card].map((M) => M.deleteMany({})));
  boardId = (await request(app).post(`${API}/boards`).set(auth(asha.token)).send({ title: 'B' })).body.data.board.id;
  columnId = (await request(app).post(`${API}/boards/${boardId}/columns`).set(auth(asha.token)).send({ title: 'C' })).body.data.column.id;
  cards = [];
  for (const title of ['A', 'B', 'C', 'D']) {
    const res = await request(app).post(`${API}/columns/${columnId}/cards`).set(auth(asha.token)).send({ title });
    cards.push(res.body.data.card);
  }
});

describe('rebalancing', () => {
  it('rebalances a column when a move creates a very long key', async () => {
    const long = 'V'.repeat(30);
    await setPositions([`${long}1`, `${long}2`, `${long}3`, `${long}4`]);

    const res = await request(app)
      .patch(`${API}/cards/${cards[3].id}/move`)
      .set(auth(asha.token))
      .send({ version: 1, columnId, afterId: cards[0].id });
    expect(res.status).toBe(200);
    expect(res.body.data.card.position.length).toBeLessThanOrEqual(3); // response shows the new key

    const after = await getCards();
    expect(after.map((c) => c.title)).toEqual(['A', 'D', 'B', 'C']);
    expect(Math.max(...after.map((c) => c.position.length))).toBeLessThanOrEqual(3);
    expect(new Set(after.map((c) => c.position)).size).toBe(4);
    expect(after.map((c) => c.version)).toEqual([1, 2, 1, 1]); // only the moved card changed

    // and moving still works afterwards
    await request(app)
      .patch(`${API}/cards/${cards[2].id}/move`)
      .set(auth(asha.token))
      .send({ version: 1, columnId, afterId: null });
    expect((await getCards()).map((c) => c.title)).toEqual(['C', 'A', 'D', 'B']);
  });

  it('resolves chains where new keys equal other cards old keys', async () => {
    await setPositions(['O1', 'a1', 'm1', 'z1']);
    await cardsService.rebalanceColumn(boardId, columnId);
    const after = await getCards();
    expect(after.map((c) => c.title)).toEqual(['A', 'B', 'C', 'D']);
    expect(after.map((c) => c.position)).toEqual(['C1', 'O1', 'a1', 'm1']);
    expect(after.every((c) => c.version === 1)).toBe(true);
  });
});