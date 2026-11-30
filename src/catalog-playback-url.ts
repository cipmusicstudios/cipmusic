export function catalogAudioUrl(songId: string): string {
  return `/.netlify/functions/catalog-audio?songId=${encodeURIComponent(songId)}`;
}

// Imported local previews and the bundled demo retain their own audio sources.
export function catalogPlaybackUrl(songId: string, audioUrl: string): string {
  return audioUrl.includes('/storage/v1/object/public/songs/') ? catalogAudioUrl(songId) : audioUrl;
}
