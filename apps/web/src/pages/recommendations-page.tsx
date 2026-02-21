import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fireAndForgetEvent } from '@/api/events-service';
import { listRecommendations } from '@/api/location-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocationListSkeleton } from '@/components/common/location-list-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/store/auth-store';

export function RecommendationsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const recommendationsQuery = useQuery({
    queryKey: ['recommendations'],
    queryFn: listRecommendations,
  });

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Recommendations</h1>
        <p className="text-muted-foreground">
          Initial recommendation page scaffold. API + ML integration is added in Stage 9.
        </p>
      </section>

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
      {recommendationsQuery.data && recommendationsQuery.data.length === 0 ? (
        <EmptyState
          title="No recommendations available"
          description="Interact with locations to help us personalize your recommendations."
          actionLabel="Browse locations"
          actionHref="/locations"
        />
      ) : null}

      {recommendationsQuery.data && recommendationsQuery.data.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {recommendationsQuery.data.map((item) => (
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
