const { z } = require('zod');

const createBoardSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

module.exports = { createBoardSchema };