import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink, ImagePlus, LoaderCircle, MapPin, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/api/client';
import {
  claimLocation,
  createOwnedLocation,
  deleteLocationMedia,
  deleteOwnedLocation,
  getOwnedLocation,
  listOwnedLocations,
  updateOwnedLocation,
  uploadLocationMedia,
} from '@/api/location-service';
import {
  getOwnerVerificationSettings,
  rotateOwnerPin,
  updateOwnerVerificationSettings,
} from '@/api/verification-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocationPinPicker } from '@/components/location/location-pin-picker';
import { PaginationControls } from '@/components/common/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useAuthStore } from '@/store/auth-store';
import type { MediaKind } from '@/api/contracts';

const PAGE_SIZE = 6;

const locationFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 chars'),
  description: z.string().trim().max(2000).optional(),
  addressText: z.string().trim().min(5, 'Address must be at least 5 chars'),
  category: z.string().trim().min(2, 'Category is required'),
  tagsCsv: z.string().trim().optional(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

type LocationFormValues = z.infer<typeof locationFormSchema>;

const DEFAULT_COORDS = {
  lat: 44.4328,
  lng: 26.1043,
};

const parseTags = (tagsCsv?: string): string[] =>
  (tagsCsv ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0)
    .slice(0, 20);

const formatApiError = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError) {
    return error.message;
  }
  return fallback;
};

export function OwnerDashboardPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Analytics preview</CardTitle>
          <CardDescription>Owner analytics cards and trends are delivered in Stage 8.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Views: --</div>
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Favorites: --</div>
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Verified reviews: --</div>
        </CardContent>
      </Card>
    </div>
  );
}

