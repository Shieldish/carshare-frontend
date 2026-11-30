import { apiClient } from './apiClient';

/**
 * Messagerie v2 (comme Airbnb, Turo) : conversations entre locataire et propriétaire, avec ou sans
 * réservation. Même API et mêmes règles que l'app : coordonnées masquées tant que la réservation
 * n'est pas confirmée, accusés de lecture.
 */
export type ConversationRole = 'RENTER' | 'HOST';

export interface ConversationSummary {
  id: number;
  /** Null pour une question avant réservation. */
  bookingId: number | null;
  bookingStatus: string | null;
  bookingStartDate: string | null;
  bookingEndDate: string | null;
  vehicleId: number;
  vehicleName: string;
  vehicleImageUrl: string | null;
  otherUserId: number;
  otherUserName: string;
  otherUserPhotoUrl: string | null;
  myRole: ConversationRole;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageFromMe: boolean;
  unreadCount: number;
  contactsMasked: boolean;
}

export interface ConversationMessage {
  id: number;
  bookingId: number | null;
  conversationId: number | null;
  senderId: number;
  senderFirstName: string;
  recipientId: number;
  content: string;
  sentAt: string;
  masked: boolean;
  readAt: string | null;
}

export interface ReadReceipt {
  conversationId: number;
  readerId: number;
  readAt: string;
}

export const messagingApi = {
  inbox: () => apiClient.get('/api/conversations') as Promise<ConversationSummary[]>,
  get: (id: number) => apiClient.get(`/api/conversations/${id}`) as Promise<ConversationSummary>,
  unreadCount: async () => ((await apiClient.get('/api/conversations/unread-count')) as { count: number }).count,
  messages: (id: number) => apiClient.get(`/api/conversations/${id}/messages`) as Promise<ConversationMessage[]>,
  send: (id: number, content: string) =>
    apiClient.post(`/api/conversations/${id}/messages`, { content }) as Promise<ConversationMessage>,
  markRead: (id: number) => apiClient.post(`/api/conversations/${id}/read`, {}),
  /** « Contacter le propriétaire » avant de réserver ; le premier message est facultatif. */
  startInquiry: (vehicleId: number, content?: string) =>
    apiClient.post(`/api/vehicles/${vehicleId}/conversations`, content ? { content } : {}) as Promise<ConversationSummary>,
  forBooking: (bookingId: number) => apiClient.get(`/api/bookings/${bookingId}/conversation`) as Promise<ConversationSummary>,
};

/** Longueur maximale d'un message (la même que le serveur). */
export const MESSAGE_MAX_LENGTH = 4000;
