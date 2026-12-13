const { z } = require('zod');

const objectId = z.string().trim().toLowerCase().regex(/^[0-9a-f]{24}$/, 'Invalid id');
const title = z.string().trim().min(1).max(200);
const description = z.string().trim().max(5000);
const labels = z.array(z.string().trim().min(1).max(30)).max(10);
const dueDate = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date')
  .transform((s) => new Date(s));

const createCardSchema = z
  .object({
    title,
    description: description.optional(),
    labels: labels.optional(),
    assigneeId: objectId.nullable().optional(),
    dueDate: dueDate.nullable().optional(),
  })
  .strict();

const updateCardSchema = z
  .object({
    version: z.number().int().min(1),
    title: title.optional(),
    description: description.optional(),
    labels: labels.optional(),
    assigneeId: objectId.nullable().optional(),
    dueDate: dueDate.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, { message: 'Provide at least one field to change' });

const moveCardSchema = z
  .object({
    version: z.number().int().min(1),
    columnId: objectId,
    afterId: objectId.nullable(),
  })
  .strict();

module.exports = { createCardSchema, updateCardSchema, moveCardSchema };