'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useFieldErrors, serverErrorField, isBlank } from '@/lib/formErrors';
import { setStaffSession } from '@/lib/staffSession';
import { Button, Card, FieldError, FormAlert, Input, Label } from '@/app/components/ui';

interface Opened {
  sessionToken: string;
  expiresAt: string;
  recoveryCodes: string[];
}

/**
 * Porte de l'administration : double authentification obligatoire pour l'équipe.
 * Activation (QR code, premier code, codes de secours), puis un code à chaque session (12 h).
 */
export default function StaffMfaGate({ enabled, onVerified }: { enabled: boolean; onVerified: () => void }) {
  const t = useTranslations('admin.mfa');
  const tf = useTranslations('forms.errors');
  const tToast = useTranslations('toast.errors');
  const [step, setStep] = useState<'intro' | 'scan' | 'codes' | 'verify'>(enabled ? 'verify' : 'intro');
  const [secret, setSecret] = useState('');
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<'code'>();

  const start = async () => {
    setIsBusy(true);
    resetErrors();
    try {
      const setup = await apiClient.post('/api/admin/mfa/setup', {}) as { secret: string; otpauthUri: string };
      setSecret(setup.secret);
      setQr(await QRCode.toDataURL(setup.otpauthUri, { margin: 1, width: 220 }));
      setStep('scan');
    } catch (error) {
      showFormError(apiErrorText(error, tToast, t('error')));
    } finally {
      setIsBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    resetErrors();
    if (isBlank(code)) {
      showErrors({ code: tf('required') });
      return;
    }
    setIsBusy(true);
    try {
      const opened = await apiClient.post(step === 'scan' ? '/api/admin/mfa/confirm' : '/api/admin/mfa/verify',
        { code: code.trim() }) as Opened;
      setStaffSession(opened.sessionToken);
      setCode('');
      if (step === 'scan') {
        setRecoveryCodes(opened.recoveryCodes);
        setStep('codes');
      } else {
        onVerified();
      }
    } catch (error) {
      const field = serverErrorField(error, ['code'] as const, { STAFF_2FA_INVALID_CODE: 'code' });
      const message = apiErrorText(error, tToast, t('error'));
      if (field) showErrors({ code: message });
      else showFormError(message);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6 md:p-8">
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-7 w-7 flex-shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold text-foreground">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{step === 'verify' ? t('verifyIntro') : t('setupIntro')}</p>
          </div>
        </div>

        {step === 'intro' && (
          <>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
              <li>{t('step1')}</li>
              <li>{t('step2')}</li>
              <li>{t('step3')}</li>
            </ol>
            <FormAlert message={formError} />
            <Button onClick={start} disabled={isBusy}>
              {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {t('start')}
            </Button>
          </>
        )}

        {step === 'codes' && (
          <>
            <p className="text-sm text-foreground">{t('recoveryIntro')}</p>
            <ul className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 font-mono text-sm text-foreground">
              {recoveryCodes.map((value) => <li key={value}>{value}</li>)}
            </ul>
            <p className="text-xs text-muted-foreground">{t('recoveryWarning')}</p>
            <Button onClick={onVerified}>{t('recoverySaved')}</Button>
          </>
        )}

        {(step === 'scan' || step === 'verify') && (
          <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">
            {step === 'scan' && (
              <div className="space-y-3">
                <p className="text-sm text-foreground">{t('scan')}</p>
                {qr && (
                  // eslint-disable-next-line @next/next/no-img-element -- QR code généré dans le navigateur (data URL)
                  <img src={qr} alt={t('qrAlt')} width={220} height={220} className="mx-auto rounded-lg border border-border bg-white p-2" />
                )}
                <p className="text-xs text-muted-foreground">
                  {t('manualKey')} <code className="break-all rounded bg-muted px-1.5 py-0.5 text-foreground">{secret}</code>
                </p>
              </div>
            )}
            <div>
              <Label htmlFor="mfa-code">{step === 'scan' ? t('firstCode') : t('code')}</Label>
              <Input
                id="mfa-code"
                inputMode={step === 'scan' ? 'numeric' : 'text'}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => { setCode(e.target.value); clearError('code'); }}
                invalid={!!errors.code}
                {...fieldProps('code', 'mfa-code')}
              />
              {step === 'verify' && <p className="mt-1 text-xs text-muted-foreground">{t('recoveryHint')}</p>}
              <FieldError fieldId="mfa-code" message={errors.code} />
            </div>
            <FormAlert message={formError} />
            <Button type="submit" disabled={isBusy}>
              {isBusy && <Loader2 className="h-4 w-4 animate-spin" />} {step === 'scan' ? t('activate') : t('confirm')}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
