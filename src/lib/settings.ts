import { formatNumber } from './formatNumber';

/** Réglages de la plateforme (miroir de PlatformSetting côté serveur). */
export type SettingType = 'PERCENT' | 'AMOUNT' | 'HOURS' | 'BOOLEAN' | 'PHONE' | 'EMAIL';
export type SettingGroup = 'PRICING' | 'RULES' | 'FEATURES' | 'CONTACT';

export const SETTING_TYPES: Record<string, SettingType> = {
  COMMISSION_STANDARD_PERCENT: 'PERCENT',
  COMMISSION_PREMIUM_PERCENT: 'PERCENT',
  DEPOSIT_AMOUNT: 'AMOUNT',
  PREMIUM_PRICE_MONTH: 'AMOUNT',
  PREMIUM_PRICE_YEAR: 'AMOUNT',
  BOOST_PRICE_STANDARD: 'AMOUNT',
  BOOST_PRICE_PREMIUM: 'AMOUNT',
  BOOST_PRICE_ULTRA: 'AMOUNT',
  CANCELLATION_FREE_HOURS: 'HOURS',
  CANCELLATION_LATE_REFUND_PERCENT: 'PERCENT',
  RELEASE_DELAY_HOURS: 'HOURS',
  FEATURE_CARD_PAYMENTS: 'BOOLEAN',
  FEATURE_BOOSTS: 'BOOLEAN',
  FEATURE_PREMIUM: 'BOOLEAN',
  FEATURE_COMPANY_REGISTRATION: 'BOOLEAN',
  FEATURE_SHARE_LINKS: 'BOOLEAN',
  FEATURE_DIASPORA_PAGE: 'BOOLEAN',
  SUPPORT_PHONE: 'PHONE',
  SUPPORT_WHATSAPP: 'PHONE',
  SUPPORT_EMAIL: 'EMAIL',
};

export interface PlatformSettingDto {
  key: string;
  group: SettingGroup;
  type: SettingType;
  value: string;
  defaultValue: string;
  changed: boolean;
  pendingRequestId: number | null;
}

/** Valeur lisible : « 15 % », « 150 000 FBu », « 48 h », « Activée », ou « Non renseigné ». */
export function formatSettingValue(
  type: SettingType | undefined,
  value: string | null | undefined,
  labels: { on: string; off: string; notSet: string },
): string {
  if (value === null || value === undefined || value === '') return labels.notSet;
  switch (type) {
    case 'PERCENT': return `${value} %`;
    case 'AMOUNT': return `${formatNumber(Number(value))} FBu`;
    case 'HOURS': return `${value} h`;
    case 'BOOLEAN': return value === 'true' ? labels.on : labels.off;
    default: return value;
  }
}
