import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {handle} from '../backend.mjs';
import {withExamples} from '../examples.mjs';

const source=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');
const seed=structuredClone(runInNewContext(source('content.js')+';content'));
const sections=['events','posts','volunteers','locations'];
const original=structuredClone(seed);
for(const key of sections)original[key]=original[key].filter(row=>!row.sample);
const storage=new Map([
  ['site/published.json',original],
  ['site/draft.json',{base:'before',data:{...original,pending:[['children','Private draft']]}}]
]);
const owner={email:'owner@example.invalid',userId:'editor'};
const env={STAGING:false,TRUST_EDITOR_EMAIL:owner.email,BUCKET:{
  get:key=>({etag:'before',json:()=>structuredClone(storage.get(key))}),
  put(key,value){storage.set(key,JSON.parse(value));return {etag:'published'};}
}};
const call=(path,body,user=owner)=>handle(new Request('https://test.invalid/api/'+path,{
  method:body?'PUT':'GET',headers:{'X-Trust-Request':'1'},body:JSON.stringify(body)
}),env,user);
const site=await (await call('content',undefined,null)).json();
const draft=await (await call('draft')).json();
const {data}=site;
assert.equal((await call('draft',undefined,null)).status,403);
assert.deepEqual(original.posts,[]);
assert.deepEqual(sections.map(key=>data[key].filter(row=>row.sample).length),[2,3,2,2]);
assert.deepEqual(data.posts.map(post=>post.title),seed.posts.map(post=>post.title));
assert.deepEqual(draft.data.data.posts,data.posts);
assert.equal(draft.data.data.pending.length,1);
assert.equal(data.pending,undefined);
for(const key of ['giving','statistics','photos','trustees','quotes','documents'])assert.deepEqual(data[key],original[key]);
assert.deepEqual(withExamples(data),data);
const realEvent={...data.events[0],title:'Confirmed event',sample:false,date:'2099-02-20T09:00',end:''};
delete realEvent.exampleId;
assert.equal(withExamples({...original,events:[realEvent]}).events.length,2);
assert.equal((await call('content',site,null)).status,403);
assert.equal((await call('content',site)).status,200);
data.events.push({...realEvent,sample:true});
assert.equal((await call('content',site)).status,400);
data.events.pop();

// Check that examples do not expose calendar links or registration controls.
const js=source('site.js');
const renderCalendar=js.slice(js.indexOf("const dates=$('#dates')"),js.indexOf("for (const [value, name] of content.statistics)"));
function element(tag,text=''){
  return {tag,text,children:[],append(...items){this.children.push(...items);},before(){}};
}
const dates=element('div');
const future={...data.events[1],date:'2099-02-21T09:00',end:''};
runInNewContext(renderCalendar,{
  content:{...data,events:[future,realEvent]},$:()=>dates,element,action:label=>element('button',label),
  linkTo:label=>element('a',label),photo:()=>element('img'),communityUI:()=>({}),openDialog(){},preview:false,
  location:{origin:'https://test.invalid',hostname:'test.invalid'},URLSearchParams,TextEncoder
});
assert.equal(dates.children.length,2);
assert.match(JSON.stringify(dates.children[0]),/Google Calendar/);
assert.match(JSON.stringify(dates.children[0]),/Register interest/);
assert.match(JSON.stringify(dates.children[1]),/one slate/);
assert.doesNotMatch(JSON.stringify(dates.children[1]),/Google Calendar|Register interest|Google Maps|Share event|Example|Sample|2099/);

for(const key of sections)data[key]=data[key].filter(row=>!row.sample);
assert.equal((await call('content',site)).status,200);
assert.deepEqual((await (await call('content')).json()).data,data);
console.log('Editable examples, calendar boundaries, draft privacy and permanent removal passed.');
