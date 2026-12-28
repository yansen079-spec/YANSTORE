-- Jalankan sekali setelah invoice v2. Hanya voucher dan lisensi resmi.
begin;
set local lock_timeout='3s';
create schema ys_inventory;
revoke all on schema ys_inventory from public,anon,authenticated;
create table ys_inventory.codes(
 id bigint generated always as identity primary key,
 sku text not null,
 voucher text not null unique check(length(voucher) between 3 and 256),
 assigned uuid references public.yanstore_orders(id),
 unique(assigned,sku)
);
create index on ys_inventory.codes(sku,id) where assigned is null;
alter table ys_inventory.codes enable row level security;
revoke all on ys_inventory.codes from public,anon,authenticated;

create function public.ys_inventory_list() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if public.yanstore_is_chat_admin() is not true then raise exception 'Akses admin ditolak'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('sku',v.id::text,'label',p.name||' / '||v.name,
 'available',(select count(*) filter(where assigned is null) from ys_inventory.codes c where c.sku=v.id::text having count(*)>0))
 order by p.name,v.name),'[]'::jsonb)
 from public.product_variants v join public.products p on p.id=v.product_id);
end $$;

create function public.ys_stock_add(p_sku text,p_codes text[]) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if public.yanstore_is_chat_admin() is not true then raise exception 'Akses admin ditolak'; end if;
 if coalesce(cardinality(p_codes),0) not between 1 and 100 or exists(
 select from unnest(p_codes) as t(x) where coalesce(trim(x),'') !~ '^[A-Za-z0-9_.-]{3,255}$')
 then raise exception 'Gunakan 1–100 kode voucher valid.'; end if;
 perform 1 from public.product_variants where id::text=p_sku for update;
 if not found then raise exception 'Paket tidak ditemukan'; end if;
 insert into ys_inventory.codes(sku,voucher) select p_sku,trim(x) from unnest(p_codes) as t(x)
 on conflict(voucher) do nothing;
 get diagnostics n=row_count;
 if n<>cardinality(p_codes) then raise exception 'Ada kode duplikat. Tidak ada yang disimpan.'; end if;
 select count(*) into n from ys_inventory.codes where sku=p_sku and assigned is null;
 update public.product_variants set stock_quantity=n,stock_status='READY' where id::text=p_sku;
 return n;
end $$;

create function ys_inventory.deliver() returns trigger
language plpgsql security definer set search_path='' as $$
declare k text; n int; sent int:=0;
begin
 if old.payment_provider is distinct from 'manual_qris_v2' then return new; end if;
 if old.fulfillment_status='completed' and new.payment_status='paid' then return old; end if;
 if old.payment_status='paid' and (new.payment_status<>'paid' or
 (old.fulfillment_status='completed' and new.fulfillment_status<>'completed')) then
 raise exception 'Status lunas atau selesai tidak dapat dibatalkan dari panel ini.'; end if;
 if new.payment_status<>'paid' or old.fulfillment_status='completed' then return new; end if;
 if public.yanstore_is_chat_admin() is not true then raise exception 'Akses admin ditolak'; end if;
 for k in select item->>'variantId' from jsonb_array_elements(old.items) item order by 1
 loop
   perform 1 from public.product_variants where id::text=k for update;
   if not exists(select from ys_inventory.codes where sku=k) then continue; end if;
   if not exists(select from ys_inventory.codes where sku=k and assigned=old.id) then
     update ys_inventory.codes set assigned=old.id where id=(
       select id from ys_inventory.codes where sku=k and assigned is null order by id limit 1 for update
     ) and assigned is null;
     if not found then
       if new.fulfillment_status='completed' then raise exception 'Stok kode kosong. Isi ulang lalu simpan lagi.'; end if;
       new.fulfillment_status:='processing';
       continue;
     end if;
     select count(*) into n from ys_inventory.codes where sku=k and assigned is null;
     update public.product_variants set stock_quantity=n where id::text=k;
     if n=0 then update public.product_variants set stock_status='HABIS' where id::text=k; end if;
   end if;
   sent:=sent+1;
 end loop;
 if sent>0 and sent=jsonb_array_length(old.items) then
   new.fulfillment_status:='completed'; new.completed_at:=now();
 elsif new.fulfillment_status<>'completed' then new.fulfillment_status:='processing';
 end if;
 return new;
end $$;
revoke all on function ys_inventory.deliver() from public,anon,authenticated;
create trigger ys_deliver before update of payment_status,fulfillment_status on public.yanstore_orders
for each row execute function ys_inventory.deliver();

create function public.ys_my_codes(p_invoice text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('sku',c.sku,'code',c.voucher) order by c.id),'[]'::jsonb)
 from ys_inventory.codes c join public.yanstore_orders o on o.id=c.assigned
 where o.customer_id=auth.uid() and o.order_code=p_invoice and o.payment_status='paid'
$$;
revoke all on function public.ys_inventory_list(),public.ys_stock_add(text,text[]),public.ys_my_codes(text) from public,anon;
grant execute on function public.ys_inventory_list(),public.ys_stock_add(text,text[]),public.ys_my_codes(text) to authenticated;
commit;
select 'STOK OK' as hasil;