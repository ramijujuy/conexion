-- ============================================================
-- CONEXION APP - Real GPS Radar Migration (4/4)
-- Idempotent: safe to run on existing Supabase projects
-- ============================================================

-- 1. Add private GPS columns to profiles (never exposed directly to other users)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_profiles_location
  ON public.profiles (latitude, longitude)
  WHERE is_ghost_mode = FALSE;

-- 2. RPC: Update caller's own GPS coordinates safely
CREATE OR REPLACE FUNCTION public.update_my_location(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION
)
RETURNS VOID AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
    RAISE EXCEPTION 'Invalid coordinates';
  END IF;

  UPDATE public.profiles
  SET
    latitude = p_lat,
    longitude = p_lng,
    location_updated_at = NOW(),
    is_online = TRUE,
    last_seen = NOW()
  WHERE id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. RPC: Fetch nearby profiles with server-side Haversine distance & bearing
-- Never returns raw latitude/longitude/email of other users for privacy.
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
    -- Distance rounded to protect exact location (50m steps < 1km, 100m steps >= 1km)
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
    -- Real compass bearing mapped so North = top (-90 deg in CSS polar coords)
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
    -- Proportional ring radius (18%..90%)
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
  ORDER BY p.is_online DESC, distance_meters ASC
  LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
