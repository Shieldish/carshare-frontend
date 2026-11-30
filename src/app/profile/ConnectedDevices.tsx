'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Laptop, Loader2, LogOut, MonitorSmartphone, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { saveTokens } from '@/lib/authTokens';
import { Badge, Button } from '@/app/components/ui';

interface DeviceSession {
  id: string;
  deviceName: string | null;
  platform: 'WEB' | 'ANDROID' | 'IOS' | 'OTHER';
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

/**
 * Appareils connectés (comme Google ou Facebook) : où le compte est ouvert, la déconnexion d'un
 * appareil, et « Déconnecter les autres appareils » (qui coupe aussi les anciennes versions de
 * l'app). Après cette dernière action, cet appareil reçoit de nouveaux jetons.
 */
export default function ConnectedDevices() {
  const t = useTranslations('profile.devices');
  const tToast = useTranslations('toast.errors');
  const locale = useLocale();
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = (await apiClient.get('/api/users/me/sessions')) as DeviceSession[];
      setSessions(list ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Kirundi : formats du Burundi (français) ; swahili : formats swahili si le navigateur les connaît.
  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale === 'rn' ? 'fr' : locale, {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso));

  const signOut = async (session: DeviceSession) => {
    setBusy(session.id);
    try {
      await apiClient.delete(`/api/users/me/sessions/${session.id}`);
      toast.success(t('signedOut'));
      await load();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('error')));
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    setBusy('others');
    try {
      const fresh = (await apiClient.post('/api/users/me/sessions/revoke-others', {})) as { token: string; refreshToken: string };
      saveTokens(fresh.token, fresh.refreshToken);
      toast.success(t('othersSignedOut'));
      await load();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('error')));
    } finally {
      setBusy(null);
    }
  };

  const others = (sessions ?? []).filter((s) => !s.current);

  return (
    <div className="mt-8 bg-card rounded-2xl shadow-sm border border-border p-6">
      <h2 className="text-lg font-bold text-foreground flex items-center gap-2 mb-2">
        <MonitorSmartphone className="w-5 h-5 text-primary" />
        {t('title')}
      </h2>
      <p className="text-sm text-muted-foreground mb-4">{t('description')}</p>

      {sessions === null && !loadError && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> {t('loading')}
        </div>
      )}
      {loadError && <p className="text-sm text-destructive">{t('loadError')}</p>}

      {sessions !== null && (
        <ul className="divide-y divide-border">
          {sessions.map((session) => {
            const Icon = session.platform === 'WEB' ? Laptop : Smartphone;
            return (
              <li key={session.id} className="flex items-center gap-3 py-3">
                <Icon className="w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground flex flex-wrap items-center gap-2">
                    <span className="truncate">{session.deviceName || t(`platform.${session.platform}`)}</span>
                    {session.current && <Badge variant="success">{t('current')}</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(`platform.${session.platform}`)} · {t('lastActive', { date: formatDate(session.lastUsedAt) })}
                  </p>
                </div>
                {!session.current && (
                  <Button type="button" variant="outline" size="sm" onClick={() => signOut(session)} disabled={busy !== null}>
                    {busy === session.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                    {t('signOut')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {sessions !== null && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{others.length > 0 ? t('othersHint') : t('onlyThisDevice')}</p>
          <Button type="button" variant="outline" size="sm" onClick={signOutOthers} disabled={busy !== null}>
            {busy === 'others' ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            {t('signOutOthers')}
          </Button>
        </div>
      )}
    </div>
  );
}
