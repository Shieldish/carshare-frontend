import { jwtDecode } from 'jwt-decode';

/**
 * Jetons de connexion du site.
 * - Jeton d'accès (`jwt_token`) : envoyé à chaque requête ; 24 h après la connexion, 1 h après un
 *   renouvellement.
 * - Jeton de renouvellement (`refresh_token`, 60 jours) : échangé sur /api/auth/refresh contre un
 *   nouveau couple quand le jeton d'accès expire ; il change à chaque usage.
 * Plusieurs onglets partagent ces jetons (localStorage) : un seul renouvelle à la fois, les autres
 * reprennent le jeton qu'il a enregistré (le serveur répond 409 REFRESH_IN_PROGRESS au second).
 */

export const ACCESS_TOKEN_KEY = 'jwt_token';
export const REFRESH_TOKEN_KEY = 'refresh_token';
/** Émis quand les jetons changent (renouvellement, « déconnecter les autres appareils »). */
export const AUTH_TOKENS_EVENT = 'carshare:auth-tokens';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return storage()?.getItem(ACCESS_TOKEN_KEY) ?? null;
}

export function getRefreshToken(): string | null {
  return storage()?.getItem(REFRESH_TOKEN_KEY) ?? null;
}

export function saveTokens(accessToken: string, refreshToken?: string | null) {
  const store = storage();
  if (!store) return;
  store.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    store.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
  window.dispatchEvent(new Event(AUTH_TOKENS_EVENT));
}

export function clearTokens() {
  const store = storage();
  store?.removeItem(ACCESS_TOKEN_KEY);
  store?.removeItem(REFRESH_TOKEN_KEY);
}

/** Jeton d'accès encore valable au moins `marginSeconds`. */
export function isAccessTokenUsable(token: string | null, marginSeconds = 30): boolean {
  if (!token) return false;
  try {
    const { exp } = jwtDecode<{ exp: number }>(token);
    return exp - marginSeconds > Date.now() / 1000;
  } catch {
    return false;
  }
}

let inFlight: Promise<string | null> | null = null;

/**
 * Renouvelle la connexion. Renvoie le nouveau jeton d'accès, ou null s'il faut se reconnecter
 * (pas de jeton de renouvellement, session fermée ou expirée). Un seul appel à la fois par onglet.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!inFlight) {
    inFlight = doRefresh().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function doRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const response = await fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    if (response.status === 409) {
      // Un autre onglet vient de renouveler : il a enregistré le nouveau couple.
      await new Promise((resolve) => setTimeout(resolve, 400));
      const latest = getRefreshToken();
      const access = getAccessToken();
      return latest && latest !== refreshToken && isAccessTokenUsable(access, 0) ? access : null;
    }
    if (!response.ok) return null;
    const data = (await response.json()) as { token?: string; refreshToken?: string };
    if (!data.token) return null;
    saveTokens(data.token, data.refreshToken);
    return data.token;
  } catch {
    // Hors connexion : on ne déconnecte pas, la requête échouera normalement.
    return getAccessToken();
  }
}

/** Jeton d'accès valable, renouvelé d'abord s'il est expiré (null : il faut se reconnecter). */
export async function ensureAccessToken(): Promise<string | null> {
  const token = getAccessToken();
  if (isAccessTokenUsable(token)) return token;
  if (!getRefreshToken()) return null;
  return refreshAccessToken();
}
