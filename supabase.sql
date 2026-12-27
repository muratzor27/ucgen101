-- ÜÇGEN 101: Supabase SQL Editor içinde bir kez çalıştır.
create table if not exists public.rooms (
  id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
-- Arkadaş masası MVP'si: oda kodunu bilen herkes oda durumunu okuyup güncelleyebilir.
-- Gerçek para/ödül veya herkese açık kullanım için bu politikaları sunucu doğrulamasıyla değiştirin.
drop policy if exists "room read anon" on public.rooms;
drop policy if exists "room insert anon" on public.rooms;
drop policy if exists "room update anon" on public.rooms;
create policy "room read anon" on public.rooms for select to anon using (true);
create policy "room insert anon" on public.rooms for insert to anon with check (true);
create policy "room update anon" on public.rooms for update to anon using (true) with check (true);
-- Supabase Dashboard > Database > Replication bölümünden rooms tablosu için Realtime'ı aç.
