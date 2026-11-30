'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Globe } from 'lucide-react';
import { setLocale } from '@/app/actions/setLocale';
import { locales, localeNames, type Locale } from '@/i18n/config';
import { useAuth } from '@/context/AuthContext';
import { saveAccountLocale } from '@/lib/accountLocale';

interface LanguageSwitcherProps {
  variant?: 'desktop' | 'mobile';
  onSelect?: () => void;
}

export default function LanguageSwitcher({ variant = 'desktop', onSelect }: LanguageSwitcherProps) {
  const locale = useLocale() as Locale;
  const t = useTranslations('languageSwitcher');
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current &&
        buttonRef.current &&
        !menuRef.current.contains(target) &&
        !buttonRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (next: Locale) => {
    setIsOpen(false);
    onSelect?.();
    if (next === locale) return;
    startTransition(async () => {
      // Connecté : la langue est enregistrée sur le compte (la même dans l'app et pour les notifications).
      if (user) {
        try {
          await saveAccountLocale(next);
          await refreshUser();
        } catch {
          // Hors connexion : la langue change sur ce navigateur seulement.
        }
      }
      await setLocale(next);
      router.refresh();
    });
  };

  return (
    <div className={`relative ${variant === 'mobile' ? 'w-full' : ''}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title={t('label')}
        disabled={isPending}
        className={
          variant === 'desktop'
            ? 'flex items-center space-x-1.5 p-2 rounded-full hover:bg-muted transition-colors text-muted-foreground disabled:opacity-50'
            : 'flex items-center space-x-3 w-full px-4 py-3 text-foreground hover:bg-primary/10 rounded-lg transition-colors text-left font-medium disabled:opacity-50'
        }
      >
        <Globe className={variant === 'desktop' ? 'h-5 w-5' : 'h-5 w-5 text-muted-foreground'} />
        <span className={variant === 'desktop' ? 'hidden lg:inline text-sm font-medium' : ''}>
          {localeNames[locale]}
        </span>
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          className={
            variant === 'desktop'
              ? 'absolute right-0 mt-2 w-44 bg-card rounded-xl shadow-lg border border-border py-2 z-50'
              : 'mt-1 w-full bg-muted rounded-lg border border-border py-1'
          }
        >
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              role="menuitemradio"
              aria-checked={l === locale}
              onClick={() => handleSelect(l)}
              className="flex items-center justify-between w-full px-4 py-2 text-sm text-foreground hover:bg-muted transition-colors"
            >
              <span>{localeNames[l]}</span>
              {l === locale && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
