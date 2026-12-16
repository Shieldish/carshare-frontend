'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getApiErrorMessageKey } from '@/lib/apiErrorMessages';
import { Input, Label, Button, Card, FieldError, FormAlert } from '@/app/components/ui';
import { useFieldErrors, serverErrorField, type FieldErrors } from '@/lib/formErrors';

function ResetPasswordForm() {
  const t = useTranslations('auth.resetPassword');
  const tToast = useTranslations('toast.errors');
  const searchParams = useSearchParams();
  const token = searchParams.get('token'); // On récupère le token dans l'URL
  const router = useRouter();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const tf = useTranslations('forms.errors');
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } =
    useFieldErrors<'newPassword' | 'confirmPassword'>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    resetErrors();

    // 6 caractères au moins, comme à l'inscription : sinon la connexion refuserait ce mot de passe.
    const found: FieldErrors<'newPassword' | 'confirmPassword'> = {};
    if (!newPassword) found.newPassword = tf('required');
    else if (newPassword.length < 8) found.newPassword = tf('minLength', { min: 8 });
    if (!confirmPassword) found.confirmPassword = tf('required');
    else if (newPassword !== confirmPassword) found.confirmPassword = t('passwordMismatch');
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }

    if (!token) {
      showFormError(t('missingToken'));
      return;
    }
    setIsLoading(true);

    try {
      await apiClient.resetPassword(token, newPassword);
      setMessage(t('successMessage'));
      // Redirection après 3 secondes
      setTimeout(() => {
        router.push('/login');
      }, 3000);
    } catch (err: unknown) {
      if (serverErrorField(err, ['newPassword'] as const, { PASSWORD_TOO_SHORT: 'newPassword' })) {
        showErrors({ newPassword: tf('minLength', { min: 8 }) });
        return;
      }
      const key = getApiErrorMessageKey(err);
      showFormError(key === 'generic' ? tToast('expiredOrError') : tToast(key));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="max-w-md w-full space-y-8 p-8 shadow-md">
      <div>
        <h2 className="mt-6 text-center font-display text-display text-foreground">
          {t('title')}
        </h2>
      </div>

      <form ref={formRef} className="mt-8 space-y-6" onSubmit={handleSubmit} noValidate>
        {message && (
          <div className="p-4 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800 rounded-md text-small">
            {message}
          </div>
        )}
        <div className="space-y-4">
          <div>
            <Label htmlFor="new-password" className="sr-only">{t('newPasswordLabel')}</Label>
            <Input
              id="new-password"
              name="password"
              type="password"
              required
              placeholder={t('newPasswordPlaceholder')}
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); clearError('newPassword'); }}
              invalid={!!errors.newPassword}
              {...fieldProps('newPassword', 'new-password')}
            />
            <FieldError fieldId="new-password" message={errors.newPassword} />
          </div>
          <div>
            <Label htmlFor="confirm-password" className="sr-only">{t('confirmPasswordLabel')}</Label>
            <Input
              id="confirm-password"
              name="confirmPassword"
              type="password"
              required
              placeholder={t('confirmPasswordPlaceholder')}
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); clearError('confirmPassword'); }}
              invalid={!!errors.confirmPassword}
              {...fieldProps('confirmPassword', 'confirm-password')}
            />
            <FieldError fieldId="confirm-password" message={errors.confirmPassword} />
          </div>
        </div>

        <FormAlert message={formError} />

        <Button type="submit" disabled={isLoading || !token} size="lg" className="w-full">
          {isLoading ? t('submitting') : t('submitButton')}
        </Button>

        <div className="text-center mt-4">
          <Link href="/login" className="font-medium text-primary hover:text-primary/80 text-small">
            {t('backToLogin')}
          </Link>
        </div>
      </form>
    </Card>
  );
}

// Next.js demande d'envelopper les composants qui utilisent useSearchParams dans un Suspense
export default function ResetPasswordPage() {
  const t = useTranslations('auth.resetPassword');
  return (
    <div className="min-h-screen flex items-center justify-center bg-background py-12 px-4 sm:px-6 lg:px-8 transition-colors">
      <Suspense fallback={<div className="text-muted-foreground">{t('loadingFallback')}</div>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}