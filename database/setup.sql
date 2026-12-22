-- UNZIP ADVENT V7 — AUTH REQUIRED — Supabase SQL Editor
-- Safe to run again. No existing unrelated tables are modified.
begin;
create table if not exists public.unzip_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.unzip_admins enable row level security;
revoke all on public.unzip_admins from anon, authenticated;

create table if not exists public.unzip_drops (
  position smallint primary key check (position between 1 and 4),
  title text not null default '' check (char_length(title)<=120),
  description_ro text not null default '' check (char_length(description_ro)<=6000),
  description_en text not null default '' check (char_length(description_en)<=6000),
  tagline_ro text not null default '' check (char_length(tagline_ro)<=300),
  tagline_en text not null default '' check (char_length(tagline_en)<=300),
  price numeric(10,2) check (price is null or price between 0 and 999999.99),
  edition integer check (edition is null or edition between 1 and 100000),
  sold_count integer not null default 0 check (sold_count between 0 and 100000),
  unlock_goal integer not null default 10 check (unlock_goal between 1 and 100000),
  unlocked_at timestamptz,
  image_path text,
  teaser_path text,
  image_asset text,
  teaser_asset text
);
alter table public.unzip_drops enable row level security;
revoke all on public.unzip_drops from anon, authenticated;
grant select on public.unzip_drops to authenticated;
revoke update(title,description_ro,description_en,tagline_ro,tagline_en,price,edition,unlock_goal,image_path,teaser_path,image_asset,teaser_asset) on public.unzip_drops from authenticated;

create or replace function public.unzip_is_owner() returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (select 1 from public.unzip_admins where user_id=auth.uid());
$$;
revoke all on function public.unzip_is_owner() from public, anon, authenticated;
grant execute on function public.unzip_is_owner() to authenticated;
drop policy if exists "unzip owner reads drops" on public.unzip_drops;
create policy "unzip owner reads drops" on public.unzip_drops for select to authenticated using (public.unzip_is_owner());
drop policy if exists "unzip owner edits drops" on public.unzip_drops;
-- All edits use an owner-only RPC so sale and product changes are serialized.

-- Once unlocked, a drop never closes due to subsequent counter corrections.
create or replace function public.unzip_reconcile() returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare p integer;
begin
  -- Serializes concurrent reveal operations across four rows.
  perform pg_advisory_xact_lock(57349104);
  for p in 2..4 loop
    update public.unzip_drops d set unlocked_at=now()
    where d.position=p and d.unlocked_at is null and exists (
      select 1 from public.unzip_drops prev where prev.position=p-1 and prev.unlocked_at is not null and prev.sold_count>=prev.unlock_goal
    );
  end loop;
end;
$$;
revoke all on function public.unzip_reconcile() from public, anon, authenticated;
create or replace function public.unzip_reconcile_trigger() returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
begin perform public.unzip_reconcile();return new;end;
$$;
revoke all on function public.unzip_reconcile_trigger() from public, anon, authenticated;
drop trigger if exists unzip_reconcile_after_update on public.unzip_drops;
create trigger unzip_reconcile_after_update after update of sold_count,unlock_goal on public.unzip_drops
for each row execute function public.unzip_reconcile_trigger();

