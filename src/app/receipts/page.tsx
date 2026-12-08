'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Receipt as ReceiptIcon, Loader2, ChevronRight } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/formatNumber';
import { Badge, Card, type BadgeVariant } from '@/app/components/ui';
import { currencyLabel, type Receipt, receiptTitle } from '@/lib/payments';

const TYPE_BADGE: Record<Receipt['type'], BadgeVariant> = {
  PAYMENT: 'info',
  PAYOUT: 'success',
  REFUND: 'warning',
};

/** Tous mes reçus électroniques : paiements, versements reçus, remboursements. */
export default function ReceiptsPage() {
  const t = useTranslations('money.receipts');
  const tMoney = useTranslations('money');
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.push('/login?redirect=/receipts');
      return;
    }
    apiClient.get('/api/users/me/receipts')
      .then(setReceipts)
      .catch((e) => setError(e instanceof Error ? e.message : t('loadError')));
  }, [user, isAuthLoading, router, t]);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 md:p-8">
      <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t('title')}</h1>
      <p className="text-muted-foreground mt-1 mb-6">{t('subtitle')}</p>

      {error && <p className="text-destructive">{error}</p>}
      {!receipts && !error && (
        <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin" /> {t('loading')}</div>
      )}
      {receipts && receipts.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">
          <ReceiptIcon className="w-10 h-10 mx-auto mb-3 opacity-50" />
          {t('empty')}
        </Card>
      )}
      {receipts && receipts.length > 0 && (
        <Card className="divide-y divide-border">
          {receipts.map((receipt) => (
            <Link key={receipt.id} href={`/receipts/${receipt.id}`} className="flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors">
              <ReceiptIcon className="w-5 h-5 text-primary shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground break-words">{receiptTitle(receipt, tMoney)}</p>
                <p className="text-xs text-muted-foreground">
                  {receipt.receiptNumber} · {new Date(receipt.issuedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-foreground whitespace-nowrap">{formatNumber(receipt.amount)} {currencyLabel(receipt.currency)}</p>
                <Badge variant={TYPE_BADGE[receipt.type]}>{t(`types.${receipt.type}`)}</Badge>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
