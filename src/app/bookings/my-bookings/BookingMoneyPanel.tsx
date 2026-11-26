'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CreditCard, Clock, Ban, Receipt, MessageSquareWarning, Undo2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { formatNumber } from '@/lib/formatNumber';
import { Button, ConfirmDialog } from '@/app/components/ui';
import UnifiedPaymentModal from '@/app/components/payment/UnifiedPaymentModal';
import {
  declareMobileMoney,
  getCancellationPreview,
  type CancellationQuote,
  type DeclaredProvider,
  type PaymentDetails,
  type Refund,
  type PaymentErrorField,
  paymentErrorField,
} from '@/lib/payments';

type Props = {
  bookingId: number;
  bookingStatus: string;
  payment: { id: string; status: string } | null;
  totalPrice: number;
  refunds: Refund[];
  onChanged: () => void;
};

/**
 * L'argent d'une réservation, côté client : payer (Mobile Money, carte, ou par un proche),
 * suivre la vérification, annuler en connaissant le remboursement, voir caution et remboursements.
 */
export default function BookingMoneyPanel({ bookingId, bookingStatus, payment, totalPrice, refunds, onChanged }: Props) {
  const t = useTranslations('money.booking');
  const tl = useTranslations('money.labels');
  const tToast = useTranslations('toast.errors');
  const [showPay, setShowPay] = useState(false);
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payErrorField, setPayErrorField] = useState<PaymentErrorField | null>(null);
  const [preview, setPreview] = useState<CancellationQuote | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const canPay = bookingStatus === 'PENDING' && payment?.status === 'PENDING';
  const underReview = payment?.status === 'PROCESSING';
  const canCancel = payment?.status === 'CAPTURED' && bookingStatus === 'CONFIRMED';
  // Un reçu n'existe qu'une fois l'argent validé ou remboursé : pas pendant la vérification ni après un échec.
  const hasReceipts = payment?.status === 'CAPTURED' || payment?.status === 'REFUNDED';

  const openPayment = async () => {
    setPayError(null);
    setPayErrorField(null);
    setShowPay(true);
    if (payment) {
      // Motif d'un éventuel refus précédent, pour que le client corrige son code.
      apiClient.get(`/api/payments/${payment.id}`).then(setDetails).catch(() => setDetails(null));
    }
  };

  const handleDeclare = async (provider: string, phoneNumber: string, code: string) => {
    setIsPaying(true);
    setPayError(null);
    setPayErrorField(null);
    try {
      const result = await declareMobileMoney({ bookingId, provider: provider as DeclaredProvider, phoneNumber, transactionReference: code });
      setShowPay(false);
      toast.success(result.status === 'PROCESSING' ? t('declaredUnderReview') : t('paymentValidated'), { duration: 6000 });
      onChanged();
    } catch (error) {
      setPayError(apiErrorText(error, tToast, t('genericError'))); setPayErrorField(paymentErrorField(error));
    } finally {
      setIsPaying(false);
    }
  };

  const handleCard = async () => {
    setIsPaying(true);
    setPayError(null);
    setPayErrorField(null);
    try {
      const response = await apiClient.post(`/api/payments/booking/${bookingId}/initiate-online-payment`, {});
      if (response?.redirectUrl) {
        sessionStorage.setItem('paymentSource', 'booking');
        window.location.href = response.redirectUrl;
        return;
      }
      throw new Error(t('genericError'));
    } catch (error) {
      setPayError(apiErrorText(error, tToast, t('genericError'))); setPayErrorField(paymentErrorField(error));
      setIsPaying(false);
    }
  };

  const openCancel = async () => {
    setIsLoadingPreview(true);
    try {
      setPreview(await getCancellationPreview(bookingId));
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('genericError')));
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const confirmCancel = async () => {
    setIsCancelling(true);
    try {
      await apiClient.put(`/api/bookings/${bookingId}/status`, { status: 'CANCELLED' });
      toast.success(t('cancelled'));
      setPreview(null);
      onChanged();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('genericError')));
    } finally {
      setIsCancelling(false);
    }
  };

  const previewText = (() => {
    if (!preview) return '';
    if (!preview.allowed) return t('cancelNotAllowed');
    const refund = `${formatNumber(preview.renterRefund)} FBu`;
    if (preview.reasonCode === 'LATE_CANCELLATION') {
      return t('cancelLate', { refund, kept: `${formatNumber(preview.ownerShare + preview.platformKeeps)} FBu` });
    }
    return t('cancelFree', { refund });
  })();

  const hasAnything = canPay || underReview || canCancel || refunds.length > 0 || (payment && payment.status !== 'PENDING');
  if (!hasAnything) return null;

  return (
    <div className="mb-3 space-y-3">
      {canPay && (
        <Button onClick={openPayment} className="w-full">
          <CreditCard className="w-4 h-4" />
          {t('payNow')}
        </Button>
      )}

      {underReview && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200" role="status">
          <Clock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{t('underReview')}</span>
        </div>
      )}

      {refunds.length > 0 && (
        <ul className="space-y-1.5 rounded-lg bg-muted p-3 text-sm">
          {refunds.map((refund) => (
            <li key={refund.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="flex items-center gap-1.5 text-foreground">
                <Undo2 className="w-4 h-4 shrink-0 text-primary" />
                {tl(`refundReasons.${refund.reason}`)}
              </span>
              <span className="whitespace-nowrap font-medium">
                {formatNumber(refund.amount)} FBu · {tl(`refundStatuses.${refund.status}`)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {canCancel && (
          <button type="button" onClick={openCancel} disabled={isLoadingPreview} className="flex items-center gap-1.5 text-destructive hover:underline disabled:opacity-50">
            {isLoadingPreview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
            {t('cancel')}
          </button>
        )}
        {hasReceipts && (
          <Link href="/receipts" className="flex items-center gap-1.5 text-muted-foreground hover:text-primary hover:underline">
            <Receipt className="w-4 h-4" />
            {t('receipts')}
          </Link>
        )}
        {payment && payment.status !== 'PENDING' && (
          <Link href={`/payments/complaints?bookingId=${bookingId}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-primary hover:underline">
            <MessageSquareWarning className="w-4 h-4" />
            {t('reportProblem')}
          </Link>
        )}
      </div>

      <UnifiedPaymentModal
        isOpen={showPay}
        onClose={() => setShowPay(false)}
        amount={details?.amountTotal ?? totalPrice}
        currency="FBu"
        isLoading={isPaying}
        errorMessage={payError}
        errorField={payErrorField}
        onLocalPaymentSubmit={handleDeclare}
        onStripePaymentSubmit={handleCard}
        paymentId={payment?.id ?? null}
        reviewNote={details?.reviewNote ?? null}
      />

      <ConfirmDialog
        open={preview !== null}
        onClose={() => setPreview(null)}
        onConfirm={preview?.allowed ? confirmCancel : () => setPreview(null)}
        title={t('cancelTitle')}
        message={previewText}
        confirmLabel={preview?.allowed ? t('cancelConfirm') : t('close')}
        cancelLabel={t('keepBooking')}
        tone={preview?.allowed ? 'destructive' : 'primary'}
        loading={isCancelling}
      />
    </div>
  );
}
