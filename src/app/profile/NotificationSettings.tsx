'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bell, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';

interface Preferences {
  pushMessages: boolean;
  pushBookings: boolean;
  pushPayments: boolean;
  pushAccount: boolean;
  smsCritical: boolean;
  pushAvailable: boolean;
  smsAvailable: boolean;
}

type PrefKey = 'pushMessages' | 'pushBookings' | 'pushPayments' | 'pushAccount' | 'smsCritical';

/**
 * Notifications (comme les réglages Airbnb) : ce qui arrive sur le téléphone, par catégorie, et
 * les SMS pour les événements importants. Les mêmes réglages que dans l'app ; la cloche du site
 * reçoit toujours tout.
 */
export default function NotificationSettings() {
  const t = useTranslations('profile.notificationSettings');
  const tToast = useTranslations('toast.errors');
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState<PrefKey | null>(null);

  useEffect(() => {
    let alive = true;
    (apiClient.get('/api/users/me/notification-preferences') as Promise<Preferences>)
      .then((p) => alive && setPrefs(p))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, []);

  const toggle = async (key: PrefKey) => {
    if (!prefs) return;
    const next = !prefs[key];
    setPrefs({ ...prefs, [key]: next });
    setSaving(key);
    try {
      setPrefs((await apiClient.put('/api/users/me/notification-preferences', { [key]: next })) as Preferences);
    } catch (error) {
      setPrefs((p) => (p ? { ...p, [key]: !next } : p));
      toast.error(apiErrorText(error, tToast, t('error')));
    } finally {
      setSaving(null);
    }
  };

  const rows: { key: PrefKey; label: string; hint: string; disabled?: boolean }[] = prefs ? [
    { key: 'pushMessages', label: t('messages'), hint: t('messagesHint') },
    { key: 'pushBookings', label: t('bookings'), hint: t('bookingsHint') },
    { key: 'pushPayments', label: t('payments'), hint: t('paymentsHint') },
    { key: 'pushAccount', label: t('account'), hint: t('accountHint') },
  ] : [];

  return (
    <div className="mt-8 bg-card rounded-2xl shadow-sm border border-border p-6">
      <h2 className="text-lg font-bold text-foreground flex items-center gap-2 mb-2">
        <Bell className="w-5 h-5 text-primary" />
        {t('title')}
      </h2>
      <p className="text-sm text-muted-foreground mb-4">{t('description')}</p>

      {prefs === null && !loadError && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> {t('loading')}
        </div>
      )}
      {loadError && <p className="text-sm text-destructive">{t('loadError')}</p>}

      {prefs && (
        <>
          <h3 className="text-sm font-semibold text-foreground">{t('pushTitle')}</h3>
          {!prefs.pushAvailable && <p className="text-xs text-muted-foreground mt-1">{t('pushSoon')}</p>}
          <ul className="mt-2 divide-y divide-border">
            {rows.map((row) => (
              <ToggleRow key={row.key} id={row.key} label={row.label} hint={row.hint} checked={prefs[row.key]}
                busy={saving === row.key} onToggle={() => toggle(row.key)} />
            ))}
          </ul>

          <h3 className="text-sm font-semibold text-foreground mt-5">{t('smsTitle')}</h3>
          {!prefs.smsAvailable && <p className="text-xs text-muted-foreground mt-1">{t('smsSoon')}</p>}
          <ul className="mt-2">
            <ToggleRow id="smsCritical" label={t('sms')} hint={t('smsHint')} checked={prefs.smsCritical}
              busy={saving === 'smsCritical'} onToggle={() => toggle('smsCritical')} />
          </ul>
        </>
      )}
    </div>
  );
}

function ToggleRow({ id, label, hint, checked, busy, onToggle }: {
  id: string; label: string; hint: string; checked: boolean; busy: boolean; onToggle: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-medium text-foreground">{label}</p>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        disabled={busy}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
          checked ? 'bg-primary' : 'bg-muted-foreground/30'
        }`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </li>
  );
}
