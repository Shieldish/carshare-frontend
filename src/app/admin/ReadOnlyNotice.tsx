'use client';

import { useTranslations } from 'next-intl';
import { Eye } from 'lucide-react';
import type { Permission } from '@/lib/staff';
import { useAdminAccess } from './AdminAccessContext';

/**
 * Bandeau « lecture seule » quand aucun des rôles de la personne ne permet d'agir sur la page.
 * Les boutons correspondants sont cachés ; le serveur refuse de toute façon.
 */
export default function ReadOnlyNotice({ permissions }: { permissions: Permission[] }) {
  const t = useTranslations('admin.staff');
  const { access, can } = useAdminAccess();
  if (!access || permissions.some(can)) {
    return null;
  }
  return (
    <p className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm text-muted-foreground" role="status">
      <Eye className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> {t('readOnlyPage')}
    </p>
  );
}
