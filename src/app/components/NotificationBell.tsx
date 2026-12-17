'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Car,
  CheckCircle,
  ClipboardCheck,
  Clock,
  Crown,
  FileText,
  FileWarning,
  ImagePlus,
  MessageSquare,
  MessageSquareWarning,
  Receipt,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Star,
  Undo2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useChat } from '@/context/ChatContext';

/**
 * Cloche de notifications (liste, « tout marquer comme lu », historique). Sortie de TopAppBar
 * pour être aussi affichée dans la barre de l'espace d'administration.
 */

type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

// ✅ i18n : icône par type de notification (remplace les emojis pour un rendu plus soigné)
const NOTIFICATION_ICONS: Record<string, IconComponent> = {
  NEW_BOOKING_REQUEST: Calendar,
  BOOKING_STATUS_CHANGED: CheckCircle,
  INCIDENT_REPORTED: AlertTriangle,
  INCIDENT_STATUS_UPDATED: AlertTriangle,
  INCIDENT_RESOLVED_OWNER: ShieldCheck,
  INCIDENT_RESOLVED_RENTER: ShieldCheck,
  CHECKOUT_VALIDATED: ClipboardCheck,
  NEW_CHAT_MESSAGE: MessageSquare,
  NEW_INQUIRY_MESSAGE: MessageSquare,
  PAYMENT_SUCCESS_BOOKING: CheckCircle,
  PAYMENT_SUCCESS_BOOST: Rocket,
  PAYMENT_VALIDATED_RENTER: CheckCircle,
  PAYMENT_VALIDATED_OWNER: CheckCircle,
  BOOST_ACTIVATED: Rocket,
  PAYMENT_REJECTED_BOOKING: XCircle,
  PAYMENT_REJECTED_BOOST: XCircle,
  // Réservation pas encore payée : rappel avant que les dates soient libérées.
  BOOKING_PAYMENT_REMINDER: Clock,
  SUBSCRIPTION_EXPIRED: Crown,
  SUBSCRIPTION_EXPIRING_SOON: Crown,
  NEW_VERIFICATION_DOCS_SUBMITTED: FileText,
  ACCOUNT_VERIFIED: ShieldCheck,
  VERIFICATION_REJECTED: ShieldAlert,
  DOCUMENT_EXPIRED_SUSPENDED: FileWarning,
  DOCUMENT_EXPIRING_SOON: FileWarning,
  VEHICLE_APPROVED: Car,
  VEHICLE_DOCS_UPDATED: FileText,
  NEW_BOOST_PAYMENT: Rocket,
  BOOST_AD_IMAGE_ADDED: ImagePlus,
  NEW_REVIEW_RECEIVED: Star,
  LISTING_INACTIVITY_WARNING: FileWarning,
  LISTING_UNPUBLISHED_INACTIVITY: FileWarning,
  ACCOUNT_CLOSURE_WARNING: AlertTriangle,
  // V21 : système de paiement
  PAYMENT_DECLARED_ADMIN: Clock,
  PAYMENT_UNDER_REVIEW: Clock,
  FUNDS_RELEASED: Wallet,
  PAYOUT_ACCOUNT_REQUIRED: Wallet,
  PAYOUT_SENT: Receipt,
  PAYOUT_FAILED: AlertTriangle,
  REFUND_ISSUED: Undo2,
  REFUND_SENT: Receipt,
  PAYMENT_COMPLAINT_RECEIVED: MessageSquareWarning,
  PAYMENT_COMPLAINT_ANSWERED: MessageSquareWarning,
  PAYMENT_OPS_ALERT: Wallet,
  // Séparation des tâches : demande de rôles à approuver, changement appliqué
  STAFF_CHANGE_REQUESTED: ShieldAlert,
  STAFF_CHANGE_APPLIED: ShieldCheck,
  SETTING_CHANGE_REQUESTED: ShieldAlert,
  SETTING_CHANGE_APPLIED: ShieldCheck,
};

type NotifTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
};

// ✅ i18n : résout le texte traduit d'une notification à partir de son `type`/`params`.
// Retourne `null` si `type` est absent (historique) ou si la clé n'existe pas encore
// pour cette langue — dans ce cas l'appelant se replie sur `notif.message` brut.
// Montants (remboursement, retenue…) lisibles : « 242 000 » / « 242,000 » selon la langue
// (avant : « 242000 »). Le kirundi suit les usages du français, comme dans l'app.
const AMOUNT_PARAMS = new Set(['amount', 'penaltyAmount']);

function formatAmount(value: unknown, locale: string): string | number {
  const number = typeof value === 'number' ? value : Number(String(value));
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat(locale === 'rn' ? 'fr' : locale, { maximumFractionDigits: 2 }).format(number);
}

