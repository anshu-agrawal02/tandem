// auth.routes.js
const router = require('express').Router();
const validate = require('../../middleware/validate');
const { registerSchema } = require('./auth.schema');
const controller = require('./auth.controller');

router.post('/register', validate(registerSchema), controller.register);

module.exports = router;