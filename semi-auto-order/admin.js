(()=>{'use strict';const cfg={url:'https://ivnohbhlahevaihunmbp.supabase.co',key:'sb_publishable_uyzGj6RZJfhDdGqf2rAldg_NRQTNEZH'},$=id=>document.getElementById(id);let session;try{session=JSON.parse(localStorage.getItem('yanstore_v6_session')||'null')}catch{}if(!session?.access_token){$('status').textContent='Login admin di halaman utama terlebih dahulu.';return}const request=async(path,opts={})=>{const r=await fetch(cfg.url+'/rest/v1/'+path,{...opts,headers:{apikey:cfg.key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>null);if(!r.ok)throw Error(d?.message||'HTTP '+r.status);return d};
const rpc=(name,args={})=>request('rpc/'+name,{method:'POST',body:JSON.stringify(args)})
let variants=[]
const sku=$('sku'),codes=$('codes'),addStock=$('addStock')
function describe(){
 const item=variants.find(v=>v.sku===sku.value)
 $('count').textContent=item?.available==null?'Manual · menambah kode akan mengganti jumlah stok paket dan mengaktifkan pengiriman otomatis.':'Otomatis · '+item.available+' kode tersedia'
}
sku.onchange=describe
async function stock(){
 const active=sku.value
 try{
  variants=await rpc('ys_inventory_list')
  sku.replaceChildren(new Option('Pilih paket',''))
  for(const v of variants)sku.add(new Option(v.label+' (#'+v.sku+') · '+(v.available??'manual'),v.sku))
  sku.value=active
  describe()
  $('inventory').hidden=false
 }catch{ $('inventory').hidden=true }
}
addStock.onclick=async()=>{
 const list=codes.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
 const msg=$('stockMsg')
 if(!sku.value||!list.length||list.length>100||list.some(x=>!/^[A-Za-z0-9_.-]{3,255}$/.test(x))||new Set(list).size!==list.length){
   msg.textContent='Pilih paket dan isi 1–100 kode unik (3–255 huruf, angka, titik, garis bawah atau tanda hubung).';return
 }
 if(!confirm('Aktifkan stok otomatis dan tandai READY untuk '+sku.selectedOptions[0].text+' dengan tambahan '+list.length+' kode? Kode yang sudah dikirim tidak bisa ditarik.'))return
 addStock.disabled=sku.disabled=codes.disabled=true
 try{
  const n=await rpc('ys_stock_add',{p_sku:sku.value,p_codes:list})
  codes.value=''
  msg.textContent='Tersimpan · '+n+' kode tersedia.'
  await stock()
 }catch{msg.textContent='Gagal menyimpan. Periksa duplikasi kode, akses admin dan koneksi.'}
 finally{addStock.disabled=sku.disabled=codes.disabled=false}
}
async function load(){await stock();try{const data=await request('yanstore_orders?select=id,payment_provider,order_code,customer_contact,items,total_amount,payment_status,fulfillment_status,created_at&order=created_at.desc&limit=100');$('orders').replaceChildren();$('status').textContent=data.length+' pesanan ditemukan. Verifikasi bukti pembayaran di rekening/QRIS sebelum menandai Lunas.';for(const o of data){const card=document.createElement('section');card.className='card';const title=document.createElement('h3');title.textContent=(o.payment_provider==='manual_qris_v2'?'QRIS · ':'Cek ulang harga manual · ')+o.order_code+' — Rp'+Number(o.total_amount).toLocaleString('id-ID');const info=document.createElement('p');info.textContent='Kontak: '+o.customer_contact+' | '+new Date(o.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'});const items=document.createElement('p');items.textContent=(o.items||[]).map(x=>x.product+' / '+x.package).join(', ');const payment=document.createElement('select');for(const [v,label] of [['pending','Menunggu'],['paid','Lunas (sudah diverifikasi)'],['failed','Gagal'],['expired','Kedaluwarsa']])payment.add(new Option(label,v));payment.value=o.payment_status;const fulfillment=document.createElement('select');for(const [v,label] of [['waiting','Belum diproses'],['processing','Diproses'],['completed','Selesai']])fulfillment.add(new Option(label,v));fulfillment.value=o.fulfillment_status;const save=document.createElement('button');save.textContent='Simpan status';if(o.payment_status==='paid'){payment.disabled=true;save.textContent='Simpan / coba kirim lagi';if(o.fulfillment_status==='completed'){save.disabled=true;fulfillment.disabled=true;save.textContent='Selesai'}}const msg=document.createElement('small');save.onclick=async()=>{if(fulfillment.value!=='waiting'&&payment.value!=='paid'){msg.textContent='Verifikasi pembayaran dahulu';return}if(payment.value==='paid'&&o.payment_status!=='paid'&&!confirm('Sudah cocokkan nominal, waktu dan referensi transaksi unik di aplikasi merchant? Kode yang tersedia langsung dikirim. Jangan gunakan satu pembayaran untuk dua invoice.'))return;save.disabled=true;try{await request('rpc/yanstore_admin_update_order',{method:'POST',body:JSON.stringify({p_id:o.id,p_payment:payment.value,p_fulfillment:fulfillment.value})});msg.textContent='Tersimpan';await load()}catch(e){msg.textContent=e.message}finally{save.disabled=false}};card.append(title,info,items,payment,fulfillment,save,msg);$('orders').append(card)}}catch(e){$('status').textContent='Gagal memuat: '+e.message+' — cek sesi admin dan konfigurasi pesanan.'}}$('refresh').onclick=load;load()})();