function resolveNotificationText(
  notif: { type?: string; params?: Record<string, unknown> },
  t: NotifTranslator,
  tIncidentStatus: (key: string) => string,
  locale: string
): string | null {
  const type = notif.type;
  if (!type) return null;
  const params = notif.params ?? {};

  if (type === 'BOOKING_STATUS_CHANGED') {
    const key = params.status === 'CONFIRMED' ? 'BOOKING_STATUS_CHANGED_CONFIRMED' : 'BOOKING_STATUS_CHANGED_CANCELLED';
    return t.has(key) ? t(key, { vehicleModel: String(params.vehicleModel ?? '') }) : null;
  }

  if (type === 'INCIDENT_REPORTED') {
    if (!t.has('INCIDENT_REPORTED')) return null;
    const roleKey = `reporterRoles.${params.reporterRole}`;
    return t('INCIDENT_REPORTED', {
      reporterRole: t.has(roleKey) ? t(roleKey) : String(params.reporterRole ?? ''),
      bookingId: Number(params.bookingId ?? 0),
      vehicleName: String(params.vehicleName ?? ''),
    });
  }

  if (type === 'INCIDENT_STATUS_UPDATED') {
    if (!t.has('INCIDENT_STATUS_UPDATED')) return null;
    return t('INCIDENT_STATUS_UPDATED', {
      reportId: Number(params.reportId ?? 0),
      bookingId: Number(params.bookingId ?? 0),
      vehicleName: String(params.vehicleName ?? ''),
      oldStatus: tIncidentStatus(String(params.oldStatus ?? '')),
      newStatus: tIncidentStatus(String(params.newStatus ?? '')),
    });
  }

  if (type === 'DOCUMENT_EXPIRED_SUSPENDED') {
    if (!t.has('DOCUMENT_EXPIRED_SUSPENDED')) return null;
    const docKey = `documentTypes.${params.documentName}`;
    return t('DOCUMENT_EXPIRED_SUSPENDED', {
      documentName: t.has(docKey) ? t(docKey) : String(params.documentName ?? ''),
      vehicleMake: String(params.vehicleMake ?? ''),
      vehicleModel: String(params.vehicleModel ?? ''),
    });
  }

  if (type === 'DOCUMENT_EXPIRING_SOON') {
    const daysLeft = Number(params.daysLeft ?? 0);
    const urgencyKey = daysLeft <= 3
      ? 'DOCUMENT_EXPIRING_SOON_URGENT'
      : daysLeft <= 7
      ? 'DOCUMENT_EXPIRING_SOON_REMINDER'
      : 'DOCUMENT_EXPIRING_SOON_INFO';
    if (!t.has(urgencyKey)) return null;
    const docKey = `documentTypes.${params.documentName}`;
    return t(urgencyKey, {
      documentName: t.has(docKey) ? t(docKey) : String(params.documentName ?? ''),
      vehicleMake: String(params.vehicleMake ?? ''),
      vehicleModel: String(params.vehicleModel ?? ''),
      daysLeft,
    });
  }

  // Cas générique : toutes les autres notifications interpolent directement leurs `params`.
  if (!t.has(type)) return null;
  const stringParams: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    stringParams[key] = AMOUNT_PARAMS.has(key) ? formatAmount(value, locale)
      : typeof value === 'number' ? value : String(value);
  }
  return t(type, stringParams);
}

interface NotificationBellProps {
  /** Appelé à l'ouverture de la liste (ex. pour fermer les autres menus de la barre). */
  onOpen?: () => void;
}

