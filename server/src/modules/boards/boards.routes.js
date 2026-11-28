const router = require('express').Router();
const requireAuth = require('../../middleware/requireAuth');
const validate = require('../../middleware/validate');
const { createBoardSchema } = require('./boards.schema');
const controller = require('./boards.controller');

router.use(requireAuth);
router.use('/:id/members', require('./members.routes'));
router.post('/', validate(createBoardSchema), controller.create);
router.get('/', controller.list);
router.get('/:id', controller.get);

module.exports = router;