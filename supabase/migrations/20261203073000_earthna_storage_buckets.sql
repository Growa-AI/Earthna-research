insert into storage.buckets (id, name, public, file_size_limit)
values
  ('earthna-cog', 'earthna-cog', false, 524288000),
  ('earthna-packages', 'earthna-packages', false, 524288000),
  ('earthna-reports', 'earthna-reports', false, 104857600)
on conflict (id) do nothing;

create policy earthna_cog_read on storage.objects for select to authenticated
using (bucket_id = 'earthna-cog' and private.can_read_earthna());

create policy earthna_packages_read on storage.objects for select to authenticated
using (bucket_id = 'earthna-packages' and private.can_read_earthna());

create policy earthna_reports_read on storage.objects for select to authenticated
using (bucket_id = 'earthna-reports' and private.can_read_earthna());
