'use client';

import { useState, useEffect, useRef } from 'react';
import { useIsClient } from '@/hooks/useIsClient';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  ChevronDown,
  UserCircle,
  LogIn,
  UserPlus,
  Sun,
  Moon,
  HelpCircle,
  Car,
  LogOut,
  User,
  Calendar,
  BarChart3,
  Bell,
  DollarSign,
  UserCog,
  Menu,
  X,
  AlertTriangle,
  CheckCircle,
  XCircle,
  MessageSquare,
  Rocket,
  ShieldCheck,
  ShieldAlert,
  FileWarning,
  FileText,
  ClipboardCheck,
  Crown,
  ImagePlus,
  Star,
  Heart,
  Wallet,
  Receipt,
  Undo2,
  Clock,
  MessageSquareWarning
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useChat } from '@/context/ChatContext';
import { useTheme } from 'next-themes';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from './LanguageSwitcher';

type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

interface ProfileMenuItem {
  icon: IconComponent;
  label: string;
  href?: string;
  onClick?: () => void;
  divider?: boolean;
}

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
  PAYMENT_SUCCESS_BOOKING: CheckCircle,
  PAYMENT_SUCCESS_BOOST: Rocket,
  PAYMENT_VALIDATED_RENTER: CheckCircle,
  PAYMENT_VALIDATED_OWNER: CheckCircle,
  BOOST_ACTIVATED: Rocket,
  PAYMENT_REJECTED_BOOKING: XCircle,
  PAYMENT_REJECTED_BOOST: XCircle,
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
};

type NotifTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
};

// ✅ i18n : résout le texte traduit d'une notification à partir de son `type`/`params`.
// Retourne `null` si `type` est absent (historique) ou si la clé n'existe pas encore
// pour cette langue — dans ce cas l'appelant se replie sur `notif.message` brut.
function resolveNotificationText(
  notif: { type?: string; params?: Record<string, unknown> },
  t: NotifTranslator,
  tIncidentStatus: (key: string) => string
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
    stringParams[key] = typeof value === 'number' ? value : String(value);
  }
  return t(type, stringParams);
}

