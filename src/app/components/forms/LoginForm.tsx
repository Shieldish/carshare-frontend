'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { jwtDecode } from 'jwt-decode';
import { Input, Label, Button, FieldError, FormAlert } from '@/app/components/ui';
import { useFieldErrors, isBlank, isEmail, type FieldErrors } from '@/lib/formErrors';
import { ResendVerificationButton } from './EmailVerification';

interface LoginFormProps {
  redirectTo?: string;
}

interface DecodedToken {
  role?: string;
}

export default function LoginForm({ redirectTo = '/' }: LoginFormProps) {
  const t = useTranslations('auth.login');
  const tToast = useTranslations('toast.errors');
  const tf = useTranslations('forms.errors');
  const router = useRouter();
  const { login } = useAuth();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } =
    useFieldErrors<'email' | 'password'>();

  const [showPassword, setShowPassword] = useState(false);
  // Adresse pas encore confirmée (inscription en attente, ou ancien compte) : message et « renvoyer le lien ».
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const locale = useLocale();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    clearError(e.target.name as 'email' | 'password');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    resetErrors();
    setUnverifiedEmail(null);
    // Mêmes règles que le serveur (LoginRequest) : email valide, mot de passe de 6 caractères au moins.
    const found: FieldErrors<'email' | 'password'> = {};
    if (isBlank(formData.email)) found.email = tf('required');
    else if (!isEmail(formData.email)) found.email = tf('email');
    if (!formData.password) found.password = tf('required');
    else if (formData.password.length < 6) found.password = tf('minLength', { min: 6 });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setIsLoading(true);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // platform : l'appareil apparaît comme « site web » dans la liste des appareils connectés.
        // locale : langue de l'e-mail de confirmation si l'adresse n'est pas encore confirmée.
        body: JSON.stringify({ email: formData.email.trim(), password: formData.password, platform: 'WEB', locale }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => null) as { code?: string } | null;
        if (error?.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(formData.email.trim());
          return;
        }
        throw new Error(tToast(response.status === 429 ? 'tooManyRequests' : 'invalidCredentials'));
      }

      // On récupère les nouveaux champs envoyés par le backend
      const { token, refreshToken, requiresPayment, pendingPaymentId } = await response.json();

      // On connecte l'utilisateur ; le jeton de renouvellement garde la session ouverte 60 jours.
      login(token, refreshToken);

      // Si un paiement est requis, on redirige vers la page de paiement
      if (requiresPayment && pendingPaymentId) {
        console.log('Paiement requis, redirection vers la page de paiement...');
        router.push(`/payment?paymentId=${pendingPaymentId}&type=registration`);
      } else if (redirectTo === '/' && jwtDecode<DecodedToken>(token).role === 'ADMIN') {
        // Un admin qui se connecte sans destination précise (pas de redirect= explicite)
        // atterrit directement sur son dashboard plutôt que sur l'accueil public.
        router.push('/admin');
      } else {
        console.log('Redirection vers:', redirectTo);
        router.push(redirectTo);
      }

      router.refresh();

    } catch (err) {
      // Identifiants refusés : l'erreur concerne le couple email / mot de passe, affichée près du
      // bouton. Serveur injoignable (fetch rejeté) : message réseau traduit.
      if (err instanceof TypeError) {
        showFormError(tToast('network'));
      } else if (err instanceof Error) {
        showFormError(err.message);
      } else {
        showFormError(tToast('unexpected'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
      <div>
        <Label htmlFor="email">{t('emailLabel')}</Label>
        <Input
          type="email"
          name="email"
          id="email"
          required
          value={formData.email}
          onChange={handleChange}
          invalid={!!errors.email}
          {...fieldProps('email')}
        />
        <FieldError fieldId="email" message={errors.email} />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="password" className="text-small font-medium text-foreground">{t('passwordLabel')}</label>
          <div className="text-small">
            <Link href="/forgot-password" className="font-medium text-primary hover:text-primary/80">
              {t('forgotPasswordLink')}
            </Link>
          </div>
        </div>
        <div className="relative">
          <Input
            type={showPassword ? 'text' : 'password'}
            name="password"
            id="password"
            required
            className="pr-10 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
            value={formData.password}
            onChange={handleChange}
            invalid={!!errors.password}
            {...fieldProps('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Eye className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
        <FieldError fieldId="password" message={errors.password} />
      </div>

      <FormAlert message={formError} />

      {unverifiedEmail && (
        <div role="alert" className="space-y-3 rounded-lg border-l-4 border-primary bg-muted px-4 py-3">
          <p className="font-medium text-foreground">{t('emailNotVerifiedTitle')}</p>
          <p className="text-small text-muted-foreground">{t('emailNotVerifiedText', { email: unverifiedEmail })}</p>
          <ResendVerificationButton email={unverifiedEmail} />
        </div>
      )}

      <Button type="submit" disabled={isLoading} size="lg" className="w-full">
        {isLoading ? t('submitting') : t('submitButton')}
      </Button>
    </form>
  );
}