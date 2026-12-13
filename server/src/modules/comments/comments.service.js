const authorize = require('../boards/authorize');
const cardsService = require('../cards/cards.service');
const repo = require('./comments.repository');

const toPublic = (c) => ({
  id: c._id,
  cardId: c.cardId,
  authorId: c.authorId._id,
  authorName: c.authorId.name,
  text: c.text,
  createdAt: c.createdAt,
});

async function listComments(userId, cardId) {
  const card = await cardsService.loadCard(cardId); // 404 if the card does not exist
  await authorize(userId, card.boardId, 'comment:read');
  return (await repo.listByCard(card._id)).map(toPublic);
}

async function addComment(userId, cardId, { text }) {
  const card = await cardsService.loadCard(cardId);
  await authorize(userId, card.boardId, 'comment:write');
  const comment = await repo.create({
    cardId: card._id,
    boardId: card.boardId,
    authorId: userId,
    text,
  });
  return toPublic(comment);
}

module.exports = { listComments, addComment };