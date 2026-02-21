import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import {
  deleteModerationReview,
  getAdminOverview,
  hideModerationLocation,
  hideModerationReview,
  listModerationQueue,
  unhideModerationLocation,
  unhideModerationReview,
} from '@/api/moderation-service';
import type { ModerationQueueItem, ReportTargetType } from '@/api/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PaginationControls } from '@/components/common/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/store/auth-store';

const MODERATION_PAGE_SIZE = 8;

const formatError = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
};

export function AdminOverviewPage() {
  const accessToken = useAuthStore((state) => state.accessToken);

  const overviewQuery = useQuery({
    queryKey: ['admin-overview', accessToken],
    enabled: Boolean(accessToken),
    queryFn: () => getAdminOverview(accessToken!),
  });

  if (!accessToken) {
    return (
      <EmptyState
        title="Admin login required"
        description="Platform moderation metrics require an authenticated admin session."
        actionLabel="Go to login"
        actionHref="/auth/login"
      />
    );
  }

  if (overviewQuery.isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <ErrorState
        description={formatError(overviewQuery.error, 'Failed to load admin overview.')}
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  if (!overviewQuery.data) {
    return (
      <EmptyState
        title="No overview data"
        description="Admin metrics are unavailable right now."
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <MetricCard
        title="Reports (7 days)"
        value={overviewQuery.data.totalReportsLast7Days}
        description="New reports submitted in the last 7 days."
      />
      <MetricCard
        title="Hidden reviews"
        value={overviewQuery.data.hiddenReviewsCount}
        description="Reviews currently hidden by auto-hide or admin actions."
      />
      <MetricCard
        title="Hidden locations"
        value={overviewQuery.data.hiddenLocationsCount}
        description="Locations currently hidden by moderation."
      />
      <MetricCard
        title="Verify successes"
        value={overviewQuery.data.verifySuccessCount}
        description="Successful verification permits issued."
      />
      <MetricCard
        title="Queue targets"
        value={overviewQuery.data.moderationQueueTargets}
        description="Distinct reported targets in moderation queue."
      />
    </div>
  );
}

export function AdminModerationPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [targetTypeFilter, setTargetTypeFilter] = useState<'all' | ReportTargetType>('all');

  const moderationQuery = useQuery({
    queryKey: ['admin-moderation-queue', accessToken, page, targetTypeFilter],
    enabled: Boolean(accessToken),
    placeholderData: keepPreviousData,
    queryFn: () =>
      listModerationQueue(accessToken!, {
        page,
        pageSize: MODERATION_PAGE_SIZE,
        targetType: targetTypeFilter === 'all' ? undefined : targetTypeFilter,
      }),
  });

  const actionMutation = useMutation({
    mutationFn: async (action: {
      type: 'hideReview' | 'unhideReview' | 'deleteReview' | 'hideLocation' | 'unhideLocation';
      id: string;
    }) => {
      switch (action.type) {
        case 'hideReview':
          return hideModerationReview(accessToken!, action.id);
        case 'unhideReview':
          return unhideModerationReview(accessToken!, action.id);
        case 'deleteReview':
          return deleteModerationReview(accessToken!, action.id);
        case 'hideLocation':
          return hideModerationLocation(accessToken!, action.id);
        case 'unhideLocation':
          return unhideModerationLocation(accessToken!, action.id);
        default:
          throw new Error('Unknown moderation action');
      }
    },
    onSuccess: async () => {
      toast.success('Moderation action applied.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-moderation-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-overview'] }),
      ]);
    },
    onError: (error) => {
      toast.error(formatError(error, 'Failed to apply moderation action.'));
    },
  });

  const queueItems = useMemo(() => moderationQuery.data?.items ?? [], [moderationQuery.data]);

  if (!accessToken) {
    return (
      <EmptyState
        title="Admin login required"
        description="Moderation queue requires an authenticated admin session."
        actionLabel="Go to login"
        actionHref="/auth/login"
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Moderation queue</CardTitle>
          <CardDescription>Review reported locations and reviews, then apply moderation actions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium">Filter target</label>
            <select
              value={targetTypeFilter}
              onChange={(event) => {
                setTargetTypeFilter(event.target.value as 'all' | ReportTargetType);
                setPage(1);
              }}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All targets</option>
              <option value="LOCATION">Locations</option>
              <option value="REVIEW">Reviews</option>
            </select>
          </div>

          {moderationQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-32 w-full" />
              ))}
            </div>
          ) : null}

          {moderationQuery.isError ? (
            <ErrorState
              description={formatError(moderationQuery.error, 'Failed to load moderation queue.')}
              onRetry={() => void moderationQuery.refetch()}
            />
          ) : null}

          {!moderationQuery.isLoading && !moderationQuery.isError && queueItems.length === 0 ? (
            <EmptyState
              title="Queue is clear"
              description="No reported targets match the selected filter right now."
            />
          ) : null}

          {queueItems.length > 0 ? (
            <div className="space-y-3">
              {queueItems.map((item) => (
                <ModerationQueueCard
                  key={`${item.targetType}-${item.targetId}`}
                  item={item}
                  onAction={(action) => actionMutation.mutate(action)}
                  isPending={actionMutation.isPending}
                />
              ))}
            </div>
          ) : null}

          {moderationQuery.data ? (
            <PaginationControls
              page={moderationQuery.data.page}
              pageSize={moderationQuery.data.pageSize}
              total={moderationQuery.data.total}
              onPageChange={setPage}
            />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
}: {
  title: string;
  value: number;
  description: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-3xl">{value.toLocaleString()}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
    </Card>
  );
}

