import React, { useState, useEffect, useCallback } from 'react';
import {
  AlarmPreferences,
  DatingProfile,
  GpsStatus,
  IgnoreReasonKey,
  Language,
  RadarFilters,
  TabKey,
  Theme,
} from './types';
import { datingBackend } from './services/supabaseBackend';
import { supabase } from './lib/supabase';
import { translations } from './i18n/translations';
import { playAlarmChime } from './utils/alarmAudio';
import { AuthView } from './components/AuthView';
import { RadarView } from './components/RadarView';
import { GridView } from './components/GridView';
import { FiltersView } from './components/FiltersView';
import { DatingBottomNav } from './components/DatingBottomNav';
import { OnlineListView } from './components/OnlineListView';
import { ChatsListView } from './components/ChatsListView';
import { DatingChatView } from './components/DatingChatView';
import { SubscriptionView } from './components/SubscriptionView';
import { LivePhotoModal } from './components/LivePhotoModal';
import { DatingIgnoreModal } from './components/DatingIgnoreModal';
import { IgnoredListView } from './components/IgnoredListView';
import { ProfileView } from './components/ProfileView';
import { MobileUpgradePromptModal } from './components/MobileUpgradePromptModal';
import { AlarmsModal } from './components/AlarmsModal';
import { ToastNotification } from './components/ToastNotification';
import { DeviceFrameWrapper } from './components/DeviceFrameWrapper';
import { AdminDashboardView } from './components/AdminDashboardView';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center gap-4">
      <div className="w-12 h-12 rounded-full border-4 border-rose-500/30 border-t-rose-500 animate-spin" />
      <p className="text-slate-400 text-sm font-medium">Conectando...</p>
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('cercanias_lang');
    return saved === 'en' ? 'en' : 'es';
  });

  const [theme, setTheme] = useState<Theme>('dark');
  const [activeTab, setActiveTab] = useState<TabKey>('radar');
  const [viewMode, setViewMode] = useState<'radar' | 'grid'>('radar');
  const [isMobileSimulator, setIsMobileSimulator] = useState<boolean>(true);
  const [isAppLoading, setIsAppLoading] = useState(true);

  const [currentUser, setCurrentUser] = useState(() => datingBackend.getCurrentUser());
  const [profiles, setProfiles] = useState<DatingProfile[]>([]);
  const [radarProfiles, setRadarProfiles] = useState<DatingProfile[]>([]);
  const [filters, setFiltersState] = useState<RadarFilters>(datingBackend.getFilters());
  const [hasPaidSubscription, setHasPaidSubscription] = useState<boolean>(false);
  const [selectedProfile, setSelectedProfile] = useState<DatingProfile | null>(null);
  const [unreadChatsCount, setUnreadChatsCount] = useState<number>(0);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>(() => datingBackend.getGpsStatus());

  // Navigation state
  const [activeChatProfile, setActiveChatProfile] = useState<DatingProfile | null>(null);
  const [isIgnoredListOpen, setIsIgnoredListOpen] = useState(false);
  const [isWebPortalOpen, setIsWebPortalOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  // Mobile Prompt
  const [isMobilePromptOpen, setIsMobilePromptOpen] = useState(false);
  const [mobilePromptTrigger, setMobilePromptTrigger] = useState<
    'chat' | 'photo' | 'alarms' | 'account'
  >('chat');
  const [mobilePromptProfile, setMobilePromptProfile] = useState<DatingProfile | null>(null);

  // Alarms state (Premium)
  const [isAlarmsModalOpen, setIsAlarmsModalOpen] = useState(false);
  const [alarmPrefs, setAlarmPrefs] = useState<AlarmPreferences>(
    datingBackend.getAlarmPreferences()
  );
  const [alarmEvents, setAlarmEvents] = useState(() => datingBackend.getAlarmEvents());
  const [unreadAlarmsCount, setUnreadAlarmsCount] = useState<number>(0);

  // Live photo & Ignore Modals
  const [isLivePhotoOpen, setIsLivePhotoOpen] = useState(false);
  const [livePhotoTarget, setLivePhotoTarget] = useState<DatingProfile | null>(null);
  const [isIgnoreModalOpen, setIsIgnoreModalOpen] = useState(false);
  const [ignoreTarget, setIgnoreTarget] = useState<DatingProfile | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'alert'>('success');

  const t = translations[lang];

  const showToast = useCallback((message: string, type: 'success' | 'alert' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setTimeout(() => {
      setToastMessage((curr) => (curr === message ? null : curr));
    }, 3500);
  }, []);

  const syncState = useCallback(() => {
    const user = datingBackend.getCurrentUser();
    const all = datingBackend.getProfiles();
    const filtered = datingBackend.getFilteredRadarProfiles();
    setCurrentUser(user);
    setProfiles(all);
    setRadarProfiles(filtered);
    setFiltersState(datingBackend.getFilters());
    setHasPaidSubscription(datingBackend.hasActiveSubscription());
    setAlarmPrefs(datingBackend.getAlarmPreferences());
    setAlarmEvents(datingBackend.getAlarmEvents());
    setUnreadAlarmsCount(datingBackend.getUnreadAlarmCount());
    setUnreadChatsCount(datingBackend.getUnreadChatsCount());
    setGpsStatus(datingBackend.getGpsStatus());
    setSelectedProfile((prev) =>
      prev ? filtered.find((p) => p.id === prev.id) || filtered[0] || null : filtered[0] || null
    );
    setActiveChatProfile((prev) => (prev ? all.find((p) => p.id === prev.id) || null : null));
  }, []);

  const refreshData = useCallback(async () => {
    await datingBackend.refreshProfiles();
    syncState();
  }, [syncState]);

  useEffect(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('cercanias_lang', lang);
  }, [lang]);

  // Init Supabase session + Auth listener
  useEffect(() => {
    const init = async () => {
      try {
        await datingBackend.initialize();
        syncState();
      } catch (err) {
        console.error('Init error:', err);
      } finally {
        setIsAppLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        if (typeof window !== 'undefined' && sessionStorage.getItem('reg_in_progress') === '1') {
          return;
        }
        await datingBackend.initialize();
        syncState();
        setIsAppLoading(false);
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setProfiles([]);
        setRadarProfiles([]);
        setUnreadChatsCount(0);
        setIsAppLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [syncState]);

  // Sync real GPS location when authenticated
  const handleRequestGps = useCallback(async () => {
    setGpsStatus('requesting');
    const nextStatus = await datingBackend.syncMyLocation();
    setGpsStatus(nextStatus);
    syncState();
    if (nextStatus === 'active') {
      showToast(
        lang === 'es'
          ? '📍 GPS real activado: distancias actualizadas.'
          : '📍 Real GPS active: distances updated.',
        'success'
      );
    } else if (nextStatus === 'denied') {
      showToast(
        lang === 'es'
          ? 'Permiso de ubicación denegado. Usando radar aproximado.'
          : 'Location permission denied. Using approximate radar.',
        'alert'
      );
    }
  }, [lang, syncState, showToast]);

  useEffect(() => {
    if (!currentUser?.id) return;
    datingBackend.syncMyLocation().then((status) => {
      setGpsStatus(status);
      syncState();
    });
  }, [currentUser?.id, syncState]);

  // Handle MercadoPago Checkout redirect return params (?mp_status=...)
  useEffect(() => {
    if (!currentUser?.id || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const mpStatus = params.get('mp_status');
    if (!mpStatus) return;

    const plan = (params.get('plan') || 'annual') as 'monthly' | 'semiannual' | 'annual';
    const currency = (params.get('currency') || 'ARS') as import('./types').CurrencyCode;
    const extRef = params.get('ext_ref') || `mp_return_${Date.now()}`;
    const paymentId = params.get('payment_id') || params.get('collection_id') || undefined;

    window.history.replaceState({}, document.title, window.location.pathname);

    if (mpStatus === 'approved') {
      datingBackend
        .recordPaymentTransaction({
          provider: 'mercadopago',
          paymentMethod: 'mercadopago',
          planId: plan,
          currencyCode: currency,
          externalReference: extRef,
          providerPaymentId: paymentId,
          status: 'approved',
          isSimulated: false,
          statusDetail: 'accredited',
        })
        .then(() => {
          syncState();
          showToast(t.subscription.subscribedSuccess, 'success');
        });
    } else if (mpStatus === 'pending') {
      datingBackend
        .recordPaymentTransaction({
          provider: 'mercadopago',
          paymentMethod: 'mercadopago',
          planId: plan,
          currencyCode: currency,
          externalReference: extRef,
          providerPaymentId: paymentId,
          status: 'pending',
          isSimulated: false,
          statusDetail: 'pending_waiting_payment',
        })
        .then(() => {
          syncState();
          showToast(
            lang === 'es'
              ? 'Tu pago en MercadoPago quedó pendiente de acreditación.'
              : 'Your MercadoPago payment is pending.',
            'alert'
          );
        });
    } else {
      showToast(
        lang === 'es'
          ? 'El pago en MercadoPago no se completó.'
          : 'MercadoPago payment was not completed.',
        'alert'
      );
    }
  }, [currentUser?.id, lang, syncState, showToast, t.subscription.subscribedSuccess]);

  // Global Realtime: incoming messages & profile presence
  useEffect(() => {
    if (!currentUser?.id) return;

    const unsubPresence = datingBackend.subscribeToPresence(() => {
      syncState();
    });

    const unsubIncoming = datingBackend.subscribeToIncomingChats(async (msg) => {
      const sender = datingBackend.getProfileById(msg.senderId);
      if (activeChatProfile?.id === msg.senderId) {
        await datingBackend.loadChat(msg.senderId);
      } else if (hasPaidSubscription && alarmPrefs.enabled && alarmPrefs.newMessageAlert && sender) {
        await datingBackend.addAlarmEvent('message', sender.id);
        if (alarmPrefs.soundEnabled) playAlarmChime('message');
        showToast(
          `🔔 ${lang === 'es' ? `Nuevo mensaje de ${sender.name}` : `New message from ${sender.name}`}`,
          'success'
        );
      }
      syncState();
    });

    return () => {
      unsubPresence();
      unsubIncoming();
    };
  }, [
    currentUser?.id,
    activeChatProfile?.id,
    hasPaidSubscription,
    alarmPrefs.enabled,
    alarmPrefs.newMessageAlert,
    alarmPrefs.soundEnabled,
    lang,
    syncState,
    showToast,
  ]);

  // Active 1-on-1 Realtime chat subscription
  useEffect(() => {
    if (!activeChatProfile?.id) return;
    const unsub = datingBackend.subscribeToChat(activeChatProfile.id, () => {
      syncState();
    });
    return unsub;
  }, [activeChatProfile?.id, syncState]);

  // Background alarm watcher (Premium)
  useEffect(() => {
    if (!currentUser || !hasPaidSubscription || !alarmPrefs.enabled) return;
    if (!alarmPrefs.newNearbyAlert && !alarmPrefs.newOnlineAlert) return;

    const interval = setInterval(async () => {
      const types: ('nearby' | 'online')[] = [];
      if (alarmPrefs.newNearbyAlert) types.push('nearby');
      if (alarmPrefs.newOnlineAlert) types.push('online');
      if (types.length === 0) return;

      const pickedType = types[Math.floor(Math.random() * types.length)];
      const available = radarProfiles.filter((p) => !p.isIgnored);
      if (!available.length) return;

      const target = available[Math.floor(Math.random() * available.length)];
      await datingBackend.addAlarmEvent(pickedType, target.id);

      if (alarmPrefs.soundEnabled) playAlarmChime(pickedType);
      syncState();
      showToast(
        `🔔 ${
          pickedType === 'nearby'
            ? `${target.name} está cerca`
            : `${target.name} se conectó`
        }`,
        'success'
      );
    }, 28000);

    return () => clearInterval(interval);
  }, [currentUser, hasPaidSubscription, alarmPrefs, radarProfiles, syncState, showToast]);

  // Auth handlers
  const handleSuccessAuth = async () => {
    await datingBackend.initialize();
    syncState();
    showToast(t.auth.verificationSuccess, 'success');
  };

  const handleLogout = async () => {
    await datingBackend.logout();
    setCurrentUser(null);
    setActiveChatProfile(null);
    setIsWebPortalOpen(false);
    setIsAdminOpen(false);
    showToast(lang === 'es' ? 'Sesión cerrada.' : 'Logged out.');
  };

  // Filter handlers
  const handleSaveFilters = async (newFilters: RadarFilters) => {
    await datingBackend.setFilters(newFilters);
    await datingBackend.refreshProfiles();
    syncState();
    showToast(lang === 'es' ? 'Filtros aplicados al radar.' : 'Filters applied to radar.');
  };

  // Ignore handlers
  const handleIgnore = async (profileId: string, reasonKey: IgnoreReasonKey, note?: string) => {
    await datingBackend.ignoreProfile(profileId, reasonKey, note);
    syncState();
    showToast(t.ignoreSystem.ignoredSuccess, 'alert');
  };

  const handleUnignore = async (profileId: string) => {
    await datingBackend.unignoreProfile(profileId);
    syncState();
    showToast(t.ignoreSystem.unignoredSuccess, 'success');
  };

  // Upgrade prompt
  const openMobileUpgradePrompt = (
    trigger: 'chat' | 'photo' | 'alarms' | 'account',
    profile: DatingProfile | null = null
  ) => {
    setMobilePromptTrigger(trigger);
    setMobilePromptProfile(profile);
    setIsMobilePromptOpen(true);
  };

  // Alarms handlers
  const handleOpenAlarms = async () => {
    await datingBackend.markAlarmsRead();
    syncState();
    setIsAlarmsModalOpen(true);
  };

  const handleUpdateAlarms = async (partial: Partial<AlarmPreferences>) => {
    if (!hasPaidSubscription) {
      setIsAlarmsModalOpen(false);
      openMobileUpgradePrompt('alarms');
      return;
    }
    const updated = { ...alarmPrefs, ...partial };
    await datingBackend.updateAlarmPreferences(updated);
    syncState();
  };

  const handleTriggerTestAlarm = async (type: 'nearby' | 'online' | 'message') => {
    if (!hasPaidSubscription) {
      setIsAlarmsModalOpen(false);
      openMobileUpgradePrompt('alarms');
      return;
    }

    const target = radarProfiles.find((p) => !p.isIgnored) || radarProfiles[0];
    if (!target) return;

    if (type === 'message') {
      await datingBackend.receiveSimulatedReply(target.id, lang);
    }
    await datingBackend.addAlarmEvent(type, target.id);
    if (alarmPrefs.soundEnabled) playAlarmChime(type);
    syncState();
    showToast(`🔔 Alarma de prueba: ${type}`, 'success');
  };

  // Chat handlers
  const handleOpenChat = async (profile: DatingProfile) => {
    setActiveChatProfile(profile);
    await datingBackend.loadChat(profile.id);
    syncState();
  };

  const handleSendMessage = async (receiverId: string, text: string) => {
    const quotaBefore = datingBackend.getChatQuotaStatus(receiverId);
    await datingBackend.sendMessage(receiverId, text);
    syncState();

    if (!hasPaidSubscription && quotaBefore.hasFreeFirstMessageLeft) {
      showToast(
        lang === 'es'
          ? 'Primer mensaje enviado gratis.'
          : 'Free 1st message sent.',
        'success'
      );
      setTimeout(async () => {
        const reply = await datingBackend.receiveSimulatedReply(receiverId, lang);
        if (reply) {
          const sender = datingBackend.getProfileById(receiverId);
          showToast(
            lang === 'es'
              ? `¡${sender?.name || 'Alguien'} respondió tu primer mensaje!`
              : `${sender?.name || 'Someone'} replied to your first message!`,
            'success'
          );
          syncState();
        }
      }, 1200);
    } else if (hasPaidSubscription && alarmPrefs.enabled && alarmPrefs.newMessageAlert) {
      setTimeout(async () => {
        const reply = await datingBackend.receiveSimulatedReply(receiverId, lang);
        if (reply) {
          const sender = datingBackend.getProfileById(receiverId);
          if (sender) {
            await datingBackend.addAlarmEvent('message', sender.id);
            if (alarmPrefs.soundEnabled) playAlarmChime('message');
            syncState();
            showToast(
              `🔔 ${lang === 'es' ? `Nuevo mensaje de ${sender.name}` : `New message from ${sender.name}`}`,
              'success'
            );
          }
        }
      }, 1400);
    }
  };

  const handleOpenLivePhoto = (profile: DatingProfile) => {
    if (!hasPaidSubscription) {
      openMobileUpgradePrompt('photo', profile);
      return;
    }
    setLivePhotoTarget(profile);
    setIsLivePhotoOpen(true);
  };

  const handleSendLivePhoto = async (
    receiverId: string,
    photoUrl: string,
    source: 'instant' | 'upload' = 'instant'
  ) => {
    await datingBackend.sendLiveMomentPhoto(receiverId, photoUrl, source, lang);
    syncState();
    showToast(
      source === 'instant' ? t.livePhotoModal.sentInstantSuccess : t.livePhotoModal.sentSuccess,
      'success'
    );
  };

  const handleRevealInstantPhoto = async (messageId: string) => {
    await datingBackend.revealInstantPhoto(messageId);
    syncState();
  };

  // Subscription handlers
  const handleSuccessSubscribe = async () => {
    await refreshData();
    setIsWebPortalOpen(false);
    showToast(t.subscription.subscribedSuccess, 'success');
  };

  // Ghost mode
  const handleToggleGhostMode = async () => {
    await datingBackend.toggleGhostMode();
    syncState();
    const isNowGhost = datingBackend.getCurrentUser()?.isGhostMode;
    showToast(
      isNowGhost
        ? lang === 'es'
          ? 'Modo Fantasma activado: estás invisible en el radar.'
          : 'Ghost mode active.'
        : lang === 'es'
        ? 'Modo Visible activado: personas cercanas pueden verte.'
        : 'Visible on radar.',
      isNowGhost ? 'alert' : 'success'
    );
  };

  const handleResetData = async () => {
    await datingBackend.resetDefaults();
    await refreshData();
    showToast(lang === 'es' ? 'Datos actualizados desde el servidor.' : 'Data refreshed from server.');
  };

  const mapIconPhoto =
    currentUser?.selectedIconPhotoIndex !== null &&
    currentUser?.photos &&
    currentUser.photos.length > 0
      ? currentUser.photos[currentUser.selectedIconPhotoIndex ?? 0] ?? null
      : null;

  const ignoredProfiles = profiles.filter((p) => p.isIgnored);

  if (isAppLoading) {
    return <LoadingScreen />;
  }

  if (!currentUser) {
    return (
      <DeviceFrameWrapper
        isMobileSimulator={isMobileSimulator}
        onToggleSimulator={() => setIsMobileSimulator(!isMobileSimulator)}
        lang={lang}
      >
        <AuthView onSuccessAuth={handleSuccessAuth} lang={lang} />
        <ToastNotification
          message={toastMessage}
          type={toastType}
          onClose={() => setToastMessage(null)}
        />
      </DeviceFrameWrapper>
    );
  }

  if (currentUser.isBanned) {
    return (
      <div className="min-h-screen bg-[#070b14] text-white flex items-center justify-center px-6">
        <div className="max-w-sm w-full p-6 rounded-3xl bg-[#0c1322] border border-rose-800/70 text-center space-y-4">
          <h2 className="text-lg font-extrabold text-rose-400">
            {lang === 'es' ? 'Cuenta suspendida' : 'Account suspended'}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {currentUser.banReason ||
              (lang === 'es'
                ? 'Tu cuenta fue suspendida por moderación.'
                : 'Your account has been suspended by moderation.')}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-xs font-bold"
          >
            {lang === 'es' ? 'Cerrar sesión' : 'Log out'}
          </button>
        </div>
      </div>
    );
  }

  if (isAdminOpen && currentUser.isAdmin) {
    return (
      <div className="relative min-h-screen bg-[#070b14] text-white">
        <AdminDashboardView
          onBack={() => {
            setIsAdminOpen(false);
            refreshData();
          }}
          onActionToast={showToast}
          lang={lang}
        />
        <ToastNotification
          message={toastMessage}
          type={toastType}
          onClose={() => setToastMessage(null)}
        />
      </div>
    );
  }

  if (isWebPortalOpen) {
    return (
      <div className="relative min-h-screen bg-[#070b14] text-white">
        <SubscriptionView
          onSuccessSubscribe={handleSuccessSubscribe}
          onBack={() => setIsWebPortalOpen(false)}
          lang={lang}
        />
        <ToastNotification
          message={toastMessage}
          type={toastType}
          onClose={() => setToastMessage(null)}
        />
      </div>
    );
  }

  let content = null;

  if (activeChatProfile) {
    const chatQuota = datingBackend.getChatQuotaStatus(activeChatProfile.id);
    content = (
      <DatingChatView
        profile={activeChatProfile}
        currentUserId={currentUser.id}
        messages={datingBackend.getChat(activeChatProfile.id)}
        onSendMessage={handleSendMessage}
        onOpenLivePhoto={handleOpenLivePhoto}
        onOpenIgnoreModal={(p) => {
          setIgnoreTarget(p);
          setIsIgnoreModalOpen(true);
        }}
        onUnignore={handleUnignore}
        onBack={() => setActiveChatProfile(null)}
        onPromptUpgrade={(trigger, p) => openMobileUpgradePrompt(trigger, p)}
        onRevealInstantPhoto={handleRevealInstantPhoto}
        canSendFreeFirstMessage={chatQuota.hasFreeFirstMessageLeft}
        hasPaidSubscription={hasPaidSubscription}
        lang={lang}
      />
    );
  } else if (isIgnoredListOpen) {
    content = (
      <IgnoredListView
        ignoredProfiles={ignoredProfiles}
        onUnignore={handleUnignore}
        onBack={() => setIsIgnoredListOpen(false)}
        lang={lang}
      />
    );
  } else if (activeTab === 'filters') {
    content = (
      <FiltersView
        initialFilters={filters}
        onSaveFilters={handleSaveFilters}
        onBack={() => setActiveTab('radar')}
        lang={lang}
      />
    );
  } else if (activeTab === 'online') {
    content = (
      <OnlineListView
        profiles={profiles}
        onSelectProfile={setSelectedProfile}
        onOpenChat={handleOpenChat}
        onOpenLivePhoto={handleOpenLivePhoto}
        onOpenIgnoreModal={(p) => {
          setIgnoreTarget(p);
          setIsIgnoreModalOpen(true);
        }}
        lang={lang}
      />
    );
  } else if (activeTab === 'chats') {
    content = (
      <ChatsListView
        profiles={profiles.filter((p) => !p.isIgnored)}
        onOpenChat={handleOpenChat}
        onOpenSubscription={() => openMobileUpgradePrompt('account')}
        hasPaidSubscription={hasPaidSubscription}
        lang={lang}
      />
    );
  } else if (activeTab === 'profile') {
    content = (
      <ProfileView
        isGhostMode={Boolean(currentUser.isGhostMode)}
        onToggleGhostMode={handleToggleGhostMode}
        hasPaidSubscription={hasPaidSubscription}
        onOpenSubscription={() => openMobileUpgradePrompt('account')}
        onOpenIgnoredList={() => setIsIgnoredListOpen(true)}
        onOpenFilters={() => setActiveTab('filters')}
        onOpenAlarms={handleOpenAlarms}
        onOpenAdmin={() => setIsAdminOpen(true)}
        alarms={alarmPrefs}
        onLogout={handleLogout}
        ignoredCount={ignoredProfiles.length}
        theme={theme}
        onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
        lang={lang}
        onToggleLanguage={setLang}
        onResetData={handleResetData}
        onPhotosUpdated={syncState}
      />
    );
  } else if (viewMode === 'grid') {
    content = (
      <GridView
        profiles={radarProfiles}
        filters={filters}
        onSelectProfile={setSelectedProfile}
        onOpenChat={handleOpenChat}
        onOpenLivePhoto={handleOpenLivePhoto}
        onOpenIgnoreModal={(p) => {
          setIgnoreTarget(p);
          setIsIgnoreModalOpen(true);
        }}
        onToggleViewMode={() => setViewMode('radar')}
        onOpenFilters={() => setActiveTab('filters')}
        onOpenSubscription={() => openMobileUpgradePrompt('chat', selectedProfile)}
        hasPaidSubscription={hasPaidSubscription}
        lang={lang}
      />
    );
  } else {
    content = (
      <RadarView
        profiles={radarProfiles}
        filters={filters}
        selectedProfile={selectedProfile}
        mapIconPhoto={mapIconPhoto}
        onSelectProfile={setSelectedProfile}
        onOpenChat={handleOpenChat}
        onOpenLivePhoto={handleOpenLivePhoto}
        onOpenIgnoreModal={(p) => {
          setIgnoreTarget(p);
          setIsIgnoreModalOpen(true);
        }}
        onOpenFilters={() => setActiveTab('filters')}
        onOpenSubscription={() => openMobileUpgradePrompt('chat', selectedProfile)}
        onOpenAlarms={handleOpenAlarms}
        onToggleViewMode={() => setViewMode('grid')}
        isGhostMode={Boolean(currentUser.isGhostMode)}
        onToggleGhostMode={handleToggleGhostMode}
        hasPaidSubscription={hasPaidSubscription}
        alarmsEnabled={alarmPrefs.enabled}
        unreadAlarmsCount={unreadAlarmsCount}
        gpsStatus={gpsStatus}
        onRequestGps={handleRequestGps}
        lang={lang}
      />
    );
  }

  return (
    <DeviceFrameWrapper
      isMobileSimulator={isMobileSimulator}
      onToggleSimulator={() => setIsMobileSimulator(!isMobileSimulator)}
      lang={lang}
    >
      <div className="relative min-h-screen bg-[#070b14] text-white">
        {content}

        {!activeChatProfile && activeTab !== 'filters' && !isIgnoredListOpen && (
          <DatingBottomNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            unreadChatsCount={unreadChatsCount}
            useAnonymousAvatar={
              currentUser.selectedIconPhotoIndex === null || currentUser.photos.length === 0
            }
            hasPaidSubscription={hasPaidSubscription}
            userPhoto={mapIconPhoto}
            lang={lang}
          />
        )}

        <LivePhotoModal
          profile={livePhotoTarget}
          isOpen={isLivePhotoOpen}
          onClose={() => {
            setIsLivePhotoOpen(false);
            setLivePhotoTarget(null);
          }}
          onSendPhoto={handleSendLivePhoto}
          lang={lang}
        />

        <DatingIgnoreModal
          profile={ignoreTarget}
          isOpen={isIgnoreModalOpen}
          onClose={() => {
            setIsIgnoreModalOpen(false);
            setIgnoreTarget(null);
          }}
          onConfirm={handleIgnore}
          lang={lang}
        />

        <AlarmsModal
          isOpen={isAlarmsModalOpen}
          onClose={() => setIsAlarmsModalOpen(false)}
          alarms={alarmPrefs}
          events={alarmEvents}
          hasPaidSubscription={hasPaidSubscription}
          onUpdateAlarms={handleUpdateAlarms}
          onTriggerTestAlarm={handleTriggerTestAlarm}
          onPromptUpgrade={() => {
            setIsAlarmsModalOpen(false);
            openMobileUpgradePrompt('alarms');
          }}
          lang={lang}
        />

        <MobileUpgradePromptModal
          isOpen={isMobilePromptOpen}
          triggerType={mobilePromptTrigger}
          profile={mobilePromptProfile}
          onGoToWebPage={() => {
            setIsMobilePromptOpen(false);
            setIsWebPortalOpen(true);
          }}
          onClose={() => setIsMobilePromptOpen(false)}
          lang={lang}
        />

        <ToastNotification
          message={toastMessage}
          type={toastType}
          onClose={() => setToastMessage(null)}
        />
      </div>
    </DeviceFrameWrapper>
  );
}
