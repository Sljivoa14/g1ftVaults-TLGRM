-- Fix two ways to create TON out of nothing.
--
-- 1. Creator payouts + house buyback: a buyer paid the creator 95%, then sold the
--    gift back to the house for another 95%. Official gifts also paid their
--    creator_id (the owner account). Now:
--      - only community gifts pay their creator
--      - community gifts cannot be sold back to the house (they stay with the
--        owner until player-to-player listings exist), so each pays out once
-- 2. Upgrades paid out on average 1.625x, so buy -> upgrade -> sell was profitable.
--    The average multiplier is now 1.051, and 1.051 * 0.95 (sell fee) < 1, so an
--    upgrade can never be profitable on average, at any price.
--
-- The odds live in one place, upgrade_odds(), used by both upgrade_gift and
-- get_state, so the app shows exactly what the server rolls.

create or replace function public.upgrade_odds()
returns jsonb
language sql
immutable
set search_path to 'public'
as $$
  select '[
    {"name": "Common",    "chance": 0.50, "mult": 1.0},
    {"name": "Rare",      "chance": 0.30, "mult": 1.02},
    {"name": "Epic",      "chance": 0.15, "mult": 1.1},
    {"name": "Legendary", "chance": 0.05, "mult": 1.6}
  ]'::jsonb
$$;

revoke all on function public.upgrade_odds() from public, anon, authenticated;
grant execute on function public.upgrade_odds() to service_role;


create or replace function public.buy_gift(p_tg bigint, p_gift integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_price numeric; v_bal numeric; v_status text; v_creator bigint; v_category text;
begin
  select price, status, creator_id, category into v_price, v_status, v_creator, v_category
    from gifts where id = p_gift;
  if not found then raise exception 'no such gift'; end if;
  if v_status <> 'approved' then raise exception 'not available'; end if;

  select balance into v_bal from profiles where telegram_id = p_tg for update;
  if v_bal < v_price then raise exception 'not enough balance'; end if;

  begin
    insert into user_gifts (telegram_id, gift_id, price, serial)
    select p_tg, id, price, serial from gifts where id = p_gift;
  exception when unique_violation then
    raise exception 'already sold';
  end;

  update profiles set balance = balance - v_price where telegram_id = p_tg;

  -- only community gifts pay their creator; official gifts are sold by the house
  if v_category = 'community' and v_creator is not null and v_creator <> p_tg then
    update profiles set balance = balance + round(v_price * 0.95, 1) where telegram_id = v_creator;
  end if;
end $function$;


create or replace function public.sell_gift(p_tg bigint, p_gift integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_price numeric; v_category text;
begin
  select ug.price, g.category into v_price, v_category
    from user_gifts ug join gifts g on g.id = ug.gift_id
   where ug.gift_id = p_gift and ug.telegram_id = p_tg
   for update of ug;
  if not found then raise exception 'not your gift'; end if;

  if v_category = 'community' then
    raise exception 'Community gifts can''t be sold back yet. Player-to-player listings are coming soon.';
  end if;

  delete from user_gifts where gift_id = p_gift and telegram_id = p_tg;
  update profiles set balance = balance + round(v_price * 0.95, 1) where telegram_id = p_tg;
end $function$;


create or replace function public.upgrade_gift(p_tg bigint, p_gift integer)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_bal numeric; v_up boolean; v_r numeric := random(); v_rar text; v_mult numeric; o jsonb;
begin
  select upgraded into v_up from user_gifts
   where gift_id = p_gift and telegram_id = p_tg for update;
  if not found then raise exception 'not your gift'; end if;
  if v_up then raise exception 'already upgraded'; end if;

  select balance into v_bal from profiles where telegram_id = p_tg for update;
  if v_bal < 25 then raise exception 'not enough balance'; end if;

  -- walk the odds table: subtract each chance until the roll lands
  v_rar := 'Common'; v_mult := 1;
  for o in select * from jsonb_array_elements(upgrade_odds()) loop
    if v_r < (o->>'chance')::numeric then
      v_rar := o->>'name'; v_mult := (o->>'mult')::numeric;
      exit;
    end if;
    v_r := v_r - (o->>'chance')::numeric;
  end loop;

  update profiles set balance = balance - 25 where telegram_id = p_tg;
  update user_gifts
     set upgraded = true, rarity = v_rar, price = round(price * v_mult, 1),
         serial = '#' || (1000 + floor(random() * 9000))::int
   where gift_id = p_gift and telegram_id = p_tg;

  return json_build_object('rarity', v_rar);
end $function$;


create or replace function public.get_state(p_tg bigint, p_username text, p_first text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into profiles (telegram_id, username, first_name)
  values (p_tg, p_username, p_first)
  on conflict (telegram_id) do update
    set username = excluded.username, first_name = excluded.first_name;

  return (
    select json_build_object(
      'balance', p.balance,
      'odds', upgrade_odds(),
      'upgrade_fee', 25,
      'inventory', coalesce((
        select json_agg(json_build_object(
          'id', g.id, 'img', g.img, 'img_url', g.img_url, 'name', g.name, 'color', g.color,
          'category', g.category, 'tier', g.tier, 'creator_id', g.creator_id,
          'creator_name', coalesce(cp.first_name, cp.username, 'Unknown'),
          'price', ug.price, 'serial', ug.serial,
          'upgraded', ug.upgraded, 'rarity', ug.rarity) order by ug.id)
        from user_gifts ug
        join gifts g on g.id = ug.gift_id
        left join profiles cp on cp.telegram_id = g.creator_id
        where ug.telegram_id = p_tg), '[]'::json),
      'market', coalesce((
        select json_agg(json_build_object(
          'id', g.id, 'img', g.img, 'img_url', g.img_url, 'name', g.name, 'price', g.price,
          'serial', g.serial, 'color', g.color, 'category', g.category,
          'tier', g.tier, 'creator_id', g.creator_id,
          'creator_name', coalesce(cp.first_name, cp.username, 'Unknown')) order by g.id)
        from gifts g
        left join profiles cp on cp.telegram_id = g.creator_id
        where g.status = 'approved'
          and not exists (select 1 from user_gifts ug where ug.gift_id = g.id)), '[]'::json),
      'mine', coalesce((
        select json_agg(json_build_object(
          'id', g.id, 'name', g.name, 'price', g.price, 'status', g.status, 'img_url', g.img_url)
          order by g.created_at desc)
        from gifts g where g.creator_id = p_tg), '[]'::json)
    )
    from profiles p where p.telegram_id = p_tg
  );
end $function$;
