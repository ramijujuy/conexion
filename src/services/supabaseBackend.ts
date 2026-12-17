import { supabase, uploadPhoto } from '../lib/supabase';
import {
  AdminOverview,
  AdminTransactionItem,
  AdminUserItem,
  AlarmEvent,
  AlarmPreferences,
  ChatMessage,
  CurrencyCode,
  DatingProfile,
  GpsStatus,
  IgnoreReasonKey,
  IntentionType,
  PaymentMethodId,
  PaymentTransaction,
  PaymentTransactionStatus,
  RadarFilters,
  SubscriptionInfo,
  SubscriptionPlanId,
  UserAuth,
} from '../types';
import { getLocalAmountFromUsd, PLAN_USD_PRICING } from '../constants/currency';
import {
  FREE_REPLY_OPTIONS,
  isAllowedPredefinedMessage,
} from '../constants/predefinedChats';

// ─── Defaults ────────────────────────────────────────────────────────────────

const DEFAULT_ALARMS: AlarmPreferences = {
  enabled: false,
  newNearbyAlert: false,
  newOnlineAlert: false,
  newMessageAlert: false,
  soundEnabled: true,
};

const DEFAULT_FILTERS: RadarFilters = {
  maxDistanceKm: 10,
  prioritizeOnline: true,
  showOnlyOnline: false,
  minAge: 18,
  maxAge: 50,
  minHeightCm: 150,
  bodyTypes: ['athletic', 'average', 'slim', 'curvy'],
  interests: [],
  intentions: [],
  instantPhotosOnly: false,
  genderPreference: 'all',
};

const FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80';

// ─── DB Row Types ─────────────────────────────────────────────────────────────

interface ProfileRow {
  id: string;
  username: string | null;
  email: string | null;
  name: string | null;
  birth_date: string | null;
  is_adult_verified: boolean;
  is_email_verified: boolean;
  intentions: string[];
  photos: string[];
  selected_icon_photo_index: number | null;
  is_ghost_mode: boolean;
  is_admin?: boolean;
  is_banned?: boolean;
  ban_reason?: string | null;
  preferred_currency: string | null;
  height_cm: number;
  weight_kg: number;
  body_type: string;
  quote: string;
  bio_es: string;
  bio_en: string;
  interests: string[];
  is_verified: boolean;
  instant_photos_enabled: boolean;
  is_online: boolean;
  last_seen: string;
  radar_angle: number;
  radar_distance_pct: number;
  distance_meters: number;
  gender: string;
  has_real_gps?: boolean;
  alarm_preferences?: AlarmPreferences;
  created_at?: string;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  is_active: boolean;
  plan_id: string | null;
  plan_name: string | null;
  currency_code: string;
  start_date: string | null;
  expires_date: string | null;
  payment_method: string | null;
  auto_renew: boolean;
}

interface ChatRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  text: string | null;
  photo_url: string | null;
  is_live_moment_photo: boolean;
  photo_source: string | null;
  visible_duration_sec: number | null;
  expires_at: string | null;
  is_revealed: boolean;
  is_read: boolean;
  created_at: string;
}

interface IgnoredRow {
  ignored_user_id: string;
  reason_key: string | null;
  reason_note: string | null;
  created_at: string;
}

interface AlarmEventRow {
  id: string;
  user_id: string;
  type: 'nearby' | 'online' | 'message';
  profile_id: string | null;
  profile_name: string | null;
  profile_avatar: string | null;
  message: string | null;
  is_read: boolean;
  created_at: string;
}

