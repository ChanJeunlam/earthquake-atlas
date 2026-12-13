alter table public.earthquakes add column if not exists catalog_batch_at timestamptz;
notify pgrst, 'reload schema';