import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {handle} from '../backend.mjs';
const data=runInNewContext(readFileSync(new URL('../public/content.js',import.meta.url),'utf8')+';content');
const media=()=>'/api/files/'+crypto.randomUUID()+'.webp';
data.photos=Array.from({length:15},()=>[media(),'Photo']);
data.pending=[[media(),'Pending']];
const store=new Map();
const owner={userId:'owner',email:'owner@example.invalid'};
const env={STAGING:false,TRUST_EDITOR_EMAIL:owner.email,BUCKET:{
  head:key=>store.get(key),
  put(key,value){
    if(store.has(key))return null;
    store.set(key,{value,etag:'image'});
    return store.get(key);
  }
},STAGING_SOURCE:{
  get(key){
    if(key==='site/published.json')return {json:()=>structuredClone(data),etag:'source'};
    assert.ok(data.photos.some(([path])=>key===path.replace('/api/files/','media/')));
    return {body:'media',etag:'image'};
  }
}};
const send=(body,user=owner)=>handle(new Request('https://test.invalid/api/import-published',{
  method:'POST',headers:{'X-Trust-Request':'1'},body:JSON.stringify(body)
}),env,user);
assert.equal((await send({},null)).status,403);
const first=await (await send({})).json();
assert.equal(first.next,12);
assert.equal(store.has('site/draft.json'),false);
assert.equal((await send({offset:12,revision:'other'})).status,409);
assert.equal((await send({offset:first.next,revision:first.revision})).status,200);
const draft=JSON.parse(store.get('site/draft.json').value);
assert.equal(draft.data.photos.length,15);
assert.equal(draft.data.pending,undefined);
assert.ok(draft.data.locations.every(item=>!item.sample));
assert.equal(store.has('site/published.json'),false);
assert.equal(store.size,16);
assert.equal((await send({})).status,409);
console.log('Approved staging content imports to a new draft only.');
