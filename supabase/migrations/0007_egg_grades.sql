-- ============================================================
-- TernakTrack - Migration 0007: Grade Telur & Harga per Grade
-- Jalankan setelah 0004_worker_rls.sql
-- Aman dijalankan ulang (idempotent).
--
-- Catatan:
-- - Harga acuan Grade A diambil dari PIHPS Bank Indonesia
--   (Telur Ayam Ras Segar, pasar tradisional, tingkat konsumen).
-- - Grade B dan Grade C diturunkan dari Grade A memakai persentase.
-- - Harga disalin ke daily_logs saat laporan dibuat agar nilai
--   historis tidak berubah ketika harga acuan diperbarui.
-- ============================================================

-- 1. Pengaturan harga telur per farm
alter table public.farms
  add column if not exists egg_price_reference_per_kg numeric(12,2) not null default 29550,
  add column if not exists egg_price_reference_date date,
  add column if not exists egg_price_source text,
  add column if not exists egg_grade_b_percent numeric(5,2) not null default 95,
  add column if not exists egg_grade_c_percent numeric(5,2) not null default 85;

update public.farms
set egg_price_reference_date = coalesce(egg_price_reference_date, date '2026-12-25'),
    egg_price_source = coalesce(nullif(egg_price_source, ''), 'PIHPS Bank Indonesia')
where egg_price_reference_date is null
   or egg_price_source is null
   or egg_price_source = '';

-- 2. Kolom grade & snapshot harga di laporan harian
alter table public.daily_logs
  add column if not exists eggs_grade_a_pcs integer not null default 0,
  add column if not exists eggs_grade_b_pcs integer not null default 0,
  add column if not exists eggs_grade_c_pcs integer not null default 0,
  add column if not exists egg_price_grade_a_per_kg numeric(12,2) not null default 0,
  add column if not exists egg_price_grade_b_per_kg numeric(12,2) not null default 0,
  add column if not exists egg_price_grade_c_per_kg numeric(12,2) not null default 0;

-- Backfill laporan lama sebelum harga default farm ikut disinkronkan:
-- Grade A = telur bagus lama, Grade B = 0, Grade C = telur retak lama.
update public.daily_logs l
set eggs_grade_a_pcs = coalesce(l.eggs_good_pcs, 0),
    eggs_grade_b_pcs = 0,
    eggs_grade_c_pcs = coalesce(l.eggs_cracked_pcs, 0)
where coalesce(l.eggs_grade_a_pcs, 0) = 0
  and coalesce(l.eggs_grade_b_pcs, 0) = 0
  and coalesce(l.eggs_grade_c_pcs, 0) = 0
  and (
    coalesce(l.eggs_good_pcs, 0) <> 0
    or coalesce(l.eggs_cracked_pcs, 0) <> 0
  );

update public.daily_logs l
set egg_price_grade_a_per_kg = coalesce(nullif(f.default_egg_price_per_kg, 0), 29550),
    egg_price_grade_b_per_kg = coalesce(nullif(f.default_egg_price_per_kg, 0), 29550)
      * coalesce(f.egg_grade_b_percent, 95) / 100,
    egg_price_grade_c_per_kg = coalesce(nullif(f.default_egg_price_per_kg, 0), 29550)
      * coalesce(f.egg_grade_c_percent, 85) / 100
from public.farms f
where f.id = l.farm_id
  and coalesce(l.egg_price_grade_a_per_kg, 0) = 0;

-- Sinkronkan harga default farm ke harga acuan resmi awal
update public.farms
set default_egg_price_per_kg = egg_price_reference_per_kg
where default_egg_price_per_kg is distinct from egg_price_reference_per_kg;

-- 3. Constraint validasi
alter table public.farms drop constraint if exists farms_egg_pricing_check;
alter table public.farms
  add constraint farms_egg_pricing_check check (
    egg_price_reference_per_kg > 0
    and egg_grade_b_percent >= 0
    and egg_grade_b_percent <= 100
    and egg_grade_c_percent >= 0
    and egg_grade_c_percent <= 100
    and egg_grade_c_percent <= egg_grade_b_percent
  );

alter table public.daily_logs drop constraint if exists daily_logs_egg_grades_check;
alter table public.daily_logs
  add constraint daily_logs_egg_grades_check check (
    eggs_grade_a_pcs >= 0
    and eggs_grade_b_pcs >= 0
    and eggs_grade_c_pcs >= 0
    and egg_price_grade_a_per_kg >= 0
    and egg_price_grade_b_per_kg >= 0
    and egg_price_grade_c_per_kg >= 0
  );

comment on column public.farms.egg_price_reference_per_kg is
  'Harga acuan Grade A per kg dari PIHPS Bank Indonesia (tingkat konsumen).';
comment on column public.farms.egg_grade_b_percent is
  'Persentase harga Grade B terhadap Grade A (default 95).';
comment on column public.farms.egg_grade_c_percent is
  'Persentase harga Grade C terhadap Grade A (default 85).';

-- 4. RPC khusus Super Admin untuk menyimpan pengaturan harga telur
create or replace function public.tt_update_farm_egg_pricing(
  p_farm_id uuid,
  p_reference_price numeric,
  p_reference_date date,
  p_grade_b_percent numeric,
  p_grade_c_percent numeric,
  p_source text default 'PIHPS Bank Indonesia'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.tt_farm_role(p_farm_id) is distinct from 'super_admin' then
    raise exception 'Hanya Super Admin yang dapat mengubah harga telur.'
      using errcode = '42501';
  end if;

  if p_reference_price is null or p_reference_price <= 0 then
    raise exception 'Harga acuan harus lebih dari 0.'
      using errcode = '22023';
  end if;

  if p_grade_b_percent is null or p_grade_b_percent < 0 or p_grade_b_percent > 100 then
    raise exception 'Persentase Grade B harus antara 0 sampai 100.'
      using errcode = '22023';
  end if;

  if p_grade_c_percent is null
     or p_grade_c_percent < 0
     or p_grade_c_percent > 100
     or p_grade_c_percent > p_grade_b_percent then
    raise exception 'Persentase Grade C harus antara 0 sampai persentase Grade B.'
      using errcode = '22023';
  end if;

  update public.farms f
  set egg_price_reference_per_kg = round(p_reference_price),
      egg_price_reference_date = coalesce(p_reference_date, f.egg_price_reference_date),
      egg_price_source = coalesce(nullif(trim(p_source), ''), 'PIHPS Bank Indonesia'),
      egg_grade_b_percent = p_grade_b_percent,
      egg_grade_c_percent = p_grade_c_percent,
      default_egg_price_per_kg = round(p_reference_price)
  where f.id = p_farm_id;

  if not found then
    raise exception 'Farm tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.tt_update_farm_egg_pricing(uuid, numeric, date, numeric, numeric, text)
  from public, anon;
grant execute on function public.tt_update_farm_egg_pricing(uuid, numeric, date, numeric, numeric, text)
  to authenticated;
