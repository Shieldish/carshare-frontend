// Système de paiement (backend V21) : types et appels partagés par le web.
// Les montants arrivent en nombre (FBu, sans centimes) ; les dates en ISO local.

import { apiClient, ApiError } from '@/lib/apiClient';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8081';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MobileMoneyProvider = 'LUMICASH' | 'ECOCASH';
export type DeclaredProvider = MobileMoneyProvider | 'BANK_TRANSFER';

export interface PaymentConfig {
  mode: 'manual' | 'sandbox' | string;
  automaticConfirmation: boolean;
  merchantName: string;
  mobileMoney: { provider: MobileMoneyProvider; merchantNumber: string }[];
  bankTransfer: { bankName: string; accountNumber: string } | null;
  cardEnabled: boolean;
  depositAmount: number;
  freeCancellationHours: number;
  lateCancellationRefundPercent: number;
  releaseDelayHours: number;
}

export interface BookingQuote {
  days: number;
  ratePerDay: number;
  rentalAmount: number;
  commissionPercent: number;
  platformFee: number;
  paymentFee: number;
  depositAmount: number;
  totalAmount: number;
  currency: string;
  freeCancellationHours: number;
  lateCancellationRefundPercent: number;
  releaseDelayHours: number;
  freeCancellationUntil: string;
}

export interface CancellationQuote {
  allowed: boolean;
  reasonCode: 'FREE_CANCELLATION' | 'LATE_CANCELLATION' | 'FULL_REFUND' | 'NOT_PAID' | 'BOOKING_ALREADY_STARTED' | 'SETTLEMENT_ALREADY_RELEASED' | 'ALREADY_CANCELLED' | string;
  renterRefund: number;
  ownerShare: number;
  platformKeeps: number;
  freeCancellation: boolean;
  freeUntil: string | null;
  currency: string;
}

export interface PaymentDetails {
  id: string;
  bookingId: number | null;
  amountTotal: number;
  status: 'PENDING' | 'PROCESSING' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED';
  method: string | null;
  purpose: string | null;
  currency: string | null;
  reviewNote: string | null;
  declaredAt: string | null;
}

export interface BookingSummary {
  id: number;
  vehicleName: string;
  startDate: string;
  endDate: string;
}

export type SettlementStatus = 'HELD' | 'RELEASED' | 'CANCELLED';

export interface Settlement {
  id: number;
  booking: BookingSummary | null;
  currency: string;
  rentalAmount: number;
  commissionAmount: number;
  depositAmount: number;
  penaltyAmount: number;
  ownerPayoutAmount: number | null;
  renterRefundAmount: number | null;
  status: SettlementStatus;
  international: boolean;
  heldSince: string;
  serviceCompletedAt: string | null;
  releaseAt: string | null;
  releasedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  legalDeadline: string | null;
  disputed: boolean;
  note: string | null;
}

export type PayoutMethod = 'LUMICASH' | 'ECOCASH' | 'BANK_TRANSFER';
export type PayoutStatus = 'AWAITING_ACCOUNT' | 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED';

export interface PayoutAccount {
  id: number;
  method: PayoutMethod;
  accountNumber: string;
  accountHolderName: string;
  bankName: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface Payout {
  id: number;
  amount: number;
  currency: string;
  reason: 'RENTAL' | 'LATE_CANCELLATION';
  status: PayoutStatus;
  method: PayoutMethod | null;
  accountNumber: string | null;
  accountHolderName: string | null;
  bankName: string | null;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  booking: BookingSummary | null;
  beneficiaryId: number;
  beneficiaryName: string;
}

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface Refund {
  id: number;
  amount: number;
  currency: string;
  reason: 'DEPOSIT_RETURN' | 'CANCELLATION' | 'OWNER_CANCELLATION' | 'ADMIN_REFUND';
  status: RefundStatus;
  destinationMethod: string | null;
  destinationAccount: string | null;
  providerReference: string | null;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
  booking: BookingSummary | null;
  paymentId: string;
  beneficiaryId: number | null;
  beneficiaryName: string | null;
}

export interface ReceiptLine {
  key: string;
  amount: number;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  type: 'PAYMENT' | 'PAYOUT' | 'REFUND';
  amount: number;
  currency: string;
  description: string;
  lines: ReceiptLine[] | null;
  meta: Record<string, string | number | boolean | null> | null;
  issuedAt: string;
  bookingId: number | null;
  recipientName: string | null;
  issuerName: string;
}

export type ComplaintCategory = 'PAYMENT_NOT_RECOGNIZED' | 'REFUND_MISSING' | 'PAYOUT_MISSING' | 'WRONG_AMOUNT' | 'OTHER';
export type ComplaintStatus = 'OPEN' | 'ANSWERED' | 'CLOSED';

export interface Complaint {
  id: number;
  bookingId: number | null;
  paymentId: string | null;
  category: ComplaintCategory;
  message: string;
  status: ComplaintStatus;
  adminResponse: string | null;
  createdAt: string;
  dueAt: string;
  respondedAt: string | null;
  closedAt: string | null;
  authorId: number;
  authorName: string;
  overdue: boolean;
}

export interface PublicPaymentView {
  purpose: string;
  status: PaymentDetails['status'];
  amountTotal: number;
  currency: string;
  reviewNote: string | null;
  expiresAt: string;
  requesterFirstName: string;
  vehicle?: { make: string; model: string; year: number; imageUrl: string | null };
  startDate?: string;
  endDate?: string;
  lines: ReceiptLine[];
  paymentConfig: PaymentConfig;
}

export interface ShareLink {
  url: string;
  expiresAt: string;
}

// ---------------------------------------------------------------------------
// Appels
// ---------------------------------------------------------------------------

let configCache: Promise<PaymentConfig> | null = null;

/** Configuration publique (où payer, carte proposée ou non, règles). Mise en cache par session de page. */
export function getPaymentConfig(): Promise<PaymentConfig> {
  if (!configCache) {
    configCache = publicFetch<PaymentConfig>('/api/public/payment-config').catch((error) => {
      configCache = null;
      throw error;
    });
  }
  return configCache;
}

/**
 * Appel sans jeton de connexion, pour les pages publiques (« payer pour un proche ») :
 * un jeton périmé dans le navigateur d'un visiteur ne doit pas le renvoyer vers la connexion.
 */
export async function publicFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.message || data.error || `HTTP ${response.status}`, response.status, data.code);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function getBookingQuote(vehicleId: number | string, startDate: string, endDate: string): Promise<BookingQuote> {
  const params = new URLSearchParams({ vehicleId: String(vehicleId), startDate, endDate });
  return apiClient.get(`/api/bookings/quote?${params.toString()}`);
}

