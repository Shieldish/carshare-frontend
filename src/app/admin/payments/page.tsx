'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, XCircle, Loader2, RefreshCw, Wallet, Undo2, Lock, MessageSquareWarning, ShieldAlert, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { formatNumber } from '@/lib/formatNumber';
import {
  Badge, Button, Card, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, Input, Label, StatCard, FieldError, FormAlert,
  type BadgeVariant,
} from '@/app/components/ui';
import { useFieldErrors } from '@/lib/formErrors';
import type { Complaint, Payout, Refund, Settlement } from '@/lib/payments';
import { useAdminAccess } from '../AdminAccessContext';
import ReadOnlyNotice from '../ReadOnlyNotice';

type Summary = {
  mode: string;
  paymentsToReview: number;
  paymentsToReviewLate: number;
  payoutsToSend: number;
  payoutsAwaitingAccount: number;
  payoutsFailed: number;
  refundsToSend: number;
  refundsFailed: number;
  settlementsHeld: number;
  settlementsPastLegalDeadline: number;
  complaintsOpen: number;
  complaintsOverdue: number;
  amountInEscrow: number;
  payoutsToSendAmount: number;
  refundsToSendAmount: number;
};

type ReviewItem = {
  paymentId: string;
  purpose: string;
  amount: number;
  currency: string;
  method: string | null;
  payerPhone: string | null;
  transactionReference: string | null;
  declaredAt: string | null;
  late: boolean;
  paidByThirdParty: boolean;
  booking: { id: number; vehicleName: string } | null;
  payerName: string | null;
};

type Tab = 'reviews' | 'payouts' | 'refunds' | 'settlements' | 'complaints';

type PendingAction = {
  title: string;
  label: string;
  required: boolean;
  confirmLabel: string;
  tone: 'primary' | 'destructive';
  run: (value: string) => Promise<unknown>;
};

const dateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '—';

/**
 * Poste de pilotage de l'argent. En mode « manuel » (tant qu'aucun prestataire n'est branché),
 * c'est ici que l'équipe vérifie les paiements sur le relevé marchand, puis exécute et marque
 * comme faits les versements aux propriétaires et les remboursements aux clients.
 */
