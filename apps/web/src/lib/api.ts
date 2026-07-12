import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { type AuthResponseDTO } from "@prospectflow/shared";

const STORAGE_KEY = "prospectflow.session";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
}

export function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function storeSession(session: StoredSession): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export const api = axios.create({
  baseURL: "/api/v1",
  timeout: 60_000
});

let refreshPromise: Promise<string | null> | null = null;

export function shouldSkipTokenRefresh(url: string | undefined): boolean {
  if (!url) return false;
  return ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"]
    .some((route) => url.includes(route));
}

export function isAccessTokenStale(
  token: string,
  nowMs = Date.now(),
  leewayMs = 30_000
): boolean {
  try {
    const encodedPayload = token.split(".")[1];
    if (!encodedPayload) return false;
    const normalized = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" && payload.exp * 1_000 <= nowMs + leewayMs;
  } catch {
    return false;
  }
}

async function tryRefresh(): Promise<string | null> {
  const session = getStoredSession();
  if (!session?.refreshToken) return null;

  try {
    const { data } = await axios.post<AuthResponseDTO>("/api/v1/auth/refresh", {
      refreshToken: session.refreshToken
    });
    storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data.accessToken;
  } catch {
    clearSession();
    return null;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  refreshPromise = refreshPromise ?? tryRefresh();
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

api.interceptors.request.use(async (config) => {
  const session = getStoredSession();
  if (!session?.accessToken) return config;

  const accessToken =
    !shouldSkipTokenRefresh(config.url) && isAccessTokenStale(session.accessToken)
      ? await refreshAccessToken()
      : session.accessToken;
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retried?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !shouldSkipTokenRefresh(original.url)
    ) {
      original._retried = true;
      const newToken = await refreshAccessToken();

      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }

      window.dispatchEvent(new CustomEvent("prospectflow:logout"));
    }

    return Promise.reject(error);
  }
);

export function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (error.code === "ERR_NETWORK") return "Não foi possível conectar ao servidor";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Ocorreu um erro inesperado. Tente novamente.";
}
