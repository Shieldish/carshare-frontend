'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { getApiErrorMessageKey } from '@/lib/apiErrorMessages';
import { useFieldErrors, serverErrorField, isBlank, isEmail, isPhone, type FieldErrors } from '@/lib/formErrors';
import { Input, Label, Button, FieldError, FormAlert } from '@/app/components/ui';
import { useSiteConfig } from '@/lib/siteConfig';

interface RegisterFormProps {
  redirectTo?: string;
}

const FIELDS = ['firstName', 'lastName', 'email', 'password', 'confirmPassword', 'phoneNumber'] as const;
type Field = (typeof FIELDS)[number];

export default function RegisterForm({ redirectTo = '/' }: RegisterFormProps) {
  const t = useTranslations('auth.register');
  const { config: siteConfig } = useSiteConfig();
  const tToast = useTranslations('toast.errors');
  const tf = useTranslations('forms.errors');
  const router = useRouter();

  // --- ÉTATS DU COMPOSANT ---
  const [formData, setFormData] = useState<Record<Field, string>>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();

  // Un seul état pour l'œil du mot de passe principal
  const [showPassword, setShowPassword] = useState(false);

  // --- GESTION DES CHANGEMENTS ---
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    clearError(e.target.name as Field);
  };

  // Mêmes règles que le serveur (RegisterRequest), toutes signalées d'un coup.
  const validate = (): FieldErrors<Field> => {
    const found: FieldErrors<Field> = {};
    if (isBlank(formData.firstName)) found.firstName = tf('required');
    if (isBlank(formData.lastName)) found.lastName = tf('required');
    if (isBlank(formData.email)) found.email = tf('required');
    else if (!isEmail(formData.email)) found.email = tf('email');
    if (!formData.password) found.password = tf('required');
    else if (formData.password.length < 6) found.password = tf('minLength', { min: 6 });
    if (!formData.confirmPassword) found.confirmPassword = tf('required');
    else if (formData.password !== formData.confirmPassword) found.confirmPassword = t('passwordMismatch');
    if (isBlank(formData.phoneNumber)) found.phoneNumber = tf('required');
    else if (!isPhone(formData.phoneNumber)) found.phoneNumber = tf('phone');
    return found;
  };

  // --- SOUMISSION DU FORMULAIRE ---
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    resetErrors();
    const found = validate();
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }

    setIsLoading(true);

    try {
      const dataToSend = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phoneNumber: formData.phoneNumber.trim(),
      };

      await apiClient.post('/api/auth/register', dataToSend);

      const loginRedirect = redirectTo !== '/' ? `?registration=success&redirect=${encodeURIComponent(redirectTo)}` : '?registration=success';
      router.push(`/login${loginRedirect}`);

    } catch (err: unknown) {
      const field = serverErrorField(err, FIELDS, { EMAIL_ALREADY_EXISTS: 'email' });
      const key = getApiErrorMessageKey(err);
      if (field) {
        showErrors({ [field]: key === 'generic' || key === 'validationError' ? tf('invalid') : tToast(key) });
      } else {
        showFormError(tToast(key));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Champs Prénom, Nom */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="firstName">
            {t('firstNameLabel')} <span className="text-destructive">*</span>
          </Label>
          <Input
            type="text"
            name="firstName"
            id="firstName"
            required
            value={formData.firstName}
            onChange={handleChange}
            invalid={!!errors.firstName}
            {...fieldProps('firstName')}
          />
          <FieldError fieldId="firstName" message={errors.firstName} />
        </div>
        <div>
          <Label htmlFor="lastName">
            {t('lastNameLabel')} <span className="text-destructive">*</span>
          </Label>
          <Input
            type="text"
            name="lastName"
            id="lastName"
            required
            value={formData.lastName}
            onChange={handleChange}
            invalid={!!errors.lastName}
            {...fieldProps('lastName')}
          />
          <FieldError fieldId="lastName" message={errors.lastName} />
        </div>
      </div>

      <div>
        <Label htmlFor="email">
          {t('emailLabel')} <span className="text-destructive">*</span>
        </Label>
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

      {/* Champ Mot de passe avec notre propre œil */}
      <div>
        <Label htmlFor="password">
          {t('passwordLabel')} <span className="text-destructive">*</span>
        </Label>
        <div className="relative">
          <Input
            type={showPassword ? 'text' : 'password'}
            name="password"
            id="password"
            required
            minLength={6}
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

      {/* Champ Confirmation Mot de passe (SANS ŒIL) */}
      <div>
        <Label htmlFor="confirmPassword">
          {t('confirmPasswordLabel')} <span className="text-destructive">*</span>
        </Label>
        <Input
          type="password"
          name="confirmPassword"
          id="confirmPassword"
          required
          minLength={6}
          className="[&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
          value={formData.confirmPassword}
          onChange={handleChange}
          invalid={!!errors.confirmPassword}
          {...fieldProps('confirmPassword')}
        />
        <FieldError fieldId="confirmPassword" message={errors.confirmPassword} />
      </div>

      <div>
        <Label htmlFor="phoneNumber">
          {t('phoneLabel')} <span className="text-destructive">*</span>
        </Label>
        <Input
          type="tel"
          name="phoneNumber"
          id="phoneNumber"
          required
          placeholder="Ex: +257 79 12 34 56"
          value={formData.phoneNumber}
          onChange={handleChange}
          invalid={!!errors.phoneNumber}
          {...fieldProps('phoneNumber')}
        />
        <FieldError fieldId="phoneNumber" message={errors.phoneNumber} />
        <p className="mt-1.5 text-micro text-muted-foreground">
          {t('phoneHelp')}
        </p>
      </div>

      {siteConfig.features.companyRegistration && <div className="text-center text-small mb-4">
        <Link href="/register/company" className="font-medium text-primary hover:text-primary/80">
          {t('companyLink')}
        </Link>
      </div>}

      <FormAlert message={formError} />

      <Button type="submit" disabled={isLoading} size="lg" className="w-full">
        {isLoading ? t('submitting') : t('submitButton')}
      </Button>
    </form>
  );
}
