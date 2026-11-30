const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const { updateColumnSchema } = require('./columns.schema');
const controller = require('./columns.controller');
const cardsController = require('../cards/cards.controller');
const { createCardSchema } = require('../cards/cards.schema');


router.use(requireAuth);
router.post('/:id/cards', validate(createCardSchema), cardsController.create);
router.patch('/:id', validate(updateColumnSchema), controller.update);
router.delete('/:id', controller.remove);


module.exports = router;