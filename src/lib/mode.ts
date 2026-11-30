'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from './apiClient';

/**
 * Mode affiché, le même sur le site et l'app (enregistré sur le compte) : louer (RENTER) ou gérer
 * ses véhicules (HOST), comme « Passer en mode hôte » chez Airbnb. Seul un propriétaire (qui a
 * publié une voiture) peut passer en mode propriétaire ; les autres vont sur « Devenir
 * propriétaire ».
 */
export type MarketplaceMode = 'RENTER' | 'HOST';

/** Page d'accueil de chaque mode. */
export const MODE_HOME: Record<MarketplaceMode, string> = { RENTER: '/', HOST: '/dashboard/owner' };

export async function savePreferredMode(mode: MarketplaceMode) {
  await apiClient.put('/api/users/me/preferences', { preferredMode: mode });
}

export function useMarketplaceMode() {
  const { user, refreshUser } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const isHost = Boolean(user?.isHost);
  const mode: MarketplaceMode = isHost && user?.preferredMode === 'HOST' ? 'HOST' : 'RENTER';

  const switchMode = useCallback(async (target: MarketplaceMode) => {
    if (target === 'HOST' && !isHost) {
      router.push('/become-host');
      return;
    }
    setPending(true);
    try {
      await savePreferredMode(target);
      await refreshUser();
      router.push(MODE_HOME[target]);
    } finally {
      setPending(false);
    }
  }, [isHost, refreshUser, router]);

  return { mode, isHost, switchMode, pending };
}