export default function AdminPaymentsPage() {
  const t = useTranslations('money.admin');
  const { can } = useAdminAccess();
  const tl = useTranslations('money.labels');
  const tToast = useTranslations('toast.errors');
  const [tab, setTab] = useState<Tab>('reviews');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [action, setAction] = useState<PendingAction | null>(null);
  const [actionValue, setActionValue] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const tf = useTranslations('forms.errors');
  const { errors: actionErrors, formError: actionFormError, showErrors: showActionErrors, showFormError: showActionFormError,
    clearError: clearActionError, resetErrors: resetActionErrors, fieldProps: actionFieldProps } = useFieldErrors<'value'>();

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [s, r, p, rf, st, c] = await Promise.all([
        apiClient.get('/api/admin/payment-ops/summary'),
        apiClient.get('/api/admin/payment-ops/reviews'),
        apiClient.get('/api/admin/payment-ops/payouts'),
        apiClient.get('/api/admin/payment-ops/refunds'),
        apiClient.get('/api/admin/payment-ops/settlements?status=HELD'),
        apiClient.get('/api/admin/payment-ops/complaints'),
      ]);
      setSummary(s);
      setReviews(r);
      setPayouts(p);
      setRefunds(rf);
      setSettlements(st);
      setComplaints(c);
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('loadError')));
    } finally {
      setIsLoading(false);
    }
  }, [t, tToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial des données admin
    load();
  }, [load]);

  const ask = (next: PendingAction) => {
    setActionValue('');
    resetActionErrors();
    setAction(next);
  };

  const runAction = async () => {
    if (!action) return;
    resetActionErrors();
    // Avant : bouton grisé tant que le champ obligatoire était vide, sans explication.
    if (action.required && !actionValue.trim()) {
      showActionErrors({ value: tf('required') });
      return;
    }
    setIsRunning(true);
    try {
      await action.run(actionValue.trim());
      toast.success(t('done'));
      setAction(null);
      await load();
    } catch (error) {
      // Dans la fenêtre, juste au-dessus des boutons (avant : notification en haut de l'écran).
      showActionFormError(apiErrorText(error, tToast, t('actionError')));
    } finally {
      setIsRunning(false);
    }
  };

  const approve = async (paymentId: string) => {
    try {
      await apiClient.post(`/api/admin/payment-ops/reviews/${paymentId}`, { approved: true });
      toast.success(t('approved'));
      await load();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('actionError')));
    }
  };

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'reviews', label: t('tabs.reviews'), count: reviews.length },
    { key: 'payouts', label: t('tabs.payouts'), count: payouts.filter((p) => p.status === 'PENDING' || p.status === 'FAILED').length },
    { key: 'refunds', label: t('tabs.refunds'), count: refunds.filter((r) => r.status === 'PENDING' || r.status === 'FAILED').length },
    { key: 'settlements', label: t('tabs.settlements'), count: settlements.length },
    { key: 'complaints', label: t('tabs.complaints'), count: complaints.filter((c) => c.status === 'OPEN').length },
  ];

  const payoutBadge: Record<Payout['status'], BadgeVariant> = { AWAITING_ACCOUNT: 'warning', PENDING: 'info', PROCESSING: 'info', PAID: 'success', FAILED: 'destructive' };
  const refundBadge: Record<Refund['status'], BadgeVariant> = { PENDING: 'info', PROCESSING: 'info', COMPLETED: 'success', FAILED: 'destructive' };

  return (
    <div className="container mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">
            {summary?.mode === 'sandbox' ? t('modeSandbox') : t('modeManual')}
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={isLoading}>
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} /> {t('refresh')}
        </Button>
      </div>

      <ReadOnlyNotice permissions={['PAYMENTS_REVIEW', 'MONEY_OUT', 'SETTLEMENTS_RELEASE', 'COMPLAINTS_HANDLE']} />

      {summary && (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Clock} label={t('stats.toReview')} value={summary.paymentsToReview} tone={summary.paymentsToReviewLate > 0 ? 'destructive' : 'warning'} />
          <StatCard icon={Wallet} label={t('stats.payoutsToSend')} value={`${formatNumber(summary.payoutsToSendAmount)} FBu`} tone="info" />
          <StatCard icon={Undo2} label={t('stats.refundsToSend')} value={`${formatNumber(summary.refundsToSendAmount)} FBu`} tone="accent" />
          <StatCard icon={Lock} label={t('stats.inEscrow')} value={`${formatNumber(summary.amountInEscrow)} FBu`} tone="neutral" />
        </div>
      )}
      {summary && (summary.settlementsPastLegalDeadline > 0 || summary.complaintsOverdue > 0 || summary.paymentsToReviewLate > 0) && (
        <div className="flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-900 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200" role="alert">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <ul className="text-sm space-y-1">
            {summary.paymentsToReviewLate > 0 && <li>{t('alerts.reviewLate', { count: summary.paymentsToReviewLate })}</li>}
            {summary.settlementsPastLegalDeadline > 0 && <li>{t('alerts.escrowLate', { count: summary.settlementsPastLegalDeadline })}</li>}
            {summary.complaintsOverdue > 0 && <li>{t('alerts.complaintsLate', { count: summary.complaintsOverdue })}</li>}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === item.key ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
          >
            {item.label}
            {item.count > 0 && <span className="ml-2 rounded-full bg-black/10 px-2 py-0.5 text-xs">{item.count}</span>}
          </button>
        ))}
      </div>

      {isLoading && <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin" /> {t('loading')}</div>}

      {!isLoading && tab === 'reviews' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('reviewsHint')}</p>
          {reviews.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{t('empty')}</Card>}
          {reviews.map((item) => (
            <Card key={item.paymentId} className="p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">
                  {formatNumber(item.amount)} FBu · {item.method ? tl(`methods.${item.method}`) : '—'}
                  {item.late && <Badge variant="destructive" className="ml-2">{t('late')}</Badge>}
                  {item.paidByThirdParty && <Badge variant="info" className="ml-2">{t('thirdParty')}</Badge>}
                </p>
                <p className="text-sm text-foreground break-words">
                  {t('code')} <strong>{item.transactionReference}</strong> · {t('from')} {item.payerPhone}
                </p>
                <p className="text-xs text-muted-foreground break-words">
                  {item.booking ? `#${item.booking.id} ${item.booking.vehicleName}` : tl(`purposes.${item.purpose}`)} · {item.payerName} · {dateTime(item.declaredAt)}
                </p>
              </div>
              {can('PAYMENTS_REVIEW') && <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => approve(item.paymentId)}>
                  <CheckCircle2 className="w-4 h-4" /> {t('approve')}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => ask({
                  title: t('rejectTitle'), label: t('rejectReason'), required: false, confirmLabel: t('reject'), tone: 'destructive',
                  run: (note) => apiClient.post(`/api/admin/payment-ops/reviews/${item.paymentId}`, { approved: false, note }),
                })}>
                  <XCircle className="w-4 h-4" /> {t('reject')}
                </Button>
              </div>}
            </Card>
          ))}
        </div>
      )}

      {!isLoading && tab === 'payouts' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('payoutsHint')}</p>
          {payouts.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{t('empty')}</Card>}
          {payouts.map((payout) => (
            <Card key={payout.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">
                  {formatNumber(payout.amount)} FBu → {payout.beneficiaryName}
                  <Badge variant={payoutBadge[payout.status]} className="ml-2">{tl(`payoutStatuses.${payout.status}`)}</Badge>
                </p>
                <p className="text-sm text-foreground break-words">
                  {payout.method ? `${tl(`methods.${payout.method}`)} ${payout.accountNumber} (${payout.accountHolderName})${payout.bankName ? ` · ${payout.bankName}` : ''}` : t('noAccount')}
                </p>
                <p className="text-xs text-muted-foreground break-words">
                  {tl(`payoutReasons.${payout.reason}`)}{payout.booking ? ` · #${payout.booking.id} ${payout.booking.vehicleName}` : ''} · {dateTime(payout.createdAt)}
                  {payout.providerReference && ` · ${t('reference')} ${payout.providerReference}`}
                </p>
                {payout.failureReason && <p className="text-xs text-destructive">{payout.failureReason}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {can('MONEY_OUT') && (payout.status === 'PENDING' || payout.status === 'PROCESSING') && (
                  <>
                    <Button size="sm" onClick={() => ask({
                      title: t('markPaidTitle'), label: t('referenceLabel'), required: true, confirmLabel: t('markPaid'), tone: 'primary',
                      run: (reference) => apiClient.post(`/api/admin/payment-ops/payouts/${payout.id}/paid`, { reference }),
                    })}>{t('markPaid')}</Button>
                    <Button size="sm" variant="outline" onClick={() => ask({
                      title: t('markFailedTitle'), label: t('failureReason'), required: true, confirmLabel: t('markFailed'), tone: 'destructive',
                      run: (reason) => apiClient.post(`/api/admin/payment-ops/payouts/${payout.id}/failed`, { reason }),
                    })}>{t('markFailed')}</Button>
                  </>
                )}
                {can('MONEY_OUT') && payout.status === 'FAILED' && (
                  <Button size="sm" variant="outline" onClick={async () => {
                    try { await apiClient.post(`/api/admin/payment-ops/payouts/${payout.id}/retry`, {}); await load(); } catch (e) { toast.error(apiErrorText(e, tToast, t('actionError'))); }
                  }}>{t('retry')}</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && tab === 'refunds' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('refundsHint')}</p>
          {refunds.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{t('empty')}</Card>}
          {refunds.map((refund) => (
            <Card key={refund.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">
                  {formatNumber(refund.amount)} FBu → {refund.beneficiaryName ?? '—'}
                  <Badge variant={refundBadge[refund.status]} className="ml-2">{tl(`refundStatuses.${refund.status}`)}</Badge>
                </p>
                <p className="text-sm text-foreground break-words">
                  {refund.destinationMethod ? (tl.has(`methods.${refund.destinationMethod}`) ? tl(`methods.${refund.destinationMethod}`) : refund.destinationMethod) : '—'} {refund.destinationAccount ?? ''}
                </p>
                <p className="text-xs text-muted-foreground break-words">
                  {tl(`refundReasons.${refund.reason}`)}{refund.booking ? ` · #${refund.booking.id} ${refund.booking.vehicleName}` : ''} · {dateTime(refund.createdAt)}
                  {refund.providerReference && ` · ${t('reference')} ${refund.providerReference}`}
                </p>
                {refund.failureReason && <p className="text-xs text-destructive">{refund.failureReason}</p>}
              </div>
              {can('MONEY_OUT') && (refund.status === 'PENDING' || refund.status === 'PROCESSING' || refund.status === 'FAILED') && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => ask({
                    title: t('markRefundedTitle'), label: t('referenceLabel'), required: true, confirmLabel: t('markRefunded'), tone: 'primary',
                    run: (reference) => apiClient.post(`/api/admin/payment-ops/refunds/${refund.id}/completed`, { reference }),
                  })}>{t('markRefunded')}</Button>
                  {refund.status !== 'FAILED' && (
                    <Button size="sm" variant="outline" onClick={() => ask({
                      title: t('markFailedTitle'), label: t('failureReason'), required: true, confirmLabel: t('markFailed'), tone: 'destructive',
                      run: (reason) => apiClient.post(`/api/admin/payment-ops/refunds/${refund.id}/failed`, { reason }),
                    })}>{t('markFailed')}</Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {!isLoading && tab === 'settlements' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('settlementsHint')}</p>
          {settlements.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{t('empty')}</Card>}
          {settlements.map((s) => {
            const late = s.legalDeadline && new Date(s.legalDeadline) < new Date();
            return (
              <Card key={s.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-foreground break-words">
                    #{s.booking?.id} {s.booking?.vehicleName}
                    {s.disputed && <Badge variant="warning" className="ml-2">{t('disputed')}</Badge>}
                    {late && <Badge variant="destructive" className="ml-2">{t('pastDeadline')}</Badge>}
                    {s.international && <Badge variant="info" className="ml-2">{t('international')}</Badge>}
                  </p>
                  <p className="text-sm text-foreground">
                    {t('escrowBreakdown', {
                      rental: formatNumber(s.rentalAmount), commission: formatNumber(s.commissionAmount), deposit: formatNumber(s.depositAmount),
                    })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('heldSince', { date: dateTime(s.heldSince) })}
                    {s.serviceCompletedAt && ` · ${t('returnedOn', { date: dateTime(s.serviceCompletedAt) })}`}
                    {s.releaseAt && ` · ${t('releaseAt', { date: dateTime(s.releaseAt) })}`}
                    {s.legalDeadline && ` · ${t('legalDeadline', { date: dateTime(s.legalDeadline) })}`}
                  </p>
                </div>
                {can('SETTLEMENTS_RELEASE') && <Button size="sm" variant="outline" onClick={() => ask({
                  title: t('releaseTitle'), label: t('releaseConfirmLabel'), required: false, confirmLabel: t('releaseNow'), tone: 'primary',
                  run: () => apiClient.post(`/api/admin/payment-ops/settlements/${s.id}/release`, {}),
                })}>{t('releaseNow')}</Button>}
              </Card>
            );
          })}
        </div>
      )}

      {!isLoading && tab === 'complaints' && (
        <div className="space-y-3">
          {complaints.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{t('empty')}</Card>}
          {complaints.map((c) => (
            <Card key={c.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-primary shrink-0" />
                  {tl(`complaintCategories.${c.category}`)} · {c.authorName}{c.bookingId ? ` · #${c.bookingId}` : ''}
                </p>
                <div className="flex gap-2">
                  {c.overdue && <Badge variant="destructive">{t('late')}</Badge>}
                  <Badge variant={c.status === 'OPEN' ? 'warning' : c.status === 'ANSWERED' ? 'info' : 'success'}>{tl(`complaintStatuses.${c.status}`)}</Badge>
                </div>
              </div>
              <p className="text-sm text-foreground whitespace-pre-line break-words">{c.message}</p>
              <p className="text-xs text-muted-foreground">{dateTime(c.createdAt)} · {t('dueBy', { date: dateTime(c.dueAt) })}</p>
              {c.adminResponse && <p className="text-sm rounded-md bg-muted p-2 whitespace-pre-line break-words">{c.adminResponse}</p>}
              {can('COMPLAINTS_HANDLE') && c.status !== 'CLOSED' && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => ask({
                    title: t('respondTitle'), label: t('responseLabel'), required: true, confirmLabel: t('respond'), tone: 'primary',
                    run: (response) => apiClient.post(`/api/admin/payment-ops/complaints/${c.id}/respond`, { response, close: false }),
                  })}>{t('respond')}</Button>
                  <Button size="sm" onClick={() => ask({
                    title: t('closeTitle'), label: t('responseLabel'), required: true, confirmLabel: t('respondAndClose'), tone: 'primary',
                    run: (response) => apiClient.post(`/api/admin/payment-ops/complaints/${c.id}/respond`, { response, close: true }),
                  })}>{t('respondAndClose')}</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog open={action !== null} onClose={() => !isRunning && setAction(null)} size="sm">
        <DialogHeader onClose={() => !isRunning && setAction(null)}>
          <DialogTitle>{action?.title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Label htmlFor="admin-action-value">{action?.label}</Label>
          <Input id="admin-action-value" value={actionValue} onChange={(e) => { setActionValue(e.target.value); clearActionError('value'); }} autoFocus
            invalid={!!actionErrors.value} {...actionFieldProps('value', 'admin-action-value')} />
          <FieldError fieldId="admin-action-value" message={actionErrors.value} />
          <FormAlert message={actionFormError} className="mt-3" />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setAction(null)} disabled={isRunning}>{t('cancel')}</Button>
          <Button
            variant={action?.tone === 'destructive' ? 'destructive' : 'primary'}
            onClick={runAction}
            disabled={isRunning}
          >
            {isRunning && <Loader2 className="w-4 h-4 animate-spin" />} {action?.confirmLabel}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