function ModerationQueueCard({
  item,
  onAction,
  isPending,
}: {
  item: ModerationQueueItem;
  onAction: (action: {
    type: 'hideReview' | 'unhideReview' | 'deleteReview' | 'hideLocation' | 'unhideLocation';
    id: string;
  }) => void;
  isPending: boolean;
}) {
  const hasReview = item.targetType === 'REVIEW' && item.review !== null;
  const hasLocation = item.targetType === 'LOCATION' && item.location !== null;
  const review = hasReview ? item.review : null;
  const location = hasLocation ? item.location : null;

  return (
    <article className="space-y-3 rounded-md border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{item.targetType}</Badge>
          <Badge variant="outline" className="gap-1">
            <Flag className="h-3.5 w-3.5" />
            {item.reportCount} reports
          </Badge>
          <Badge variant="outline">Status: {item.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">Last report {new Date(item.lastReportedAt).toLocaleString()}</p>
      </div>

      {review ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">Review #{review.id}</p>
          <p className="text-muted-foreground">{review.commentSnippet}</p>
          <p className="text-muted-foreground">
            Rating: {review.rating}/5 at {review.locationName}
          </p>
          <div className="flex flex-wrap gap-2">
            {review.status === 'HIDDEN' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => onAction({ type: 'unhideReview', id: review.id })}
              >
                Unhide review
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => onAction({ type: 'hideReview', id: review.id })}
              >
                Hide review
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              disabled={isPending}
              onClick={() => onAction({ type: 'deleteReview', id: review.id })}
            >
              <Trash2 className="h-4 w-4" />
              Delete review
            </Button>
          </div>
        </div>
      ) : null}

      {location ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{location.name}</p>
          <p className="text-muted-foreground">{location.addressText}</p>
          <p className="text-muted-foreground">Public ID: {location.publicId}</p>
          <div className="flex flex-wrap gap-2">
            {location.status === 'HIDDEN' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => onAction({ type: 'unhideLocation', id: location.id })}
              >
                Unhide location
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => onAction({ type: 'hideLocation', id: location.id })}
              >
                <ShieldAlert className="h-4 w-4" />
                Hide location
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {!review && !location ? (
        <p className="text-sm text-muted-foreground">Target content no longer exists.</p>
      ) : null}
    </article>
  );
}

