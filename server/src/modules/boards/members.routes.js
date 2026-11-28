const router = require('express').Router({ mergeParams: true });
const validate = require('../../middleware/validate');
const { inviteSchema, changeRoleSchema } = require('./boards.schema');
const controller = require('./members.controller');

router.get('/', controller.list);
router.post('/', validate(inviteSchema), controller.invite);
router.patch('/:userId', validate(changeRoleSchema), controller.changeRole);
router.delete('/:userId', controller.remove);

module.exports = router;