import { apiRequest } from './client';
import type { EventType } from './contracts';

const SESSION_STORAGE_KEY = 'tellthetruth-analytics-session-id';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const getAnalyticsSessionId = (): string => {
  const existing = localStorage.getItem(SESSION_STORAGE_KEY);
  if (existing) {
    return existing;
  }

  const created =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  localStorage.setItem(SESSION_STORAGE_KEY, created);
  return created;
};

export const trackEvent = (input: {
  accessToken?: string | null;
  eventType: EventType;
  locationPublicId: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ id: string; createdAt: string }> =>
  apiRequest<{ id: string; createdAt: string }>('events', {
    method: 'POST',
    headers: input.accessToken ? authHeaders(input.accessToken) : undefined,
    body: JSON.stringify({
      eventType: input.eventType,
      locationPublicId: input.locationPublicId,
      sessionId: getAnalyticsSessionId(),
      dedupeKey: input.dedupeKey,
      metadata: input.metadata,
    }),
  });

export const fireAndForgetEvent = (input: {
  accessToken?: string | null;
  eventType: EventType;
  locationPublicId: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}): void => {
  void trackEvent(input).catch(() => {
    // Analytics tracking is best-effort and should not break UX flows.
  });
};

