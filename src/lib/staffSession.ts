/**
 * Session d'administration ouverte avec le code de double authentification. Le jeton est gardé
 * pour l'onglet seulement (sessionStorage) et envoyé dans l'en-tête X-Staff-Session.
 */
const KEY = 'staff_mfa_session';
export const STAFF_SESSION_HEADER = 'X-Staff-Session';
/** Émis quand le serveur réclame le code (session expirée ou absente). */
export const STAFF_MFA_EVENT = 'staff-mfa-required';

export function getStaffSession(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(KEY) : null;
  } catch {
    return null;
  }
}

export function setStaffSession(token: string) {
  try {
    window.sessionStorage.setItem(KEY, token);
  } catch {
    // Stockage indisponible : le code sera redemandé à la prochaine page.
  }
}

export function clearStaffSession() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // rien à effacer
  }
}

/** En-têtes d'un appel direct (hors apiClient) : connexion + session d'administration. */
export function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const staffSession = getStaffSession();
  if (staffSession) headers[STAFF_SESSION_HEADER] = staffSession;
  return headers;
}
