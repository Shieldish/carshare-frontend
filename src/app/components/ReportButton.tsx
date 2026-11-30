'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Flag, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from '@/app/components/ui';

export type ReportTarget = 'VEHICLE' | 'USER' | 'CONVERSATION';
const REASONS = ['SCAM', 'OFF_PLATFORM_PAYMENT', 'INAPPROPRIATE', 'FAKE_LISTING', 'SAFETY', 'SPAM', 'OTHER'] as const;

/**
 * « Signaler » (comme Airbnb) : une annonce, un utilisateur ou une conversation. Confidentiel : la
 * personne signalée ne sait pas qui l'a signalée. Même liste de motifs que dans l'app.
 */
export default function ReportButton({ targetType, targetId, className }: { targetType: ReportTarget; targetId: number; className?: string }) {
  const t = useTranslations('report');
  const tToast = useTranslations('toast.errors');
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  const start = () => {
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setOpen(true);
  };

  const send = async () => {
    if (!reason) return;
    setSending(true);
    try {
      await apiClient.post('/api/reports', { targetType, targetId, reason, details: details.trim() || undefined });
      toast.success(t('sent'));
      setOpen(false);
      setReason('');
      setDetails('');
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('error')));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button type="button" onClick={start}
        className={`inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive hover:underline ${className ?? ''}`}>
        <Flag className="h-3.5 w-3.5" aria-hidden />
        {t(`action.${targetType}`)}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="report-title">
        <DialogHeader onClose={() => setOpen(false)}>
          <DialogTitle id="report-title">{t(`action.${targetType}`)}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground mb-3">{t('intro')}</p>
          <fieldset>
            <legend className="text-sm font-medium text-foreground mb-2">{t('reasonLabel')}</legend>
            <div className="space-y-1.5">
              {REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)}
                    className="h-4 w-4 accent-[rgb(var(--primary))]" />
                  {t(`reasons.${r}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="report-details" className="mt-4 block text-sm font-medium text-foreground">{t('detailsLabel')}</label>
          <textarea id="report-details" value={details} onChange={(e) => setDetails(e.target.value.slice(0, 1000))} rows={3}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t('cancel')}</Button>
          <Button variant="destructive" onClick={send} disabled={!reason || sending}>
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('send')}
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
