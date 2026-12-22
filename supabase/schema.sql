-- Kebun Kas cloud data bootstrap.
-- Run this in Supabase SQL Editor after creating Auth users for the owner/admin.
-- Do not put a Supabase secret/service_role key in the browser application.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  username text unique,
  email text not null unique,
  role text not null check (role in ('owner', 'admin')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.app_records (
  collection text not null check (collection in (
    'suppliers', 'transactions', 'dailyCash', 'topups', 'cashLoans', 'auditLogs',
    'cancellationRequests', 'cashUnlockRequests', 'harvestSchedules',
    'operationalExpenses', 'payrolls', 'privateFarms', 'rubberRecords', 'rubberFactorySales', 'stoneStock', 'stoneSales', 'stoneUses',
    'pineappleStock', 'pineappleSales', 'cashOpeningNotes'
  )),
  record_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  check (record_id = data ->> 'id'),
  primary key (collection, record_id)
);

-- CREATE TABLE IF NOT EXISTS does not change constraints on an existing table.
-- Reapply the allowed collection list so upgrades accept newer app records.
begin;

alter table public.app_records
  drop constraint if exists app_records_collection_check;

alter table public.app_records
  add constraint app_records_collection_check check (collection in (
    'suppliers', 'transactions', 'dailyCash', 'topups', 'cashLoans', 'auditLogs',
    'cancellationRequests', 'cashUnlockRequests', 'harvestSchedules',
    'operationalExpenses', 'payrolls', 'privateFarms', 'rubberRecords', 'rubberFactorySales',
    'stoneStock', 'stoneSales', 'stoneUses', 'pineappleStock', 'pineappleSales', 'cashOpeningNotes'
  ));

commit;

create index if not exists app_records_collection_idx on public.app_records (collection);

create or replace function public.current_kebunkas_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.active = true
  limit 1;
$$;

alter table public.profiles enable row level security;
alter table public.app_records enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.app_records from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, username, active) on public.profiles to authenticated;
grant select, insert, update, delete on public.app_records to authenticated;
grant execute on function public.current_kebunkas_role() to authenticated;
revoke all on function public.current_kebunkas_role() from public, anon;
grant execute on function public.current_kebunkas_role() to authenticated;

drop policy if exists "profiles read self or owner" on public.profiles;
create policy "profiles read self or owner"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.current_kebunkas_role()) = 'owner');

drop policy if exists "owner manages profile status" on public.profiles;
create policy "owner manages profile status"
on public.profiles for update to authenticated
using ((select public.current_kebunkas_role()) = 'owner')
with check ((select public.current_kebunkas_role()) = 'owner');

drop policy if exists "active members read app records" on public.app_records;
create policy "active members read app records"
on public.app_records for select to authenticated
using (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection in (
      'suppliers', 'transactions', 'dailyCash', 'topups', 'cashLoans',
      'auditLogs', 'cancellationRequests', 'cashUnlockRequests', 'stoneStock', 'stoneSales', 'stoneUses', 'pineappleStock', 'pineappleSales', 'cashOpeningNotes'
    )
  )
);

drop policy if exists "owner and admin insert allowed records" on public.app_records;
create policy "owner and admin insert allowed records"
on public.app_records for insert to authenticated
with check (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection in (
      'transactions', 'dailyCash', 'topups', 'cashLoans', 'auditLogs',
      'cancellationRequests', 'cashUnlockRequests', 'stoneSales', 'stoneUses', 'pineappleSales'
    )
  )
);

drop policy if exists "owner and admin update allowed records" on public.app_records;
create policy "owner and admin update allowed records"
on public.app_records for update to authenticated
using (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection in ('transactions', 'dailyCash')
  )
)
with check (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection in ('transactions', 'dailyCash')
  )
);

drop policy if exists "owner and admin delete allowed records" on public.app_records;
create policy "owner and admin delete allowed records"
on public.app_records for delete to authenticated
using (
  (select public.current_kebunkas_role()) = 'owner'
);

-- Admins can create purchase records, but all changes to existing records are owner-managed.
create or replace function public.guard_kebunkas_admin_record_updates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.current_kebunkas_role()) = 'admin'
     and tg_op = 'INSERT'
     and new.collection = 'dailyCash' then
    raise exception 'Admin tidak dapat membuat kas awal langsung; kas awal harus disetujui owner.';
  end if;

  if (select public.current_kebunkas_role()) = 'admin'
     and tg_op = 'UPDATE'
     and old.collection = 'dailyCash'
     and (old.data -> 'initialAmount') is distinct from (new.data -> 'initialAmount') then
    raise exception 'Admin tidak dapat mengubah nominal kas awal; perubahan harus disetujui owner.';
  end if;

  if (select public.current_kebunkas_role()) = 'admin'
     and tg_op = 'UPDATE'
     and old.collection = 'transactions'
     and old.data is distinct from new.data then
    raise exception 'Admin tidak dapat mengedit catatan pembelian; hanya owner yang dapat mengubah data transaksi.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_kebunkas_admin_record_updates on public.app_records;
create trigger guard_kebunkas_admin_record_updates
before insert or update on public.app_records
for each row execute function public.guard_kebunkas_admin_record_updates();
revoke all on function public.guard_kebunkas_admin_record_updates() from public, anon, authenticated;

-- Realtime is used for changes made on another signed-in device.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'app_records'
  ) then
    alter publication supabase_realtime add table public.app_records;
  end if;
end $$;
