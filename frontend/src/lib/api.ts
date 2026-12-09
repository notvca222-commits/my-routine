import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import { handlePreviewApi, isLocalPreviewActive } from './previewMock';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const { requireAuth = true, headers, ...rest } = options;

  // Local unconfigured preview mode (strictly disabled once Supabase env vars are set)
  if (requireAuth && !isSupabaseConfigured() && isLocalPreviewActive()) {
    return handlePreviewApi<T>(path, rest);
  }

  const reqHeaders = new Headers(headers);

  if (!reqHeaders.has('Content-Type') && rest.body) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  if (requireAuth) {
    const supabase = getSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.access_token) {
      reqHeaders.set('Authorization', `Bearer ${session.access_token}`);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : {};

  if (!response.ok) {
    throw new ApiError(
      response.status,
      (data as { error?: string }).error || `เกิดข้อผิดพลาด (${response.status})`,
      (data as { details?: unknown }).details
    );
  }

  return data as T;
}
