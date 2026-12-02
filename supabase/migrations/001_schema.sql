-- ============================================================
-- CONEXION APP - Supabase Schema
-- Run this in Supabase SQL Editor (1/3)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- PROFILES (extends auth.users)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE,
  email TEXT,
  name TEXT,
  birth_date DATE,
  is_adult_verified BOOLEAN DEFAULT FALSE,
  is_email_verified BOOLEAN DEFAULT FALSE,
  intentions TEXT[] DEFAULT '{}',
  photos TEXT[] DEFAULT '{}',
  selected_icon_photo_index INTEGER,
  is_ghost_mode BOOLEAN DEFAULT FALSE,
  preferred_currency TEXT DEFAULT 'ARS',
  -- Physical attributes
  height_cm INTEGER DEFAULT 170,
  weight_kg INTEGER DEFAULT 65,
  body_type TEXT DEFAULT 'average' CHECK (body_type IN ('athletic','average','slim','curvy')),
  -- Profile content
  quote TEXT DEFAULT '',
  bio_es TEXT DEFAULT '',
  bio_en TEXT DEFAULT '',
  interests TEXT[] DEFAULT '{}',
  -- Discovery settings
  is_verified BOOLEAN DEFAULT FALSE,
  instant_photos_enabled BOOLEAN DEFAULT TRUE,
  is_online BOOLEAN DEFAULT FALSE,
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  -- Radar position
  radar_angle FLOAT DEFAULT 0,
  radar_distance_pct FLOAT DEFAULT 50,
  distance_meters INTEGER DEFAULT 1000,
  -- Gender info
  gender TEXT DEFAULT 'other' CHECK (gender IN ('male','female','other')),
  -- Alarm preferences (JSONB)
  alarm_preferences JSONB DEFAULT '{"enabled":false,"newNearbyAlert":false,"newOnlineAlert":false,"newMessageAlert":false,"soundEnabled":true}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- SUBSCRIPTIONS (payment_method left as TEXT for extensible gateways)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT FALSE,
  plan_id TEXT CHECK (plan_id IN ('monthly','semiannual','annual')),
  plan_name TEXT,
  currency_code TEXT DEFAULT 'ARS',
  start_date TIMESTAMPTZ,
  expires_date TIMESTAMPTZ,
  payment_method TEXT,
  auto_renew BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CHATS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.chats (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  text TEXT,
  photo_url TEXT,
  is_live_moment_photo BOOLEAN DEFAULT FALSE,
  photo_source TEXT CHECK (photo_source IN ('instant','upload')),
  visible_duration_sec INTEGER,
  expires_at TIMESTAMPTZ,
  is_revealed BOOLEAN DEFAULT FALSE,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chats_sender ON public.chats(sender_id);
CREATE INDEX IF NOT EXISTS idx_chats_receiver ON public.chats(receiver_id);
CREATE INDEX IF NOT EXISTS idx_chats_conversation ON public.chats(sender_id, receiver_id);

-- ============================================================
-- IGNORED PROFILES
-- ============================================================
CREATE TABLE IF NOT EXISTS public.ignored_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  ignored_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  reason_key TEXT,
  reason_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, ignored_user_id)
);

-- ============================================================
-- ALARM EVENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.alarm_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT CHECK (type IN ('nearby','online','message')) NOT NULL,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  profile_name TEXT,
  profile_avatar TEXT,
  message TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alarm_events_user ON public.alarm_events(user_id, is_read);

-- ============================================================
-- RADAR FILTERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.radar_filters (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  max_distance_km INTEGER DEFAULT 10,
  prioritize_online BOOLEAN DEFAULT TRUE,
  show_only_online BOOLEAN DEFAULT FALSE,
  min_age INTEGER DEFAULT 18,
  max_age INTEGER DEFAULT 50,
  min_height_cm INTEGER DEFAULT 150,
  body_types TEXT[] DEFAULT ARRAY['athletic','average','slim','curvy'],
  interests TEXT[] DEFAULT '{}',
  intentions TEXT[] DEFAULT '{}',
  instant_photos_only BOOLEAN DEFAULT FALSE,
  gender_preference TEXT DEFAULT 'all' CHECK (gender_preference IN ('all','women','men')),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRIGGERS: auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- TRIGGER: auto-create profile + defaults on sign up
-- Reads metadata safely even when email confirmation is enabled
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  _username TEXT;
  _birth_date DATE;
  _intentions TEXT[];
  _is_adult BOOLEAN;
BEGIN
  _username := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  BEGIN
    _birth_date := (NEW.raw_user_meta_data->>'birth_date')::DATE;
  EXCEPTION WHEN OTHERS THEN
    _birth_date := NULL;
  END;

  BEGIN
    SELECT ARRAY(SELECT jsonb_array_elements_text(COALESCE(NEW.raw_user_meta_data->'intentions', '[]'::jsonb)))
    INTO _intentions;
  EXCEPTION WHEN OTHERS THEN
    _intentions := ARRAY['chats', 'moments'];
  END;

  _is_adult := COALESCE((NEW.raw_user_meta_data->>'is_adult_verified')::BOOLEAN, FALSE);

  INSERT INTO public.profiles (
    id, email, username, name, birth_date, intentions, is_adult_verified,
    radar_angle, radar_distance_pct, distance_meters
  ) VALUES (
    NEW.id,
    NEW.email,
    _username,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''), _username),
    _birth_date,
    COALESCE(_intentions, '{}'),
    _is_adult,
    FLOOR(RANDOM() * 360),
    30 + FLOOR(RANDOM() * 60),
    200 + FLOOR(RANDOM() * 2800)
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.subscriptions (user_id, is_active)
  VALUES (NEW.id, FALSE)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.radar_filters (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- RPC: Mark user online/offline
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_user_online(p_user_id UUID, p_is_online BOOLEAN)
RETURNS VOID AS $$
BEGIN
  IF auth.uid() = p_user_id THEN
    UPDATE public.profiles
    SET is_online = p_is_online, last_seen = NOW()
    WHERE id = p_user_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- RPC: Lookup email by username for login
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_email_by_username(p_username TEXT)
RETURNS TEXT AS $$
DECLARE
  _email TEXT;
BEGIN
  SELECT email INTO _email
  FROM public.profiles
  WHERE LOWER(username) = LOWER(TRIM(p_username))
  LIMIT 1;
  RETURN _email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- RPC: Demo profile simulated reply (ONLY for @demo.cercanias.app)
-- Keeps strict RLS intact for all real users
-- ============================================================
CREATE OR REPLACE FUNCTION public.send_demo_reply(p_demo_profile_id UUID, p_text TEXT)
RETURNS public.chats AS $$
DECLARE
  _demo_email TEXT;
  _inserted public.chats;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO _demo_email
  FROM public.profiles
  WHERE id = p_demo_profile_id;

  IF _demo_email IS NULL OR _demo_email NOT LIKE '%@demo.cercanias.app' THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.chats (sender_id, receiver_id, text, is_read)
  VALUES (p_demo_profile_id, auth.uid(), p_text, FALSE)
  RETURNING * INTO _inserted;

  RETURN _inserted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- REALTIME PUBLICATION
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'chats'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chats;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END $$;
