import type { components } from '@dacn/contracts';

export type User = components['schemas']['UserSummaryDto'];
export type LoginInput = components['schemas']['LoginDto'];
export type LoginResponse = components['schemas']['LoginResponseDto'];

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
  }
}

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3101/api/v1';
const TOKEN_KEY = 'accessToken';
let authFailureHandler: (() => void) | undefined;

export function setAuthFailureHandler(handler: () => void) {
  authFailureHandler = handler;
  return () => { if (authFailureHandler === handler) authFailureHandler = undefined; };
}

export function getAccessToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${apiBase}${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (path !== '/auth/login' && (response.status === 401 || body.code === 'ACCOUNT_DISABLED')) authFailureHandler?.();
    throw new ApiError(response.status, body.code ?? 'REQUEST_FAILED', body.message ?? 'Không thể xử lý yêu cầu.', body.details);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  const token = getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${apiBase}${path}`, { headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401 || body.code === 'ACCOUNT_DISABLED') authFailureHandler?.();
    throw new ApiError(response.status, body.code ?? 'REQUEST_FAILED', body.message ?? 'Không thể tải tệp.');
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
