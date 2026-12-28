import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
const DB={prepare(s){const stmt=db.prepare(s);return {bind(...args){return {
  run:()=>({meta:stmt.run(...args)}),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})
};}};}};
import {handle} from '../backend.mjs';
const owner={email:'owner@example.invalid',userId:'editor'};
const member={email:'member@example.invalid',userId:'visitor'};
const store=new Map();
const env={DB,STAGING:true,TRUST_EDITOR_EMAIL:owner.email,BUCKET:{
  async put(key,body,opts={}){
    if(opts.onlyIf&&store.get(key)?.etag!==opts.onlyIf.etagMatches)return null;
    const item={key,body,etag:crypto.randomUUID(),json:async()=>JSON.parse(body)};
    store.set(key,item);
    return item;
  },
  get:key=>store.get(key),
  delete:key=>store.delete(key),
  list:({prefix})=>({objects:[...store.values()].filter(entry=>entry.key.startsWith(prefix))})
}};
const base='/api/transfers';
async function call(user,path=base,method='GET',body){
  const request=new Request('https://test.invalid'+path,{method,headers:{'x-trust-request':'1'},body});
  if(body instanceof FormData)request.headers.set('content-length',(await request.clone().arrayBuffer()).byteLength);
  return handle(request,env,user);
}
async function submit(transaction,proof,amount='99999'){
  const form=new FormData();
  for(const [name,value] of Object.entries({name:'Test donor',email:'donor@example.invalid',consent:'on',amount,transaction}))form.append(name,value);
  if(proof)form.append('proof',proof);
  return call(null,base,'POST',form);
}
const file=new File(['%PDF-1.4\nTest document\n%%EOF'],'private.pdf',{type:'application/pdf'});
assert.equal((await submit('  ')).status,400);
assert.equal((await submit('ref123',null,'-1')).status,400);
assert.equal((await submit('',new File(['wrong format'],'not-a-pdf.pdf',{type:'application/pdf'}))).status,400);
assert.equal((await submit('',new File([new Uint8Array(5*1024*1024+1)],'large.png',{type:'image/png'}))).status,413);
const first=await submit('SAMPLE123');
assert.equal(first.status,201);
assert.equal((await first.json()).status,'Pending review');
assert.equal((await submit('',file,'100000')).status,201);
const list=async()=> (await (await call(owner)).json()).entries;
const entries=await list();
assert.equal(entries.length,2);
assert.equal(entries.find(entry=>entry.transaction==='SAMPLE123').method,'UPI');
const item=entries.find(entry=>entry.ext);
assert.equal(item.method,'Bank transfer');
assert.equal(item.test,true);
const path=base+'/'+item.id;
for(const user of [null,member]){
  assert.equal((await call(user)).status,403);
  assert.equal((await call(user,path+'/proof')).status,403);
  assert.equal((await call(user,path,'PUT','{}')).status,403);
  assert.equal((await call(user,path,'DELETE')).status,403);
}
const receipt=await call(owner,path+'/proof');
assert.match(receipt.headers.get('content-disposition'),/^attachment/);
assert.equal(await receipt.text(),await file.text());
assert.equal((await call(null,'/api/content')).status,200);
assert.equal((await (await call(null,'/api/content')).text()).includes('donor@example'),false);
assert.ok([...store.keys()].every(k=>k.startsWith('transfer-')));
const verified=JSON.stringify({status:'Verified',revision:item.revision,bankReference:'TEST-9988'});
assert.equal((await call(owner,path,'PUT',verified)).status,200);
assert.equal((await call(owner,path,'PUT',verified)).status,409);
assert.equal((await list()).find(row=>row.id===item.id).status,'Verified');
assert.equal((await call(owner,path,'DELETE')).status,200);
assert.equal(store.size,1);
assert.equal((await call(owner,path+'/proof')).status,404);
console.log('Transfer ID, file, privacy, review and removal tests passed.');
