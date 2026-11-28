export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }

  get isOffline(): boolean {
    return this.code === 'OFFLINE';
  }
}

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)cce_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: Omit<RequestInit, 'body'> & { body?: unknown } = {}
): Promise<T> {
  const { body, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  const token = csrfToken();
  if (token && !requestHeaders.has('X-CSRF-Token')) requestHeaders.set('X-CSRF-Token', token);

  if (!navigator.onLine) throw new ApiClientError(0, 'OFFLINE', 'You are offline. Live examination information requires an internet connection.');

  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    });
  } catch {
    throw new ApiClientError(0, 'OFFLINE', 'The server could not be reached. Check your connection and try again.');
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(response.status, error?.code || 'REQUEST_FAILED', error?.message || 'The request could not be completed.');
  }
  return payload as T;
}

export async function apiUpload<T = unknown>(path: string, formData: FormData): Promise<T> {
  const token = csrfToken();
  const headers = new Headers();
  if (token) headers.set('X-CSRF-Token', token);
  if (!navigator.onLine) throw new ApiClientError(0, 'OFFLINE', 'You are offline. Uploads require an internet connection.');

  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'same-origin',
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    });
  } catch {
    throw new ApiClientError(0, 'OFFLINE', 'The server could not be reached. Try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(response.status, error?.code || 'UPLOAD_FAILED', error?.message || 'Upload failed.');
  }
  return payload as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
