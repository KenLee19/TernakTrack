-- ============================================================
-- TernakTrack - Migration 0005: Grant akses Edge Function create-worker
-- Jalankan di Supabase Dashboard -> SQL Editor.
-- Aman dijalankan ulang (idempotent).
-- ============================================================

-- Edge Function berjalan dengan service_role, yang secara default sudah
-- bypass RLS. Migration ini memastikan role service_role memiliki
-- INSERT privilege eksplisit pada farm_members, dan menambahkan
-- constraint unik agar satu user tidak bisa masuk farm yang sama dua kali.

-- 1. Pastikan service_role punya akses INSERT ke farm_members
grant insert on table public.farm_members to service_role;

-- 2. Tambah unique constraint: satu user hanya boleh satu baris per farm
--    (idempotent: tidak error jika sudah ada)
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'farm_members_farm_id_user_id_key'
      and conrelid = 'public.farm_members'::regclass
  ) then
    alter table public.farm_members
      add constraint farm_members_farm_id_user_id_key unique (farm_id, user_id);
    raise notice 'Unique constraint farm_members_farm_id_user_id_key ditambahkan.';
  else
    raise notice 'Unique constraint sudah ada, dilewati.';
  end if;
end $$;
