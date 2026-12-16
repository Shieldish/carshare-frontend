// Fichier: src/context/NotificationContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { ensureAccessToken } from '@/lib/authTokens';
// ⚡ @stomp/stompjs et sockjs-client ne sont importés dynamiquement (voir plus bas, dans l'effet
// de connexion) qu'au moment où une connexion WebSocket est réellement sur le point d'être
// ouverte (utilisateur authentifié). On ne garde ici qu'un import de type, effacé à la
// compilation, pour ne pas embarquer ces libs dans le bundle initial des visiteurs anonymes.
import type { Client } from '@stomp/stompjs';
import { useAuth } from './AuthContext';
import { apiClient } from '@/lib/apiClient';
import { usePathname } from 'next/navigation';

interface Notification {
  id: number;
  message: string;
  link: string;
  read: boolean;
  isRead?: boolean;
  createdAt: string;
  type?: string;                    // ✅ i18n : code stable pour re-rendre le texte traduit (optionnel, absent sur l'historique)
  params?: Record<string, unknown>; // ✅ i18n : données structurées pour l'interpolation
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  markAsRead: (id: number) => Promise<void>;
  markAllAsRead: () => Promise<void>; // ✅ NOUVEAU
  markConversationAsRead: (bookingId: number) => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

/**
 * Notifications qui changent le compte lui-même : vérification faite ou refusée, suspension, fin
 * d'abonnement, paiement d'abonnement ou d'inscription refusé, rôles changés. Le serveur envoie aussi
 * « #refresh » (compte vérifié) ; les liens vers /profile concernent le compte, eux aussi.
 * Même règle que l'app mobile (notification_provider.dart).
 */
const ACCOUNT_NOTIFICATION_TYPES = new Set([
  'ACCOUNT_VERIFIED',
  'VERIFICATION_REJECTED',
  'DOCUMENT_EXPIRED_SUSPENDED',
  'SUBSCRIPTION_EXPIRED',
  'PAYMENT_REJECTED',
  'STAFF_CHANGE_APPLIED',
]);

function changesAccount(notification: { link?: string | null; type?: string | null }): boolean {
  const link = notification.link ?? '';
  return link === '#refresh'
    || link.startsWith('/profile')
    || (notification.type != null && ACCOUNT_NOTIFICATION_TYPES.has(notification.type));
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
  const { user, isLoading, refreshUser } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const pathname = usePathname();

  // Toujours la dernière version, sans rouvrir le temps réel quand elle change.
  const refreshUserRef = useRef(refreshUser);
  useEffect(() => {
    refreshUserRef.current = refreshUser;
  }, [refreshUser]);

  // Déconnexion : on oublie les notifications de l'utilisateur précédent.
  if (!isLoading && !user?.id && (notifications.length > 0 || unreadCount > 0)) {
    setNotifications([]);
    setUnreadCount(0);
  }

  const refreshNotifications = useCallback(async () => {
    // 🛑 Ne pas charger les notifications sur la page de paiement
    if (pathname && pathname.startsWith('/payment')) return;

    try {
      const allNotifications: Notification[] = await apiClient.get('/api/notifications');
      const formattedNotifications = allNotifications.map(n => ({
        ...n,
        read: n.isRead ?? n.read
      }));

      setNotifications(formattedNotifications);
      const unread = formattedNotifications.filter(n => !n.read).length;
      setUnreadCount(unread);
    } catch (error) {
      console.error('❌ Failed to refresh notifications:', error);
    }
  }, [pathname]);

  useEffect(() => {
    if (isLoading) return;

    if (!user || !user.id) return;

    // 🛑 LE COUPE-CIRCUIT : Ne pas essayer de charger les notifications ou le WebSocket si on est sur la page de paiement
    if (pathname && pathname.startsWith('/payment')) {
      console.log('🛑 Sur la page de paiement : WebSockets et Notifications en pause.');
      return;
    }

    const token = localStorage.getItem('jwt_token');
    if (!token) return;

    const fetchInitialNotifications = async () => {
      try {
        const allNotifications: Notification[] = await apiClient.get('/api/notifications');
        const formattedNotifications = allNotifications.map(n => ({
          ...n,
          read: n.isRead ?? n.read
        }));

        setNotifications(formattedNotifications);
        setUnreadCount(formattedNotifications.filter(n => !n.read).length);
      } catch (error) {
        console.error('❌ Failed to fetch initial notifications:', error);
      }
    };

    fetchInitialNotifications();

    const userId = user.id;

    // ⚡ Chargement paresseux de @stomp/stompjs + sockjs-client : ces libs ne sont téléchargées
    // qu'ici, une fois qu'on sait qu'un utilisateur authentifié est sur le point d'ouvrir une
    // connexion WebSocket (jamais pour un visiteur anonyme, grâce aux gardes ci-dessus).
    let cancelled = false;
    let client: Client | null = null;

    const connect = async () => {
      const [{ Client }, { default: SockJS }] = await Promise.all([
        import('@stomp/stompjs'),
        import('sockjs-client'),
      ]);

      // Le composant a pu être démonté / les deps de l'effet ont pu changer pendant le
      // chargement des chunks : on n'ouvre pas de connexion devenue obsolète.
      if (cancelled) return;

      const newClient = new Client({
        webSocketFactory: () => new SockJS(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081'}/ws`),
        connectHeaders: {
          Authorization: `Bearer ${token}`,
        },
        // Chaque (re)connexion repart avec un jeton valable, renouvelé s'il a expiré entre-temps.
        beforeConnect: async () => {
          const fresh = await ensureAccessToken();
          if (fresh) newClient.connectHeaders = { Authorization: `Bearer ${fresh}` };
        },
        reconnectDelay: 5000,
        heartbeatIncoming: 4000,
        heartbeatOutgoing: 4000,

        onConnect: () => {
          // File privée du compte (le serveur garde l'ancien canal pour les versions précédentes).
          newClient.subscribe('/user/queue/notifications', (message) => {
            try {
              const newNotification: Notification = JSON.parse(message.body);
              setNotifications(prev => [newNotification, ...prev]);
              setUnreadCount(prev => prev + 1);
              // Elle change le compte (vérification faite…) : il est rechargé tout de suite, les
              // nouveaux droits s'appliquent sans recharger la page ni se reconnecter.
              if (changesAccount(newNotification)) void refreshUserRef.current();
            } catch (error) {
              console.error('❌ Error parsing notification:', error);
            }
          });
          // Lues sur un autre appareil (l'app, un autre onglet) : compteur et liste à jour tout de suite.
          newClient.subscribe('/user/queue/notification-reads', (message) => {
            try {
              const read: { ids?: number[]; all?: boolean; unreadCount?: number } = JSON.parse(message.body);
              const ids = new Set(read.ids ?? []);
              setNotifications(prev => prev.map(n => (read.all || ids.has(n.id) ? { ...n, read: true } : n)));
              if (typeof read.unreadCount === 'number') setUnreadCount(read.unreadCount);
            } catch (error) {
              console.error('❌ Error parsing read receipt:', error);
            }
          });
        },
        onStompError: (frame) => console.error('❌ STOMP error for user ID:', userId, frame),
        onWebSocketError: (error) => console.error('❌ WebSocket error for user ID:', userId, error),
      });

      client = newClient;

      try {
        client.activate();
      } catch (error) {
        console.error('❌ Failed to activate WebSocket:', error);
      }
    };

    connect();

    return () => {
      cancelled = true;
      client?.deactivate();
    };
  }, [user, isLoading, pathname]);

  /**
   * Marque une notification spécifique comme lue
   */
  const markAsRead = useCallback(async (id: number) => {
    const previousNotifications = [...notifications];
    const previousUnreadCount = unreadCount;

    try {
      // 🚀 Mise à jour optimiste (instantanée côté frontend)
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));

      // 📡 Synchronisation avec le backend
      await apiClient.put(`/api/notifications/${id}/read`, {});
    } catch (error) {
      console.error('❌ Failed to mark notification as read:', error);
      // 🔄 Rollback en cas d'erreur
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
    }
  }, [notifications, unreadCount]);

