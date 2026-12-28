(() => {
'use strict'
const $ = id => document.getElementById(id)
const key = 'yanstore_manual_checkout'
const money = n => 'Rp'+Number(n).toLocaleString('id-ID')
const report = msg => $('message').textContent = msg
function add(parent,tag,text) {
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
function remaining(created, now) {
  return Math.max(0, Math.ceil((Date.parse(created)+900000-now)/1000))
}
function clock(seconds) {
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}
const params = new URLSearchParams(location.search)
const code = params.get('invoice')
const historyMode = params.has('history')
const cfg = window.YANSTORE_CHAT_CONFIG
let db, buyer, busy=false
const panel=$('result')
const form=$('form')
form.hidden=true
async function connect(create=false) {
  if(!db) db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{detectSessionInUrl:false}})
  let {data:{session},error}=await db.auth.getSession()
  if(error) throw error
  if(!session && create) {
    const login=await db.auth.signInAnonymously()
    if(login.error) throw login.error
    session=login.data.session
  }
  if(!session) throw Error('Buka riwayat dari browser yang dipakai saat memesan.')
  buyer=session.user.id
}
function orders() {
  return db.from('yanstore_orders').select('order_code,created_at,total_amount,items,payment_status,fulfillment_status')
    .eq('customer_id',buyer).eq('payment_provider','manual_qris_v2')
}
function state(o) {
  if(o.payment_status==='paid') return o.fulfillment_status==='completed'?'Selesai':'Lunas · sedang diproses'
  if(o.payment_status!=='pending') return o.payment_status==='expired'?'Kedaluwarsa':'Pembayaran gagal'
  return remaining(o.created_at,Date.now())?'Menunggu verifikasi':'Waktu habis · cek dengan admin'
}
function showItems(items,total) {
  $('items').textContent=items.map(x=>x.product+' · '+x.package+' — '+money(x.price)).join('\n')
  $('total').textContent=money(total)
}
function whatsapp(o) {
  const link=add(panel,'a','Konfirmasi ke admin via WhatsApp')
  link.className='action'
  link.href='https://wa.me/'+cfg.whatsappNumber+'?text='+encodeURIComponent('Halo Yanstore, mohon cek invoice '+o.order_code+' senilai '+money(o.total_amount)+'.')
}
async function track() {
  $('heading').textContent='Invoice '+code
  let rendered=''
  async function refresh() {
    try {
      const {data:o,error}=await orders().eq('order_code',code).single()
      if(error||!o) throw Error()
      showItems(o.items,o.total_amount)
      const label=state(o)
      report(label)
      panel.hidden=false
      if(rendered!==label) {
        panel.replaceChildren()
        if(o.payment_status==='pending' && remaining(o.created_at,Date.now())>0) {
          const timer=add(panel,'strong','')
          const qr=add(panel,'div','')
          qr.className='qr'
          const payload='00020101021126570011ID.DANA.WWW011893600915300088578102090008857810303UMI51440014ID.CO.QRIS.WWW0215ID10264864302870303UMI5204654053033605802ID5908YANSTORE6015Kota Jakarta Ti6105137906304B24F'
          if(window.QRCode) new QRCode(qr,{text:payload,width:232,height:232,correctLevel:QRCode.CorrectLevel.M})
          else qr.textContent='QRIS gagal dimuat. Hubungi admin.'
          add(panel,'p','Pastikan penerima YANSTORE. Masukkan '+money(o.total_amount)+' di aplikasi pembayaran. Jika sudah membayar, jangan bayar lagi. Kirim bukti ke admin untuk verifikasi manual.')
          function tick(){
            const left=remaining(o.created_at,Date.now())
            if(!timer.isConnected) return
            if(!left) {
              panel.replaceChildren()
              add(panel,'p','Waktu habis. Jangan transfer lagi. Hubungi admin jika sudah membayar.')
              whatsapp(o)
              return
            }
            timer.textContent='Sisa waktu bayar · '+clock(left)
            setTimeout(tick,1000)
          }
          tick()
        } else add(panel,'p',o.payment_status==='paid'?label:'Jangan transfer lagi. Hubungi admin jika sudah membayar.')
        whatsapp(o)
        if(o.payment_status==='paid'){
          const btn=add(panel,'button','Lihat kode produk')
          const box=add(panel,'div','')
          box.style.cssText='text-align:left;overflow-wrap:anywhere'
          btn.onclick=async()=>{
            if(box.children.length){box.replaceChildren();btn.textContent='Lihat kode produk';return}
            btn.disabled=true
            try{
              const {data:rows,error}=await db.rpc('ys_my_codes',{p_invoice:o.order_code})
              if(error||!Array.isArray(rows))throw Error()
              if(!rows.length)add(box,'p','Belum ada kode otomatis. Hubungi admin untuk paket manual atau stok yang sedang diisi ulang.')
              for(const row of rows){
                const item=o.items.find(x=>String(x.variantId)===row.sku)
                add(box,'p',item?item.product+' · '+item.package:'Kode produk')
                add(box,'code',row.code).style.cssText='display:block;padding:14px;background:#09111f;border-radius:10px;color:#86efac;user-select:all'
              }
              if(rows.length)add(box,'p','Simpan kode secara pribadi. Buka kembali lewat Riwayat di browser ini.')
            }catch{add(box,'p','Kode belum bisa dimuat. Coba lagi atau hubungi admin.')}
            btn.disabled=false
            btn.textContent='Sembunyikan'
          }
        }
        rendered=label
      }
      if(o.payment_status!=='pending' && (o.payment_status!=='paid'||o.fulfillment_status==='completed')) return
    } catch {
      report('Status belum bisa dicek. Jangan bayar ulang. Mencoba lagi…')
      panel.replaceChildren()
      panel.hidden=true
      rendered=''
    }
    setTimeout(refresh,12000)
  }
  await refresh()
}
async function start(){
  if(code||historyMode) {
    $('items').textContent=''
    $('note').hidden=true
    await connect()
    if(code) return track()
    $('heading').textContent='Riwayat pesanan'
    const {data,error}=await orders().order('created_at',{ascending:false}).limit(50)
    if(error) throw error
    report(data.length?'50 pesanan terakhir atau kurang · sesi browser ini':'Belum ada invoice di sesi ini.')
    for(const o of data) {
      const a=add($('items'),'a',o.order_code+' · '+money(o.total_amount)+'\n'+new Date(o.created_at).toLocaleString('id-ID')+' · '+state(o))
      a.className='entry'
      a.href='?invoice='+encodeURIComponent(o.order_code)
    }
    return
  }
  const raw=sessionStorage.getItem(key)
  const items=JSON.parse(raw||'[]')
  if(!items.length||items.some(x=>!x.variantId||!Number.isSafeInteger(x.price)||x.price<=0)){
    $('items').textContent='Pilih ulang paket dari toko atau pesan melalui WhatsApp.'
    return
  }
  const total=items.reduce((a,x)=>a+x.price,0)
  showItems(items,total)
  form.hidden=false
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy) return
    const phone=form.elements.contact.value.replace(/[\s()+-]/g,'')
    if(!/^(08|628)\d{8,11}$/.test(phone)) return report('Masukkan nomor WhatsApp Indonesia yang valid.')
    busy=true
    const btn=form.querySelector('button')
    btn.disabled=true
    report('Memeriksa harga dan stok…')
    try {
      await connect(true)
      const requestKey=key+'_request'
      let saved=JSON.parse(sessionStorage.getItem(requestKey)||'null')
      if(!saved||saved.cart!==raw) {
        saved={cart:raw,id:crypto.randomUUID()}
        sessionStorage.setItem(requestKey,JSON.stringify(saved))
      }
      const {data,error}=await db.rpc('ys_checkout_v2',{p_phone:phone,p_ids:items.map(x=>String(x.variantId)),p_expected:total,p_request:saved.id})
      if(error||!data) throw error||Error()
      sessionStorage.removeItem(key)
      sessionStorage.removeItem(requestKey)
      location.replace('?invoice='+encodeURIComponent(data))
    } catch(err){
      report(err?.code==='P0001'?err.message:'Invoice belum terkonfirmasi. Cek riwayat sebelum mencoba lagi.')
      busy=false
      btn.disabled=false
    }
  }
}
start().catch(()=>report('Tidak bisa memuat pesanan. Buka dari browser awal atau hubungi admin.'))
})()
