'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Printer, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/formatNumber';
import { Button } from '@/app/components/ui';
import { currencyLabel, type Receipt, receiptTitle } from '@/lib/payments';

/**
 * Reçu électronique (BRB 008/SP/2026, art. 20) : références complètes de la transaction.
 * « Imprimer » permet aussi d'enregistrer en PDF depuis le navigateur.
 */
export default function ReceiptPage() {
  const params = useParams();
  const id = params.id as string;
  const t = useTranslations('money.receipts');
  const tMoney = useTranslations('money');
  const tl = useTranslations('money.labels');
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.push(`/login?redirect=/receipts/${id}`);
      return;
    }
    apiClient.get(`/api/receipts/${id}`)
      .then(setReceipt)
      .catch((e) => setError(e instanceof Error ? e.message : t('loadError')));
  }, [id, user, isAuthLoading, router, t]);

  if (error) {
    return <p className="max-w-2xl mx-auto p-6 text-destructive">{error}</p>;
  }
  if (!receipt) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" /> {t('loading')}
      </div>
    );
  }

  const meta = receipt.meta ?? {};
  const metaRow = (label: string, value: unknown) =>
    value === null || value === undefined || value === '' ? null : (
      <div className="flex justify-between gap-4 py-1.5 text-sm">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="text-foreground text-right break-words min-w-0">{String(value)}</dd>
      </div>
    );
  const method = typeof meta.method === 'string' && tl.has(`methods.${meta.method}`) ? tl(`methods.${meta.method}`) : meta.method;
  const period = meta.startDate && meta.endDate
    ? `${new Date(String(meta.startDate)).toLocaleDateString()} → ${new Date(String(meta.endDate)).toLocaleDateString()}`
    : null;

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 print:hidden">
        <Link href="/receipts" className="flex items-center gap-2 text-primary hover:underline">
          <ArrowLeft className="w-4 h-4" /> {t('backToList')}
        </Link>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="w-4 h-4" /> {t('print')}
        </Button>
      </div>

      <article className="bg-card border border-border rounded-xl p-5 sm:p-8 shadow-sm print:shadow-none print:border-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4 mb-4">
          <div>
            <p className="text-xl font-bold text-primary">{receipt.issuerName}</p>
            <p className="text-sm text-muted-foreground">{t(`types.${receipt.type}`)}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-foreground">{t('number')} {receipt.receiptNumber}</p>
            <p className="text-muted-foreground">{new Date(receipt.issuedAt).toLocaleString()}</p>
          </div>
        </header>

        <p className="font-medium text-foreground mb-4 break-words">{receiptTitle(receipt, tMoney)}</p>

        {receipt.lines && receipt.lines.length > 0 && (
          <div className="mb-4">
            {receipt.lines.map((line, index) => (
              <div key={`${line.key}-${index}`} className="flex justify-between gap-4 py-1.5 text-sm">
                <span className="text-muted-foreground">{tl.has(`receiptLines.${line.key}`) ? tl(`receiptLines.${line.key}`) : line.key}</span>
                <span className="text-foreground whitespace-nowrap">{formatNumber(line.amount)} {currencyLabel(receipt.currency)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-between gap-4 border-t border-border pt-3 text-lg font-bold">
          <span>{t('total')}</span>
          <span className="whitespace-nowrap">{formatNumber(receipt.amount)} {currencyLabel(receipt.currency)}</span>
        </div>

        <dl className="mt-6 border-t border-border pt-3">
          {metaRow(t('recipient'), receipt.recipientName)}
          {metaRow(t('booking'), meta.bookingId ? `#${meta.bookingId}` : null)}
          {metaRow(t('vehicle'), meta.vehicle)}
          {metaRow(t('period'), period)}
          {metaRow(t('method'), method)}
          {metaRow(t('account'), meta.account)}
          {metaRow(t('reference'), meta.reference)}
          {metaRow(t('paidByThirdParty'), meta.paidByThirdParty ? t('yes') : null)}
        </dl>

        <p className="mt-6 text-xs text-muted-foreground">{t('legalNote')}</p>
      </article>
    </div>
  );
}
