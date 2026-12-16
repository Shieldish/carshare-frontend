'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, FormAlert } from '@/app/components/ui';

type AccountType = 'PERSON' | 'COMPANY' | 'EXISTING_ACCOUNT';
type Stage = 'ready' | 'done' | 'expired' | 'invalid' | 'exists';

interface Confirmed {
  email: string;
  accountType: AccountType;
  requiresPayment: boolean;
}

/**
 * Lien reçu par e-mail après l'inscription. La confirmation demande un clic sur le bouton (et non
 * la simple ouverture du lien) : les antivirus des messageries ouvrent les liens tout seuls, ce qui
 * ne doit pas suffire à créer un compte. Pas de connexion automatique : la personne se connecte.
 */
function VerifyEmailContent() {
  const t = useTranslations('verifyEmail');
  const tToast = useTranslations('toast.errors');
  const token = useSearchParams().get('token');
  const router = useRouter();
  const { user, logout } = useAuth();

  const [stage, setStage] = useState<Stage>(token ? 'ready' : 'invalid');
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setIsSending(true);
    setError(null);
    try {
      const data = (await apiClient.post('/api/auth/verify-email', { token })) as Confirmed;
      setConfirmed(data);
      setStage('done');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === 'EMAIL_VERIFICATION_EXPIRED') setStage('expired');
      else if (code === 'EMAIL_VERIFICATION_INVALID') setStage('invalid');
      else if (code === 'EMAIL_ALREADY_EXISTS') setStage('exists');
      else setError(apiErrorText(err, tToast, tToast('unexpected')));
    } finally {
      setIsSending(false);
    }
  };

  const goToLogin = async () => {
    // Un autre compte est ouvert dans ce navigateur : on le ferme d'abord.
    if (user) await logout();
    router.push('/login?registration=success');
  };

  if (stage === 'done' && confirmed) {
    const text = confirmed.accountType === 'COMPANY' ? t('doneCompany')
      : confirmed.accountType === 'EXISTING_ACCOUNT' ? t('doneExisting') : t('donePerson');
    return (
      <Card className="w-full max-w-md space-y-5 p-8 text-center shadow-md">
        <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-foreground">{t('doneTitle')}</h1>
        <p className="text-sm text-foreground">{text}</p>
        <p className="break-all text-sm font-medium text-muted-foreground">{confirmed.email}</p>
        {user && user.email !== confirmed.email && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t('otherAccountOpen', { email: user.email ?? '' })}</p>
        )}
        <Button size="lg" className="w-full" onClick={goToLogin}>{t('goToLogin')}</Button>
      </Card>
    );
  }

  if (stage === 'expired' || stage === 'invalid' || stage === 'exists') {
    const title = stage === 'expired' ? t('expiredTitle') : stage === 'exists' ? t('existsTitle') : t('invalidTitle');
    const text = stage === 'expired' ? t('expiredText') : stage === 'exists' ? t('existsText') : t('invalidText');
    return (
      <Card className="w-full max-w-md space-y-4 p-8 text-center shadow-md">
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
        <div className="flex flex-col items-center gap-2 text-sm sm:flex-row sm:justify-center sm:gap-6">
          {stage === 'expired' && (
            <Link href="/register" className="font-medium text-primary hover:text-primary/80">{t('registerAgain')}</Link>
          )}
          <Link href="/login" className="font-medium text-primary hover:text-primary/80">{t('backToLogin')}</Link>
        </div>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md space-y-6 p-8 text-center shadow-md">
      <MailCheck className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-foreground">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <FormAlert message={error} />
      <Button size="lg" className="w-full" onClick={confirm} disabled={isSending}>
        {isSending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} {t('confirm')}
      </Button>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
