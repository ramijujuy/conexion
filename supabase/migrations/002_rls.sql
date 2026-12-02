-- ============================================================
-- ROW LEVEL SECURITY POLICIES (Idempotent)
-- Run after 001_schema.sql (2/3)
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ignored_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alarm_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.radar_filters ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PROFILES policies
-- ============================================================
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (is_ghost_mode = FALSE OR id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

-- ============================================================
-- SUBSCRIPTIONS policies
-- ============================================================
DROP POLICY IF EXISTS "subscriptions_select_own" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own"
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "subscriptions_update_own" ON public.subscriptions;
CREATE POLICY "subscriptions_update_own"
  ON public.subscriptions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "subscriptions_insert_own" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own"
  ON public.subscriptions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- ============================================================
-- CHATS policies
-- ============================================================
DROP POLICY IF EXISTS "chats_select_participant" ON public.chats;
CREATE POLICY "chats_select_participant"
  ON public.chats FOR SELECT
  TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

DROP POLICY IF EXISTS "chats_insert_as_sender" ON public.chats;
CREATE POLICY "chats_insert_as_sender"
  ON public.chats FOR INSERT
  TO authenticated
  WITH CHECK (sender_id = auth.uid());

DROP POLICY IF EXISTS "chats_update_receiver" ON public.chats;
CREATE POLICY "chats_update_receiver"
  ON public.chats FOR UPDATE
  TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

-- ============================================================
-- IGNORED PROFILES policies
-- ============================================================
DROP POLICY IF EXISTS "ignored_select_own" ON public.ignored_profiles;
CREATE POLICY "ignored_select_own"
  ON public.ignored_profiles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "ignored_insert_own" ON public.ignored_profiles;
CREATE POLICY "ignored_insert_own"
  ON public.ignored_profiles FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "ignored_delete_own" ON public.ignored_profiles;
CREATE POLICY "ignored_delete_own"
  ON public.ignored_profiles FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ============================================================
-- ALARM EVENTS policies
-- ============================================================
DROP POLICY IF EXISTS "alarm_events_select_own" ON public.alarm_events;
CREATE POLICY "alarm_events_select_own"
  ON public.alarm_events FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "alarm_events_insert_own" ON public.alarm_events;
CREATE POLICY "alarm_events_insert_own"
  ON public.alarm_events FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "alarm_events_update_own" ON public.alarm_events;
CREATE POLICY "alarm_events_update_own"
  ON public.alarm_events FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid());

-- ============================================================
-- RADAR FILTERS policies
-- ============================================================
DROP POLICY IF EXISTS "radar_filters_select_own" ON public.radar_filters;
CREATE POLICY "radar_filters_select_own"
  ON public.radar_filters FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "radar_filters_upsert_own" ON public.radar_filters;
CREATE POLICY "radar_filters_upsert_own"
  ON public.radar_filters FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "radar_filters_update_own" ON public.radar_filters;
CREATE POLICY "radar_filters_update_own"
  ON public.radar_filters FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ============================================================
-- STORAGE BUCKETS & POLICIES
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-photos',
  'profile-photos',
  true,
  5242880,
  ARRAY['image/jpeg','image/jpg','image/png','image/webp']
) ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'live-moments',
  'live-moments',
  false,
  5242880,
  ARRAY['image/jpeg','image/jpg','image/png','image/webp']
) ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "profile_photos_public_read" ON storage.objects;
CREATE POLICY "profile_photos_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'profile-photos');

DROP POLICY IF EXISTS "profile_photos_auth_insert" ON storage.objects;
CREATE POLICY "profile_photos_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'profile-photos'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

DROP POLICY IF EXISTS "profile_photos_owner_update" ON storage.objects;
CREATE POLICY "profile_photos_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'profile-photos' AND owner = auth.uid());

DROP POLICY IF EXISTS "profile_photos_owner_delete" ON storage.objects;
CREATE POLICY "profile_photos_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'profile-photos' AND owner = auth.uid());

DROP POLICY IF EXISTS "live_moments_participant_read" ON storage.objects;
CREATE POLICY "live_moments_participant_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'live-moments');

DROP POLICY IF EXISTS "live_moments_auth_insert" ON storage.objects;
CREATE POLICY "live_moments_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'live-moments'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );
