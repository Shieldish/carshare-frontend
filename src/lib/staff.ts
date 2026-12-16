/**
 * Séparation des tâches dans l'administration : types des réponses de /api/admin/me/access,
 * /api/admin/staff, /api/admin/change-requests et /api/admin/audit-log.
 */

export const STAFF_ROLES = ['ACCESS', 'FINANCE', 'MODERATION', 'MARKETING', 'SETTINGS', 'SUPPORT'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Paires de rôles qu'une même personne ne peut pas cumuler (même règle que le serveur). */
export const INCOMPATIBLE_ROLES: StaffRole[][] = [['ACCESS', 'FINANCE']];

export type Permission =
  | 'PAYMENTS_REVIEW' | 'MONEY_OUT' | 'SETTLEMENTS_RELEASE' | 'COMPLAINTS_HANDLE' | 'INCIDENTS_ARBITRATE'
  | 'GIFTS_GRANT' | 'BOOKINGS_OVERRIDE' | 'USERS_VERIFY' | 'USERS_SUSPEND' | 'USERS_DELETE' | 'VEHICLES_MODERATE'
  | 'REVIEWS_MODERATE' | 'INCIDENTS_MANAGE' | 'COMPANIES_MANAGE' | 'PROMOTIONS_MANAGE' | 'SETTINGS_MANAGE'
  | 'STAFF_MANAGE' | 'AUDIT_VIEW';

export interface StaffPerson {
  id: number;
  name: string;
  email: string;
}

export interface MyAccess {
  person: StaffPerson;
  roles: StaffRole[];
  permissions: Permission[];
  conflicts: StaffRole[][];
  approvalsWaiting: number;
  /** Double authentification : exigée, activée, session ouverte avec un code. */
  mfaRequired: boolean;
  mfaEnabled: boolean;
  mfaVerified: boolean;
}

export interface StaffMember {
  person: StaffPerson;
  roles: StaffRole[];
  conflicts: StaffRole[][];
  pendingRequest: boolean;
  /** Compte pas encore activé : lien envoyé (sentAt), valable jusqu'à expiresAt. */
  invitationPending?: boolean;
  invitationSentAt?: string | null;
  invitationExpiresAt?: string | null;
}

export type ChangeRequestStatus = 'PENDING' | 'APPLIED' | 'REJECTED' | 'CANCELLED';

export interface ChangeRequest {
  id: number;
  /** STAFF_ROLES : rôles d'une personne. SETTING : un réglage de la plateforme. */
  type: 'STAFF_ROLES' | 'SETTING';
  settingKey: string | null;
  previousValue: string | null;
  requestedValue: string | null;
  target: StaffPerson | null;
  previousRoles: StaffRole[];
  requestedRoles: StaffRole[];
  reason: string;
  status: ChangeRequestStatus;
  requestedBy: StaffPerson | null;
  requestedAt: string;
  decidedBy: StaffPerson | null;
  decidedAt: string | null;
  decisionNote: string | null;
  approvedAlone: boolean;
  canApprove: boolean;
  canCancel: boolean;
  soloApprovalAvailableAt: string | null;
  /** Nouvelle personne invitée (compte créé pour l'équipe, pas encore activé). */
  invitation?: boolean;
}

export interface AuditEntry {
  id: number;
  occurredAt: string;
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  outcome: 'DONE' | 'DENIED';
  targetType: string | null;
  targetId: string | null;
  details: string | null;
}

export interface AuditPage {
  items: AuditEntry[];
  total: number;
  page: number;
  size: number;
}

/** Rôles triés dans l'ordre d'affichage. */
export function sortRoles(roles: StaffRole[]): StaffRole[] {
  return STAFF_ROLES.filter((role) => roles.includes(role));
}

export function incompatiblePair(roles: StaffRole[]): StaffRole[] | null {
  return INCOMPATIBLE_ROLES.find((pair) => pair.every((role) => roles.includes(role))) ?? null;
}