const TopAppBar = () => {
  const router = useRouter();
  const { user, logout, isLoading } = useAuth();
  const { notifications, unreadCount, markAllAsRead, markAsRead } = useNotifications();
  const { openChat } = useChat();
  const locale = useLocale();
  const t = useTranslations('nav');
  const tNotif = useTranslations('notifications');
  const tIncidentStatus = useTranslations('incident.details.status');

  // ✅ CORRECTION : On a retiré "theme" car on utilise uniquement "resolvedTheme"
  const { setTheme, resolvedTheme } = useTheme();

  const mounted = useIsClient();

  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isNotificationMenuOpen, setIsNotificationMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // ✅ NOUVEAU : État pour gérer l'affichage des notifications (nouvelles ou historique)
  const [showAllNotifications, setShowAllNotifications] = useState(false);

  // ✅ NOUVEAU : État pour gérer le loading du bouton "Tout marquer comme lu"
  const [isLoadingMarkAll, setIsLoadingMarkAll] = useState(false);

  const [isScrolled, setIsScrolled] = useState(false);
  
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      
      if (
        profileMenuRef.current && 
        profileButtonRef.current &&
        !profileMenuRef.current.contains(target) &&
        !profileButtonRef.current.contains(target)
      ) {
        setIsProfileMenuOpen(false);
      }

      if (
        notificationMenuRef.current && 
        notificationButtonRef.current &&
        !notificationMenuRef.current.contains(target) &&
        !notificationButtonRef.current.contains(target)
      ) {
        setIsNotificationMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setIsProfileMenuOpen(false);
    setIsMobileMenuOpen(false);
    router.push('/');
    router.refresh();
  };

  const handleThemeToggle = () => {
    const newTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    setIsProfileMenuOpen(false);
  };

  // ✅ NOUVEAU : Fonction pour marquer TOUTES les notifications comme lues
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

  const handleProfileButtonClick = () => {
    setIsProfileMenuOpen(prev => !prev);
    setIsNotificationMenuOpen(false);
  };

  const handleNotificationButtonClick = () => {
    // ✅ CRITIQUE FIX : Marquer comme lues à la FERMETURE, pas à l'ouverture
    // Si le menu est actuellement OUVERT et on clique pour le FERMER
    if (isNotificationMenuOpen) {
      markAllAsRead();
      setShowAllNotifications(false); // Réinitialiser pour la prochaine ouverture
    }
    
    setIsNotificationMenuOpen(prev => !prev);
    setIsProfileMenuOpen(false);
    setIsMobileMenuOpen(false);
  };

  const handleNotificationClick = async (notif: { id: number; link: string; read?: boolean; isRead?: boolean }) => {
    setIsNotificationMenuOpen(false);

    if (!notif.read && !notif.isRead) {
      await markAsRead(notif.id);
    }

    if (notif.link === '#refresh') {
      window.location.reload();
      return;
    }

    // ✅ Les anciennes notifications "nouvelle réservation" pointaient vers /vehicles/:id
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
      } else {
        // ✅ Navigation "dure" (pas router.push) : si l'utilisateur est déjà sur la page
        // cible (ex: déjà sur "Mes Véhicules" quand la notification arrive), une navigation
        // Next.js en douceur ne redéclenche pas le chargement des données — la page resterait
        // affichée avec les anciennes infos. Un rechargement complet garantit des données
        // fraîches à chaque clic, quelle que soit la page où se trouve l'utilisateur.
        window.location.assign(notif.link);
      }
    } catch (error) {
      console.log("Lien de notification standard, navigation...", error);
      window.location.assign(notif.link);
    }
  };

  // ✅ CRITICAL FIX : Créer la liste filtrée des notifications à afficher
  // On cherche les notifications NON LUES : read === false OU isRead === false
  const displayedNotifications = showAllNotifications 
    ? notifications // Si on veut tout voir, on prend toute la liste
    : notifications.filter(notif => notif.read === false || notif.isRead === false); // Sinon, on ne prend que celles non lues

  // ✅ CORRECTION : Ajout du fragment <> et du spacer h-16 pour éviter que la page "saute"
  // quand le composant passe de l'état de chargement à l'état chargé.
  if (!mounted || isLoading) {
    return (
      <>
        <header className="fixed top-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md h-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-10 w-10 bg-muted rounded animate-pulse"></div>
              <div className="h-6 w-32 bg-muted rounded animate-pulse"></div>
            </div>
            <div className="hidden lg:block h-8 w-32 bg-muted rounded animate-pulse"></div>
            <div className="h-10 w-10 bg-muted rounded-full animate-pulse"></div>
          </div>
        </header>
        {/* ✅ Spacer identique à celui du bas du fichier — évite le saut de page */}
        <div className="h-16"></div>
      </>
    );
  }

  const isDark = resolvedTheme === 'dark';

  const profileMenuItems: ProfileMenuItem[] = user ? [
    { icon: User, label: t('profile'), href: '/profile' },
    { icon: Car, label: t('myVehicles'), href: '/vehicles' },
    { icon: Calendar, label: t('myBookings'), href: '/bookings/my-bookings' },
    { icon: BarChart3, label: t('ownerDashboard'), href: '/dashboard/owner' },
    { icon: DollarSign, label: t('finances'), href: '/dashboard/financial' },
    { icon: Wallet, label: t('payouts'), href: '/dashboard/financial/payouts' },
    { icon: Receipt, label: t('receipts'), href: '/receipts' },
    ...(user.role === 'ADMIN' ? [{
      icon: UserCog,
      label: t('adminPanel'),
      href: '/admin'
    }] : []),
    { icon: LogOut, label: t('signOut'), onClick: handleLogout, divider: true },
    { icon: isDark ? Sun : Moon, label: isDark ? t('lightMode') : t('darkMode'), onClick: handleThemeToggle },
    { icon: HelpCircle, label: t('customerService'), href: '/faq' }
  ] : [
    { icon: LogIn, label: t('signIn'), href: '/login' },
    { icon: UserPlus, label: t('signUp'), href: '/register', divider: true },
    { icon: isDark ? Sun : Moon, label: isDark ? t('lightMode') : t('darkMode'), onClick: handleThemeToggle },
    { icon: HelpCircle, label: t('customerService'), href: '/faq' }
  ];

  return (
    <>
      <header 
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled 
            ? 'bg-card/95 backdrop-blur-md shadow-lg border-b border-border' 
            : 'bg-card/80 backdrop-blur-sm'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 h-16">

            {/* Logo à gauche : seul élément autorisé à rétrécir quand la place manque, pour que
                les icônes et le menu restent toujours visibles (connecté : 3 boutons de 40px+). */}
            <div className="min-w-0 flex-1 lg:flex-none">
              <Link href="/" className="flex items-center space-x-2 group">
                <Image
                  src="/assets/icons/logo.svg"
                  alt="BudaxDrive Logo"
                  width={150}
                  height={45}
                  className="group-hover:scale-105 transition-transform h-auto w-full max-w-[150px] md:max-w-[192px]"
                />
              </Link>
            </div>

            {/* Bouton "Pourquoi OurCarShare" (Caché sur mobile, visible sur Desktop) */}
            <div className="hidden lg:flex flex-1 justify-center">
              <Link
                href="/how-it-works"
                className="px-6 py-2 text-foreground hover:text-primary transition-colors font-medium rounded-lg hover:bg-muted"
              >
                {t('whyOurCarShare')}
              </Link>
            </div>

            {/* Droite: Notifications + Menus */}
            <div className="flex-shrink-0 flex items-center space-x-0.5 sm:space-x-2 md:space-x-4">

              {/* Favoris (Visible partout, uniquement si connecté) */}
              {user && (
                <Link
                  href="/favorites"
                  className="p-2 rounded-full hover:bg-muted transition-colors"
                  title={t('favorites')}
                  aria-label={t('favorites')}
                >
                  <Heart className="h-6 w-6 text-muted-foreground" />
                </Link>
              )}

              {/* Notifications (Visible partout) */}
              {user && (
                <div className="relative">
                  <button
                    ref={notificationButtonRef}
                    onClick={handleNotificationButtonClick}
                    className="p-2 rounded-full hover:bg-muted transition-colors relative"
                  >
                    <Bell className="h-6 w-6 text-muted-foreground" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center font-medium">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  
                  {isNotificationMenuOpen && (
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
                            const translatedText = resolveNotificationText(notif, tNotif, tIncidentStatus);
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
              )}

              {/* Sélecteur de langue (Caché sur Mobile, Visible Desktop) */}
              <div className="hidden lg:block">
                <LanguageSwitcher variant="desktop" />
              </div>

              {/* Menu profil (Caché sur Mobile, Visible Desktop) */}
              <div className="hidden lg:block relative">
                <button
                  ref={profileButtonRef}
                  onClick={handleProfileButtonClick}
                  className="flex items-center space-x-2 p-2 rounded-full hover:bg-muted transition-colors group"
                >
                  {user ? (
                    user.profilePictureUrl ? (
                      <div className="h-10 w-10 rounded-full overflow-hidden border border-border shadow-sm">
                        <Image 
                          src={user.profilePictureUrl} 
                          alt="Profile" 
                          width={40} 
                          height={40} 
                          className="w-full h-full object-cover" 
                        />
                      </div>
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold">
                        {user.sub.split('@')[0].charAt(0).toUpperCase()}
                      </div>
                    )
                  ) : (
                    <UserCircle className="h-10 w-10 text-muted-foreground group-hover:text-primary" />
                  )}
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                
                {isProfileMenuOpen && (
                  <div ref={profileMenuRef} className="absolute right-0 mt-2 w-64 bg-card rounded-xl shadow-lg border border-border py-2">
                    {user && (
                      <div className="px-4 py-3 border-b border-border">
                        <div className="flex items-center space-x-3">
                          {user.profilePictureUrl ? (
                            <div className="h-10 w-10 rounded-full overflow-hidden border border-border flex-shrink-0">
                              <Image 
                                src={user.profilePictureUrl} 
                                alt="Profile" 
                                width={40} 
                                height={40} 
                                className="w-full h-full object-cover" 
                              />
                            </div>
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold flex-shrink-0">
                              {user.sub.split('@')[0].charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="overflow-hidden">
                            <p className="font-medium text-foreground truncate">{user.firstName || user.sub.split('@')[0]}</p>
                            <p className="text-sm text-muted-foreground truncate">{user.sub}</p>
                          </div>
                        </div>
                      </div>
                    )}
                    {profileMenuItems.map((item, index) => (
                      <div key={index}>
                        {item.divider && <div className="border-t border-border my-2"></div>}
                        {item.href ? (
                          <Link href={item.href} className="flex items-center space-x-3 px-4 py-3 text-foreground hover:bg-muted" onClick={() => setIsProfileMenuOpen(false)}>
                            <item.icon className="h-5 w-5" /><span>{item.label}</span>
                          </Link>
                        ) : (
                          <button onClick={item.onClick} className="flex items-center space-x-3 w-full px-4 py-3 text-foreground hover:bg-muted text-left">
                            <item.icon className="h-5 w-5" /><span>{item.label}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* BOUTON MENU BURGER (Visible Uniquement sur Mobile) */}
              <div className="lg:hidden flex items-center">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(!isMobileMenuOpen);
                    setIsNotificationMenuOpen(false);
                  }}
                  className="p-2 rounded-md text-muted-foreground hover:bg-muted transition-colors"
                >
                  {isMobileMenuOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
                </button>
              </div>

            </div>
          </div>
        </div>

        {/* --- MENU DÉROULANT COMPLET POUR MOBILE --- */}
        {isMobileMenuOpen && (
          <div className="lg:hidden absolute top-16 left-0 w-full bg-card shadow-2xl border-t border-border max-h-[calc(100vh-4rem)] supports-[height:100dvh]:max-h-[calc(100dvh-4rem)] overflow-y-auto">
            <div className="px-4 py-4 space-y-1">
              
              <Link
                href="/how-it-works"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center space-x-3 px-4 py-3 text-foreground hover:bg-primary/10 rounded-lg font-medium"
              >
                <HelpCircle className="h-5 w-5 text-primary" />
                <span>{t('whyOurCarShare')}</span>
              </Link>

              <LanguageSwitcher variant="mobile" onSelect={() => setIsMobileMenuOpen(false)} />

              <div className="border-t border-border my-2"></div>

              {/* Infos de l'utilisateur */}
              {user && (
                <div className="px-4 py-4 flex items-center space-x-4 mb-2 bg-muted rounded-lg">
                  {user.profilePictureUrl ? (
                    <div className="h-12 w-12 rounded-full overflow-hidden border-2 border-border shadow-sm flex-shrink-0">
                      <Image 
                        src={user.profilePictureUrl} 
                        alt="Profile" 
                        width={48} 
                        height={48} 
                        className="w-full h-full object-cover" 
                      />
                    </div>
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg shadow-sm flex-shrink-0">
                      {user.sub.split('@')[0].charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="overflow-hidden">
                    <p className="font-semibold text-foreground truncate">
                      {user.firstName || user.sub.split('@')[0]}
                    </p>
                    <p className="text-sm text-muted-foreground truncate">
                      {user.sub}
                    </p>
                  </div>
                </div>
              )}

              {/* Tous les autres liens (Mon Profil, Login, Langue, Thème...) injectés automatiquement */}
              {profileMenuItems.map((item, index) => (
                <div key={index}>
                  {item.divider && <div className="border-t border-border my-2"></div>}
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="flex items-center space-x-3 px-4 py-3 text-foreground hover:bg-primary/10 rounded-lg transition-colors font-medium"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <item.icon className="h-5 w-5 text-muted-foreground" />
                      <span>{item.label}</span>
                    </Link>
                  ) : (
                    <button
                      onClick={() => {
                        if (item.onClick) item.onClick();
                        setIsMobileMenuOpen(false); 
                      }}
                      className="flex items-center space-x-3 w-full px-4 py-3 text-foreground hover:bg-primary/10 rounded-lg transition-colors text-left font-medium"
                    >
                      <item.icon className="h-5 w-5 text-muted-foreground" />
                      <span>{item.label}</span>
                    </button>
                  )}
                </div>
              ))}

            </div>
          </div>
        )}
      </header>

      {/* Spacer pour éviter que le contenu soit caché sous la barre fixe */}
      <div className="h-16"></div>
    </>
  );
};

export default TopAppBar;