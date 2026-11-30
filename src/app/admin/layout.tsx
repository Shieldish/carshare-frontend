// src/app/admin/layout.tsx
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import {
  AlertTriangle,
  Car,
  ClipboardCheck,
  ChevronsLeft,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  ScrollText,
  Settings2,
  Shield,
  ShieldAlert,
  Star,
  Sun,
  UserCog,
  Wallet,
  X,
  Flag,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useIsClient } from '@/hooks/useIsClient';
import { apiClient } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import LanguageSwitcher from '@/app/components/LanguageSwitcher';
import NotificationBell from '@/app/components/NotificationBell';
import { AdminAccessContext } from './AdminAccessContext';
import type { MyAccess, Permission } from '@/lib/staff';
import StaffMfaGate from './StaffMfaGate';
import { STAFF_MFA_EVENT, clearStaffSession } from '@/lib/staffSession';

/**
 * Espace d'administration (back-office), séparé du site public : pas d'en-tête ni de pied de
 * page du site (voir Header et Footer), sa propre barre, et un menu rangé par métier. Les
 * compteurs « à traiter » viennent de routes admin existantes (aucune nouvelle route).
 */

// Compteurs de tâches à traiter : paiements (opérations d'argent), approbations (demandes de rôles),
// utilisateurs (documents envoyés et pas encore vérifiés : « documentsToReview », pas l'ancien
// « pendingVerifications » qui comptait aussi les comptes sans aucun document).
type CountKey = 'payments' | 'approvals' | 'users';

