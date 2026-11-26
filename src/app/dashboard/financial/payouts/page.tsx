'use client';

import { Suspense, useEffect, useMemo, useReducer, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Lock, Hourglass, CheckCircle2, Plus, Trash2, Star, Loader2, AlertTriangle, Landmark, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/formatNumber';
import { Badge, Button, Card, Input, Label, StatCard, FieldError, FormAlert, type BadgeVariant } from '@/app/components/ui';
import { useFieldErrors, serverErrorField, isBlank, type FieldErrors } from '@/lib/formErrors';
import { cn } from '@/lib/cn';
import type { Payout, PayoutAccount, PayoutMethod, Settlement } from '@/lib/payments';

const ACCOUNT_FIELDS = ['method', 'accountNumber', 'holderName', 'bankName'] as const;
type AccountField = (typeof ACCOUNT_FIELDS)[number];

const PAYOUT_BADGE: Record<Payout['status'], BadgeVariant> = {
  AWAITING_ACCOUNT: 'warning',
  PENDING: 'info',
  PROCESSING: 'info',
  PAID: 'success',
  FAILED: 'destructive',
};

const SETTLEMENT_BADGE: Record<Settlement['status'], BadgeVariant> = {
  HELD: 'warning',
  RELEASED: 'success',
  CANCELLED: 'neutral',
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function PayoutsContent() {
  const t = useTranslations('money.payouts');
  const tl = useTranslations('money.labels');
  const tf = useTranslations('forms.errors');
  const {
    errors: accountErrors, formError: accountFormError, showErrors: showAccountErrors, showFormError: showAccountFormError,
    clearError: clearAccountError, resetErrors: resetAccountErrors, formRef: accountFormRef, fieldProps: accountFieldProps,
  } = useFieldErrors<AccountField>();
  const tToast = useTranslations('toast.errors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, reload] = useReducer((key: number) => key + 1, 0);

  const [showForm, setShowForm] = useState(searchParams.get('addAccount') === '1');
  const [method, setMethod] = useState<PayoutMethod>('LUMICASH');
  const [accountNumber, setAccountNumber] = useState('');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.push('/login?redirect=/dashboard/financial/payouts');
      return;
    }
    let cancelled = false;
    Promise.all([
      apiClient.get('/api/users/me/payout-accounts'),
      apiClient.get('/api/users/me/payouts'),
      apiClient.get('/api/users/me/settlements'),
    ])
      .then(([a, p, s]) => {
        if (cancelled) return;
        setAccounts(a);
        setPayouts(p);
        setSettlements(s);
      })
      .catch((error) => toast.error(apiErrorText(error, tToast, t('loadError'))))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, isAuthLoading, router, reloadKey, t, tToast]);

  const totals = useMemo(() => {
    const held = settlements.filter((s) => s.status === 'HELD').reduce((sum, s) => sum + s.rentalAmount + s.penaltyAmount, 0);
    const toReceive = payouts.filter((p) => p.status !== 'PAID').reduce((sum, p) => sum + p.amount, 0);
    const paid = payouts.filter((p) => p.status === 'PAID').reduce((sum, p) => sum + p.amount, 0);
    return { held, toReceive, paid };
  }, [settlements, payouts]);

  const waitingForAccount = payouts.some((p) => p.status === 'AWAITING_ACCOUNT');

  // Mêmes règles que le serveur (PayoutAccountService) : numéro Lumicash/EcoCash à 8 chiffres
  // (+257 permis), compte bancaire de 6 à 34 caractères, titulaire de 3 lettres au moins, banque.
  const validateAccount = (): FieldErrors<AccountField> => {
    const found: FieldErrors<AccountField> = {};
    const number = accountNumber.replace(/[\s.-]/g, '');
    if (isBlank(number)) found.accountNumber = tf('required');
    else if (method === 'BANK_TRANSFER' ? number.length < 6 || number.length > 34 : !/^(\+?257)?[0-9]{8}$/.test(number)) {
      found.accountNumber = method === 'BANK_TRANSFER' ? tToast('payoutAccountInvalid') : tToast('payoutPhoneInvalid');
    }
    if (holderName.trim().length < 3) found.holderName = isBlank(holderName) ? tf('required') : tf('minLength', { min: 3 });
    if (method === 'BANK_TRANSFER' && isBlank(bankName)) found.bankName = tf('required');
    return found;
  };

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    resetAccountErrors();
    const found = validateAccount();
    if (Object.keys(found).length > 0) {
      showAccountErrors(found);
      return;
    }
    setIsSaving(true);
    try {
      await apiClient.post('/api/users/me/payout-accounts', {
        method,
        accountNumber,
        accountHolderName: holderName,
        bankName: method === 'BANK_TRANSFER' ? bankName : null,
        makeDefault: accounts.length === 0,
      });
      toast.success(t('accountSaved'));
      setShowForm(false);
      setAccountNumber('');
      setHolderName('');
      setBankName('');
      reload();
    } catch (error) {
      const field = serverErrorField(error, ACCOUNT_FIELDS, {
        PAYOUT_METHOD_REQUIRED: 'method', PAYOUT_PHONE_INVALID: 'accountNumber', PAYOUT_ACCOUNT_INVALID: 'accountNumber',
        PAYOUT_HOLDER_REQUIRED: 'holderName', PAYOUT_BANK_REQUIRED: 'bankName',
      });
      const message = apiErrorText(error, tToast, t('saveError'));
      if (field) showAccountErrors({ [field]: message });
      else showAccountFormError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const makeDefault = async (id: number) => {
    try {
      await apiClient.put(`/api/users/me/payout-accounts/${id}/default`, {});
      reload();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('saveError')));
    }
  };

  const remove = async (id: number) => {
    if (!confirm(t('confirmDelete'))) return;
    try {
      await apiClient.delete(`/api/users/me/payout-accounts/${id}`);
      reload();
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('saveError')));
    }
  };

  if (isAuthLoading || isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-muted-foreground gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> {t('loading')}
      </div>
    );
  }
  if (!user) return null;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div>
        <Button variant="ghost" onClick={() => router.push('/dashboard/financial')} className="group px-0 text-primary hover:bg-transparent">
          <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
          {t('back')}
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mt-2">{t('title')}</h1>
        <p className="text-muted-foreground mt-1">{t('subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={Lock} label={t('statHeld')} value={`${formatNumber(totals.held)} FBu`} tone="warning" />
        <StatCard icon={Hourglass} label={t('statToReceive')} value={`${formatNumber(totals.toReceive)} FBu`} tone="info" />
        <StatCard icon={CheckCircle2} label={t('statPaid')} value={`${formatNumber(totals.paid)} FBu`} tone="success" />
      </div>

      {(accounts.length === 0 || waitingForAccount) && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200" role="status">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm">{waitingForAccount ? t('waitingForAccount') : t('noAccountYet')}</p>
        </div>
      )}

      {/* Comptes de versement */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-foreground">{t('accountsTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('accountsHint')}</p>
          </div>
          {!showForm && (
            <Button onClick={() => setShowForm(true)} size="sm">
              <Plus className="w-4 h-4" /> {t('addAccount')}
            </Button>
          )}
        </div>

        {accounts.length > 0 && (
          <ul className="divide-y divide-border mb-4">
            {accounts.map((account) => (
              <li key={account.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {account.method === 'BANK_TRANSFER' ? <Landmark className="w-5 h-5 text-primary shrink-0" /> : <Smartphone className="w-5 h-5 text-primary shrink-0" />}
                  <div className="min-w-0">
                    <p className="font-medium text-foreground break-words">
                      {tl(`methods.${account.method}`)} · {account.accountNumber}
                    </p>
                    <p className="text-xs text-muted-foreground break-words">
                      {account.accountHolderName}{account.bankName ? ` · ${account.bankName}` : ''}
                    </p>
                  </div>
                  {account.isDefault && <Badge variant="success">{t('default')}</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  {!account.isDefault && (
                    <Button variant="outline" size="sm" onClick={() => makeDefault(account.id)}>
                      <Star className="w-4 h-4" /> {t('makeDefault')}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => remove(account.id)} aria-label={t('delete')}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {showForm && (
          <form ref={accountFormRef} onSubmit={saveAccount} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-muted p-4">
            <div className="sm:col-span-2">
              <Label htmlFor="payout-method">{t('method')}</Label>
              <select
                id="payout-method"
                value={method}
                onChange={(e) => { setMethod(e.target.value as PayoutMethod); resetAccountErrors(); }}
                {...accountFieldProps('method', 'payout-method')}
                className={cn('w-full h-10 rounded-md border border-border bg-background px-3 text-sm', accountErrors.method && 'border-destructive')}
              >
                <option value="LUMICASH">{tl('methods.LUMICASH')}</option>
                <option value="ECOCASH">{tl('methods.ECOCASH')}</option>
                <option value="BANK_TRANSFER">{tl('methods.BANK_TRANSFER')}</option>
              </select>
              <FieldError fieldId="payout-method" message={accountErrors.method} />
            </div>
            <div>
              <Label htmlFor="payout-number">{method === 'BANK_TRANSFER' ? t('bankAccountNumber') : t('phoneNumber')}</Label>
              <Input
                id="payout-number"
                required
                inputMode={method === 'BANK_TRANSFER' ? 'text' : 'tel'}
                value={accountNumber}
                onChange={(e) => { setAccountNumber(e.target.value); clearAccountError('accountNumber'); }}
                placeholder={method === 'BANK_TRANSFER' ? '' : '79 123 456'}
                invalid={!!accountErrors.accountNumber}
                {...accountFieldProps('accountNumber', 'payout-number')}
              />
              <FieldError fieldId="payout-number" message={accountErrors.accountNumber} />
            </div>
            <div>
              <Label htmlFor="payout-holder">{t('holderName')}</Label>
              <Input id="payout-holder" required value={holderName} onChange={(e) => { setHolderName(e.target.value); clearAccountError('holderName'); }}
                invalid={!!accountErrors.holderName} {...accountFieldProps('holderName', 'payout-holder')} />
              <FieldError fieldId="payout-holder" message={accountErrors.holderName} />
            </div>
            {method === 'BANK_TRANSFER' && (
              <div className="sm:col-span-2">
                <Label htmlFor="payout-bank">{t('bankName')}</Label>
                <Input id="payout-bank" required value={bankName} onChange={(e) => { setBankName(e.target.value); clearAccountError('bankName'); }}
                  invalid={!!accountErrors.bankName} {...accountFieldProps('bankName', 'payout-bank')} />
                <FieldError fieldId="payout-bank" message={accountErrors.bankName} />
              </div>
            )}
            <p className="sm:col-span-2 text-xs text-muted-foreground">{t('holderHint')}</p>
            <FormAlert message={accountFormError} className="sm:col-span-2" />
            <div className="sm:col-span-2 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); resetAccountErrors(); }}>{t('cancel')}</Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />} {t('save')}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Versements */}
      <Card className="p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4">{t('payoutsTitle')}</h2>
        {payouts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noPayouts')}</p>
        ) : (
          <ul className="divide-y divide-border">
            {payouts.map((payout) => (
              <li key={payout.id} className="py-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground break-words">
                    {payout.booking ? payout.booking.vehicleName : tl(`payoutReasons.${payout.reason}`)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tl(`payoutReasons.${payout.reason}`)} · {formatDate(payout.paidAt ?? payout.createdAt)}
                    {payout.method && ` · ${tl(`methods.${payout.method}`)} ${payout.accountNumber ?? ''}`}
                  </p>
                  {payout.providerReference && <p className="text-xs text-muted-foreground">{t('reference')} {payout.providerReference}</p>}
                  {payout.failureReason && <p className="text-xs text-destructive">{payout.failureReason}</p>}
                </div>
                <div className="text-right">
                  <p className="font-bold text-foreground whitespace-nowrap">{formatNumber(payout.amount)} FBu</p>
                  <Badge variant={PAYOUT_BADGE[payout.status]}>{tl(`payoutStatuses.${payout.status}`)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Séquestre par location */}
      <Card className="p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-foreground mb-1">{t('escrowTitle')}</h2>
        <p className="text-sm text-muted-foreground mb-4">{t('escrowHint')}</p>
        {settlements.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noEscrow')}</p>
        ) : (
          <ul className="divide-y divide-border">
            {settlements.map((settlement) => (
              <li key={settlement.id} className="py-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground break-words">{settlement.booking?.vehicleName}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(settlement.booking?.startDate)} → {formatDate(settlement.booking?.endDate)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {settlement.status === 'HELD'
                      ? settlement.disputed
                        ? t('heldDisputed')
                        : settlement.releaseAt
                          ? t('heldUntil', { date: formatDate(settlement.releaseAt) })
                          : t('heldUntilReturn')
                      : settlement.status === 'RELEASED'
                        ? t('releasedOn', { date: formatDate(settlement.releasedAt) })
                        : t('cancelledOn', { date: formatDate(settlement.cancelledAt) })}
                  </p>
                  {settlement.penaltyAmount > 0 && (
                    <p className="text-xs text-foreground">{t('compensation', { amount: `${formatNumber(settlement.penaltyAmount)} FBu` })}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-bold text-foreground whitespace-nowrap">
                    {formatNumber(settlement.ownerPayoutAmount ?? settlement.rentalAmount + settlement.penaltyAmount)} FBu
                  </p>
                  <Badge variant={SETTLEMENT_BADGE[settlement.status]}>{tl(`settlementStatuses.${settlement.status}`)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function PayoutsPage() {
  return (
    <Suspense fallback={null}>
      <PayoutsContent />
    </Suspense>
  );
}