interface PaymentTransactionRow {
  id: string;
  user_id: string;
  provider: string;
  payment_method: string;
  plan_id: string;
  currency_code: string;
  amount_local: number;
  amount_usd: number;
  external_reference: string;
  preference_id: string | null;
  provider_payment_id: string | null;
  sub_method: string | null;
  status: string;
  is_simulated: boolean;
  status_detail: string | null;
  created_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calculateAge(birthDateStr: string): number {
  if (!birthDateStr) return 0;
  const birth = new Date(birthDateStr);
  if (isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}
export { calculateAge as calculateAgeFromBirthDate };

function heightText(cm: number): string {
  const ft = Math.floor(cm / 30.48);
  const inch = Math.round((cm / 30.48 - ft) * 12);
  return `${(cm / 100).toFixed(2)} m (${ft}'${inch}")`;
}

function mapProfileRow(row: ProfileRow): DatingProfile {
  const hasPhoto = Boolean(row.photos && row.photos.length > 0);
  const iconIdx = row.selected_icon_photo_index ?? 0;
  const avatar = hasPhoto ? row.photos[iconIdx] ?? row.photos[0] : FALLBACK_AVATAR;

  return {
    id: row.id,
    name: row.name ?? row.username ?? 'Usuario',
    age: row.birth_date ? calculateAge(row.birth_date) : 25,
    avatar,
    isAnonymousAvatar: row.selected_icon_photo_index === null || !hasPhoto,
    distanceMeters: row.distance_meters ?? 1000,
    distanceText:
      row.distance_meters >= 1000
        ? `${(row.distance_meters / 1000).toFixed(1)} km`
        : `${row.distance_meters} m`,
    quote: row.quote ?? '',
    bio: { es: row.bio_es ?? '', en: row.bio_en ?? '' },
    heightCm: row.height_cm ?? 170,
    heightText: heightText(row.height_cm ?? 170),
    weightKg: row.weight_kg ?? 65,
    bodyType: (row.body_type as DatingProfile['bodyType']) ?? 'average',
    bodyTypeText: {
      es: `${
        { athletic: 'Fitness', average: 'Normal', slim: 'Delgada', curvy: 'Curvilínea' }[
          row.body_type
        ] ?? row.body_type
      } / ${row.weight_kg ?? 65} kg`,
      en: `${
        { athletic: 'Athletic', average: 'Average', slim: 'Slim', curvy: 'Curvy' }[
          row.body_type
        ] ?? row.body_type
      } / ${row.weight_kg ?? 65} kg`,
    },
    interests: row.interests ?? [],
    intentions: (row.intentions ?? []) as IntentionType[],
    isOnline: row.is_online ?? false,
    isVerified: row.is_verified ?? false,
    instantPhotosEnabled: row.instant_photos_enabled ?? true,
    gender: (row.gender as DatingProfile['gender']) ?? 'other',
    hasRealGps: Boolean(row.has_real_gps),
    radarAngle: row.radar_angle ?? 0,
    radarDistancePct: row.radar_distance_pct ?? 50,
    isIgnored: false,
  };
}

function mapSubscriptionRow(row: SubscriptionRow | null): SubscriptionInfo {
  if (!row) return { isActive: false, autoRenew: false };
  return {
    isActive: row.is_active,
    planId: (row.plan_id as SubscriptionPlanId) ?? undefined,
    planName: row.plan_name ?? undefined,
    currencyCode: (row.currency_code as CurrencyCode) ?? undefined,
    startDate: row.start_date ?? undefined,
    expiresDate: row.expires_date ?? undefined,
    paymentMethod: (row.payment_method as PaymentMethodId) ?? undefined,
    autoRenew: row.auto_renew,
  };
}

function mapChatRow(row: ChatRow): ChatMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    text: row.text ?? undefined,
    photoUrl: row.photo_url ?? undefined,
    isLiveMomentPhoto: row.is_live_moment_photo,
    photoSource: (row.photo_source as ChatMessage['photoSource']) ?? undefined,
    visibleDurationSec: row.visible_duration_sec ?? undefined,
    expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : undefined,
    isRevealed: row.is_revealed,
    timestamp: new Date(row.created_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    isRead: row.is_read,
  };
}

function mapAlarmEventRow(row: AlarmEventRow): AlarmEvent {
  return {
    id: row.id,
    type: row.type,
    profileId: row.profile_id ?? '',
    profileName: row.profile_name ?? '',
    profileAvatar: row.profile_avatar ?? '',
    message: row.message ?? '',
    timestamp: new Date(row.created_at).toLocaleString(),
    isRead: row.is_read,
  };
}

function mapPaymentTxRow(row: PaymentTransactionRow): PaymentTransaction {
  return {
    id: row.id,
    provider: row.provider,
    paymentMethod: row.payment_method as PaymentMethodId,
    planId: row.plan_id as SubscriptionPlanId,
    currencyCode: row.currency_code as CurrencyCode,
    amountLocal: Number(row.amount_local),
    amountUsd: Number(row.amount_usd),
    externalReference: row.external_reference,
    preferenceId: row.preference_id ?? undefined,
    providerPaymentId: row.provider_payment_id ?? undefined,
    subMethod: row.sub_method ?? undefined,
    status: row.status as PaymentTransactionStatus,
    isSimulated: row.is_simulated,
    statusDetail: row.status_detail ?? undefined,
    createdAt: row.created_at,
  };
}

// ─── SIMULATED DEMO REPLIES (uses predefined free replies) ─────────────────────

const SIMULATED_REPLIES_ES = FREE_REPLY_OPTIONS.slice(0, 4).map((o) => o.es);
const SIMULATED_REPLIES_EN = FREE_REPLY_OPTIONS.slice(0, 4).map((o) => o.en);

// ─── MAIN SERVICE CLASS ────────────────────────────────────────────────────────

class SupabaseBackendService {
  private _currentUser: UserAuth | null = null;
  private _profiles: DatingProfile[] = [];
  private _filters: RadarFilters = { ...DEFAULT_FILTERS };
  private _subscription: SubscriptionInfo = { isActive: false, autoRenew: false };
  private _chats: Map<string, ChatMessage[]> = new Map();
  private _ignoredMeta: Map<
    string,
    { reasonKey?: IgnoreReasonKey; reasonNote?: string; ignoredAt?: string }
  > = new Map();
  private _alarmPrefs: AlarmPreferences = { ...DEFAULT_ALARMS };
  private _alarmEvents: AlarmEvent[] = [];
  private _transactions: PaymentTransaction[] = [];
  private _gpsStatus: GpsStatus = 'idle';
  private _initialized = false;

  // ── INIT ────────────────────────────────────────────────────────────────────

