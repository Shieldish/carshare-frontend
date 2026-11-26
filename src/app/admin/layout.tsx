// src/app/admin/layout.tsx
'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import {
  AlertTriangle,
  Car,
  ChevronsLeft,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Shield,
  Star,
  Sun,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useIsClient } from '@/hooks/useIsClient';
import { apiClient } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import LanguageSwitcher from '@/app/components/LanguageSwitcher';
import NotificationBell from '@/app/components/NotificationBell';

/**
 * Espace d'administration (back-office), séparé du site public : pas d'en-tête ni de pied de
 * page du site (voir Header et Footer), sa propre barre, et un menu rangé par métier. Les
 * compteurs « à traiter » viennent de routes admin existantes (aucune nouvelle route).
 */

// Seuls les paiements ont un compteur fiable de tâches à traiter. Le chiffre « vérifications en
// attente » du tableau de bord compte tous les comptes non vérifiés, même sans document envoyé :
// il ne dit pas ce que l'admin doit traiter, donc pas de compteur sur « Utilisateurs ».
type CountKey = 'payments';

interface NavItem {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href: string;
  count?: CountKey;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface Counts {
  payments: number;
  /** Au moins une tâche en retard ou en échec : le compteur passe en rouge. */
  paymentsUrgent: boolean;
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
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useIsClient();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);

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
    (apiClient.get('/api/admin/payment-ops/summary') as Promise<PaymentOpsSummary>)
      .then((s) => {
        if (cancelled) return;
        setCounts({
          payments: s.paymentsToReview + s.payoutsToSend + s.payoutsFailed + s.refundsToSend + s.refundsFailed + s.complaintsOpen,
          paymentsUrgent:
            s.paymentsToReviewLate + s.payoutsFailed + s.refundsFailed + s.settlementsPastLegalDeadline + s.complaintsOverdue > 0,
        });
      })
      .catch(() => {
        // Compteur indisponible : le menu s'affiche simplement sans chiffre.
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, pathname]);

  // Échap ferme le menu sur mobile.
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMobileMenuOpen]);

  const sections: NavSection[] = [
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
        { icon: UserCog, label: t('nav.users'), href: '/admin/users' },
        { icon: Car, label: t('nav.vehicles'), href: '/admin/vehicles' },
        { icon: Star, label: t('nav.reviews'), href: '/admin/reviews' },
      ],
    },
    {
      title: t('sections.marketing'),
      items: [{ icon: Megaphone, label: t('nav.promotions'), href: '/admin/promotions' }],
    },
  ];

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
                  const urgent = item.count === 'payments' && !!counts?.paymentsUrgent;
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
                            title={urgent ? `${t('pendingCount', { count })}, ${t('overdueHint')}` : t('pendingCount', { count })}
                            className={cn(
                              'min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold tabular-nums',
                              urgent
                                ? 'bg-destructive text-destructive-foreground'
                                : active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-foreground',
                              isCollapsed && 'lg:absolute lg:right-1 lg:top-0.5 lg:min-w-[1.25rem] lg:px-1',
                            )}
                          >
                            {count}
                            <span className="sr-only"> — {t('pendingCount', { count })}{urgent ? `, ${t('overdueHint')}` : ''}</span>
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

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
