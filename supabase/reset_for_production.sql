-- ============================================================
-- CONEXION APP - Reset completo para lanzamiento a producción
-- Ejecutar en Supabase SQL Editor SOLO cuando quieras borrar
-- todos los datos de prueba antes de lanzar.
-- ============================================================

-- 1. Vaciar tablas de actividad y pruebas
TRUNCATE TABLE public.chats RESTART IDENTITY CASCADE;
TRUNCATE TABLE public.alarm_events RESTART IDENTITY CASCADE;
TRUNCATE TABLE public.ignored_profiles RESTART IDENTITY CASCADE;

DO $$
BEGIN
  IF to_regclass('public.payment_transactions') IS NOT NULL THEN
    TRUNCATE TABLE public.payment_transactions RESTART IDENTITY CASCADE;
  END IF;
END $$;

-- 2. Opción A: Borrar SOLO los usuarios demo (@demo.cercanias.app y demo@cercanias.app)
--    (Descomenta el bloque B si quieres borrar ABSOLUTAMENTE TODOS los usuarios registrados)
DELETE FROM auth.users
WHERE email LIKE '%@demo.cercanias.app'
   OR email = 'demo@cercanias.app';

-- 2. Opción B (Limpieza TOTAL - todos los usuarios, perfiles, filtros y suscripciones):
-- DELETE FROM auth.users;

-- Nota: Al borrar de auth.users, por ON DELETE CASCADE se borran automáticamente
-- sus filas en public.profiles, public.subscriptions y public.radar_filters.
-- Si además subiste fotos de prueba en Storage, vacíalas desde:
-- Supabase Dashboard -> Storage -> profile-photos / live-moments -> Empty bucket.