export function declareMobileMoney(body: {
  bookingId?: number;
  paymentId?: string;
  provider: DeclaredProvider;
  phoneNumber: string;
  transactionReference: string;
}): Promise<PaymentDetails> {
  return apiClient.post('/api/payments/pay/mobile-money', body);
}

export function createShareLink(paymentId: string): Promise<ShareLink> {
  return apiClient.post(`/api/payments/${paymentId}/share-link`, {});
}

export function getCancellationPreview(bookingId: number): Promise<CancellationQuote> {
  return apiClient.get(`/api/bookings/${bookingId}/cancellation-preview`);
}

/** Message traduit pour une erreur de paiement connue, sinon le message brut du serveur. */
export function paymentErrorKey(error: unknown): string | null {
  if (error instanceof ApiError && error.code) {
    return error.code;
  }
  return null;
}

/** Le site affiche « FBu » pour le franc burundais ; le serveur stocke le code ISO « BIF ». */
export function currencyLabel(currency: string | null | undefined): string {
  return !currency || currency === 'BIF' ? 'FBu' : currency;
}

/** Numéro masqué pour l'affichage (garde les 3 derniers chiffres). */
export function maskAccount(value: string | null | undefined): string {
  if (!value) return '';
  return value.length <= 3 ? value : `•••${value.slice(-3)}`;
}

/** Champ de la fenêtre de paiement concerné par une erreur du serveur (numéro ou code), sinon null. */
export type PaymentErrorField = 'phone' | 'code';
export function paymentErrorField(error: unknown): PaymentErrorField | null {
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'PHONE_INVALID') return 'phone';
  if (code === 'TRANSACTION_REFERENCE_REQUIRED' || code === 'TRANSACTION_REFERENCE_INVALID'
      || code === 'TRANSACTION_REFERENCE_ALREADY_USED') return 'code';
  return null;
}

/**
 * Libellé d'un reçu dans la langue du site, à partir de son type et de ses informations (le texte
 * enregistré par le serveur est en français) : « Booking #3 — Suzuki Vitara », « Refund — Booking #3 ».
 * `t` : traductions du namespace « money ». Cas inconnu : le texte du serveur.
 */
export function receiptTitle(receipt: Receipt, t: (key: string) => string): string {
  const meta = receipt.meta ?? {};
  const booking = (meta.bookingId as number | null | undefined) ?? receipt.bookingId;
  const vehicle = typeof meta.vehicle === 'string' && meta.vehicle ? meta.vehicle : null;
  const withBooking = (base: string) => (booking != null ? `${base} — ${t('receipts.booking')} #${booking}` : base);
  if (receipt.type === 'PAYMENT') {
    switch (meta.purpose) {
      case 'BOOKING':
        return `${t('labels.purposes.BOOKING')}${booking != null ? ` #${booking}` : ''}${vehicle ? ` — ${vehicle}` : ''}`;
      case 'BOOST':
      case 'PREMIUM_SUBSCRIPTION':
      case 'COMPANY_REGISTRATION_FEE':
        return t(`labels.purposes.${meta.purpose}`);
      default:
        return receipt.description;
    }
  }
  if (receipt.type === 'PAYOUT') return withBooking(t('labels.receiptLines.payout'));
  if (receipt.type === 'REFUND') return withBooking(t('labels.receiptLines.refund'));
  return receipt.description;
}

