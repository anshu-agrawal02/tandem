// auth.routes.js
const router = require('express').Router();
const validate = require('../../middleware/validate');
const controller = require('./auth.controller');
const { registerSchema, loginSchema } = require('./auth.schema');
const requireAuth = require('../../middleware/requireAuth');

router.post('/login', validate(loginSchema), controller.login);
router.post('/register', validate(registerSchema), controller.register);
router.post('/refresh', controller.refresh);
router.post('/logout', controller.logout);

router.get('/me', requireAuth, controller.me);

module.exports = router;