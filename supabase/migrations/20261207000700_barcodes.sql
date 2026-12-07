-- Barcode scanning support (admin "Scan & Add" + scan-to-restock)

-- A barcode identifies exactly one variant (blank = none).
update public.product_variants set barcode = null where barcode is not null and trim(barcode) = '';
drop index if exists public.product_variants_barcode_idx;
create unique index product_variants_barcode_key
  on public.product_variants (barcode) where barcode is not null;

alter table public.product_variants
  add constraint product_variants_barcode_format
  check (barcode is null or barcode ~ '^[0-9A-Za-z\-\.]{4,32}$');

-- Atomic stock adjustment (e.g. scan a box of 12 → +12). Returns the new quantity.
create or replace function public.adjust_stock(p_variant_id uuid, p_delta integer, p_reason text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new integer;
begin
  if not (public.has_permission('stock') or public.has_permission('catalogue')) then
    perform public._fail('FORBIDDEN', 'Not allowed to change stock.');
  end if;
  update public.product_variants
  set stock_qty = greatest(stock_qty + p_delta, 0)
  where id = p_variant_id
  returning stock_qty into v_new;
  if not found then
    perform public._fail('NOT_FOUND', 'Product variant not found.');
  end if;
  if p_reason is not null then
    insert into public.audit_log (actor_id, table_name, record_id, action, new_data)
    values (auth.uid(), 'product_variants', p_variant_id::text, 'stock_adjust',
            jsonb_build_object('delta', p_delta, 'reason', left(p_reason, 200), 'stock_qty', v_new));
  end if;
  return v_new;
end;
$$;

revoke execute on function public.adjust_stock(uuid, integer, text) from public, anon;
