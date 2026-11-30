const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const { createBoardSchema , updateBoardSchema } = require('./boards.schema');
const controller = require('./boards.controller');
const columnsController = require('../columns/columns.controller');
const { createColumnSchema } = require('../columns/columns.schema');

router.use(requireAuth);
router.use('/:id/members', require('./members.routes'));
router.post('/', validate(createBoardSchema), controller.create);
router.get('/', controller.list);
router.get('/:id', controller.get);
router.patch('/:id', validate(updateBoardSchema), controller.update);
router.delete('/:id', controller.remove);
router.post('/:id/columns', validate(createColumnSchema), columnsController.create);

module.exports = router;