-- Admin can list registered accounts and grant/revoke Earthna CityView membership.

create or replace function private.can_manage_earthna_members()
returns boolean
language sql
stable
security definer
set search_path = public, earthna
as $$
  select
    private.is_platform_admin()
    or private.has_earthna_role(array['cityview_org_admin']);
$$;

revoke all on function private.can_manage_earthna_members() from public;
grant execute on function private.can_manage_earthna_members() to authenticated, service_role;

create or replace function earthna.list_registered_accounts()
returns table (
  user_id uuid,
  email text,
  full_name text,
  account_status text,
  created_at timestamptz,
  membership_id uuid,
  role text,
  membership_status text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, earthna, auth
as $$
begin
  if not private.can_manage_earthna_members() then
    raise exception 'not authorized to manage Earthna members' using errcode = '42501';
  end if;

  return query
  select
    p.id as user_id,
    coalesce(p.email, u.email)::text as email,
    coalesce(
      nullif(p.full_name, ''),
      nullif(trim(both from concat_ws(' ', p.first_name, p.last_name)), ''),
      split_part(coalesce(p.email, u.email), '@', 1)
    )::text as full_name,
    p.account_status::text,
    coalesce(p.created_at, u.created_at) as created_at,
    m.id as membership_id,
    m.role::text,
    m.status::text as membership_status,
    m.joined_at
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join public.user_organization_members m
    on m.user_id = p.id
   and m.organization_id = private.earthna_org_id()
  order by
    case when m.status = 'active' then 0 when m.id is not null then 1 else 2 end,
    coalesce(p.email, u.email);
end;
$$;

revoke all on function earthna.list_registered_accounts() from public;
grant execute on function earthna.list_registered_accounts() to authenticated, service_role;

create or replace function earthna.set_member_access(
  target_user_id uuid,
  new_role text default 'cityview_viewer',
  new_status text default 'active'
)
returns jsonb
language plpgsql
security definer
set search_path = public, earthna
as $$
declare
  org uuid := private.earthna_org_id();
  allowed_roles text[] := array[
    'cityview_viewer',
    'cityview_analyst',
    'cityview_editor',
    'cityview_org_admin'
  ];
  row_out public.user_organization_members%rowtype;
  active_admins int;
begin
  if not private.can_manage_earthna_members() then
    raise exception 'not authorized to manage Earthna members' using errcode = '42501';
  end if;

  if org is null then
    raise exception 'earthna organization missing';
  end if;

  if target_user_id is null then
    raise exception 'target_user_id required';
  end if;

  if new_status is null or new_status not in ('active', 'invited', 'inactive') then
    raise exception 'invalid status';
  end if;

  if new_role is null or not (new_role = any (allowed_roles)) then
    raise exception 'invalid cityview role';
  end if;

  if not exists (select 1 from public.profiles p where p.id = target_user_id) then
    raise exception 'account not found';
  end if;

  -- Do not let an org admin lock themselves out.
  if target_user_id = auth.uid()
     and (
       new_status <> 'active'
       or new_role <> 'cityview_org_admin'
     )
     and not private.is_platform_admin()
  then
    raise exception 'cannot remove your own org admin access';
  end if;

  -- Keep at least one active cityview_org_admin when demoting/revoking another admin.
  if exists (
    select 1
    from public.user_organization_members m
    where m.organization_id = org
      and m.user_id = target_user_id
      and m.role = 'cityview_org_admin'
      and m.status = 'active'
  ) and (new_status <> 'active' or new_role <> 'cityview_org_admin') then
    select count(*)::int into active_admins
    from public.user_organization_members m
    where m.organization_id = org
      and m.role = 'cityview_org_admin'
      and m.status = 'active'
      and m.user_id <> target_user_id;

    if coalesce(active_admins, 0) = 0 and not private.is_platform_admin() then
      raise exception 'cannot remove the last active cityview_org_admin';
    end if;
  end if;

  insert into public.user_organization_members as m (
    user_id,
    organization_id,
    role,
    status,
    invited_at,
    joined_at
  )
  values (
    target_user_id,
    org,
    new_role,
    new_status,
    now(),
    case when new_status = 'active' then now() else null end
  )
  on conflict (user_id, organization_id) do update
    set role = excluded.role,
        status = excluded.status,
        invited_at = coalesce(m.invited_at, now()),
        joined_at = case
          when excluded.status = 'active' then coalesce(m.joined_at, now())
          else m.joined_at
        end
  returning * into row_out;

  return jsonb_build_object(
    'id', row_out.id,
    'user_id', row_out.user_id,
    'organization_id', row_out.organization_id,
    'role', row_out.role,
    'status', row_out.status,
    'joined_at', row_out.joined_at
  );
end;
$$;

revoke all on function earthna.set_member_access(uuid, text, text) from public;
grant execute on function earthna.set_member_access(uuid, text, text) to authenticated, service_role;

-- PostgREST wrappers
create or replace function public.earthna_list_registered_accounts()
returns table (
  user_id uuid,
  email text,
  full_name text,
  account_status text,
  created_at timestamptz,
  membership_id uuid,
  role text,
  membership_status text,
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = public, earthna
as $$
  select * from earthna.list_registered_accounts();
$$;

revoke all on function public.earthna_list_registered_accounts() from public;
revoke execute on function public.earthna_list_registered_accounts() from anon;
grant execute on function public.earthna_list_registered_accounts() to authenticated, service_role;

create or replace function public.earthna_set_member_access(
  target_user_id uuid,
  new_role text default 'cityview_viewer',
  new_status text default 'active'
)
returns jsonb
language sql
security definer
set search_path = public, earthna
as $$
  select earthna.set_member_access(target_user_id, new_role, new_status);
$$;

revoke all on function public.earthna_set_member_access(uuid, text, text) from public;
revoke execute on function public.earthna_set_member_access(uuid, text, text) from anon;
grant execute on function public.earthna_set_member_access(uuid, text, text) to authenticated, service_role;
