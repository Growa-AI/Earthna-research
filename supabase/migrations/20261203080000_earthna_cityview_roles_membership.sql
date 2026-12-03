-- Allow CityView roles on org membership (existing check was gov-only).
alter table public.user_organization_members
  drop constraint if exists user_organization_members_role_check;

alter table public.user_organization_members
  add constraint user_organization_members_role_check
  check (role = any (array[
    'owner','admin','member','viewer','editor','operator','super_admin',
    'ministry_officer','ministry_admin','ministry_super_admin',
    'sourcing_manager','supply_chain_officer','hassad_admin',
    'finance_officer','credit_analyst','qdb_admin',
    'farm_manager','agronomist','farm_company_admin','technical_support',
    'cityview_viewer','cityview_analyst','cityview_editor','cityview_org_admin'
  ]));

-- Optional bootstrap: any @growa.ai user can be granted via admin UI;
-- explicit seed for known operator is done on growagov separately when needed.
