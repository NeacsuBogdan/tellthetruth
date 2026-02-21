import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(10, 'Password must have at least 10 characters'),
});

export type LoginInput = z.infer<typeof loginSchema>;
