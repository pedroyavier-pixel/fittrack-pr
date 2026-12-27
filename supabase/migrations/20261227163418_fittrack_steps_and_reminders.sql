-- V2. Preserve the original job, subscriptions, records and grants.
begin;
create table public.fittrack_step_devices (
 user_id uuid primary key references auth.users(id) on delete cascade,
 token_hash text not null unique check (length(token_hash)=64),
 paired_at timestamptz not null default now(),
 window_at timestamptz not null default now(), hits integer not null default 0
);
create table public.fittrack_step_days (
 user_id uuid not null references auth.users(id) on delete cascade,
 local_date date not null,
 source text not null check(source='ios_shortcuts'),
 steps integer not null check(steps between 0 and 200000),
 observed_at timestamptz not null, received_at timestamptz not null default now(),
 primary key(user_id,local_date,source)
);
alter table public.fittrack_step_devices enable row level security;
alter table public.fittrack_step_days enable row level security;
revoke all on public.fittrack_step_devices, public.fittrack_step_days from public, anon, authenticated;
grant select on public.fittrack_step_days to authenticated;
grant all on public.fittrack_step_days,public.fittrack_step_devices to service_role;
create policy owner_read_steps on public.fittrack_step_days for select to authenticated using((select auth.uid())=user_id);
create policy server_devices on public.fittrack_step_devices to service_role using(true) with check(true);