export default function NotificationBell({ onOpen }: NotificationBellProps) {
  const { notifications, unreadCount, markAllAsRead, markAsRead } = useNotifications();
  const { openChat } = useChat();
  const { refreshUser } = useAuth();
  const locale = useLocale();
  const t = useTranslations('nav');
  const tNotif = useTranslations('notifications');
  const tIncidentStatus = useTranslations('incident.details.status');

  const [isOpen, setIsOpen] = useState(false);
  // Liste affichée : nouvelles seulement, ou tout l'historique.
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [isLoadingMarkAll, setIsLoadingMarkAll] = useState(false);
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        notificationMenuRef.current &&
        notificationButtonRef.current &&
        !notificationMenuRef.current.contains(target) &&
        !notificationButtonRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAllAsReadClick = async (e: React.MouseEvent) => {
    e.stopPropagation(); // Empêche la fermeture du menu
    setIsLoadingMarkAll(true);
    try {
      await markAllAsRead();
    } catch (error) {
      console.error('❌ Erreur lors du marquage de toutes les notifications:', error);
    } finally {
      setIsLoadingMarkAll(false);
    }
  };

  const handleNotificationButtonClick = () => {
    // Marquer comme lues à la FERMETURE, pas à l'ouverture.
    if (isOpen) {
      markAllAsRead();
      setShowAllNotifications(false); // Réinitialiser pour la prochaine ouverture
    } else {
      onOpen?.();
    }
    setIsOpen((prev) => !prev);
  };

  const handleNotificationClick = async (notif: { id: number; link: string; read?: boolean; isRead?: boolean }) => {
    setIsOpen(false);

    if (!notif.read && !notif.isRead) {
      await markAsRead(notif.id);
    }

    if (notif.link === '#refresh') {
      window.location.reload();
      return;
    }

    // Les anciennes notifications "nouvelle réservation" pointaient vers /vehicles/:id
    // On intercepte ce pattern pour rediriger le propriétaire vers son tableau de bord
    // Les nouvelles notifications ont déjà /dashboard/owner?highlight=<id> directement en base
    if (/^\/vehicles\/\d+$/.test(notif.link)) {
      window.location.assign('/dashboard/owner');
      return;
    }

    try {
      const url = new URL(notif.link, window.location.origin);
      const chatBookingId = url.searchParams.get('open_chat_booking_id');

      if (chatBookingId) {
        const bookingIdNum = parseInt(chatBookingId, 10);
        if (!isNaN(bookingIdNum)) {
          openChat(bookingIdNum);
        }
        // La conversation s'ouvre sans recharger la page : le compte est rechargé quand même, comme
        // pour toute notification (les autres liens rechargent la page, donc le compte).
        void refreshUser();
      } else {
        // Navigation "dure" (pas router.push) : si l'utilisateur est déjà sur la page cible,
        // une navigation Next.js en douceur ne redéclenche pas le chargement des données.
        window.location.assign(notif.link);
      }
    } catch (error) {
      console.log("Lien de notification standard, navigation...", error);
      window.location.assign(notif.link);
    }
  };

  // Notifications NON LUES : read === false OU isRead === false
  const displayedNotifications = showAllNotifications
    ? notifications
    : notifications.filter((notif) => notif.read === false || notif.isRead === false);

  return (
    <div className="relative">
      <button
        ref={notificationButtonRef}
        onClick={handleNotificationButtonClick}
        aria-label={t('notifications')}
        aria-expanded={isOpen}
        className="p-2 rounded-full hover:bg-muted transition-colors relative"
      >
        <Bell className="h-6 w-6 text-muted-foreground" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center font-medium">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div ref={notificationMenuRef} className="fixed inset-x-4 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-80 max-w-sm sm:max-w-none bg-card rounded-lg shadow-lg border border-border z-50">
          {/* ✅ NOUVEAU : En-tête avec bouton "Tout marquer comme lu" */}
          <div className="flex justify-between items-center p-3 border-b border-border">
            <div className="font-semibold text-foreground">
              {t('notifications')}
            </div>
            {/* Bouton visible seulement s'il y a des notifications non lues */}
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllAsReadClick}
                disabled={isLoadingMarkAll}
                className={`text-xs font-medium px-2 py-1 rounded transition-colors ${
                  isLoadingMarkAll
                    ? 'text-muted-foreground cursor-not-allowed'
                    : 'text-primary hover:text-primary/80 hover:bg-primary/10'
                }`}
              >
                {isLoadingMarkAll ? '⏳' : '✓'} {t('markAllAsRead')}
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {displayedNotifications.length > 0 ? (
              displayedNotifications.map(notif => {
                // ✅ i18n : préfère le rendu traduit via type/params, repli sur `message` brut
                // (historique pré-migration, ou clé pas encore disponible dans cette langue)
                const translatedText = resolveNotificationText(notif, tNotif, tIncidentStatus, locale);
                const NotifIcon = notif.type ? NOTIFICATION_ICONS[notif.type] : undefined;

                return (
                  <div
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif)}
                    className="block cursor-pointer"
                  >
                    <div className="p-3 hover:bg-muted border-b border-border flex items-start gap-2">
                      {NotifIcon && translatedText && (
                        <NotifIcon className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                      )}
                      <div>
                        {/* ✅ SÉCURITÉ : On s'assure d'afficher uniquement des strings */}
                        <p className="text-sm text-foreground">
                          {translatedText ?? (typeof notif.message === 'string' ? notif.message : JSON.stringify(notif.message))}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {notif.createdAt
                            ? new Date(notif.createdAt).toLocaleString(locale)
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground p-4 text-center">
                {t('noNotifications')}
              </p>
            )}
          </div>

          {/* ✅ NOUVEAU : Bouton "Voir l'historique" qui s'affiche seulement si on ne voit pas déjà tout */}
          {!showAllNotifications && notifications.length > 0 && (
            <div className="border-t border-border p-2">
              <button
                onClick={() => setShowAllNotifications(true)}
                className="w-full text-center text-sm text-primary hover:text-primary/80 font-medium py-2 rounded transition-colors hover:bg-primary/10"
              >
                {t('viewHistory')}
              </button>
            </div>
          )}

          {/* ✅ NOUVEAU : Bouton "Voir seulement les nouvelles" qui s'affiche si on regarde l'historique */}
          {showAllNotifications && (
            <div className="border-t border-border p-2">
              <button
                onClick={() => setShowAllNotifications(false)}
                className="w-full text-center text-sm text-primary hover:text-primary/80 font-medium py-2 rounded transition-colors hover:bg-primary/10"
              >
                {t('viewNewOnly')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
