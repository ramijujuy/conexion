export type Language = 'es' | 'en';
export type Theme = 'dark' | 'light';
export type GpsStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

export type BodyType = 'athletic' | 'average' | 'slim' | 'curvy';
export type GenderPreference = 'all' | 'women' | 'men';
export type IntentionType = 'serious' | 'chats' | 'friendship' | 'moments' | 'casual';
export type TabKey = 'radar' | 'online' | 'chats' | 'filters' | 'subscription' | 'profile';
export type IgnoreReasonKey = 'spam' | 'harassment' | 'unwanted' | 'privacy' | 'other';

export type SubscriptionPlanId = 'monthly' | 'semiannual' | 'annual';
export type CurrencyCode = 'ARS' | 'MXN' | 'COP' | 'CLP' | 'PEN' | 'UYU' | 'BRL' | 'EUR' | 'USD';

export interface AlarmPreferences {
  enabled: boolean;
  newNearbyAlert: boolean;
  newOnlineAlert: boolean;
  newMessageAlert: boolean;
  soundEnabled: boolean;
}

export interface AlarmEvent {
  id: string;
  type: 'nearby' | 'online' | 'message';
  profileId: string;
  profileName: string;
  profileAvatar: string;
  message: string;
  timestamp: string;
  isRead: boolean;
}

export type PaymentMethodId =
  | 'paypal'
  | 'card'
  | 'crypto'
  | 'local'
  | 'mercadopago'
  | 'pix'
  | 'transfer'
  | (string & {});

export type PaymentTransactionStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface PaymentTransaction {
  id: string;
  provider: string;
  paymentMethod: PaymentMethodId;
  planId: SubscriptionPlanId;
  currencyCode: CurrencyCode;
  amountLocal: number;
  amountUsd: number;
  externalReference: string;
  preferenceId?: string;
  providerPaymentId?: string;
  subMethod?: string;
  status: PaymentTransactionStatus;
  isSimulated: boolean;
  statusDetail?: string;
  createdAt: string;
}

export interface SubscriptionInfo {
  isActive: boolean;
  planId?: SubscriptionPlanId;
  planName?: string;
  currencyCode?: CurrencyCode;
  startDate?: string;
  expiresDate?: string;
  paymentMethod?: PaymentMethodId;
  autoRenew: boolean;
}

export interface UserAuth {
  id: string;
  username: string;
  email: string;
  name: string;
  birthDate?: string;
  age?: number;
  isAdultVerified: boolean;
  intentions: IntentionType[];
  isEmailVerified: boolean;
  photos: string[]; // up to 3 profile photos
  selectedIconPhotoIndex: number | null; // null means anonymous icon
  isGhostMode: boolean;
  isAdmin?: boolean;
  isBanned?: boolean;
  banReason?: string;
  alarms: AlarmPreferences;
  preferredCurrency?: CurrencyCode;
  subscription: SubscriptionInfo;
}

export interface AdminOverview {
  total_users: number;
  online_users: number;
  verified_users: number;
  banned_users: number;
  active_subscriptions: number;
  total_messages: number;
  approved_tx_count: number;
  pending_tx_count: number;
}

export interface AdminUserItem {
  id: string;
  username: string;
  email: string;
  name: string;
  birth_date?: string;
  is_admin: boolean;
  is_verified: boolean;
  is_banned: boolean;
  ban_reason?: string;
  is_online: boolean;
  is_ghost_mode: boolean;
  sub_active: boolean;
  sub_plan_id?: string;
  created_at: string;
}

export interface AdminTransactionItem {
  id: string;
  user_id: string;
  user_email?: string;
  user_name: string;
  provider: string;
  payment_method: string;
  plan_id: string;
  currency_code: string;
  amount_local: number;
  amount_usd: number;
  external_reference: string;
  provider_payment_id?: string;
  status: PaymentTransactionStatus;
  is_simulated: boolean;
  created_at: string;
}

export interface DatingProfile {
  id: string;
  name: string;
  age: number;
  avatar: string;
  isAnonymousAvatar: boolean;
  distanceMeters: number;
  distanceText: string;
  quote: string;
  bio: {
    es: string;
    en: string;
  };
  heightCm: number;
  heightText: string;
  weightKg: number;
  bodyType: BodyType;
  bodyTypeText: {
    es: string;
    en: string;
  };
  interests: string[];
  intentions: IntentionType[];
  isOnline: boolean;
  isVerified: boolean;
  instantPhotosEnabled: boolean;
  gender?: 'male' | 'female' | 'other';
  hasRealGps?: boolean;
  radarAngle: number;
  radarDistancePct: number;
  isIgnored: boolean;
  ignoredAt?: string;
  ignoreReasonKey?: IgnoreReasonKey;
  ignoreReasonNote?: string;
  liveMomentPhoto?: string;
}

export interface RadarFilters {
  maxDistanceKm: number;
  prioritizeOnline: boolean;
  showOnlyOnline: boolean;
  minAge: number;
  maxAge: number;
  minHeightCm: number;
  bodyTypes: BodyType[];
  interests: string[];
  intentions: IntentionType[];
  instantPhotosOnly: boolean;
  genderPreference: GenderPreference;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  text?: string;
  photoUrl?: string;
  isLiveMomentPhoto?: boolean;
  photoSource?: 'instant' | 'upload';
  visibleDurationSec?: number;
  expiresAt?: number;
  isRevealed?: boolean;
  timestamp: string;
  isRead: boolean;
}
