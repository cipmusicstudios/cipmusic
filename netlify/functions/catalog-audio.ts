import type { Handler } from '@netlify/functions';
import { createSupabaseServiceClient } from './_shared/supabase-service';

const SONG_BUCKET = 'songs';
const LEGACY_OBJECT_PREFIX = `/storage/v1/object/public/${SONG_BUCKET}/`;
const SIGNED_URL_TTL_SECONDS = 60 * 60;
const SONG_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const responseHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Cache-Control': 'private, no-store',
};

function audioObjectPath(audioUrl: string, supabaseUrl: string): string | null {
  try {
    const url = new URL(audioUrl);
    if (url.origin !== new URL(supabaseUrl).origin || !url.pathname.startsWith(LEGACY_OBJECT_PREFIX)) {
      return null;
    }
    const path = decodeURIComponent(url.pathname.slice(LEGACY_OBJECT_PREFIX.length));
    if (!path.toLowerCase().endsWith('.mp3') || path.split('/').some((part) => !part || part === '.' || part === '..')) {
      return null;
    }
    return path;
  } catch {
    return null;
  }
}

export const handler: Handler = async (event) => {
  const method = event.httpMethod;
  if (method === 'OPTIONS') return { statusCode: 204, headers: responseHeaders };
  if (method !== 'GET' && method !== 'HEAD') {
    return { statusCode: 405, headers: { ...responseHeaders, Allow: 'GET, HEAD, OPTIONS' } };
  }
  const songId = event.queryStringParameters?.songId;
  if (!songId || !SONG_ID.test(songId)) return { statusCode: 400, headers: responseHeaders };

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabase = createSupabaseServiceClient();
  if (!supabase || !supabaseUrl) return { statusCode: 503, headers: responseHeaders };

  const { data: song, error: catalogError } = await supabase
    .from('songs')
    .select('audio_url')
    .eq('id', songId)
    .eq('is_published', true)
    .maybeSingle();
  if (catalogError) return { statusCode: 503, headers: responseHeaders };

  const path = typeof song?.audio_url === 'string' ? audioObjectPath(song.audio_url, supabaseUrl) : null;
  if (!path) return { statusCode: 404, headers: responseHeaders };

  const { data, error } = await supabase.storage.from(SONG_BUCKET).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) return { statusCode: 503, headers: responseHeaders };

  // Preserve the client's method and Range header so seeking stays in Storage.
  return { statusCode: 307, headers: { ...responseHeaders, Location: data.signedUrl } };
};
