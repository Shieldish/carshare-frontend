'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Clock, Loader2, AlertTriangle, Car, ShieldCheck } from 'lucide-react';
import { ApiError } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { formatNumber } from '@/lib/formatNumber';
import { Button, Card } from '@/app/components/ui';
import UnifiedPaymentModal from '@/app/components/payment/UnifiedPaymentModal';
import { currencyLabel, publicFetch, paymentErrorField, type PublicPaymentView, type PaymentErrorField } from '@/lib/payments';

/**
 * « Payer pour un proche » : page ouverte depuis un lien envoyé par WhatsApp/SMS. Aucun compte
 * n'est nécessaire ; seul le strict nécessaire est affiché (véhicule, dates, montants, prénom).
 */
function PayContent() {
  const t = useTranslations('money.publicPay');
  const tl = useTranslations('money.labels');
  const tToast = useTranslations('toast.errors');
  const params = useParams();
  const searchParams = useSearchParams();
  const token = params.token as string;
  const returningFromCard = searchParams.get('card') === 'return';

  const [view, setView] = useState<PublicPaymentView | null>(null);
  const [error, setError] = useState<'invalid' | 'expired' | 'generic' | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payErrorField, setPayErrorField] = useState<PaymentErrorField | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await publicFetch<PublicPaymentView>(`/api/public/pay/${encodeURIComponent(token)}`);
      setView(data);
      return data;
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? 'invalid' : e instanceof ApiError && e.status === 410 ? 'expired' : 'generic');
      return null;
    }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const tick = async () => {
      const data = await load();
      attempts += 1;
      // Retour de Stripe : la confirmation arrive par webhook, on revérifie quelques secondes.
      if (!cancelled && returningFromCard && data && data.status !== 'CAPTURED' && attempts < 10) {
        setTimeout(tick, 3000);
      }
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [load, returningFromCard]);

  const declare = async (provider: string, phoneNumber: string, transactionReference: string) => {
    setIsPaying(true);
    setPayError(null); setPayErrorField(null);
    try {
      const data = await publicFetch<PublicPaymentView>(`/api/public/pay/${encodeURIComponent(token)}/mobile-money`, {
        method: 'POST',
        body: JSON.stringify({ provider, phoneNumber, transactionReference }),
      });
      setView(data);
      setShowModal(false);
    } catch (e) {
      setPayError(apiErrorText(e, tToast, t('genericError'))); setPayErrorField(paymentErrorField(e));
    } finally {
      setIsPaying(false);
    }
  };

  const payByCard = async () => {
    setIsPaying(true);
    setPayError(null); setPayErrorField(null);
    try {
      const data = await publicFetch<{ redirectUrl: string }>(`/api/public/pay/${encodeURIComponent(token)}/card`, { method: 'POST', body: '{}' });
      window.location.href = data.redirectUrl;
    } catch (e) {
      setPayError(apiErrorText(e, tToast, t('genericError'))); setPayErrorField(paymentErrorField(e));
      setIsPaying(false);
    }
  };

  if (error) {
    return (
      <div className="max-w-md mx-auto p-6 text-center">
        <AlertTriangle className="w-12 h-12 mx-auto text-amber-500 mb-3" />
        <h1 className="text-xl font-bold text-foreground">{t(`errors.${error}Title`)}</h1>
        <p className="text-muted-foreground mt-2">{t(`errors.${error}Description`)}</p>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" /> {t('loading')}
      </div>
    );
  }

  const payable = view.status === 'PENDING' || view.status === 'AUTHORIZED';
  const formatDate = (value?: string) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

  return (
    <div className="max-w-xl mx-auto p-4 sm:p-6 md:p-8 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('title', { name: view.requesterFirstName })}</h1>
        <p className="text-muted-foreground mt-1">{t('subtitle')}</p>
      </div>

      <Card className="p-4 sm:p-6 space-y-4">
        {view.vehicle && (
          <div className="flex items-center gap-3">
            {view.vehicle.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={view.vehicle.imageUrl} alt="" className="w-20 h-14 object-cover rounded-md shrink-0" />
            ) : (
              <Car className="w-10 h-10 text-primary shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-foreground break-words">{view.vehicle.make} {view.vehicle.model} {view.vehicle.year}</p>
              <p className="text-sm text-muted-foreground">{formatDate(view.startDate)} → {formatDate(view.endDate)}</p>
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          {view.lines.map((line) => (
            <div key={line.key} className="flex justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{tl.has(`receiptLines.${line.key}`) ? tl(`receiptLines.${line.key}`) : line.key}</span>
              <span className="text-foreground whitespace-nowrap">{formatNumber(line.amount)} {currencyLabel(view.currency)}</span>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-border pt-2 text-lg font-bold text-primary">
            <span>{t('total')}</span>
            <span className="whitespace-nowrap">{formatNumber(view.amountTotal)} {currencyLabel(view.currency)}</span>
          </div>
        </div>
        {view.lines.some((l) => l.key === 'deposit') && <p className="text-xs text-muted-foreground">{t('depositNote')}</p>}
      </Card>

      {view.status === 'CAPTURED' && (
        <div className="flex items-start gap-3 rounded-lg border border-green-300 bg-green-50 p-4 text-green-900 dark:border-green-700 dark:bg-green-900/20 dark:text-green-200" role="status">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{t('paid', { name: view.requesterFirstName })}</p>
        </div>
      )}
      {view.status === 'PROCESSING' && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200" role="status">
          <Clock className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{t('underReview')}</p>
        </div>
      )}
      {/* Réservation annulée ou expirée (paiement FAILED, REFUNDED) : sans ce message, la page montrait
          le montant sans bouton ni explication. */}
      {!payable && view.status !== 'CAPTURED' && view.status !== 'PROCESSING' && !returningFromCard && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-4 text-foreground" role="status">
          <Clock className="w-5 h-5 shrink-0 mt-0.5 text-muted-foreground" />
          <p>{t('notPayable', { name: view.requesterFirstName })}</p>
        </div>
      )}
      {returningFromCard && view.status !== 'CAPTURED' && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> {t('cardConfirming')}</p>
      )}

      {payable && !returningFromCard && (
        <>
          {view.reviewNote && (
            <p className="text-sm text-amber-700 dark:text-amber-300">{view.reviewNote}</p>
          )}
          <Button size="lg" className="w-full" onClick={() => setShowModal(true)}>{t('payButton')}</Button>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {t('safety', { date: formatDate(view.expiresAt) })}
          </p>
        </>
      )}

      <UnifiedPaymentModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        amount={view.amountTotal}
        currency={currencyLabel(view.currency)}
        isLoading={isPaying}
        errorMessage={payError}
        errorField={payErrorField}
        onLocalPaymentSubmit={declare}
        onStripePaymentSubmit={payByCard}
      />
    </div>
  );
}

export default function PublicPayPage() {
  return (
    <Suspense fallback={null}>
      <PayContent />
    </Suspense>
  );
}
