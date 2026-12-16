'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, MailCheck } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { Button } from '@/app/components/ui';

/** Même délai que le serveur entre deux envois à la même adresse. */
const RESEND_COOLDOWN_SECONDS = 60;

/**
 * « Renvoyer le lien » : le serveur répond toujours pareil (il ne dit pas si l'adresse est connue)
 * et n'envoie pas deux e-mails à moins d'une minute d'écart. Le bouton attend donc une minute.
 */
export function ResendVerificationButton({ email, startCoolingDown = false }: { email: string; startCoolingDown?: boolean }) {
  const t = useTranslations('auth.emailSent');
  const tToast = useTranslations('toast.errors');
  const locale = useLocale();
  const [cooldown, setCooldown] = useState(startCoolingDown ? RESEND_COOLDOWN_SECONDS : 0);
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    setIsSending(true);
    setStatus(null);
    try {
      await apiClient.post('/api/auth/verify-email/resend', { email: email.trim(), locale });
      setStatus({ ok: true, text: t('resent') });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setStatus({ ok: false, text: apiErrorText(error, tToast, tToast('unexpected')) });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" onClick={resend} disabled={isSending || cooldown > 0}>
        {isSending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {cooldown > 0 ? t('resendIn', { seconds: cooldown }) : t('resend')}
      </Button>
      {status && (
        <p role="status" className={`text-center text-small ${status.ok ? 'text-muted-foreground' : 'text-destructive'}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}

/**
 * Après l'inscription : aucun compte n'existe encore. La personne doit cliquer sur le lien reçu par
 * e-mail (valable 24 h) ; sans confirmation, l'inscription est effacée.
 */
export function EmailSentPanel({ email, onEdit, loginHref = '/login' }: { email: string; onEdit?: () => void; loginHref?: string }) {
  const t = useTranslations('auth.emailSent');
  return (
    <div className="space-y-5 text-center" aria-live="polite">
      <MailCheck className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
      <h2 className="font-display text-2xl font-bold text-foreground">{t('title')}</h2>
      <p className="text-body text-foreground">
        {t.rich('text', { email, strong: (chunks) => <strong className="break-all">{chunks}</strong> })}
      </p>
      <ul className="space-y-1 rounded-lg bg-muted px-4 py-3 text-left text-small text-muted-foreground">
        <li>{t('validity')}</li>
        <li>{t('spamHint')}</li>
      </ul>
      <ResendVerificationButton email={email} startCoolingDown />
      <div className="flex flex-col items-center gap-2 text-small sm:flex-row sm:justify-center sm:gap-6">
        {onEdit && (
          <button type="button" onClick={onEdit} className="font-medium text-primary hover:text-primary/80">
            {t('editEmail')}
          </button>
        )}
        <Link href={loginHref} className="font-medium text-primary hover:text-primary/80">{t('goToLogin')}</Link>
      </div>
    </div>
  );
}
