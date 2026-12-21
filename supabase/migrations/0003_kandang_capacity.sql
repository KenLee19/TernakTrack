  -- ============================================================
  -- TernakTrack - Migration 0003: Kapasitas Maksimal Kandang
  -- Jalankan setelah 0002_ayam.sql
  -- Aman dijalankan ulang (idempotent).
  --
  -- Catatan:
  -- - max_population   = batas maksimal ayam yang boleh tercatat di kandang.
  -- - total_population = jumlah SELURUH ayam tercatat di kandang (semua status),
  --                      dipakai untuk menghitung kapasitas terpakai.
  -- - current_population tetap jumlah ayam aktif (dipakai HDP, pakan, dashboard).
  -- ============================================================

  alter table public.kandangs add column if not exists max_population integer;
  alter table public.kandangs add column if not exists total_population integer;

  -- Backfill total_population dari seluruh baris ayam di kandang (semua status)
  update public.kandangs k
  set total_population = (
    select count(*)::int
    from public.ayam a
    where a.kandang_id = k.id
  );

  -- Kapasitas awal kandang lama: minimal 1000 atau sebesar jumlah ayam tercatat
  update public.kandangs
  set max_population = greatest(coalesce(total_population, 0), 1000)
  where max_population is null;

  alter table public.kandangs alter column max_population set default 1000;
  alter table public.kandangs alter column max_population set not null;
  alter table public.kandangs alter column total_population set default 0;
  alter table public.kandangs alter column total_population set not null;

  alter table public.kandangs drop constraint if exists kandang_max_population_check;
  alter table public.kandangs
    add constraint kandang_max_population_check check (max_population > 0);

  alter table public.kandangs drop constraint if exists kandang_total_population_check;
  alter table public.kandangs
    add constraint kandang_total_population_check check (total_population >= 0);

  comment on column public.kandangs.max_population is
    'Kapasitas maksimal ayam yang boleh tercatat di kandang.';
  comment on column public.kandangs.total_population is
    'Jumlah seluruh ayam tercatat di kandang (semua status), dipakai untuk kapasitas.';

  -- 1. Sinkronisasi total_population + guard kapasitas setelah perubahan ayam
  create or replace function public.resync_kandang_total(p_kandang_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = public
  as $$
  declare
    v_total int;
    v_max int;
    v_name text;
  begin
    if p_kandang_id is null then
      return;
    end if;

    select name, max_population
    into v_name, v_max
    from public.kandangs
    where id = p_kandang_id;

    if not found then
      return;
    end if;

    select count(*)::int
    into v_total
    from public.ayam
    where kandang_id = p_kandang_id;

    if v_max is not null and v_total > v_max then
      raise exception 'Kapasitas kandang "%" terlampaui: % ayam tercatat, maksimal % ekor.',
        v_name, v_total, v_max
        using errcode = 'check_violation';
    end if;

    update public.kandangs
    set total_population = v_total
    where id = p_kandang_id;
  end;
  $$;

  create or replace function public.sync_kandang_total_from_ayam()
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
        perform public.resync_kandang_total(r.kandang_id);
      end loop;
    elsif tg_op = 'DELETE' then
      for r in
        select distinct kandang_id from old_rows where kandang_id is not null
      loop
        perform public.resync_kandang_total(r.kandang_id);
      end loop;
    else
      for r in
        select kandang_id from new_rows where kandang_id is not null
        union
        select kandang_id from old_rows where kandang_id is not null
      loop
        perform public.resync_kandang_total(r.kandang_id);
      end loop;
    end if;
    return null;
  end;
  $$;

  drop trigger if exists trg_ayam_total_insert on public.ayam;
  create trigger trg_ayam_total_insert
    after insert on public.ayam
    referencing new table as new_rows
    for each statement execute function public.sync_kandang_total_from_ayam();

  drop trigger if exists trg_ayam_total_update on public.ayam;
  create trigger trg_ayam_total_update
    after update on public.ayam
    referencing old table as old_rows new table as new_rows
    for each statement execute function public.sync_kandang_total_from_ayam();

  drop trigger if exists trg_ayam_total_delete on public.ayam;
  create trigger trg_ayam_total_delete
    after delete on public.ayam
    referencing old table as old_rows
    for each statement execute function public.sync_kandang_total_from_ayam();

  -- 2. Guard perubahan kapasitas kandang (tidak boleh di bawah jumlah ayam tercatat)
  create or replace function public.enforce_kandang_capacity()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
  as $$
  declare
    v_total int;
  begin
    if new.max_population is distinct from old.max_population then
      select count(*)::int
      into v_total
      from public.ayam
      where kandang_id = new.id;

      if v_total > new.max_population then
        raise exception 'Kapasitas maksimal tidak boleh lebih kecil dari jumlah ayam tercatat di kandang "%" (% ekor).',
          new.name, v_total
          using errcode = 'check_violation';
      end if;
    end if;

    return new;
  end;
  $$;

  drop trigger if exists trg_kandang_capacity on public.kandangs;
  create trigger trg_kandang_capacity
    before update on public.kandangs
    for each row execute function public.enforce_kandang_capacity();

  -- 3. Tutup akses RPC langsung ke fungsi internal
  revoke all on function public.resync_kandang_total(uuid) from public, anon, authenticated;
  revoke all on function public.sync_kandang_total_from_ayam() from public, anon, authenticated;
  revoke all on function public.enforce_kandang_capacity() from public, anon, authenticated;
