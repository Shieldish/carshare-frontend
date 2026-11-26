'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, Loader2, Smartphone, CreditCard, AlertTriangle, Landmark, ShieldCheck, Clock, Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatNumber } from '@/lib/formatNumber';
import { getPaymentConfig, type DeclaredProvider, type PaymentConfig, type PaymentErrorField } from '@/lib/payments';
import { useFieldErrors, focusFirstError, isBlank, isPhone, type FieldErrors } from '@/lib/formErrors';
import { FieldError, FormAlert } from '@/app/components/ui';
import { cn } from '@/lib/cn';
import ShareLinkPanel from '@/app/components/payment/ShareLinkPanel';
import { useSiteConfig } from '@/lib/siteConfig';

// Valeurs historiques conservées pour les appelants existants.
export type PaymentProvider = DeclaredProvider | 'STRIPE_VISA' | 'STRIPE_MASTERCARD' | null;

interface UnifiedPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  amount: number;
  currency?: string;
  isLoading?: boolean;
  // Erreur à afficher dans la modale elle-même : la modale recouvre tout l'écran (z-[60]),
  // donc une erreur affichée seulement dans la page hôte reste invisible tant qu'elle est ouverte.
  errorMessage?: string | null;
  /** Champ concerné par `errorMessage` (numéro ou code) : l'erreur s'affiche alors sous ce champ. */
  errorField?: PaymentErrorField | null;
  /** Paiement Mobile Money / virement déclaré par le client (numéro + code reçu par SMS). */
  onLocalPaymentSubmit: (provider: string, phoneNumber: string, paymentCode: string) => void;
  /** Paiement par carte (Stripe). */
  onStripePaymentSubmit: () => void;
  /** Si fourni : propose « Faire payer par un proche » (lien de paiement partagé). */
  paymentId?: string | null;
  /** Motif d'un refus précédent, montré pour que le client corrige. */
  reviewNote?: string | null;
}

const PROVIDER_STYLE: Record<DeclaredProvider, string> = {
  LUMICASH: 'bg-yellow-400 text-black',
  ECOCASH: 'bg-blue-600 text-white',
  BANK_TRANSFER: 'bg-emerald-700 text-white',
};

