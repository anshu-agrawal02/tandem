const { z } = require('zod');

const createCommentSchema = z.object({ text: z.string().trim().min(1).max(2000) }).strict();

module.exports = { createCommentSchema };