const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const { updateColumnSchema } = require('./columns.schema');
const controller = require('./columns.controller');

router.use(requireAuth);
router.patch('/:id', validate(updateColumnSchema), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;