  -- ============================================================
-- TernakTrack - Migration 0002: Modul Ayam (per ekor)
-- Jalankan di Supabase Dashboard -> SQL Editor
-- Aman dijalankan ulang (idempotent).
-- ============================================================

-- 1. Sequence kode otomatis (AYM-00001, AYM-00002, ...)
create sequence if not exists public.ayam_kode_seq;

-- 2. Tabel ayam
create table if not exists public.ayam (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  kandang_id uuid not null references public.kandangs(id) on delete restrict,
  kode text not null default ('AYM-' || lpad(nextval('public.ayam_kode_seq')::text, 5, '0')),
  jenis text,
  doc_date date,
  status text not null default 'aktif'
    constraint ayam_status_check check (status in ('aktif', 'mati', 'afkir', 'dijual')),
  tanggal_keluar date,
  daily_log_id uuid references public.daily_logs(id),
  catatan text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ayam_farm_kode_unique unique (farm_id, kode)
);

create index if not exists ayam_farm_idx on public.ayam (farm_id);
create index if not exists ayam_kandang_status_idx on public.ayam (kandang_id, status);
create index if not exists ayam_farm_kode_idx on public.ayam (farm_id, kode);
create index if not exists ayam_daily_log_idx on public.ayam (daily_log_id)
  where daily_log_id is not null;

grant select, insert, update, delete on table public.ayam to authenticated;
grant all on table public.ayam to service_role;
grant usage, select on sequence public.ayam_kode_seq to authenticated;
grant all on sequence public.ayam_kode_seq to service_role;

-- 3. RLS: semua anggota farm boleh baca, hanya super_admin boleh tulis
alter table public.ayam enable row level security;

drop policy if exists "ayam_select_farm_members" on public.ayam;
create policy "ayam_select_farm_members" on public.ayam
  for select to authenticated
  using (
    exists (
      select 1
      from public.farm_members m
      where m.farm_id = ayam.farm_id
        and m.user_id = auth.uid()
    )
  );

drop policy if exists "ayam_write_super_admin" on public.ayam;
create policy "ayam_write_super_admin" on public.ayam
  for all to authenticated
  using (
    exists (
      select 1
      from public.farm_members m
      where m.farm_id = ayam.farm_id
        and m.user_id = auth.uid()
        and m.role = 'super_admin'
    )
  )
  with check (
    exists (
      select 1
      from public.farm_members m
      where m.farm_id = ayam.farm_id
        and m.user_id = auth.uid()
        and m.role = 'super_admin'
    )
  );

-- 4. Trigger updated_at
create or replace function public.set_ayam_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_ayam_updated_at on public.ayam;
create trigger trg_ayam_updated_at
  before update on public.ayam
  for each row execute function public.set_ayam_updated_at();

-- 5. tanggal_keluar mengikuti status saat diubah manual dari UI
create or replace function public.set_ayam_tanggal_keluar()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'aktif' and new.tanggal_keluar is null then
      new.tanggal_keluar = current_date;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status = 'aktif' then
      new.tanggal_keluar = null;
    elsif old.status = 'aktif' and new.status <> 'aktif' and new.tanggal_keluar is null then
      new.tanggal_keluar = current_date;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ayam_tanggal_keluar on public.ayam;
create trigger trg_ayam_tanggal_keluar
  before insert or update on public.ayam
  for each row execute function public.set_ayam_tanggal_keluar();

