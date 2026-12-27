// Integration tests use isolated, ephemeral R2 storage. They never contact the live site.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Miniflare } from 'miniflare';
import { handle } from './backend.mjs';

const store = new Miniflare({
  modules: true,
  script: 'export default {fetch(){return new Response("test")}}',
  r2Buckets: ['BUCKET']
});
try {
  const email='owner@example.test';
  const user={userId:'owner',email};
  const env={TRUST_EDITOR_EMAIL:email,BUCKET:await store.getR2Bucket('BUCKET')};
  const data=runInNewContext(readFileSync('public/content.js','utf8')+'\ncontent');
  const origin='https://example.test';
  async function request(path,method='GET',body,identity=null,type='application/json',source=origin){
    return handle(new Request(origin+'/api/'+path,{
      method,
      headers:{'Content-Type':type,'X-Trust-Request':'1',origin:source},
      body:type==='application/json'?JSON.stringify(body):body
    }),env,identity);
  }
  const read=async(path,identity)=>(await request(path,'GET',undefined,identity)).json();
  const must=async(res,expected)=>{
    const response=await res;
    const result=await response.json();
    assert.equal(response.status,expected,JSON.stringify(result).slice(0,180));
    return result;
  };
  const empty={revision:'initial',data:null};
  assert.deepEqual(await read('content'),empty);
  const change={revision:'initial',data,base:'initial'};
  for(const path of ['draft','inbox'])await must(request(path),403);
  await must(request('content','PUT',change),403);
  await must(request('content','PUT',change,{userId:'other',email:'other@example.test'}),403);
  await must(request('content','PUT',change,user,'application/json','https://other.test'),403);
  await must(request('upload','POST','test',user,'application/pdf'),400);
  await must(request('upload','POST','%PDF-1.4',null,'application/pdf'),403);
  const {path}=await must(request('upload','POST','%PDF-1.4\n%%EOF',user,'application/pdf'),201);
  const file=path.slice(5);
  data.documents[0].file=path;
  data.locations.push({city:'Test district',title:'Project',text:'Description',x:101,y:30,sample:true});
  await must(request('draft','PUT',change,user),400);
  data.locations.at(-1).x=37.5;
  const draft=await must(request('draft','PUT',change,user),200);
  await must(request('draft','PUT',change,user),409);
  assert.equal((await read('draft',user)).data.data.locations.at(-1).city,'Test district');
  assert.deepEqual(await read('content'),empty);
  await must(request(file),404);
  assert.equal((await request(file,'GET',undefined,user)).status,200);
  const live=await must(request('content','PUT',change,user),200);
  assert.equal((await read('content')).data.locations.at(-1).x,37.5);
  assert.equal((await request(file)).status,200);
  data.documents[0].file='';
  await must(request('content','PUT',change,user),409);
  await must(request('content','PUT',{revision:live.revision,data},user),200);
  await must(request('draft','PUT',{revision:draft.revision,data,base:live.revision},user),200);
  await must(request(file),404);
  const message={email:'visitor@example.test',name:'Visitor',subject:'Volunteer',message:'Can I help?'};
  await must(request('enquiries','POST',{...message,website:'bot'}),400);
  await must(request('enquiries','POST',message),201);
  const {entries}=await read('inbox',user);
  assert.equal(entries.length,1);
  const key='inbox/'+entries[0].id;
  await must(request(key,'DELETE'),403);
  await must(request(key,'PUT',{done:true},user),200);
  assert.equal((await read('inbox',user)).entries[0].done,true);
  await must(request(key,'DELETE',undefined,user),200);
  assert.equal((await read('inbox',user)).entries.length,0);
  console.log('Passed owner permissions, map updates, stale writes, drafts, publishing, file access and private enquiries.');
} finally {
  await store.dispose();
}
