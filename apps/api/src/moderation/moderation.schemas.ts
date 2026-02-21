import { ReportTargetType } from '@prisma/client';
import { z } from 'zod';

export const createReportSchema = z.object({
  targetType: z.nativeEnum(ReportTargetType),
  targetId: z.string().trim().min(3),
  reason: z.string().trim().min(12).max(500),
});

export const listModerationQueueQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  targetType: z.nativeEnum(ReportTargetType).optional(),
});

export const moderationActionBodySchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});
export const moderationActionOptionalBodySchema = moderationActionBodySchema.default({});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ListModerationQueueQuery = z.infer<typeof listModerationQueueQuerySchema>;
export type ModerationActionBody = z.infer<typeof moderationActionBodySchema>;