export function OwnerLocationsPage() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [claimPublicId, setClaimPublicId] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  const form = useForm<LocationFormValues>({
    resolver: zodResolver(locationFormSchema),
    defaultValues: {
      name: '',
      description: '',
      addressText: '',
      category: 'Cafe',
      tagsCsv: '',
      lat: DEFAULT_COORDS.lat,
      lng: DEFAULT_COORDS.lng,
    },
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const locationsQuery = useQuery({
    queryKey: ['owner-locations', page, debouncedSearch, accessToken],
    enabled: Boolean(accessToken),
    placeholderData: keepPreviousData,
    queryFn: () =>
      listOwnedLocations(accessToken!, {
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (values: LocationFormValues) =>
      createOwnedLocation(accessToken!, {
        name: values.name,
        description: values.description,
        addressText: values.addressText,
        category: values.category,
        lat: values.lat,
        lng: values.lng,
        tags: parseTags(values.tagsCsv),
      }),
    onSuccess: (created) => {
      toast.success('Location created');
      form.reset({
        name: '',
        description: '',
        addressText: '',
        category: 'Cafe',
        tagsCsv: '',
        lat: created.lat,
        lng: created.lng,
      });
      void locationsQuery.refetch();
      navigate(`/owner/locations/${created.id}`);
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to create location.'));
    },
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      if (!claimPublicId.trim()) {
        throw new Error('Enter a public ID to claim.');
      }
      return claimLocation(accessToken!, claimPublicId.trim());
    },
    onSuccess: (claimed) => {
      toast.success(`Location ${claimed.publicId} claimed`);
      setClaimPublicId('');
      void locationsQuery.refetch();
      navigate(`/owner/locations/${claimed.id}`);
    },
    onError: (error) => {
      toast.error(formatApiError(error, (error as Error).message || 'Failed to claim location.'));
    },
  });

  const lat = form.watch('lat');
  const lng = form.watch('lng');

  if (!accessToken) {
    return (
      <EmptyState
        title="You need to login"
        description="Owner tools require an authenticated owner/admin account."
        actionLabel="Go to login"
        actionHref="/auth/login"
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Create location</CardTitle>
          <CardDescription>
            Add a location with exact pin coordinates. Click map to set `lat/lng`.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="space-y-4"
            onSubmit={(event) => void form.handleSubmit((values) => createMutation.mutate(values))(event)}
            noValidate
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Name" error={form.formState.errors.name?.message}>
                <Input {...form.register('name')} />
              </Field>
              <Field label="Category" error={form.formState.errors.category?.message}>
                <Input {...form.register('category')} />
              </Field>
              <Field label="Address" error={form.formState.errors.addressText?.message}>
                <Input {...form.register('addressText')} />
              </Field>
              <Field label="Tags (comma separated)" error={form.formState.errors.tagsCsv?.message}>
                <Input {...form.register('tagsCsv')} placeholder="coffee, wifi, breakfast" />
              </Field>
              <Field label="Latitude" error={form.formState.errors.lat?.message}>
                <Input type="number" step="0.000001" {...form.register('lat')} />
              </Field>
              <Field label="Longitude" error={form.formState.errors.lng?.message}>
                <Input type="number" step="0.000001" {...form.register('lng')} />
              </Field>
            </div>

            <Field label="Description" error={form.formState.errors.description?.message}>
              <textarea
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('description')}
              />
            </Field>

            <LocationPinPicker
              lat={Number.isFinite(lat) ? lat : DEFAULT_COORDS.lat}
              lng={Number.isFinite(lng) ? lng : DEFAULT_COORDS.lng}
              onChange={({ lat: nextLat, lng: nextLng }) => {
                form.setValue('lat', nextLat, { shouldValidate: true });
                form.setValue('lng', nextLng, { shouldValidate: true });
              }}
            />

            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating location...' : 'Create location'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Claim existing location</CardTitle>
          <CardDescription>Enter the location `publicId` to claim ownership.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 md:flex-row">
          <Input
            value={claimPublicId}
            onChange={(event) => setClaimPublicId(event.target.value)}
            placeholder="e.g. central-brew-3fd2ac"
          />
          <Button onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending}>
            {claimMutation.isPending ? 'Claiming...' : 'Claim location'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>My locations</CardTitle>
          <CardDescription>Manage your locations, media, and map pin edits.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by name or public ID"
          />

          {locationsQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-32 w-full" />
              ))}
            </div>
          ) : null}

          {locationsQuery.isError ? (
            <ErrorState
              description={formatApiError(locationsQuery.error, 'Failed to load owner locations.')}
              onRetry={() => void locationsQuery.refetch()}
            />
          ) : null}

          {locationsQuery.data && locationsQuery.data.items.length === 0 ? (
            <EmptyState
              title="No locations yet"
              description="Create your first location or claim an existing one."
            />
          ) : null}

          {locationsQuery.data && locationsQuery.data.items.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {locationsQuery.data.items.map((location) => (
                  <Card key={location.id}>
                    <CardContent className="space-y-3 p-4">
                      {location.coverUrl ? (
                        <img
                          src={location.coverUrl}
                          alt={`${location.name} cover`}
                          loading="lazy"
                          className="h-40 w-full rounded-md object-cover"
                        />
                      ) : (
                        <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
                          No cover image
                        </div>
                      )}
                      <div className="space-y-1">
                        <p className="text-lg font-semibold">{location.name}</p>
                        <p className="text-sm text-muted-foreground">{location.publicId}</p>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{location.status}</Badge>
                          <Badge>{location.category}</Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm">
                          <Link to={`/owner/locations/${location.id}`}>Edit</Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/locations/${location.publicId}`} className="inline-flex items-center gap-1">
                            Public view
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <PaginationControls
                page={locationsQuery.data.page}
                pageSize={locationsQuery.data.pageSize}
                total={locationsQuery.data.total}
                onPageChange={setPage}
              />
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export function OwnerLocationDetailsPage() {
  const params = useParams<{ id: string }>();
  const locationId = params.id ?? '';
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [uploadKind, setUploadKind] = useState<MediaKind>('GALLERY');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customPin, setCustomPin] = useState('');
  const [rotateHours, setRotateHours] = useState('168');

  const form = useForm<LocationFormValues>({
    resolver: zodResolver(locationFormSchema),
    defaultValues: {
      name: '',
      description: '',
      addressText: '',
      category: '',
      tagsCsv: '',
      lat: DEFAULT_COORDS.lat,
      lng: DEFAULT_COORDS.lng,
    },
  });

  const locationQuery = useQuery({
    queryKey: ['owner-location', locationId, accessToken],
    enabled: Boolean(accessToken && locationId),
    queryFn: () => getOwnedLocation(accessToken!, locationId),
  });

  const verificationSettingsQuery = useQuery({
    queryKey: ['owner-location-verification-settings', locationId, accessToken],
    enabled: Boolean(accessToken && locationId),
    queryFn: () => getOwnerVerificationSettings(accessToken!, locationId),
  });

  useEffect(() => {
    if (locationQuery.data) {
      form.reset({
        name: locationQuery.data.name,
        description: locationQuery.data.description ?? '',
        addressText: locationQuery.data.addressText,
        category: locationQuery.data.category,
        tagsCsv: locationQuery.data.tags.join(', '),
        lat: locationQuery.data.lat,
        lng: locationQuery.data.lng,
      });
    }
  }, [form, locationQuery.data]);

  const updateMutation = useMutation({
    mutationFn: (values: LocationFormValues) =>
      updateOwnedLocation(accessToken!, locationId, {
        name: values.name,
        description: values.description,
        addressText: values.addressText,
        category: values.category,
        lat: values.lat,
        lng: values.lng,
        tags: parseTags(values.tagsCsv),
      }),
    onSuccess: () => {
      toast.success('Location updated');
      void locationQuery.refetch();
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to update location.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteOwnedLocation(accessToken!, locationId),
    onSuccess: () => {
      toast.success('Location deleted');
      navigate('/owner/locations');
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to delete location.'));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) {
        throw new Error('Choose an image file first.');
      }
      return uploadLocationMedia(accessToken!, locationId, uploadKind, selectedFile);
    },
    onSuccess: () => {
      toast.success('Media uploaded');
      setSelectedFile(null);
      void locationQuery.refetch();
    },
    onError: (error) => {
      toast.error(formatApiError(error, (error as Error).message || 'Failed to upload media.'));
    },
  });

  const deleteMediaMutation = useMutation({
    mutationFn: ({ mediaId }: { mediaId: string }) => deleteLocationMedia(accessToken!, locationId, mediaId),
    onSuccess: () => {
      toast.success('Media deleted');
      void locationQuery.refetch();
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to delete media.'));
    },
  });

  const updatePinModeMutation = useMutation({
    mutationFn: (pinModeEnabled: boolean) =>
      updateOwnerVerificationSettings(accessToken!, locationId, { pinModeEnabled }),
    onSuccess: () => {
      toast.success('Verification settings updated');
      void verificationSettingsQuery.refetch();
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to update verification settings.'));
    },
  });

  const rotatePinMutation = useMutation({
    mutationFn: () =>
      rotateOwnerPin(accessToken!, locationId, {
        pin: customPin.trim() ? customPin.trim() : undefined,
        rotateInHours: Number(rotateHours) || 168,
      }),
    onSuccess: (payload) => {
      toast.success(`PIN rotated. Current PIN: ${payload.pin}`);
      setCustomPin('');
      void verificationSettingsQuery.refetch();
    },
    onError: (error) => {
      toast.error(formatApiError(error, 'Failed to rotate PIN.'));
    },
  });

  if (!accessToken) {
    return (
      <EmptyState
        title="You need to login"
        description="Owner tools require an authenticated owner/admin account."
        actionLabel="Go to login"
        actionHref="/auth/login"
      />
    );
  }

  if (locationQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  if (locationQuery.isError) {
    return (
      <ErrorState
        description={formatApiError(locationQuery.error, 'Unable to load location details.')}
        onRetry={() => void locationQuery.refetch()}
      />
    );
  }

  if (!locationQuery.data) {
    return (
      <EmptyState
        title="Location unavailable"
        description="The location was not found or you no longer have access."
        actionLabel="Back to locations"
        actionHref="/owner/locations"
      />
    );
  }

  const lat = form.watch('lat');
  const lng = form.watch('lng');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{locationQuery.data.name}</h2>
          <p className="text-sm text-muted-foreground">{locationQuery.data.publicId}</p>
        </div>
        <Badge variant="outline">{locationQuery.data.status}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edit location</CardTitle>
          <CardDescription>Update details, category tags, and map pin.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="space-y-4"
            onSubmit={(event) => void form.handleSubmit((values) => updateMutation.mutate(values))(event)}
            noValidate
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Name" error={form.formState.errors.name?.message}>
                <Input {...form.register('name')} />
              </Field>
              <Field label="Category" error={form.formState.errors.category?.message}>
                <Input {...form.register('category')} />
              </Field>
              <Field label="Address" error={form.formState.errors.addressText?.message}>
                <Input {...form.register('addressText')} />
              </Field>
              <Field label="Tags (comma separated)" error={form.formState.errors.tagsCsv?.message}>
                <Input {...form.register('tagsCsv')} />
              </Field>
              <Field label="Latitude" error={form.formState.errors.lat?.message}>
                <Input type="number" step="0.000001" {...form.register('lat')} />
              </Field>
              <Field label="Longitude" error={form.formState.errors.lng?.message}>
                <Input type="number" step="0.000001" {...form.register('lng')} />
              </Field>
            </div>

            <Field label="Description" error={form.formState.errors.description?.message}>
              <textarea
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register('description')}
              />
            </Field>

            <LocationPinPicker
              lat={Number.isFinite(lat) ? lat : locationQuery.data.lat}
              lng={Number.isFinite(lng) ? lng : locationQuery.data.lng}
              onChange={({ lat: nextLat, lng: nextLng }) => {
                form.setValue('lat', nextLat, { shouldValidate: true });
                form.setValue('lng', nextLng, { shouldValidate: true });
              }}
            />

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving changes...' : 'Save changes'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete location'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Media upload</CardTitle>
          <CardDescription>Upload images to local API storage (`/uploads`).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={uploadKind}
              onChange={(event) => setUploadKind(event.target.value as MediaKind)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="GALLERY">Gallery</option>
              <option value="COVER">Cover</option>
            </select>
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
            />
            <Button onClick={() => uploadMutation.mutate()} disabled={uploadMutation.isPending || !selectedFile}>
              {uploadMutation.isPending ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" />
                  Upload image
                </>
              )}
            </Button>
          </div>

          {locationQuery.data.coverUrl ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Cover</p>
              <img
                src={locationQuery.data.coverUrl}
                alt="Location cover"
                loading="lazy"
                className="h-56 w-full rounded-md object-cover"
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm font-medium">Gallery</p>
            {locationQuery.data.media.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                No media uploaded yet.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {locationQuery.data.media.map((media) => (
                  <div key={media.id} className="space-y-2 rounded-md border border-border p-2">
                    <img
                      src={media.url}
                      alt={`${media.kind.toLowerCase()} media`}
                      loading="lazy"
                      className="h-40 w-full rounded-md object-cover"
                    />
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">{media.kind}</Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deleteMediaMutation.isPending}
                        onClick={() => deleteMediaMutation.mutate({ mediaId: media.id })}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Verification PIN settings</CardTitle>
          <CardDescription>
            Configure optional PIN fallback for users who cannot pass GPS proximity checks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {verificationSettingsQuery.isLoading ? <Skeleton className="h-24 w-full" /> : null}
          {verificationSettingsQuery.isError ? (
            <ErrorState
              description={formatApiError(
                verificationSettingsQuery.error,
                'Unable to load verification settings.',
              )}
              onRetry={() => void verificationSettingsQuery.refetch()}
            />
          ) : null}

          {verificationSettingsQuery.data ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={verificationSettingsQuery.data.pinModeEnabled ? 'default' : 'outline'}>
                  {verificationSettingsQuery.data.pinModeEnabled ? 'PIN mode enabled' : 'PIN mode disabled'}
                </Badge>
                <Badge variant="outline">
                  {verificationSettingsQuery.data.hasPin ? 'PIN configured' : 'No PIN configured'}
                </Badge>
                {verificationSettingsQuery.data.pinRotatesAt ? (
                  <Badge variant="outline">
                    Rotates at {new Date(verificationSettingsQuery.data.pinRotatesAt).toLocaleString()}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant={verificationSettingsQuery.data.pinModeEnabled ? 'outline' : 'default'}
                  onClick={() => updatePinModeMutation.mutate(!verificationSettingsQuery.data.pinModeEnabled)}
                  disabled={updatePinModeMutation.isPending}
                >
                  {updatePinModeMutation.isPending
                    ? 'Updating...'
                    : verificationSettingsQuery.data.pinModeEnabled
                      ? 'Disable PIN mode'
                      : 'Enable PIN mode'}
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-[1fr_150px_auto]">
                <Input
                  value={customPin}
                  onChange={(event) => setCustomPin(event.target.value)}
                  placeholder="Custom PIN (digits only, optional)"
                />
                <Input
                  type="number"
                  min={1}
                  max={720}
                  value={rotateHours}
                  onChange={(event) => setRotateHours(event.target.value)}
                  placeholder="Rotate hours"
                />
                <Button onClick={() => rotatePinMutation.mutate()} disabled={rotatePinMutation.isPending}>
                  {rotatePinMutation.isPending ? 'Rotating PIN...' : 'Rotate PIN'}
                </Button>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Public page quick actions</CardTitle>
          <CardDescription>Open this location in public view or in Maps.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={`/locations/${locationQuery.data.publicId}`}>Open public location</Link>
          </Button>
          <Button variant="outline" asChild>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${locationQuery.data.lat},${locationQuery.data.lng}`)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2"
            >
              <MapPin className="h-4 w-4" />
              Open in Maps
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium">{label}</label>
      {children}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
