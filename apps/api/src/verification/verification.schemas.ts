import { z } from 'zod';

export const createChallengeSchema = z.object({
  locationPublicId: z.string().trim().min(3).max(160),
});

export const issuePermitSchema = z.object({
  challengeId: z.string().trim().min(3),
  userLat: z.coerce.number().min(-90).max(90),
  userLng: z.coerce.number().min(-180).max(180),
  pin: z.string().trim().min(4).max(12).optional(),
});

export const updateVerificationSettingsSchema = z.object({
  pinModeEnabled: z.boolean(),
});

export const rotatePinSchema = z.object({
  pin: z
    .string()
    .trim()
    .min(4, 'PIN must have at least 4 digits')
    .max(12, 'PIN is too long')
    .regex(/^\d+$/, 'PIN must contain only digits')
    .optional(),
  rotateInHours: z.coerce.number().int().min(1).max(24 * 30).default(24 * 7),
});

export type CreateChallengeInput = z.infer<typeof createChallengeSchema>;
export type IssuePermitInput = z.infer<typeof issuePermitSchema>;
export type UpdateVerificationSettingsInput = z.infer<typeof updateVerificationSettingsSchema>;
export type RotatePinInput = z.infer<typeof rotatePinSchema>;
