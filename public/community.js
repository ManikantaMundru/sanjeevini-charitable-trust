'use strict';
// Public text and administrator-authored fields are always inserted as text.
function printRecord(entry){
  document.getElementById('issued')?.remove();
  const sheet=document.createElement('article');
  sheet.id='issued';
  const logo=new Image();
  logo.src='/tree.svg';
  sheet.append(logo);
  for(const [tag,text] of [['h2','Sanjeevini Charitable Trust'],['h1',entry.document],['h2',entry.name],['p',entry.topic],['p',entry.reply],['small','Issued '+new Date(entry.updated).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})+(entry.gift?'':' · Reference '+entry.id.slice(0,8))]]){
    const part=document.createElement(tag);
    part.textContent=text;
    sheet.append(part);
  }
  document.body.append(sheet);
  const dialog=document.querySelector('dialog[open]');
  dialog?.close();
  window.print();
  sheet.remove();
  dialog?.showModal();
}
function giftCard(donation){
  const card=document.createElement('article');
  card.className='donation-entry';
  const amount='₹'+(donation.paise/100).toLocaleString('en-IN',{minimumFractionDigits:2});
  const date=new Date(donation.verified||donation.created).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'});
  const title=document.createElement('strong');
  title.textContent=(donation.test?'TEST · ':'')+amount+' · '+donation.status;
  const detail=document.createElement('div');
  detail.textContent=donation.method+' · '+date+(donation.refunded?' · ₹'+(donation.refunded/100).toLocaleString('en-IN')+' refunded':'');
  card.append(title,detail);
  if(donation.receipt){
    const number=document.createElement('small');
    number.textContent=donation.receipt;
    const print=document.createElement('button');
    print.type='button';
    print.className='text-link';
    print.textContent='Print receipt or save PDF';
    print.onclick=()=>printRecord({
      document:(donation.test?'TEST · ':'')+'Donation receipt',name:donation.name,
      topic:amount+' · '+donation.method,updated:donation.verified,id:donation.receipt,
      reply:'Receipt '+donation.receipt+'\nThank you for supporting our work.\nPayment acknowledgement only. This is not a tax certificate.',
      gift:true
    });
    card.append(number,print);
  }
  return card;
}
function communityUI({content,element,action,linkTo,openDialog,upcoming,preview}){
  const el=id=>document.getElementById(id);
  const dashboard=el('dashboard');
  let auth,sdk,member={},authError='',initializing=true;
  const needs=['Medical assistance','Educational sponsorship','Financial assistance','Emergency relief','Food and essential supplies','Disability support'];
  const topics={
    'Event registration':[],
    Assistance:needs,
    Celebration:['Birthday meal','Anniversary school supplies','Memorial medical camp','Other special occasion'],
    Internship:['Education','Healthcare outreach','Community meals','Event coordination','Photography and writing'],
    Volunteer:['General volunteering',...content.programmes.map(p=>p.title)],
    'Participation certificate':['Event participation','Volunteer service','Internship'],
    'Appreciation letter':['Volunteering','Internship','Community partnership']
  };
  async function api(path,method='GET',body){
    if(preview&&method!=='GET')throw Error('Preview only. Changes and submissions are disabled.');
    const headers={'X-Trust-Request':'1','Content-Type':'application/json'};
    if(auth?.currentUser)headers['X-Member-Token']=await auth.currentUser.getIdToken();
    const res=await fetch('/api/'+path,{method,headers,cache:'no-store',body:JSON.stringify(body)});
    const data=await res.json();
    if(!res.ok)throw Error(data.error||'Please retry.');
    return data;
  }
  function apply(kind,selected){
    const form=el('request-form'),f=form.elements;
    form.reset();
    form.hidden=false;
    form.querySelector('button').disabled=false;
    f.name.value=member.profile?.name||member.identity?.name||'';
    f.email.value=member.identity?.email||'';
    f.email.readOnly=!!member.identity;
    const registering=kind==='Event registration';
    el('apply-title').textContent=registering?'Register interest':kind==='Celebration'?'Celebrate by Giving':kind==='Assistance'?'Request support':kind;
    el('apply-intro').textContent=registering?selected+'. The trust will follow up to confirm availability.':kind==='Celebration'?'Tell us your plans. We’ll confirm the activity before you pay and provide an impact report afterwards.':
      kind==='Assistance'?'Share only an outline and your city. Leave out diagnoses, ID numbers, bank details and personal records. We’ll contact you for the next step.':
      'We’ll check the details and follow up by email. Signed-in members can also track requests in their dashboard.';
    el('topic-caption').closest('label').hidden=registering;
    el('topic-caption').textContent=kind==='Assistance'?'Type of support':kind==='Celebration'?'Activity':'Area of interest';
    el('note-caption').textContent=registering?'Number attending and any questions':kind==='Assistance'?'City and a short summary':kind==='Celebration'?'Location, occasion and preferences':
      ['Volunteer','Internship'].includes(kind)?'Availability, location and interests':'Activity, date and your role';
    el('occasion-date').hidden=kind!=='Celebration';
    f.date.required=kind==='Celebration';
    const options=[...new Set([selected,...topics[kind]].filter(Boolean))];
    f.topic.replaceChildren(...options.map(t=>new Option(t,t)));
    const status=el('apply-now').querySelector('[role=status]');
    status.textContent='';
    form.onsubmit=async event=>{
      event.preventDefault();
      const data=Object.fromEntries(new FormData(form));
      data.kind=kind;
      if(data.date)data.topic+=' · '+data.date;
      const button=form.querySelector('button');
      button.disabled=true;
      status.textContent='Sending…';
      try{
        const result=await api('requests','POST',data);
        form.hidden=true;
        status.textContent='Request received · '+result.reference+'. '+(result.tracked?'Follow progress in your dashboard.':'The trust can follow up by email.');
      }catch(e){status.textContent=e.message;}
      finally{button.disabled=false;}
    };
    openDialog('apply-now');
  }
  document.querySelectorAll('[data-request]').forEach(b=>b.onclick=()=>apply(b.dataset.request));
  for(const need of needs)el('needs').append(action(need,()=>apply('Assistance',need)));
  el('volunteer-list').hidden=!content.volunteers?.length;
  if(content.volunteers?.some(entry=>entry.sample)){
    el('volunteer-list').querySelector('h2').textContent=content.volunteers.every(entry=>entry.sample)
      ? 'Volunteer roles' : 'Our volunteers and their roles';
  }
  for(const entry of content.volunteers||[]){
    const card=element('article');
    card.append(element('span',entry.role,'eyebrow'),element('h3',entry.name),element('p',entry.bio));
    if(entry.sample){
      const label=entry.name==='Reading mentor'?'Become a reading mentor':
        entry.name==='Kitchen volunteer'?'Join the kitchen team':'Enquire about this role';
      card.append(action(label,()=>apply('Volunteer',entry.name+' · '+entry.role),'text-link'));
    }
    el('volunteer-cards').append(card);
  }
  const pay=content.giving?.[0]||{};
  const online=el('online-payment');
  const simulation=preview||online.hasAttribute('data-staging');
  const choices=Array.from(el('donate').querySelectorAll('.gift-choice button'));
  function selectMethod(button){
    for(const choice of choices){
      const selected=choice===button;
      choice.setAttribute('aria-pressed',String(selected));
      el(choice.getAttribute('aria-controls')).hidden=!selected;
    }
  }
  for(const choice of choices)choice.onclick=()=>selectMethod(choice);
  if(preview)selectMethod(choices[1]);
  if(simulation&&!preview)online.querySelector('a').onclick=event=>{
    if(!confirm('This opens the live Razorpay page in a new tab. Do not make a payment while testing. Continue?'))event.preventDefault();
  };
  const fallback=[...online.childNodes];
  online.replaceChildren(element('p',preview?'Checkout is disabled in draft previews.':'Loading payment options…'));
  function checkoutForm(){
    const form=element('form',null,'online-checkout');
    function field(labelText,type,name,limit){
      const input=element('input');
      Object.assign(input,{type,name,required:true,maxLength:limit});
      const label=element('label',labelText);
      label.append(input);
      form.append(label);
      return input;
    }
    const amount=field('Donation amount (₹)','number','amount',12);
    Object.assign(amount,{min:1,step:1,inputMode:'numeric'});
    const name=field('Name for the receipt','text','name',80);
    const email=field('Email for your receipt','email','email',180);
    name.autocomplete='name';
    email.autocomplete='email';
    function prefill(){
      if(member.identity){
        if(!name.value)name.value=member.profile?.name||member.identity.name||'';
        email.value=member.identity.email;
        email.readOnly=true;
      }
    }
    prefill();
    choices[0].addEventListener('click',prefill);
    el('donate').addEventListener('focusin',prefill);
    form.addEventListener('focusin',prefill);
    const submit=element('button',simulation?'Open Razorpay test checkout':'Continue to Razorpay','btn');
    submit.type='submit';
    const status=element('p','','note');
    status.setAttribute('role','status');
    form.append(element('p',simulation?'Test payments only. Use fictional details.':
      'A receipt is issued after payment verification. Sign in first to include this donation in your dashboard.','note'),submit);
    online.replaceChildren(form,status);
    async function checkoutScript(){
      if(window.Razorpay)return;
      await new Promise((resolve,reject)=>{
        const script=element('script');
        script.src='https://checkout.razorpay.com/v1/checkout.js';
        script.onload=resolve;
        script.onerror=()=>{script.remove();reject(Error('Could not load Razorpay. Check your connection.'));};
        document.head.append(script);
      });
    }
    function show(){
      if(!el('donate').open)openDialog('donate');
      selectMethod(choices[0]);
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      submit.disabled=true;
      status.textContent='Preparing checkout…';
      try{
        await checkoutScript();
        const order=await api('giving/orders','POST',{amount:amount.valueAsNumber,name:name.value,email:email.value});
        if(!el('donate').open||online.hidden){submit.disabled=false;status.textContent='';return;}
        let processing=false;
        const checkout=new window.Razorpay({
          key:order.key,order_id:order.order,amount:order.amount,currency:'INR',
          name:'Sanjeevini Charitable Trust',description:'Donation',
          prefill:{name:name.value,email:order.email},theme:{color:'#175439'},
          modal:{ondismiss:()=>{
            if(processing)return;
            show();submit.disabled=false;
            status.textContent='Checkout closed. Check your payment status before trying again.';
          }},
          handler:async response=>{
            processing=true;
            show();
            status.textContent='Verifying payment…';
            try{
              const result=await api('giving/verify','POST',response);
              if(result.donation?.receipt){
                form.hidden=true;
                status.textContent='Thank you. Your donation is verified.';
                const card=giftCard(result.donation);
                const again=action('Make another donation',()=>{
                  form.reset();form.hidden=false;submit.disabled=false;
                  status.textContent='';card.remove();again.remove();prefill();
                },'text-link');
                online.append(card,again);
                return;
              }
            }catch{/* The provider webhook can still complete a captured order. */}
            status.textContent='Verification pending. Please do not pay again. Keep payment reference '+response.razorpay_payment_id+' and contact the trust if you need help.';
          }
        });
        el('donate').close();
        checkout.open();
      }catch(e){show();status.textContent=e.message;submit.disabled=false;}
    };
  }
  function setupTransfers(){
    const panel=el('other-payments');
    const routes=element('div','','transfer-routes');
    function route(title,limit){
      const tile=element('div');
      tile.append(element('strong',title),element('span',limit));
      routes.append(tile);
      return tile;
    }
    const qrRoute=route('UPI QR','Below ₹1,00,000');
    const bankRoute=route('Bank transfer','₹1,00,000 and above');
    const amount=element('input');
    Object.assign(amount,{type:'text',inputMode:'numeric',placeholder:'Enter whole rupees',maxLength:16,autocomplete:'off'});
    const label=element('label','Donation amount (₹)');
    label.append(amount);
    const options=element('div','','gift-options');
    const details=element('div','','gift-details');
    details.setAttribute('role','status');
    const money=value=>'₹'+value.toLocaleString('en-IN');
    const amounts=simulation?[500,2500,99999,100000]:[500,1000,2500,5000];
    for(const value of amounts){
      options.append(action(money(value),()=>{
        amount.value=String(value);
        update();
      }));
    }
    panel.append(routes);
    if(simulation)panel.append(element('strong',preview?'Owner preview · Check details only. Do not pay.':'Test mode · No payments','gift-preview'));
    panel.append(label,options,details);
    function rupees(){
      const raw=amount.value.trim().replace(/^₹\s*/,'');
      const value=Number(raw.replaceAll(',',''));
      const valid=Number.isSafeInteger(value)&&value>0&&(/^\d+$/.test(raw)||raw===value.toLocaleString('en-IN')||raw===value.toLocaleString('en-US'));
      return valid?value:0;
    }
    function update(){
      const value=rupees();
      const valid=value>0;
      qrRoute.classList.toggle('selected',valid&&value<100000);
      bankRoute.classList.toggle('selected',valid&&value>=100000);
      Array.from(options.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(valid&&amounts[i]===value)));
      details.replaceChildren();
      if(!valid){
        if(amount.value.trim())details.append(element('p','Enter a positive amount in whole rupees using digits only.'));
        return;
      }
      const upi=value<100000;
      const ready=upi?pay.qr:pay.account&&pay.holder&&pay.bank&&pay.ifsc;
      details.append(element('strong',(upi?'UPI':'Bank transfer')+' · '+money(value)));
      if(!ready){
        const missing=upi?'No UPI QR image added.':'No bank details added.';
        details.append(element('p',simulation?missing+' Set up this option under Donation methods.':'This option is currently unavailable. Please contact the trust for help.'));
        return;
      }
      if(simulation&&!preview){
        details.append(element('p',(upi?'UPI QR added.':'Bank details added.')+' Open the saved draft in the trust office to review the details.'));
        return;
      }
      if(upi){
        const img=new Image();
        img.alt='Sanjeevini Charitable Trust UPI QR code';
        img.onerror=()=>{
          img.replaceWith(element('p','The QR image could not load. Please contact the trust.'));
        };
        img.src=pay.qr;
        if(!preview)details.append(element('p','Scan in your UPI app. Check the recipient and enter '+money(value)+' before approving.'));
        details.append(img);
      }else{
        const account=element('dl','','transfer-bank');
        for(const [key,text] of [['Beneficiary',pay.holder],['Bank and branch',pay.bank],['Account number',pay.account],['IFSC',pay.ifsc]]){
          account.append(element('dt',key),element('dd',text));
        }
        details.append(account);
      }
    }
    amount.oninput=update;
    const proof=el('transfer-proof'),form=el('transfer-form'),status=el('transfer-status');
    const submit=form.querySelector('button');
    proof.addEventListener('toggle',()=>{
      if(!proof.open||!member.identity)return;
      form.elements.name.value ||= member.profile?.name||member.identity.name||'';
      form.elements.email.value=member.identity.email;
      form.elements.email.readOnly=true;
    });
    const file=form.elements.proof;
    if(preview){
      submit.disabled=true;
      status.textContent='Submissions are disabled in draft preview.';
    }else if(simulation){
      submit.textContent='Submit test proof';
      form.prepend(element('strong','Use fictional references or sample files only.','gift-preview'));
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(preview||submit.disabled)return;
      const value=rupees();
      if(!value){status.textContent='Enter the amount paid above.';amount.focus();return;}
      const ref=form.elements.transaction.value.trim();
      const receipt=file.files[0];
      if(!ref&&!receipt){status.textContent='Enter the transaction ID or attach your receipt.';return;}
      if(receipt&&receipt.size>5*1024*1024){status.textContent='Choose a file up to 5 MB.';return;}
      const body=new FormData(form);
      body.set('amount',String(value));
      if(!receipt)body.delete('proof');
      submit.disabled=true;
      form.inert=panel.inert=true;
      status.textContent='Sending proof…';
      try{
        const headers={'X-Trust-Request':'1'};
        if(auth?.currentUser)headers['X-Member-Token']=await auth.currentUser.getIdToken();
        const response=await fetch('/api/transfers',{method:'POST',headers,body});
        const result=await response.json();
        if(!response.ok||!result.reference)throw Error(result.error||'Please try again.');
        form.reset();
        form.hidden=true;
        status.textContent=(simulation?'Test proof saved':'Proof received')+' · Reference '+result.reference+'. Pending review by the trust. This does not confirm payment.';
      }catch(error){status.textContent=error instanceof SyntaxError?'Reload the page and try again.':error.message||'Could not send this proof. Please retry.';}
      finally{submit.disabled=false;form.inert=panel.inert=false;}
    };
    el('donate').addEventListener('close',()=>{
      if(submit.disabled&&!preview)return;
      amount.value='';
      form.reset();
      form.hidden=false;
      if(!preview)status.textContent='';
      proof.open=false;
      update();
      selectMethod(choices[preview?1:0]);
    });
    update();
  }
  setupTransfers();
  function login(){
    dashboard.replaceChildren(element('h2','Your account'),element('p','Track requests and donations, save receipts and manage your profile. You can browse and donate without signing in.'));
    const status=element('p',authError,'note');
    status.setAttribute('role','status');
    if(auth){
      const google=action('Continue with Google',async()=>{
        google.disabled=true;
        status.textContent='Continue in the Google window…';
        try{await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());await refresh();}
        catch(error){
          const hints={
            'auth/popup-blocked':'Allow pop-ups for this site, then try again.',
            'auth/popup-closed-by-user':'Sign-in cancelled. You can try again whenever you’re ready.',
            'auth/unauthorized-domain':'Google sign-in is unavailable on this domain. Please contact the trust.',
            'auth/network-request-failed':'Check your connection and try again.'
          };
          status.textContent=hints[error.code]||'Google sign-in did not finish. Please try again.';
        }finally{google.disabled=false;}
      },'btn');
      const email=element('input');
      Object.assign(email,{type:'email',required:true,placeholder:'you@example.com',autocomplete:'email'});
      const label=element('label','Email address');
      label.append(email);
      const form=element('form');
      form.append(label,element('button','Send a sign-in link','btn outline'));
      form.onsubmit=async e=>{
        e.preventDefault();
        try{
          await sdk.sendSignInLinkToEmail(auth,email.value,{url:location.origin+'/?account=1',handleCodeInApp:true});
          localStorage.setItem('trust-sign-in',email.value);
          status.textContent='Check your email for a sign-in link.';
        }catch{status.textContent='Could not send a sign-in link. Please try again.';}
      };
      dashboard.append(google,form);
    }
    const native=linkTo('Continue with ChatGPT','/signin-with-chatgpt?return_to=%2F%3Faccount%3D1','btn outline');
    native.target='_top';
    dashboard.append(native,status);
  }
  async function refresh(){
    try{member=await api('member');}
    catch(e){dashboard.textContent=e.message;return;}
    el('account-label').textContent=member.identity?'Dashboard':'Sign in';
    if(!member.identity)return login();
    const {identity,profile,requests}=member;
    dashboard.replaceChildren(element('div',identity.role+' · '+identity.email,'eyebrow'),element('h2','My dashboard'));
    if(identity.role==='Owner')dashboard.append(linkTo('Open trust office','/admin'));
    const form=element('form'),box=element('details'),status=element('p','','note');
    box.append(element('summary','Profile and notifications'));
    for(const [key,title,max] of [['name','Full name',80],['city','City',90],['phone','Phone',25],['events','Upcoming events',0],['updates','Request updates',0]]){
      const field=element('input'),label=element('label',title);
      field.name=key;
      if(max){
        field.value=profile?.[key]||(key==='name'?identity.name:'');
        field.required=key==='name';
        field.maxLength=max;
        label.append(field);
      }else{
        if(key==='events')form.append(element('h3','Dashboard alerts'));
        field.type='checkbox';
        field.checked=!!(profile?.[key]??true);
        label.className='tick';
        label.prepend(field);
      }
      form.append(label);
    }
    form.append(element('button','Save profile','btn'),status);
    form.onsubmit=async e=>{
      e.preventDefault();
      try{
        await api('member','PUT',Object.fromEntries(new FormData(form)));
        await refresh();
        dashboard.querySelector('details').open=true;
        dashboard.querySelector('form .note').textContent='Preferences saved.';
      }catch(e){status.textContent=e.message;}
    };
    box.append(form);
    dashboard.append(box);
    if(profile?.events??true)for(const e of upcoming.filter(x=>!x.sample).slice(0,2)){
      const day=new Date(e.date+':00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
      const a=linkTo(day+' · '+e.title,'#'+e.id);
      a.onclick=()=>el('account').close();
      dashboard.append(a);
    }
    if(profile?.updates??true){
      const answered=requests.filter(x=>x.reply||x.status!=='Received').length;
      if(answered)dashboard.append(element('p','Updates on '+answered+' of your requests.','note'));
    }
    dashboard.append(element('h3','My donations'));
    if(!member.donations?.length)dashboard.append(element('p','Gifts made while signed in appear here after checkout or transfer submission.'));
    for(const donation of member.donations||[])dashboard.append(giftCard(donation));
    dashboard.append(element('h3','My requests'));
    if(!requests.length)dashboard.append(element('p','Requests made while signed in will appear here.'));
    for(const item of requests){
      const card=element('article');
      card.append(element('strong',item.kind+' · '+item.status),element('div',item.topic),element('small','Reference '+item.id.slice(0,8)));
      if(item.reply)card.append(element('p',item.reply));
      if(item.document)card.append(action('Print or save PDF · '+item.document,()=>printRecord(item),'text-link'));
      dashboard.append(card);
    }
    const logout=async()=>{
      if(identity.external){await sdk.signOut(auth);location.replace('/');}
      else window.open('/signout-with-chatgpt?return_to=%2F','_top');
    };
    const message=element('p','','note');
    dashboard.append(action('Sign out',logout,'text-link'),action('Delete site account',async()=>{
      if(prompt('This removes your site profile and linked requests, including issued documents. Donation records are retained separately and disconnected from this profile. Guest enquiries are separate. Type DELETE to confirm.')!=='DELETE')return;
      try{await api('member','DELETE',{confirm:'DELETE'});await logout();}
      catch(e){message.textContent=e.message;}
    },'danger'),message);
  }
  async function setup(){
    try{
      const {firebase,checkout}=await api('config');
      if(!preview){
        if(checkout)checkoutForm();
        else online.replaceChildren(...fallback,element('p','The standalone payment page does not update your dashboard or issue a website receipt.','note'));
      }
      if(firebase&&!preview){
        const root='https://www.gstatic.com/firebasejs/11.10.0/';
        const [app,authModule]=await Promise.all([
          import(root+'firebase-app.js'),import(root+'firebase-auth.js')
        ]);
        sdk=authModule;
        auth=sdk.getAuth(app.initializeApp(firebase));
        await auth.authStateReady();
        if(sdk.isSignInWithEmailLink(auth,location.href)){
          const email=localStorage.getItem('trust-sign-in')||prompt('Confirm your email address');
          if(email)await sdk.signInWithEmailLink(auth,email,location.href);
          localStorage.removeItem('trust-sign-in');
          history.replaceState(null,'','/?account=1');
        }
      }
    }catch{
      if(online.textContent==='Loading payment options…')online.textContent='Could not load checkout. Refresh the page or use UPI or bank transfer.';
      authError='Additional sign-in methods are unavailable. Please retry later.';}
    // With Firebase configured the server has no member session until we send a token.
    if(auth&&!auth.currentUser)login();
    else await refresh();
    initializing=false;
    if(new URLSearchParams(location.search).has('account')&&!el('account').open)openDialog('account');
  }
  el('account-button').onclick=()=>{
    openDialog('account');
    if(!initializing&&(!auth||auth.currentUser||member.identity))refresh();
  };
  setup();
  return {apply,api};
}
