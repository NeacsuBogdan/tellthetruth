import { useQuery } from '@tanstack/react-query';
import { LocateFixed, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAnalyticsSessionId } from '@/api/events-service';
import { fireAndForgetEvent } from '@/api/events-service';
import { listRecommendations } from '@/api/location-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocationListSkeleton } from '@/components/common/location-list-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useAuthStore } from '@/store/auth-store';

const DEFAULT_DISCOVERY_COORDINATES = {
  lat: 40.7128,
  lng: -74.006,
};

export function RecommendationsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const analyticsSessionId = useMemo(() => getAnalyticsSessionId(), []);
  const [coordinates, setCoordinates] = useState(DEFAULT_DISCOVERY_COORDINATES);
  const [category, setCategory] = useState('all');
  const [tagQuery, setTagQuery] = useState('');

  const debouncedTagQuery = useDebouncedValue(tagQuery, 300);
  const tags = useMemo(
    () =>
      debouncedTagQuery
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .slice(0, 10),
    [debouncedTagQuery],
  );

  useEffect(() => {
    if (!navigator.geolocation) {
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
      },
      () => undefined,
      {
        enableHighAccuracy: false,
        timeout: 6_000,
        maximumAge: 60_000,
      },
    );
  }, []);

  const recommendationsQuery = useQuery({
    queryKey: [
      'recommendations',
      coordinates.lat,
      coordinates.lng,
      analyticsSessionId,
      category,
      tags.join('|'),
      accessToken ?? 'anonymous',
    ],
    queryFn: () =>
      listRecommendations({
        accessToken,
        sessionId: analyticsSessionId,
        lat: coordinates.lat,
        lng: coordinates.lng,
        category: category === 'all' ? undefined : category,
        tags,
        limit: 8,
      }),
  });

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Recommendations</h1>
        <p className="text-muted-foreground">
          Personalized locations based on proximity and interaction history.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Recommendation filters</CardTitle>
          <CardDescription>
            ML-first ranking with rule-based fallback for resilience.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[auto_220px_1fr_auto_auto]">
          <Badge variant="outline">
            {recommendationsQuery.data?.source === 'ml' ? 'ML source' : 'Fallback source'}
          </Badge>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {['all', 'Cafe', 'Restaurant', 'Bar', 'Market', 'Entertainment', 'Fitness'].map(
              (item) => (
                <option key={item} value={item}>
                  {item === 'all' ? 'All categories' : item}
                </option>
              ),
            )}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={tagQuery}
              onChange={(event) => setTagQuery(event.target.value)}
              className="pl-9"
              placeholder="Tags (comma separated)"
            />
          </div>
          <Button variant="outline" onClick={() => void recommendationsQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (!navigator.geolocation) {
                return;
              }

              navigator.geolocation.getCurrentPosition(
                (position) => {
                  setCoordinates({
                    lat: Number(position.coords.latitude.toFixed(6)),
                    lng: Number(position.coords.longitude.toFixed(6)),
                  });
                },
                () => undefined,
                {
                  enableHighAccuracy: true,
                  timeout: 8_000,
                },
              );
            }}
          >
            <LocateFixed className="h-4 w-4" />
            Use GPS
          </Button>
        </CardContent>
      </Card>

      {recommendationsQuery.isLoading ? <LocationListSkeleton count={4} /> : null}
      {recommendationsQuery.isError ? (
        <ErrorState
          description={
            recommendationsQuery.error instanceof Error
              ? recommendationsQuery.error.message
              : 'Unable to load recommendations right now.'
          }
          onRetry={() => void recommendationsQuery.refetch()}
        />
      ) : null}
      {recommendationsQuery.data && recommendationsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No recommendations available"
          description="Interact with locations to help us personalize your recommendations."
          actionLabel="Browse locations"
          actionHref="/locations"
        />
      ) : null}

      {recommendationsQuery.data?.fallbackReason ? (
        <p className="text-sm text-muted-foreground">{recommendationsQuery.data.fallbackReason}</p>
      ) : null}

      {recommendationsQuery.data && recommendationsQuery.data.items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {recommendationsQuery.data.items.map((item) => (
            <Card key={item.id}>
              <CardHeader>
                <CardTitle>{item.name}</CardTitle>
                <CardDescription>{item.addressText}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Badge>{item.category}</Badge>
                <p className="text-sm text-muted-foreground">
                  Rating {item.averageRating.toFixed(1)} from {item.reviewCount} verified reviews
                </p>
                <Button variant="outline" asChild>
                  <Link
                    to={`/locations/${item.publicId}`}
                    onClick={() =>
                      fireAndForgetEvent({
                        accessToken,
                        eventType: 'CLICK_LOCATION',
                        locationPublicId: item.publicId,
                        metadata: {
                          source: 'recommendations_page',
                          action: 'open_details',
                        },
                      })
                    }
                  >
                    Open details
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
