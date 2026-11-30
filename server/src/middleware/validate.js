const AppError = require('../utils/AppError');

function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request data', details);
  }
  return result.data;
}

const validate = (schema) => (req, res, next) => {
  try {
    req.body = parseOrThrow(schema, req.body); // cleaned data only
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = validate;
module.exports.parseOrThrow = parseOrThrow;