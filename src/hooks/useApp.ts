import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { datingBackend } from '../services/supabaseBackend';
import {
  AlarmEvent,
  AlarmPreferences,
  DatingProfile,
  IgnoreReasonKey,
  Language,
  RadarFilters,
  UserAuth,
} from '../types';

interface UseAppState {
  // Auth
  isLoading: boolean;
  currentUser: UserAuth | null;
  isAuthenticated: boolean;

  // Data
  profiles: DatingProfile[];
  radarProfiles: DatingProfile[];
  filters: RadarFilters;
  hasPaidSubscription: boolean;
  alarmPrefs: AlarmPreferences;
  alarmEvents: AlarmEvent[];
  unreadAlarmsCount: number;

  // Actions - Auth
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  registerWithPassword: (
    username: string,
    email: string,
    password: string,
    birthDate: string,
    intentions: import('../types').IntentionType[]
  ) => Promise<{ error: string | null }>;
  completeRegistration: (
    photos: string[],
    selectedIconIndex: number | null
  ) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;

  // Actions - Profile
  updateProfile: (updates: Partial<UserAuth>) => Promise<void>;
  toggleGhostMode: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Actions - Filters
  setFilters: (filters: RadarFilters) => Promise<void>;

  // Actions - Subscription
  subscribe: (
    planId: import('../types').SubscriptionPlanId,
    paymentMethod: import('../types').SubscriptionInfo['paymentMethod'],
    currency: import('../types').CurrencyCode
  ) => Promise<void>;
  cancelSubscription: () => Promise<void>;

  // Actions - Chat
  loadChat: (profileId: string) => Promise<import('../types').ChatMessage[]>;
  sendMessage: (receiverId: string, text: string) => Promise<import('../types').ChatMessage | null>;
  sendLiveMomentPhoto: (
    receiverId: string,
    photoUrl: string,
    source: 'instant' | 'upload',
    lang: Language
  ) => Promise<import('../types').ChatMessage | null>;
  revealInstantPhoto: (messageId: string) => Promise<import('../types').ChatMessage | null>;
  subscribeToChat: (profileId: string, onMessage: (msg: import('../types').ChatMessage) => void) => () => void;

  // Actions - Ignore
  ignoreProfile: (profileId: string, reason: IgnoreReasonKey, note?: string) => Promise<void>;
  unignoreProfile: (profileId: string) => Promise<void>;
  loadIgnoredProfiles: () => Promise<DatingProfile[]>;

  // Actions - Alarms
  updateAlarmPreferences: (prefs: AlarmPreferences) => Promise<void>;
  addAlarmEvent: (type: AlarmEvent['type'], profileId: string) => Promise<void>;
  markAlarmsRead: () => Promise<void>;
}

