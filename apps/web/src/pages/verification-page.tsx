import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, LocateFixed, QrCode } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { fireAndForgetEvent } from '@/api/events-service';
import { createVerificationChallenge, issueVerificationPermit } from '@/api/verification-service';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/store/auth-store';
import { useVerificationStore } from '@/store/verification-store';

const toNumberOrNaN = (value: string): number => Number(value.trim());

export function VerificationPage() {
  const params = useParams<{ publicId: string }>();
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const savePermit = useVerificationStore((state) => state.savePermit);
  const existingPermit = useVerificationStore(
    (state) => (params.publicId ? state.permitsByLocationPublicId[params.publicId] : undefined),
  );

  const [locationPublicId, setLocationPublicId] = useState(params.publicId ?? '');
  const [userLat, setUserLat] = useState('');
  const [userLng, setUserLng] = useState('');
  const [pin, setPin] = useState('');

  const verifyMutation = useMutation({
    mutationFn: async () => {
      if (!accessToken) {
        throw new Error('Authentication required');
      }

      const trimmedPublicId = locationPublicId.trim();
      if (!trimmedPublicId) {
        throw new Error('Enter a location public ID.');
      }

      const latValue = toNumberOrNaN(userLat);
      const lngValue = toNumberOrNaN(userLng);

      if (!Number.isFinite(latValue) || !Number.isFinite(lngValue)) {
        throw new Error('Valid coordinates are required.');
      }

      const challenge = await createVerificationChallenge(accessToken, trimmedPublicId);
      const permit = await issueVerificationPermit(accessToken, {
        challengeId: challenge.challengeId,
        userLat: latValue,
        userLng: lngValue,
        pin: pin.trim() ? pin.trim() : undefined,
      });

      return permit;
    },
    onSuccess: (permit) => {
      savePermit({
        permitId: permit.permitId,
        locationId: permit.locationId,
        locationPublicId: permit.locationPublicId,
        method: permit.method,
        expiresAt: permit.expiresAt,
        distanceMeters: permit.distanceMeters,
        issuedAt: new Date().toISOString(),
      });

      fireAndForgetEvent({
        accessToken,
        eventType: 'VERIFY_SUCCESS',
        locationPublicId: permit.locationPublicId,
        dedupeKey: `verify:${permit.permitId}`,
        metadata: {
          method: permit.method,
          source: 'web',
        },
      });

      toast.success(`Verification successful (${permit.method})`);
      navigate(`/locations/${permit.locationPublicId}`, { replace: true });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Verification failed.',
      );
    },
  });

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLat(position.coords.latitude.toFixed(6));
        setUserLng(position.coords.longitude.toFixed(6));
      },
      (error) => {
        toast.error(`Could not get location: ${error.message}`);
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
      },
    );
  };

  if (!accessToken) {
    return (
      <EmptyState
        title="Login required"
        description="You need an account session to request a verification permit."
        actionLabel="Go to login"
        actionHref="/auth/login"
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Verify your visit</h1>
        <p className="text-muted-foreground">
          Simulate QR scan by entering location `publicId`, then submit GPS coordinates and optional PIN.
        </p>
      </div>

      {existingPermit ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              Active permit found
            </CardTitle>
            <CardDescription>
              Permit `{existingPermit.permitId}` valid until {new Date(existingPermit.expiresAt).toLocaleString()}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Badge>{existingPermit.method}</Badge>
              <Badge variant="outline">{existingPermit.distanceMeters}m away</Badge>
              <Button variant="outline" asChild>
                <Link to={`/locations/${existingPermit.locationPublicId}`}>Open location details</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Verification wizard</CardTitle>
          <CardDescription>Permit expires in 10 minutes after issuance.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">1. Location public ID (QR payload)</label>
            <div className="relative">
              <QrCode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={locationPublicId}
                onChange={(event) => setLocationPublicId(event.target.value)}
                className="pl-9"
                placeholder="e.g. central-brew-3fd2ac"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">2. GPS coordinates</label>
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <Input
                value={userLat}
                onChange={(event) => setUserLat(event.target.value)}
                placeholder="Latitude"
              />
              <Input
                value={userLng}
                onChange={(event) => setUserLng(event.target.value)}
                placeholder="Longitude"
              />
              <Button variant="outline" onClick={handleGetCurrentLocation}>
                <LocateFixed className="h-4 w-4" />
                Use GPS
              </Button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">3. Optional PIN fallback</label>
            <Input
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="PIN (only if location enables fallback)"
            />
          </div>

          {verifyMutation.isError ? (
            <ErrorState
              description={
                verifyMutation.error instanceof ApiError
                  ? verifyMutation.error.message
                  : verifyMutation.error instanceof Error
                    ? verifyMutation.error.message
                    : 'Verification failed.'
              }
            />
          ) : null}

          <Button onClick={() => verifyMutation.mutate()} disabled={verifyMutation.isPending}>
            {verifyMutation.isPending ? 'Verifying...' : 'Get review permit'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
