'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { setLocale } from '@/app/actions/setLocale';
import { useAuth } from '@/context/AuthContext';
import { isLocale, type Locale } from '@/i18n/config';
import { apiClient } from './apiClient';

/**
 * La langue suit le compte, comme le mode et comme dans l'app : choisie sur le téléphone, elle
 * est la même sur le site, et le serveur s'en sert pour les notifications.
 */
export async function saveAccountLocale(locale: Locale) {
  await apiClient.put('/api/users/me/preferences', { locale });
}

/**
 * À la connexion (une fois par compte) : la langue du compte s'applique au site ; un compte qui
 * n'en a pas encore reçoit celle du navigateur. Une seule fois, pour ne jamais contredire un
 * choix fait ensuite avec le sélecteur de langue.
 */
export function AccountLocaleSync() {
  const { user } = useAuth();
  const locale = useLocale();
  const router = useRouter();
  const syncedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!user || syncedFor.current === user.id) return;
    syncedFor.current = user.id;
    const account = user.locale;
    if (account && isLocale(account)) {
      if (account !== locale) {
        void setLocale(account).then(() => router.refresh());
      }
    } else if (isLocale(locale)) {
      saveAccountLocale(locale).catch(() => {
        // Hors connexion : le compte recevra la langue au prochain choix.
      });
    }
  }, [user, locale, router]);

  return null;
}
