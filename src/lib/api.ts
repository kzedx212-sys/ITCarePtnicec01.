import { auth } from './firebase';

// In-memory session token for Email/Password & Admin Portal login (never persisted in localStorage)
let inMemorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (inMemorySessionToken) {
    return inMemorySessionToken;
  }
  await auth.authStateReady();
  const fbUser = auth.currentUser;
  if (fbUser) {
    return fbUser.getIdToken();
  }
  return null;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { requireAuth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = await getActiveBearerToken();

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (options.requireAuth) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนดำเนินการ');
  }

  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok) {
    let message = `เกิดข้อผิดพลาด (${res.status})`;
    if (contentType.includes('application/json')) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (payload?.error) message = payload.error;
    }
    throw new Error(message);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadAuthenticatedFile(url: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  const token = await getActiveBearerToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error ?? 'ไม่สามารถดาวน์โหลดไฟล์ได้');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
