const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';
const API_ORIGIN = new URL(API_BASE_URL).origin;

export class ApiError extends Error {
  readonly status: number;
  readonly requestId?: string;

  constructor(message: string, status: number, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
  }
}

interface RequestOptions extends RequestInit {
  query?: Record<string, string | number | boolean | undefined>;
}

const createUrl = (path: string, query?: RequestOptions['query']): string => {
  const url = new URL(path.replace(/^\//, ''), `${API_BASE_URL}/`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
};

export const resolveApiAssetUrl = (url: string | null | undefined): string | null => {
  if (!url) {
    return null;
  }

  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  if (url.startsWith('/')) {
    return `${API_ORIGIN}${url}`;
  }

  return url;
};

export async function apiRequest<TResponse>(
  path: string,
  { query, headers, ...init }: RequestOptions = {},
): Promise<TResponse> {
  const isFormData = init.body instanceof FormData;
  const response = await fetch(createUrl(path, query), {
    ...init,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
  });

  const requestId = response.headers.get('x-request-id') ?? undefined;

  if (!response.ok) {
    let message = 'Unexpected API error';
    try {
      const body = (await response.json()) as { message?: string };
      if (typeof body.message === 'string') {
        message = body.message;
      }
    } catch {
      // Ignore JSON parsing errors for non-JSON responses.
    }
    throw new ApiError(message, response.status, requestId);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}
