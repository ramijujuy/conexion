import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Check your .env file.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storageKey: 'cercanias_auth',
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

// Helper to get current session user id
export async function getCurrentUserId(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

// Helper to upload a file (base64 or File) to Supabase Storage
export async function uploadPhoto(
  bucket: 'profile-photos' | 'live-moments',
  userId: string,
  file: File | string,
  filename: string
): Promise<string | null> {
  let fileData: File | Blob;

  if (typeof file === 'string') {
    // base64 data URL
    const base64 = file.split(',')[1];
    const mimeMatch = file.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    fileData = new Blob([bytes], { type: mime });
  } else {
    fileData = file;
  }

  const path = `${userId}/${filename}`;
  const { error } = await supabase.storage.from(bucket).upload(path, fileData, {
    upsert: true,
    contentType: fileData instanceof File ? fileData.type : 'image/jpeg',
  });

  if (error) {
    console.error('Storage upload error:', error);
    return null;
  }

  if (bucket === 'profile-photos') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  } else {
    // Signed URL for live-moments (60 min)
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  }
}
