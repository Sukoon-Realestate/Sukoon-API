import { isBackendEnabled, API_BASE_URL } from './config';
import { handleMockRequest } from './mockHandler';
import { BASE_PATH } from '../basePath';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  params?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  anonymous?: boolean;
}

export async function apiClient<T = unknown>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  // Route to dummy static data JSON files when backend is disabled in env var
  if (!isBackendEnabled()) {
    return handleMockRequest<T>(endpoint, options);
  }
  const { params, headers, body, anonymous = false, ...restOptions } = options;

  let url = `${API_BASE_URL}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    // The dashboard is Arabic-only; ask the API for Arabic messages.
    'Accept-Language': 'ar',
  };

  // Bind rejection handling to the credential used by this exact request.
  let requestToken: string | null = null;
  // Attach Bearer token if present in localStorage
  if (!anonymous && typeof window !== 'undefined') {
    const token = localStorage.getItem('sukoon_access_token');
    requestToken = token;
    if (token) {
      defaultHeaders['Authorization'] = `Bearer ${token}`;
    }
  }

  let finalBody: BodyInit | null | undefined;
  if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof FormData) && !(body instanceof Blob)) {
    finalBody = JSON.stringify(body);
  } else {
    finalBody = body as BodyInit | null | undefined;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      credentials: anonymous ? 'omit' : 'include',
      headers: {
        ...defaultHeaders,
        ...(headers as Record<string, string>),
      },
      body: finalBody,
      ...restOptions,
    });
  } catch {
    throw new Error('انقطع الاتصال ولم تتأكد النتيجة. حدّث السجل الأصلي قبل إعادة المحاولة.');
  }

  if (!anonymous && typeof window !== 'undefined' && localStorage.getItem('sukoon_access_token') !== requestToken) {
    throw new Error('تغيّرت جلسة الحساب. تم تجاهل الاستجابة السابقة.');
  }

  if (!response.ok) {
    let errorData: unknown = null;
    try {
      errorData = await response.json();
    } catch {
      errorData = { detail: response.statusText };
    }
    const errorMessage = errorData !== null && typeof errorData === 'object' && 'message' in errorData &&
      typeof errorData.message === 'string' && errorData.message.trim()
      ? errorData.message : 'حدث خطأ في الاتصال بالخادم';

    if (!anonymous && response.status === 401 && !endpoint.includes('/auth/login/') &&
        typeof window !== 'undefined' && localStorage.getItem('sukoon_access_token') === requestToken) {
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('sukoon_access_token');
          localStorage.removeItem('sukoon_admin_auth');
          localStorage.removeItem('sukoon_user');
        } catch {}
        window.dispatchEvent(new Event('auth:unauthorized'));
        const loginPath = `${BASE_PATH}/login`;
        if (window.location.pathname !== loginPath) {
          // A rejected credential requires a full document reload to discard private client state.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = loginPath;
        }
      }
    }

    throw new ApiError(response.status >= 500 ? 'لم تتأكد نتيجة العملية على الخادم. حدّث السجل الأصلي قبل إعادة المحاولة.' : errorMessage, response.status);
  }

  const json: unknown = await response.json();
  if (!anonymous && typeof window !== 'undefined' && localStorage.getItem('sukoon_access_token') !== requestToken) {
    throw new Error('تغيّرت جلسة الحساب. تم تجاهل الاستجابة السابقة.');
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('استجابة الخادم غير صالحة.');
  }
  const envelope = json as Record<string, unknown>;
  if (Object.keys(envelope).length !== 2 || typeof envelope.message !== 'string' ||
      !envelope.message.trim() || !('data' in envelope) ||
      (envelope.data !== null && typeof envelope.data !== 'object')) {
    throw new Error('استجابة الخادم غير صالحة.');
  }
  // Keep the dashboard's typed page model while the HTTP body is an array.
  const pageHeaders = ['X-Page', 'X-Per-Page', 'X-Total-Count', 'X-Total-Pages', 'X-Next-Page', 'X-Previous-Page'];
  if (Array.isArray(envelope.data) && pageHeaders.some(name => response.headers.has(name))) {
    const integer = (name: string, minimum: number): number => {
      const raw = response.headers.get(name);
      if (raw === null || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < minimum) {
        throw new Error('بيانات التصفح من الخادم غير صالحة.');
      }
      return Number(raw);
    };
    const page = integer('X-Page', 1);
    const per_page = integer('X-Per-Page', 1);
    const total_pages = integer('X-Total-Pages', 1);
    const count = integer('X-Total-Count', 0);
    const next = response.headers.has('X-Next-Page') ? integer('X-Next-Page', 1) : null;
    const previous = response.headers.has('X-Previous-Page') ? integer('X-Previous-Page', 1) : null;
    if (page > total_pages || total_pages !== Math.max(1, Math.ceil(count / per_page)) ||
        envelope.data.length > per_page ||
        (next !== null && (next !== page + 1 || next > total_pages)) ||
        (previous !== null && previous !== page - 1)) {
      throw new Error('بيانات التصفح من الخادم غير صالحة.');
    }
    return { results: envelope.data, count, page, per_page, total_pages,
      next: next === null ? null : `?page=${next}`,
      previous: previous === null ? null : `?page=${previous}`,
    } as T;
  }
  return envelope.data as T;
}
