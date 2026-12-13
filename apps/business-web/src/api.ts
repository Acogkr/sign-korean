const expiredListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void) { expiredListeners.add(listener); return () => { expiredListeners.delete(listener); }; }
let accountId: string | null = null;
let sessionEpoch = 0;
const channel = typeof window !== "undefined" && typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("sign-korean:account") : null;
function invalidateSession() {
  accountId = null; sessionEpoch++;
  expiredListeners.forEach(listener => listener());
}
// Only an account identifier is broadcast. Tokens stay in HttpOnly cookies.
export function bindAccount(id: string | null) {
  if (id === accountId) return;
  accountId = id; sessionEpoch++;
  channel?.postMessage({ accountId: id });
}
if (channel) channel.onmessage = ({ data }) => {
  if (data && (data.accountId === null || typeof data.accountId === "string") && data.accountId !== accountId) invalidateSession();
};
export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

// Locks are origin-wide. No credentials or refresh tokens enter browser storage.
async function withTabLock<T>(name: string, work: () => Promise<T>, required = false): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks)
    return navigator.locks.request("sign-korean:" + name, work);
  // Older browsers must sign in again rather than race single-use refresh tokens.
  if (required) throw new ApiError("session_expired", 401);
  return work();
}
async function fetchJson(path: string, method: string, body?: unknown, csrf = "", expectedAccount: string | null = null) {
  try {
    const response = await fetch("/api/v1" + path, {
      signal: AbortSignal.timeout(65000), method, credentials: "include",
      headers: { "Content-Type": "application/json", ...(expectedAccount ? { "X-Account-ID": expectedAccount } : {}), ...(method !== "GET" ? { "X-XSRF-TOKEN": csrf } : {}) },
      body: method !== "GET" ? JSON.stringify(body ?? {}) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new ApiError(data.error || "network", response.status);
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("network", 0);
  }
}
async function transport(path: string, method: string, body?: unknown, expectedAccount: string | null = null, epoch = sessionEpoch) {
  const check = () => { if (epoch !== sessionEpoch) throw new ApiError("session_changed", 409); };
  check();
  if (method === "GET") return fetchJson(path, method, undefined, "", expectedAccount);
  return withTabLock("write", async () => {
    // The cookie is scoped to /api/v1, so document.cookie at / cannot read it.
    // Obtain the current stable token from the server instead of caching per tab.
    for (let attempt = 0; ; attempt++) {
      check();
      const { csrfToken } = await fetchJson("/auth/csrf", "GET");
      check();
      try { return await fetchJson(path, method, body, csrfToken, expectedAccount); }
      catch (error) {
        // Rejection happens in the security filter before any write is executed.
        if (!(error instanceof ApiError) || error.code !== "csrf_rejected" || attempt > 0) throw error;
      }
    }
  });
}
let refreshing: { epoch: number; promise: Promise<void> } | null = null;
async function refreshAcrossTabs(expectedAccount: string | null, epoch: number) {
  if (refreshing?.epoch === epoch) return refreshing.promise;
  const promise = withTabLock("refresh", async () => {
    try { await transport("/me", "GET", undefined, expectedAccount, epoch); return; }
    catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
    await transport("/auth/web/refresh", "POST", {}, expectedAccount, epoch);
  }, true).finally(() => { if (refreshing?.epoch === epoch) refreshing = null; });
  refreshing = { epoch, promise };
  return promise;
}
// Capture before FileReader, queued saves, or other asynchronous preparation.
export function createAccountRequest(expectedAccount: string) {
  const epoch = sessionEpoch;
  return <T = any>(path: string, method = "GET", body?: unknown): Promise<T> => {
    if (epoch !== sessionEpoch || expectedAccount !== accountId) return Promise.reject(new ApiError("session_changed", 409));
    return request<T>(path, method, body);
  };
}
export async function request<T = any>(path: string, method = "GET", body?: unknown, retry = true): Promise<T> {
  const epoch = sessionEpoch;
  const expected = accountId;
  const publicPath = path.startsWith("/auth/") || path.startsWith("/terms/") || path === "/shops" || path.startsWith("/shops?") || path.startsWith("/media/") || (path === "/me" && method === "GET");
  if (!expected && !publicPath) throw new ApiError("session_changed", 409);
  const check = () => { if (epoch !== sessionEpoch) throw new ApiError("session_changed", 409); };
  try {
    let result;
    try { result = await transport(path, method, body, expected, epoch); }
    catch (error) {
      check();
      if (!(error instanceof ApiError) || error.status !== 401 || !retry || (path.startsWith("/auth/") && path !== "/auth/logout")) throw error;
      try { await refreshAcrossTabs(expected, epoch); }
      catch (refreshError) {
        check();
        // A temporary outage or rate limit is not proof that authentication expired.
        if (!(refreshError instanceof ApiError) || refreshError.status !== 401) throw refreshError;
        invalidateSession();
        throw new ApiError("session_expired", 401);
      }
      check();
      result = await transport(path, method, body, expected, epoch);
    }
    check();
    if ((path === "/me" && method === "GET") || path === "/auth/web/login") bindAccount(result.id);
    if (path === "/auth/logout" || (path === "/me" && method === "DELETE")) bindAccount(null);
    return result;
  } catch (error) {
    if (epoch === sessionEpoch && error instanceof ApiError && error.code === "session_changed") invalidateSession();
    throw error;
  }
}
export async function qaLogin(key: string, role = "merchant") {
  const res = await fetch("/api/v1/qa/login", {
    method: "POST", headers: { "Content-Type": "application/json", "X-QA-Key": key },
    body: JSON.stringify({ role, surface: "web" }),
  });
  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error, res.status);
  bindAccount(data.id);
  return data;
}
