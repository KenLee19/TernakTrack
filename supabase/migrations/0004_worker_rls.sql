-- ============================================================
-- TernakTrack - Migration 0004: Hak Akses Pekerja (RLS)
-- Jalankan di Supabase Dashboard -> SQL Editor setelah 0003.
-- Aman dijalankan ulang (idempotent).
-- ============================================================

-- 1. Helper role & tanggal (WIB) untuk policy
create or replace function public.tt_farm_role(p_farm_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.farm_members m
  where m.farm_id = p_farm_id
    and m.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.tt_today_wib()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Jakarta')::date;
$$;

create or replace function public.tt_kandang_in_farm(p_kandang_id uuid, p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.kandangs k
    where k.id = p_kandang_id
      and k.farm_id = p_farm_id
  );
$$;

revoke all on function public.tt_farm_role(uuid) from public, anon;
revoke all on function public.tt_today_wib() from public, anon;
revoke all on function public.tt_kandang_in_farm(uuid, uuid) from public, anon;

grant execute on function public.tt_farm_role(uuid) to authenticated;
grant execute on function public.tt_today_wib() to authenticated;
grant execute on function public.tt_kandang_in_farm(uuid, uuid) to authenticated;

-- 2. Pastikan trigger lama pada laporan/transaksi tetap berjalan
--    setelah RLS pekerja diperketat.
do $$
declare
  r record;
begin
  for r in
    select distinct p.oid, p.proname, p.prosecdef
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid in ('public.daily_logs'::regclass, 'public.financial_transactions'::regclass)
      and not t.tgisinternal
  loop
    if not r.prosecdef then
      execute format('alter function %s security definer', r.oid::regprocedure);
      execute format('alter function %s set search_path = public', r.oid::regprocedure);
      raise notice 'Fungsi trigger % diubah menjadi security definer.', r.proname;
    end if;
  end loop;
end $$;

-- 3. daily_logs
alter table public.daily_logs enable row level security;

drop policy if exists "tt_daily_logs_select_farm" on public.daily_logs;
create policy "tt_daily_logs_select_farm" on public.daily_logs
  for select to authenticated
  using (public.tt_farm_role(farm_id) in ('super_admin', 'pekerja'));

drop policy if exists "tt_daily_logs_insert_worker" on public.daily_logs;
create policy "tt_daily_logs_insert_worker" on public.daily_logs
  for insert to authenticated
  with check (
    public.tt_farm_role(farm_id) = 'pekerja'
    and created_by = auth.uid()
    and public.tt_kandang_in_farm(kandang_id, farm_id)
  );

drop policy if exists "tt_daily_logs_update_worker_today" on public.daily_logs;
create policy "tt_daily_logs_update_worker_today" on public.daily_logs
  for update to authenticated
  using (
    public.tt_farm_role(farm_id) = 'pekerja'
    and created_by = auth.uid()
    and log_date = public.tt_today_wib()
  )
  with check (
    public.tt_farm_role(farm_id) = 'pekerja'
    and created_by = auth.uid()
    and log_date = public.tt_today_wib()
    and public.tt_kandang_in_farm(kandang_id, farm_id)
  );

drop policy if exists "tt_daily_logs_admin_all" on public.daily_logs;
create policy "tt_daily_logs_admin_all" on public.daily_logs
  for all to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin')
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_daily_logs_select_guard" on public.daily_logs;
create policy "tt_daily_logs_select_guard" on public.daily_logs
  as restrictive
  for select to authenticated
  using (public.tt_farm_role(farm_id) in ('super_admin', 'pekerja'));

drop policy if exists "tt_daily_logs_insert_guard" on public.daily_logs;
create policy "tt_daily_logs_insert_guard" on public.daily_logs
  as restrictive
  for insert to authenticated
  with check (
    public.tt_farm_role(farm_id) = 'super_admin'
    or (
      public.tt_farm_role(farm_id) = 'pekerja'
      and created_by = auth.uid()
      and public.tt_kandang_in_farm(kandang_id, farm_id)
    )
  );

drop policy if exists "tt_daily_logs_update_guard" on public.daily_logs;
create policy "tt_daily_logs_update_guard" on public.daily_logs
  as restrictive
  for update to authenticated
  using (
    public.tt_farm_role(farm_id) = 'super_admin'
    or (
      public.tt_farm_role(farm_id) = 'pekerja'
      and created_by = auth.uid()
      and log_date = public.tt_today_wib()
    )
  )
  with check (
    public.tt_farm_role(farm_id) = 'super_admin'
    or (
      public.tt_farm_role(farm_id) = 'pekerja'
      and created_by = auth.uid()
      and log_date = public.tt_today_wib()
      and public.tt_kandang_in_farm(kandang_id, farm_id)
    )
  );

drop policy if exists "tt_daily_logs_delete_guard" on public.daily_logs;
create policy "tt_daily_logs_delete_guard" on public.daily_logs
  as restrictive
  for delete to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin');

create or replace function public.tt_guard_worker_daily_log_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.tt_farm_role(old.farm_id) = 'pekerja' then
    if new.farm_id is distinct from old.farm_id then
      raise exception 'Farm laporan tidak boleh diubah.' using errcode = '42501';
    end if;
    if new.created_by is distinct from old.created_by then
      raise exception 'Pembuat laporan tidak boleh diubah.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.tt_guard_worker_daily_log_update() from public, anon, authenticated;

drop trigger if exists tt_guard_worker_daily_log_update on public.daily_logs;
create trigger tt_guard_worker_daily_log_update
  before update on public.daily_logs
  for each row execute function public.tt_guard_worker_daily_log_update();

-- 4. financial_transactions
alter table public.financial_transactions enable row level security;

drop policy if exists "tt_financial_transactions_select_worker_own" on public.financial_transactions;
create policy "tt_financial_transactions_select_worker_own" on public.financial_transactions
  for select to authenticated
  using (
    public.tt_farm_role(farm_id) = 'pekerja'
    and created_by = auth.uid()
  );

drop policy if exists "tt_financial_transactions_insert_worker" on public.financial_transactions;
create policy "tt_financial_transactions_insert_worker" on public.financial_transactions
  for insert to authenticated
  with check (
    public.tt_farm_role(farm_id) = 'pekerja'
    and created_by = auth.uid()
    and (kandang_id is null or public.tt_kandang_in_farm(kandang_id, farm_id))
  );

drop policy if exists "tt_financial_transactions_admin_all" on public.financial_transactions;
create policy "tt_financial_transactions_admin_all" on public.financial_transactions
  for all to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin')
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_financial_transactions_select_guard" on public.financial_transactions;
create policy "tt_financial_transactions_select_guard" on public.financial_transactions
  as restrictive
  for select to authenticated
  using (
    public.tt_farm_role(farm_id) = 'super_admin'
    or (
      public.tt_farm_role(farm_id) = 'pekerja'
      and created_by = auth.uid()
    )
  );

drop policy if exists "tt_financial_transactions_insert_guard" on public.financial_transactions;
create policy "tt_financial_transactions_insert_guard" on public.financial_transactions
  as restrictive
  for insert to authenticated
  with check (
    public.tt_farm_role(farm_id) = 'super_admin'
    or (
      public.tt_farm_role(farm_id) = 'pekerja'
      and created_by = auth.uid()
      and (kandang_id is null or public.tt_kandang_in_farm(kandang_id, farm_id))
    )
  );

drop policy if exists "tt_financial_transactions_update_guard" on public.financial_transactions;
create policy "tt_financial_transactions_update_guard" on public.financial_transactions
  as restrictive
  for update to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin')
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_financial_transactions_delete_guard" on public.financial_transactions;
create policy "tt_financial_transactions_delete_guard" on public.financial_transactions
  as restrictive
  for delete to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin');

-- 5. kandangs: semua anggota farm boleh baca, hanya super_admin boleh tulis
alter table public.kandangs enable row level security;

drop policy if exists "tt_kandangs_select_farm" on public.kandangs;
create policy "tt_kandangs_select_farm" on public.kandangs
  for select to authenticated
  using (public.tt_farm_role(farm_id) in ('super_admin', 'pekerja'));

drop policy if exists "tt_kandangs_admin_all" on public.kandangs;
create policy "tt_kandangs_admin_all" on public.kandangs
  for all to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin')
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_kandangs_select_guard" on public.kandangs;
create policy "tt_kandangs_select_guard" on public.kandangs
  as restrictive
  for select to authenticated
  using (public.tt_farm_role(farm_id) in ('super_admin', 'pekerja'));

drop policy if exists "tt_kandangs_insert_guard" on public.kandangs;
create policy "tt_kandangs_insert_guard" on public.kandangs
  as restrictive
  for insert to authenticated
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_kandangs_update_guard" on public.kandangs;
create policy "tt_kandangs_update_guard" on public.kandangs
  as restrictive
  for update to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin')
  with check (public.tt_farm_role(farm_id) = 'super_admin');

drop policy if exists "tt_kandangs_delete_guard" on public.kandangs;
create policy "tt_kandangs_delete_guard" on public.kandangs
  as restrictive
  for delete to authenticated
  using (public.tt_farm_role(farm_id) = 'super_admin');
