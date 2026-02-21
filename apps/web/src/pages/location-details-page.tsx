import { zodResolver } from '@hookform/resolvers/zod';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Flag, Heart, MessageSquareText } from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/api/client';
import { fireAndForgetEvent } from '@/api/events-service';
import { getLocationDetails } from '@/api/location-service';
import { createReport } from '@/api/moderation-service';
import { createReview, listLocationReviews } from '@/api/review-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PaginationControls } from '@/components/common/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/store/auth-store';
import { useVerificationStore } from '@/store/verification-store';

const REVIEWS_PAGE_SIZE = 5;
const FAVORITES_STORAGE_KEY = 'tellthetruth-favorite-locations';

const LocationMap = lazy(async () => {
  const module = await import('@/components/location/location-map');
  return { default: module.LocationMap };
});

const countWords = (value: string): number => {
  const words = value.match(/[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*/g);
  return words ? words.length : 0;
};

const parseTags = (value: string): string[] =>
  value
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0)
    .slice(0, 20);

const reviewFormSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  tagsCsv: z.string().trim().optional(),
  comment: z
    .string()
    .trim()
    .min(80, 'Comment must be at least 80 characters long.')
    .max(800, 'Comment must be at most 800 characters long.')
    .refine((comment) => countWords(comment) >= 12, {
      message: 'Comment must include at least 12 words.',
    }),
});

type ReviewFormValues = z.infer<typeof reviewFormSchema>;

function LocationDetailsSkeleton() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-3">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-3/4" />
        </CardContent>
      </Card>
      <Skeleton className="h-[340px] w-full" />
    </div>
  );
}

function ReviewsListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="space-y-2 rounded-md border border-border p-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
        </div>
      ))}
    </div>
  );
}

const validateReportReason = (reason: string): string | null => {
  if (reason.trim().length < 12) {
    return 'Please provide at least 12 characters explaining the report.';
  }

  return null;
};

