'use client';

import { useTranslations } from 'next-intl';
import { Info } from 'lucide-react';
import { formatNumber } from '@/lib/formatNumber';
import type { BookingQuote } from '@/lib/payments';

/**
 * Détail du prix AVANT de payer (BRB 008/SP/2026, art. 16) : mêmes montants que ceux facturés
 * par le serveur, plus les règles d'annulation et de caution.
 */
export default function BookingQuoteSummary({ quote }: { quote: BookingQuote }) {
  const t = useTranslations('money.quote');
  const line = (label: string, amount: number, hint?: string) => (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-muted-foreground min-w-0">
        {label}
        {hint && <span className="block text-xs">{hint}</span>}
      </span>
      <span className="font-medium text-foreground whitespace-nowrap">{formatNumber(amount)} FBu</span>
    </div>
  );

  return (
    <div className="space-y-2">
      {line(t('rental', { days: quote.days, rate: formatNumber(quote.ratePerDay) }), quote.rentalAmount)}
      {line(t('serviceFee', { percent: Number(quote.commissionPercent) }), quote.platformFee - quote.paymentFee)}
      {quote.paymentFee > 0 && line(t('paymentFee'), quote.paymentFee)}
      {line(t('deposit'), quote.depositAmount, t('depositHint'))}
      <hr className="my-2 border-border" />
      <div className="flex justify-between gap-3 text-xl font-bold text-primary">
        <span>{t('total')}</span>
        <span className="whitespace-nowrap">{formatNumber(quote.totalAmount)} FBu</span>
      </div>
      <div className="mt-3 rounded-lg bg-muted p-3 text-xs text-muted-foreground space-y-1">
        <p className="flex items-start gap-1.5 font-medium text-foreground">
          <Info size={14} className="shrink-0 mt-0.5" />
          {t('policyTitle')}
        </p>
        <p>{t('freeCancellation', { hours: quote.freeCancellationHours })}</p>
        <p>{t('lateCancellation', { percent: quote.lateCancellationRefundPercent })}</p>
        <p>{t('escrow', { hours: quote.releaseDelayHours })}</p>
      </div>
    </div>
  );
}