export function useApp(): UseAppState {
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserAuth | null>(null);
  const [profiles, setProfiles] = useState<DatingProfile[]>([]);
  const [filters, setFiltersState] = useState<RadarFilters>(datingBackend.getFilters());
  const [alarmPrefs, setAlarmPrefsState] = useState<AlarmPreferences>(datingBackend.getAlarmPreferences());
  const [alarmEvents, setAlarmEventsState] = useState<AlarmEvent[]>([]);
  const [tick, setTick] = useState(0); // force re-render trigger
  const initRef = useRef(false);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // ── Initialize ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const init = async () => {
      try {
        await datingBackend.initialize();
        const user = datingBackend.getCurrentUser();
        setCurrentUser(user);
        if (user) {
          setProfiles(datingBackend.getProfiles());
          setFiltersState(datingBackend.getFilters());
          setAlarmPrefsState(datingBackend.getAlarmPreferences());
          setAlarmEventsState(datingBackend.getAlarmEvents());
        }
      } catch (err) {
        console.error('Backend init error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    init();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        await datingBackend.initialize();
        setCurrentUser(datingBackend.getCurrentUser());
        setProfiles(datingBackend.getProfiles());
        setFiltersState(datingBackend.getFilters());
        setAlarmPrefsState(datingBackend.getAlarmPreferences());
        setAlarmEventsState(datingBackend.getAlarmEvents());
        setIsLoading(false);
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setProfiles([]);
        setAlarmEventsState([]);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // ── Derived state ─────────────────────────────────────────────────────────

  const radarProfiles = datingBackend.getFilteredRadarProfiles();
  const hasPaidSubscription = datingBackend.hasActiveSubscription();
  const unreadAlarmsCount = alarmEvents.filter((e) => !e.isRead).length;

  // ── Auth actions ─────────────────────────────────────────────────────────

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    const result = await datingBackend.login(email, password);
    if (!result.error) {
      setCurrentUser(datingBackend.getCurrentUser());
      setProfiles(datingBackend.getProfiles());
      setFiltersState(datingBackend.getFilters());
      setAlarmPrefsState(datingBackend.getAlarmPreferences());
      setAlarmEventsState(datingBackend.getAlarmEvents());
    }
    setIsLoading(false);
    return result;
  }, []);

  const registerWithPassword = useCallback(async (
    username: string,
    email: string,
    password: string,
    birthDate: string,
    intentions: import('../types').IntentionType[]
  ) => {
    return datingBackend.startRegistrationWithPassword(username, email, password, birthDate, intentions);
  }, []);

  const completeRegistration = useCallback(async (
    photos: string[],
    selectedIconIndex: number | null
  ) => {
    const result = await datingBackend.completeRegistration(photos, selectedIconIndex);
    if (!result.error) {
      setCurrentUser(datingBackend.getCurrentUser());
      setProfiles(datingBackend.getProfiles());
    }
    return result;
  }, []);

  const logout = useCallback(async () => {
    await datingBackend.logout();
    setCurrentUser(null);
    setProfiles([]);
    setAlarmEventsState([]);
  }, []);

  // ── Profile actions ───────────────────────────────────────────────────────

  const updateProfile = useCallback(async (updates: Partial<UserAuth>) => {
    await datingBackend.updateProfile(updates);
    setCurrentUser(datingBackend.getCurrentUser());
    refresh();
  }, [refresh]);

  const toggleGhostMode = useCallback(async () => {
    await datingBackend.toggleGhostMode();
    setCurrentUser(datingBackend.getCurrentUser());
    refresh();
  }, [refresh]);

  const refreshData = useCallback(async () => {
    await datingBackend.refreshProfiles();
    setProfiles(datingBackend.getProfiles());
    setCurrentUser(datingBackend.getCurrentUser());
    setAlarmEventsState(datingBackend.getAlarmEvents());
    refresh();
  }, [refresh]);

  // ── Filter actions ────────────────────────────────────────────────────────

  const setFilters = useCallback(async (f: RadarFilters) => {
    await datingBackend.setFilters(f);
    setFiltersState({ ...f });
    refresh();
  }, [refresh]);

  // ── Subscription actions ──────────────────────────────────────────────────

  const subscribe = useCallback(async (
    planId: import('../types').SubscriptionPlanId,
    paymentMethod: import('../types').SubscriptionInfo['paymentMethod'],
    currency: import('../types').CurrencyCode
  ) => {
    await datingBackend.subscribe(planId, paymentMethod, currency);
    setCurrentUser(datingBackend.getCurrentUser());
    refresh();
  }, [refresh]);

  const cancelSubscription = useCallback(async () => {
    await datingBackend.cancelSubscription();
    setCurrentUser(datingBackend.getCurrentUser());
    refresh();
  }, [refresh]);

  // ── Chat actions ──────────────────────────────────────────────────────────

  const loadChat = useCallback(async (profileId: string) => {
    return datingBackend.loadChat(profileId);
  }, []);

  const sendMessage = useCallback(async (receiverId: string, text: string) => {
    return datingBackend.sendMessage(receiverId, text);
  }, []);

  const sendLiveMomentPhoto = useCallback(async (
    receiverId: string,
    photoUrl: string,
    source: 'instant' | 'upload',
    lang: Language
  ) => {
    return datingBackend.sendLiveMomentPhoto(receiverId, photoUrl, source, lang);
  }, []);

  const revealInstantPhoto = useCallback(async (messageId: string) => {
    return datingBackend.revealInstantPhoto(messageId);
  }, []);

  const subscribeToChat = useCallback((
    profileId: string,
    onMessage: (msg: import('../types').ChatMessage) => void
  ) => {
    return datingBackend.subscribeToChat(profileId, onMessage);
  }, []);

  // ── Ignore actions ────────────────────────────────────────────────────────

  const ignoreProfile = useCallback(async (
    profileId: string,
    reason: IgnoreReasonKey,
    note?: string
  ) => {
    await datingBackend.ignoreProfile(profileId, reason, note);
    setProfiles([...datingBackend.getProfiles()]);
    refresh();
  }, [refresh]);

  const unignoreProfile = useCallback(async (profileId: string) => {
    await datingBackend.unignoreProfile(profileId);
    setProfiles([...datingBackend.getProfiles()]);
    refresh();
  }, [refresh]);

  const loadIgnoredProfiles = useCallback(async () => {
    return datingBackend.loadIgnoredProfiles();
  }, []);

  // ── Alarm actions ─────────────────────────────────────────────────────────

  const updateAlarmPreferences = useCallback(async (prefs: AlarmPreferences) => {
    await datingBackend.updateAlarmPreferences(prefs);
    setAlarmPrefsState({ ...prefs });
    setCurrentUser(datingBackend.getCurrentUser());
  }, []);

  const addAlarmEvent = useCallback(async (type: AlarmEvent['type'], profileId: string) => {
    await datingBackend.addAlarmEvent(type, profileId);
    setAlarmEventsState([...datingBackend.getAlarmEvents()]);
  }, []);

  const markAlarmsRead = useCallback(async () => {
    await datingBackend.markAlarmsRead();
    setAlarmEventsState([...datingBackend.getAlarmEvents()]);
  }, []);

  return {
    isLoading,
    currentUser,
    isAuthenticated: !!currentUser,
    profiles,
    radarProfiles,
    filters,
    hasPaidSubscription,
    alarmPrefs,
    alarmEvents,
    unreadAlarmsCount,
    login,
    registerWithPassword,
    completeRegistration,
    logout,
    updateProfile,
    toggleGhostMode,
    refreshData,
    setFilters,
    subscribe,
    cancelSubscription,
    loadChat,
    sendMessage,
    sendLiveMomentPhoto,
    revealInstantPhoto,
    subscribeToChat,
    ignoreProfile,
    unignoreProfile,
    loadIgnoredProfiles,
    updateAlarmPreferences,
    addAlarmEvent,
    markAlarmsRead,
  };
}