export function LocationDetailsPage() {
  const params = useParams<{ publicId: string }>();
  const publicId = params.publicId ?? '';
  const [reviewsPage, setReviewsPage] = useState(1);
  const [isLocationReportOpen, setIsLocationReportOpen] = useState(false);
  const [locationReportReason, setLocationReportReason] = useState('');
  const [locationReportError, setLocationReportError] = useState<string | null>(null);
  const [activeReviewReportId, setActiveReviewReportId] = useState<string | null>(null);
  const [reviewReportReason, setReviewReportReason] = useState('');
  const [reviewReportError, setReviewReportError] = useState<string | null>(null);
  const [favoritePublicIds, setFavoritePublicIds] = useState<string[]>([]);
  const trackedViewPublicIdsRef = useRef<Set<string>>(new Set());

  const accessToken = useAuthStore((state) => state.accessToken);
  const queryClient = useQueryClient();

  const clearPermit = useVerificationStore((state) => state.clearPermit);
  const storedPermit = useVerificationStore((state) =>
    publicId ? state.permitsByLocationPublicId[publicId] : undefined,
  );

  const reviewForm = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: {
      rating: 5,
      tagsCsv: '',
      comment: '',
    },
  });

  useEffect(() => {
    setReviewsPage(1);
  }, [publicId]);

  useEffect(() => {
    const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!stored) {
      return;
    }

    try {
      const parsed = JSON.parse(stored) as string[];
      if (Array.isArray(parsed)) {
        setFavoritePublicIds(parsed);
      }
    } catch {
      // Ignore invalid localStorage payloads.
    }
  }, []);

  useEffect(() => {
    if (!storedPermit || !publicId) {
      return;
    }

    if (new Date(storedPermit.expiresAt) <= new Date()) {
      clearPermit(publicId);
    }
  }, [clearPermit, publicId, storedPermit]);

  const activePermit = useMemo(() => {
    if (!storedPermit) {
      return null;
    }

    if (new Date(storedPermit.expiresAt) <= new Date()) {
      return null;
    }

    return storedPermit;
  }, [storedPermit]);

  const detailsQuery = useQuery({
    queryKey: ['location-details', publicId],
    queryFn: () => getLocationDetails(publicId),
    enabled: publicId.length > 0,
  });

  useEffect(() => {
    if (!detailsQuery.data) {
      return;
    }

    if (trackedViewPublicIdsRef.current.has(detailsQuery.data.publicId)) {
      return;
    }

    trackedViewPublicIdsRef.current.add(detailsQuery.data.publicId);
    fireAndForgetEvent({
      accessToken,
      eventType: 'VIEW_LOCATION',
      locationPublicId: detailsQuery.data.publicId,
      metadata: {
        source: 'location_details_page',
      },
    });
  }, [accessToken, detailsQuery.data]);

  const reviewsQuery = useQuery({
    queryKey: ['location-reviews', publicId, reviewsPage],
    queryFn: () =>
      listLocationReviews(publicId, {
        page: reviewsPage,
        pageSize: REVIEWS_PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
    enabled: publicId.length > 0,
  });

  const submitReviewMutation = useMutation({
    mutationFn: async (values: ReviewFormValues) => {
      if (!accessToken) {
        throw new Error('Login is required to submit a review.');
      }

      if (!activePermit) {
        throw new Error('A valid review permit is required before submitting.');
      }

      return createReview(accessToken, {
        permitId: activePermit.permitId,
        rating: values.rating,
        tags: parseTags(values.tagsCsv ?? ''),
        comment: values.comment,
      });
    },
    onSuccess: async (payload) => {
      fireAndForgetEvent({
        accessToken,
        eventType: 'REVIEW_SUBMIT',
        locationPublicId: payload.locationPublicId,
        dedupeKey: `review:${payload.review.id}`,
        metadata: {
          source: 'web',
          rating: payload.review.rating,
        },
      });

      toast.success('Verified review submitted.');

      if (publicId) {
        clearPermit(publicId);
      }

      reviewForm.reset({
        rating: 5,
        tagsCsv: '',
        comment: '',
      });
      setReviewsPage(1);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['location-details', publicId] }),
        queryClient.invalidateQueries({ queryKey: ['location-reviews', publicId] }),
      ]);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Unable to submit verified review right now.';
      toast.error(message);
    },
  });

  const reportMutation = useMutation({
    mutationFn: async (payload: { targetType: 'LOCATION' | 'REVIEW'; targetId: string; reason: string }) => {
      if (!accessToken) {
        throw new Error('Login is required to submit reports.');
      }

      return createReport(accessToken, payload);
    },
    onSuccess: async (response) => {
      toast.success(
        response.autoHidden
          ? 'Report submitted. Target auto-hidden after threshold.'
          : 'Report submitted. Moderation team has been notified.',
      );

      setIsLocationReportOpen(false);
      setLocationReportReason('');
      setLocationReportError(null);
      setActiveReviewReportId(null);
      setReviewReportReason('');
      setReviewReportError(null);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['location-details', publicId] }),
        queryClient.invalidateQueries({ queryKey: ['location-reviews', publicId] }),
        queryClient.invalidateQueries({ queryKey: ['admin-overview'] }),
      ]);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Unable to submit report right now.';
      toast.error(message);
    },
  });

  const onSubmitReview = reviewForm.handleSubmit(async (values) => {
    await submitReviewMutation.mutateAsync(values);
  });

  const submitLocationReport = async () => {
    if (!detailsQuery.data) {
      return;
    }

    const reasonError = validateReportReason(locationReportReason);
    if (reasonError) {
      setLocationReportError(reasonError);
      return;
    }

    setLocationReportError(null);
    await reportMutation.mutateAsync({
      targetType: 'LOCATION',
      targetId: detailsQuery.data.id,
      reason: locationReportReason.trim(),
    });
  };

  const submitReviewReport = async (reviewId: string) => {
    const reasonError = validateReportReason(reviewReportReason);
    if (reasonError) {
      setReviewReportError(reasonError);
      return;
    }

    setReviewReportError(null);
    await reportMutation.mutateAsync({
      targetType: 'REVIEW',
      targetId: reviewId,
      reason: reviewReportReason.trim(),
    });
  };

  const summary = reviewsQuery.data?.summary
    ? reviewsQuery.data.summary
    : detailsQuery.data
      ? {
          averageRating: detailsQuery.data.averageRating,
          reviewCount: detailsQuery.data.reviewCount,
        }
      : {
          averageRating: 0,
          reviewCount: 0,
        };

  const commentValue = reviewForm.watch('comment') ?? '';
  const commentCharacters = commentValue.trim().length;
  const commentWords = countWords(commentValue);
  const isFavorited = publicId.length > 0 && favoritePublicIds.includes(publicId);

  const toggleFavorite = () => {
    if (!publicId) {
      return;
    }

    const nextFavorites = isFavorited
      ? favoritePublicIds.filter((item) => item !== publicId)
      : [...favoritePublicIds, publicId];

    setFavoritePublicIds(nextFavorites);
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(nextFavorites));

    fireAndForgetEvent({
      accessToken,
      eventType: isFavorited ? 'FAVORITE_REMOVE' : 'FAVORITE_ADD',
      locationPublicId: publicId,
      metadata: {
        source: 'location_details_page',
      },
    });

    toast.success(isFavorited ? 'Removed from favorites.' : 'Added to favorites.');
  };

  return (
    <div className="space-y-6">
      <div>
        <Link to="/locations" className="text-sm text-muted-foreground hover:text-foreground">
          Back to locations
        </Link>
      </div>

      {detailsQuery.isLoading ? <LocationDetailsSkeleton /> : null}

      {detailsQuery.isError ? (
        <ErrorState
          description={
            detailsQuery.error instanceof Error
              ? detailsQuery.error.message
              : 'Unable to load this location right now.'
          }
          onRetry={() => void detailsQuery.refetch()}
        />
      ) : null}

      {detailsQuery.data ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">{detailsQuery.data.name}</CardTitle>
              <CardDescription>{detailsQuery.data.addressText}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{detailsQuery.data.description}</p>
              <div className="flex flex-wrap gap-2">
                <Badge>{detailsQuery.data.category}</Badge>
                {detailsQuery.data.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
              {detailsQuery.data.coverUrl ? (
                <img
                  src={detailsQuery.data.coverUrl}
                  alt={`${detailsQuery.data.name} cover`}
                  loading="lazy"
                  className="h-64 w-full rounded-md object-cover"
                />
              ) : (
                <div className="rounded-md border border-dashed border-border p-5 text-sm text-muted-foreground">
                  No cover image uploaded yet.
                </div>
              )}
              {detailsQuery.data.galleryUrls.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {detailsQuery.data.galleryUrls.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt={`${detailsQuery.data.name} gallery`}
                      loading="lazy"
                      className="h-44 w-full rounded-md object-cover"
                    />
                  ))}
                </div>
              ) : null}
              <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">
                <p className="font-medium">Verified review summary</p>
                <p className="mt-1 text-muted-foreground">
                  Average {summary.averageRating.toFixed(1)} from {summary.reviewCount} verified reviews.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link to={`/locations/${detailsQuery.data.publicId}/verify`}>Start verification flow</Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={toggleFavorite}
                  className={isFavorited ? 'border-rose-200 text-rose-600 hover:bg-rose-50' : undefined}
                >
                  <Heart className={`h-4 w-4 ${isFavorited ? 'fill-current' : ''}`} />
                  {isFavorited ? 'Favorited' : 'Add to favorites'}
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    if (!accessToken) {
                      toast.error('Login is required to report content.');
                      return;
                    }
                    setIsLocationReportOpen((value) => !value);
                    setLocationReportError(null);
                  }}
                >
                  <Flag className="h-4 w-4" />
                  Report location
                </Button>
              </div>

              {isLocationReportOpen ? (
                <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
                  <label htmlFor="report-location-reason" className="text-sm font-medium">
                    Report reason
                  </label>
                  <Textarea
                    id="report-location-reason"
                    value={locationReportReason}
                    onChange={(event) => setLocationReportReason(event.target.value)}
                    placeholder="Describe why this location should be reviewed by moderation."
                    className="min-h-24"
                  />
                  {locationReportError ? <p className="text-sm text-red-600">{locationReportError}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={reportMutation.isPending}
                      onClick={() => void submitLocationReport()}
                    >
                      {reportMutation.isPending ? 'Submitting report...' : 'Submit location report'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={reportMutation.isPending}
                      onClick={() => {
                        setIsLocationReportOpen(false);
                        setLocationReportReason('');
                        setLocationReportError(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Suspense fallback={<Skeleton className="h-[340px] w-full" />}>
            <LocationMap
              name={detailsQuery.data.name}
              address={detailsQuery.data.addressText}
              lat={detailsQuery.data.lat}
              lng={detailsQuery.data.lng}
            />
          </Suspense>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquareText className="h-5 w-5" />
                Write a verified review
              </CardTitle>
              <CardDescription>
                Reviews require a fresh one-time permit from this location's verification flow.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!accessToken ? (
                <EmptyState
                  title="Login required"
                  description="Sign in to submit verified reviews after successful location verification."
                  actionLabel="Go to login"
                  actionHref="/auth/login"
                />
              ) : null}

              {accessToken && !activePermit ? (
                <EmptyState
                  title="No active review permit"
                  description="Complete verification for this location first. Permit expires in 10 minutes."
                  actionLabel="Start verification"
                  actionHref={`/locations/${publicId}/verify`}
                />
              ) : null}

              {accessToken && activePermit ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 p-3 text-sm">
                    <Badge>{activePermit.method}</Badge>
                    <Badge variant="outline">{activePermit.distanceMeters}m from location</Badge>
                    <Badge variant="outline">
                      Expires {new Date(activePermit.expiresAt).toLocaleTimeString()}
                    </Badge>
                  </div>

                  <form className="space-y-4" onSubmit={(event) => void onSubmitReview(event)} noValidate>
                    <div className="space-y-1">
                      <label className="text-sm font-medium" htmlFor="review-rating">
                        Rating
                      </label>
                      <select
                        id="review-rating"
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        {...reviewForm.register('rating')}
                      >
                        {[5, 4, 3, 2, 1].map((value) => (
                          <option key={value} value={value}>
                            {value}/5
                          </option>
                        ))}
                      </select>
                      {reviewForm.formState.errors.rating ? (
                        <p className="text-sm text-red-600">{reviewForm.formState.errors.rating.message}</p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label className="text-sm font-medium" htmlFor="review-tags">
                        Tags (comma separated)
                      </label>
                      <Input id="review-tags" placeholder="cozy, clean, quick-service" {...reviewForm.register('tagsCsv')} />
                      {reviewForm.formState.errors.tagsCsv ? (
                        <p className="text-sm text-red-600">{reviewForm.formState.errors.tagsCsv.message}</p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label className="text-sm font-medium" htmlFor="review-comment">
                        Comment
                      </label>
                      <Textarea
                        id="review-comment"
                        placeholder="Describe your verified visit in detail (80-800 chars, at least 12 words)."
                        className="min-h-36"
                        {...reviewForm.register('comment')}
                      />
                      <p className="text-xs text-muted-foreground">
                        {commentCharacters} / 800 chars • {commentWords} words
                      </p>
                      {reviewForm.formState.errors.comment ? (
                        <p className="text-sm text-red-600">{reviewForm.formState.errors.comment.message}</p>
                      ) : null}
                    </div>

                    {submitReviewMutation.isError ? (
                      <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {submitReviewMutation.error instanceof ApiError
                          ? submitReviewMutation.error.message
                          : submitReviewMutation.error instanceof Error
                            ? submitReviewMutation.error.message
                            : 'Unable to submit review right now.'}
                      </p>
                    ) : null}

                    <Button type="submit" disabled={submitReviewMutation.isPending}>
                      {submitReviewMutation.isPending ? 'Submitting review...' : 'Submit verified review'}
                    </Button>
                  </form>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Verified reviews</CardTitle>
              <CardDescription>
                Only reviews submitted through QR + proximity verification appear here.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {reviewsQuery.isLoading ? <ReviewsListSkeleton /> : null}

              {reviewsQuery.isError ? (
                <ErrorState
                  description={
                    reviewsQuery.error instanceof Error
                      ? reviewsQuery.error.message
                      : 'Unable to load reviews right now.'
                  }
                  onRetry={() => void reviewsQuery.refetch()}
                />
              ) : null}

              {reviewsQuery.data && reviewsQuery.data.items.length === 0 ? (
                <EmptyState
                  title="No verified reviews yet"
                  description="Be the first verified visitor to share your experience for this location."
                  actionLabel="Start verification"
                  actionHref={`/locations/${publicId}/verify`}
                />
              ) : null}

              {reviewsQuery.data && reviewsQuery.data.items.length > 0 ? (
                <>
                  <div className="space-y-3">
                    {reviewsQuery.data.items.map((review) => (
                      <article key={review.id} className="space-y-3 rounded-md border border-border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge>{review.rating}/5</Badge>
                            <Badge variant="outline">{review.authorLabel}</Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {new Date(review.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <p className="text-sm leading-6 text-foreground">{review.comment}</p>
                        {review.tags.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {review.tags.map((tag) => (
                              <Badge key={`${review.id}-${tag}`} variant="outline">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        ) : null}

                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (!accessToken) {
                                toast.error('Login is required to report content.');
                                return;
                              }

                              if (activeReviewReportId === review.id) {
                                setActiveReviewReportId(null);
                                setReviewReportReason('');
                                setReviewReportError(null);
                                return;
                              }

                              setActiveReviewReportId(review.id);
                              setReviewReportReason('');
                              setReviewReportError(null);
                            }}
                          >
                            <Flag className="h-4 w-4" />
                            Report review
                          </Button>
                        </div>

                        {activeReviewReportId === review.id ? (
                          <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
                            <label htmlFor={`report-review-${review.id}`} className="text-sm font-medium">
                              Report reason
                            </label>
                            <Textarea
                              id={`report-review-${review.id}`}
                              value={reviewReportReason}
                              onChange={(event) => setReviewReportReason(event.target.value)}
                              placeholder="Describe why this review should be moderated."
                              className="min-h-24"
                            />
                            {reviewReportError ? <p className="text-sm text-red-600">{reviewReportError}</p> : null}
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                disabled={reportMutation.isPending}
                                onClick={() => void submitReviewReport(review.id)}
                              >
                                {reportMutation.isPending ? 'Submitting report...' : 'Submit review report'}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={reportMutation.isPending}
                                onClick={() => {
                                  setActiveReviewReportId(null);
                                  setReviewReportReason('');
                                  setReviewReportError(null);
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>

                  <PaginationControls
                    page={reviewsQuery.data.page}
                    pageSize={reviewsQuery.data.pageSize}
                    total={reviewsQuery.data.total}
                    onPageChange={setReviewsPage}
                  />
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!detailsQuery.isLoading && !detailsQuery.isError && !detailsQuery.data ? (
        <EmptyState
          title="Location not found"
          description="This location is unavailable or has not been activated yet."
          actionLabel="Explore all locations"
          actionHref="/locations"
        />
      ) : null}
    </div>
  );
}

