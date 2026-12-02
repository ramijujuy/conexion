-- ============================================================
-- CONEXION APP - Demo Profiles Seed (3/3 - Optional)
-- Creates 5 demo profiles in auth.users + public.profiles
-- so the Radar, Filters, Chats and Alarms work immediately.
-- ============================================================

DO $$
DECLARE
  v_valeria UUID := '11111111-1111-4111-8111-111111111101';
  v_mateo   UUID := '11111111-1111-4111-8111-111111111102';
  v_camila  UUID := '11111111-1111-4111-8111-111111111103';
  v_lucas   UUID := '11111111-1111-4111-8111-111111111104';
  v_sofia   UUID := '11111111-1111-4111-8111-111111111105';
BEGIN
  -- 1. Insert demo auth users (non-loginable random password hash)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES
    (v_valeria, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'valeria@demo.cercanias.app', '$2a$10$demoHashOnlyNotForLogin000000000000000000000000000000', NOW(), '{"provider":"email","providers":["email"]}', '{"name":"Valeria","username":"valeria_demo"}', NOW(), NOW(), '', '', '', ''),
    (v_mateo,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mateo@demo.cercanias.app',   '$2a$10$demoHashOnlyNotForLogin000000000000000000000000000000', NOW(), '{"provider":"email","providers":["email"]}', '{"name":"Mateo","username":"mateo_demo"}',   NOW(), NOW(), '', '', '', ''),
    (v_camila,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'camila@demo.cercanias.app',  '$2a$10$demoHashOnlyNotForLogin000000000000000000000000000000', NOW(), '{"provider":"email","providers":["email"]}', '{"name":"Camila","username":"camila_demo"}',  NOW(), NOW(), '', '', '', ''),
    (v_lucas,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lucas@demo.cercanias.app',   '$2a$10$demoHashOnlyNotForLogin000000000000000000000000000000', NOW(), '{"provider":"email","providers":["email"]}', '{"name":"Lucas","username":"lucas_demo"}',   NOW(), NOW(), '', '', '', ''),
    (v_sofia,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sofia@demo.cercanias.app',   '$2a$10$demoHashOnlyNotForLogin000000000000000000000000000000', NOW(), '{"provider":"email","providers":["email"]}', '{"name":"Sofía","username":"sofia_demo"}',   NOW(), NOW(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  -- 2. Enrich demo profiles
  UPDATE public.profiles SET
    name = 'Valeria',
    birth_date = '1999-05-14',
    is_adult_verified = TRUE,
    is_email_verified = TRUE,
    photos = ARRAY['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80'],
    selected_icon_photo_index = 0,
    height_cm = 168,
    weight_kg = 56,
    body_type = 'athletic',
    gender = 'female',
    quote = 'Disfruto correr por las mañanas y el buen café.',
    bio_es = 'Disfruto correr por las mañanas, el café de especialidad y descubrir terrazas con buena música.',
    bio_en = 'Enjoy morning runs, specialty coffee, and discovering rooftops with great live music.',
    interests = ARRAY['Café & Brunch', 'Fitness & Gym', 'Música en vivo', 'Fotografía'],
    intentions = ARRAY['serious', 'moments'],
    is_online = TRUE,
    is_verified = TRUE,
    instant_photos_enabled = TRUE,
    radar_angle = 50,
    radar_distance_pct = 40,
    distance_meters = 450
  WHERE id = v_valeria;

  UPDATE public.profiles SET
    name = 'Mateo',
    birth_date = '1996-08-22',
    is_adult_verified = TRUE,
    is_email_verified = TRUE,
    photos = ARRAY['https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80'],
    selected_icon_photo_index = 0,
    height_cm = 182,
    weight_kg = 78,
    body_type = 'athletic',
    gender = 'male',
    quote = 'Música en vivo, arquitectura urbana y buena charla.',
    bio_es = 'Diseñador de sonido y amante del buen café. Buscando conectar para salidas espontáneas.',
    bio_en = 'Sound designer & coffee lover. Looking to connect for spontaneous hangouts.',
    interests = ARRAY['Música en vivo', 'Café & Brunch', 'Viajes espontáneos'],
    intentions = ARRAY['chats', 'friendship', 'moments'],
    is_online = TRUE,
    is_verified = TRUE,
    instant_photos_enabled = TRUE,
    radar_angle = 210,
    radar_distance_pct = 62,
    distance_meters = 1200
  WHERE id = v_mateo;

  UPDATE public.profiles SET
    name = 'Camila',
    birth_date = '2001-03-10',
    is_adult_verified = TRUE,
    is_email_verified = TRUE,
    photos = ARRAY['https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=500&auto=format&fit=crop&q=80'],
    selected_icon_photo_index = 0,
    height_cm = 165,
    weight_kg = 54,
    body_type = 'slim',
    gender = 'female',
    quote = 'Fotógrafa buscando cómplice para brunch los domingos.',
    bio_es = 'Fotógrafa de moda y amante de los animales. Me encanta salir a caminar y ver el atardecer.',
    bio_en = 'Fashion photographer & animal lover. Love walking around and watching sunsets.',
    interests = ARRAY['Fotografía', 'Mascotas', 'Café & Brunch'],
    intentions = ARRAY['serious', 'friendship'],
    is_online = TRUE,
    is_verified = TRUE,
    instant_photos_enabled = TRUE,
    radar_angle = 320,
    radar_distance_pct = 50,
    distance_meters = 800
  WHERE id = v_camila;

  UPDATE public.profiles SET
    name = 'Lucas',
    birth_date = '1998-11-02',
    is_adult_verified = TRUE,
    is_email_verified = TRUE,
    photos = ARRAY['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80'],
    selected_icon_photo_index = 0,
    height_cm = 178,
    weight_kg = 74,
    body_type = 'athletic',
    gender = 'male',
    quote = 'Entrenador físico, viajes espontáneos y comida rica.',
    bio_es = 'Personal trainer y apasionado por los deportes al aire libre. Charlas directas y sin rodeos.',
    bio_en = 'Personal trainer passionate about outdoor sports. Real, honest conversations.',
    interests = ARRAY['Fitness & Gym', 'Viajes espontáneos', 'Mascotas'],
    intentions = ARRAY['casual', 'moments', 'chats'],
    is_online = FALSE,
    is_verified = FALSE,
    instant_photos_enabled = TRUE,
    radar_angle = 135,
    radar_distance_pct = 75,
    distance_meters = 2400
  WHERE id = v_lucas;

  UPDATE public.profiles SET
    name = 'Sofía',
    birth_date = '2000-07-19',
    is_adult_verified = TRUE,
    is_email_verified = TRUE,
    photos = ARRAY['https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=500&auto=format&fit=crop&q=80'],
    selected_icon_photo_index = 0,
    height_cm = 171,
    weight_kg = 60,
    body_type = 'curvy',
    gender = 'female',
    quote = 'Arte, recitales y planes improvisados por la ciudad.',
    bio_es = 'Diseñadora gráfica. Siempre lista para una charla interesante o una escapada de fin de semana.',
    bio_en = 'Graphic designer. Always down for an interesting chat or weekend getaway.',
    interests = ARRAY['Música en vivo', 'Fotografía', 'Viajes espontáneos'],
    intentions = ARRAY['moments', 'casual', 'chats'],
    is_online = TRUE,
    is_verified = TRUE,
    instant_photos_enabled = TRUE,
    radar_angle = 285,
    radar_distance_pct = 82,
    distance_meters = 3100
  WHERE id = v_sofia;
END $$;
