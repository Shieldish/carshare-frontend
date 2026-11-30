'use client';

import { useEffect } from 'react';

/**
 * Suivi des erreurs (Sentry), le même que le serveur et l'app : actif seulement si
 * NEXT_PUBLIC_SENTRY_DSN est fourni. La bibliothèque n'est téléchargée que dans ce cas. Aucune
 * donnée personnelle envoyée (pas d'adresse IP, pas de contenu des formulaires).
 */
const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

let ready: Promise<typeof import('@sentry/browser') | null> | null = null;

function sentry() {
  if (!DSN) return Promise.resolve(null);
  if (!ready) {
    ready = import('@sentry/browser').then((Sentry) => {
      Sentry.init({
        dsn: DSN,
        environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || 'production',
        sendDefaultPii: false,
        tracesSampleRate: 0,
      });
      return Sentry;
    }).catch(() => null);
  }
  return ready;
}

/** Signale une erreur attrapée (sans effet si Sentry n'est pas configuré). */
export function reportError(error: unknown) {
  void sentry().then((Sentry) => Sentry?.captureException(error));
}

/** Monté une fois dans la mise en page : active le suivi des erreurs non attrapées. */
export function ErrorReporting() {
  useEffect(() => {
    void sentry();
  }, []);
  return null;
}
