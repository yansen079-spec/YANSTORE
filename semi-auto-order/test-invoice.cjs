const vm=require('node:vm'),assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(__dirname+'/checkout.js','utf8')
const wait=()=>new Promise(r=>setImmediate(r))
async function run(search,age=0){
 const timers=[],els={},store=new Map(),calls=[]
 function el(){return {style:{},children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]},isConnected:true}}
 const get=id=>els[id]??=el()
 get('form').elements={contact:{value:'081234567890'}}
 get('form').querySelector=()=>get('submit')
 const items=[{variantId:3,product:'Test',package:'1 bulan',price:12000}]
 store.set('yanstore_manual_checkout',JSON.stringify(items))
 const order={items,total_amount:12000,order_code:'YS-TEST',payment_status:'pending',created_at:new Date(Date.now()-age).toISOString()}
 const db={auth:{getSession:async()=>({data:{session:{user:{id:'test'}}}})},from(){return this},select(){return this},eq(){return this},single:async()=>({data:order}),rpc:async(n,p)=>{if(n==='ys_my_codes')return {data:[{sku:'3',code:'TEST-123'}]};calls.push(p);return {data:'YS-TEST'}},order(){return this},limit:async()=>({data:[order]})}
 const location={search,replace(url){this.url=url}}
 const ctx={QRCode:Object.assign(function(){},{CorrectLevel:{M:0}}),document:{getElementById:get,createElement:el},location,crypto,URLSearchParams,sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},window:{YANSTORE_CHAT_CONFIG:{},supabase:{createClient:()=>db},QRCode:Object.assign(function(){},{CorrectLevel:{M:0}})},setTimeout:(fn,ms)=>timers.push({fn,ms})}
 vm.runInNewContext(src,ctx)
 await wait()
 return {get,location,calls,timers,order}
}
;(async()=>{
 const c=await run('')
 const submit=()=>c.get('form').onsubmit({preventDefault(){}})
 await Promise.all([submit(),submit()])
 assert.equal(c.calls.length,1)
 assert.equal(c.calls[0].p_expected,12000)
 assert.equal(c.location.url,'?invoice=YS-TEST')
 const t=await run('?invoice=YS-TEST')
 assert.equal(t.get('result').children[1].className,'qr')
 t.order.payment_status='paid'
 await t.timers.find(t=>t.ms===12000).fn()
 assert.match(t.get('message').textContent,/Lunas/)
 assert.ok(!t.get('result').children.some(x=>x.className==='qr'))
 const btn=t.get('result').children.find(c=>c.textContent==='Lihat kode produk')
 await btn.onclick()
 assert.equal(t.get('result').children.at(-1).children[1].textContent,'TEST-123')
 await btn.onclick()
 assert.equal(t.get('result').children.at(-1).children.length,0)
 const expired=await run('?invoice=YS-TEST',901000)
 assert.match(expired.get('message').textContent,/habis/)
 assert.ok(!expired.get('result').children.some(x=>x.className==='qr'))
 assert.equal((await run('?history=1')).get('items').children[0].href,'?invoice=YS-TEST')
 console.log('PASS checkout, double submit, invoice, paid, timeout, history')
})()