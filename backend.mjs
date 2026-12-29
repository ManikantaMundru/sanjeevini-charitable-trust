import { isPublicRecord, withTrustRecords } from './trust-records.mjs';
import { withExamples, hasUnreviewedSamples } from './examples.mjs';
import {statistics,register,verifyOrder,webhook} from './payments.mjs';
import { mailEnabled, queueOfficeCheck } from './ledger.mjs';
import { manageTransfers } from './transfers.mjs';
import { community, throttle } from './community.mjs';
// The hosting gateway supplies the identity. Never trust identity from the browser body.
export function isEditor(user, env) {
  return Boolean(user?.userId && user.email && env.TRUST_EDITOR_EMAIL &&
    user.email.trim().toLowerCase() === env.TRUST_EDITOR_EMAIL.trim().toLowerCase());
}
const publishedKey = 'site/published.json';
const defaults = { revision: 'initial', data: null };
const privateHeaders = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
const json = (data, status = 200) => Response.json(data, { status, headers: privateHeaders });
const problem = (error, status = 400) => json({ error }, status);
const formats = {pdf:'application/pdf', jpg:'image/jpeg', png:'image/png', webp:'image/webp'};
const uploadName = /^\/api\/files\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/;
const clean = (s, max = 150, min = 1) => typeof s === 'string' && s.trim().length >= min && s.length <= max;
const image = s => clean(s) && (/^[a-z0-9_-]+$/.test(s) || (uploadName.test(s) && !s.endsWith('.pdf')));
function eventTime(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + ':00+05:30'));
}
function valid(data) {
  const list = (k, check, min=0, max=100) => Array.isArray(data[k]) && data[k].length >= min &&
    data[k].length <= max && data[k].every(item => item && check(item));
  const optional = (value,max) => value === undefined || clean(value,max,0);
  const pair = a => Array.isArray(a) && a.length === 2;
  const sample = a => typeof a.sample === 'boolean';
  const photo = a => Array.isArray(a) && image(a[0]) && clean(a[1],200) && (a.length===2 || (a.length===3 && clean(a[2],100,0)));
  return data && list('profile', a => ['welcome','heading','emphasis','intro','about','contact','appeal'].every(k=>clean(a[k],900)) &&
      optional(a.registrationNumber,90) && optional(a.registration12A,130) && optional(a.approval80G,130) && optional(a.fcraRegistration,130) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email) && /^[+0-9 ()-]{8,25}$/.test(a.phone),1,1)
    && list('trustees', a=>image(a.image)&&clean(a.name)&&clean(a.role)&&/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(a.email),1,30)
    && list('programmes',a=>clean(a.title,70)&&clean(a.text,450)&&clean(a.action,60),3,3)
    && clean(data.statisticsNote, 300) && optional(data.statisticsPeriod,60) &&
    (!data.statisticsPeriod || (/\b(?:19|20)\d{2}\b/.test(data.statisticsPeriod) && !/period was not specified/i.test(data.statisticsNote))) &&
    list('statistics', a => pair(a) && clean(a[0],15) && clean(a[1],40),1,6) &&
    list('locations', a => clean(a.title) && clean(a.text,900) && clean(a.city,50) && sample(a) && [a.x,a.y].every(n=>Number.isFinite(n)&&n>=0&&n<=100),1,80) &&
    list('stories', a => image(a.image) && clean(a.title,50) && clean(a.emphasis,50) && clean(a.description,320),1,12) &&
    list('photos',photo,0,500) &&
    (!data.pending || list('pending',photo,0,500)) &&
    (!data.volunteers || list('volunteers',a=>sample(a)&&clean(a.name,80)&&clean(a.role,90)&&clean(a.bio,420))) &&
    (!data.giving || list('giving',a=>(!a.qr||uploadName.test(a.qr)&&!a.qr.endsWith('.pdf')) &&
      ['bank','holder','account','ifsc'].every(k=>clean(a[k],120,0)) &&
      ((!a.bank&&!a.holder&&!a.account&&!a.ifsc) || (a.bank&&a.holder&&/^[0-9]{6,24}$/.test(a.account)&&/^[A-Z]{4}0[A-Z0-9]{6}$/.test(a.ifsc))),1,1)) &&
    list('documents', a => clean(a.title) && clean(a.description,360) &&
      ['Registration','Reports','Policies'].includes(a.category) &&
      (a.file === '' || isPublicRecord(a.file) || (clean(a.file) && uploadName.test(a.file) && a.file.endsWith('.pdf')))) &&
    list('quotes', a => clean(a.name) && clean(a.role) && clean(a.source) && optional(a.attribution,90) && clean(a.quote,600)) &&
    list('events', a => sample(a) && clean(a.title) && clean(a.location) && clean(a.details,700) &&
      eventTime(a.date) && (!a.end || (eventTime(a.end) && a.end>a.date))) &&
    list('posts', a => ['Blog','Event highlights'].includes(a.category) && typeof a.sample === 'boolean' &&
      clean(a.title) && clean(a.intro,400) && image(a.image) && Array.isArray(a.body) &&
      a.body.length > 0 && a.body.every(t=>clean(t,6000)));
}
async function current(bucket, key=publishedKey) {
  const entry = await bucket.get(key);
  return entry ? { revision:entry.etag, data:await entry.json() } : defaults;
}
function linked(data, path) {
  return !!data && (data.trustees.some(t=>t.image === path) || data.giving?.[0]?.qr===path || data.documents.some(d=>d.file === path) ||
    data.stories.some(p=>p.image === path) || data.posts.some(p=>p.image === path) || data.photos.some(p=>p[0] === path));
}
// One-time, owner-initiated import. Only published, referenced media can cross environments.
async function importPublished(request,env){
  const source=env.STAGING_SOURCE;
  const target=env.BUCKET;
  if(env.STAGING!==false||!source||env.PUBLIC_ENABLED==='yes')return problem('Import unavailable.',404);
  if(await target.head(publishedKey)||await target.head('site/draft.json'))return problem('Production already has content.',409);
  const {offset=0,revision}=await request.json();
  const snapshot=await current(source);
  if(!snapshot.data||!valid(snapshot.data))return problem('Publish an approved copy on staging first.');
  if(!Number.isSafeInteger(offset)||offset<0||(offset&&snapshot.revision!==revision))return problem('Content changed. Restart the import.',409);
  const data=snapshot.data;
  delete data.pending;
  for(const key of ['locations','posts','volunteers','events'])data[key]=(data[key]||[]).filter(entry=>!entry.sample);
  if(!valid(data))return problem('Check that staging includes a verified location and valid content.');
  const paths=new Set([
    ...data.trustees.map(t=>t.image),...data.documents.map(d=>d.file),data.giving?.[0]?.qr,
    ...data.stories.map(p=>p.image),...data.posts.map(p=>p.image),...data.photos.map(p=>p[0])
  ].filter(path=>uploadName.test(path)));
  const files=[...paths];
  if(offset>files.length)return problem('Invalid starting position.');
  const batch=files.slice(offset,offset+12);
  for(const path of batch){
    const key='media/'+path.split('/').pop();
    const file=await source.get(key);
    if(!file)return problem('A published file is missing. Check staging before retrying.',409);
    const written=await target.put(key,file.body,{httpMetadata:file.httpMetadata,onlyIf:{etagDoesNotMatch:'*'}});
    if(!written&&(await target.head(key))?.etag!==file.etag)return problem('A production file differs. Check storage before retrying.',409);
  }
  const next=offset+batch.length;
  if(next===files.length){
    const draft=await target.put('site/draft.json',JSON.stringify({base:'initial',data}),{onlyIf:{etagDoesNotMatch:'*'}});
    if(!draft)return problem('A draft was saved during import. Reload to review it.',409);
  }
  return json({next,total:files.length,revision:snapshot.revision});
}
async function upload(request, bucket) {
  const limit = 10 * 1024 * 1024;
  if (Number(request.headers.get('content-length')) > limit) return problem('File exceeds 10 MB.',413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > limit) return problem('File exceeds 10 MB.',413);
  const tag = new TextDecoder().decode(bytes.slice(0,12));
  const ext = tag.startsWith('%PDF-') ? 'pdf' :
    bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'jpg' :
    bytes[0] === 137 && tag.slice(1,4) === 'PNG' ? 'png' :
    tag.startsWith('RIFF') && tag.endsWith('WEBP') ? 'webp' : null;
  if (!ext || request.headers.get('content-type') !== formats[ext]) return problem('Choose a valid PDF, JPEG, PNG or WebP file.');
  const key = crypto.randomUUID() + '.' + ext;
  await bucket.put('media/'+key, bytes, {httpMetadata:{contentType:formats[ext]}});
  return json({path:'/api/files/'+key},201);
}
async function submit(request, bucket) {
  if (Number(request.headers.get('content-length')) > 8192) return problem('Please shorten your message.',413);
  const body = await request.json();
  if (!body || !clean(body.name,80) || !clean(body.email,180) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
    || !clean(body.subject,200) || !clean(body.message,1500) || body.website) return problem('Check your name, email, subject and message.');
  const id = String(9999999999999 - Date.now()) + '-' + crypto.randomUUID();
  const entry = {id,name:body.name.trim(),email:body.email.trim(),subject:body.subject.trim(),
    message:body.message.trim(),created:new Date().toISOString(),done:false};
  await bucket.put('inbox/'+id, JSON.stringify(entry));
  return json({received:true},201);
}
export async function handle(request, env, user) {
  const url = new URL(request.url);
  const path = url.pathname;
  const { method } = request;
  const bucket = env.BUCKET;
  const editor = isEditor(user,env);
  if (!bucket) return problem('Storage is unavailable. Please try again later.',503);
  if(path==='/api/razorpay/webhook'){
    try{return await webhook(request,env);}catch{return problem('Could not reconcile payment.',503);}
  }
  if (method !== 'GET' && (request.headers.get('x-trust-request') !== '1' ||
      (request.headers.has('origin') && request.headers.get('origin') !== url.origin))) return problem('Reload the site and try again.',403);
  try {
    if (path === '/api/office/email-check') {
      if (!editor) return problem('Owner access required.', 403);
      if (method !== 'POST') return problem('Unsupported action.', 405);
      if (!mailEnabled(env)) return problem('Configure the sender and Resend key first.', 503);
      const queued = await queueOfficeCheck(env);
      return json({queued}, queued ? 202 : 200);
    }
    if(path==='/api/office/statistics'||path==='/api/office/donations'){
      if(!editor)return problem('Owner access required.',403);
      if(method!=='GET')return problem('Unsupported action.',405);
      return path.endsWith('statistics')?await statistics(env):await register(request,env);
    }
    if(path==='/api/giving/verify'&&method==='POST')return await verifyOrder(request,env);
    if(path==='/api/giving/orders'&&method==='POST')return await community(request,env,user,editor);
    if (/^\/api\/(member|requests|config|office)(\/|$)/.test(path))return await community(request,env,user,editor);
    if (path === '/api/content' && method === 'GET') {
      const site = await current(bucket);
      if (env.STAGING === false && site.data) site.data = withTrustRecords(withExamples(site.data));
      return json(site);
    }
    if(path==='/api/transfers'&&method==='POST'){
      return await community(request,env,user,editor);
    }
    if(path==='/api/transfers'||path.startsWith('/api/transfers/')){
      if(!editor)return problem('Owner access required.',403);
      return await manageTransfers(request,env);
    }
    if (path === '/api/enquiries' && method === 'POST') return await throttle(request,env.DB)?await submit(request,bucket):problem('Please try again later.',429);
    if (uploadName.test(path) && method === 'GET') {
      if (!editor && !linked((await current(bucket)).data,path)) return problem('File not available.',404);
      const file = await bucket.get('media/'+path.split('/').pop());
      if (!file) return problem('File not found.',404);
      const ext = path.split('.').pop();
      return new Response(file.body,{headers:{...privateHeaders,'content-type':formats[ext],
        'content-disposition': ext === 'pdf' ? 'attachment; filename="Sanjeevini-document.pdf"' : 'inline',
        'content-security-policy':"default-src 'none'; sandbox"}});
    }
    if (!editor) return problem('Sign in with the site owner account to manage this content.',403);
    if(path==='/api/import-published'&&method==='POST')return await importPublished(request,env);
    if (path === '/api/draft' && method === 'GET') {
      const draft = await current(bucket,'site/draft.json');
      if (env.STAGING === false && draft.data) draft.data.data = withTrustRecords(withExamples(draft.data.data));
      return json(draft);
    }
    if (path === '/api/upload' && method === 'POST') return await upload(request,bucket);
    if (['/api/content','/api/draft'].includes(path) && method === 'PUT') {
      const raw = await request.text();
      if (raw.length > 1000000) return problem('Please shorten the collection.',413);
      const { revision,data,base } = JSON.parse(raw);
      if (!clean(revision) || (path==='/api/draft' && !clean(base)) || !valid(data)) return problem('Some fields are empty or too long. Check the edited entries.');
      const onlyIf = revision === 'initial' ? {etagDoesNotMatch:'*'} : {etagMatches:revision};
      const draft = path === '/api/draft';
      if(!draft){
        if(env.STAGING===false && hasUnreviewedSamples(data))
          return problem('Remove or verify new sample entries before publishing. The labelled website examples can stay.');
        const awaiting = new Set((data.pending||[]).map(row=>row[0]));
        if([...awaiting].some(file=>linked(data,file)))return problem('Approve pending photos before using them.');
        delete data.pending;
      }
      const changed = await bucket.put(draft ? 'site/draft.json' : publishedKey,
        JSON.stringify(draft ? {data,base} : data),{onlyIf});
      if (!changed) return problem('Another session updated the site. Reload and reapply your changes.',409);
      return json({revision:changed.etag});
    }
    if (path === '/api/inbox' && method === 'GET') {
      const page = await bucket.list({prefix:'inbox/',limit:30,cursor:url.searchParams.get('cursor') || undefined});
      const records = await Promise.all(page.objects.map(async f=>(await bucket.get(f.key))?.json()));
      return json({entries:records.filter(Boolean),cursor:page.truncated ? page.cursor : ''});
    }
    if (/^\/api\/inbox\/\d{13}-[0-9a-f-]{36}$/.test(path)) {
      const key=path.slice(5);
      if (method === 'DELETE') {
        await bucket.delete(key);
        return json({deleted:true});
      }
      if (method === 'PUT') {
        const item = await bucket.get(key);
        if (!item) return problem('Enquiry no longer available.',404);
        const entry=await item.json();
        entry.done=(await request.json()).done === true;
        const changed=await bucket.put(key,JSON.stringify(entry),{onlyIf:{etagMatches:item.etag}});
        return changed ? json(entry) : problem('Please refresh the inbox.',409);
      }
    }
    return problem('Not found.',404);
  } catch (e) {
    if (e instanceof SyntaxError) return problem('Invalid submission.');
    return problem('Storage could not complete the request. Please retry.',503);
  }
}