interface NavItem {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href: string;
  count?: CountKey;
  /** Rubrique visible seulement avec l'une de ces permissions. */
  permissions?: Permission[];
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface Counts {
  payments: number;
  /** Au moins une tâche en retard ou en échec : le compteur passe en rouge. */
  paymentsUrgent: boolean;
  /** Demandes de changement de rôles que je peux approuver. */
  approvals: number;
  /** Documents d'identité envoyés et pas encore vérifiés. */
  users: number;
}

interface PaymentOpsSummary {
  paymentsToReview: number;
  paymentsToReviewLate: number;
  payoutsToSend: number;
  payoutsFailed: number;
  refundsToSend: number;
  refundsFailed: number;
  settlementsPastLegalDeadline: number;
  complaintsOpen: number;
  complaintsOverdue: number;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations('admin.layout');
  const tNav = useTranslations('nav');
  const tStaff = useTranslations('admin.staff');
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useIsClient();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [access, setAccess] = useState<MyAccess | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.push('/');
    }
  }, [isAdmin, isLoading, router]);

  // Compteurs relus à chaque changement de page : après avoir traité un paiement puis changé de
  // rubrique, le chiffre est à jour. Un échec laisse simplement le menu sans compteur.
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    // D'abord mes droits : tant que le code de double authentification n'est pas donné, les
    // compteurs seraient refusés, inutile de les demander.
    (async () => {
      let mine: MyAccess | null = null;
      try {
        mine = await apiClient.get('/api/admin/me/access') as MyAccess;
      } catch {
        mine = null;
      }
      if (cancelled) return;
      setAccess(mine);
      if (!mine || (mine.mfaRequired && !mine.mfaVerified)) {
        setCounts(null);
        return;
      }
      const [summary, stats] = await Promise.allSettled([
        apiClient.get('/api/admin/payment-ops/summary') as Promise<PaymentOpsSummary>,
        apiClient.get('/api/admin/dashboard-stats') as Promise<{ documentsToReview?: number }>,
      ]);
      if (cancelled) return;
      const s = summary.status === 'fulfilled' ? summary.value : null;
      setCounts({
        payments: s ? s.paymentsToReview + s.payoutsToSend + s.payoutsFailed + s.refundsToSend + s.refundsFailed + s.complaintsOpen : 0,
        paymentsUrgent: s
          ? s.paymentsToReviewLate + s.payoutsFailed + s.refundsFailed + s.settlementsPastLegalDeadline + s.complaintsOverdue > 0
          : false,
        approvals: mine.approvalsWaiting ?? 0,
        users: stats.status === 'fulfilled' ? stats.value.documentsToReview ?? 0 : 0,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, pathname, reloadKey]);

  // Le serveur réclame le code (session expirée) : on relit les droits, la porte s'affiche.
  useEffect(() => {
    window.addEventListener(STAFF_MFA_EVENT, reload);
    return () => window.removeEventListener(STAFF_MFA_EVENT, reload);
  }, [reload]);

  const can = useCallback((permission: Permission) => !!access?.permissions.includes(permission), [access]);
  const mfaPending = !!access && access.mfaRequired && !access.mfaVerified;
  const accessValue = useMemo(() => ({ access, can, reload }), [access, can, reload]);

  // Échap ferme le menu sur mobile.
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMobileMenuOpen]);

  const sections: NavSection[] = ([
    {
      title: t('sections.today'),
      items: [{ icon: LayoutDashboard, label: t('nav.dashboard'), href: '/admin' }],
    },
    {
      title: t('sections.operations'),
      items: [
        { icon: Wallet, label: t('nav.payments'), href: '/admin/payments', count: 'payments' },
        { icon: AlertTriangle, label: t('nav.incidents'), href: '/admin/incidents' },
      ],
    },
    {
      title: t('sections.moderation'),
      items: [
        { icon: UserCog, label: t('nav.users'), href: '/admin/users', count: 'users' },
        { icon: Car, label: t('nav.vehicles'), href: '/admin/vehicles' },
        { icon: Star, label: t('nav.reviews'), href: '/admin/reviews' },
        { icon: Flag, label: t('nav.reports'), href: '/admin/reports' },
      ],
    },
    {
      title: t('sections.marketing'),
      items: [{ icon: Megaphone, label: t('nav.promotions'), href: '/admin/promotions' }],
    },
    {
      title: t('sections.security'),
      items: [
        { icon: ShieldAlert, label: t('nav.team'), href: '/admin/team' },
        { icon: ClipboardCheck, label: t('nav.approvals'), href: '/admin/approvals', count: 'approvals', permissions: ['STAFF_MANAGE', 'SETTINGS_MANAGE'] },
        { icon: ScrollText, label: t('nav.audit'), href: '/admin/audit', permissions: ['AUDIT_VIEW'] },
      ],
    },
    {
      title: t('sections.platform'),
      items: [{ icon: Settings2, label: t('nav.settings'), href: '/admin/settings' }],
    },
  ] as NavSection[])
    .map((section) => ({ ...section, items: section.items.filter((item) => !item.permissions || item.permissions.some(can)) }))
    .filter((section) => section.items.length > 0);

  const isActive = (href: string) => pathname === href || (href !== '/admin' && !!pathname?.startsWith(href));
  const currentItem = sections.flatMap((section) => section.items).find((item) => isActive(item.href));

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">{t('verifyingPermissions')}</p>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return null;
  }

  const closeMobileMenu = () => setIsMobileMenuOpen(false);
  const handleLogout = () => {
    clearStaffSession();
    logout();
    router.push('/');
  };
  const isDark = mounted && resolvedTheme === 'dark';
  const displayName = user.firstName || user.sub.split('@')[0];

  return (
    <div className="min-h-screen bg-muted/30 lg:flex">
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" aria-hidden="true" onClick={closeMobileMenu} />
      )}

      <aside
        id="admin-sidebar"
        aria-label={t('panelTitle')}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card',
          'transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:max-w-none lg:translate-x-0',
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
          isCollapsed ? 'lg:w-20' : 'lg:w-64',
        )}
      >
        <div className="flex h-16 flex-shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <Link href="/admin" onClick={closeMobileMenu} className="flex min-w-0 items-center gap-2">
            <Image
              src="/assets/icons/logo.svg"
              alt="BudaxDrive"
              width={120}
              height={36}
              className={cn('h-auto w-[120px]', isCollapsed && 'lg:hidden')}
            />
            <Shield className={cn('hidden h-7 w-7 text-primary', isCollapsed && 'lg:block')} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={closeMobileMenu}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
            aria-label={tNav('closeMenu')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className={cn('px-5 pt-4 text-xs font-semibold uppercase tracking-wider text-primary', isCollapsed && 'lg:sr-only')}>
          {t('panelTitle')}
        </p>

        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {sections.map((section) => (
            <div key={section.title} className="mb-4">
              <p className={cn('px-3 pb-1 text-xs font-medium text-muted-foreground', isCollapsed && 'lg:sr-only')}>
                {section.title}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  const count = item.count && counts ? counts[item.count] : 0;
                  // Rouge : délai dépassé ou échec (paiements), ou décision attendue (approbations).
                  // Seuls les paiements disent « en retard » : une demande à approuver ne l'est pas.
                  const overdue = item.count === 'payments' && !!counts?.paymentsUrgent;
                  const urgent = overdue || item.count === 'approvals';
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeMobileMenu}
                        aria-current={active ? 'page' : undefined}
                        title={isCollapsed ? item.label : undefined}
                        className={cn(
                          'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                          active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted',
                          isCollapsed && 'lg:justify-center lg:px-0',
                        )}
                      >
                        <Icon className="h-5 w-5 flex-shrink-0" />
                        <span className={cn('min-w-0 flex-1 truncate', isCollapsed && 'lg:sr-only')}>{item.label}</span>
                        {count > 0 && (
                          <span
                            title={overdue ? `${t('pendingCount', { count })}, ${t('overdueHint')}` : t('pendingCount', { count })}
                            className={cn(
                              'min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums',
                              urgent
                                ? 'bg-destructive text-destructive-foreground'
                                : active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-foreground',
                              isCollapsed && 'lg:absolute lg:right-1 lg:top-0.5 lg:min-w-[1.25rem] lg:px-1',
                            )}
                          >
                            {count}
                            <span className="sr-only"> — {t('pendingCount', { count })}{overdue ? `, ${t('overdueHint')}` : ''}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex-shrink-0 space-y-1 border-t border-border p-3">
          <div className="md:hidden">
            <LanguageSwitcher variant="mobile" onSelect={closeMobileMenu} />
          </div>
          <div className={cn('flex items-center gap-3 px-2 py-2', isCollapsed && 'lg:justify-center lg:px-0')}>
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className={cn('min-w-0', isCollapsed && 'lg:hidden')}>
              <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{t('administrator')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed ? tNav('signOut') : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted',
              isCollapsed && 'lg:justify-center lg:px-0',
            )}
          >
            <LogOut className="h-5 w-5 flex-shrink-0" />
            <span className={cn(isCollapsed && 'lg:sr-only')}>{tNav('signOut')}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed((value) => !value)}
            aria-label={isCollapsed ? t('expand') : t('collapse')}
            className={cn(
              'hidden w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted lg:flex',
              isCollapsed && 'lg:justify-center lg:px-0',
            )}
          >
            <ChevronsLeft className={cn('h-5 w-5 flex-shrink-0 transition-transform', isCollapsed && 'rotate-180')} />
            <span className={cn(isCollapsed && 'lg:sr-only')}>{t('collapse')}</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-card/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="-ml-2 rounded-lg p-2 text-foreground hover:bg-muted lg:hidden"
            aria-label={tNav('openMenu')}
            aria-controls="admin-sidebar"
            aria-expanded={isMobileMenuOpen}
          >
            <Menu className="h-6 w-6" />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            <span className="hidden sm:inline">{t('panelTitle')} · </span>
            <span className="font-semibold text-foreground">{currentItem?.label ?? t('panelTitle')}</span>
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-foreground hover:bg-muted sm:px-3"
            aria-label={t('viewSite')}
          >
            <ExternalLink className="h-4 w-4" />
            <span className="hidden sm:inline">{t('viewSite')}</span>
          </Link>
          <div className="hidden md:block">
            <LanguageSwitcher variant="desktop" />
          </div>
          <NotificationBell onOpen={closeMobileMenu} />
          <button
            type="button"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className="rounded-lg p-2 text-foreground hover:bg-muted"
            aria-label={isDark ? tNav('lightMode') : tNav('darkMode')}
          >
            {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </header>

        {access && access.conflicts.length > 0 && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-900/20 sm:px-6" role="status">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground">
              <ShieldAlert className="h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                {t('conflictBanner', {
                  pair: access.conflicts[0].map((role) => tStaff(`roles.${role}`)).join(' + '),
                })}
              </span>
              <Link href="/admin/team" className="font-semibold text-primary underline-offset-2 hover:underline">
                {t('conflictBannerLink')}
              </Link>
            </p>
          </div>
        )}

        <AdminAccessContext.Provider value={accessValue}>
          <div className="min-w-0 flex-1">
            {mfaPending ? <StaffMfaGate key={String(access.mfaEnabled)} enabled={access.mfaEnabled} onVerified={reload} /> : children}
          </div>
        </AdminAccessContext.Provider>
      </div>
    </div>
  );
}
