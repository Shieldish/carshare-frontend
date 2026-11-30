'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/errorReporting';

/**
 * Dernier filet : une erreur qui fait tomber toute la page. Signalée au suivi des erreurs (si
 * configuré), puis un message simple en 4 langues (les traductions ne sont plus disponibles ici).
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <html lang="fr">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', textAlign: 'center', background: '#FAF9F6', color: '#1F2937' }}>
        <h1 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>Une erreur est survenue · Something went wrong</h1>
        <p style={{ color: '#6B7280', marginBottom: '1.5rem' }}>Hitilafu imetokea · Habaye ikosa</p>
        <button
          type="button"
          onClick={reset}
          style={{ background: '#1B6B4A', color: '#fff', border: 0, borderRadius: '9999px', padding: '0.6rem 1.4rem', cursor: 'pointer' }}
        >
          Réessayer · Try again
        </button>
      </body>
    </html>
  );
}
