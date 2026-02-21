import { z } from 'zod';

export const recommendationsRequestSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  sessionId: z.string().trim().min(6).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
});

export type RecommendationsRequestInput = z.infer<typeof recommendationsRequestSchema>;
