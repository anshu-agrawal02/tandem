const { z } = require('zod');

const createBoardSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

const inviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    role: z.enum(['editor', 'viewer']),
  })
  .strict();

const changeRoleSchema = z.object({ role: z.enum(['editor', 'viewer']) }).strict();
const updateBoardSchema = z
  .object({
    title: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

module.exports = { createBoardSchema, inviteSchema, changeRoleSchema, updateBoardSchema };