import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getLocationDetails } from '@/api/location-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const LocationMap = lazy(async () => {
  const module = await import('@/components/location/location-map');
  return { default: module.LocationMap };
});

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

export function LocationDetailsPage() {
  const params = useParams<{ publicId: string }>();
  const publicId = params.publicId ?? '';

  const detailsQuery = useQuery({
    queryKey: ['location-details', publicId],
    queryFn: () => getLocationDetails(publicId),
    enabled: publicId.length > 0,
  });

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
                  Average {detailsQuery.data.averageRating.toFixed(1)} from {detailsQuery.data.reviewCount}{' '}
                  verified reviews.
                </p>
              </div>
              <Button variant="outline" asChild>
                <Link to={`/locations/${detailsQuery.data.publicId}/verify`}>Start verification flow</Link>
              </Button>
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
              <CardTitle>Verified reviews</CardTitle>
              <CardDescription>Reviews list UI lands in Stage 6.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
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
