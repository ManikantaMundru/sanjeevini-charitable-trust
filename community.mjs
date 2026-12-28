import {history,notifyRequest,ready,sql as query} from './ledger.mjs';
import {checkoutEnabled,startOrder} from './payments.mjs';
import {reportTransfer} from './transfers.mjs';
// Member identities never grant trust-office access.
const send = (body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail = (error,status=400)=>send({error},status);
const valid = (s,n,optional=false)=>typeof s==='string' && s.length<=n && (optional||s.trim().length>0);
const kinds = ['Event registration','Volunteer','Internship','Assistance','Celebration','Participation certificate','Appreciation letter'];
const statuses = ['Received','Under review','Contacted','Completed','Closed'];
const documents = ['','Participation certificate','Appreciation letter','Impact report'];

export async function throttle(request,db){
  const ip=request.headers.get('cf-connecting-ip');
  if(!ip||!db)return true;
  const now=Date.now();
  await db.prepare('DELETE FROM limits WHERE expires < ?').bind(now).run();
  const row=await db.prepare('INSERT INTO limits VALUES (?, ?, 1) ON CONFLICT(address) DO UPDATE SET count=count+1 RETURNING count')
    .bind(ip,now+600000).first();
  return row.count<=20;
}
async function firebase(config,action,idToken){
  const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:'+action+'?key='+encodeURIComponent(config.apiKey),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken})
  });
  return response.ok?response.json():null;
}
export async function community(request,env,user,owner){
  const url=new URL(request.url);
  const path=url.pathname,method=request.method,db=env.DB;
  const {FIREBASE_API_KEY:apiKey,FIREBASE_PROJECT_ID:projectId,FIREBASE_APP_ID:appId}=env;
  const config=apiKey&&projectId&&appId?{apiKey,projectId,appId,authDomain:projectId+'.firebaseapp.com'}:null;
  if(path==='/api/config'&&method==='GET'){
    const {PICKER_KEY:key,GOOGLE_CLIENT_ID:client,PICKER_APP_ID:app}=env;
    return send({checkout:checkoutEnabled(env),firebase:config,drive:owner&&key&&client&&app?{key,client,app}:null});
  }
  if(!db)return fail('Member services are temporarily unavailable.',503);
  const sql=(s,...params)=>db.prepare(s).bind(...params);
  if(path.startsWith('/api/office/')){
    if(!owner)return fail('Owner access required.',403);
    const search=method==='POST'&&path==='/api/office/requests/search';
    if(search||(method==='GET'&&path==='/api/office/requests')){
      // Keep applicant names and emails out of URLs and access logs.
      const filters=search?await request.json():{};
      const {query='',kind='',status='',offset=Number(url.searchParams.get('offset'))}=filters||{};
      if(!valid(query,180,true)||(kind!==''&&!kinds.includes(kind))||
        (status!==''&&!statuses.includes(status))||!Number.isSafeInteger(offset)||offset<0)
        return fail('Check the application filters.');
      const where=[],params=[];
      if(kind){where.push('kind=?');params.push(kind);}
      if(status){where.push('status=?');params.push(status);}
      if(query.trim()){
        const fields=['id','name','email','topic','kind','note','reply','document'];
        where.push('('+fields.map(key=>'instr(lower('+key+'), lower(?)) > 0').join(' OR ')+')');
        params.push(...fields.map(()=>query.trim()));
      }
      const clause=where.length?' WHERE '+where.join(' AND '):'';
      const page=await sql('SELECT * FROM requests'+clause+' ORDER BY created DESC,id LIMIT 31 OFFSET ?',...params,offset).all();
      return send({items:page.results.slice(0,30),more:page.results.length>30});
    }
    const id=path.match(/^\/api\/office\/requests\/([0-9a-f-]{36})$/)?.[1];
    if(!id)return fail('Unknown request.',404);
    if(method==='DELETE'){
      await sql('DELETE FROM requests WHERE id=?',id).run();
      return send({deleted:true});
    }
    if(method!=='PUT')return fail('Unsupported action.',405);
    const {status,reply,document,updated}=await request.json();
    if(!statuses.includes(status)||!Number.isSafeInteger(updated)||
       !valid(reply,2500,true)||!documents.includes(document)||
       (document&&(status!=='Completed'||!reply.trim())))return fail('Add an approved message and mark completed before issuing a document.');
    const nextUpdated=Math.max(Date.now(),updated+1);
    const result=await sql('UPDATE requests SET status=?,reply=?,document=?,updated=? WHERE id=? AND updated=?',
      status,reply.trim(),document,nextUpdated,id,updated).run();
    if(!result.meta.changes)return fail('Request changed. Reload the list.',409);
    const item=await sql('SELECT id,account,email,status,updated FROM requests WHERE id=?',id).first();
    await notifyRequest(env,item,false);
    return send({saved:true,updated:nextUpdated});
  }
  let identity=user?.userId?{id:'site:'+user.userId,email:user.email,name:user.fullName||'',role:owner?'Owner':'Member'}:null;
  const token=request.headers.get('X-Member-Token');
  if(token){
    if(!config)return fail('Sign in again.',401);
    const person=(await firebase(config,'lookup',token))?.users?.[0];
    if(!person?.localId||!person.emailVerified||person.disabled)return fail('Please sign in again.',401);
    identity={id:'firebase:'+person.localId,email:person.email,name:person.displayName||'',role:'Member'};
  }
  if(method==='POST'&&(path==='/api/transfers'||path==='/api/giving/orders')){
    if(!await throttle(request,db))return fail('Please try again in ten minutes.',429);
    if(path==='/api/transfers')return reportTransfer(request,env,identity);
    return startOrder(request,env,identity);
  }
  const profile=identity?await sql('SELECT name,city,phone,events,updates FROM accounts WHERE id=?',identity.id).first():null;
  if(path==='/api/requests'&&method==='POST'){
    if(!await throttle(request,db))return fail('Please try again in ten minutes.',429);
    const raw=await request.text();
    if(raw.length>4800)return fail('Please shorten your message.');
    const {name,email,kind,topic,note,consent,website}=JSON.parse(raw);
    const contact=identity?.email||email;
    if(website||!consent||!valid(name,80)||!valid(contact,180)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)||
       !kinds.includes(kind)||!valid(topic,320)||!valid(note,1200))return fail('Check your details and consent to follow-up.');
    const id=crypto.randomUUID(),now=Date.now();
    await sql('INSERT INTO requests (id,account,name,email,kind,topic,note,created,updated,status,reply,document) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id,identity?.id||null,name.trim(),contact.trim(),kind,topic.trim(),note.trim(),now,now,'Received','','').run();
    await notifyRequest(env,{id,email:contact.trim(),status:'Received',updated:now},true);
    return send({reference:id.slice(0,8),tracked:!!identity},201);
  }
  if(path!=='/api/member')return fail('Unknown service.',404);
  if(!identity)return method==='GET'?send({identity:null}):fail('Sign in first.',401);
  if(method==='GET'){
    const {results}=await sql('SELECT id,kind,topic,name,created,updated,status,reply,document FROM requests WHERE account=? ORDER BY created DESC',identity.id).all();
    return send({identity:{email:identity.email,name:identity.name,role:identity.role,external:!!token},profile,requests:results,donations:await history(env,identity.id)});
  }
  if(method==='PUT'){
    const {name,city,phone,events,updates}=await request.json();
    if(!valid(name,80)||!valid(city,90,true)||!valid(phone,25,true)||!/^[+0-9() -]*$/.test(phone))return fail('Check your name and phone number.');
    await sql('INSERT OR REPLACE INTO accounts VALUES (?,?,?,?,?,?)',identity.id,name.trim(),city.trim(),phone.trim(),+!!events,+!!updates).run();
    return send({saved:true});
  }
  if(method==='DELETE'){
    if((await request.json()).confirm!=='DELETE')return fail('Confirm deletion first.');
    await ready(env);
    if(token&&!await firebase(config,'delete',token))return fail('Sign in again before deleting this account.',401);
    await db.batch([query(env,'UPDATE donations SET account=NULL WHERE account=?',identity.id),sql('DELETE FROM requests WHERE account=?',identity.id),sql('DELETE FROM accounts WHERE id=?',identity.id)]);
    return send({deleted:true});
  }
  return fail('Unsupported action.',405);
}
