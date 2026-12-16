'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { KeyRound, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { saveTokens } from '@/lib/authTokens';
import { serverErrorField } from '@/lib/formErrors';
import { Button, FieldError, Input, Label } from '@/app/components/ui';

type Field = 'current' | 'next' | 'confirm';

/**
 * Changer son mot de passe en étant connecté (le mot de passe actuel, puis le nouveau). Les autres
 * appareils sont déconnectés ; celui-ci reçoit de nouveaux jetons et reste connecté.
 */
export default function ChangePassword() {
  const t = useTranslations('profile.password');
  const tToast = useTranslations('toast.errors');
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<Field, string>>({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setValues({ current: '', next: '', confirm: '' });
    setErrors({});
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!values.current) found.current = t('required');
    if (values.next.length < 8) found.next = tToast('passwordTooShort');
    if (values.confirm !== values.next) found.confirm = t('mismatch');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const fresh = (await apiClient.put('/api/users/me/password', {
        currentPassword: values.current,
        newPassword: values.next,
      })) as { token: string; refreshToken: string };
      saveTokens(fresh.token, fresh.refreshToken);
      toast.success(t('changed'));
      close();
    } catch (error) {
      const field = serverErrorField(error, ['currentPassword', 'newPassword'] as const);
      const text = apiErrorText(error, tToast, tToast('generic'));
      if (field) {
        setErrors({ [field === 'currentPassword' ? 'current' : 'next']: text });
      } else {
        toast.error(text);
      }
    } finally {
      setBusy(false);
    }
  };

  const field = (name: Field, label: string, autoComplete: string) => (
    <div>
      <Label htmlFor={`password-${name}`}>{label}</Label>
      <Input
        id={`password-${name}`}
        type="password"
        autoComplete={autoComplete}
        value={values[name]}
        invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `password-${name}-error` : undefined}
        onChange={(e) => {
          setValues((v) => ({ ...v, [name]: e.target.value }));
          if (errors[name]) setErrors((err) => ({ ...err, [name]: undefined }));
        }}
      />
      <FieldError fieldId={`password-${name}`} message={errors[name]} />
    </div>
  );

  return (
    <div className="mt-8 bg-card rounded-2xl shadow-sm border border-border p-6">
      <h2 className="text-lg font-bold text-foreground flex items-center gap-2 mb-2">
        <KeyRound className="w-5 h-5 text-primary" />
        {t('title')}
      </h2>
      <p className="text-sm text-muted-foreground mb-4">{t('description')}</p>

      {!open ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          {t('open')}
        </Button>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4 max-w-md">
          {field('current', t('current'), 'current-password')}
          {field('next', t('new'), 'new-password')}
          {field('confirm', t('confirm'), 'new-password')}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('save')}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={close} disabled={busy}>
              {t('cancel')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
