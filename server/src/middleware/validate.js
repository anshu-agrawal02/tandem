const AppError = require('../utils/AppError');

const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request data', details));
  }
  req.body = result.data; // cleaned data only
  next();
};

module.exports = validate;