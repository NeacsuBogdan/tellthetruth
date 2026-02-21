import { LocationStatus, MediaKind } from '@prisma/client';
import { z } from 'zod';

export const listLocationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(60).optional(),
});

export const createLocationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  addressText: z.string().trim().min(5).max(300),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  category: z.string().trim().min(2).max(60),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  status: z.nativeEnum(LocationStatus).optional(),
});

export const updateLocationSchema = createLocationSchema.partial().refine((payload) => {
  return Object.keys(payload).length > 0;
}, 'At least one field must be provided.');

export const claimLocationSchema = z.object({
  locationPublicId: z.string().trim().min(3).max(160),
});

export const uploadMediaBodySchema = z.object({
  kind: z.nativeEnum(MediaKind).default(MediaKind.GALLERY),
});

export type ListLocationsQuery = z.infer<typeof listLocationsQuerySchema>;
export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type ClaimLocationInput = z.infer<typeof claimLocationSchema>;
export type UploadMediaBodyInput = z.infer<typeof uploadMediaBodySchema>;
