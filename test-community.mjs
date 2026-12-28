import {Miniflare} from 'miniflare';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {handle} from './backend.mjs';

const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',r2Buckets:['BUCKET'],d1Databases:['DB']});
try{
  const owner={userId:'owner',email:'owner@example.test'};
  const member={userId:'one',email:'member@example.test'};
  const other={userId:'two',email:'second@example.test'};
  const env={DB:await mf.getD1Database('DB'),BUCKET:await mf.getR2Bucket('BUCKET'),TRUST_EDITOR_EMAIL:owner.email};
  for(const name of readdirSync('drizzle').filter(s=>s.endsWith('.sql')).sort()){
    for(const cmd of readFileSync('drizzle/'+name,'utf8').split('--> statement-breakpoint')){
      await env.DB.prepare(cmd).run();
    }
  }
  const origin='https://example.test';
  async function call(path,who=null,method='GET',body,expected=200,headers={}){
    const r=await handle(new Request(origin+'/api/'+path,{method,body:JSON.stringify(body),
      headers:{origin,'Content-Type':'application/json','X-Trust-Request':'1',...headers}}),env,who);
    const result=await r.json();
    assert.equal(r.status,expected,path+' '+JSON.stringify(result).slice(0,160));
    return result;
  }
  assert.equal((await call('member')).identity,null);
  await call('member',null,'PUT',{},401);
  await call('member',null,'GET',undefined,401,{'X-Member-Token':'unconfigured'});
  assert.equal((await call('member',owner)).identity.role,'Owner');
  assert.equal((await call('member',member)).identity.role,'Member');
  await call('member',member,'PUT',{name:'Test',city:'Mysuru',phone:'',events:true,updates:false});
  assert.equal((await call('member',member)).profile.events,1);
  const request={kind:'Celebration',topic:'Birthday meal',note:'At a school',name:'Test',consent:true,email:'guest@example.test'};
  await call('requests',null,'POST',{...request,consent:false},400);
  await call('requests',null,'POST',{...request,kind:'Assistance'},201);
  await call('requests',member,'POST',request,201);
  assert.equal((await call('member',other)).requests.length,0);
  assert.equal((await call('member',member)).requests.length,1);
  await call('office/requests',member,'GET',undefined,403);
  const list=(await call('office/requests',owner)).items;
  assert.equal(list.length,2);
  const item=list.find(r=>r.account);
  assert.equal(item.email,member.email);
  const key='office/requests/'+item.id;
  const update={reply:'Served a community lunch.',status:'Completed',document:'Impact report',updated:item.updated};
  await call(key,member,'PUT',update,403);
  await call(key,owner,'PUT',{...update,status:'Received'},400);
  await call(key,owner,'PUT',update);
  await call(key,owner,'PUT',update,409);
  assert.equal((await call('member',member)).requests[0].document,'Impact report');
  await call('member',member,'DELETE',{confirm:'DELETE'});
  assert.equal((await call('member',member)).profile,null);
  assert.equal((await call('office/requests',owner)).items.length,1);
  const data=runInNewContext(readFileSync('public/content.js','utf8')+'\ncontent');
  data.pending=[['/api/files/'+crypto.randomUUID()+'.webp','Private photo','Classroom']];
  await call('draft',owner,'PUT',{base:'initial',revision:'initial',data});
  assert.equal((await call('draft',owner)).data.data.pending.length,1);
  await call('content',owner,'PUT',{revision:'initial',data});
  assert(!('pending' in (await call('content')).data));
  await call(data.pending[0][0].slice(5),null,'GET',undefined,404);
  console.log('Passed guest requests, member privacy, profiles, issuance, stale updates, account deletion and private image review.');
}finally{await mf.dispose();}

