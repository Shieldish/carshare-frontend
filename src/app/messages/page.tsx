'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { ArrowLeft, Car, Check, CheckCheck, Loader2, MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/context/ChatContext';
import { apiErrorText } from '@/lib/apiErrorMessages';
import {
  MESSAGE_MAX_LENGTH,
  messagingApi,
  type ConversationMessage,
  type ConversationSummary,
} from '@/lib/messaging';
import ReportButton from '@/app/components/ReportButton';

/**
 * Boîte de réception (comme Airbnb) : les conversations à gauche, la conversation ouverte à
 * droite ; sur téléphone, un seul écran à la fois. Mêmes conversations que dans l'app.
 * Adresses : /messages?conversation=ID, ou /messages?booking=ID (conversation d'une réservation).
 */
export default function MessagesPage() {
  return (
    <Suspense fallback={<CenteredSpinner />}>
      <Inbox />
    </Suspense>
  );
}

function CenteredSpinner() {
  return (
    <div className="flex justify-center py-24">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden />
    </div>
  );
}

function useDateFormats() {
  const locale = useLocale();
  const intl = locale === 'rn' ? 'fr' : locale;
  return useMemo(() => ({
    time: new Intl.DateTimeFormat(intl, { hour: '2-digit', minute: '2-digit' }),
    day: new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short' }),
    full: new Intl.DateTimeFormat(intl, { weekday: 'long', day: 'numeric', month: 'long' }),
  }), [intl]);
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function Inbox() {
  const t = useTranslations('inbox');
  const tToast = useTranslations('toast.errors');
  const { user, isLoading } = useAuth();
  const { onMessage, onRead, refreshUnread } = useChat();
  const router = useRouter();
  const params = useSearchParams();
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const selectedId = Number(params.get('conversation')) || null;
  const bookingParam = Number(params.get('booking')) || null;

  // Pas connecté : connexion, puis retour ici.
  useEffect(() => {
    if (!isLoading && !user) {
      const back = `/messages${params.toString() ? `?${params.toString()}` : ''}`;
      router.replace(`/login?redirect=${encodeURIComponent(back)}`);
    }
  }, [isLoading, user, params, router]);

  const loadInbox = useCallback(async () => {
    try {
      setConversations(await messagingApi.inbox());
    } catch (error) {
      setConversations([]);
      toast.error(apiErrorText(error, tToast, t('loadError')));
    }
  }, [t, tToast]);

  useEffect(() => {
    if (user) queueMicrotask(() => void loadInbox());
  }, [user, loadInbox]);

  // /messages?booking=ID : ouvre (ou crée) la conversation de la réservation.
  useEffect(() => {
    if (!user || !bookingParam) return;
    messagingApi.forBooking(bookingParam)
      .then((conversation) => router.replace(`/messages?conversation=${conversation.id}`))
      .catch((error) => toast.error(apiErrorText(error, tToast, t('loadError'))));
  }, [user, bookingParam, router, t, tToast]);

  // Nouveaux messages en direct : la conversation remonte en tête de liste.
  useEffect(() => onMessage((message) => {
    setConversations((list) => {
      if (!list) return list;
      const index = list.findIndex((c) => c.id === message.conversationId);
      if (index < 0) {
        queueMicrotask(() => void loadInbox());
        return list;
      }
      const mine = message.senderId === user?.id;
      const updated: ConversationSummary = {
        ...list[index],
        lastMessage: message.content,
        lastMessageAt: message.sentAt,
        lastMessageFromMe: mine,
        unreadCount: mine || message.conversationId === selectedId ? list[index].unreadCount : list[index].unreadCount + 1,
      };
      return [updated, ...list.filter((_, i) => i !== index)];
    });
  }), [onMessage, user?.id, selectedId, loadInbox]);

  const selected = conversations?.find((c) => c.id === selectedId) ?? null;

  const markOpened = useCallback((id: number) => {
    setConversations((list) => list?.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)) ?? list);
    void refreshUnread();
  }, [refreshUnread]);

  if (isLoading || !user) return <CenteredSpinner />;

  return (
    <div className="max-w-6xl mx-auto px-0 sm:px-4 lg:px-8 py-0 sm:py-6">
      <div className="bg-card border-y sm:border border-border sm:rounded-2xl overflow-hidden flex h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-7rem)] min-h-[420px]">
        <aside
          className={`${selectedId ? 'hidden md:flex' : 'flex'} w-full md:w-80 lg:w-96 shrink-0 flex-col border-r border-border`}
          aria-label={t('title')}
        >
          <h1 className="px-4 py-4 text-xl font-bold text-foreground border-b border-border">{t('title')}</h1>
          <ConversationList conversations={conversations} selectedId={selectedId} />
        </aside>
        <section className={`${selectedId ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col`}>
          {selectedId ? (
            <Thread
              key={selectedId}
              conversationId={selectedId}
              summary={selected}
              onOpened={markOpened}
              onRead={onRead}
              onMessage={onMessage}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
              <MessageCircle className="h-10 w-10" aria-hidden />
              <p>{t('select')}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ConversationList({ conversations, selectedId }: { conversations: ConversationSummary[] | null; selectedId: number | null }) {
  const t = useTranslations('inbox');
  const formats = useDateFormats();
  if (conversations === null) return <CenteredSpinner />;
  if (conversations.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <MessageCircle className="h-10 w-10 text-muted-foreground" aria-hidden />
        <p className="font-semibold text-foreground">{t('empty')}</p>
        <p className="text-sm text-muted-foreground">{t('emptyText')}</p>
      </div>
    );
  }
  const today = new Date();
  return (
    <ul className="flex-1 overflow-y-auto divide-y divide-border">
      {conversations.map((c) => {
        const at = c.lastMessageAt ? new Date(c.lastMessageAt) : null;
        const active = c.id === selectedId;
        return (
          <li key={c.id}>
            <Link
              href={`/messages?conversation=${c.id}`}
              aria-current={active ? 'page' : undefined}
              className={`flex gap-3 px-4 py-3 transition-colors ${active ? 'bg-muted' : 'hover:bg-muted/60'}`}
            >
              <Avatar src={c.vehicleImageUrl} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`truncate ${c.unreadCount > 0 ? 'font-bold' : 'font-semibold'} text-foreground`}>{c.otherUserName}</span>
                  {at && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {sameDay(at, today) ? formats.time.format(at) : formats.day.format(at)}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {c.vehicleName} · {c.bookingId ? t('bookingRef', { id: c.bookingId }) : t('inquiry')}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className={`truncate text-sm ${c.unreadCount > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                    {c.lastMessage ? (c.lastMessageFromMe ? t('you', { text: c.lastMessage }) : c.lastMessage) : ''}
                  </p>
                  {c.unreadCount > 0 && (
                    <span className="shrink-0 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-bold text-primary-foreground">
                      <span className="sr-only">{t('unread', { count: c.unreadCount })}</span>
                      <span aria-hidden>{c.unreadCount}</span>
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Avatar({ src, size = 48 }: { src: string | null; size?: number }) {
  return (
    <span className="relative shrink-0 overflow-hidden rounded-xl bg-muted flex items-center justify-center" style={{ width: size, height: size }}>
      {src ? (
        <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <Car className="h-5 w-5 text-muted-foreground" aria-hidden />
      )}
    </span>
  );
}

interface ThreadProps {
  conversationId: number;
  summary: ConversationSummary | null;
  onOpened: (id: number) => void;
  onRead: ReturnType<typeof useChat>['onRead'];
  onMessage: ReturnType<typeof useChat>['onMessage'];
}

function Thread({ conversationId, summary: listSummary, onOpened, onRead, onMessage }: ThreadProps) {
  const t = useTranslations('inbox');
  const tStatus = useTranslations('bookings.myBookings.status');
  const tToast = useTranslations('toast.errors');
  const { user } = useAuth();
  const formats = useDateFormats();
  const [summary, setSummary] = useState<ConversationSummary | null>(listSummary);
  const [messages, setMessages] = useState<ConversationMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Ouverture : messages (le serveur les marque lus) et en-tête à jour.
  useEffect(() => {
    let alive = true;
    Promise.all([messagingApi.messages(conversationId), messagingApi.get(conversationId)])
      .then(([list, conv]) => {
        if (!alive) return;
        setMessages(list);
        setSummary(conv);
        onOpened(conversationId);
      })
      .catch((error) => {
        if (!alive) return;
        setMessages([]);
        toast.error(apiErrorText(error, tToast, t('loadError')));
      });
    return () => {
      alive = false;
    };
  }, [conversationId, onOpened, t, tToast]);

  // Messages en direct de cette conversation (sans doublon avec ce qu'on vient d'envoyer).
  useEffect(() => onMessage((message) => {
    if (message.conversationId !== conversationId) return;
    setMessages((list) => (list && !list.some((m) => m.id === message.id) ? [...list, message] : list));
    if (message.senderId !== user?.id) {
      void messagingApi.markRead(conversationId).then(() => onOpened(conversationId)).catch(() => {});
    }
  }), [onMessage, conversationId, user?.id, onOpened]);

  // Accusé de lecture : mes messages passent à « Lu ».
  useEffect(() => onRead((receipt) => {
    if (receipt.conversationId !== conversationId || receipt.readerId === user?.id) return;
    setMessages((list) => list?.map((m) => (m.senderId === user?.id && !m.readAt ? { ...m, readAt: receipt.readAt } : m)) ?? list);
  }), [onRead, conversationId, user?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages?.length]);

  const send = async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const sent = await messagingApi.send(conversationId, content);
      setMessages((list) => (list && !list.some((m) => m.id === sent.id) ? [...list, sent] : list));
      setDraft('');
    } catch (error) {
      toast.error(apiErrorText(error, tToast, t('sendError')));
    } finally {
      setSending(false);
    }
  };

  const lastMineId = [...(messages ?? [])].reverse().find((m) => m.senderId === user?.id)?.id;
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border px-3 sm:px-4 py-3">
        <Link href="/messages" className="md:hidden p-2 -ml-1 rounded-full hover:bg-muted" aria-label={t('back')}>
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <Avatar src={summary?.vehicleImageUrl ?? null} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-foreground">{summary?.otherUserName ?? '…'}</p>
          <p className="truncate text-xs text-muted-foreground">
            {summary && (
              <>
                {summary.myRole === 'HOST' ? t('roleRenter') : t('roleHost')} · {summary.vehicleName}
                {summary.bookingStatus && <> · {tStatus(summary.bookingStatus)}</>}
              </>
            )}
          </p>
        </div>
        {summary && (
          <Link
            href={summary.bookingId
              ? (summary.myRole === 'HOST' ? `/dashboard/owner?highlight=${summary.bookingId}` : `/bookings/my-bookings?highlight=${summary.bookingId}`)
              : `/vehicles/${summary.vehicleId}`}
            className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            {summary.bookingId ? t('viewBooking') : t('viewVehicle')}
          </Link>
        )}
      </header>

      {summary && (
        <div className="flex justify-end border-b border-border px-4 py-1">
          <ReportButton targetType="CONVERSATION" targetId={summary.id} />
        </div>
      )}

      {summary?.contactsMasked && (
        <p className="flex items-start gap-2 border-b border-border bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          {t('maskedNotice')}
        </p>
      )}

      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4" aria-live="polite">
        {messages === null ? (
          <CenteredSpinner />
        ) : messages.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{t('noMessages')}</p>
        ) : (
          <ol className="space-y-2">
            {messages.map((m, i) => {
              const at = new Date(m.sentAt);
              const previous = i > 0 ? new Date(messages[i - 1].sentAt) : null;
              const mine = m.senderId === user?.id;
              const dayLabel = sameDay(at, today) ? t('today') : sameDay(at, yesterday) ? t('yesterday') : formats.full.format(at);
              return (
                <li key={m.id}>
                  {(!previous || !sameDay(previous, at)) && (
                    <p className="my-3 text-center text-xs font-medium text-muted-foreground first-letter:uppercase">{dayLabel}</p>
                  )}
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${
                        mine ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-muted text-foreground rounded-bl-md'
                      }`}
                    >
                      {m.content}
                      <span className={`mt-1 flex items-center justify-end gap-1 text-[11px] ${mine ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                        {formats.time.format(at)}
                        {mine && m.id === lastMineId && (
                          m.readAt
                            ? <><CheckCheck className="h-3.5 w-3.5" aria-hidden /><span>{t('read')}</span></>
                            : <><Check className="h-3.5 w-3.5" aria-hidden /><span>{t('sent')}</span></>
                        )}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="message-input" className="sr-only">{t('placeholder')}</label>
        <textarea
          id="message-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MESSAGE_MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          rows={1}
          placeholder={t('placeholder')}
          aria-describedby="message-hint"
          className="min-h-11 max-h-40 flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring [field-sizing:content]"
        />
        <span id="message-hint" className="sr-only">{t('sendHint')}</span>
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label={t('send')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
        >
          {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Send className="h-5 w-5" aria-hidden />}
        </button>
      </form>
    </>
  );
}
