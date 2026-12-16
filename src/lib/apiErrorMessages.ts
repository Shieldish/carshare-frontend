import { ApiError } from './apiClient';

type ToastErrorKey =
  | 'generic'
  | 'unexpected'
  | 'network'
  | 'invalidCredentials'
  | 'emailAlreadyExists'
  | 'validationError'
  | 'expiredOrError'
  | 'startDateNotInFuture'
  | 'endDateNotInFuture'
  | 'startAfterEnd'
  | 'bookingTooShort'
  | 'missingDates'
  | 'insuranceExpiresDuringBooking'
  | 'technicalControlExpiresDuringBooking'
  | 'tooManyPendingBookings'
  | 'bookingRateLimitExceeded'
  | 'tooManyPendingBoostPayments'
  | 'boostRateLimitExceeded'
  | 'invalidValidationCode'
  | 'transactionReferenceRequired'
  | 'transactionReferenceInvalid'
  | 'transactionReferenceAlreadyUsed'
  | 'phoneInvalid'
  | 'providerInvalid'
  | 'paymentUnderReview'
  | 'paymentAlreadyProcessed'
  | 'paymentNotPayable'
  | 'bookingCancelled'
  | 'cardDisabled'
  | 'gatewayRefused'
  | 'shareLinkExpired'
  | 'shareLinkInvalid'
  | 'bookingAlreadyStarted'
  | 'settlementAlreadyReleased'
  | 'statusChangeNotAllowed'
  | 'vehicleNotRentable'
  | 'ownVehicle'
  | 'identityVerificationRequired'
  | 'ownerNotVerified'
  | 'payoutMethodRequired'
  | 'payoutHolderRequired'
  | 'payoutAccountInvalid'
  | 'payoutBankRequired'
  | 'payoutPhoneInvalid'
  | 'tooManyPayoutAccounts'
  | 'complaintCategoryRequired'
  | 'complaintMessageTooShort'
  | 'tooManyRequests'
  | 'moneyPending'
  | 'referenceRequired'
  | 'payoutAccountMissing'
  | 'paymentNotUnderReview'
  | 'complaintResponseRequired'
  | 'payoutAlreadyPaid'
  | 'refundAlreadyCompleted'
  | 'settlementAlreadyClosed'
  | 'permissionDenied'
  | 'conflictOfInterest'
  | 'selfApprovalForbidden'
  | 'soloApprovalTooEarly'
  | 'incompatibleRoles'
  | 'lastAccessManager'
  | 'staffAccountMustBeDedicated'
  | 'staffRequestAlreadyPending'
  | 'staffNoChange'
  | 'staffReasonRequired'
  | 'staffUserNotFound'
  | 'staffRequestNotPending'
  | 'invalidDuration'
  | 'featureDisabled'
  | 'settingInvalidValue'
  | 'settingUnknown'
  | 'staff2faRequired'
  | 'staff2faSetupRequired'
  | 'staff2faInvalidCode'
  | 'staff2faLocked'
  | 'staff2faAlreadyEnabled'
  | 'staff2faNotStarted'
  | 'messageEmpty'
  | 'messageTooLong'
  | 'notABookingParticipant'
  | 'bookingNotFound'
  | 'sessionNotFound'
  | 'invalidMode'
  | 'invalidLocale'
  | 'currentPasswordInvalid'
  | 'passwordTooShort'
  | 'invalidFileType'
  | 'uploadFailed'
  | 'staffInvitationAlreadySent'
  | 'staffInvitationNotPending'
  | 'staffRolesRequired'
  | 'staffEmailInvalid'
  | 'staffInvitationInvalid'
  | 'staffInvitationExpired'
  | 'emailNotSent'
  | 'emailNotVerified'
  | 'emailVerificationInvalid'
  | 'emailVerificationExpired'
  | 'serviceUnavailable';

