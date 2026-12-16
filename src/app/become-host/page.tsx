'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Car, CheckCircle2, LockKeyhole, ShieldCheck, Wallet } from 'lucide-react';
import { Button, Card } from '@/app/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useMarketplaceMode } from '@/lib/mode';

/**
 * « Devenir propriétaire » (comme « Mettre mon logement sur Airbnb » ou « List your car » chez
 * Turo) : le même compte, sans nouvelle inscription. Publier sa première voiture fait de vous un
 * propriétaire, et le site passe en mode propriétaire. Même contenu que l'écran de l'app.
 */
export default function BecomeHostPage() {
  const t = useTranslations('becomeHost');
  const router = useRouter();
  const { user } = useAuth();
  const { isHost, switchMode, pending } = useMarketplaceMode();
  // Étape « identité » faite quand le serveur autorise la mise en ligne (pièce + selfie vérifiés) ;
  // le permis n'est pas exigé pour proposer sa voiture.
  const verified = user?.canPublishVehicles === true;

  const steps = [
    { icon: ShieldCheck, key: 'identity', done: verified },
    { icon: Car, key: 'vehicle', done: false },
    { icon: Wallet, key: 'payout', done: false },
    { icon: LockKeyhole, key: 'secure', done: false },
  ] as const;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground text-balance">{t('title')}</h1>
        <p className="text-muted-foreground mt-2">{t('intro')}</p>
      </div>

      <Card className="p-4 sm:p-6">
        <ol className="space-y-5">
          {steps.map(({ icon: Icon, key, done }, index) => (
            <li key={key} className="flex items-start gap-4">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${done ? 'bg-primary text-primary-foreground' : 'bg-muted text-primary'}`}>
                {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold text-foreground">{index + 1}. {t(`steps.${key}.title`)}</h2>
                <p className="text-sm text-muted-foreground mt-0.5">{t(`steps.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {isHost ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-muted p-4">
          <p className="text-sm text-foreground">{t('alreadyHost')}</p>
          <Button type="button" onClick={() => switchMode('HOST')} disabled={pending}>
            <ArrowLeftRight className="h-4 w-4" />
            {t('switchToHost')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{user ? t('sameAccount') : t('loginFirst')}</p>
          <Button type="button" size="lg" onClick={() => router.push(user ? '/vehicles/add' : '/login?redirect=/become-host')}>
            <Car className="h-4 w-4" />
            {user ? t('cta') : t('ctaLogin')}
          </Button>
        </div>
      )}
    </div>
  );
}
