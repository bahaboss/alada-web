import type { ApiResponse } from '@alada/shared';

function resolveDefaultOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    const isLocalHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.');
    if (isLocalHost) {
      const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
      return `${protocol}//${host}:4000`;
    }
    return window.location.origin;
  }
  return 'http://localhost:4000';
}

const DEFAULT_ORIGIN = resolveDefaultOrigin();

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ??
  `${DEFAULT_ORIGIN}/api`;

export const SOCKET_BASE_URL: string =
  (import.meta.env.VITE_SOCKET_URL as string | undefined)?.replace(/\/+$/, '') ?? DEFAULT_ORIGIN;

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let accessTokenGetter: () => string | null = () => null;
let unauthorizedHandler: (() => void) | null = null;

export function bindApiAuthCallbacks(callbacks: {
  getToken: () => string | null;
  onUnauthorized?: () => void;
}): void {
  accessTokenGetter = callbacks.getToken;
  unauthorizedHandler = callbacks.onUnauthorized ?? null;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, query, headers: customHeaders, ...rest } = options;
  const token = accessTokenGetter();

  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...rest,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Serwer bilen baglanyşyk ýok. Tor birikmäňizi barlaň.',
    );
  }

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success) {
    if (response.status === 401) {
      unauthorizedHandler?.();
    }
    const errCode = payload && !payload.success ? payload.error.code : 'HTTP_ERROR';
    const errMessage =
      payload && !payload.success
        ? payload.error.message
        : 'Sorag ýerine ýetirilende ýalňyşlyk ýüze çykdy';
    const errDetails = payload && !payload.success ? payload.error.details : undefined;
    throw new ApiClientError(response.status, errCode, errMessage, errDetails);
  }

  return payload.data;
}

export const apiClient = {
  get: <T>(path: string, query?: RequestOptions['query'], options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'GET', query }),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
} as const;
