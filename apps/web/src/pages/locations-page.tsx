import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ExternalLink, MapPinned, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fireAndForgetEvent } from '@/api/events-service';
import { listLocations } from '@/api/location-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocationListSkeleton } from '@/components/common/location-list-skeleton';
import { PaginationControls } from '@/components/common/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useAuthStore } from '@/store/auth-store';

const PAGE_SIZE = 4;

export function LocationsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebouncedValue(searchInput, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category]);

  const locationsQuery = useQuery({
    queryKey: ['locations', page, PAGE_SIZE, debouncedSearch, category],
    queryFn: () => listLocations({ page, pageSize: PAGE_SIZE, search: debouncedSearch, category }),
    placeholderData: keepPreviousData,
  });

  const categories = useMemo(
    () => ['all', 'Cafe', 'Restaurant', 'Bar', 'Market', 'Entertainment', 'Fitness'],
    [],
  );

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Locations</h1>
        <p className="text-muted-foreground">
          Search trusted places with verified reviews only.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Debounced search (300ms) and paginated results for efficient browsing.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by name, address, or tag"
              className="pl-9"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {categories.map((item) => (
              <option key={item} value={item}>
                {item === 'all' ? 'All categories' : item}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => void locationsQuery.refetch()}>
            Refresh
          </Button>
        </CardContent>
      </Card>

      {locationsQuery.isLoading ? <LocationListSkeleton /> : null}

      {locationsQuery.isError ? (
        <ErrorState
          description={
            locationsQuery.error instanceof Error
              ? locationsQuery.error.message
              : 'Unable to load locations right now.'
          }
          onRetry={() => void locationsQuery.refetch()}
        />
      ) : null}

      {locationsQuery.data && locationsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No locations matched your filters"
          description="Try a broader search, remove filters, or check back soon."
          actionLabel="Reset filters"
          actionHref="/locations"
        />
      ) : null}

      {locationsQuery.data && locationsQuery.data.items.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {locationsQuery.data.items.map((location) => {
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.lat},${location.lng}`)}`;
              return (
                <Card key={location.id} className="animate-fade-up">
                  {location.coverUrl ? (
                    <img
                      src={location.coverUrl}
                      alt={`${location.name} cover`}
                      loading="lazy"
                      className="h-44 w-full rounded-t-lg object-cover"
                    />
                  ) : null}
                  <CardHeader>
                    <CardTitle className="text-xl">{location.name}</CardTitle>
                    <CardDescription>{location.addressText}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge>{location.category}</Badge>
                      {location.tags.map((tag) => (
                        <Badge key={tag} variant="outline">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Rating {location.averageRating.toFixed(1)} ({location.reviewCount} verified reviews)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild>
                        <Link
                          to={`/locations/${location.publicId}`}
                          onClick={() =>
                            fireAndForgetEvent({
                              accessToken,
                              eventType: 'CLICK_LOCATION',
                              locationPublicId: location.publicId,
                              metadata: {
                                source: 'locations_page',
                                action: 'open_details',
                              },
                            })
                          }
                        >
                          Open details
                        </Link>
                      </Button>
                      <Button variant="outline" asChild>
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() =>
                            fireAndForgetEvent({
                              accessToken,
                              eventType: 'CLICK_LOCATION',
                              locationPublicId: location.publicId,
                              metadata: {
                                source: 'locations_page',
                                action: 'open_maps',
                              },
                            })
                          }
                        >
                          <MapPinned className="h-4 w-4" />
                          Open in Maps
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <PaginationControls
            page={locationsQuery.data.page}
            pageSize={locationsQuery.data.pageSize}
            total={locationsQuery.data.total}
            onPageChange={setPage}
          />
          {locationsQuery.isFetching ? (
            <p className="text-sm text-muted-foreground">Refreshing list...</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
