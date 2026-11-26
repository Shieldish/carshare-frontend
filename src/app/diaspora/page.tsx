'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Send, Users, CreditCard, ShieldCheck, Info } from 'lucide-react';
import { Card } from '@/app/components/ui';
import { useSiteConfig } from '@/lib/siteConfig';

/**
 * Payer depuis l'étranger : les trois façons de payer une location pour la diaspora,
 * de la plus simple (francs envoyés sur Mobile Money) à la carte bancaire.
 */
export default function DiasporaPage() {
  const t = useTranslations('money.diaspora');
  const tToast = useTranslations('toast.errors');
  const { config: siteConfig, loaded } = useSiteConfig();

  const options = [
    { icon: Send, key: 'mobileMoney' },
    { icon: Users, key: 'relative' },
    { icon: CreditCard, key: 'card' },
  ] as const;

  if (loaded && !siteConfig.features.diasporaPage) {
    return <p className="max-w-3xl mx-auto p-4 sm:p-6 md:p-8 text-muted-foreground">{tToast('featureDisabled')}</p>;
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t('title')}</h1>
        <p className="text-muted-foreground mt-2">{t('intro')}</p>
      </div>

      {options.map(({ icon: Icon, key }) => (
        <Card key={key} className="p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-2">
            <Icon className="w-5 h-5 text-primary shrink-0" />
            {t(`${key}.title`)}
          </h2>
          <p className="text-sm text-muted-foreground mb-3">{t(`${key}.when`)}</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground">
            <li>{t(`${key}.step1`)}</li>
            <li>{t(`${key}.step2`)}</li>
            <li>{t(`${key}.step3`)}</li>
          </ol>
        </Card>
      ))}

      <Card className="p-4 sm:p-6 bg-muted/50">
        <h2 className="text-base font-semibold text-foreground flex items-center gap-2 mb-2">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
          {t('protectionTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('protection')}</p>
      </Card>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {t('exchangeNote')}{' '}
          <Link href="/payments/complaints" className="underline hover:text-primary">{t('contact')}</Link>
        </span>
      </p>
    </div>
  );
}
