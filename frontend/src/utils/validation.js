import { z } from 'zod';

export const messageSchema = z.object({
  content: z
    .string()
    .min(1, 'Message cannot be empty')
    .max(5000, 'Message is too long'),
});

export const profileSchema = z.object({
  firstName: z.string().max(40).regex(/^[a-zA-Z ]*$/, 'Use letters only').optional(),
  lastName: z.string().max(40).regex(/^[a-zA-Z ]*$/, 'Use letters only').optional(),
  bio: z
    .string()
    .max(30, 'Bio must be at most 30 characters')
    .regex(/^[a-zA-Z0-9 ]*$/, 'Bio can only contain letters, numbers, and spaces')
    .optional(),
});
