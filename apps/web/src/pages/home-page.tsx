import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAnalyticsSessionId } from '@/api/events-service';
import { listRecommendations } from '@/api/location-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocationListSkeleton } from '@/components/common/location-list-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/store/auth-store';

const DEFAULT_DISCOVERY_COORDINATES = {
  lat: 40.7128,
  lng: -74.006,
};

export function HomePage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const analyticsSessionId = useMemo(() => getAnalyticsSessionId(), []);
  const [coordinates, setCoordinates] = useState(DEFAULT_DISCOVERY_COORDINATES);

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
      'home-preview',
      coordinates.lat,
      coordinates.lng,
      analyticsSessionId,
      accessToken ?? 'anonymous',
    ],
    queryFn: () =>
      listRecommendations({
        accessToken,
        sessionId: analyticsSessionId,
        lat: coordinates.lat,
        lng: coordinates.lng,
        limit: 4,
      }),
  });

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-border bg-gradient-to-br from-slate-100 via-white to-indigo-50 p-6 shadow-soft md:p-10">
        <Badge className="mb-3">Verified reviews only</Badge>
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">
          Discover places you can trust, backed by on-site verification.
        </h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          TellTheTruth V2 shows only reviews from users who verified at the location with QR + proximity.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/locations" className="inline-flex items-center gap-2">
              Explore locations
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/recommendations">View recommendations</Link>
          </Button>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Trending now</h2>
          <p className="text-muted-foreground">
            Personalized feed from ML inference, with fallback scoring for reliability.
          </p>
        </div>

        {recommendationsQuery.isLoading ? <LocationListSkeleton count={4} /> : null}
        {recommendationsQuery.isError ? (
          <ErrorState
            description={
              recommendationsQuery.error instanceof Error
                ? recommendationsQuery.error.message
                : 'Unable to load recommended locations.'
            }
            onRetry={() => void recommendationsQuery.refetch()}
          />
        ) : null}

        {recommendationsQuery.data && recommendationsQuery.data.items.length === 0 ? (
          <EmptyState
            title="No recommendations yet"
            description="Start exploring locations and verified reviews to improve your feed."
            actionLabel="Browse locations"
            actionHref="/locations"
          />
        ) : null}

        {recommendationsQuery.data && recommendationsQuery.data.items.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {recommendationsQuery.data.items.map((item) => (
              <Card key={item.id} className="animate-fade-up">
                <CardHeader>
                  <CardTitle className="text-lg">{item.name}</CardTitle>
                  <CardDescription>{item.addressText}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {item.tags.map((tag) => (
                      <Badge key={tag} variant="outline">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <Link
                    to={`/locations/${item.publicId}`}
                    className="inline-flex items-center text-sm font-medium text-primary hover:underline"
                  >
                    See location details
                    <Sparkles className="ml-1 h-4 w-4" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
