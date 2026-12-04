-- Ein Auftrag kann mehrere SAS-Belege haben (z. B. mehrere Abgaben bei der SAS).
-- Der bisherige Unique-Index erlaubte nur einen Beleg pro Auftrag.
drop index if exists public.sas_receipts_order_idx;
create index if not exists sas_receipts_order_idx
  on public.sas_receipts (order_id) where order_id is not null;
