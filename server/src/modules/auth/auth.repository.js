const User = require('./user.model');

exports.create = (data) => User.create(data);
exports.findByEmail = (email) => User.findOne({ email });
