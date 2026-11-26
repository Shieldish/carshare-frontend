'use client';

import { useEffect, useState } from 'react';
import { apiClient } from './apiClient';

/**
 * Réglages publics de la plateforme (GET /api/public/site-config) : fonctionnalités actives,
 * contacts du support, prix du Premium et des boosts. Réglables depuis l'administration
 * (page Réglages) ; une fonctionnalité coupée est aussi refusée par le serveur.
 */
export interface SiteConfig {
  features: {
    cardPayments: boolean;
    boosts: boolean;
    premium: boolean;
    companyRegistration: boolean;
    shareLinks: boolean;
    diasporaPage: boolean;
  };
  contact: { phone: string; whatsapp: string; email: string };
  prices: { premiumMonth: number; premiumYear: number; boostStandard: number; boostPremium: number; boostUltra: number };
}

/** Valeurs tant que la configuration n'est pas chargée (ou si le serveur ne répond pas). */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  features: { cardPayments: true, boosts: true, premium: true, companyRegistration: true, shareLinks: true, diasporaPage: true },
  contact: { phone: '', whatsapp: '', email: '' },
  prices: { premiumMonth: 10000, premiumYear: 100000, boostStandard: 5000, boostPremium: 15000, boostUltra: 30000 },
};

let cache: SiteConfig | null = null;
let pending: Promise<SiteConfig> | null = null;

export function loadSiteConfig(): Promise<SiteConfig> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = (apiClient.get('/api/public/site-config') as Promise<SiteConfig>)
      .then((config) => {
        cache = {
          features: { ...DEFAULT_SITE_CONFIG.features, ...config.features },
          contact: { ...DEFAULT_SITE_CONFIG.contact, ...config.contact },
          prices: { ...DEFAULT_SITE_CONFIG.prices, ...config.prices },
        };
        return cache;
      })
      .catch(() => {
        pending = null;
        return DEFAULT_SITE_CONFIG;
      });
  }
  return pending;
}

/** À appeler après un changement de réglage depuis l'administration. */
export function invalidateSiteConfig() {
  cache = null;
  pending = null;
}

export function useSiteConfig(): { config: SiteConfig; loaded: boolean } {
  const [state, setState] = useState<{ config: SiteConfig; loaded: boolean }>(() =>
    cache ? { config: cache, loaded: true } : { config: DEFAULT_SITE_CONFIG, loaded: false });

  useEffect(() => {
    if (state.loaded) return;
    let active = true;
    loadSiteConfig().then((config) => {
      if (active) setState({ config, loaded: true });
    });
    return () => {
      active = false;
    };
  }, [state.loaded]);

  return state;
}

/** Numéro pour un lien wa.me : chiffres seulement. */
export function whatsappDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}
