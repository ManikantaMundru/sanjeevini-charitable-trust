'use strict';
const $ = id => document.getElementById(id);
function node(tag,text='',className='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=className;
  return el;
}
function button(label,click,className='') {
  const b=node('button',label,className);
  b.type='button';
  b.onclick=click;
  return b;
}
function link(label,href) {
  const a=node('a',label);
  a.href=href;
  return a;
}
function picture(id) {
  const img=new Image();
  img.loading='lazy';
  img.decoding='async';
  img.src=id.startsWith('/') ? id : '/images/'+id+({pranay:'.jpeg',malleswari:'.png'}[id]||'.jpg');
  img.alt='';
  return img;
}
async function api(path,method='GET',value) {
  const file=value instanceof File;
  const response=await fetch('/api/'+path,{
    method,cache:'no-store',
    headers:{'X-Trust-Request':'1','Content-Type':file?value.type:'application/json'},
    body:file?value:JSON.stringify(value)
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok || !result) throw Error(result?.error||'Could not reach the trust office. Check your connection and sign-in.');
  return result;
}
const sample=['sample','Mark as a sample until verified','checkbox'];
const schemas={
  giving:['Donation methods','Add a verified QR for gifts below ₹1,00,000. Bank transfers start at ₹1,00,000. Leave all four bank fields empty to disable transfers. Check every detail before publishing.',[
    ['qr','UPI QR code','qr'],['holder','Beneficiary name','optional',120],['bank','Bank and branch','optional',120],['account','Account number','optional',24],['ifsc','IFSC','optional',11]
  ],1,1],
  volunteers:['Volunteer profiles','Publish a volunteer profile only with permission.',[
    ['name','Name','text',80],['role','Role and city','text',90],['bio','Volunteer story','area',420],sample
  ]],
  pending:['Review photos','These photos remain private until approved and published. Remove to reject, or edit the caption and album first.',[
    [1,'Caption','area',200],[2,'Event album','album',100]
  ],0,500],
  profile:['Trust details','Update the introduction, contact details and donation appeal. Use Donation methods to manage UPI and bank details.',[
    ['welcome','Welcome line','text',900],['heading','About heading','text',900],['emphasis','About emphasis','text',900],
    ['intro','Introduction','area',900],['about','About the trust','area',900],
    ['phone','Phone with country code','tel',25],['email','Contact email','email',180],
    ['contact','Contact invitation','area',900],['appeal','Donation appeal','area',900],
    ['registrationNumber','Trust registration number (optional)','optional',90],
    ['registration12A','12A / 12AB status and validity, if verified','optional',130],
    ['approval80G','80G status and validity, if verified (also shown to donors)','optional',130],
    ['fcraRegistration','FCRA number and certificate date (optional)','optional',130]
  ],1,1],
  stories:['Homepage slides','The first slide opens the homepage. Use a landscape photo with room for the headline.',[
    ['title','First line','text',50],['emphasis','Second line','text',50],
    ['description','Introduction','area',320],['image','Background','image']
  ],1,12],
  programmes:['Programmes','The three areas of work also appear in the volunteer form.',[
    ['title','Programme name','text',70],['text','Description','area',450],['action','Button label','text',60]
  ],3,3],
  locations:['Impact map','Add a location and tap the India map to place its pin. Only verified locations appear on the public map.',[
    ['city','City or district','text',50],['title','Local project'],['text','Local story','area',900],['map','Position','map'],sample
  ],1,80],
  statistics:['Impact figures','Check every total before adding a reporting period and source. Leave the period blank to show programme, city and photo counts instead.',[
    [0,'Number or value','text',15],[1,'Label','text',40]
  ],1,6],
  events:['Events','Times use Indian Standard Time. Leave the end blank for a one-hour event. After the end time, published events appear under Past events with their linked album. Registration requests appear in Applications.',[
    ['title','Event title'],['date','Start date and time in India','datetime-local'],['end','End date and time in India (optional)','event-end'],['location','Venue and city'],['details','What to expect','area',700],['album','Event album','album',100],sample
  ]],
  posts:['Articles & highlights','Use a blank line between paragraphs. The first article appears first on the website.',[
    ['title','Headline'],['category','Section',['Blog','Event highlights']],['image','Cover photo','image'],
    ['intro','Summary','area',400],['body','Article','paragraphs',60000],['album','Event album','album',100],sample
  ]],
  photos:['Photo gallery','The first four approved photos appear on the homepage. Only use photos you have permission to share.',[
    [0,'Photo','image'],[1,'Caption and image description','area',200],[2,'Event album','album',100]
  ],0,500],
  quotes:['Testimonials','Use approved quotes and include where they came from.',[
    ['name','Display name'],['role','Role'],['source','Source for office records'],['attribution','Public location or year, if verified','optional',90],['quote','Quote','area',600]
  ]],
  trustees:['Trustees','Manage the public trustee directory and email links.',[
    ['name','Full name'],['role','Position'],['email','Public email','email'],['image','Portrait','image']
  ],1,30],
  documents:['Documents','Upload a public PDF or leave the file empty to show a request button. Remove private details before uploading.',[
    ['title','Record name'],['category','Type',['Registration','Reports','Policies']],
    ['description','Description','area',360],['file','Document','pdf']
  ]]
};
const examples=['locations','events','posts','volunteers'];
let data,live,revision,draftRevision,saved,conflict,busy=false,section='overview',query='';
const historyStack=[];
const dirty=()=>data && saved!==JSON.stringify(data);
const countSamples=()=>examples.reduce((n,k)=>n+data[k].filter(a=>a.sample).length,0);
function status(text='') { $('status').textContent=text; }
const productionOffice=location.hostname==='admin.sanjeevinicharitabletrust.in';
if(productionOffice)document.querySelector('.open-site').href='https://www.sanjeevinicharitabletrust.in/';
function toolbar() {
  const changed=dirty();
  $('state').textContent=busy?'Saving…':changed?'Unsaved changes':conflict?'Older draft available':
    JSON.stringify(live)===saved?'Up to date':'Draft saved';
  $('storage').textContent=productionOffice?'Production · Owner access':'Private site · Owner access';
  $('undo').disabled=busy||!historyStack.length;
  $('publish').disabled=busy||!data||(revision!=='initial'&&JSON.stringify({...data,pending:[]})===JSON.stringify(live));
  $('preview').href=draftRevision==='initial'&&!dirty()?'/':'/?preview=1';
  $('preview').textContent=conflict?'Preview older draft':'Preview';
  $('save').disabled=busy||!data||(!changed&&!conflict&&draftRevision!=='initial');
  $('body').inert=busy;
  $('sections').inert=busy;
}
function rememberEdit() {
  historyStack.push(structuredClone(data));
  if(historyStack.length>25)historyStack.shift();
}
function change(edit) {
  rememberEdit();
  edit();
  status();
  render();
}
function go(key) {
  query='';
  section=key;
  status();
  render();
  window.scrollTo(0,0);
}
function navigation() {
  const nav=$('sections');
  const previous=nav.scrollLeft;
  nav.replaceChildren();
  for(const [title,keys] of Object.entries({
    Office:['overview','requests','donations','transfers','inbox'],Website:['profile','stories','programmes','locations','statistics'],
    Community:['events','posts','photos','pending','volunteers','quotes'],Trust:['trustees','documents','giving']
  })) {
    nav.append(node('h3',title));
    for(const k of keys){
      const b=button(schemas[k]?.[0] || (k==='overview'?'Overview':k==='requests'?'Applications':k==='donations'?'Donations':k==='transfers'?'Transfer proofs':'Enquiries'),()=>go(k));
      b.setAttribute('aria-current',String(section===k));
      if(data[k]) b.append(node('small',data[k].length));
      nav.append(b);
    }
  }
  nav.scrollLeft=previous;
}
function overview(body) {
  body.append(node('h2','Trust office'),node('p','Edit the website here. Save a draft to preview it privately, then publish to update the current site.'));
  officeStats(body);
  body.append(node('h3','Website content'));
  const chart=node('div','','chart');
  for(const k of ['locations','events','posts','photos','quotes','documents']) {
    const b=button(schemas[k][0],()=>go(k));
    b.prepend(node('strong',data[k].length));
    chart.append(b);
  }
  body.append(chart);
  const tip=node('div','','tip');
  const n=countSamples();
  const missing=data.documents.filter(d=>!d.file).length;
  tip.append(node('h3','Before you share'),
    node('p',n+' starter entries · '+missing+' documents available by request. Sample map pins stay off the website. Review them in their sections or remove them together.'));
  const actions=node('div','','actions');
  if(n)actions.append(button('Remove all samples',()=>{
    if(!data.locations.some(a=>!a.sample))return status('Keep at least one verified location first.');
    if(confirm('Remove '+n+' sample entries from your working copy?'))change(()=>{
      for(const key of examples)data[key]=data[key].filter(x=>!x.sample);
    });
  }));
  actions.append(button('View applications',()=>go('requests')),button('Review photos ('+data.pending.length+')',()=>go('pending')),button('Review documents',()=>go('documents')),button('Open enquiries',()=>go('inbox')));
  tip.append(actions);
  const tools=node('div','','row');
  tools.append(button('Export content as JSON',()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=link('Export',url);
    a.download='sanjeevini-content.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }),button('Restore published copy',()=>{
    if(confirm('Replace the working copy with the published content? Save the draft afterwards to keep this change.'))
      change(()=>data=structuredClone(live));
  }));
  body.append(tip,tools);
}
function render() {
  toolbar();
  navigation();
  const body=$('body');
  body.replaceChildren();
  if(conflict){
    const banner=node('div','','tip');
    banner.append(node('p','A saved draft predates the current publication. Check it before replacing it.'),
      button('Load older draft',()=>{
        if(confirm('Load the older draft into this working copy?'))change(()=>data=structuredClone(conflict));
      }));
    body.append(banner);
  }
  if(section==='overview') return overview(body);
  if(section==='requests')return applications(body);
  if(section==='donations')return donationRegister(body);
  if(section==='transfers')return transferQueue(body);
  if(section==='inbox')return inbox(body);
  const [title,description,,min=0,max=100]=schemas[section];
  body.append(node('h2',title),node('p',description));
  const items=data[section];
  if(section==='giving'){
    const method=data.giving[0];
    const summary=node('div','','tip');
    summary.append(node('strong','Payment setup'),
      node('p','UPI below ₹1,00,000 · '+(method?.qr?'QR image added':'Off')),
      node('p','Bank transfer from ₹1,00,000 · '+(method?.account?'Account ending in '+method.account.slice(-4):'Off')),
      node('p','Save a draft, then open Preview and select Donate to check the QR image and bank details. Do not make a test payment.'));
    if(draftRevision!=='initial'&&!dirty()){
      const check=link('Review saved donation methods','/?preview=1#/donate');
      check.target='_blank';
      check.rel='noopener';
      summary.append(check);
    }
    summary.append(button('Review transfer proofs',()=>go('transfers')));
    body.append(summary);
  }
  if(section==='photos'||section==='pending')uploadPanel(body);
  if(section==='statistics') {
    const note=node('div','','row');
    note.append(node('p',(data.statisticsPeriod||'Totals hidden')+' · '+data.statisticsNote),
      button('Edit period and source',()=>edit('note')));
    body.append(note);
  }
  const bar=node('div','','bar-actions');
  const search=node('input');
  search.type='search';
  search.placeholder='Search '+title.toLowerCase();
  search.setAttribute('aria-label',search.placeholder);
  search.value=query;
  search.oninput=()=>{query=search.value;rows();};
  if(max>1)bar.append(search);
  if(max>min&&!['photos','pending'].includes(section)){
    const add=button(section==='locations'?'Add location':'Add new',()=>edit(-1),'btn');
    add.disabled=items.length>=max;
    bar.append(add);
  }
  const list=node('div');
  body.append(bar,list);
  const bulk=['photos','pending'].includes(section)?photoSelection(body,list,items):null;
  function rows(){
    list.replaceChildren();
    bulk?.reset();
    items.forEach((item,i)=>{
      if(!JSON.stringify(item).toLowerCase().includes(query.trim().toLowerCase()))return;
      const row=node('div','','row');
      if(bulk)row.append(bulk.checkbox(item));
      const image=['photos','pending'].includes(section)?item[0]:item.image||item.qr;
      if(image){
        const thumb=picture(image);
        thumb.loading='lazy';
        const full=link('',thumb.src);
        full.target='_blank';
        full.rel='noopener';
        full.setAttribute('aria-label','View full image');
        full.append(thumb);
        row.append(full);
      }
      const copy=node('div','','description');
      const label=item.city||item.title||item.name||item.welcome||item[1]||'UPI and bank transfer';
      let eventStatus='';
      if(section==='events'&&!item.sample){
        const end=Date.parse((item.end||item.date)+':00+05:30')+(item.end?0:3600000);
        eventStatus=end<=Date.now()?'Past event · ':'Upcoming · ';
      }
      const detail={locations:item.title,statistics:item[0],events:eventStatus+item.date?.replace('T',' ')+' IST · '+item.location,
        documents:item.category+(item.file?' · PDF':' · By request'),photos:item[2]||'No album',pending:item[2]||'Awaiting approval',giving:(item.qr?'QR attached':'No QR')+' · '+(item.bank||'Bank transfer off'),volunteers:item.role,
        stories:item.emphasis,profile:item.email,quotes:item.quote,trustees:item.role,posts:item.category,programmes:item.text}[section];
      copy.append(node('strong',label),node('small',(item.sample?'Sample · ':'')+detail));
      if(item.file)copy.append(link('Check PDF',item.file));
      const controls=node('div','','actions');
      controls.append(button('Edit',()=>edit(i)));
      if(section==='pending')controls.append(button('Approve',()=>{
        if(data.photos.length>=500)return status('Gallery full.');
        change(()=>data.photos.push(...items.splice(i,1)));
      }));
      if(section==='photos')controls.append(button('Unapprove',()=>{
        if(data.pending.length>=500)return status('Review queue full.');
        change(()=>data.pending.push(...items.splice(i,1)));
      }));
      if(!query && !['events','programmes'].includes(section))for(const step of [-1,1]){
        const j=i+step;
        if(items[j]) controls.append(button(step<0?'Move up':'Move down',()=>change(()=>[items[i],items[j]]=[items[j],items[i]])));
      }
      if(items.length>min)controls.append(button('Remove',()=>{
        if(confirm('Remove “'+label+'” from the working copy?'))change(()=>items.splice(i,1));
      },'danger'));
      row.append(copy,controls);
      list.append(row);
    });
    if(!list.childElementCount)list.append(node('p',query?'No matches.':'No entries yet.'));
  }
  rows();
}

