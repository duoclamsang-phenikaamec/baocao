begin;
alter table dls_private.attendance add column if not exists morning_status text;
alter table dls_private.attendance add column if not exists afternoon_status text;

update dls_private.attendance
set morning_status=case when value>=0.5 then 'work' else 'off' end,
    afternoon_status=case when value=1 then 'work' else 'off' end
where morning_status is null or afternoon_status is null;

alter table dls_private.attendance alter column morning_status set not null;
alter table dls_private.attendance alter column afternoon_status set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='dls_private.attendance'::regclass and conname='attendance_shift_status_check') then
    alter table dls_private.attendance add constraint attendance_shift_status_check
      check (morning_status in ('off','work','consultation') and afternoon_status in ('off','work','consultation'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='dls_private.attendance'::regclass and conname='attendance_shift_value_check') then
    alter table dls_private.attendance add constraint attendance_shift_value_check
      check (value=(case when morning_status='work' then 0.5 else 0 end)+(case when afternoon_status='work' then 0.5 else 0 end));
  end if;
end $$;

create or replace function dls_private.sync_attendance_shifts() returns trigger
language plpgsql set search_path=pg_catalog,dls_private as $$
declare legacy_write boolean;
begin
  legacy_write := new.morning_status is null and new.afternoon_status is null;
  if tg_op='UPDATE' then
    if new.morning_status is not distinct from old.morning_status and new.afternoon_status is not distinct from old.afternoon_status and new.value is distinct from old.value then
      if old.morning_status='consultation' or old.afternoon_status='consultation' then
        raise exception 'Legacy attendance update would overwrite a consultation shift' using errcode='23514';
      end if;
      legacy_write := true;
    end if;
  end if;
  if legacy_write then
    if new.value is null or new.value not in (0,0.5,1) then
      raise exception 'Invalid attendance value' using errcode='23514';
    end if;
    new.morning_status := case when new.value>=0.5 then 'work' else 'off' end;
    new.afternoon_status := case when new.value=1 then 'work' else 'off' end;
  end if;
  if new.morning_status is null or new.afternoon_status is null or new.morning_status not in ('off','work','consultation') or new.afternoon_status not in ('off','work','consultation') then
    raise exception 'Invalid attendance shift status' using errcode='23514';
  end if;
  new.value := (case when new.morning_status='work' then 0.5 else 0 end)+(case when new.afternoon_status='work' then 0.5 else 0 end);
  return new;
end $$;

drop trigger if exists attendance_sync_shifts on dls_private.attendance;
create trigger attendance_sync_shifts
before insert or update of value,morning_status,afternoon_status on dls_private.attendance
for each row execute function dls_private.sync_attendance_shifts();

revoke all on function dls_private.sync_attendance_shifts() from public,anon,authenticated;
commit;
