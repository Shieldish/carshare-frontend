// src/context/ChatContext.tsx
'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
// Bibliothèques temps réel chargées seulement quand une connexion s'ouvre (utilisateur connecté) :
// les visiteurs anonymes ne les téléchargent jamais.
import type { Client, IMessage as StompMessage } from '@stomp/stompjs';
import { ensureAccessToken } from '@/lib/authTokens';
import { messagingApi, type ConversationMessage, type ReadReceipt } from '@/lib/messaging';
import { useAuth } from './AuthContext';

/**
 * Messagerie : une seule connexion temps réel pour les conversations (messages et accusés de
 * lecture), le compteur de non-lus de l'en-tête et l'ouverture d'une conversation.
 * Les conversations s'affichent dans la boîte de réception /messages (comme Airbnb), sur le site
 * comme dans l'app.
 */
type MessageListener = (message: ConversationMessage) => void;
type ReadListener = (receipt: ReadReceipt) => void;

interface ChatContextType {
  /** Ouvre la conversation d'une réservation dans la boîte de réception. */
  openChat: (bookingId: number) => void;
  /** Messages non lus, toutes conversations confondues (pastille de l'en-tête). */
  unreadCount: number;
  refreshUnread: () => Promise<void>;
  /** Reçoit chaque nouveau message en direct ; renvoie la fonction de désabonnement. */
  onMessage: (listener: MessageListener) => () => void;
  onRead: (listener: ReadListener) => () => void;
  connected: boolean;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

export const ChatProvider = ({ children }: { children: ReactNode }) => {
  const { user, token } = useAuth();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const clientRef = useRef<Client | null>(null);
  const messageListeners = useRef(new Set<MessageListener>());
  const readListeners = useRef(new Set<ReadListener>());
  const userIdRef = useRef<number | null>(null);
  useEffect(() => {
    userIdRef.current = user?.id ?? null;
  }, [user]);

  const refreshUnread = useCallback(async () => {
    try {
      setUnreadCount(await messagingApi.unreadCount());
    } catch {
      // Hors ligne : le compteur sera remis à jour à la prochaine occasion.
    }
  }, []);

  const loggedIn = Boolean(user && token);

  useEffect(() => {
    if (!loggedIn) {
      queueMicrotask(() => setUnreadCount(0));
      return;
    }
    queueMicrotask(() => void refreshUnread());

    let cancelled = false;
    let client: Client | null = null;
    (async () => {
      const [{ Client }, { default: SockJS }] = await Promise.all([import('@stomp/stompjs'), import('sockjs-client')]);
      if (cancelled) return;
      client = new Client({
        webSocketFactory: () => new SockJS(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/ws`),
        // Chaque (re)connexion repart avec un jeton valable, renouvelé s'il a expiré entre-temps.
        beforeConnect: async () => {
          const fresh = await ensureAccessToken();
          if (client && fresh) client.connectHeaders = { Authorization: `Bearer ${fresh}` };
        },
        reconnectDelay: 10000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        onConnect: () => {
          setConnected(true);
          client?.subscribe('/user/queue/conversation-messages', (frame: StompMessage) => {
            try {
              const message = JSON.parse(frame.body) as ConversationMessage;
              if (message.senderId !== userIdRef.current) setUnreadCount((n) => n + 1);
              messageListeners.current.forEach((listener) => listener(message));
            } catch {
              // Message illisible : ignoré.
            }
          });
          client?.subscribe('/user/queue/message-reads', (frame: StompMessage) => {
            try {
              const receipt = JSON.parse(frame.body) as ReadReceipt;
              readListeners.current.forEach((listener) => listener(receipt));
            } catch {
              // Accusé illisible : ignoré.
            }
          });
          // Rattrape ce qui a pu arriver pendant une coupure.
          void refreshUnread();
        },
        onDisconnect: () => setConnected(false),
        onWebSocketClose: () => setConnected(false),
      });
      clientRef.current = client;
      client.activate();
    })();

    return () => {
      cancelled = true;
      setConnected(false);
      void client?.deactivate();
      clientRef.current = null;
    };
  }, [loggedIn, refreshUnread]);

  const onMessage = useCallback((listener: MessageListener) => {
    messageListeners.current.add(listener);
    return () => {
      messageListeners.current.delete(listener);
    };
  }, []);

  const onRead = useCallback((listener: ReadListener) => {
    readListeners.current.add(listener);
    return () => {
      readListeners.current.delete(listener);
    };
  }, []);

  const openChat = useCallback((bookingId: number) => {
    router.push(`/messages?booking=${bookingId}`);
  }, [router]);

  return (
    <ChatContext.Provider value={{ openChat, unreadCount, refreshUnread, onMessage, onRead, connected }}>
      {children}
    </ChatContext.Provider>
  );
};
