-- ============================================================
-- CONEXION APP - Admin & Moderation Panel (6/6)
-- Secure server-side admin checks + moderation RPCs
-- ============================================================

-- 1. Add moderation/role columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT;

-- 2. Prevent non-admin users from promoting themselves or unbanning themselves
CREATE OR REPLACE FUNCTION public.protect_admin_fields()
RETURNS TRIGGER AS $$
DECLARE
  _caller_is_admin BOOLEAN;
BEGIN
  -- Allow postgres/service_role (when auth.uid() IS NULL in SQL Editor / triggers)
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(p.is_admin, FALSE) INTO _caller_is_admin
  FROM public.profiles p
  WHERE p.id = auth.uid();

  IF NOT COALESCE(_caller_is_admin, FALSE) THEN
    NEW.is_admin := OLD.is_admin;
    NEW.is_banned := OLD.is_banned;
    NEW.ban_reason := OLD.ban_reason;
    NEW.is_verified := OLD.is_verified;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS profiles_protect_admin_fields ON public.profiles;
CREATE TRIGGER profiles_protect_admin_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_admin_fields();

-- 3. Helper to verify admin caller
CREATE OR REPLACE FUNCTION public.is_caller_admin()
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;
  RETURN COALESCE(
    (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()),
    FALSE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Update get_nearby_profiles to exclude banned users
CREATE OR REPLACE FUNCTION public.get_nearby_profiles(
  p_max_distance_km INTEGER DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  username TEXT,
  name TEXT,
  birth_date DATE,
  is_adult_verified BOOLEAN,
  is_email_verified BOOLEAN,
  intentions TEXT[],
  photos TEXT[],
  selected_icon_photo_index INTEGER,
  is_ghost_mode BOOLEAN,
  height_cm INTEGER,
  weight_kg INTEGER,
  body_type TEXT,
  quote TEXT,
  bio_es TEXT,
  bio_en TEXT,
  interests TEXT[],
  is_verified BOOLEAN,
  instant_photos_enabled BOOLEAN,
  is_online BOOLEAN,
  last_seen TIMESTAMPTZ,
  gender TEXT,
  distance_meters INTEGER,
  radar_angle DOUBLE PRECISION,
  radar_distance_pct DOUBLE PRECISION,
  has_real_gps BOOLEAN
) AS $$
DECLARE
  _my_lat DOUBLE PRECISION;
  _my_lng DOUBLE PRECISION;
  _max_m DOUBLE PRECISION;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  SELECT pr.latitude, pr.longitude
  INTO _my_lat, _my_lng
  FROM public.profiles pr
  WHERE pr.id = auth.uid();

  _max_m := GREATEST(COALESCE(p_max_distance_km, 10), 1) * 1000.0;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.name,
    p.birth_date,
    p.is_adult_verified,
    p.is_email_verified,
    p.intentions,
    p.photos,
    p.selected_icon_photo_index,
    p.is_ghost_mode,
    p.height_cm,
    p.weight_kg,
    p.body_type,
    p.quote,
    p.bio_es,
    p.bio_en,
    p.interests,
    p.is_verified,
    p.instant_photos_enabled,
    p.is_online,
    p.last_seen,
    p.gender,
    CASE
      WHEN _my_lat IS NOT NULL AND _my_lng IS NOT NULL AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN
        (
          WITH raw_d AS (
            SELECT (
              6371000.0 * ACOS(
                LEAST(1.0, GREATEST(-1.0,
                  COS(RADIANS(_my_lat)) * COS(RADIANS(p.latitude)) * COS(RADIANS(p.longitude) - RADIANS(_my_lng)) +
                  SIN(RADIANS(_my_lat)) * SIN(RADIANS(p.latitude))
                ))
              )
            ) AS m
          )
          SELECT CASE
            WHEN m < 150 THEN 100
            WHEN m < 1000 THEN (ROUND(m / 50.0) * 50)::INTEGER
            ELSE (ROUND(m / 100.0) * 100)::INTEGER
          END
          FROM raw_d
        )
      ELSE
        COALESCE(p.distance_meters, 1000)
    END AS distance_meters,
    CASE
      WHEN _my_lat IS NOT NULL AND _my_lng IS NOT NULL AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN
        CASE
          WHEN _my_lat = p.latitude AND _my_lng = p.longitude THEN COALESCE(p.radar_angle, 0)
          ELSE (
            DEGREES(
              ATAN2(
                SIN(RADIANS(p.longitude - _my_lng)) * COS(RADIANS(p.latitude)),
                COS(RADIANS(_my_lat)) * SIN(RADIANS(p.latitude)) -
                SIN(RADIANS(_my_lat)) * COS(RADIANS(p.latitude)) * COS(RADIANS(p.longitude - _my_lng))
              )
            ) - 90.0
          )
        END
      ELSE
        COALESCE(p.radar_angle, 0)
    END AS radar_angle,
    CASE
      WHEN _my_lat IS NOT NULL AND _my_lng IS NOT NULL AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN
        LEAST(
          90.0,
          GREATEST(
            18.0,
            (
              (
                6371000.0 * ACOS(
                  LEAST(1.0, GREATEST(-1.0,
                    COS(RADIANS(_my_lat)) * COS(RADIANS(p.latitude)) * COS(RADIANS(p.longitude) - RADIANS(_my_lng)) +
                    SIN(RADIANS(_my_lat)) * SIN(RADIANS(p.latitude))
                  ))
                )
              ) / _max_m
            ) * 72.0 + 18.0
          )
        )
      ELSE
        COALESCE(p.radar_distance_pct, 50)
    END AS radar_distance_pct,
    (_my_lat IS NOT NULL AND _my_lng IS NOT NULL AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL) AS has_real_gps
  FROM public.profiles p
  WHERE p.id <> auth.uid()
    AND p.is_ghost_mode = FALSE
    AND COALESCE(p.is_banned, FALSE) = FALSE
  ORDER BY p.is_online DESC, distance_meters ASC
  LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Admin RPC: Dashboard overview metrics
CREATE OR REPLACE FUNCTION public.admin_get_overview()
RETURNS JSONB AS $$
DECLARE
  _res JSONB;
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  SELECT jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM public.profiles),
    'online_users', (SELECT COUNT(*) FROM public.profiles WHERE is_online = TRUE AND COALESCE(is_banned, FALSE) = FALSE),
    'verified_users', (SELECT COUNT(*) FROM public.profiles WHERE is_verified = TRUE),
    'banned_users', (SELECT COUNT(*) FROM public.profiles WHERE COALESCE(is_banned, FALSE) = TRUE),
    'active_subscriptions', (SELECT COUNT(*) FROM public.subscriptions WHERE is_active = TRUE),
    'total_messages', (SELECT COUNT(*) FROM public.chats),
    'approved_tx_count', CASE WHEN to_regclass('public.payment_transactions') IS NOT NULL
      THEN (SELECT COUNT(*) FROM public.payment_transactions WHERE status = 'approved') ELSE 0 END,
    'pending_tx_count', CASE WHEN to_regclass('public.payment_transactions') IS NOT NULL
      THEN (SELECT COUNT(*) FROM public.payment_transactions WHERE status = 'pending') ELSE 0 END
  ) INTO _res;

  RETURN _res;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Admin RPC: List users with subscription status
CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id UUID,
  username TEXT,
  email TEXT,
  name TEXT,
  birth_date DATE,
  is_admin BOOLEAN,
  is_verified BOOLEAN,
  is_banned BOOLEAN,
  ban_reason TEXT,
  is_online BOOLEAN,
  is_ghost_mode BOOLEAN,
  sub_active BOOLEAN,
  sub_plan_id TEXT,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.email,
    p.name,
    p.birth_date,
    COALESCE(p.is_admin, FALSE),
    COALESCE(p.is_verified, FALSE),
    COALESCE(p.is_banned, FALSE),
    p.ban_reason,
    COALESCE(p.is_online, FALSE),
    COALESCE(p.is_ghost_mode, FALSE),
    COALESCE(s.is_active, FALSE),
    s.plan_id,
    p.created_at
  FROM public.profiles p
  LEFT JOIN public.subscriptions s ON s.user_id = p.id
  ORDER BY p.created_at DESC
  LIMIT 200;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Admin RPC: List recent payment transactions across all users
CREATE OR REPLACE FUNCTION public.admin_list_transactions()
RETURNS TABLE (
  id UUID,
  user_id UUID,
  user_email TEXT,
  user_name TEXT,
  provider TEXT,
  payment_method TEXT,
  plan_id TEXT,
  currency_code TEXT,
  amount_local NUMERIC,
  amount_usd NUMERIC,
  external_reference TEXT,
  provider_payment_id TEXT,
  status TEXT,
  is_simulated BOOLEAN,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  IF to_regclass('public.payment_transactions') IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    tx.id,
    tx.user_id,
    p.email,
    COALESCE(p.name, p.username, 'Usuario'),
    tx.provider,
    tx.payment_method,
    tx.plan_id,
    tx.currency_code,
    tx.amount_local,
    tx.amount_usd,
    tx.external_reference,
    tx.provider_payment_id,
    tx.status,
    tx.is_simulated,
    tx.created_at
  FROM public.payment_transactions tx
  LEFT JOIN public.profiles p ON p.id = tx.user_id
  ORDER BY tx.created_at DESC
  LIMIT 100;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Admin RPC: Toggle verified badge
CREATE OR REPLACE FUNCTION public.admin_set_user_verified(
  p_target_user_id UUID,
  p_verified BOOLEAN
)
RETURNS VOID AS $$
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  UPDATE public.profiles
  SET is_verified = p_verified
  WHERE id = p_target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 9. Admin RPC: Ban or unban a user
CREATE OR REPLACE FUNCTION public.admin_set_user_banned(
  p_target_user_id UUID,
  p_banned BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  IF p_target_user_id = auth.uid() AND p_banned THEN
    RAISE EXCEPTION 'Cannot ban yourself';
  END IF;

  UPDATE public.profiles
  SET
    is_banned = p_banned,
    ban_reason = CASE WHEN p_banned THEN COALESCE(NULLIF(TRIM(p_reason), ''), 'Suspendido por moderación') ELSE NULL END,
    is_online = CASE WHEN p_banned THEN FALSE ELSE is_online END
  WHERE id = p_target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Admin RPC: Grant or revoke subscription manually
CREATE OR REPLACE FUNCTION public.admin_set_subscription(
  p_target_user_id UUID,
  p_active BOOLEAN,
  p_plan_id TEXT DEFAULT 'monthly'
)
RETURNS VOID AS $$
DECLARE
  _months INTEGER;
  _plan_name TEXT;
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  _months := CASE p_plan_id WHEN 'annual' THEN 12 WHEN 'semiannual' THEN 6 ELSE 1 END;
  _plan_name := CASE p_plan_id WHEN 'annual' THEN 'Anual' WHEN 'semiannual' THEN 'Semestral' ELSE 'Mensual' END;

  IF p_active THEN
    INSERT INTO public.subscriptions (
      user_id, is_active, plan_id, plan_name, currency_code,
      start_date, expires_date, payment_method, auto_renew
    ) VALUES (
      p_target_user_id, TRUE, p_plan_id, _plan_name, 'ARS',
      NOW(), NOW() + (_months || ' months')::INTERVAL, 'admin_grant', FALSE
    )
    ON CONFLICT (user_id) DO UPDATE SET
      is_active = TRUE,
      plan_id = EXCLUDED.plan_id,
      plan_name = EXCLUDED.plan_name,
      start_date = NOW(),
      expires_date = EXCLUDED.expires_date,
      payment_method = 'admin_grant',
      auto_renew = FALSE;
  ELSE
    UPDATE public.subscriptions
    SET is_active = FALSE, auto_renew = FALSE
    WHERE user_id = p_target_user_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Admin RPC: Approve pending payment transaction and activate subscription
CREATE OR REPLACE FUNCTION public.admin_approve_transaction(
  p_tx_id UUID
)
RETURNS VOID AS $$
DECLARE
  _user_id UUID;
  _plan_id TEXT;
BEGIN
  IF NOT public.is_caller_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin only';
  END IF;

  SELECT user_id, plan_id INTO _user_id, _plan_id
  FROM public.payment_transactions
  WHERE id = p_tx_id;

  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  UPDATE public.payment_transactions
  SET status = 'approved', status_detail = 'approved_by_admin'
  WHERE id = p_tx_id;

  PERFORM public.admin_set_subscription(_user_id, TRUE, COALESCE(_plan_id, 'monthly'));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- PARA PROMOVER TU CUENTA A ADMINISTRADOR:
-- Ejecuta en SQL Editor reemplazando con tu email real:
-- UPDATE public.profiles SET is_admin = TRUE WHERE email = 'tu@email.com';
-- ============================================================
