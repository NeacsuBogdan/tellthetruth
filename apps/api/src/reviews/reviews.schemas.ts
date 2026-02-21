import { z } from 'zod';
import { validateReviewComment } from './review-comment.validator';

const reviewCommentSchema = z.string().trim().superRefine((comment, context) => {
  const result = validateReviewComment(comment);

  for (const error of result.errors) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: error,
    });
  }
});

export const createReviewSchema = z.object({
  permitId: z.string().trim().min(3),
  rating: z.coerce.number().int().min(1).max(5),
  tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  comment: reviewCommentSchema,
});

export const listLocationReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ListLocationReviewsQuery = z.infer<typeof listLocationReviewsQuerySchema>;
