import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {shopee} from './shopee.mjs'
let calls=0,paid=false,existing,amount=8000,creates=0
const sn='162264876479351110',key='fixture',nmid='TEST'
const transport=async path=>{
 calls++
 if(path.endsWith('create'))creates++
 return {ok:true,json:async()=>({success:true,data:{order_sn:sn,amount,nmid,qr_string:'000201TEST',expiry_time:'test',paid:true,status:'success',order_status:1}})}
}
const store={
 claim:async()=>({claimed:!existing,existing,pending:true,amount:8000}),
 bind:async(_,p)=>{existing=p},
 resolveBoundSerial:async t=>t.order_id===sn?sn:null,
 lookup:async()=>({sn,amount:8000,nmid,paid,pending:!paid}),
 settleOnce:async()=>{assert.equal(paid,false);paid=true;return 'settled'}
}
const opts={key,nmid,transport,store}
await assert.rejects(shopee(opts).create('test','buyer'),/disabled/)
assert.equal(calls,0)
const gateway=shopee({...opts,enabled:true})
await gateway.create('test','buyer')
await gateway.create('test','buyer')
assert.equal(creates,1)
const raw=Buffer.from(JSON.stringify({event:'transaction.received',transaction:{payment_method:'QRIS_SHOPEEPAY',order_id:sn,status:'PAID',amount}}))
const sig=createHmac('sha256',key).update(raw).digest('hex')
await assert.rejects(gateway.notify(raw,'0'.repeat(64)))
amount=1
await assert.rejects(gateway.notify(raw,sig))
assert.equal(paid,false)
amount=8000
assert.equal(await gateway.notify(raw,sig),'settled')
assert.equal(await gateway.notify(raw,sig),'duplicate')
console.log('PASS offline: disabled, reuse, bad signature, amount mismatch, paid, duplicate')