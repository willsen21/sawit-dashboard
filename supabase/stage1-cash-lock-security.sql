-- Tahap 1: batasi data owner dan tegakkan status kas tertutup di database.
-- Tinjau lalu jalankan manual di Supabase SQL Editor setelah aplikasi yang cocok diterbitkan.
-- Skrip ini tidak mengubah atau menghapus baris data.

begin;

-- Kunci role profil dari perubahan lewat klien. Perubahan role tetap dilakukan lewat
-- pengelolaan akun tepercaya di Supabase, bukan dari browser aplikasi.
alter table public.app_records
  drop constraint if exists app_records_collection_check;
alter table public.app_records
  add constraint app_records_collection_check check (collection in (
    'suppliers', 'transactions', 'dailyCash', 'topups', 'cashLoans', 'auditLogs',
    'cancellationRequests', 'cashUnlockRequests', 'harvestSchedules',
    'operationalExpenses', 'payrolls', 'privateFarms', 'rubberRecords', 'rubberFactorySales',
    'stoneStock', 'stoneSales', 'stoneUses', 'pineappleStock', 'pineappleSales', 'cashOpeningNotes'
  ));

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, username, active) on public.profiles to authenticated;

-- Admin hanya membaca data operasional bersama. auditLogs dikeluarkan karena isinya
-- mencakup tindakan owner. Data privateFarms, rubber*, harvestSchedules,
-- operationalExpenses, dan payrolls tetap hanya dapat dibaca owner.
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
      'cancellationRequests', 'cashUnlockRequests',
      'stoneStock', 'stoneSales', 'stoneUses', 'pineappleStock', 'pineappleSales', 'cashOpeningNotes'
    )
  )
);

-- Catatan rekonsiliasi kas hanya dokumentasi; tidak ikut dihitung ke saldo.
drop policy if exists "owner and admin insert allowed records" on public.app_records;
create policy "owner and admin insert allowed records"
on public.app_records for insert to authenticated
with check (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection in (
      'transactions', 'dailyCash', 'topups', 'cashLoans', 'auditLogs',
      'cancellationRequests', 'cashUnlockRequests', 'stoneSales', 'stoneUses',
      'pineappleSales', 'cashOpeningNotes'
    )
  )
);

-- Admin tetap dapat menutup kas harian, namun semua edit transaksi hanya oleh owner.
drop policy if exists "owner and admin update allowed records" on public.app_records;
create policy "owner and admin update allowed records"
on public.app_records for update to authenticated
using (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection = 'dailyCash'
  )
)
with check (
  (select public.current_kebunkas_role()) = 'owner'
  or (
    (select public.current_kebunkas_role()) = 'admin'
    and collection = 'dailyCash'
  )
);

create or replace function public.guard_kebunkas_admin_record_updates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_date text;
begin
  if (select public.current_kebunkas_role()) <> 'admin' then
    return new;
  end if;

  if tg_op = 'INSERT' and new.collection = 'dailyCash' then
    raise exception 'Admin tidak dapat membuat kas awal langsung; kas awal harus disetujui owner.';
  end if;

  if tg_op = 'UPDATE' and old.collection = 'dailyCash' then
    if (old.data -> 'initialAmount') is distinct from (new.data -> 'initialAmount') then
      raise exception 'Admin tidak dapat mengubah nominal kas awal; perubahan harus disetujui owner.';
    end if;
    if old.data ->> 'status' = 'locked' or new.data ->> 'status' is distinct from 'locked' then
      raise exception 'Admin hanya dapat menutup kas yang masih terbuka. Pembukaan kembali harus disetujui owner.';
    end if;
    if (old.data - array['status','countedCash','systemCashAtClose','cashDifference','stoneCapitalExcludedFromCash','closedAt','closedBy'])
       is distinct from
       (new.data - array['status','countedCash','systemCashAtClose','cashDifference','stoneCapitalExcludedFromCash','closedAt','closedBy']) then
      raise exception 'Admin hanya dapat mencatat penutupan kas.';
    end if;
  end if;

  if tg_op = 'INSERT' and new.collection = 'transactions' then
    target_date := new.data ->> 'date';
    if exists (
      select 1 from public.app_records cash
      where cash.collection = 'dailyCash'
        and cash.data ->> 'date' = target_date
        and cash.data ->> 'status' = 'locked'
    ) then
      raise exception 'Kas tanggal transaksi sudah ditutup. Ajukan buka kas kepada owner.';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.collection = 'transactions' then
    raise exception 'Admin tidak dapat mengubah transaksi; perubahan hanya dapat dilakukan owner.';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_kebunkas_admin_record_updates on public.app_records;
create trigger guard_kebunkas_admin_record_updates
before insert or update on public.app_records
for each row execute function public.guard_kebunkas_admin_record_updates();
revoke all on function public.guard_kebunkas_admin_record_updates() from public, anon, authenticated;

commit;