function mapControl(item,reads) {
  const map=node('div');
  map.id='mapedit';
  const img=new Image();
  img.src='/images/india.png';
  img.draggable=false;
  img.alt='India. Tap to place a pin or use the percentage fields below.';
  const marker=node('i');
  map.append(img,marker);
  const coords=node('div','','coords');
  const inputs={};
  function draw(){
    marker.hidden=['x','y'].some(k=>!inputs[k].value);
    marker.style.left=inputs.x.value+'%';
    marker.style.top=inputs.y.value+'%';
  }
  for(const k of ['x','y']){
    const label=node('label',k==='x'?'From left (%)':'From top (%)');
    const field=node('input');
    Object.assign(field,{type:'number',min:0,max:100,step:.01,value:item[k]??'',required:true,oninput:draw});
    inputs[k]=field;
    label.append(field);
    coords.append(label);
    reads.push(()=>item[k]=field.valueAsNumber);
  }
  map.onclick=e=>{
    const rect=img.getBoundingClientRect();
    const pct=n=>Math.max(0,Math.min(100,n*100)).toFixed(2);
    inputs.x.value=pct((e.clientX-rect.left)/rect.width);
    inputs.y.value=pct((e.clientY-rect.top)/rect.height);
    draw();
  };
  draw();
  $('inputs').append(node('strong','Tap the map to place the pin'),map,coords);
}
function mediaControl(item,key,type,caption,uploads) {
  const isPhoto=type==='image',qr=type==='qr';
  let selected=item[key]||'';
  const wrapper=node('div');
  const file=node('input');
  file.type='file';
  file.accept=isPhoto||qr?'image/jpeg,image/png,image/webp':'application/pdf';
  if(isPhoto) {
    const select=node('select');
    const label=node('label',caption);
    select.add(new Option('Upload a new photo…',''));
    const library=new Map([...content.photos,...data.photos]);
    for(const entry of [...content.stories,...content.trustees,...data.stories,...data.trustees,...data.posts]){
      if(!library.has(entry.image))library.set(entry.image,entry.name||entry.title);
    }
    for(const [id,name] of library)select.add(new Option(name,id));
    select.value=selected;
    const thumb=node('div');
    const show=()=>{
      thumb.replaceChildren();
      if(selected){
        const img=picture(selected);
        img.className='thumb';
        thumb.append(img);
      }
    };
    select.onchange=()=>{file.value='';selected=select.value;show();};
    file.onchange=()=>{
      if(!file.files.length)return;
      select.value=selected='';
      const img=new Image();
      img.className='thumb';
      img.src=URL.createObjectURL(file.files[0]);
      img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
      thumb.replaceChildren(img);
    };
    label.append(select);
    wrapper.append(label,thumb);
    show();
  }else if(selected){
    const box=node('label');
    const remove=node('input');
    remove.type='checkbox';
    remove.onchange=()=>selected=remove.checked?'':item[key];
    if(qr){const img=picture(selected);img.className='thumb';wrapper.append(img);}
    box.append(remove,qr?'Remove UPI QR code':'Remove current PDF and accept requests');
    wrapper.append(box);
  }
  const label=node('label',qr?'Upload verified QR image (optional)':isPhoto?'Upload JPEG, PNG or WebP':'Upload PDF (optional)');
  label.append(file,node('small','Maximum 10 MB. Uploading a file replaces your selection.'));
  wrapper.append(label);
  $('inputs').append(wrapper);
  uploads.push(async()=>{
    const upload=file.files[0];
    if(upload && upload.size>10485760)throw Error('Choose a file under 10 MB.');
    if(upload&&qr&&!['image/png','image/jpeg','image/webp'].includes(upload.type))throw Error('Choose a QR image.');
    if(isPhoto&&!selected&&!upload)throw Error('Choose a photo or upload one.');
    item[key]=upload?(await api('upload','POST',isPhoto?await webp(upload):upload)).path:selected;
  });
}
function edit(index) {
  const note=index==='note';
  const fresh=index===-1;
  const item=note?{source:data.statisticsNote,period:data.statisticsPeriod}:fresh?(['statistics','photos'].includes(section)?[]:{}):structuredClone(data[section][index]);
  const schema=note?[['period','Reporting period including year (optional)','optional',60],['source','Source for all figures','area',300]]:schemas[section][2];
  const reads=[],uploads=[];
  $('inputs').replaceChildren();
  $('validation').textContent='';
  if(section!=='locations' && item.exampleId && item.sample) {
    $('inputs').append(node('p','This entry appears publicly. The sample checkbox is private to the office. Keep it checked until dates, details and permissions are confirmed.','tip'));
  }
  $('title').textContent=note?'Impact source':(fresh?'Add · ':'Edit · ')+schemas[section][0];
  for(const [key,caption,type='text',max=150] of schema){
    if(type==='map'){ mapControl(item,reads);continue; }
    if(['image','pdf','qr'].includes(type)){mediaControl(item,key,type,caption,uploads);continue;}
    const label=node('label',caption);
    const options=Array.isArray(type);
    const area=['area','paragraphs'].includes(type);
    const field=node(options?'select':area?'textarea':'input');
    const optional=['optional','album','event-end'].includes(type);
    if(type==='album'){
      const choices=node('datalist');
      choices.id='album-names';
      for(const name of new Set([...data.photos,...data.pending].map(a=>a[2]).concat([...data.events,...data.posts].map(a=>a.album)).filter(Boolean)))choices.append(new Option(name,name));
      label.append(choices);
      field.setAttribute('list',choices.id);
      field.placeholder='Choose or type a new album';
    }
    if(options)for(const option of type)field.add(new Option(option,option));
    else if(!area) field.type=type==='event-end'?'datetime-local':optional?'text':type;
    if(type==='checkbox'){
      field.checked=item[key]??true;
      label.prepend(field);
    }else{
      field.required=!optional;
      field.maxLength=max;
      if(type==='tel')field.pattern='\\+?[0-9 \\(\\)\\-]{8,24}';
      if(type==='paragraphs')field.rows=10;
      field.value=type==='paragraphs'?(item[key]||[]).join('\n\n'):item[key]??(options?type[0]:'');
      label.append(field);
    }
    reads.push(()=>{
      const value=field.value.trim();
      if(!optional&&type!=='checkbox'&&!value)throw Error('Complete the field “'+caption+'”.');
      item[key]=type==='paragraphs'?value.split(/\n\s*\n/).map(s=>s.trim()):type==='checkbox'?field.checked:value;
      if(type==='paragraphs'&&item[key].some(p=>p.length>6000))throw Error('Split paragraphs longer than 6,000 characters.');
    });
    $('inputs').append(label);
  }
  if(section==='giving'){
    const label=node('label','Confirm new bank account number');
    const confirmAccount=node('input');
    Object.assign(confirmAccount,{type:'text',inputMode:'numeric',autocomplete:'off',maxLength:24});
    label.append(confirmAccount,node('small','Required only when adding or changing the account number.'));
    $('inputs').append(label);
    reads.push(()=>{
      if(item.account&&item.account!==data.giving[index].account&&confirmAccount.value.trim()!==item.account)
        throw Error('The account numbers do not match. Check both entries.');
    });
  }
  $('fields').onsubmit=async e=>{
    e.preventDefault();
    if($('apply').disabled)return;
    $('apply').disabled=$('cancel').disabled=true;
    $('inputs').inert=true;
    $('validation').textContent='Applying…';
    try{
      reads.forEach(read=>read());
      if(note && item.period && (!/\b(?:19|20)\d{2}\b/.test(item.period)||/period was not specified/i.test(item.source)))
        throw Error('Include a four-digit year and replace the old source with the record supporting these figures.');
      if(item.exampleId && !item.sample)delete item.exampleId;
      if(section==='events'){
        if(item.end&&item.end<=item.date)throw Error('End time must be after the event starts.');
        if(!item.id)item.id='event-'+crypto.randomUUID();
      }
      if(section==='giving'){
        item.ifsc=item.ifsc.toUpperCase();
        if((item.bank||item.account||item.holder||item.ifsc)&&(!item.bank||!item.holder||!/^\d{6,24}$/.test(item.account)||!(/^[A-Z]{4}0[A-Z0-9]{6}$/).test(item.ifsc)))throw Error('Complete all bank fields with a valid IFSC and account number, or clear all four.');
      }
      for(const upload of uploads)await upload();
      query='';
      change(()=>{
        if(note){data.statisticsNote=item.source;data.statisticsPeriod=item.period;}
        else if(fresh)data[section].push(item);
        else data[section][index]=item;
      });
      $('edit').close();
      status('Working copy updated. Save a draft to preview your changes.');
    }catch(e){$('validation').textContent=e.message;}
    finally{$('inputs').inert=false;$('apply').disabled=$('cancel').disabled=false;}
  };
  $('edit').showModal();
  $('edit').scrollTop=0;
}
$('cancel').onclick=()=>$('edit').close();
$('edit').oncancel=e=>{if($('apply').disabled)e.preventDefault();};
function inbox(body){
  const list=node('div');
  const more=button('Load more',()=>load(),'btn outline');
  body.append(node('h2','Enquiries'),node('p','Volunteer requests, document requests and contact messages. Changes here take effect immediately.'),list,more);
  let cursor='';
  async function load(){
    more.disabled=true;
    more.textContent='Loading…';
    try{
      const result=await api('inbox?cursor='+encodeURIComponent(cursor));
      cursor=result.cursor;
      for(const item of result.entries){
        const row=node('div','','row');
        const copy=node('div','','description');
        const date=new Date(item.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
        const meta=node('small',item.name+' · '+item.email+' · '+date+' IST');
        const actions=node('div','','actions');
        const toggle=button('',()=>update('PUT'));
        function mark(){
          toggle.textContent=item.done?'Reopen':'Mark handled';
          row.style.background=item.done?'#edf4e9':'';
        }
        async function update(method){
          if(method==='DELETE'&&!confirm('Permanently delete this enquiry?'))return;
          actions.inert=true;
          try{
            const result=await api('inbox/'+item.id,method,{done:!item.done});
            if(result.deleted){row.remove();empty();}
            else {item.done=result.done;mark();}
          }catch(error){status(error.message);}
          finally{actions.inert=false;}
        }
        mark();
        const reply=link('Reply by email','mailto:'+encodeURIComponent(item.email).replace('%40','@')+'?subject='+encodeURIComponent('Re: '+item.subject));
        actions.append(reply,toggle,button('Delete',()=>update('DELETE'),'danger'));
        copy.append(node('strong',item.subject),meta,node('p',item.message),actions);
        row.append(copy);
        list.append(row);
      }
      more.hidden=!cursor;
      empty();
    }catch(e){if(list.isConnected)status(e.message);}
    finally{more.disabled=false;more.textContent=cursor?'Load more':'Retry';}
  }
  function empty(){if(!list.childElementCount&&!cursor)list.append(node('div','Your inbox is empty.','tip'));}
  load();
}
async function saveDraft(){
  const response=await api('draft','PUT',{data,revision:draftRevision,base:revision});
  draftRevision=response.revision;
  saved=JSON.stringify(data);
  conflict=null;
}
async function persist(publish=false){
  if(busy||!data)return;
  if(conflict&&!confirm('Replace the older saved draft with this working copy?'))return;
  if(publish&&!confirm('Publish the working copy to this site? It contains '+countSamples()+' entries labelled as samples.'))return;
  busy=true;
  toolbar();
  status();
  try{
    await saveDraft();
    if(publish){
      const next=await api('content','PUT',{revision,data});
      live=structuredClone(data);live.pending=[];
      revision=next.revision;
      await saveDraft().catch(()=>{status('Published. Please reload before editing again to refresh your draft.');});
    }
    if(!$('status').textContent)status(publish?'Published to the current website.':'Draft saved. Use Preview to review the website.');
  }catch(error){status(error.message);}
  finally{busy=false;render();}
}
$('save').onclick=()=>persist();
$('publish').onclick=()=>persist(true);
$('preview').onclick=e=>{
  if(data&&!busy&&!dirty()&&draftRevision==='initial'){
    $('preview').href='/';
    return;
  }
  $('preview').href='/?preview=1';
  if(busy||!data||dirty()){
    e.preventDefault();
    status('Save a draft before opening Preview.');
  }
};
$('undo').onclick=()=>{
  if(!historyStack.length||busy)return;
  data=historyStack.pop();
  status('Last edit undone.');
  render();
};
window.addEventListener('beforeunload',e=>{
  if(dirty()||busy){e.preventDefault();e.returnValue=true;}
});
async function init(){
  toolbar();
  $('state').textContent='Connecting…';
  try{
    const [site,draft]=await Promise.all([api('content'),api('draft')]);
    revision=site.revision;
    draftRevision=draft.revision;
    const upgrade=d=>({giving:content.giving,volunteers:site.data?[]:content.volunteers,pending:[],...d});
    live=upgrade(site.data||content);
    if(draft.data)draft.data.data=upgrade(draft.data.data);
    const previous=draft.data;
    if(previous&&previous.base!==revision&&JSON.stringify(previous.data)!==JSON.stringify(live))conflict=previous.data;
    data=structuredClone(previous&&!conflict?previous.data:live);
    saved=JSON.stringify(data);
    render();
  }catch(error){
    $('state').textContent='Unavailable';
    status(error.message);
    $('body').replaceChildren(button('Retry',init,'btn'));
  }
}
init();
