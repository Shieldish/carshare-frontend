'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiClient, ApiError } from '@/lib/apiClient';
import { Loader2, ArrowLeft, Building2, Eye, EyeOff, Calendar } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { getApiErrorMessageKey } from '@/lib/apiErrorMessages';
import { useFieldErrors, serverErrorField, isBlank, isEmail, isPhone, type FieldErrors } from '@/lib/formErrors';
import { Input, Label, Button, FieldError, FormAlert } from '@/app/components/ui';
import { useSiteConfig } from '@/lib/siteConfig';
import { formatNumber } from '@/lib/formatNumber';
import { EmailSentPanel } from '@/app/components/forms/EmailVerification';

const TEXT_FIELDS = ['companyName', 'firstName', 'lastName', 'email', 'password', 'confirmPassword', 'phoneNumber'] as const;
type TextField = (typeof TEXT_FIELDS)[number];
const FIELDS = [...TEXT_FIELDS, 'acceptTerms'] as const;
type Field = (typeof FIELDS)[number];

/** Mêmes règles que le serveur (CompanyRegisterRequest) : 8 caractères au moins (NIST), 64 au plus. */
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 64;

export default function RegisterCompanyPage() {
  const t = useTranslations('auth.registerCompany');
  const { config: siteConfig, loaded: siteConfigLoaded } = useSiteConfig();
  const tFeature = useTranslations('toast.errors');
  const tToast = useTranslations('toast.errors');
  const tf = useTranslations('forms.errors');
  const tRegister = useTranslations('auth.register');
  const locale = useLocale();

  const [formData, setFormData] = useState<Record<TextField, string>>({
    companyName: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
  });

  const [acceptTerms, setAcceptTerms] = useState(false);
  // Adresse à laquelle le lien de confirmation est parti : le formulaire laisse place au message.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } = useFieldErrors<Field>();

  // ✅ NOUVEAU : État pour la durée d'abonnement initial
  const [duration, setDuration] = useState<1 | 12>(1);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    clearError(e.target.name as TextField);
  };

  // Mêmes règles que le serveur (CompanyRegisterRequest) : on signale tout d'un coup, champ par champ.
  const validate = (): FieldErrors<Field> => {
    const found: FieldErrors<Field> = {};
    const name = formData.companyName.trim();
    if (isBlank(name)) found.companyName = tf('required');
    else if (name.length < 2 || name.length > 100) found.companyName = tf('lengthRange', { min: 2, max: 100 });
    if (isBlank(formData.firstName)) found.firstName = tf('required');
    if (isBlank(formData.lastName)) found.lastName = tf('required');
    if (isBlank(formData.email)) found.email = tf('required');
    else if (!isEmail(formData.email)) found.email = tf('email');
    if (!formData.password) found.password = tf('required');
    else if (formData.password.length < MIN_PASSWORD) found.password = tf('minLength', { min: MIN_PASSWORD });
    else if (formData.password.length > MAX_PASSWORD) found.password = tf('maxLength', { max: MAX_PASSWORD });
    if (!formData.confirmPassword) found.confirmPassword = tf('required');
    else if (formData.password !== formData.confirmPassword) found.confirmPassword = t('passwordMismatch');
    if (isBlank(formData.phoneNumber)) found.phoneNumber = tf('required');
    else if (!isPhone(formData.phoneNumber)) found.phoneNumber = tf('phone');
    if (!acceptTerms) found.acceptTerms = tf('mustAccept');
    return found;
  };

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
        companyName: formData.companyName.trim(),
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phoneNumber: formData.phoneNumber.trim(),
        durationInMonths: duration, // ✅ On envoie la durée au backend
        acceptTerms,
        locale,
      };

      // L'entreprise, le compte et les frais d'inscription sont créés au clic sur le lien reçu par
      // e-mail. Ensuite, la connexion mène à la page de paiement des frais (réponse requiresPayment).
      await apiClient.post('/api/auth/register-company', dataToSend);
      setSentTo(dataToSend.email);

    } catch (err: unknown) {
      console.error("Erreur lors de la création de l'entreprise:", err);

      // Nom d'entreprise déjà pris : code dédié (COMPANY_NAME_TAKEN) ; repli sur l'ancien texte
      // pour un serveur pas encore mis à jour.
      const rawMessage = err instanceof ApiError ? err.message : '';
      const isCompanyNameConflict =
        (err instanceof ApiError && err.code === 'COMPANY_NAME_TAKEN') ||
        (rawMessage.includes('existe déjà') && rawMessage.toLowerCase().includes('entreprise')) ||
        rawMessage.includes('companies_name_key');
      if (isCompanyNameConflict) {
        showErrors({ companyName: t('companyNameTaken') });
        return;
      }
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

  if (siteConfigLoaded && !siteConfig.features.companyRegistration) {
    return <p className="max-w-lg mx-auto p-6 text-center text-muted-foreground">{tFeature('featureDisabled')}</p>;
  }

  if (sentTo) {
    return (
      <div className="min-h-screen bg-background flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-lg">
          <div className="bg-card py-8 px-4 shadow-xl sm:rounded-2xl sm:px-10 border border-border">
            <EmailSentPanel email={sentTo} onEdit={() => setSentTo(null)} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-4">
          <div className="p-3 bg-primary rounded-full shadow-lg">
            <Building2 className="w-8 h-8 text-primary-foreground" />
          </div>
        </div>
        <h2 className="mt-6 text-center font-display text-display text-foreground">
          {t('title')}
        </h2>
        <p className="mt-2 text-center text-small text-muted-foreground">
          {t('subtitle')}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="bg-card py-8 px-4 shadow-xl sm:rounded-2xl sm:px-10 border border-border">
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
            <div>
              <Label htmlFor="companyName">
                {t('companyNameLabel')} <span className="text-destructive">*</span>
              </Label>
              <Input type="text" name="companyName" id="companyName" required value={formData.companyName} onChange={handleChange} disabled={isLoading}
                invalid={!!errors.companyName} {...fieldProps('companyName')} />
              <FieldError fieldId="companyName" message={errors.companyName} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="firstName">{t('firstNameLabel')} <span className="text-destructive">*</span></Label>
                <Input type="text" name="firstName" id="firstName" required value={formData.firstName} onChange={handleChange} disabled={isLoading}
                  invalid={!!errors.firstName} {...fieldProps('firstName')} />
                <FieldError fieldId="firstName" message={errors.firstName} />
              </div>
              <div>
                <Label htmlFor="lastName">{t('lastNameLabel')} <span className="text-destructive">*</span></Label>
                <Input type="text" name="lastName" id="lastName" required value={formData.lastName} onChange={handleChange} disabled={isLoading}
                  invalid={!!errors.lastName} {...fieldProps('lastName')} />
                <FieldError fieldId="lastName" message={errors.lastName} />
              </div>
            </div>

            <div>
              <Label htmlFor="email">{t('emailLabel')} <span className="text-destructive">*</span></Label>
              <Input type="email" name="email" id="email" required value={formData.email} onChange={handleChange} disabled={isLoading}
                invalid={!!errors.email} {...fieldProps('email')} />
              <FieldError fieldId="email" message={errors.email} />
            </div>

            <div>
              <Label htmlFor="password">{t('passwordLabel')} <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input type={showPassword ? 'text' : 'password'} name="password" id="password" required minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} className="pr-10" value={formData.password} onChange={handleChange} disabled={isLoading}
                  invalid={!!errors.password} {...fieldProps('password')} />
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                  <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
              <FieldError fieldId="password" message={errors.password} />
            </div>

            <div>
              <Label htmlFor="confirmPassword">{t('confirmPasswordLabel')} <span className="text-destructive">*</span></Label>
              <Input type="password" name="confirmPassword" id="confirmPassword" required minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD} value={formData.confirmPassword} onChange={handleChange} disabled={isLoading}
                invalid={!!errors.confirmPassword} {...fieldProps('confirmPassword')} />
              <FieldError fieldId="confirmPassword" message={errors.confirmPassword} />
            </div>

            <div>
              <Label htmlFor="phoneNumber">{t('phoneLabel')} <span className="text-destructive">*</span></Label>
              <Input type="tel" name="phoneNumber" id="phoneNumber" required placeholder="Ex: +257 79 12 34 56" value={formData.phoneNumber} onChange={handleChange} disabled={isLoading}
                invalid={!!errors.phoneNumber} {...fieldProps('phoneNumber')} />
              <FieldError fieldId="phoneNumber" message={errors.phoneNumber} />
            </div>

            {/* ✅ NOUVEAU : Choix de la formule (1 mois / 1 an) */}
            <div className="pt-4 border-t border-border">
              <Label className="mb-3">
                {t('planLabel')}
              </Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDuration(1)}
                  className={`p-3 border-2 rounded-xl text-center transition-all ${
                    duration === 1 ? 'border-primary bg-primary/5 dark:bg-primary/20' : 'border-border hover:border-primary/40'
                  }`}
                >
                  <h4 className="font-bold text-foreground">{t('plan1Month')}</h4>
                  <p className="text-small font-semibold text-primary">{t('plan1MonthPrice', { amount: formatNumber(siteConfig.prices.premiumMonth) })}</p>
                </button>

                <button
                  type="button"
                  onClick={() => setDuration(12)}
                  className={`p-3 border-2 rounded-xl text-center transition-all relative ${
                    duration === 12 ? 'border-primary bg-primary/5 dark:bg-primary/20' : 'border-border hover:border-primary/40'
                  }`}
                >
                  <div className="absolute -top-3 left-1/2 transform -translate-x-1/2 bg-accent text-accent-foreground text-micro font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                    {t('plan1YearBadge', { amount: formatNumber(Math.max(0, siteConfig.prices.premiumMonth * 12 - siteConfig.prices.premiumYear)) })}
                  </div>
                  <h4 className="font-bold text-foreground flex items-center justify-center gap-1">
                    <Calendar size={14}/> {t('plan1Year')}
                  </h4>
                  <p className="text-small font-semibold text-primary">{t('plan1YearPrice', { amount: formatNumber(siteConfig.prices.premiumYear) })}</p>
                </button>
              </div>
            </div>

            {/* Conditions d'utilisation et confidentialité : acceptation obligatoire, enregistrée par le serveur. */}
            <div>
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="acceptTerms"
                  name="acceptTerms"
                  checked={acceptTerms}
                  disabled={isLoading}
                  onChange={(e) => { setAcceptTerms(e.target.checked); clearError('acceptTerms'); }}
                  className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-border text-primary focus:ring-primary"
                  {...fieldProps('acceptTerms')}
                />
                <label htmlFor="acceptTerms" className="text-small text-foreground">
                  {tRegister.rich('acceptTerms', {
                    terms: (chunks) => <Link href="/terms" target="_blank" className="font-medium text-primary underline hover:text-primary/80">{chunks}</Link>,
                    privacy: (chunks) => <Link href="/privacy" target="_blank" className="font-medium text-primary underline hover:text-primary/80">{chunks}</Link>,
                  })}
                </label>
              </div>
              <FieldError fieldId="acceptTerms" message={errors.acceptTerms} />
            </div>

            <FormAlert message={formError} />

            <Button type="submit" disabled={isLoading} size="lg" className="w-full text-body font-bold">
              {isLoading ? <Loader2 className="animate-spin mr-3" size={20} /> : t('submitButton')}
            </Button>

            <div className="text-center text-small mt-4">
              <Link href="/register" className="inline-flex items-center font-medium text-muted-foreground hover:text-foreground transition-colors">
                <ArrowLeft className="w-4 h-4 mr-1" /> {t('backToIndividual')}
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
