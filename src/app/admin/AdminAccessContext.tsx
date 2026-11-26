'use client';

import { createContext, useContext } from 'react';
import type { MyAccess, Permission } from '@/lib/staff';

/**
 * Rôles et permissions de la personne connectée dans l'administration. Sert à n'afficher que ce
 * qu'elle peut faire ; le serveur vérifie de toute façon chaque action.
 */
interface AdminAccessValue {
  access: MyAccess | null;
  can: (permission: Permission) => boolean;
  /** Relit les droits et les compteurs (après une demande ou une approbation). */
  reload: () => void;
}

export const AdminAccessContext = createContext<AdminAccessValue>({
  access: null,
  can: () => false,
  reload: () => {},
});

export function useAdminAccess() {
  return useContext(AdminAccessContext);
}
