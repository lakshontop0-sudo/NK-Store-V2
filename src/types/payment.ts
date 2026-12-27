import type { RegionCode } from './store.ts';

export const PAYMENT_KINDS = {
  IN: ['upi', 'qr', 'bank'],
  PK: ['easypaisa', 'jazzcash', 'qr', 'bank'],
} as const;

export type PaymentKind = typeof PAYMENT_KINDS[RegionCode][number];
export const PAYMENT_LABELS: Record<PaymentKind, string> = {
  upi: 'UPI', qr: 'QR payment', bank: 'Bank transfer',
  easypaisa: 'Easypaisa', jazzcash: 'JazzCash',
};

export interface RegionalPaymentMethod {
  id: string;
  region: RegionCode;
  kind: PaymentKind;
  label: string;
  accountTitle: string;
  handle: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  iban: string;
  branch: string;
  qrImage: string;
  instructions: string;
  enabled: boolean;
}
export type PaymentDraft = Omit<RegionalPaymentMethod, 'id' | 'region'>;

export function emptyPaymentDraft(region: RegionCode): PaymentDraft {
  const kind = PAYMENT_KINDS[region][0];
  return { kind, label: PAYMENT_LABELS[kind], accountTitle: '', handle: '', bankName: '',
    accountNumber: '', ifsc: '', iban: '', branch: '', qrImage: '', instructions: '', enabled: false };
}
