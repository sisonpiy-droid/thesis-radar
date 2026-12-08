'use client';

import { useEffect } from 'react';

// Starts an isolated, expiring visitor session (no login) and transparently retries a mutation once
// if the server answers 401 AUTH_REQUIRED (for example after the visitor session expired).

let installed = false;
let starting: Promise<boolean> | null = null;

function startVisitorSession(): Promise<boolean> {
  if (!starting) {
    starting = fetch('/api/session/visitor', { method: 'POST', credentials: 'same-origin' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        setTimeout(() => {
          starting = null;
        }, 2000);
      });
  }
  return starting;
}

function installFetchRetry() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await original(input, init);
    if (res.status !== 401) return res;
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes('/api/') || url.includes('/api/session/visitor') || url.includes('/api/auth/')) return res;
    let code = '';
    try {
      code = ((await res.clone().json()) as { code?: string }).code ?? '';
    } catch {
      /* not JSON */
    }
    if (code !== 'AUTH_REQUIRED') return res;
    const ok = await startVisitorSession();
    return ok ? original(input, init) : res;
  };
}

export function VisitorSessionBootstrap() {
  useEffect(() => {
    installFetchRetry();
    void startVisitorSession();
  }, []);
  return null;
}
