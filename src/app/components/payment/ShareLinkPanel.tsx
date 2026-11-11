'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Users, Copy, Check, Loader2, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { createShareLink, type ShareLink } from '@/lib/payments';
import { apiErrorText } from '@/lib/apiErrorMessages';

/**
 * « Faire payer par un proche » : génère un lien secret (valable 72 h) à envoyer par WhatsApp
 * ou SMS. La personne paie sans compte, depuis le Burundi ou l'étranger.
 */
export default function ShareLinkPanel({ paymentId }: { paymentId: string }) {
  const t = useTranslations('money.share');
  const tToast = useTranslations('toast.errors');
  const [link, setLink] = useState<ShareLink | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    setIsCreating(true);
    try {
      setLink(await createShareLink(paymentId));
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('createError')));
    } finally {
      setIsCreating(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('copyError'));
    }
  };

  const whatsappHref = link ? `https://wa.me/?text=${encodeURIComponent(t('whatsappMessage', { url: link.url }))}` : '#';

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-1">
        <Users size={16} className="text-primary" />
        {t('title')}
      </h3>
      <p className="text-xs text-muted-foreground mb-3">{t('description')}</p>

      {!link ? (
        <button
          type="button"
          onClick={create}
          disabled={isCreating}
          className="w-full py-2.5 rounded-lg border-2 border-primary text-primary font-semibold hover:bg-primary/5 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isCreating && <Loader2 size={16} className="animate-spin" />}
          {t('createButton')}
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-stretch gap-2">
            <input
              readOnly
              value={link.url}
              aria-label={t('linkLabel')}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-foreground"
            />
            <button
              type="button"
              onClick={copy}
              className="shrink-0 px-3 rounded-lg bg-primary text-primary-foreground flex items-center gap-1 text-sm font-semibold"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span className="hidden min-[360px]:inline">{copied ? t('copied') : t('copy')}</span>
            </button>
          </div>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-lg bg-[#25D366] text-white font-semibold flex items-center justify-center gap-2"
          >
            <MessageCircle size={16} />
            {t('shareWhatsapp')}
          </a>
          <p className="text-xs text-muted-foreground">
            {t('expires', { date: new Date(link.expiresAt).toLocaleString() })}
          </p>
        </div>
      )}
    </div>
  );
}
