import { Platform } from "react-native";
import { tokenStorage, readLocal, writeLocal } from "./storage";
import { User } from "../../../packages/domain";
import { createSessionVault, SessionEnded } from "./session-vault";
export const API =
  (
    process.env.EXPO_PUBLIC_API_URL ||
    (__DEV__
      ? Platform.OS === "android"
        ? "http://127.0.0.1:8812"
        : "http://127.0.0.1:8812"
      : "https://api.invalid")
  ).replace(/\/$/, "") + "/api/v1";
const vault = createSessionVault<User>({
  ...tokenStorage,
  cache: user => writeLocal("last-user", user),
});
const expiredListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void) {
  expiredListeners.add(listener);
  return () => { expiredListeners.delete(listener); };
}
export const mediaHeaders = (): Record<string, string> =>
  vault.access() ? { Authorization: "Bearer " + vault.access() } : {};
export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 0,
  ) {
    super(code);
  }
}
export async function acceptSession(pair: {
  accessToken: string;
  refreshToken: string;
  user: User;
}) {
  return vault.accept(pair);
}
async function refresh() {
  const expected = vault.generation();
  try {
    return await vault.refresh(token => request(
          "/auth/native/refresh",
          "POST",
          { refreshToken: token },
          false,
        ));
  } catch (e) {
    if (e instanceof SessionEnded || expected !== vault.generation()) throw new ApiError("session_changed", 401);
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      const clearedGeneration = vault.generation() + 1;
      await clearSession();
      if (vault.generation() === clearedGeneration) expiredListeners.forEach(listener => listener());
    }
    throw e;
  }
}
export async function restoreSession(): Promise<User | null> {
  try {
    return await refresh();
  } catch (e) {
    if (!(e instanceof ApiError) || ![401,403].includes(e.status))
      return readLocal<User | null>("last-user", null);
    return null;
  }
}
export async function request<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
  headers: Record<string, string> = {},
  expected = vault.generation(),
): Promise<T> {
  const ensureCurrent = () => { if (expected !== vault.generation()) throw new ApiError("session_changed", 401); };
  ensureCurrent();
  const localPreview = process.env.EXPO_PUBLIC_LOCAL_PREVIEW === "1" && /^http:\/\/127\.0\.0\.1:8812\/api\/v1$/.test(API);
  if (!__DEV__ && !localPreview && !API.startsWith("https://"))
    throw new ApiError("insecure_server");
  let r: Response;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),65000);
  try {
    r = await fetch(API + path, {
      signal:controller.signal,
      method,
      headers: {
        "Content-Type": "application/json",
        ...mediaHeaders(),
        ...headers,
      },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
  } catch {
    throw new ApiError("network");
  } finally {clearTimeout(timer)}
  ensureCurrent();
  if (r.status === 401 && retry && (!path.startsWith("/auth/") || path === "/auth/logout")) {
    await refresh();
    ensureCurrent();
    return request(path, method, body, false, headers, expected);
  }
  let data;
  try {
    data = await r.json();
  } catch {
    throw new ApiError("network", r.status);
  }
  ensureCurrent();
  if (!r.ok) throw new ApiError(data.error || "network", r.status);
  return data;
}
export async function clearSession() {
  await vault.clear();
}
