import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {handle} from '../backend.mjs';
import {checkoutEnabled,recoverPayments,reviewTransfer} from '../payments.mjs';
import {deliverMail} from '../ledger.mjs';

const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../drizzle/0000_ambitious_umar.sql', import.meta.url),'utf8'));
const DB={
  prepare(statement){
    const bind=(...args)=>({
      first:()=>db.prepare(statement).get(...args),all:()=>({results:db.prepare(statement).all(...args)}),run:()=>({meta:db.prepare(statement).run(...args)})
    });
    return {...bind(),bind};
  },
  batch:queries=>queries.map(q=>q.run())
};
const owner={userId:'owner',email:'owner@example.invalid'};
const donor={userId:'one',email:'one@example.invalid'};
const env={DB,BUCKET:{},STAGING:true,TRUST_EDITOR_EMAIL:owner.email,
  RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'hook',
  EMAIL_FROM:'trust@example.invalid',RESEND_API_KEY:'fixture'};
assert.equal(checkoutEnabled({...env,STAGING:false}),false);
assert.equal(checkoutEnabled({...env,RAZORPAY_KEY_ID:'rzp_live_fixture'}),false);
async function call(path,user,data,headers={}){
  const req=new Request('https://test.invalid/api/'+path,{
    method:data?'POST':'GET',headers:{'x-trust-request':'1',...headers},
    body:data?JSON.stringify(data):undefined
  });
  return handle(req,env,user);
}
const sign=(key,text)=>createHmac('sha256',key).update(text).digest('hex');
const payment={id:'pay_00001',order_id:'order_00001',amount:50000,currency:'INR',status:'captured',captured:true};
const mail=[];
let orders=0,failOnce=true;
const original=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  if(url==='https://api.resend.com/emails'){
    mail.push({key:options.headers['Idempotency-Key'],...JSON.parse(options.body)});
    if(failOnce){failOnce=false;return new Response(null,{status:429});}
    return Response.json({id:'mail'});
  }
  if(url==='https://api.razorpay.com/v1/orders'){
    const order=JSON.parse(options.body);
    assert.equal(order.currency,'INR');
    assert.equal(order.amount,50000);
    return Response.json({...order,id:'order_0000'+(++orders)});
  }
  if(url.endsWith('/orders/order_00002/payments'))return Response.json({items:[payment]});
  assert.equal(url,'https://api.razorpay.com/v1/payments/'+payment.id);
  return Response.json(payment);
};
try{
  const form={name:'<Donor>',email:'visitor@example.invalid',amount:500};
  assert.equal((await call('giving/orders',null,{...form,amount:0})).status,400);
  const order=await (await call('giving/orders',donor,form)).json();
  assert.equal(order.email,donor.email);
  const callback={razorpay_order_id:order.order,razorpay_payment_id:payment.id,
    razorpay_signature:sign('fixture',order.order+'|'+payment.id)};
  const notify=(id,key='hook')=>{
    const data={event:payment.amount_refunded?'refund.processed':'payment.captured',
      payload:{payment:{entity:{id:payment.id,order_id:id}}}};
    return call('razorpay/webhook',null,data,{'x-razorpay-signature':sign(key,JSON.stringify(data))});
  };
  const verify=()=>call('giving/verify',null,callback);
  const dashboard=async user=>(await (await call('member',user)).json()).donations;
  const stats=async()=>(await call('office/statistics',owner)).json();
  assert.equal((await call('giving/verify',null,{...callback,razorpay_signature:'bad'})).status,403);
  assert.equal((await notify(order.order,'wrong')).status,403);
  assert.deepEqual(await (await notify('order_99999')).json(),{ignored:true});
  for(const change of [{amount:1},{currency:'USD'},{order_id:'order_other'},{captured:false}]){
    const before={...payment};
    Object.assign(payment,change);
    assert.equal((await verify()).status,202);
    Object.assign(payment,before);
  }
  assert.deepEqual(await dashboard(donor),[]);
  assert.equal((await stats()).mail.queued,0);
  assert.equal((await notify(order.order)).status,200);
  const gift=(await (await verify()).json()).donation;
  assert.match(gift.receipt,/^TEST-SCT-/);
  assert.equal((await notify(order.order)).status,200);
  assert.deepEqual(await dashboard(donor),[gift]);
  assert.deepEqual(await dashboard({...donor,userId:'other'}),[]);
  assert.equal((await stats()).mail.queued,2);
  assert.equal((await stats()).totals[0].total,50000);
  for(const route of ['office/donations','office/statistics']){
    assert.equal((await call(route,null)).status,403);
    assert.equal((await call(route,donor)).status,403);
    assert.equal((await call(route,owner)).status,200);
  }
  await deliverMail(env);
  db.exec('UPDATE mail_queue SET retry=0');
  await deliverMail(env);
  assert.equal(mail.length,3);
  assert.equal(mail[0].key,mail[1].key);
  assert.ok(mail.every(m=>m.to[0]===owner.email));
  assert.match(mail.find(m=>m.html).html,/&lt;Donor&gt;/);
  assert.equal((await stats()).mail.queued,0);
  payment.amount_refunded=12000;
  await notify(order.order);
  assert.equal((await stats()).totals[0].total,38000);
  assert.equal((await dashboard(donor))[0].receipt,null);
  payment.amount_refunded=50000;
  payment.status='refunded';
  await notify(order.order);
  assert.equal((await stats()).totals[0].total,0);
  const guest=await (await call('giving/orders',null,form)).json();
  Object.assign(payment,{order_id:guest.order,id:'pay_00002',status:'captured',amount_refunded:0});
  await recoverPayments(env);
  assert.equal((await dashboard(donor)).length,1);
  assert.equal((await stats()).totals.find(r=>r.status==='Verified').total,50000);
  const transfer={email:donor.email,name:'Test',created:new Date().toISOString(),test:true,method:'UPI',amount:500};
  assert.ok((await reviewTransfer(env,{...transfer,id:'t1'},'Verified','UTR234')).record.receipt);
  assert.ok((await reviewTransfer(env,{...transfer,id:'t2'},'Verified','utr 234')).error);
  const application={...form,consent:true,kind:'Volunteer',topic:'Meals',note:'Private application note'};
  assert.equal((await call('requests',donor,application)).status,201);
  assert.equal((await stats()).requests[0].count,1);
  const messages=db.prepare("SELECT payload FROM mail_queue WHERE id LIKE 'request-%'").all();
  assert.equal(messages.length,2);
  assert.ok(messages.every(m=>!m.payload.includes(application.note)));
  console.log('Checkout, webhook, recovery, refunds, receipts, mail, statistics and isolation checks passed.');
}finally{
  globalThis.fetch=original;
  db.close();
}