export default function UnifiedPaymentModal({
  isOpen,
  onClose,
  amount,
  currency = 'FBu',
  isLoading = false,
  errorMessage = null,
  errorField = null,
  onLocalPaymentSubmit,
  onStripePaymentSubmit,
  paymentId = null,
  reviewNote = null,
}: UnifiedPaymentModalProps) {
  const t = useTranslations('payment.modal');
  const { config: siteConfig } = useSiteConfig();
  const tm = useTranslations('money.modal');
  const tl = useTranslations('money.labels');
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<DeclaredProvider | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentCode, setPaymentCode] = useState('');
  const [cardChosen, setCardChosen] = useState(false);
  const tf = useTranslations('forms.errors');
  const { errors: localErrors, showErrors, clearError, resetErrors, formRef } = useFieldErrors<PaymentErrorField>();
  const contentRef = useRef<HTMLDivElement | null>(null);
  // Erreur du serveur : sous le champ concerné, sinon près du bouton utilisé (paiement déclaré ou carte).
  const phoneError = localErrors.phone ?? (errorField === 'phone' ? errorMessage : null);
  const codeError = localErrors.code ?? (errorField === 'code' ? errorMessage : null);
  const generalError = errorMessage && !errorField ? errorMessage : null;
  useEffect(() => {
    if (errorMessage) focusFirstError(contentRef.current);
  }, [errorMessage, errorField]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getPaymentConfig()
      .then((value) => {
        if (!cancelled) setConfig(value);
      })
      .catch(() => {
        if (!cancelled) setConfigError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // En bac à sable (développement), on propose Lumicash et EcoCash même sans numéro marchand.
  const mobileOptions: { provider: DeclaredProvider; merchantNumber: string | null }[] = config
    ? config.mobileMoney.length > 0
      ? config.mobileMoney
      : config.mode === 'sandbox'
        ? [{ provider: 'LUMICASH', merchantNumber: null }, { provider: 'ECOCASH', merchantNumber: null }]
        : []
    : [];
  const bank = config?.bankTransfer ?? null;
  const options = bank ? [...mobileOptions, { provider: 'BANK_TRANSFER' as const, merchantNumber: bank.accountNumber }] : mobileOptions;
  const selected = options.find((o) => o.provider === selectedProvider) ?? null;
  const cardEnabled = config ? config.cardEnabled : true;

  const handleProviderSelect = (provider: DeclaredProvider) => {
    setSelectedProvider(provider);
    setCardChosen(false);
    setPhoneNumber('');
    setPaymentCode('');
    resetErrors();
  };

  const handleCard = () => {
    setSelectedProvider(null);
    setCardChosen(true);
    onStripePaymentSubmit();
  };

  const handleSubmitLocal = (e: React.FormEvent) => {
    e.preventDefault();
    // Mêmes règles que le serveur : numéro de 8 à 15 chiffres, code présent (64 caractères au plus).
    const found: FieldErrors<PaymentErrorField> = {};
    if (isBlank(phoneNumber)) found.phone = tf('required');
    else if (!isPhone(phoneNumber)) found.phone = tf('phone');
    if (isBlank(paymentCode)) found.code = tf('required');
    else if (paymentCode.trim().length > 64) found.code = tf('maxLength', { max: 64 });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    if (selectedProvider) {
      onLocalPaymentSubmit(selectedProvider, phoneNumber.trim(), paymentCode.trim());
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center z-[60] p-4" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90dvh]">

        {/* En-tête */}
        <div className="bg-gray-50 dark:bg-gray-700 px-4 sm:px-6 py-4 flex justify-between items-center gap-3 border-b dark:border-gray-600">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('title')}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-300">
              {t('amountLabel')}{' '}
              <span className="font-bold text-primary whitespace-nowrap">
                {formatNumber(amount)} {currency}
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={tm('close')}
            className="shrink-0 p-2 -m-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        <div ref={contentRef} className="p-4 sm:p-6 overflow-y-auto space-y-6">
          {generalError && !selected && !cardChosen && (
            <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 text-red-700 dark:text-red-400 p-4 rounded-r-lg flex items-start gap-3" role="alert">
              <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
              <p className="text-sm">{generalError}</p>
            </div>
          )}

          {reviewNote && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border-l-4 border-amber-500 text-amber-800 dark:text-amber-300 p-4 rounded-r-lg" role="status">
              <p className="text-sm font-semibold">{tm('previousAttemptRejected')}</p>
              <p className="text-sm mt-1">{reviewNote}</p>
            </div>
          )}

          {/* Validation : automatique ou vérifiée par l'équipe */}
          {config && (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              {config.automaticConfirmation ? (
                <ShieldCheck size={16} className="shrink-0 text-green-600" />
              ) : (
                <Clock size={16} className="shrink-0 text-amber-600" />
              )}
              <span>{config.automaticConfirmation ? tm('automaticConfirmation') : tm('manualConfirmation')}</span>
            </p>
          )}

          {/* Paiements locaux */}
          <section>
            <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 flex items-center">
              <Smartphone size={16} className="mr-2" />
              {t('localPayments')}
            </h3>

            {configError && <p className="text-sm text-destructive">{tm('configUnavailable')}</p>}
            {!config && !configError && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={16} className="animate-spin" /> {tm('loadingOptions')}
              </div>
            )}
            {config && options.length === 0 && (
              <p className="text-sm text-muted-foreground">{tm('mobileMoneyUnavailable')}</p>
            )}

            {options.length > 0 && (
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
                {options.map((option) => (
                  <button
                    key={option.provider}
                    type="button"
                    onClick={() => handleProviderSelect(option.provider)}
                    aria-pressed={selectedProvider === option.provider}
                    className={`border-2 rounded-lg p-1 transition-all ${
                      selectedProvider === option.provider
                        ? 'border-primary ring-2 ring-primary/30'
                        : 'border-gray-200 dark:border-gray-600 hover:border-primary/60'
                    }`}
                  >
                    <div className={`h-12 w-full rounded flex items-center justify-center gap-1 px-1 text-xs sm:text-sm font-bold text-center leading-tight ${PROVIDER_STYLE[option.provider]}`}>
                      {option.provider === 'BANK_TRANSFER' && <Landmark size={14} className="shrink-0" />}
                      {tl(`methods.${option.provider}`)}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {selected && (
              <form ref={formRef} noValidate onSubmit={handleSubmitLocal} className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-lg mt-4 border border-gray-200 dark:border-gray-600 space-y-4">
                <ol className="list-decimal pl-5 space-y-2 text-sm text-foreground">
                  <li>
                    {selected.merchantNumber
                      ? selected.provider === 'BANK_TRANSFER'
                        ? tm('stepSendBank', { amount: `${formatNumber(amount)} ${currency}`, bank: bank?.bankName ?? '', account: selected.merchantNumber, name: config?.merchantName ?? '' })
                        : tm('stepSend', { amount: `${formatNumber(amount)} ${currency}`, number: selected.merchantNumber, name: config?.merchantName ?? '' })
                      : tm('stepSendSandbox', { amount: `${formatNumber(amount)} ${currency}` })}
                  </li>
                  <li>{selected.provider === 'BANK_TRANSFER' ? tm('stepKeepBankReference') : tm('stepKeepCode')}</li>
                  <li>{tm('stepFillForm')}</li>
                </ol>
                <div>
                  <label htmlFor="payment-phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('phoneNumberLabel')}
                  </label>
                  <input
                    id="payment-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => { setPhoneNumber(e.target.value); clearError('phone'); }}
                    placeholder={t('phoneNumberPlaceholder')}
                    aria-invalid={phoneError ? true : undefined}
                    aria-describedby={phoneError ? 'payment-phone-error' : undefined}
                    className={cn('w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:outline-none', phoneError && 'border-destructive dark:border-destructive focus:ring-destructive')}
                  />
                  <FieldError fieldId="payment-phone" message={phoneError} />
                </div>
                <div>
                  <label htmlFor="payment-code" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {selected.provider === 'BANK_TRANSFER' ? tm('bankReferenceLabel') : tm('transactionCodeLabel')}
                  </label>
                  <input
                    id="payment-code"
                    type="text"
                    required
                    value={paymentCode}
                    onChange={(e) => { setPaymentCode(e.target.value); clearError('code'); }}
                    placeholder={tm('transactionCodePlaceholder')}
                    aria-invalid={codeError ? true : undefined}
                    aria-describedby={codeError ? 'payment-code-error' : undefined}
                    className={cn('w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary focus:outline-none', codeError && 'border-destructive dark:border-destructive focus:ring-destructive')}
                  />
                  <FieldError fieldId="payment-code" message={codeError} />
                </div>
                <FormAlert message={generalError} />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-bold transition-colors disabled:opacity-50 flex justify-center items-center"
                >
                  {isLoading && selectedProvider && <Loader2 className="animate-spin mr-2" size={20} />}
                  {isLoading && selectedProvider ? t('processing') : tm('declarePayment')}
                </button>
              </form>
            )}
          </section>

          {/* Carte bancaire : surtout pour la diaspora */}
          {cardEnabled && (
            <section>
              <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center">
                <CreditCard size={16} className="mr-2" />
                {t('bankCards')}
              </h3>
              <p className="text-xs text-muted-foreground mb-3">{tm('cardHint')}</p>
              {cardChosen && <FormAlert message={generalError} className="mb-3" />}
              <button
                type="button"
                onClick={handleCard}
                disabled={isLoading}
                className="w-full border-2 border-gray-200 dark:border-gray-600 rounded-lg p-3 hover:border-primary transition-colors flex items-center justify-center gap-3 disabled:opacity-50"
              >
                <span className="h-8 px-3 bg-blue-900 rounded flex items-center font-bold text-white italic">VISA</span>
                <span className="flex items-center" aria-hidden="true">
                  <span className="w-6 h-6 rounded-full bg-red-500 opacity-80" />
                  <span className="w-6 h-6 rounded-full bg-yellow-500 opacity-80 -ml-3" />
                </span>
                <span className="text-sm font-semibold text-foreground">{tm('payByCard')}</span>
              </button>
              {isLoading && cardChosen && (
                <p className="text-center text-sm text-primary mt-3 animate-pulse">{t('redirecting')}</p>
              )}
            </section>
          )}

          {/* Diaspora : faire payer quelqu'un d'autre */}
          {paymentId && siteConfig.features.shareLinks && (
            <section className="border-t border-border pt-4">
              <ShareLinkPanel paymentId={paymentId} />
            </section>
          )}

          {siteConfig.features.diasporaPage && (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Globe size={14} className="shrink-0" />
              <Link href="/diaspora" className="underline hover:text-primary">{tm('abroadHelp')}</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
