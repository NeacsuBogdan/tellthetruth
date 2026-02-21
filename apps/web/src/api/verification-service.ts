import { apiRequest } from './client';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export interface VerificationChallengeResponse {
  challengeId: string;
  expiresAt: string;
  locationPublicId: string;
}

export interface VerificationPermitResponse {
  permitId: string;
  expiresAt: string;
  method: 'GPS' | 'GPS+PIN';
  distanceMeters: number;
  locationId: string;
  locationPublicId: string;
}

export interface VerificationSettingsResponse {
  locationId: string;
  pinModeEnabled: boolean;
  hasPin: boolean;
  pinRotatesAt: string | null;
}

export interface RotatePinResponse extends VerificationSettingsResponse {
  pin: string;
}

export const createVerificationChallenge = (
  accessToken: string,
  locationPublicId: string,
): Promise<VerificationChallengeResponse> =>
  apiRequest<VerificationChallengeResponse>('verification/challenge', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({ locationPublicId }),
  });

export const issueVerificationPermit = (
  accessToken: string,
  payload: {
    challengeId: string;
    userLat: number;
    userLng: number;
    pin?: string;
  },
): Promise<VerificationPermitResponse> =>
  apiRequest<VerificationPermitResponse>('verification/permit', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });

export const getOwnerVerificationSettings = (
  accessToken: string,
  locationId: string,
): Promise<VerificationSettingsResponse> =>
  apiRequest<VerificationSettingsResponse>(`owner/locations/${locationId}/verification-settings`, {
    headers: authHeaders(accessToken),
  });

export const updateOwnerVerificationSettings = (
  accessToken: string,
  locationId: string,
  payload: {
    pinModeEnabled: boolean;
  },
): Promise<VerificationSettingsResponse> =>
  apiRequest<VerificationSettingsResponse>(`owner/locations/${locationId}/verification-settings`, {
    method: 'PATCH',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });

export const rotateOwnerPin = (
  accessToken: string,
  locationId: string,
  payload: {
    pin?: string;
    rotateInHours?: number;
  },
): Promise<RotatePinResponse> =>
  apiRequest<RotatePinResponse>(`owner/locations/${locationId}/verification-settings/rotate-pin`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });
