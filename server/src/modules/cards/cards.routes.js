const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const { updateCardSchema } = require('./cards.schema');
const controller = require('./cards.controller');

router.use(requireAuth);
router.patch('/:id', validate(updateCardSchema), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;