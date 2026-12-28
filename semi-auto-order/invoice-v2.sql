-- Apply after schema.sql and manual-qris.sql in a test project first.
begin;
create or replace function public.ys_checkout_v2(p_ids text[], p_phone text, p_expected bigint, p_request uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
 buyer uuid := auth.uid();
 invoice text;
 row_data record;
 price_text text;
 amount bigint;
 total bigint := 0;
 lines jsonb := '[]';
begin
 if buyer is null or p_request is null or coalesce(p_phone,'') !~ '^(08|628)[0-9]{8,11}$'
 or coalesce(cardinality(p_ids),0) not between 1 and 20
 or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x)
 then raise exception 'Periksa nomor WhatsApp dan pilihan paket.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(buyer::text,0));
 select order_code into invoice from public.yanstore_orders
 where customer_id=buyer and payment_reference='manual:'||buyer::text||':'||p_request::text;
 if found then return invoice; end if;
 if exists(select from public.yanstore_orders where customer_id=buyer and created_at>now()-interval '1 minute')
 then raise exception 'Cek riwayat pesanan atau tunggu satu menit.'; end if;

 for row_data in
 select v.id, v.name, p.name as product, v.price
 from public.product_variants v join public.products p on p.id=v.product_id
 where v.id::text=any(p_ids) and upper(v.stock_status)='READY'
 and (v.stock_quantity is null or v.stock_quantity>0)
 and upper(coalesce(to_jsonb(p)->>'stock_status','READY'))='READY'
 and coalesce(to_jsonb(v)->>'is_active','true')='true'
 and coalesce(to_jsonb(p)->>'is_active','true')='true'
 order by v.id
 loop
   price_text := regexp_replace(lower(row_data.price::text),'^\s*(rp\.?\s*)?', '');
   if coalesce(price_text,'') !~ '^([0-9]{1,9}|[0-9]{1,3}(\.[0-9]{3}){1,2})$'
   then raise exception 'Harga paket perlu dikonfirmasi lewat WhatsApp.'; end if;
   amount := replace(price_text,'.','')::bigint;
   if amount<1 then raise exception 'Harga tidak tersedia.'; end if;
   total := total+amount;
   lines := lines || jsonb_build_array(jsonb_build_object('variantId',row_data.id,'product',row_data.product,'package',row_data.name,'price',amount));
 end loop;
 if jsonb_array_length(lines)<>cardinality(p_ids) or total is distinct from p_expected or total>100000000
 then raise exception 'Harga atau stok berubah. Pilih ulang paket dari toko.'; end if;
 insert into public.yanstore_orders(customer_id,customer_contact,items,total_amount,payment_provider,payment_reference)
 values(buyer,p_phone,lines,total,'manual_qris_v2','manual:'||buyer::text||':'||p_request::text)
 returning order_code into invoice;
 return invoice;
end $$;
revoke all on function public.ys_checkout_v2(text[],text,bigint,uuid) from public,anon;
grant execute on function public.ys_checkout_v2(text[],text,bigint,uuid) to authenticated;
commit;