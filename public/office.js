'use strict';
// Upload only resized copies. At most one full-size bitmap is kept in memory.
async function webp(file){
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>25*1024*1024)throw Error('Use JPEG, PNG or WebP under 25 MB.');
  const bitmap=await createImageBitmap(file);
  const factor=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*factor));
  canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  try{canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);}
  finally{bitmap.close();}
  const result=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
  if(result?.type!=='image/webp')throw Error('This browser cannot convert to WebP.');
  return new File([result],'photo.webp',{type:result.type});
}
function loadGoogle(url){
  return new Promise((resolve,reject)=>{
    const script=node('script');
    script.src=url;
    script.onload=resolve;
    script.onerror=()=>reject(Error('Could not load Google.'));
    document.head.append(script);
  });
}
let pickerReady;
async function drivePicker(start,report){
  const {drive}=await api('config');
  if(!drive)return report('Connect Google Picker in the hosting settings first. You can upload local photos now.');
  if(!pickerReady){
    await Promise.all([loadGoogle('https://apis.google.com/js/api.js'),loadGoogle('https://accounts.google.com/gsi/client')]);
    await new Promise(resolve=>gapi.load('picker',resolve));
    pickerReady=true;
  }
  // No Drive scope is requested in the member sign-in flow.
  const client=google.accounts.oauth2.initTokenClient({
    client_id:drive.client,scope:'https://www.googleapis.com/auth/drive.file',include_granted_scopes:false,
    error_callback:()=>report('Google Drive was not connected.'),
    callback:response=>{
      if(!response.access_token)return report('Google Drive permission was not granted.');
      const token=response.access_token;
      const view=new google.picker.DocsView().setMimeTypes('image/jpeg,image/png,image/webp');
      new google.picker.PickerBuilder().addView(view).setAppId(drive.app).setDeveloperKey(drive.key)
        .setOAuthToken(token).enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
        .setCallback(result=>{
          if(result.action!==google.picker.Action.PICKED)return;
          start(result.docs,async entry=>{
            const res=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(entry.id)+'?alt=media&supportsAllDrives=true',{
              headers:{Authorization:'Bearer '+token}
            });
            if(!res.ok)throw Error('Download from Drive failed.');
            return res.blob();
          });
        }).build().setVisible(true);
    }
  });
  client.requestAccessToken();
}
function uploadPanel(body){
  const tip=node('div','','tip');
  const album=node('input');
  album.placeholder='Event or album name';
  album.maxLength=100;
  album.setAttribute('aria-label','Event or album name');
  const input=node('input');
  Object.assign(input,{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:true});
  const label=node('label','Add photos to review');
  label.append(album,input);
  const progress=node('p','Choose several photos. They’ll be converted to WebP and held for approval.');
  progress.setAttribute('role','status');
  const report=text=>progress.textContent=text;
  async function start(list,read=x=>x){
    if(busy||!tip.isConnected||!list.length)return;
    if(list.length+data.pending.length>500)return report('Review some photos first. The queue holds up to 500.');
    const added=[],errors=[];
    busy=true;
    toolbar();
    try{
      for(const file of list){
        report('Preparing photo '+(added.length+errors.length+1)+' of '+list.length+'…');
        try{
          const photo=await webp(await read(file));
          const result=await api('upload','POST',photo);
          const caption=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,200);
          added.push([result.path,caption||'Community activity',album.value.trim()]);
        }catch(e){errors.push(file.name+' · '+e.message);}
      }
    }finally{busy=false;toolbar();}
    if(added.length){
      section='pending';
      query='';
      change(()=>data.pending.push(...added));
      await persist();
    }
    status($('status').textContent+' '+added.length+' added to review. '+errors.slice(0,4).join(' · '));
  }
  input.onchange=()=>start([...input.files]);
  tip.append(label,button('Import selected photos from Google Drive',()=>drivePicker(start,report).catch(e=>report(e.message))),progress);
  if(section==='pending'&&data.pending.length)tip.append(button('Approve all reviewed photos',()=>{
    if(data.photos.length+data.pending.length>500)return status('Gallery capacity is 500 photos.');
    if(confirm('Approve every photo in this queue for the next publication?'))change(()=>data.photos.push(...data.pending.splice(0)));
  }));
  body.append(tip);
}
function applications(body){
  const statuses=['Received','Under review','Contacted','Completed','Closed'];
  const kinds=['Assistance','Volunteer','Internship','Celebration','Participation certificate','Appreciation letter'];
  const filters=node('form','','request-filters');
  const find=node('input');
  Object.assign(find,{type:'search',placeholder:'Reference, name, email or keyword',maxLength:180});
  const label=node('label','Search all applications');
  label.append(find);
  filters.append(label);
  function filter(title,options){
    const label=node('label',title);
    const select=node('select');
    select.add(new Option('All',''));
    for(const value of options)select.add(new Option(value,value));
    label.append(select);
    filters.append(label);
    return select;
  }
  const kind=filter('Request type',kinds);
  const state=filter('Status',statuses);
  const clear=button('Clear',()=>{filters.reset();load();},'text-link');
  filters.append(node('button','Search','btn'),clear);
  filters.onsubmit=e=>{e.preventDefault();load();};
  const results=node('div');
  body.replaceChildren(node('h2','Applications'),
    node('p','Members can read saved replies in their dashboard. For guests, use Reply by email to open a draft in your email app.'),
    filters,results);
  let version=0;
  const drafts=new Map();
  async function load(offset=0,criteria={query:find.value.trim(),kind:kind.value,status:state.value}){
    const current=++version;
    const list=node('div');
    const info=node('p','Loading applications…');
    info.setAttribute('role','status');
    results.replaceChildren(info,list);
    try{
      const {items,more}=await api('office/requests/search','POST',{...criteria,offset});
      if(current!==version||!results.isConnected)return;
      info.textContent=items.length?'Showing '+(offset+1)+'–'+(offset+items.length)+(more?' · More results available':''):
        'No matching applications.';
      for(const item of items)list.append(application(item,()=>load(offset&&items.length===1?offset-30:offset,criteria)));
      const pages=node('div','','actions');
      if(offset)pages.append(button('Previous page',()=>load(offset-30,criteria),'btn outline'));
      if(more)pages.append(button('Next page',()=>load(offset+30,criteria),'btn'));
      results.append(pages);
    }catch(e){if(current===version)info.textContent=e.message;}
  }
  function application(item,refresh){
    const row=node('details','','application');
    const summary=node('summary');
    const title=()=>summary.textContent=item.status+' · '+item.kind+' · '+item.name;
    title();
    let draft=drafts.get(item.id);
    if(draft)row.open=true;
    row.append(summary,
      node('small',new Date(item.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST · '+item.id.slice(0,8)+' · '+(item.account?'Member':'Guest')),
      node('h3',item.topic),node('p',item.note),node('p',item.email));
    const form=node('form');
    function field(key,title,values){
      const label=node('label',title);
      const input=node(values?'select':'textarea');
      if(values)for(const value of values)input.add(new Option(value||'None',value));
      else{input.rows=5;input.maxLength=2500;}
      input.name=key;
      input.value=(draft||item)[key];
      label.append(input);
      form.append(label);
      return input;
    }
    const statusField=field('status','Status',statuses);
    const documentType=field('document','Issue a document when completed',['','Participation certificate','Appreciation letter','Impact report']);
    const response=field('reply',item.account?'Reply shown in the member dashboard':'Reply for manual email follow-up');
    const msg=node('p');
    msg.setAttribute('role','status');
    const actions=node('div','','actions');
    const path='office/requests/'+item.id;
    const save=node('button','Save response','btn');
    const mail=link('Reply by email','');
    const print=button('Print or save PDF',()=>printRecord(item));
    const updateMail=()=>{
      mail.href='mailto:'+encodeURIComponent(item.email).replace('%40','@')+'?subject='+encodeURIComponent('Sanjeevini · '+item.id.slice(0,8))+'&body='+encodeURIComponent(response.value);
    };
    const values=()=>({status:statusField.value,document:documentType.value,reply:response.value,updated:draft?.updated??item.updated});
    const noteDraft=()=>{
      msg.textContent='Unsaved response. Save before leaving Applications.';
      updateMail();
    };
    if(draft)noteDraft();
    else updateMail();
    form.oninput=()=>{drafts.set(item.id,values());noteDraft();};
    form.onsubmit=async e=>{
      e.preventDefault();
      const payload=values();
      if(payload.document&&(payload.status!=='Completed'||!payload.reply.trim())){
        msg.textContent='Choose Completed and enter the approved document wording first.';
        return;
      }
      if(payload.document&&!confirm('Issue this document to '+item.name+'? Check the name, date, activity and representative.'))return;
      const controls=[...form.elements,...filters.elements];
      controls.forEach(control=>control.disabled=true);
      results.inert=true;
      try{
        const result=await api(path,'PUT',payload);
        Object.assign(item,payload,{updated:result.updated,reply:payload.reply.trim()});
        draft=null;
        drafts.delete(item.id);
        response.value=item.reply;
        title();
        updateMail();
        print.hidden=!item.document;
        msg.textContent=item.account?'Saved to the member dashboard.':'Saved. Use Reply by email to contact this guest.';
      }catch(e){msg.textContent=e.message;}
      finally{
        results.inert=false;
        controls.forEach(control=>control.disabled=false);
      }
    };
    print.hidden=!item.document;
    actions.append(save,mail,print,button('Delete',async()=>{
      if(!confirm('Delete this request and any associated document permanently?'))return;
      try{await api(path,'DELETE');drafts.delete(item.id);refresh();}
      catch(e){msg.textContent=e.message;}
    },'danger'));
    form.append(actions,msg);
    row.append(form);
    return row;
  }
  load();
}
