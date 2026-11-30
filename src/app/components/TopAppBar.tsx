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
  DollarSign,
  UserCog,
  Menu,
  X,
  Heart,
  Wallet,
  Receipt,
  ArrowLeftRight,
  PlusCircle,
  CalendarDays,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/context/ChatContext';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationBell from './NotificationBell';
import { useMarketplaceMode } from '@/lib/mode';

type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

interface ProfileMenuItem {
  icon: IconComponent;
  label: string;
  href?: string;
  onClick?: () => void;
  divider?: boolean;
}

const TopAppBar = () => {
  const router = useRouter();
  const { user, logout, isLoading } = useAuth();
  const { unreadCount } = useChat();
  const t = useTranslations('nav');
  const { mode, isHost, switchMode, pending: modePending } = useMarketplaceMode();

  // ✅ CORRECTION : On a retiré "theme" car on utilise uniquement "resolvedTheme"
  const { setTheme, resolvedTheme } = useTheme();

  const mounted = useIsClient();

  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [isScrolled, setIsScrolled] = useState(false);
  
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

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

  const handleProfileButtonClick = () => {
    setIsProfileMenuOpen(prev => !prev);
  };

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

  // Menus selon le mode, comme dans l'app : locataire (voyages, favoris) ou propriétaire
  // (aujourd'hui, véhicules, revenus). L'administration n'apparaît que pour l'équipe.
  const adminItems: ProfileMenuItem[] = user?.isStaff ? [{ icon: UserCog, label: t('adminPanel'), href: '/admin' }] : [];
  const commonEnd: ProfileMenuItem[] = [
    { icon: LogOut, label: t('signOut'), onClick: handleLogout, divider: true },
    { icon: isDark ? Sun : Moon, label: isDark ? t('lightMode') : t('darkMode'), onClick: handleThemeToggle },
    { icon: HelpCircle, label: t('customerService'), href: '/faq' }
  ];
  const profileMenuItems: ProfileMenuItem[] = !user ? [
    { icon: LogIn, label: t('signIn'), href: '/login' },
    { icon: UserPlus, label: t('signUp'), href: '/register', divider: true },
    { icon: isDark ? Sun : Moon, label: isDark ? t('lightMode') : t('darkMode'), onClick: handleThemeToggle },
    { icon: HelpCircle, label: t('customerService'), href: '/faq' }
  ] : mode === 'HOST' ? [
    { icon: CalendarDays, label: t('today'), href: '/dashboard/owner' },
    { icon: Car, label: t('myVehicles'), href: '/vehicles' },
    { icon: DollarSign, label: t('finances'), href: '/dashboard/financial' },
    { icon: Wallet, label: t('payouts'), href: '/dashboard/financial/payouts' },
    { icon: Receipt, label: t('receipts'), href: '/receipts' },
    { icon: User, label: t('profile'), href: '/profile' },
    ...adminItems,
    ...commonEnd,
  ] : [
    { icon: User, label: t('profile'), href: '/profile' },
    { icon: Calendar, label: t('myTrips'), href: '/bookings/my-bookings' },
    { icon: Heart, label: t('favorites'), href: '/favorites' },
    { icon: Receipt, label: t('receipts'), href: '/receipts' },
    ...adminItems,
    ...commonEnd,
  ];

  // Bascule de mode (ou « Devenir propriétaire »), au même endroit dans l'en-tête et le menu mobile.
  const modeAction = user ? (isHost
    ? { icon: ArrowLeftRight, label: mode === 'HOST' ? t('switchToRenter') : t('switchToHost'), run: () => switchMode(mode === 'HOST' ? 'RENTER' : 'HOST') }
    : { icon: PlusCircle, label: t('becomeHost'), run: () => router.push('/become-host') }) : null;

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
            {user && mode === 'HOST' && (
              <span className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
                {t('hostModeBadge')}
              </span>
            )}

            {/* Bouton "Pourquoi OurCarShare" (Caché sur mobile, visible sur Desktop) */}
            <div className="hidden lg:flex flex-1 justify-center">
              <Link
                href="/how-it-works"
                className="px-4 xl:px-6 py-2 whitespace-nowrap text-foreground hover:text-primary transition-colors font-medium rounded-lg hover:bg-muted"
              >
                {t('whyOurCarShare')}
              </Link>
            </div>

            {/* Droite: Notifications + Menus */}
            <div className="flex-shrink-0 flex items-center space-x-0.5 sm:space-x-2 md:space-x-4">

              {/* Bascule de mode / Devenir propriétaire (desktop) */}
              {modeAction && (
                <button
                  type="button"
                  onClick={modeAction.run}
                  disabled={modePending}
                  aria-label={modeAction.label}
                  title={modeAction.label}
                  className="hidden lg:inline-flex items-center gap-2 p-2 xl:px-3 rounded-full text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <modeAction.icon className="h-5 w-5 xl:h-4 xl:w-4" />
                  {/* Texte à partir de 1280 px ; entre 1024 et 1280, l'icône seule laisse la place au reste. */}
                  <span className="hidden xl:inline">{modeAction.label}</span>
                </button>
              )}

              {/* Messages avec les non-lus (comme Airbnb) ; les favoris sont dans le menu. */}
              {user && (
                <Link
                  href="/messages"
                  className="relative p-2 rounded-full hover:bg-muted transition-colors"
                  title={t('messages')}
                  aria-label={unreadCount > 0 ? t('messagesUnread', { count: unreadCount }) : t('messages')}
                >
                  <MessageCircle className="h-6 w-6 text-muted-foreground" />
                  {unreadCount > 0 && (
                    <span aria-hidden className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Notifications (Visible partout) */}
              {user && (
                <NotificationBell onOpen={() => { setIsProfileMenuOpen(false); setIsMobileMenuOpen(false); }} />
              )}

              {/* Sélecteur de langue (Caché sur Mobile, Visible Desktop) */}
              <div className="hidden lg:block">
                <LanguageSwitcher variant="desktop" />
              </div>

              {/* Menu profil (Caché sur Mobile, Visible Desktop) */}
              <div className="hidden lg:block relative">
                <button
                  ref={profileButtonRef}
                  type="button"
                  onClick={handleProfileButtonClick}
                  aria-label={t('profile')}
                  aria-haspopup="menu"
                  aria-expanded={isProfileMenuOpen}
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
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(!isMobileMenuOpen);
                  }}
                  aria-label={isMobileMenuOpen ? t('closeMenu') : t('openMenu')}
                  aria-expanded={isMobileMenuOpen}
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

              {modeAction && (
                <button
                  type="button"
                  onClick={() => { modeAction.run(); setIsMobileMenuOpen(false); }}
                  disabled={modePending}
                  className="flex items-center space-x-3 w-full px-4 py-3 rounded-lg border border-border text-foreground hover:bg-primary/10 transition-colors text-left font-semibold"
                >
                  <modeAction.icon className="h-5 w-5 text-primary" />
                  <span>{modeAction.label}</span>
                </button>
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