const CODE_TO_KEY: Record<string, ToastErrorKey> = {
  INVALID_CREDENTIALS: 'invalidCredentials',
  EMAIL_ALREADY_EXISTS: 'emailAlreadyExists',
  VALIDATION_ERROR: 'validationError',
  START_DATE_NOT_IN_FUTURE: 'startDateNotInFuture',
  END_DATE_NOT_IN_FUTURE: 'endDateNotInFuture',
  START_AFTER_END: 'startAfterEnd',
  BOOKING_TOO_SHORT: 'bookingTooShort',
  MISSING_DATES: 'missingDates',
  INSURANCE_EXPIRES_DURING_BOOKING: 'insuranceExpiresDuringBooking',
  TECHNICAL_CONTROL_EXPIRES_DURING_BOOKING: 'technicalControlExpiresDuringBooking',
  TOO_MANY_PENDING_BOOKINGS: 'tooManyPendingBookings',
  BOOKING_RATE_LIMIT_EXCEEDED: 'bookingRateLimitExceeded',
  TOO_MANY_PENDING_BOOST_PAYMENTS: 'tooManyPendingBoostPayments',
  BOOST_RATE_LIMIT_EXCEEDED: 'boostRateLimitExceeded',
  INVALID_VALIDATION_CODE: 'invalidValidationCode',
  // Paiements, versements, réclamations (codes de PaymentFlowException côté serveur)
  TRANSACTION_REFERENCE_REQUIRED: 'transactionReferenceRequired',
  TRANSACTION_REFERENCE_INVALID: 'transactionReferenceInvalid',
  TRANSACTION_REFERENCE_ALREADY_USED: 'transactionReferenceAlreadyUsed',
  PHONE_INVALID: 'phoneInvalid',
  PROVIDER_INVALID: 'providerInvalid',
  PAYMENT_UNDER_REVIEW: 'paymentUnderReview',
  PAYMENT_ALREADY_PROCESSED: 'paymentAlreadyProcessed',
  PAYMENT_NOT_PAYABLE: 'paymentNotPayable',
  BOOKING_CANCELLED: 'bookingCancelled',
  CARD_DISABLED: 'cardDisabled',
  GATEWAY_REFUSED: 'gatewayRefused',
  SHARE_LINK_EXPIRED: 'shareLinkExpired',
  SHARE_LINK_INVALID: 'shareLinkInvalid',
  BOOKING_ALREADY_STARTED: 'bookingAlreadyStarted',
  SETTLEMENT_ALREADY_RELEASED: 'settlementAlreadyReleased',
  STATUS_CHANGE_NOT_ALLOWED: 'statusChangeNotAllowed',
  VEHICLE_NOT_RENTABLE: 'vehicleNotRentable',
  OWN_VEHICLE: 'ownVehicle',
  // Vérification d'identité : pièce + permis pour réserver, pièce + selfie pour mettre en ligne.
  IDENTITY_VERIFICATION_REQUIRED: 'identityVerificationRequired',
  OWNER_NOT_VERIFIED: 'ownerNotVerified',
  PAYOUT_METHOD_REQUIRED: 'payoutMethodRequired',
  PAYOUT_HOLDER_REQUIRED: 'payoutHolderRequired',
  PAYOUT_ACCOUNT_INVALID: 'payoutAccountInvalid',
  PAYOUT_BANK_REQUIRED: 'payoutBankRequired',
  PAYOUT_PHONE_INVALID: 'payoutPhoneInvalid',
  TOO_MANY_PAYOUT_ACCOUNTS: 'tooManyPayoutAccounts',
  COMPLAINT_CATEGORY_REQUIRED: 'complaintCategoryRequired',
  COMPLAINT_MESSAGE_TOO_SHORT: 'complaintMessageTooShort',
  TOO_MANY_REQUESTS: 'tooManyRequests',
  MONEY_PENDING: 'moneyPending',
  REFERENCE_REQUIRED: 'referenceRequired',
  PAYOUT_ACCOUNT_MISSING: 'payoutAccountMissing',
  PAYMENT_NOT_UNDER_REVIEW: 'paymentNotUnderReview',
  COMPLAINT_RESPONSE_REQUIRED: 'complaintResponseRequired',
  PAYOUT_ALREADY_PAID: 'payoutAlreadyPaid',
  REFUND_ALREADY_COMPLETED: 'refundAlreadyCompleted',
  SETTLEMENT_ALREADY_CLOSED: 'settlementAlreadyClosed',
  // Séparation des tâches dans l'administration (StaffAccessException côté serveur)
  PERMISSION_DENIED: 'permissionDenied',
  CONFLICT_OF_INTEREST: 'conflictOfInterest',
  SELF_APPROVAL_FORBIDDEN: 'selfApprovalForbidden',
  SOLO_APPROVAL_TOO_EARLY: 'soloApprovalTooEarly',
  INCOMPATIBLE_ROLES: 'incompatibleRoles',
  LAST_ACCESS_MANAGER: 'lastAccessManager',
  STAFF_ACCOUNT_MUST_BE_DEDICATED: 'staffAccountMustBeDedicated',
  STAFF_REQUEST_ALREADY_PENDING: 'staffRequestAlreadyPending',
  STAFF_NO_CHANGE: 'staffNoChange',
  STAFF_REASON_REQUIRED: 'staffReasonRequired',
  STAFF_USER_NOT_FOUND: 'staffUserNotFound',
  STAFF_REQUEST_NOT_PENDING: 'staffRequestNotPending',
  INVALID_DURATION: 'invalidDuration',
  // Réglages de la plateforme
  FEATURE_DISABLED: 'featureDisabled',
  SETTING_INVALID_VALUE: 'settingInvalidValue',
  SETTING_UNKNOWN: 'settingUnknown',
  // Double authentification de l'équipe
  STAFF_2FA_REQUIRED: 'staff2faRequired',
  STAFF_2FA_SETUP_REQUIRED: 'staff2faSetupRequired',
  STAFF_2FA_INVALID_CODE: 'staff2faInvalidCode',
  STAFF_2FA_LOCKED: 'staff2faLocked',
  STAFF_2FA_ALREADY_ENABLED: 'staff2faAlreadyEnabled',
  STAFF_2FA_NOT_STARTED: 'staff2faNotStarted',
  // Messagerie
  MESSAGE_EMPTY: 'messageEmpty',
  MESSAGE_TOO_LONG: 'messageTooLong',
  NOT_A_BOOKING_PARTICIPANT: 'notABookingParticipant',
  BOOKING_NOT_FOUND: 'bookingNotFound',
  // Compte et appareils
  SESSION_NOT_FOUND: 'sessionNotFound',
  INVALID_MODE: 'invalidMode',
  INVALID_LOCALE: 'invalidLocale',
  CURRENT_PASSWORD_INVALID: 'currentPasswordInvalid',
  PASSWORD_TOO_SHORT: 'passwordTooShort',
  // Photos envoyées par le serveur
  INVALID_FILE_TYPE: 'invalidFileType',
  UPLOAD_FAILED: 'uploadFailed',
  // Invitations de l'équipe
  STAFF_INVITATION_ALREADY_SENT: 'staffInvitationAlreadySent',
  STAFF_INVITATION_NOT_PENDING: 'staffInvitationNotPending',
  STAFF_ROLES_REQUIRED: 'staffRolesRequired',
  STAFF_EMAIL_INVALID: 'staffEmailInvalid',
  STAFF_INVITATION_INVALID: 'staffInvitationInvalid',
  STAFF_INVITATION_EXPIRED: 'staffInvitationExpired',
  EMAIL_NOT_SENT: 'emailNotSent',
  EMAIL_NOT_VERIFIED: 'emailNotVerified',
  EMAIL_VERIFICATION_INVALID: 'emailVerificationInvalid',
  EMAIL_VERIFICATION_EXPIRED: 'emailVerificationExpired',
  TOO_MANY_ATTEMPTS: 'tooManyRequests',
};