  /**
   * ✅ NOUVEAU : Marque TOUTES les notifications comme lues en un seul appel
   */
  const markAllAsRead = useCallback(async () => {
    const previousNotifications = [...notifications];
    const previousUnreadCount = unreadCount;

    try {
      // 🚀 Mise à jour optimiste
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);

      // 📡 Synchronisation avec le backend
      await apiClient.put('/api/notifications/read-all', {});
    } catch (error) {
      console.error('❌ Failed to mark all notifications as read:', error);
      // 🔄 Rollback en cas d'erreur
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
    }
  }, [notifications, unreadCount]);

  /**
   * ✅ Marque comme lues toutes les notifications NEW_CHAT_MESSAGE d'une conversation (réservation)
   * donnée. Appelé quand l'utilisateur ouvre/consulte ce chat — n'affecte jamais les notifications
   * d'autres types (incident, statut...) ni d'autres conversations, même sur la même réservation.
   */
  const markConversationAsRead = useCallback(async (bookingId: number) => {
    const matchingIds = notifications
      .filter(n => !n.read && n.type === 'NEW_CHAT_MESSAGE' && Number(n.params?.bookingId) === bookingId)
      .map(n => n.id);

    if (matchingIds.length === 0) return; // Rien à faire, aucun appel réseau

    const previousNotifications = [...notifications];
    const previousUnreadCount = unreadCount;

    try {
      // 🚀 Mise à jour optimiste
      setNotifications(prev => prev.map(n => matchingIds.includes(n.id) ? { ...n, read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - matchingIds.length));

      // 📡 Synchronisation avec le backend
      await apiClient.put(`/api/notifications/conversation/${bookingId}/read`, {});
    } catch (error) {
      console.error('❌ Failed to mark conversation notifications as read:', error);
      // 🔄 Rollback en cas d'erreur
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
    }
  }, [notifications, unreadCount]);

  const value = {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead, // ✅ NOUVEAU
    markConversationAsRead,
    refreshNotifications
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};