-- Product edits and counter edits take the same lock *before* touching any row.
create or replace function public.unzip_update_product(p_position integer,p_fields jsonb) returns void language plpgsql security definer
set search_path=public,pg_temp as $$
begin
  if not public.unzip_is_owner() then raise exception 'Owner access required' using errcode='42501';end if;
  if p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'Invalid product data';end if;
  if p_fields->>'image_path' is not null and p_fields->>'image_path' not like ('originals/'||p_position||'/%') then raise exception 'Invalid original image path';end if;
  if p_fields->>'teaser_path' is not null and p_fields->>'teaser_path' not like ('teasers/'||p_position||'/%') then raise exception 'Invalid teaser image path';end if;
  perform pg_advisory_xact_lock(57349104);
  update public.unzip_drops d set
    title=case when p_fields ? 'title' then coalesce(p_fields->>'title','') else d.title end,
    description_ro=case when p_fields ? 'description_ro' then coalesce(p_fields->>'description_ro','') else d.description_ro end,
    description_en=case when p_fields ? 'description_en' then coalesce(p_fields->>'description_en','') else d.description_en end,
    tagline_ro=case when p_fields ? 'tagline_ro' then coalesce(p_fields->>'tagline_ro','') else d.tagline_ro end,
    tagline_en=case when p_fields ? 'tagline_en' then coalesce(p_fields->>'tagline_en','') else d.tagline_en end,
    price=case when p_fields ? 'price' then (p_fields->>'price')::numeric else d.price end,
    edition=case when p_fields ? 'edition' then (p_fields->>'edition')::integer else d.edition end,
    unlock_goal=case when p_fields ? 'unlock_goal' then (p_fields->>'unlock_goal')::integer else d.unlock_goal end,
    image_path=case when p_fields ? 'image_path' then p_fields->>'image_path' else d.image_path end,
    teaser_path=case when p_fields ? 'teaser_path' then p_fields->>'teaser_path' else d.teaser_path end,
    image_asset=case when p_fields ? 'image_asset' then p_fields->>'image_asset' else d.image_asset end,
    teaser_asset=case when p_fields ? 'teaser_asset' then p_fields->>'teaser_asset' else d.teaser_asset end
  where d.position=p_position;
  if not found then raise exception 'Invalid drop';end if;
end;
$$;
revoke all on function public.unzip_update_product(integer,jsonb) from public, anon, authenticated;
grant execute on function public.unzip_update_product(integer,jsonb) to authenticated;

create or replace function public.unzip_add_sales(p_position integer,p_delta integer) returns integer language plpgsql security definer
set search_path=public,pg_temp as $$
declare result integer;
begin
  if not public.unzip_is_owner() then raise exception 'Owner access required' using errcode='42501';end if;
  if p_delta is null or p_delta not between -100000 and 100000 then raise exception 'Invalid sale adjustment';end if;
  perform pg_advisory_xact_lock(57349104);
  update public.unzip_drops set sold_count=greatest(0,least(100000,sold_count+p_delta))
  where position=p_position and unlocked_at is not null returning sold_count into result;
  if not found then raise exception 'Drop is not unlocked';end if;
  return result;
end;
$$;
revoke all on function public.unzip_add_sales(integer,integer) from public, anon, authenticated;
grant execute on function public.unzip_add_sales(integer,integer) to authenticated;

create or replace function public.unzip_set_sales(p_position integer,p_count integer) returns integer language plpgsql security definer
set search_path=public,pg_temp as $$
declare result integer;
begin
  if not public.unzip_is_owner() then raise exception 'Owner access required' using errcode='42501';end if;
  if p_count is null or p_count not between 0 and 100000 then raise exception 'Invalid count';end if;
  perform pg_advisory_xact_lock(57349104);
  update public.unzip_drops set sold_count=p_count where position=p_position and unlocked_at is not null returning sold_count into result;
  if not found then raise exception 'Drop is not unlocked';end if;
  return result;
end;
$$;
revoke all on function public.unzip_set_sales(integer,integer) from public, anon, authenticated;
grant execute on function public.unzip_set_sales(integer,integer) to authenticated;

create or replace function public.unzip_open_drop(p_position integer) returns void language plpgsql security definer
set search_path=public,pg_temp as $$
begin
  if not public.unzip_is_owner() then raise exception 'Owner access required' using errcode='42501';end if;
  perform pg_advisory_xact_lock(57349104);
  if p_position not between 2 and 4 or not exists(select 1 from public.unzip_drops where position=p_position-1 and unlocked_at is not null) then
    raise exception 'Open the preceding drop first';
  end if;
  update public.unzip_drops set unlocked_at=coalesce(unlocked_at,now()) where position=p_position;
  perform public.unzip_reconcile();
end;
$$;
revoke all on function public.unzip_open_drop(integer) from public, anon, authenticated;
grant execute on function public.unzip_open_drop(integer) to authenticated;

