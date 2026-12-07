-- Marawadekar Mall — storage bucket, realtime publication, scheduled jobs

-- ---------------------------------------------------------------------------
-- Storage: public-media (public read, staff write) for product/banner/category images
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists public_media_read on storage.objects;
create policy public_media_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'public-media');
drop policy if exists public_media_insert on storage.objects;
create policy public_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media'
              and (public.has_permission('catalogue') or public.has_permission('settings')));
drop policy if exists public_media_update on storage.objects;
create policy public_media_update on storage.objects for update to authenticated
  using (bucket_id = 'public-media'
         and (public.has_permission('catalogue') or public.has_permission('settings')));
drop policy if exists public_media_delete on storage.objects;
create policy public_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'public-media'
         and (public.has_permission('catalogue') or public.has_permission('settings')));

-- ---------------------------------------------------------------------------
-- Realtime (postgres_changes respects RLS)
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.orders,
  public.order_status_history,
  public.app_settings,
  public.home_sections,
  public.banners,
  public.categories,
  public.products,
  public.product_variants,
  public.notifications;

-- Full row images so UPDATE events carry all columns (needed for live order/price updates).
alter table public.orders replica identity full;
alter table public.product_variants replica identity full;
alter table public.app_settings replica identity full;

-- ---------------------------------------------------------------------------
-- Scheduled jobs (pg_cron). Skipped gracefully if pg_cron is unavailable.
-- ---------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;

  perform cron.schedule('mm-cancel-stale-orders', '*/5 * * * *',
    $job$ select public.cancel_stale_pending_orders(15); $job$);

  -- 00:05 IST = 18:35 UTC
  perform cron.schedule('mm-generate-slots', '35 18 * * *',
    $job$ select public.generate_delivery_slots(3); $job$);
exception when others then
  raise notice 'pg_cron not available (%). Schedule cancel_stale_pending_orders and generate_delivery_slots manually.', sqlerrm;
end;
$$;
