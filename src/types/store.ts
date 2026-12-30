import type { RegionalPaymentMethod } from './payment.ts';
export type RegionCode = 'IN' | 'PK';
export type CurrencyCode = 'INR' | 'PKR';
export type PlatformType = 'java' | 'bedrock';
export const GAME_MODES = ['economy', 'survival', 'lifesteal'] as const;
export type GameMode = typeof GAME_MODES[number];
export const GAME_MODE_LABELS: Record<GameMode, string> = {economy:'Economy',survival:'Survival',lifesteal:'Lifesteal'};
export function gameModeLabel(mode?: GameMode | '' | null): string {
  return mode && GAME_MODE_LABELS[mode] ? GAME_MODE_LABELS[mode] : 'Not specified';
}
export type ProductCategory = 'ranks' | 'kits' | 'keys' | 'shards' | 'coins' | 'money';
export type AdminRole = 'super_admin' | 'india_owner' | 'pakistan_owner';

export type OrderStatus =
  | 'Pending Payment'
  | 'Payment Submitted'
  | 'Under Verification'
  | 'Payment Approved'
  | 'Payment Rejected'
  | 'Queued for Delivery'
  | 'Processing'
  | 'Delivered'
  | 'Failed'
  | 'Refunded'
  | 'Cancelled';

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Pending Payment',
  'Payment Submitted',
  'Under Verification',
  'Payment Approved',
  'Payment Rejected',
  'Queued for Delivery',
  'Processing',
  'Delivered',
  'Failed',
  'Refunded',
  'Cancelled',
];

export interface KitItemEntry {
  slot: string;
  item: string;
  quantity: number;
  enchantments?: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  subcategory?: string;
  description: string;
  priceInr: number;
  discountPercent?: number;
  imageUrl?: string;
  featured?: boolean;
  active: boolean;
  sortOrder: number;
  allowQuantity?: boolean;
  quantityValue?: number;
  benefits?: string[];
  armourType?: string;
  protectionLevel?: string;
  durationLabel?: string;
  coinsReward?: number;
  shardsReward?: number;
  kitItems?: KitItemEntry[];
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderInr?: number;
  maxUses?: number;
  usedCount: number;
  perPlayerLimit?: number;
  eligibleCategories?: ProductCategory[];
  regionRestriction: 'ALL' | RegionCode;
  active: boolean;
  startAt?: string;
  expiresAt?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  category: ProductCategory;
  subcategory?: string;
  priceInr: number;
  discountPercent?: number;
  quantity: number;
  imageUrl?: string;
  coinsReward?: number;
  shardsReward?: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  category: ProductCategory;
  quantity: number;
  unitPriceInr: number;
  finalUnitInr: number;
  imageUrl?: string;
  coinsReward?: number;
  shardsReward?: number;
}

export interface Order {
  id?: string;
  orderCode: string;
  userId: string;
  userEmail: string;
  minecraftUsername: string;
  platform: PlatformType;
  /** Absent on profiles/orders created before game-mode selection was introduced. */
  gameMode?: GameMode;
  region: RegionCode;
  currency: CurrencyCode;
  items: OrderItem[];
  subtotalInr: number;
  discountInr: number;
  finalInr: number;
  finalRegional: number;
  couponCode?: string;
  status: OrderStatus;
  paymentMethod?: RegionalPaymentMethod;
  testMode?: boolean;
  paymentRef?: string;
  paymentProofUrl?: string;
  deliveryStatus?: string;
  adminNotes?: string;
  verifiedBy?: string;
  verificationDate?: unknown;
  deliveredAt?: unknown;
  celebrationShown?: boolean;
  paymentCelebrationShown?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentConfig {
  region: RegionCode;
  label: string;
  currency: CurrencyCode;
  exchangeRate: number;
  accountTitle?: string;
  paymentHandle?: string;
  qrImageUrl?: string;
  instructions: string;
  referenceRequirement: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface DeliveryConfig {
  category: ProductCategory;
  commandTemplate: string;
  notes?: string;
  enabled: boolean;
  updatedAt?: unknown;
}

export interface DeliveryJob {
  id?: string;
  idempotencyKey: string;
  orderId: string;
  orderCode: string;
  userId: string;
  region: RegionCode;
  playerName: string;
  category: ProductCategory;
  productName: string;
  quantity: number;
  commandPreview?: string;
  status: 'queued' | 'processing' | 'delivered' | 'failed';
  attempts: number;
  lastError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  minecraftUsername?: string;
  platform: PlatformType;
  /** Absent on profiles/orders created before game-mode selection was introduced. */
  gameMode?: GameMode;
  region: RegionCode;
  coinsBalance: number;
  shardsBalance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id?: string;
  userId: string;
  userEmail: string;
  minecraftUsername?: string;
  orderCode?: string;
  region: RegionCode;
  category: string;
  subject: string;
  description: string;
  attachmentUrl?: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  assignedTo?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TicketMessage {
  id?: string;
  senderUid: string;
  senderName: string;
  senderRole: 'player' | 'staff';
  body: string;
  createdAt?: unknown;
}

export interface PrivateNote {
  id?: string;
  authorUid: string;
  authorEmail: string;
  body: string;
  createdAt?: unknown;
}

export interface PolicyPage {
  id: 'terms' | 'privacy' | 'refund' | 'payment' | 'delivery';
  title: string;
  body: string;
  updatedAt?: unknown;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  region: 'ALL' | RegionCode;
  details: string;
  createdAt?: unknown;
}

export type AppView =
  | 'home' | 'store' | 'powers' | 'weapons' | 'patrons' | 'punishments'
  | 'ranks'
  | 'kits'
  | 'keys'
  | 'shards'
  | 'coins'
  | 'money'
  | 'offers'
  | 'product'
  | 'checkout'
  | 'orders'
  | 'account'
  | 'support'
  | 'policies'
  | 'admin';

export const DEFAULT_PKR_RATE = 3.35;

export function getEffectiveInr(priceInr: number, discountPercent = 0): number {
  const safeDiscount = Math.min(95, Math.max(0, discountPercent || 0));
  return Math.max(0, Math.round(priceInr * (1 - safeDiscount / 100)));
}

export function convertInrToRegional(amountInr: number, region: RegionCode, pkrRate = DEFAULT_PKR_RATE): number {
  if (region === 'PK') {
    return Math.round(amountInr * pkrRate);
  }
  return Math.round(amountInr);
}

export function formatMoney(amount: number, region: RegionCode): string {
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(amount));
  return region === 'PK' ? `PKR ${formatted}` : `₹${formatted}`;
}
