const { z } = require('zod');

const objectId = z.string().trim().toLowerCase().regex(/^[0-9a-f]{24}$/, 'Invalid id');
const title = z.string().trim().min(1).max(60);

const createColumnSchema = z.object({ title }).strict();

// afterId: an id = place after that column, null = move to the very start
const updateColumnSchema = z
  .object({ title: title.optional(), afterId: objectId.nullable().optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide title or afterId' });

const deleteColumnQuerySchema = z
  .object({
    cards: z.enum(['delete', 'move']).optional(),
    moveTo: objectId.optional(),
  })
  .strict()
  .refine((v) => v.cards !== 'move' || v.moveTo, { message: 'moveTo is required when cards=move' })
  .refine((v) => v.cards === 'move' || v.moveTo === undefined, {
    message: 'moveTo is only allowed with cards=move',
  });

module.exports = { createColumnSchema, updateColumnSchema, deleteColumnQuerySchema };