-- Public endpoint exposes only the safe fields of locked products.
create or replace function public.unzip_public_calendar() returns table (
  position smallint,is_unlocked boolean,title text,description_ro text,description_en text,tagline_ro text,tagline_en text,
  price numeric,edition integer,sold_count integer,unlock_goal integer,image_path text,image_asset text,teaser_path text,teaser_asset text
) language sql stable security definer set search_path=public,pg_temp as $$
  select d.position,d.unlocked_at is not null,
    case when d.unlocked_at is not null then d.title end,
    case when d.unlocked_at is not null then d.description_ro end,
    case when d.unlocked_at is not null then d.description_en end,
    case when d.unlocked_at is not null then d.tagline_ro end,
    case when d.unlocked_at is not null then d.tagline_en end,
    case when d.unlocked_at is not null then d.price end,
    case when d.unlocked_at is not null then d.edition end,
    case when d.unlocked_at is not null then d.sold_count end,
    case when d.unlocked_at is not null then d.unlock_goal end,
    case when d.unlocked_at is not null then d.image_path end,
    case when d.unlocked_at is not null then d.image_asset end,
    d.teaser_path,d.teaser_asset
  from public.unzip_drops d order by d.position;
$$;
revoke all on function public.unzip_public_calendar() from public, anon, authenticated;
grant execute on function public.unzip_public_calendar() to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('unzip-drop-images','unzip-drop-images',false,5242880,array['image/webp','image/png','image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Original images are private until unlocked. Only reduced, blurred teaser images can be read before reveal.
create or replace function public.unzip_can_read_asset(p_name text) returns boolean language sql stable security definer
set search_path=public,pg_temp as $$
 select exists (select 1 from public.unzip_drops d where d.teaser_path=p_name or (d.image_path=p_name and d.unlocked_at is not null))
$$;
revoke all on function public.unzip_can_read_asset(text) from public, anon, authenticated;
grant execute on function public.unzip_can_read_asset(text) to anon,authenticated;
drop policy if exists "unzip public permitted images" on storage.objects;
create policy "unzip public permitted images" on storage.objects for select to anon,authenticated
using(bucket_id='unzip-drop-images' and public.unzip_can_read_asset(name));
drop policy if exists "unzip owner reads images" on storage.objects;
create policy "unzip owner reads images" on storage.objects for select to authenticated
using(bucket_id='unzip-drop-images' and public.unzip_is_owner());
drop policy if exists "unzip owner uploads images" on storage.objects;
create policy "unzip owner uploads images" on storage.objects for insert to authenticated
with check(bucket_id='unzip-drop-images' and public.unzip_is_owner() and (name like 'originals/%' or name like 'teasers/%'));
drop policy if exists "unzip owner deletes images" on storage.objects;
create policy "unzip owner deletes images" on storage.objects for delete to authenticated
using(bucket_id='unzip-drop-images' and public.unzip_is_owner());

insert into public.unzip_drops(position,title,description_ro,description_en,tagline_ro,tagline_en,price,edition,unlock_goal,unlocked_at,image_asset,teaser_asset)
values
(1,'THE ABYSS','Este o creatură fantastică, pictată manual și conservată într-un recipient de sticlă.'||chr(10)||chr(10)||'Fiecare exemplar are mici particularități, iar fiecare piesă este numerotată individual.',
'A fantastical creature, hand-painted and preserved in a glass container.'||chr(10)||chr(10)||'Each specimen has its own small variations, and every piece is individually numbered.',
'Unele descoperiri merită păstrate.','Some discoveries are worth keeping.',null,10,10,now(),'assets/images/the-abyss.webp',null),
(2,'THE MISCHIEF','','','','',null,null,10,null,'assets/images/002.png','assets/images/002-teaser.webp'),
(3,'','','','','',null,null,10,null,null,null),
(4,'','','','','',null,null,10,null,null,null)
on conflict(position) do nothing;
commit;

-- IMPORTANT: create the owner's user in Authentication > Users first.
-- Then run database/activate_owner.sql separately, after creating the account.
-- insert into public.unzip_admins(user_id)
-- select id from auth.users where lower(email)=lower('unzip-owner@unzip.website')
-- on conflict do nothing;
