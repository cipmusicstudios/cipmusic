begin;

-- This owner can only read the columns exposed below. It has no login, no
-- bypass-RLS capability and is never granted to API roles.
create role cipmusic_catalog_reader nologin noinherit nobypassrls;
grant cipmusic_catalog_reader to postgres;
grant usage, create on schema public to cipmusic_catalog_reader;
grant select (
  id, slug, title, artist, created_at, primary_category, secondary_category,
  duration, audio_url, cover_url, has_practice_mode, is_published, is_premium,
  youtube_url, sheet_url, source_song_title, source_artist, source_cover_url,
  source_album, source_release_year, source_category, source_genre,
  metadata_source, metadata_confidence, metadata_status, metadata_candidates,
  list_sort_published_at_ms, list_sort_source
) on public.songs to cipmusic_catalog_reader;

create policy catalog_v2_read_published on public.songs
  for select to cipmusic_catalog_reader using (is_published is true);

-- Using the dedicated owner lets this read contract survive retiring direct
-- API access to public.songs. Both the view and the RLS policy filter drafts.
create view public.catalog_songs_v2 with (security_barrier = true) as
select
  id, slug, title, artist, created_at, primary_category, secondary_category,
  duration, coalesce(nullif(btrim(audio_url), ''), '') <> '' as has_audio,
  cover_url, has_practice_mode, is_published, is_premium,
  youtube_url, sheet_url, source_song_title, source_artist, source_cover_url,
  source_album, source_release_year, source_category, source_genre,
  metadata_source, metadata_confidence, metadata_status, metadata_candidates,
  list_sort_published_at_ms, list_sort_source
from public.songs
where is_published is true;

alter view public.catalog_songs_v2 owner to cipmusic_catalog_reader;
revoke create on schema public from cipmusic_catalog_reader;
revoke all on public.catalog_songs_v2 from public, anon, authenticated;
grant select on public.catalog_songs_v2 to anon, authenticated;

notify pgrst, 'reload schema';
commit;
