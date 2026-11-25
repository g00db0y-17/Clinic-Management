import { auth } from './firebase';

// In-memory session token (never persisted to localStorage or sessionStorage)
let memorySessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getSessionToken(): string | null {
  return memorySessionToken;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, requireAuth = true } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (requireAuth) {
    if (memorySessionToken) {
      headers.Authorization = `Bearer ${memorySessionToken}`;
    } else {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new ApiError('Please sign in to continue.', 401);
      }
      // Retrieve fresh Firebase ID token in memory
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const serializedBody =
    body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);

  const res = await fetch(path, {
    method,
    headers,
    body: serializedBody,
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text || 'Unexpected server response.' };
  }

  if (!res.ok) {
    throw new ApiError(
      typeof parsed.error === 'string' ? parsed.error : `Request failed (${res.status})`,
      res.status,
      parsed
    );
  }

  return parsed as T;
}
