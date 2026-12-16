'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useAuth } from '@/context/AuthContext';
import { useFieldErrors, serverErrorField, isBlank, type FieldErrors } from '@/lib/formErrors';
import { Button, Card, FieldError, FormAlert, Input, Label } from '@/app/components/ui';

/** Même règle que le serveur pour un compte de l'équipe (OWASP ASVS : 12 caractères au moins). */
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 64;

type Field = 'firstName' | 'lastName' | 'password' | 'confirmPassword';
const FIELDS = ['firstName', 'lastName', 'password', 'confirmPassword'] as const;

interface InvitationInfo {
  email: string;
  firstName: string | null;
  lastName: string | null;
  expiresAt: string;
}

type Stage = 'loading' | 'form' | 'expired' | 'invalid' | 'done';

/**
 * Lien reçu par e-mail par une personne invitée dans l'équipe : elle choisit elle-même son mot de
 * passe (personne d'autre ne le connaît). La double authentification est demandée à la connexion.
 */
function StaffInvitationForm() {
  const t = useTranslations('staffInvitation');
  const tf = useTranslations('forms.errors');
  const tToast = useTranslations('toast.errors');
  const token = useSearchParams().get('token');
  const router = useRouter();
  const { user, logout } = useAuth();

  const [stage, setStage] = useState<Stage>('loading');
  const [info, setInfo] = useState<InvitationInfo | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();

  useEffect(() => {
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lien sans jeton : rien à vérifier
      setStage('invalid');
      return;
    }
    apiClient.post('/api/auth/staff-invitation/check', { token })
      .then((data: InvitationInfo) => {
        setInfo(data);
        setFirstName(data.firstName ?? '');
        setLastName(data.lastName ?? '');
        setStage('form');
      })
      .catch((error) => {
        setStage(error instanceof ApiError && error.code === 'STAFF_INVITATION_EXPIRED' ? 'expired' : 'invalid');
      });
  }, [token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    resetErrors();
    const found: FieldErrors<Field> = {};
    if (isBlank(firstName)) found.firstName = tf('required');
    if (isBlank(lastName)) found.lastName = tf('required');
    const localPart = info?.email.split('@')[0].toLowerCase() ?? '';
    if (!password) found.password = tf('required');
    else if (password.length < MIN_PASSWORD) found.password = tf('minLength', { min: MIN_PASSWORD });
    else if (password.length > MAX_PASSWORD) found.password = t('passwordTooLong', { max: MAX_PASSWORD });
    else if (localPart.length >= 4 && password.toLowerCase().includes(localPart)) found.password = t('passwordContainsEmail');
    if (!confirmPassword) found.confirmPassword = tf('required');
    else if (password !== confirmPassword) found.confirmPassword = t('passwordMismatch');
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setIsSending(true);
    try {
      await apiClient.post('/api/auth/staff-invitation/accept', {
        token, password, firstName: firstName.trim(), lastName: lastName.trim(),
      });
      setStage('done');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'STAFF_INVITATION_EXPIRED') {
        setStage('expired');
        return;
      }
      const field = serverErrorField(error, FIELDS, {
        PASSWORD_TOO_SHORT: 'password', PASSWORD_TOO_LONG: 'password', PASSWORD_CONTAINS_EMAIL: 'password',
        FIRST_NAME_REQUIRED: 'firstName', LAST_NAME_REQUIRED: 'lastName',
      });
      if (field === 'password' && error instanceof ApiError && error.code === 'PASSWORD_TOO_SHORT') {
        showErrors({ password: tf('minLength', { min: MIN_PASSWORD }) });
      } else if (field === 'password' && error instanceof ApiError && error.code === 'PASSWORD_CONTAINS_EMAIL') {
        showErrors({ password: t('passwordContainsEmail') });
      } else if (field) {
        showErrors({ [field]: apiErrorText(error, tToast, t('genericError')) });
      } else {
        showFormError(apiErrorText(error, tToast, t('genericError')));
      }
    } finally {
      setIsSending(false);
    }
  };

  const goToLogin = async () => {
    // Un autre compte est ouvert dans ce navigateur : on le ferme d'abord.
    if (user) await logout();
    router.push('/login');
  };

  if (stage === 'loading') {
    return <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />;
  }

  if (stage === 'expired' || stage === 'invalid') {
    return (
      <Card className="w-full max-w-md space-y-4 p-8 text-center shadow-md">
        <h1 className="font-display text-2xl font-bold text-foreground">
          {stage === 'expired' ? t('expiredTitle') : t('invalidTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">{stage === 'expired' ? t('expiredText') : t('invalidText')}</p>
        <Link href="/login" className="inline-block text-sm font-medium text-primary hover:text-primary/80">{t('backToLogin')}</Link>
      </Card>
    );
  }

  if (stage === 'done') {
    return (
      <Card className="w-full max-w-md space-y-5 p-8 shadow-md">
        <div className="flex flex-col items-center gap-2 text-center">
          <CheckCircle2 className="h-10 w-10 text-primary" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-foreground">{t('doneTitle')}</h1>
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-foreground">
          <li>{t('doneStep1')}</li>
          <li>{t('doneStep2', { email: info?.email ?? '' })}</li>
          <li>{t('doneStep3')}</li>
        </ol>
        {user && <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t('otherAccountOpen', { email: user.email ?? '' })}</p>}
        <Button size="lg" className="w-full" onClick={goToLogin}>{t('goToLogin')}</Button>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md space-y-6 p-8 shadow-md">
      <div className="space-y-2 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-foreground">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      {user && <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t('otherAccountOpen', { email: user.email ?? '' })}</p>}

      <form ref={formRef} className="space-y-4" onSubmit={submit} noValidate>
        <div>
          <Label htmlFor="invite-email">{t('email')}</Label>
          <Input id="invite-email" value={info?.email ?? ''} readOnly disabled />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="invite-first-name">{t('firstName')}</Label>
            <Input
              id="invite-first-name"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => { setFirstName(e.target.value); clearError('firstName'); }}
              invalid={!!errors.firstName}
              {...fieldProps('firstName', 'invite-first-name')}
            />
            <FieldError fieldId="invite-first-name" message={errors.firstName} />
          </div>
          <div>
            <Label htmlFor="invite-last-name">{t('lastName')}</Label>
            <Input
              id="invite-last-name"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => { setLastName(e.target.value); clearError('lastName'); }}
              invalid={!!errors.lastName}
              {...fieldProps('lastName', 'invite-last-name')}
            />
            <FieldError fieldId="invite-last-name" message={errors.lastName} />
          </div>
        </div>
        <div>
          <Label htmlFor="invite-password">{t('password')}</Label>
          <Input
            id="invite-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError('password'); }}
            invalid={!!errors.password}
            {...fieldProps('password', 'invite-password')}
          />
          <p className="mt-1 text-xs text-muted-foreground">{t('passwordHint', { min: MIN_PASSWORD })}</p>
          <FieldError fieldId="invite-password" message={errors.password} />
        </div>
        <div>
          <Label htmlFor="invite-confirm">{t('confirmPassword')}</Label>
          <Input
            id="invite-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => { setConfirmPassword(e.target.value); clearError('confirmPassword'); }}
            invalid={!!errors.confirmPassword}
            {...fieldProps('confirmPassword', 'invite-confirm')}
          />
          <FieldError fieldId="invite-confirm" message={errors.confirmPassword} />
        </div>
        <FormAlert message={formError} />
        <Button type="submit" size="lg" className="w-full" disabled={isSending}>
          {isSending && <Loader2 className="h-4 w-4 animate-spin" />} {t('submit')}
        </Button>
      </form>
    </Card>
  );
}

export default function StaffInvitationPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}>
        <StaffInvitationForm />
      </Suspense>
    </div>
  );
}
