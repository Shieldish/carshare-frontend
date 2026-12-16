'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ShieldCheck } from 'lucide-react';

/**
 * Vérification d'identité exigée par le serveur (canBookVehicles / canPublishVehicles du profil) :
 * pièce d'identité + permis + selfie pour réserver, pièce d'identité + selfie pour mettre une
 * voiture en ligne. Dit quoi faire et mène à la section « vérification » du profil, qui ne demande
 * que les documents de ce but (?verify=book|publish). Même texte que l'app.
 */
export default function IdentityVerificationNotice({ purpose, className = '' }: {
  purpose: 'book' | 'publish';
  className?: string;
}) {
  const t = useTranslations('identityVerification');
  return (
    <div
      role="status"
      className={`rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200 ${className}`}
    >
      <p className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
        {t(`${purpose}.title`)}
      </p>
      <p className="mt-1 text-sm">{t(`${purpose}.text`)}</p>
      <Link href={`/profile?verify=${purpose}#verification`} className="mt-3 inline-flex text-sm font-semibold underline underline-offset-4">
        {t('cta')}
      </Link>
    </div>
  );
}
