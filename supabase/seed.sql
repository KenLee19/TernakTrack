-- ============================================================
-- TernakTrack - Seed Akun Pertama & Data Awal
-- Jalankan di Supabase Dashboard -> SQL Editor
--
-- LANGKAH WAJIB SEBELUM MENJALANKAN:
-- 1. Buka Authentication -> Users -> Add user
-- 2. Isi email + password, centang "Auto Confirm User"
-- 3. Ganti v_email di bawah dengan email tersebut
-- 4. Jalankan script ini
--
-- Catatan: bila migrasi 0007_egg_grades.sql sudah dijalankan, farm baru
-- langsung memakai pengaturan harga acuan PIHPS.
-- ============================================================

do $$
declare
  v_email     text := 'admin@gmail.com';
  v_full_name text := 'Super Admin';
  v_farm_name text := 'Farm TernakTrack';
  v_user_id    uuid;
  v_farm_id    uuid;
  v_member_id  uuid;
  v_kandang_id uuid;
begin
  -- 1. Cari user auth berdasarkan email
  select id into v_user_id
  from auth.users
  where lower(email) = lower(v_email)
  limit 1;

  if v_user_id is null then
    raise exception 'User dengan email % belum ada di Supabase Auth. Buat dulu di Authentication > Users > Add user (centang Auto Confirm User), lalu jalankan ulang script ini.', v_email;
  end if;

  -- 2. Pakai farm pertama, atau buat farm baru jika belum ada
  select id into v_farm_id
  from public.farms
  limit 1;

  if v_farm_id is null then
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'farms'
        and column_name = 'egg_price_reference_per_kg'
    ) then
      insert into public.farms (
        name,
        default_feed_price_per_kg,
        default_egg_price_per_kg,
        egg_price_reference_per_kg,
        egg_price_reference_date,
        egg_price_source,
        egg_grade_b_percent,
        egg_grade_c_percent
      )
      values (
        v_farm_name,
        8500,
        29550,
        29550,
        date '2026-12-25',
        'PIHPS Bank Indonesia',
        95,
        85
      )
      returning id into v_farm_id;
    else
      insert into public.farms (name, default_feed_price_per_kg, default_egg_price_per_kg)
      values (v_farm_name, 8500, 27500)
      returning id into v_farm_id;
    end if;

    raise notice 'Farm baru dibuat: % (%)', v_farm_name, v_farm_id;
  else
    raise notice 'Memakai farm yang sudah ada: %', v_farm_id;
  end if;

  -- 3. Daftarkan user ke farm_members sebagai super_admin
  select id into v_member_id
  from public.farm_members
  where user_id = v_user_id
  limit 1;

  if v_member_id is null then
    insert into public.farm_members (farm_id, user_id, full_name, role)
    values (v_farm_id, v_user_id, v_full_name, 'super_admin');

    raise notice 'User % berhasil didaftarkan sebagai super_admin.', v_email;
  else
    update public.farm_members
    set farm_id = v_farm_id,
        role = 'super_admin'
    where id = v_member_id;

    raise notice 'Keanggotaan user % diperbarui menjadi super_admin.', v_email;
  end if;

  -- 4. Tambah kandang contoh hanya jika farm belum punya kandang
  if not exists (select 1 from public.kandangs where farm_id = v_farm_id) then
    insert into public.kandangs (farm_id, name, age_weeks, current_population, feed_stock_kg, is_active)
    values (v_farm_id, 'Kandang A', 0, 0, 350, true)
    returning id into v_kandang_id;

    if to_regclass('public.ayam') is not null then
      -- Migrasi 0002 sudah dijalankan: isi 1000 ayam per ekor (umur 24 minggu)
      insert into public.ayam (farm_id, kandang_id, doc_date, status)
      select v_farm_id, v_kandang_id, current_date - (24 * 7), 'aktif'
      from generate_series(1, 1000);

      raise notice 'Kandang contoh "Kandang A" + 1000 ayam aktif (umur 24 minggu) ditambahkan.';
    else
      update public.kandangs
      set age_weeks = 24,
          current_population = 1000
      where id = v_kandang_id;

      raise notice 'Kandang contoh "Kandang A" ditambahkan. Jalankan migrasi 0002_ayam.sql agar data ayam per ekor terisi.';
    end if;
  end if;

  raise notice 'Selesai. Silakan login di aplikasi dengan email %.', v_email;
end $$;
