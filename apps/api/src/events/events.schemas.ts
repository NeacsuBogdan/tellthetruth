import { EventType } from '@prisma/client';
import { z } from 'zod';

export const captureEventSchema = z.object({
  eventType: z.nativeEnum(EventType),
  locationPublicId: z.string().trim().min(3),
  sessionId: z.string().trim().min(6).max(120).optional(),
  dedupeKey: z.string().trim().min(3).max(120).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type CaptureEventInput = z.infer<typeof captureEventSchema>;

