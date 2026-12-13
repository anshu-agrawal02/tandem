const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const {moveCardSchema , updateCardSchema } = require('./cards.schema');
const controller = require('./cards.controller');
const commentsController = require('../comments/comments.controller');
const { createCommentSchema } = require('../comments/comments.schema');

router.use(requireAuth);
router.get('/:id/comments', commentsController.list);
router.post('/:id/comments', validate(createCommentSchema), commentsController.create);
router.patch('/:id', validate(updateCardSchema), controller.update);
router.patch('/:id/move', validate(moveCardSchema), controller.move);
router.delete('/:id', controller.remove);

module.exports = router;