// Traduit une erreur API en clé du namespace `toast.errors`, sans dépendre
// du message brut renvoyé par le backend (toujours en français).
export function getApiErrorMessageKey(error: unknown): ToastErrorKey {
  if (error instanceof ApiError) {
    if (error.code && CODE_TO_KEY[error.code]) {
      return CODE_TO_KEY[error.code];
    }
    if (error.status === 401) return 'invalidCredentials';
    if (error.technical) return technicalKey(error.status);
  }
  if (error instanceof TypeError) return 'network';
  return 'generic';
}

// Texte d'erreur dans la langue active pour les écrans d'argent : message traduit quand le code est
// connu, sinon le message du serveur (en français), sinon le texte de repli de l'écran.
// Contrairement à getApiErrorMessageKey, un 401 n'est pas traduit en « identifiants invalides ».
export function apiErrorText(error: unknown, tToast: (key: ToastErrorKey) => string, fallback: string): string {
  if (error instanceof ApiError && error.code && CODE_TO_KEY[error.code]) {
    return tToast(CODE_TO_KEY[error.code]);
  }
  if (error instanceof ApiError && error.technical) {
    const key = technicalKey(error.status);
    return key === 'generic' ? fallback : tToast(key);
  }
  if (error instanceof TypeError) return tToast('network');
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

// Erreur sans code métier (réponse par défaut du serveur) : message selon le statut HTTP.
function technicalKey(status: number): ToastErrorKey {
  if (status === 404 || status === 405 || status === 501 || status === 503) return 'serviceUnavailable';
  if (status === 429) return 'tooManyRequests';
  return 'generic';
}