create function public.fittrack_import_steps(p_hash text,p_date date,p_steps integer,p_at timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
declare device public.fittrack_step_devices%rowtype;
begin
 select * into device from public.fittrack_step_devices where token_hash=p_hash for update;
 if not found then return 'unauthorized'; end if;
 if device.window_at <= now()-interval '1 minute' then
   update public.fittrack_step_devices set window_at=now(),hits=1 where user_id=device.user_id;
 elsif device.hits>=12 then return 'limited';
 else update public.fittrack_step_devices set hits=hits+1 where user_id=device.user_id;
 end if;
 if p_date is null or p_steps is null or p_at is null or p_steps not between 0 and 200000
   or p_at>now()+interval '2 minutes' or p_date>(p_at at time zone 'America/Puerto_Rico')::date
   or p_date>(now() at time zone 'America/Puerto_Rico')::date
   or p_date<(now() at time zone 'America/Puerto_Rico')::date-7 then return 'invalid'; end if;
 insert into public.fittrack_step_days as d(user_id,local_date,source,steps,observed_at)
 values (device.user_id,p_date,'ios_shortcuts',p_steps,p_at)
 on conflict (user_id,local_date,source) do update
 set steps=excluded.steps,observed_at=excluded.observed_at,received_at=now()
 where d.observed_at<excluded.observed_at;
 if not found then return 'unchanged'; end if;
 return 'saved';
end $$;
revoke all on function public.fittrack_import_steps(text,date,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.fittrack_import_steps(text,date,integer,timestamptz) to service_role;

alter table public.fittrack_push_subscriptions add column push_keys jsonb;
alter table public.fittrack_push_deliveries drop constraint fittrack_push_deliveries_slot_check;
alter table public.fittrack_push_deliveries add constraint fittrack_push_deliveries_slot_check check (slot between 0 and 23);
create table public.fittrack_push_tests (
 subscription_id uuid primary key references public.fittrack_push_subscriptions(id) on delete cascade,
 last_at timestamptz not null default now()
);
alter table public.fittrack_push_tests enable row level security;
revoke all on public.fittrack_push_tests from public,anon,authenticated;
grant all on public.fittrack_push_tests to service_role;
create policy server_tests on public.fittrack_push_tests to service_role using(true) with check(true);
create function public.fittrack_allow_test(p_id uuid) returns boolean
language sql volatile security invoker set search_path='' as $$
 with claim as (
 insert into public.fittrack_push_tests as t(subscription_id) values(p_id)
 on conflict(subscription_id) do update set last_at=now() where t.last_at<=now()-interval '1 minute' returning 1
 )select exists(select from claim);
$$;

-- Return only a neutral message kind. No private profile fields leave the database.
create function public.fittrack_push_kind(p_id uuid,p_at timestamptz default now()) returns text
language plpgsql stable security invoker set search_path='' as $$
declare
 pr timestamp:=p_at at time zone 'America/Puerto_Rico';
 d date:=pr::date;
 h text:=extract(hour from pr)::integer::text;
 u uuid; prefs jsonb; days jsonb; plan_day text; goal int; completed int; trained_today boolean;
begin
 if extract(minute from pr)>=10 then return null; end if;
 select user_id into u from public.fittrack_push_subscriptions where id=p_id and enabled;
 if u is null then return null; end if;
 select data into prefs from public.fittrack_user_profiles where user_id=u and deleted_at is null;
 if prefs->>'guideBlocked'='true' or prefs#>>'{trainingPrefs,alarm}'='true' or prefs#>>'{reminders,paused}'='true' then return null; end if;
 if exists(select from public.fittrack_workout_sessions w where w.user_id=u and w.deleted_at is null
    and coalesce(w.data->>'startedAt','')<>'' and coalesce(w.data->>'endedAt',w.data->>'finishedAt','')=''
    and w.local_date<=d) then return null; end if;
 if h='12' and extract(dow from pr)=0 and prefs#>>'{reminders,weekly}'='true' then return 'weekly'; end if;
 if h='15' and prefs#>>'{reminders,walk}'='true' and exists(
   select from public.fittrack_step_days where user_id=u and local_date=d and observed_at between p_at-interval '3 hours' and p_at
 ) then return 'walk'; end if;
 if h not in(coalesce(prefs#>>'{reminders,first}','17'),coalesce(prefs#>>'{reminders,second}','20')) then return null; end if;
 plan_day:=coalesce(prefs->'moves'->>d::text,extract(dow from pr)::integer::text);
 days:=prefs#>'{reminders,days}';
 if jsonb_typeof(days)='array' then
   if not exists(select from jsonb_array_elements_text(days) x where x=plan_day) then return null; end if;
   goal:=jsonb_array_length(days);
 else
   select count(distinct data->>'day') into goal from public.fittrack_workout_plans where user_id=u and deleted_at is null and data->>'type'='strength';
   if goal=0 then goal:=4; end if;
 end if;
 if coalesce((select data->>'type' from public.fittrack_workout_plans
    where user_id=u and deleted_at is null and data->>'day'=plan_day order by updated_at desc limit 1),
    case when plan_day in ('1','2','4','5') then 'strength' else 'rest' end)<>'strength' then return null; end if;
 select count(*),bool_or(local_date=d) into completed,trained_today
 from public.fittrack_workout_sessions where user_id=u and deleted_at is null
 and local_date between date_trunc('week',pr)::date and d
 and coalesce(data->>'endedAt',data->>'finishedAt','')<>''
 and coalesce(data->>'strengthComplete','true')='true'
 and (coalesce(data#>>'{plan,type}','strength')='strength' or data->>'externalStrength'='true');
 if trained_today or completed>=goal then return null; end if;
 if h=coalesce(prefs#>>'{reminders,first}','17') then return 'first'; end if;
 return 'second';
end $$;
create or replace function public.fittrack_claim_push(p_at timestamptz default now())
returns table(id uuid,user_id uuid,endpoint text,pr_date date,slot integer)
language sql volatile security invoker set search_path='' as $$
 with due as materialized (
 select s.id,s.user_id,s.endpoint,(p_at at time zone 'America/Puerto_Rico')::date as pr_date,
 extract(hour from p_at at time zone 'America/Puerto_Rico')::integer as slot
 from public.fittrack_push_subscriptions s where s.enabled and public.fittrack_push_kind(s.id,p_at) is not null
 ), claimed as (
 insert into public.fittrack_push_deliveries(subscription_id,pr_date,slot)
 select d.id,d.pr_date,d.slot from due d on conflict do nothing returning subscription_id
 ) select d.* from due d join claimed c on c.subscription_id=d.id;
$$;
revoke all on function public.fittrack_push_kind(uuid,timestamptz),public.fittrack_allow_test(uuid) from public,anon,authenticated;
grant execute on function public.fittrack_push_kind(uuid,timestamptz),public.fittrack_allow_test(uuid) to service_role;
-- Reuse the exact existing command and authentication. No new cron job.
do $$ declare j bigint;
begin
 select jobid into strict j from cron.job where jobname='fittrack-workout-push';
 perform cron.alter_job(j,schedule:='0 * * * *');
end $$;
notify pgrst,'reload schema';
commit;