  async initialize(): Promise<void> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      await this._loadUserData(session.user.id, session.user);
    } else {
      this._currentUser = null;
    }
    this._initialized = true;
  }

  private async _loadUserData(
    userId: string,
    authUser?: { id: string; email?: string; user_metadata?: Record<string, unknown> }
  ): Promise<void> {
    const [profileRes, subRes, filtersRes, ignoredRes, alarmsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('radar_filters').select('*').eq('user_id', userId).maybeSingle(),
      supabase
        .from('ignored_profiles')
        .select('ignored_user_id, reason_key, reason_note, created_at')
        .eq('user_id', userId),
      supabase
        .from('alarm_events')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    let profileData = profileRes.data as ProfileRow | null;

    // Auto-create missing profile row for legacy auth users so login never gets stuck
    if (!profileData) {
      const { data: userWrap } = authUser ? { data: { user: authUser } } : await supabase.auth.getUser();
      const u = userWrap?.user;
      const email = u?.email ?? '';
      const meta = (u?.user_metadata ?? {}) as Record<string, unknown>;
      const fallbackUsername =
        (typeof meta.username === 'string' && meta.username) ||
        (email ? email.split('@')[0] : `user_${userId.slice(0, 6)}`);

      const { data: createdProfile } = await supabase
        .from('profiles')
        .upsert(
          {
            id: userId,
            email,
            username: fallbackUsername,
            name: (typeof meta.name === 'string' && meta.name) || fallbackUsername,
            is_adult_verified: true,
            is_email_verified: true,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .maybeSingle();

      if (createdProfile) {
        profileData = createdProfile as ProfileRow;
      }

      await Promise.all([
        supabase.from('subscriptions').upsert({ user_id: userId, is_active: false }, { onConflict: 'user_id' }),
        supabase.from('radar_filters').upsert({ user_id: userId }, { onConflict: 'user_id' }),
      ]);
    }

    if (profileData) {
      const p = profileData;
      this._currentUser = {
        id: p.id,
        username: p.username ?? '',
        email: p.email ?? '',
        name: p.name ?? p.username ?? '',
        birthDate: p.birth_date ?? undefined,
        age: p.birth_date ? calculateAge(p.birth_date) : undefined,
        isAdultVerified: p.is_adult_verified,
        intentions: (p.intentions ?? []) as IntentionType[],
        isEmailVerified: p.is_email_verified,
        photos: p.photos ?? [],
        selectedIconPhotoIndex: p.selected_icon_photo_index,
        isGhostMode: p.is_ghost_mode,
        isAdmin: Boolean(p.is_admin),
        isBanned: Boolean(p.is_banned),
        banReason: p.ban_reason ?? undefined,
        alarms: p.alarm_preferences ?? { ...DEFAULT_ALARMS },
        preferredCurrency: (p.preferred_currency as CurrencyCode) ?? 'ARS',
        subscription: mapSubscriptionRow(subRes.data as SubscriptionRow | null),
      };
      this._alarmPrefs = p.alarm_preferences ?? { ...DEFAULT_ALARMS };
    } else {
      const email = authUser?.email ?? '';
      const fallbackName = email ? email.split('@')[0] : 'Usuario';
      this._currentUser = {
        id: userId,
        username: fallbackName,
        email,
        name: fallbackName,
        isAdultVerified: true,
        intentions: ['chats', 'moments'],
        isEmailVerified: true,
        photos: [],
        selectedIconPhotoIndex: null,
        isGhostMode: false,
        alarms: { ...DEFAULT_ALARMS },
        preferredCurrency: 'ARS',
        subscription: mapSubscriptionRow(subRes.data as SubscriptionRow | null),
      };
    }

    if (subRes.data) {
      this._subscription = mapSubscriptionRow(subRes.data as SubscriptionRow);
    }

    if (filtersRes.data) {
      const f = filtersRes.data;
      this._filters = {
        maxDistanceKm: f.max_distance_km ?? 10,
        prioritizeOnline: f.prioritize_online ?? true,
        showOnlyOnline: f.show_only_online ?? false,
        minAge: f.min_age ?? 18,
        maxAge: f.max_age ?? 50,
        minHeightCm: f.min_height_cm ?? 150,
        bodyTypes: f.body_types ?? ['athletic', 'average', 'slim', 'curvy'],
        interests: f.interests ?? [],
        intentions: f.intentions ?? [],
        instantPhotosOnly: f.instant_photos_only ?? false,
        genderPreference: (f.gender_preference ?? 'all') as RadarFilters['genderPreference'],
      };
    }

    this._ignoredMeta.clear();
    if (ignoredRes.data) {
      for (const r of ignoredRes.data as IgnoredRow[]) {
        this._ignoredMeta.set(r.ignored_user_id, {
          reasonKey: (r.reason_key as IgnoreReasonKey) ?? 'other',
          reasonNote: r.reason_note ?? undefined,
          ignoredAt: r.created_at,
        });
      }
    }

    if (alarmsRes.data) {
      this._alarmEvents = (alarmsRes.data as AlarmEventRow[]).map(mapAlarmEventRow);
    }

    await Promise.all([
      this._loadRadarProfiles(userId),
      this.loadAllChats(),
      this.loadPaymentTransactions(),
    ]);

    supabase.rpc('set_user_online', { p_user_id: userId, p_is_online: true }).then(() => {});
  }

  private async _loadRadarProfiles(userId: string): Promise<void> {
    const rpcRes = await supabase.rpc('get_nearby_profiles', {
      p_max_distance_km: this._filters.maxDistanceKm || 10,
    });

    let rows: ProfileRow[] | null = null;

    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      rows = rpcRes.data as ProfileRow[];
    } else {
      const fallback = await supabase
        .from('profiles')
        .select('*')
        .neq('id', userId)
        .eq('is_ghost_mode', false)
        .order('is_online', { ascending: false })
        .limit(50);
      if (fallback.data) rows = fallback.data as ProfileRow[];
    }

    if (rows) {
      this._profiles = rows.map((row) => {
        const meta = this._ignoredMeta.get(row.id);
        return {
          ...mapProfileRow(row),
          isIgnored: Boolean(meta),
          ignoreReasonKey: meta?.reasonKey,
          ignoreReasonNote: meta?.reasonNote,
          ignoredAt: meta?.ignoredAt,
        };
      });
    }
  }

  getGpsStatus(): GpsStatus {
    return this._gpsStatus;
  }

  async syncMyLocation(): Promise<GpsStatus> {
    const userId = this._currentUser?.id;
    if (!userId) return 'idle';

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      this._gpsStatus = 'unavailable';
      return this._gpsStatus;
    }

    this._gpsStatus = 'requesting';

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          const { error } = await supabase.rpc('update_my_location', {
            p_lat: latitude,
            p_lng: longitude,
          });
          this._gpsStatus = error ? 'unavailable' : 'active';
          await this._loadRadarProfiles(userId);
          resolve(this._gpsStatus);
        },
        (err) => {
          this._gpsStatus = err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable';
          resolve(this._gpsStatus);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        }
      );
    });
  }

  // ── AUTH ────────────────────────────────────────────────────────────────────

  getCurrentUser(): UserAuth | null {
    return this._currentUser;
  }

  async login(usernameOrEmail: string, password: string): Promise<{ error: string | null }> {
    let emailToUse = usernameOrEmail.trim();

    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail } = await supabase.rpc('get_email_by_username', {
        p_username: emailToUse,
      });
      emailToUse = resolvedEmail || `${emailToUse}@cercanias.app`;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password,
    });
    if (error) return { error: error.message };
    if (data.user) {
      await this._loadUserData(data.user.id, data.user);
    }
    return { error: null };
  }

  async startRegistrationWithPassword(
    username: string,
    email: string,
    password: string,
    birthDate: string,
    intentions: IntentionType[]
  ): Promise<{ error: string | null; needsEmailConfirmation: boolean }> {
    const age = calculateAge(birthDate);
    if (age < 18) return { error: 'Debes ser mayor de 18 años.', needsEmailConfirmation: false };

    const cleanUsername = username.replace(/[^a-zA-Z0-9_]/g, '') || email.split('@')[0];

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: cleanUsername,
          name: cleanUsername,
          birth_date: birthDate,
          intentions,
          is_adult_verified: true,
        },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });

    if (error) return { error: error.message, needsEmailConfirmation: false };

    if (typeof window !== 'undefined') {
      sessionStorage.setItem('reg_in_progress', '1');
      sessionStorage.setItem('reg_username', cleanUsername);
      sessionStorage.setItem('reg_email', email);
      sessionStorage.setItem('reg_birth_date', birthDate);
      sessionStorage.setItem('reg_intentions', JSON.stringify(intentions));
      if (data.user) sessionStorage.setItem('reg_user_id', data.user.id);
    }

    const needsEmailConfirmation = !data.session;
    return { error: null, needsEmailConfirmation };
  }

  async verifyEmailOtp(email: string, token: string): Promise<{ error: string | null }> {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: token.trim(),
      type: 'signup',
    });
    if (error) return { error: error.message };
    if (data.user) {
      await supabase
        .from('profiles')
        .update({ is_email_verified: true })
        .eq('id', data.user.id);
    }
    return { error: null };
  }

  async resendSignupEmail(email: string): Promise<{ error: string | null }> {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    return { error: error?.message ?? null };
  }

  async completeRegistration(
    photos: string[],
    selectedIconIndex: number | null
  ): Promise<{ error: string | null }> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: 'No hay sesión activa. Confirma tu email e inicia sesión.' };

    const uploadedPhotos = await this._uploadPhotoList(user.id, photos);

    const intentionsRaw =
      typeof window !== 'undefined' ? sessionStorage.getItem('reg_intentions') : null;
    const birthDateRaw =
      typeof window !== 'undefined' ? sessionStorage.getItem('reg_birth_date') : null;
    const usernameRaw =
      typeof window !== 'undefined' ? sessionStorage.getItem('reg_username') : null;

    const updatePayload: Record<string, unknown> = {
      photos: uploadedPhotos,
      selected_icon_photo_index:
        selectedIconIndex !== null && uploadedPhotos[selectedIconIndex] ? selectedIconIndex : null,
      is_email_verified: true,
      is_adult_verified: true,
    };
    if (intentionsRaw) updatePayload.intentions = JSON.parse(intentionsRaw);
    if (birthDateRaw) updatePayload.birth_date = birthDateRaw;
    if (usernameRaw) {
      updatePayload.username = usernameRaw;
      updatePayload.name = usernameRaw;
    }

    const { error } = await supabase.from('profiles').update(updatePayload).eq('id', user.id);
    if (error) return { error: error.message };

    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('reg_in_progress');
    }

    await this._loadUserData(user.id);
    return { error: null };
  }

  async logout(): Promise<void> {
    const userId = this._currentUser?.id;
    if (userId) {
      await supabase.rpc('set_user_online', { p_user_id: userId, p_is_online: false });
    }
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('reg_in_progress');
    }
    await supabase.auth.signOut();
    this._currentUser = null;
    this._profiles = [];
    this._chats.clear();
    this._ignoredMeta.clear();
    this._subscription = { isActive: false, autoRenew: false };
    this._alarmPrefs = { ...DEFAULT_ALARMS };
    this._alarmEvents = [];
    this._transactions = [];
  }

  // ── PROFILE UPDATE ───────────────────────────────────────────────────────────

  private async _uploadPhotoList(userId: string, photos: string[]): Promise<string[]> {
    const uploaded: string[] = [];
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      if (!photo) continue;
      if (photo.startsWith('data:')) {
        const url = await uploadPhoto(
          'profile-photos',
          userId,
          photo,
          `photo_${i}_${Date.now()}.jpg`
        );
        if (url) uploaded.push(url);
      } else {
        uploaded.push(photo);
      }
    }
    return uploaded;
  }

  async updateProfile(updates: Partial<UserAuth>): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    const dbUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.photos !== undefined) dbUpdates.photos = updates.photos;
    if (updates.selectedIconPhotoIndex !== undefined) {
      dbUpdates.selected_icon_photo_index = updates.selectedIconPhotoIndex;
    }
    if (updates.isGhostMode !== undefined) dbUpdates.is_ghost_mode = updates.isGhostMode;
    if (updates.preferredCurrency !== undefined) {
      dbUpdates.preferred_currency = updates.preferredCurrency;
    }
    if (updates.intentions !== undefined) dbUpdates.intentions = updates.intentions;

    await supabase.from('profiles').update(dbUpdates).eq('id', userId);

    if (this._currentUser) {
      this._currentUser = { ...this._currentUser, ...updates };
    }
  }

  async updateProfilePhotos(
    photos: string[],
    selectedIconPhotoIndex: number | null
  ): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;
    const uploaded = await this._uploadPhotoList(userId, photos);
    const safeIconIndex =
      selectedIconPhotoIndex !== null && uploaded[selectedIconPhotoIndex]
        ? selectedIconPhotoIndex
        : uploaded.length > 0 && selectedIconPhotoIndex !== null
        ? 0
        : null;

    await this.updateProfile({
      photos: uploaded,
      selectedIconPhotoIndex: safeIconIndex,
    });
  }

  async updateUserIntentions(intentions: IntentionType[]): Promise<void> {
    await this.updateProfile({ intentions });
  }

  async toggleGhostMode(): Promise<boolean> {
    const newVal = !this._currentUser?.isGhostMode;
    await this.updateProfile({ isGhostMode: newVal });
    return newVal;
  }

  // ── PROFILES / RADAR ─────────────────────────────────────────────────────────

  getProfiles(): DatingProfile[] {
    return this._profiles;
  }

  getFilteredRadarProfiles(): DatingProfile[] {
    const f = this._filters;
    return this._profiles
      .filter((p) => {
        if (p.isIgnored) return false;
        if (p.distanceMeters / 1000 > f.maxDistanceKm) return false;
        if (f.showOnlyOnline && !p.isOnline) return false;
        if (p.age < f.minAge || p.age > f.maxAge) return false;
        if (p.heightCm < f.minHeightCm) return false;
        if (f.bodyTypes.length && !f.bodyTypes.includes(p.bodyType)) return false;
        if (f.instantPhotosOnly && !p.instantPhotosEnabled) return false;
        if (f.genderPreference === 'women' && p.gender && p.gender !== 'female') return false;
        if (f.genderPreference === 'men' && p.gender && p.gender !== 'male') return false;
        if (f.intentions.length && !p.intentions.some((i) => f.intentions.includes(i))) return false;
        if (f.interests.length && !p.interests.some((i) => f.interests.includes(i))) return false;
        return true;
      })
      .sort((a, b) => {
        if (f.prioritizeOnline) {
          if (a.isOnline && !b.isOnline) return -1;
          if (!a.isOnline && b.isOnline) return 1;
        }
        return a.distanceMeters - b.distanceMeters;
      });
  }

  getProfileById(id: string): DatingProfile | undefined {
    return this._profiles.find((p) => p.id === id);
  }

  async refreshProfiles(): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;
    await Promise.all([
      this._loadRadarProfiles(userId),
      this.loadAllChats(),
      this.loadPaymentTransactions(),
    ]);
  }

  // ── FILTERS ─────────────────────────────────────────────────────────────────

  getFilters(): RadarFilters {
    return this._filters;
  }

  async setFilters(filters: RadarFilters): Promise<void> {
    this._filters = filters;
    const userId = this._currentUser?.id;
    if (!userId) return;

    await supabase.from('radar_filters').upsert({
      user_id: userId,
      max_distance_km: filters.maxDistanceKm,
      prioritize_online: filters.prioritizeOnline,
      show_only_online: filters.showOnlyOnline,
      min_age: filters.minAge,
      max_age: filters.maxAge,
      min_height_cm: filters.minHeightCm,
      body_types: filters.bodyTypes,
      interests: filters.interests,
      intentions: filters.intentions,
      instant_photos_only: filters.instantPhotosOnly,
      gender_preference: filters.genderPreference,
    });
  }

  // ── SUBSCRIPTION ─────────────────────────────────────────────────────────────

  hasActiveSubscription(): boolean {
    return this._subscription.isActive;
  }

  getSubscription(): SubscriptionInfo {
    return this._subscription;
  }

  async subscribe(
    planId: SubscriptionPlanId,
    paymentMethod: PaymentMethodId,
    currency: CurrencyCode
  ): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    const pricing = PLAN_USD_PRICING[planId];
    const startDate = new Date();
    const expiresDate = new Date();
    expiresDate.setMonth(expiresDate.getMonth() + pricing.months);

    const planNames: Record<SubscriptionPlanId, string> = {
      monthly: 'Mensual',
      semiannual: 'Semestral',
      annual: 'Anual',
    };

    const sub: SubscriptionInfo = {
      isActive: true,
      planId,
      planName: planNames[planId],
      currencyCode: currency,
      startDate: startDate.toISOString(),
      expiresDate: expiresDate.toISOString(),
      paymentMethod,
      autoRenew: true,
    };

    await supabase.from('subscriptions').upsert({
      user_id: userId,
      is_active: true,
      plan_id: planId,
      plan_name: planNames[planId],
      currency_code: currency,
      start_date: startDate.toISOString(),
      expires_date: expiresDate.toISOString(),
      payment_method: paymentMethod,
      auto_renew: true,
    });

    await supabase
      .from('profiles')
      .update({ preferred_currency: currency })
      .eq('id', userId);

    this._subscription = sub;
    if (this._currentUser) {
      this._currentUser = {
        ...this._currentUser,
        preferredCurrency: currency,
        subscription: sub,
      };
    }
  }

  // ── PAYMENT TRANSACTIONS (MercadoPago Simulator & History) ─────────────────

  async loadPaymentTransactions(): Promise<PaymentTransaction[]> {
    const userId = this._currentUser?.id;
    if (!userId) return [];

    const { data, error } = await supabase
      .from('payment_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      this._transactions = (data as PaymentTransactionRow[]).map(mapPaymentTxRow);
    }
    return this._transactions;
  }

  getPaymentTransactions(): PaymentTransaction[] {
    return this._transactions;
  }

  async recordPaymentTransaction(params: {
    provider?: string;
    paymentMethod: PaymentMethodId;
    planId: SubscriptionPlanId;
    currencyCode: CurrencyCode;
    externalReference: string;
    preferenceId?: string;
    providerPaymentId?: string;
    subMethod?: string;
    status: PaymentTransactionStatus;
    isSimulated: boolean;
    statusDetail?: string;
  }): Promise<PaymentTransaction | null> {
    const userId = this._currentUser?.id;
    if (!userId) return null;

    const pricing = PLAN_USD_PRICING[params.planId];
    const amountLocal = getLocalAmountFromUsd(pricing.totalUsd, params.currencyCode);
    const providerPaymentId =
      params.providerPaymentId || `SIM-PAY-${Date.now().toString().slice(-8)}`;

    const { data, error } = await supabase
      .from('payment_transactions')
      .insert({
        user_id: userId,
        provider: params.provider || 'mercadopago',
        payment_method: params.paymentMethod,
        plan_id: params.planId,
        currency_code: params.currencyCode,
        amount_local: amountLocal,
        amount_usd: pricing.totalUsd,
        external_reference: params.externalReference,
        preference_id: params.preferenceId ?? null,
        provider_payment_id: providerPaymentId,
        sub_method: params.subMethod ?? null,
        status: params.status,
        is_simulated: params.isSimulated,
        status_detail: params.statusDetail ?? null,
      })
      .select()
      .single();

    let tx: PaymentTransaction;
    if (!error && data) {
      tx = mapPaymentTxRow(data as PaymentTransactionRow);
    } else {
      // Fallback in-memory transaction if SQL migration 005 has not been run yet
      tx = {
        id: `local_tx_${Date.now()}`,
        provider: params.provider || 'mercadopago',
        paymentMethod: params.paymentMethod,
        planId: params.planId,
        currencyCode: params.currencyCode,
        amountLocal,
        amountUsd: pricing.totalUsd,
        externalReference: params.externalReference,
        preferenceId: params.preferenceId,
        providerPaymentId,
        subMethod: params.subMethod,
        status: params.status,
        isSimulated: params.isSimulated,
        statusDetail: params.statusDetail,
        createdAt: new Date().toISOString(),
      };
    }

    this._transactions = [tx, ...this._transactions];

    if (params.status === 'approved') {
      await this.subscribe(params.planId, params.paymentMethod, params.currencyCode);
    }

    return tx;
  }

  async approvePendingTransaction(txId: string): Promise<void> {
    const userId = this._currentUser?.id;
    const tx = this._transactions.find((t) => t.id === txId);
    if (!userId || !tx) return;

    if (!tx.id.startsWith('local_tx_')) {
      await supabase
        .from('payment_transactions')
        .update({
          status: 'approved',
          status_detail: 'accredited_simulated',
        })
        .eq('id', tx.id)
        .eq('user_id', userId);
    }

    this._transactions = this._transactions.map((t) =>
      t.id === txId ? { ...t, status: 'approved', statusDetail: 'accredited_simulated' } : t
    );

    await this.subscribe(tx.planId, tx.paymentMethod, tx.currencyCode);
  }

  async cancelSubscription(): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    await supabase
      .from('subscriptions')
      .update({
        is_active: false,
        auto_renew: false,
      })
      .eq('user_id', userId);

    this._subscription = { isActive: false, autoRenew: false };
    if (this._currentUser) {
      this._currentUser = {
        ...this._currentUser,
        subscription: { isActive: false, autoRenew: false },
      };
    }
  }

  // ── CHAT ─────────────────────────────────────────────────────────────────────

  async loadAllChats(): Promise<void> {
    const myId = this._currentUser?.id;
    if (!myId) return;

    const { data } = await supabase
      .from('chats')
      .select('*')
      .or(`sender_id.eq.${myId},receiver_id.eq.${myId}`)
      .order('created_at', { ascending: true });

    if (!data) return;

    this._chats.clear();
    for (const row of data as ChatRow[]) {
      const otherId = row.sender_id === myId ? row.receiver_id : row.sender_id;
      const msg = mapChatRow(row);
      const list = this._chats.get(otherId) ?? [];
      list.push(msg);
      this._chats.set(otherId, list);
    }
  }

  async loadChat(profileId: string): Promise<ChatMessage[]> {
    const myId = this._currentUser?.id;
    if (!myId) return [];

    const { data } = await supabase
      .from('chats')
      .select('*')
      .or(
        `and(sender_id.eq.${myId},receiver_id.eq.${profileId}),and(sender_id.eq.${profileId},receiver_id.eq.${myId})`
      )
      .order('created_at', { ascending: true });

    if (data) {
      const messages = (data as ChatRow[]).map((row) => mapChatRow(row));
      this._chats.set(profileId, messages);

      const unreadIds = data
        .filter((r: ChatRow) => r.receiver_id === myId && !r.is_read)
        .map((r: ChatRow) => r.id);
      if (unreadIds.length) {
        await supabase.from('chats').update({ is_read: true }).in('id', unreadIds);
        messages.forEach((m) => {
          if (m.receiverId === myId) m.isRead = true;
        });
      }

      return messages;
    }
    return [];
  }

  getChat(profileId: string): ChatMessage[] {
    return this._chats.get(profileId) ?? [];
  }

  getAllChatThreads(): {
    profile: DatingProfile;
    lastMessage: ChatMessage | null;
    unreadCount: number;
  }[] {
    const myId = this._currentUser?.id ?? '';
    return this._profiles
      .filter((p) => !p.isIgnored)
      .map((profile) => {
        const msgs = this._chats.get(profile.id) ?? [];
        const lastMessage = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        const unreadCount = msgs.filter((m) => m.receiverId === myId && !m.isRead).length;
        return { profile, lastMessage, unreadCount };
      })
      .sort((a, b) => {
        if (!a.lastMessage && !b.lastMessage) return a.profile.distanceMeters - b.profile.distanceMeters;
        if (!a.lastMessage) return 1;
        if (!b.lastMessage) return -1;
        return b.lastMessage.timestamp.localeCompare(a.lastMessage.timestamp);
      });
  }

  getUnreadChatsCount(): number {
    const myId = this._currentUser?.id ?? '';
    let count = 0;
    for (const [profileId, msgs] of this._chats.entries()) {
      if (this._ignoredMeta.has(profileId)) continue;
      count += msgs.filter((m) => m.receiverId === myId && !m.isRead).length;
    }
    return count;
  }

  getChatQuotaStatus(profileId: string): {
    mySentCount: number;
    theirReplyCount: number;
    hasFreeFirstMessageLeft: boolean;
    canSendMessage: boolean;
    isFreeLimitReached: boolean;
  } {
    const myId = this._currentUser?.id ?? '';
    const msgs = this._chats.get(profileId) ?? [];
    const mySentCount = msgs.filter((m) => m.senderId === myId).length;
    const theirReplyCount = msgs.filter((m) => m.senderId === profileId).length;
    const subscribed = this.hasActiveSubscription();
    const hasFreeFirstMessageLeft = mySentCount === 0;
    const canSendMessage = subscribed || hasFreeFirstMessageLeft;
    const isFreeLimitReached = !subscribed && mySentCount >= 1;
    return {
      mySentCount,
      theirReplyCount,
      hasFreeFirstMessageLeft,
      canSendMessage,
      isFreeLimitReached,
    };
  }

  async sendMessage(receiverId: string, text: string): Promise<ChatMessage | null> {
    const myId = this._currentUser?.id;
    if (!myId) return null;

    const target = this.getProfileById(receiverId);
    if (target?.isIgnored) return null;

    // Anti-leakage enforcement: without paid subscription, only 1 predefined message is allowed
    if (!this.hasActiveSubscription()) {
      const quota = this.getChatQuotaStatus(receiverId);
      if (!quota.hasFreeFirstMessageLeft) return null;
      if (!isAllowedPredefinedMessage(text)) return null;
    }

    const { data, error } = await supabase
      .from('chats')
      .insert({
        sender_id: myId,
        receiver_id: receiverId,
        text,
        is_read: false,
      })
      .select()
      .single();

    if (error || !data) return null;

    const msg = mapChatRow(data as ChatRow);
    const existing = this._chats.get(receiverId) ?? [];
    this._chats.set(receiverId, [...existing, msg]);

    return msg;
  }

  async receiveSimulatedReply(
    senderId: string,
    lang: 'es' | 'en' = 'es'
  ): Promise<ChatMessage | null> {
    const myId = this._currentUser?.id;
    if (!myId) return null;

    const target = this.getProfileById(senderId);
    if (!target || target.isIgnored) return null;

    const pool = lang === 'es' ? SIMULATED_REPLIES_ES : SIMULATED_REPLIES_EN;
    const text = pool[Math.floor(Math.random() * pool.length)];

    const { data, error } = await supabase.rpc('send_demo_reply', {
      p_demo_profile_id: senderId,
      p_text: text,
    });

    if (error || !data || !data.id) return null;

    const msg = mapChatRow(data as ChatRow);
    const existing = this._chats.get(senderId) ?? [];
    if (!existing.find((m) => m.id === msg.id)) {
      this._chats.set(senderId, [...existing, msg]);
    }
    return msg;
  }

  async revealInstantPhoto(messageId: string): Promise<ChatMessage | null> {
    const { data, error } = await supabase
      .from('chats')
      .update({
        is_revealed: true,
        expires_at: new Date(Date.now() + 30 * 1000).toISOString(),
      })
      .eq('id', messageId)
      .select()
      .single();

    if (error || !data) return null;

    const msg = mapChatRow(data as ChatRow);

    for (const [pid, msgs] of this._chats.entries()) {
      const idx = msgs.findIndex((m) => m.id === messageId);
      if (idx >= 0) {
        const updated = [...msgs];
        updated[idx] = msg;
        this._chats.set(pid, updated);
        break;
      }
    }

    return msg;
  }

  async sendLiveMomentPhoto(
    receiverId: string,
    photoUrl: string,
    source: 'instant' | 'upload' = 'instant',
    lang: 'es' | 'en' = 'es'
  ): Promise<ChatMessage | null> {
    const myId = this._currentUser?.id;
    if (!myId) return null;

    const target = this.getProfileById(receiverId);
    if (target?.isIgnored) return null;

    let uploadedUrl = photoUrl;
    if (photoUrl.startsWith('data:')) {
      const bucket = source === 'instant' ? 'live-moments' : 'profile-photos';
      const url = await uploadPhoto(bucket, myId, photoUrl, `moment_${Date.now()}.jpg`);
      if (url) uploadedUrl = url;
    }

    const isInstant = source === 'instant';
    const expiresAt = isInstant ? new Date(Date.now() + 30 * 1000).toISOString() : null;
    const caption = isInstant
      ? lang === 'es'
        ? '📸 Foto instantánea verificada (visible 30 segundos)'
        : '📸 Verified instant photo (visible for 30 seconds)'
      : lang === 'es'
      ? '🖼️ Foto subida desde archivo (sin verificación en vivo)'
      : '🖼️ Uploaded gallery photo (not live-verified)';

    const { data, error } = await supabase
      .from('chats')
      .insert({
        sender_id: myId,
        receiver_id: receiverId,
        text: caption,
        photo_url: uploadedUrl,
        is_live_moment_photo: isInstant,
        photo_source: source,
        visible_duration_sec: isInstant ? 30 : null,
        expires_at: expiresAt,
        is_revealed: true,
        is_read: false,
      })
      .select()
      .single();

    if (error || !data) return null;

    const msg = mapChatRow(data as ChatRow);
    const existing = this._chats.get(receiverId) ?? [];
    this._chats.set(receiverId, [...existing, msg]);
    return msg;
  }

  // ── IGNORE ──────────────────────────────────────────────────────────────────

  async ignoreProfile(
    profileId: string,
    reason: IgnoreReasonKey,
    note?: string
  ): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    const nowIso = new Date().toISOString();
    await supabase.from('ignored_profiles').upsert({
      user_id: userId,
      ignored_user_id: profileId,
      reason_key: reason,
      reason_note: note ?? null,
    });

    this._ignoredMeta.set(profileId, {
      reasonKey: reason,
      reasonNote: note,
      ignoredAt: nowIso,
    });
    const profile = this._profiles.find((p) => p.id === profileId);
    if (profile) {
      profile.isIgnored = true;
      profile.ignoreReasonKey = reason;
      profile.ignoreReasonNote = note;
      profile.ignoredAt = nowIso;
    }
  }

  async unignoreProfile(profileId: string): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    await supabase
      .from('ignored_profiles')
      .delete()
      .eq('user_id', userId)
      .eq('ignored_user_id', profileId);

    this._ignoredMeta.delete(profileId);
    const profile = this._profiles.find((p) => p.id === profileId);
    if (profile) {
      profile.isIgnored = false;
      profile.ignoreReasonKey = undefined;
      profile.ignoreReasonNote = undefined;
      profile.ignoredAt = undefined;
    }
  }

  getIgnoredProfiles(): DatingProfile[] {
    return this._profiles.filter((p) => p.isIgnored);
  }

  async loadIgnoredProfiles(): Promise<DatingProfile[]> {
    const userId = this._currentUser?.id;
    if (!userId) return [];

    const { data } = await supabase
      .from('ignored_profiles')
      .select('ignored_user_id, reason_key, reason_note, created_at')
      .eq('user_id', userId);

    if (!data) return [];

    this._ignoredMeta.clear();
    for (const r of data as IgnoredRow[]) {
      this._ignoredMeta.set(r.ignored_user_id, {
        reasonKey: (r.reason_key as IgnoreReasonKey) ?? 'other',
        reasonNote: r.reason_note ?? undefined,
        ignoredAt: r.created_at,
      });
    }

    this._profiles.forEach((p) => {
      const meta = this._ignoredMeta.get(p.id);
      p.isIgnored = Boolean(meta);
      p.ignoreReasonKey = meta?.reasonKey;
      p.ignoreReasonNote = meta?.reasonNote;
      p.ignoredAt = meta?.ignoredAt;
    });

    return this._profiles.filter((p) => p.isIgnored);
  }

  // ── ALARMS ──────────────────────────────────────────────────────────────────

  getAlarmPreferences(): AlarmPreferences {
    return this._alarmPrefs;
  }

  async updateAlarmPreferences(prefs: AlarmPreferences): Promise<void> {
    this._alarmPrefs = prefs;
    const userId = this._currentUser?.id;
    if (!userId) return;

    await supabase
      .from('profiles')
      .update({ alarm_preferences: prefs })
      .eq('id', userId);

    if (this._currentUser) {
      this._currentUser = { ...this._currentUser, alarms: prefs };
    }
  }

  getAlarmEvents(): AlarmEvent[] {
    return this._alarmEvents;
  }

  getUnreadAlarmCount(): number {
    return this._alarmEvents.filter((e) => !e.isRead).length;
  }

  async addAlarmEvent(
    type: AlarmEvent['type'],
    profileId: string,
    customMessage?: string
  ): Promise<AlarmEvent | null> {
    const userId = this._currentUser?.id;
    if (!userId) return null;

    const profile = this.getProfileById(profileId);
    if (!profile) return null;

    const defaultMessages: Record<AlarmEvent['type'], string> = {
      nearby: `${profile.name} está cerca de ti (${profile.distanceText})`,
      online: `${profile.name} se acaba de conectar`,
      message: `${profile.name} te envió un mensaje`,
    };

    const message = customMessage ?? defaultMessages[type];

    const { data } = await supabase
      .from('alarm_events')
      .insert({
        user_id: userId,
        type,
        profile_id: profileId,
        profile_name: profile.name,
        profile_avatar: profile.avatar,
        message,
        is_read: false,
      })
      .select()
      .single();

    if (data) {
      const evt = mapAlarmEventRow(data as AlarmEventRow);
      this._alarmEvents = [evt, ...this._alarmEvents];
      return evt;
    }
    return null;
  }

  async markAlarmsRead(): Promise<void> {
    const userId = this._currentUser?.id;
    if (!userId) return;

    await supabase
      .from('alarm_events')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    this._alarmEvents = this._alarmEvents.map((e) => ({ ...e, isRead: true }));
  }

  // ── REALTIME ─────────────────────────────────────────────────────────────────

  subscribeToChat(
    profileId: string,
    onMessage: (msg: ChatMessage) => void
  ): () => void {
    const myId = this._currentUser?.id;
    if (!myId) return () => {};

    const channel = supabase
      .channel(`chat:${[myId, profileId].sort().join('-')}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chats',
          filter: `receiver_id=eq.${myId}`,
        },
        (payload) => {
          const row = payload.new as ChatRow;
          if (row.sender_id === profileId) {
            const msg = mapChatRow(row);
            const existing = this._chats.get(profileId) ?? [];
            if (!existing.find((m) => m.id === msg.id)) {
              this._chats.set(profileId, [...existing, msg]);
              onMessage(msg);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chats',
          filter: `sender_id=eq.${myId}`,
        },
        (payload) => {
          const row = payload.new as ChatRow;
          if (row.receiver_id === profileId) {
            const msg = mapChatRow(row);
            const existing = this._chats.get(profileId) ?? [];
            const idx = existing.findIndex((m) => m.id === msg.id);
            if (idx >= 0) {
              const updated = [...existing];
              updated[idx] = msg;
              this._chats.set(profileId, updated);
              onMessage(msg);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  subscribeToIncomingChats(onMessage: (msg: ChatMessage) => void): () => void {
    const myId = this._currentUser?.id;
    if (!myId) return () => {};

    const channel = supabase
      .channel(`incoming:${myId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chats',
          filter: `receiver_id=eq.${myId}`,
        },
        (payload) => {
          const row = payload.new as ChatRow;
          const msg = mapChatRow(row);
          const otherId = row.sender_id;
          const existing = this._chats.get(otherId) ?? [];
          if (!existing.find((m) => m.id === msg.id)) {
            this._chats.set(otherId, [...existing, msg]);
            onMessage(msg);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  subscribeToPresence(
    onPresenceChange: (profileId: string, isOnline: boolean) => void
  ): () => void {
    const channel = supabase
      .channel('profiles:online')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: 'is_ghost_mode=eq.false',
        },
        (payload) => {
          const updated = payload.new as { id: string; is_online: boolean };
          const profile = this._profiles.find((p) => p.id === updated.id);
          if (profile) {
            profile.isOnline = updated.is_online;
            onPresenceChange(updated.id, updated.is_online);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  // ── ADMIN & MODERATION ──────────────────────────────────────────────────────

  async adminGetOverview(): Promise<AdminOverview | null> {
    const { data, error } = await supabase.rpc('admin_get_overview');
    if (error || !data) return null;
    return data as AdminOverview;
  }

  async adminListUsers(): Promise<AdminUserItem[]> {
    const { data, error } = await supabase.rpc('admin_list_users');
    if (error || !data) return [];
    return data as AdminUserItem[];
  }

  async adminListTransactions(): Promise<AdminTransactionItem[]> {
    const { data, error } = await supabase.rpc('admin_list_transactions');
    if (error || !data) return [];
    return data as AdminTransactionItem[];
  }

  async adminSetUserVerified(userId: string, verified: boolean): Promise<boolean> {
    const { error } = await supabase.rpc('admin_set_user_verified', {
      p_target_user_id: userId,
      p_verified: verified,
    });
    return !error;
  }

  async adminSetUserBanned(
    userId: string,
    banned: boolean,
    reason?: string
  ): Promise<boolean> {
    const { error } = await supabase.rpc('admin_set_user_banned', {
      p_target_user_id: userId,
      p_banned: banned,
      p_reason: reason ?? null,
    });
    return !error;
  }

  async adminSetSubscription(
    userId: string,
    active: boolean,
    planId: SubscriptionPlanId = 'monthly'
  ): Promise<boolean> {
    const { error } = await supabase.rpc('admin_set_subscription', {
      p_target_user_id: userId,
      p_active: active,
      p_plan_id: planId,
    });
    return !error;
  }

  async adminApproveTransaction(txId: string): Promise<boolean> {
    const { error } = await supabase.rpc('admin_approve_transaction', {
      p_tx_id: txId,
    });
    return !error;
  }

  // ── RESET / MISC ─────────────────────────────────────────────────────────────

  async resetDefaults(): Promise<void> {
    const userId = this._currentUser?.id;
    if (userId) await this._loadUserData(userId);
  }

  isInitialized(): boolean {
    return this._initialized;
  }
}

export const datingBackend = new SupabaseBackendService();
export { calculateAge as calculateAgeFromBirthDate_v2 };
