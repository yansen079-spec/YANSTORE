// Server only. Not mounted as a route. Never pass client-provided totals.
import { createHmac, timingSafeEqual } from 'node:crypto'
function requireValid(ok) {
  if (!ok) throw Error('Invalid RenoPay transaction')
}
export function shopee({enabled=false,key,nmid,transport=fetch,store}={}) {
  const validAmount=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000
  const validSn=s=>typeof s==='string' && /^[0-9]{1,64}$/.test(s)
  function guard() {
    if(enabled!==true || !key || !nmid || !store) throw Error('RenoPay disabled')
  }
  async function request(path,init={}) {
    guard()
    const res=await transport('https://api.renopay.id/shopeepay/qris/'+path,{
      ...init,redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}
    })
    requireValid(res.ok)
    const body=await res.json()
    requireValid(body.success===true && body.data)
    return body.data
  }
  return {
    async create(invoice,owner) {
      guard()
      requireValid(invoice && owner)
      // Atomic DB claim. Keep uncertain requests locked even on timeout.
      const row=await store.claim(invoice,owner)
      requireValid(row?.pending===true && validAmount(row.amount))
      if(row.existing) return row.existing
      requireValid(row.claimed===true)
      const d=await request('create',{method:'POST',body:JSON.stringify({amount:row.amount})})
      requireValid(d.amount===row.amount && d.nmid===nmid && validSn(d.order_sn)
        && typeof d.qr_string==='string' && d.qr_string.startsWith('000201')
        && typeof d.expiry_time==='string' && d.expiry_time.length>0)
      const payment={sn:d.order_sn,amount:d.amount,qr:d.qr_string,expiry:d.expiry_time}
      await store.bind(invoice,payment)
      return payment
    },
    async notify(raw,signature) {
      guard()
      requireValid(Buffer.isBuffer(raw)&&raw.length<=65536&&typeof signature==='string'&&/^[a-f0-9]{64}$/i.test(signature))
      requireValid(timingSafeEqual(createHmac('sha256',key).update(raw).digest(),Buffer.from(signature,'hex')))
      const {event,transaction:t}=JSON.parse(raw.toString('utf8'))
      requireValid(event==='transaction.received' && t?.payment_method==='QRIS_SHOPEEPAY'
        && t.status==='PAID' && validAmount(t.amount))
      // Callback field mapping is not guaranteed. Never match by amount alone.
      const sn=await store.resolveBoundSerial(t)
      requireValid(validSn(sn))
      const row=await store.lookup(sn)
      requireValid(row?.sn===sn && row.amount===t.amount && row.nmid===nmid)
      if(row.paid===true) return 'duplicate'
      requireValid(row.pending===true)
      const d=await request('status?order_sn='+sn)
      requireValid(d.order_sn===sn && d.amount===row.amount && d.paid===true
        && d.order_status===1 && d.status==='success')
      return store.settleOnce(sn,row.amount)
    }
  }
}