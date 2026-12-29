import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {handle} from '../backend.mjs';
import {withTrustRecords} from '../trust-records.mjs';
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
for(const key of ['giving','statistics','photos','trustees','quotes'])assert.deepEqual(data[key],original[key]);
assert.deepEqual(withExamples(data),data);
assert.deepEqual(data.profile,draft.data.data.profile);
assert.match(data.profile[0].registrationNumber,/115\/2001-02/);
assert.match(data.profile[0].fcraRegistration,/094370020/);
for (const field of ['registration12A','approval80G']) {
  assert.match(data.profile[0][field],/AY 2022–23 to AY 2026–27/);
}
const bundled=['trust-deed','section-12a','section-80g','fcra'].map(name=>'/records/'+name+'.pdf');
assert.deepEqual(data.documents.slice(0,4).map(d=>d.file),bundled);
for (const path of bundled) {
  const pdf=readFileSync(new URL('../public'+path,import.meta.url));
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
}
const v1=structuredClone(data);
v1.trustRecordsVersion=1;
v1.profile[0].registration12A='';
v1.profile[0].approval80G+='.'+' Please confirm eligibility for a new donation with the trust.';
v1.documents[0]={...original.documents[0],description:'The original trust deed was registered in Bengaluru on 30 July 2001.'};
v1.documents[1].file='/api/files/00000000-0000-0000-0000-000000000000.pdf';
const migrated=withTrustRecords(v1);
assert.equal(migrated.profile[0].registration12A,'');
assert.equal(migrated.profile[0].approval80G,'AY 2022–23 to AY 2026–27');
assert.equal(migrated.documents[0].file,bundled[0]);
assert.equal(migrated.documents[1].file,v1.documents[1].file);
const invalid=structuredClone(site);
invalid.data.documents[0].file='/records/private.pdf';
assert.equal((await call('content',invalid)).status,400);
assert.deepEqual(data.documents.slice(4),original.documents.slice(4));
assert.match(data.documents[0].description,/30 July 2001/);
assert.equal(original.profile[0].registrationNumber,undefined);
const updated=structuredClone(data);
updated.profile[0].approval80G='';
updated.documents[0].file='';
assert.deepEqual(withTrustRecords(updated),updated);
const earlier=structuredClone(original);
earlier.profile[0].registration12A='Owner edit';
earlier.documents[0].description='Owner description';
const upgraded=withTrustRecords(earlier);
assert.equal(upgraded.profile[0].registration12A,'Owner edit');
assert.equal(upgraded.documents[0].description,'Owner description');
console.log('Deed, tax orders, FCRA, draft consistency and owner edits passed.');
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
const renderCalendar=js.slice(js.indexOf("const dates=$('#dates')"),js.indexOf("for (const [value, name] of figures)"));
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
assert.equal(dates.children.length,3);
assert.equal(dates.children[1].text,'Ways to get involved');
assert.match(JSON.stringify(dates.children[0]),/Google Calendar/);
assert.match(JSON.stringify(dates.children[0]),/Register interest/);
assert.match(JSON.stringify(dates.children[2]),/one slate/);
assert.doesNotMatch(JSON.stringify(dates.children[2]),/Google Calendar|Register interest|Google Maps|Share event|Example|Sample|2099/);

// Completed events stay visible, newest first, with working albums but no new sign-ups.
const archive=element('div');
const old={...realEvent,id:'past',date:'2020-01-01T10:00',title:'Archive item',album:'Books'};
const recent={...old,id:'recent',date:'2021-02-05T10:00',title:'Recent item'};
const archiveContext={
  content:{...data,events:[old,future,recent],photos:[['children','Caption','Books']]},
  $:()=>archive,element,action:label=>element('button',label),linkTo:label=>element('a',label),
  photo:()=>element('img'),communityUI:({upcoming})=>{assert.equal(upcoming.length,0);return {};},
  openDialog(){},preview:false,location:{origin:'https://test.invalid'}
};
runInNewContext(renderCalendar,archiveContext);
assert.equal(archive.children[0].id,'recent');
assert.equal(archive.children[1].id,'past');
assert.equal(archive.children[2].text,'Ways to get involved');
const pastCard=JSON.stringify(archive.children[0]);
for(const text of ['Google Maps','Share event','View album','Recent item'])assert.ok(pastCard.includes(text));
assert.doesNotMatch(pastCard,/Google Calendar|Register interest|Volunteer at this event|Calendar file/);
console.log('Past event ordering, albums and registration boundaries passed.');

for(const key of sections)data[key]=data[key].filter(row=>!row.sample);
assert.equal((await call('content',site)).status,200);
assert.deepEqual((await (await call('content')).json()).data,data);
console.log('Editable examples, calendar boundaries, draft privacy and permanent removal passed.');

// A legacy total cannot be published with a guessed period or stale source.
data.statisticsPeriod='unknown';
assert.equal((await call('content',site)).status,400);
data.statisticsPeriod='2025';
assert.equal((await call('content',site)).status,400);
data.statisticsNote='Fixture report';
data.profile[0].registrationNumber='Test registration';
data.profile[0].registration12A='Test status';
data.profile[0].approval80G='Test approval';
data.quotes[0].attribution='Test location';
assert.equal((await call('content',site)).status,200);
data.profile[0].approval80G='x'.repeat(131);
assert.equal((await call('content',site)).status,400);
console.log('Registration and dated reporting field checks passed.');
