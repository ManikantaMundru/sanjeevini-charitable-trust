import {recordTransfer,reviewTransfer} from './payments.mjs';
import {notifyDonation,ready,sql} from './ledger.mjs';
// Private transfer reports use their own R2 keys, separate from published media.
const limit = 5 * 1024 * 1024;
const privateHeaders = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json = (body,status=200)=>Response.json(body,{status,headers:privateHeaders});
const fail = (message,status=400)=>json({error:message},status);
const types = {pdf:'application/pdf',jpg:'image/jpeg',png:'image/png',webp:'image/webp'};
const prefix='transfer-reports/';
const attachment=id=>'transfer-proofs/'+id;
const states=['Pending review','Verified','Needs follow-up'];

function proofExtension(bytes){
  const starts=(values,offset=0)=>values.every((b,i)=>bytes[offset+i]===b);
  if(starts([0x89,80,78,71,13,10,26,10]))return 'png';
  if(starts([255,216,255]))return 'jpg';
  if(starts([37,80,68,70,45]))return 'pdf';
  if(starts([82,73,70,70])&&starts([87,69,66,80],8))return 'webp';
  return '';
}

export async function reportTransfer(request,env,identity){
  const bucket=env.BUCKET;
  const testMode=env.STAGING;
  const size=Number(request.headers.get('content-length'));
  if(!size||size>limit+16384)return fail('Send a form with a receipt up to 5 MB.',413);
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data'))return fail('Invalid submission.');
  let form;
  try{form=await request.formData();}catch{return fail('Could not read this form.');}
  const get=key=>typeof form.get(key)==='string'?form.get(key).trim():'';
  const name=get('name'),email=identity?.email||get('email'),transaction=get('transaction');
  const amount=Number(get('amount'));
  if(get('website')||get('consent')!=='on'||!name||name.length>80||email.length>180||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail('Check your name, email and consent.');
  if(!/^\d+$/.test(get('amount'))||!Number.isSafeInteger(amount*100)||amount<=0)return fail('Enter a positive amount in whole rupees.');
  if(transaction&&!/^[a-zA-Z0-9][a-zA-Z0-9 ._\/-]{2,79}$/.test(transaction))return fail('Check the transaction ID or UTR.');
  const file=form.get('proof');
  const hasFile=file&&typeof file!=='string'&&file.size>0;
  if(!hasFile&&!transaction)return fail('Enter a transaction ID or attach a receipt.');
  let bytes,ext='';
  if(hasFile){
    if(file.size>limit)return fail('Maximum receipt size is 5 MB.',413);
    bytes=new Uint8Array(await file.arrayBuffer());
    ext=proofExtension(bytes);
    if(!ext||types[ext]!==file.type)return fail('Upload a PDF, JPG, PNG or WebP receipt.');
  }
  const now=Date.now();
  const id=String(9999999999999-now)+'-'+crypto.randomUUID();
  const entry={id,name,email,amount,transaction,ext,method:amount<100000?'UPI':'Bank transfer',
    created:new Date(now).toISOString(),status:states[0],test:!!testMode};
  await ready(env);
  if(bytes)await bucket.put(attachment(id),bytes);
  try{await bucket.put(prefix+id,JSON.stringify(entry));}
  catch(error){
    if(bytes)await bucket.delete(attachment(id));
    throw error;
  }
  const record=await recordTransfer(env,entry,identity?.id);
  await notifyDonation(env,record);
  return json({reference:id.slice(14,22),status:entry.status},201);
}

// The caller checks editor access before any lookup.
export async function manageTransfers(request,env){
  const bucket=env.BUCKET;
  await ready(env);
  const url=new URL(request.url);
  if(url.pathname==='/api/transfers'&&request.method==='GET'){
    const page=await bucket.list({prefix,limit:25,cursor:url.searchParams.get('cursor')||undefined});
    const items=await Promise.all(page.objects.map(async ({key})=>{
      const object=await bucket.get(key);
      return object?{...await object.json(),revision:object.etag}:null;
    }));
    const entries=items.filter(Boolean);
    if(entries.length){
      const placeholders=entries.map(()=>'?').join(',');
      const {results}=await sql(env,'SELECT id,status,receipt FROM donations WHERE id IN ('+placeholders+')',...entries.map(r=>r.id)).all();
      for(const item of entries){
        const d=results.find(row=>row.id===item.id);
        if(d){item.status=d.status;item.receipt=d.receipt;}
      }
    }
    return json({entries,cursor:page.truncated?page.cursor:''});
  }
  const match=url.pathname.match(/^\/api\/transfers\/(\d{13}-[a-f0-9-]{36})(\/proof)?$/);
  if(!match)return fail('Report not found.',404);
  const [,id,proof]=match;
  const record=await bucket.get(prefix+id);
  if(!record)return fail('Report no longer available.',404);
  const item=await record.json();
  if(proof){
    if(request.method!=='GET'||!item.ext)return fail('Receipt not found.',404);
    const file=await bucket.get(attachment(id));
    if(!file)return fail('Receipt not found.',404);
    return new Response(file.body,{headers:{...privateHeaders,
      'Content-Type':'application/octet-stream','Content-Security-Policy':"default-src 'none'; sandbox",
      'Content-Disposition':'attachment; filename="transfer-'+id.slice(14,22)+'.'+item.ext+'"'}});
  }
  if(request.method==='DELETE'){
    await sql(env,"DELETE FROM donations WHERE id=? AND verified IS NULL",id).run();
    if(item.ext)await bucket.delete(attachment(id));
    await bucket.delete(prefix+id);
    return json({deleted:true});
  }
  if(request.method!=='PUT')return fail('Unsupported action.',405);
  const {status,revision,bankReference}=await request.json();
  if(!states.includes(status))return fail('Select a review status.');
  if(revision!==record.etag)return fail('Report changed. Reload the list.',409);
  const reviewed=await reviewTransfer(env,item,status,bankReference||item.transaction);
  if(reviewed.error)return fail(reviewed.error,409);
  item.status=status;
  const changed=await bucket.put(prefix+id,JSON.stringify(item),{onlyIf:{etagMatches:record.etag}});
  if(!changed)return fail('Report changed. Reload the list.',409);
  return json({revision:changed.etag,status,receipt:reviewed.record.receipt});
}