-- 6. Hitung ulang populasi & umur kandang dari ayam aktif
create or replace function public.resync_kandang_stats(p_kandang_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kandang_id is null then
    return;
  end if;

  update public.kandangs k
  set current_population = (
        select count(*)
        from public.ayam a
        where a.kandang_id = k.id
          and a.status = 'aktif'
      ),
      age_weeks = coalesce((
        select floor((current_date - min(a.doc_date)) / 7.0)::int
        from public.ayam a
        where a.kandang_id = k.id
          and a.status = 'aktif'
          and a.doc_date is not null
      ), k.age_weeks)
  where k.id = p_kandang_id;
end;
$$;

-- Statement-level trigger: aman & cepat untuk insert massal
create or replace function public.sync_kandang_from_ayam()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if tg_op = 'INSERT' then
    for r in
      select distinct kandang_id from new_rows where kandang_id is not null
    loop
      perform public.resync_kandang_stats(r.kandang_id);
    end loop;
  elsif tg_op = 'DELETE' then
    for r in
      select distinct kandang_id from old_rows where kandang_id is not null
    loop
      perform public.resync_kandang_stats(r.kandang_id);
    end loop;
  else
    for r in
      select kandang_id from new_rows where kandang_id is not null
      union
      select kandang_id from old_rows where kandang_id is not null
    loop
      perform public.resync_kandang_stats(r.kandang_id);
    end loop;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_ayam_sync_insert on public.ayam;
create trigger trg_ayam_sync_insert
  after insert on public.ayam
  referencing new table as new_rows
  for each statement execute function public.sync_kandang_from_ayam();

drop trigger if exists trg_ayam_sync_update on public.ayam;
create trigger trg_ayam_sync_update
  after update on public.ayam
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.sync_kandang_from_ayam();

drop trigger if exists trg_ayam_sync_delete on public.ayam;
create trigger trg_ayam_sync_delete
  after delete on public.ayam
  referencing old table as old_rows
  for each statement execute function public.sync_kandang_from_ayam();

-- 7. Laporan harian -> update ayam (mati/afkir)
--    BEFORE DELETE: kembalikan ayam ke aktif sebelum baris laporan dihapus (aman dari FK)
create or replace function public.restore_ayam_from_daily_log_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ayam
  set status = 'aktif',
      tanggal_keluar = null,
      daily_log_id = null,
      updated_at = now()
  where daily_log_id = old.id
    and status in ('mati', 'afkir');

  return old;
end;
$$;

--    AFTER INSERT/UPDATE/DELETE: tandai ayam sesuai mortality_count & culled_count,
--    lalu sinkronkan ulang statistik kandang (aman bila ada trigger lama).
create or replace function public.sync_ayam_from_daily_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dead int;
  v_culled int;
  v_diff int;
  v_kandang_changed boolean := false;
begin
  if tg_op = 'DELETE' then
    perform public.resync_kandang_stats(old.kandang_id);
    return old;
  end if;

  -- Referensi OLD hanya boleh di dalam cabang UPDATE
  if tg_op = 'UPDATE' then
    -- Laporan pindah kandang: kembalikan semua ayam yang ditautkan dulu
    if old.kandang_id is distinct from new.kandang_id then
      v_kandang_changed := true;
      update public.ayam
      set status = 'aktif',
          tanggal_keluar = null,
          daily_log_id = null,
          updated_at = now()
      where daily_log_id = new.id
        and status in ('mati', 'afkir');
    -- Tanggal laporan berubah: sesuaikan tanggal_keluar
    elsif old.log_date is distinct from new.log_date then
      update public.ayam
      set tanggal_keluar = new.log_date,
          updated_at = now()
      where daily_log_id = new.id
        and status in ('mati', 'afkir');
    end if;
  end if;

  -- Kematian -> status 'mati'
  select count(*) into v_dead
  from public.ayam
  where daily_log_id = new.id
    and status = 'mati';

  v_diff := coalesce(new.mortality_count, 0) - v_dead;

  if v_diff > 0 then
    update public.ayam
    set status = 'mati',
        tanggal_keluar = new.log_date,
        daily_log_id = new.id,
        updated_at = now()
    where id in (
      select id
      from public.ayam
      where farm_id = new.farm_id
        and kandang_id = new.kandang_id
        and status = 'aktif'
      order by doc_date nulls last, kode
      limit v_diff
    );
  elsif v_diff < 0 then
    update public.ayam
    set status = 'aktif',
        tanggal_keluar = null,
        daily_log_id = null,
        updated_at = now()
    where id in (
      select id
      from public.ayam
      where daily_log_id = new.id
        and status = 'mati'
      order by kode desc
      limit abs(v_diff)
    );
  end if;

  -- Afkir -> status 'afkir'
  select count(*) into v_culled
  from public.ayam
  where daily_log_id = new.id
    and status = 'afkir';

  v_diff := coalesce(new.culled_count, 0) - v_culled;

  if v_diff > 0 then
    update public.ayam
    set status = 'afkir',
        tanggal_keluar = new.log_date,
        daily_log_id = new.id,
        updated_at = now()
    where id in (
      select id
      from public.ayam
      where farm_id = new.farm_id
        and kandang_id = new.kandang_id
        and status = 'aktif'
      order by doc_date nulls last, kode
      limit v_diff
    );
  elsif v_diff < 0 then
    update public.ayam
    set status = 'aktif',
        tanggal_keluar = null,
        daily_log_id = null,
        updated_at = now()
    where id in (
      select id
      from public.ayam
      where daily_log_id = new.id
        and status = 'afkir'
      order by kode desc
      limit abs(v_diff)
    );
  end if;

  -- Pastikan angka kandang selalu sesuai kondisi ayam terakhir
  perform public.resync_kandang_stats(new.kandang_id);
  if tg_op = 'UPDATE' then
    if v_kandang_changed then
      perform public.resync_kandang_stats(old.kandang_id);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists zzz_daily_log_restore_ayam on public.daily_logs;
create trigger zzz_daily_log_restore_ayam
  before delete on public.daily_logs
  for each row execute function public.restore_ayam_from_daily_log_delete();

-- Nama diawali zzz agar berjalan setelah trigger lama (jika ada)
drop trigger if exists zzz_daily_log_sync_ayam on public.daily_logs;
create trigger zzz_daily_log_sync_ayam
  after insert or update or delete on public.daily_logs
  for each row execute function public.sync_ayam_from_daily_log();

-- 8. Tutup akses RPC langsung ke fungsi internal
revoke all on function public.set_ayam_updated_at() from public, anon, authenticated;
revoke all on function public.set_ayam_tanggal_keluar() from public, anon, authenticated;
revoke all on function public.resync_kandang_stats(uuid) from public, anon, authenticated;
revoke all on function public.sync_kandang_from_ayam() from public, anon, authenticated;
revoke all on function public.restore_ayam_from_daily_log_delete() from public, anon, authenticated;
revoke all on function public.sync_ayam_from_daily_log() from public, anon, authenticated;

-- 9. Backfill kandang lama -> N ayam aktif sesuai current_population
insert into public.ayam (farm_id, kandang_id, doc_date, status)
select k.farm_id,
       k.id,
       case
         when k.age_weeks is not null then current_date - (k.age_weeks * 7)
         else null
       end,
       'aktif'
from public.kandangs k
cross join lateral generate_series(1, greatest(coalesce(k.current_population, 0), 0)) as g(n)
where not exists (
  select 1 from public.ayam a where a.kandang_id = k.id
);

-- 10. Info trigger lama yang juga menyentuh current_population
do $$
declare
  r record;
begin
  for r in
    select t.tgname,
           t.tgrelid::regclass::text as tabel,
           p.proname as fungsi
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal
      and t.tgrelid in ('public.daily_logs'::regclass, 'public.kandangs'::regclass)
      and p.prosrc ilike '%current_population%'
      and t.tgname not like 'trg_ayam_%'
      and t.tgname not like 'zzz_daily_log_%'
  loop
    raise notice 'PERHATIAN: trigger lama menyentuh current_population: % pada % (fungsi %)', r.tgname, r.tabel, r.fungsi;
  end loop;
end $$;
