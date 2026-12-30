'use strict';
const optimizedImages = new Set([
  'meadow', 'learning', 'meals', 'hmvijaykumar', 'malleswari', 'radha', 'pranay',
  'children', 'circle', 'gathering', 'distribution', 'hall', 'meeting', 'forest', 'sunset', 'india'
]);
function imageURL(name) {
  if (name.startsWith('/api/files/')) return name;
  return optimizedImages.has(name) ? '/optimized/' + name + '.webp' : '/images/' + name + '.jpg';
}

// Keep the uploaded file title editable in the office. Public captions should
// describe the album instead of exposing camera IDs or screenshot timestamps.
function galleryCaption([, caption, album], index) {
  const label = (caption || '').trim();
  const generated = /^(?:(?:screen\s*shot|screen\s*recording|whatsapp (?:image|photo))\s+\d{4}\b|(?:img|dscf?|pxl|image|photo)[ _-]*\d{3,}|\d{8}[ _-]\d{6})/i;
  const fileId = /^(?:[a-f0-9]{8}(?:[ _-]?[a-f0-9]{4}){3}[ _-]?[a-f0-9]{12}|trust[ _-]*\d{1,4})(?:\.(?:jpe?g|png|webp))?$/i;
  if (label && !generated.test(label) && !fileId.test(label)) return label;
  const group = album?.trim();
  return (group && !generated.test(group) && !fileId.test(group) ? group : 'Sanjeevini') + ' · Photo ' + (index + 1);
}
const preview = new URLSearchParams(location.search).has('preview');
// Only the public page is translated. Keep the editor, forms in dialogs,
// submitted values and payment instructions unchanged.
function setupHomepageLanguage() {
  const picker = document.getElementById('language');
  if (!picker || preview) return text => text;
  const invite = document.getElementById('language-invite');
  const choices = picker.querySelectorAll('button');
  picker.parentElement.hidden = false;
  const key = 'sanjeevini-language';
  const roots = document.querySelectorAll('.skip, header, main, footer');
  const source = new WeakMap();
  const languages = new Map([['en', {}]]);
  let current = 'en';
  let revision = 0;

  function translated(text) {
    const words = languages.get(current);
    const value = text.trim();
    if (current === 'en' || !value) return text;
    if (Object.hasOwn(words, value)) return text.replace(value, () => words[value]);
    const pdf = /^View PDF · (.+) \(opens in a new tab\)$/.exec(value);
    if (pdf) return words['View PDF'] + ' · ' + (Object.hasOwn(words, pdf[1]) ? words[pdf[1]] : pdf[1]);
    const photos = /^View all (\d+) photos$/.exec(value);
    if (photos && words['View all # photos']) return words['View all # photos'].replace('#', photos[1]);
    const caption = /^(.+) · Photo (\d+)$/.exec(value);
    if (caption && words.Photo) {
      const album = Object.hasOwn(words, caption[1]) ? words[caption[1]] : caption[1];
      return album + ' · ' + words.Photo + ' ' + caption[2];
    }
    return text;
  }

  // Retain the English source on each translated node, so switching languages
  // keeps the selected album, slide, filters, form input and scroll position.
  function localize(node) {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.ATTRIBUTE_NODE) {
      const original = source.get(node) ?? node.nodeValue;
      const label = translated(original);
      if (node.nodeValue !== label) {
        source.set(node, original);
        node.nodeValue = label;
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('svg, textarea, select, #voices figure, #language-invite')) return;
    for (const attr of ['aria-label','placeholder','title','alt']) {
      const field = node.getAttributeNode(attr);
      if (field) localize(field);
    }
    node.childNodes.forEach(localize);
  }

  // Only new content needs a pass after a slide, filter or account change.
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (!change.target.closest('#voices figure, textarea, select')) change.addedNodes.forEach(localize);
    }
  });

  async function choose(code, save) {
    if (!['en','kn','te','hi'].includes(code)) return;
    const request = ++revision;
    const notice = document.getElementById('language-status');
    notice.textContent = '';
    if (!languages.has(code)) {
      try {
        const response = await fetch('/languages/' + code + '.json');
        if (!response.ok) throw Error();
        const words = await response.json();
        if (!words.Home) throw Error();
        languages.set(code, words);
      } catch {
        if (request !== revision) return;
        notice.textContent = 'Language unavailable. Please try again.';
        return;
      }
    }
    if (request !== revision) return;
    for (const button of choices) {
      button.setAttribute('aria-pressed', String(button.value === code));
    }
    if (current !== code) {
      observer.disconnect();
      current = code;
      document.documentElement.lang = code + '-IN';
      roots.forEach(localize);
      picker.dispatchEvent(new Event('languagechange'));
      if (code !== 'en') roots.forEach(root => observer.observe(root, {subtree:true, childList:true}));
    }
    if (save) {
      dismissInvite();
      try { localStorage.setItem(key, code); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang', code);
      history.replaceState(history.state, '', url);
    }
  }
  function dismissInvite() {
    if (!invite || invite.hidden) return;
    const returnFocus = invite.contains(document.activeElement);
    invite.hidden = true;
    if (returnFocus) picker.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }
  choices.forEach(button => {
    button.onclick = () => choose(button.value, true);
  });
  let preferred = new URLSearchParams(location.search).get('lang');
  if (!preferred) {
    try { preferred = localStorage.getItem(key); } catch {}
  }
  // First home visit only. Leave deep links, sign-in and draft previews alone.
  if (invite && !preferred && !location.hash && !location.search) {
    try {
      if (!localStorage.getItem(key+'-invited')) {
        localStorage.setItem(key+'-invited', '1');
        invite.hidden = false;
      }
    } catch {
      // Storage is unavailable. The permanent language menu still works.
    }
    invite.querySelector('.invite-close').onclick = dismissInvite;
    invite.querySelectorAll('[data-language]').forEach(button => {
      button.onclick = () => choose(button.dataset.language, true);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) dismissInvite();
    });
  }
  choose(preferred || 'en', false);
  return translated;
}
const homepageText = setupHomepageLanguage();

// Let a visitor open and close the dialog while site content is loading.
const accountDialog = document.getElementById('account');
document.getElementById('account-button').onclick = () => accountDialog.showModal();
accountDialog.querySelector('.close').onclick = () => accountDialog.close();
async function start() {
  let data = content;
  try {
    const response = await fetch(preview ? '/api/draft' : '/api/content',{cache:'no-store'});
    if (!response.ok) throw Error('Content not available');
    const result = await response.json();
    data = (preview ? result.data?.data : result.data) || content;
    if (preview && !result.data) throw Error('No saved draft');
  } catch {
    if (preview) {
      document.body.textContent='Draft unavailable. Sign in to the owner account and save a draft first.';
      return;
    }
    // Leave the original, preloaded site available if the server is temporarily offline.
    data = {...content, quotes:[], posts:[], events:[], photos:[], documents:[],
      locations:content.locations.filter(item=>!item.sample)};
  }
  render(data);
}
start();

function render(content) {
const galleryPhotos = content.photos.map((entry,index) => [entry[0], galleryCaption(entry,index), entry[2]]);
const motion = createSiteMotion();
const profile = content.profile[0];

const $ = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function photo(name, description) {
  const img = new Image();
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = description;
  img.src = imageURL(name);
  return img;
}

function action(label, callback, className='') {
  const button = element('button',label,className);
  button.type='button';
  button.onclick=callback;
  return button;
}
function linkTo(text,href,className='text-link') {
  const a=element('a',text,className);
  a.href=href;
  return a;
}
function ask(subject, message) {
  const form=$('#contact-form');
  form.elements.subject.value=subject;
  form.elements.message.value=message;
  form.querySelector('[role=status]').textContent='';
  location.hash='contact';
  $('#contact').scrollIntoView();
  form.elements.name.focus({preventScroll:true});
}
if (preview) document.body.prepend(linkTo('Draft preview · Back to admin','/admin','draft-notice'));
if (preview) {
  const checkout=$('#online-payment a');
  checkout.removeAttribute('href');
  checkout.textContent='Razorpay is disabled in draft preview';
}
const number=profile.phone.replace(/\D/g,'');
for(const a of all('a[href^="tel:"], a[href^="mailto:sanjeevinicharitabletrusts"], a[href^="https://wa.me/"]')) {
  if (a.href.startsWith('tel:')) {
    a.href='tel:+'+number;
    a.lastChild.textContent=profile.phone;
  } else if (a.href.startsWith('mailto:')) {
    const address=a.href.split('?')[0];
    a.href=a.href.replace(address,'mailto:'+profile.email);
    if(a.textContent.includes('@')) a.lastChild.textContent=profile.email;
  } else a.href='https://wa.me/'+number;
}
$('.hero .eyebrow').replaceChildren($('.hero .eyebrow svg'), profile.welcome.replace(/\bKarnatakaa\b/gi,'Karnataka'));
$('.story h2').replaceChildren(profile.heading,element('br'),element('em',profile.emphasis));
all('.story p').forEach((p,i)=>p.textContent=i?profile.about:profile.intro);
$('#contact-copy').textContent=profile.contact;
$('#donate p').textContent=profile.appeal;
for(const [selector,value] of [
  ['#registration-number',profile.registrationNumber],
  ['#registration-status',profile.registration12A],
  ['#approval-status',profile.approval80G],
  ['#fcra-registration',profile.fcraRegistration]
]){
  const field=$(selector);
  if(!field)continue;
  field.textContent=value?.trim() || '';
  field.parentElement.hidden=!field.textContent;
}
const credentials=$('.credentials');
if(credentials)credentials.hidden=!credentials.querySelector('div:not([hidden])');
const locations=content.locations.filter(city=>city.sample===false);
$('.impact-grid').hidden=!locations.length;
const trusteeCard=$('.trustees a');
$('.trustees').replaceChildren(...content.trustees.map(person=>{
  const card=trusteeCard.cloneNode(true);
  card.href='mailto:'+person.email;
  card.querySelector('img').src=imageURL(person.image);
  card.querySelector('span').replaceChildren(person.name,element('small',person.role));
  return card;
}));
const interests=$('#enquiry select');
content.programmes.forEach((item,i)=>{
  const card=all('.programmes article')[i];
  card.querySelector('h3').textContent=item.title;
  card.querySelector('p').textContent=item.text;
  const b=card.querySelector('button');
  b.textContent=item.action;
  b.dataset.interest=item.title;
  interests.options[i+1].textContent=item.title;
});
const scenes=$('.scenes');
const originals=Array.from(scenes.children);
$('.dots').replaceChildren();
content.stories.forEach((entry,i)=>{
  // Keep the initial landscape in place while the published copy loads.
  const img=originals[i] || photo(entry.image,'');
  const url=imageURL(entry.image);
  // Admins can replace the default hero. An old srcset would override the new src.
  if (entry.image !== 'meadow') {
    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
  }
  if (img.src!==new URL(url,location.href).href) img.src=url;
  if (!originals[i]) scenes.append(img);
  const b=action('',()=>showSlide(i));
  b.setAttribute('aria-label',entry.title);
  $('.dots').append(b);
});
originals.slice(content.stories.length).forEach(img=>img.remove());
$('.slide-controls').hidden=content.stories.length<2;
async function send(form, body, status) {
  if (preview) { status.textContent='Draft preview only. No message sent.'; return; }
  const submitters=Array.from(form.querySelectorAll('button'));
  submitters.forEach(b=>b.disabled=true);
  status.textContent='Sending…';
  try {
    const response=await fetch('/api/enquiries',{method:'POST', headers:{'Content-Type':'application/json','X-Trust-Request':'1'},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok || !result.received) throw Error(result.error || 'Please try again.');
    form.reset();
    status.textContent='Thank you. Your message is in the trust’s inbox.';
  } catch(error) {
    status.textContent='Message not sent. '+(error.message?.startsWith('Check')?error.message:'Please retry or use the contact details provided.');
  } finally { submitters.forEach(b=>b.disabled=false); }
}
$('#contact-form').onsubmit=event=>{
  event.preventDefault();
  const form=event.currentTarget;
  send(form,Object.fromEntries(new FormData(form)),form.querySelector('[role=status]'));
};

// Sticky navigation and compact menu
const menu = $('.menu');
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('nav').classList.toggle('visible', open);
}
menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
const navLinks = all('nav a');
const areas = navLinks.map(link => $(link.hash));
function markArea() {
  let index = areas.findLastIndex(section => !section.hidden && section.getBoundingClientRect().top <= innerHeight * .32);
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) index = areas.length - 1;
  navLinks.forEach((link, i) => {
    if (i === Math.max(0, index)) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', markArea, {passive:true});
markArea();

// The visitor controls slide changes, even while the landscape settles.
let slide = 0;
function showSlide(index) {
  const previous = slide;
  slide = (index + content.stories.length) % content.stories.length;
  const entry = content.stories[slide];
  const headline=$('.hero h1');
  if (headline.firstChild.textContent!==entry.title || headline.querySelector('em').textContent!==entry.emphasis) {
    headline.replaceChildren(entry.title, element('br'), element('em', entry.emphasis));
  }
  if (previous!==slide) motion.swap($('.hero-copy [aria-live]'),index>previous?1:-1);
  $('.hero p').textContent = entry.description;
  $('.hero').classList.toggle('long-title', entry.emphasis.length>16 || entry.title.length>16);
  all('.dots button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === slide)));
  all('.scenes img').forEach((image, i) => image.classList.toggle('active', i === slide));
}
showSlide(0);
all('[data-step]').forEach(button => button.onclick = () => showSlide(slide + Number(button.dataset.step)));
all('.dots button').forEach((button, i) => button.onclick = () => showSlide(i));

function openDialog(id) {
  const previous = $('dialog[open]');
  if (previous) previous.close();
  const dialog = document.getElementById(id);
  dialog.showModal();
  dialog.scrollTop = 0;
}
all('dialog').forEach(dialog => {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
});
all('[data-open]').forEach(button => button.onclick = () => openDialog(button.dataset.open));
all('[data-interest]').forEach(button => button.onclick = () => {
  $('#enquiry select').value = button.dataset.interest;
  $('#handoff').textContent = '';
  openDialog('volunteer');
});
const enquiry = $('#enquiry');
enquiry.oninput = () => $('#handoff').textContent = '';
enquiry.onsubmit = event => {
  event.preventDefault();
  const data = new FormData(enquiry);
  if (preview) { $('#handoff').textContent='Draft preview only. No enquiry sent.'; return; }
  const interest = data.get('interest');
  const note = data.get('notes').trim();
  const text = [
    'Hello Sanjeevini Charitable Trust, my name is ' + data.get('name').trim() + '.',
    'I would like to volunteer. My interest is ' + interest.toLowerCase() + '.',
    note,
    'Could you share the next available opportunity?'
  ].filter(Boolean).join('\n');
  if (event.submitter?.value==='inbox') {
    if(!data.get('email').trim()){ $('#handoff').textContent='Enter an email address so the team can reply.'; enquiry.elements.email.focus(); return; }
    const submit=event.submitter;
    submit.disabled=true;
    memberUI.api('requests','POST',{kind:'Volunteer',topic:interest,note:text,email:data.get('email'),name:data.get('name'),consent:true})
      .then(result=>{enquiry.reset();$('#handoff').textContent='Thank you. Request received · '+result.reference;})
      .catch(error=>$('#handoff').textContent=error.message)
      .finally(()=>submit.disabled=false);
    return;
  }
  const message = encodeURIComponent(text);
  const whatsapp = event.submitter?.value !== 'email';
  const url = whatsapp ? 'https://wa.me/'+number+'?text=' + message :
    'mailto:'+profile.email+'?subject=Volunteer%20enquiry&body=' + message;
  $('#handoff').textContent = 'Send the draft in ' + (whatsapp ? 'WhatsApp' : 'your email app') +
    '. If it didn’t open, please call '+profile.phone+'.';
  if (whatsapp) window.open(url, '_blank', 'noopener,noreferrer');
  else location.href = url;
};

const cityList=$('.region .cities');
cityList.replaceChildren();
locations.forEach((city,i)=>{
  const pin=action('',()=>selectCity(i),'marker');
  pin.setAttribute('aria-label','Explore '+city.city);
  pin.style.left=city.x+'%';
  pin.style.top=city.y+'%';
  pin.dataset.city=i;
  pin.title=city.city;
  pin.classList.toggle('west',city.x>52);
  $('.map').append(pin);
  const button=action(city.city,()=>selectCity(i));
  button.dataset.city=i;
  cityList.append(button);
});
let selectedCity;
function selectCity(i){
  const place=locations[i];
  all('[data-city]').forEach(b=>b.setAttribute('aria-pressed', String(+b.dataset.city===i)));
  $('.place .eyebrow').textContent=place.city;
  $('.place h3').textContent=place.title;
  $('.place p').textContent=place.text;
  if (selectedCity!==undefined && selectedCity!==i) motion.swap($('.place'));
  selectedCity=i;
}
if(locations.length)selectCity(0);
const period=content.statisticsPeriod?.trim();
const dated=period && /\b(?:19|20)\d{2}\b/.test(period) && content.statisticsNote?.trim()
  && !/period was not specified/i.test(content.statisticsNote);
const figures=dated?content.statistics:[
  [content.programmes.length,'Programmes'],
  [new Set(locations.map(place=>place.city.trim().toLowerCase())).size,'Cities featured'],
  [galleryPhotos.length,'Gallery photos']
].filter(([count])=>count>0);
$('.stats').style.setProperty('--total',figures.length);
$('.stats').setAttribute('aria-label',dated?'Reported impact':'On this website');
$('#impact .source').textContent=dated?period+' · '+content.statisticsNote:'';
$('.impact-results').hidden=!figures.length;
let quoteIndex=0;
const quoteLanguage=$('#quote-language');
function quote(i, original=false){
  if (!content.quotes.length) return;
  const previous = quoteIndex;
  quoteIndex=(i+content.quotes.length)%content.quotes.length;
  const entry=content.quotes[quoteIndex];
  const figure=$('#voices figure');
  if (previous!==quoteIndex) motion.swap(figure, i>previous?1:-1);

  // Only show a translation for an exact match. Edits go live in English
  // immediately, without attaching a previous translation to a new review.
  const translated=homepageText(entry.quote);
  const available=translated!==entry.quote;
  const useTranslation=available && !original;
  figure.lang=useTranslation ? document.documentElement.lang : 'en-IN';
  $('#voices blockquote').textContent='“'+(useTranslation ? translated : entry.quote)+'”';
  const role=useTranslation ? homepageText(entry.role) : entry.role;
  $('#voices figcaption').replaceChildren(element('strong',entry.name),element('span',[role,entry.attribution].filter(Boolean).join(' · ')));
  if (quoteLanguage) {
    quoteLanguage.hidden=!available;
    quoteLanguage.textContent=homepageText(original ? 'Read translation' : 'Read original English');
    quoteLanguage.onclick=()=>quote(quoteIndex,!original);
  }
  $('.quote-controls span').textContent=(quoteIndex+1)+' / '+content.quotes.length;
}
$('#language')?.addEventListener('languagechange',()=>quote(quoteIndex));
quote(0);
$('#voices').hidden=!content.quotes.length;
all('a[href="#voices"]').forEach(link=>link.hidden=!content.quotes.length);
$('.quote-controls').hidden=content.quotes.length<2;
all('.quote-controls button').forEach((b,i)=>b.onclick=()=>quote(quoteIndex+(i?1:-1)));
swipe($('#voices figure'),step=>quote(quoteIndex+step));

function records(filter){
  const box=$('#records');
  motion.clear(box);
  all('.docfilters button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===filter)));
  content.documents.filter(d=>filter==='All'||d.category===filter).forEach(d=>{
    const row=element('article');
    const body=element('div');
    body.append(element('h3',d.title),element('p',d.description));
    const icon=element('span',d.file?'PDF':'','paper');
    const control=d.file ? linkTo('View PDF',d.file) :
      action('Request a copy',()=>ask('Document request · '+d.title,'Please send me the latest available copy or status of the following record — '+d.title+'.'),'text-link');
    if(d.file){
      control.target='_blank';
      control.rel='noopener noreferrer';
      control.setAttribute('aria-label','View PDF · '+d.title+' (opens in a new tab)');
    }
    row.append(icon,body,control);
    box.append(row);
  });
  motion.watch('#records article','tile');
  if (!box.childElementCount) box.append(action('Ask for a document',()=>ask('Document request','I would like to request a copy of '),'text-link'));
}
for (const category of new Set(['All',...content.documents.map(d=>d.category)])){
  const button=action(category,()=>records(category));
  button.dataset.category=category;
  $('.docfilters').append(button);
}
records('All');
const dates=$('#dates');
const indiaTime=value=>Date.parse(value+':00+05:30');
const eventEnd=item=>item.end?indiaTime(item.end):indiaTime(item.date)+3600000;
const now=Date.now();
const byStart=(a,b)=>a.date.localeCompare(b.date);
const confirmed=content.events.filter(item=>!item.sample);
const upcoming=confirmed.filter(item=>eventEnd(item)>now).sort(byStart);
const past=confirmed.filter(item=>eventEnd(item)<=now).sort((a,b)=>byStart(b,a));
const opportunities=content.events.filter(item=>item.sample).sort(byStart);
const listedEvents=[...upcoming,...past,...opportunities];
listedEvents.forEach((e,i)=>e.id=e.id||'event-'+i);
if(!upcoming.length){
  $('#events .eyebrow').textContent='Community activities';
  $('#events h2').textContent=past.length?'Past events':'Ways to get involved';
}
const memberUI=communityUI({content,element,action,linkTo,openDialog,upcoming,preview});
for (const item of listedEvents) {
  if(upcoming.length && item===past[0])dates.append(element('h2','Past events'));
  const box=element('article');
  const copy=element('div');
  box.id=item.id;
  if(item.sample){
    if(confirmed.length && item===opportunities[0])dates.append(element('h2','Ways to get involved'));
    const related=content.posts.find(post=>item.album && post.album===item.album);
    const cover=photo(related?.image||'children','');
    cover.className='activity-cover';
    copy.append(element('span',item.location,'eyebrow'),element('h3',item.title),element('p',item.details));
    if(related)copy.append(action('Read “'+related.title+'”',()=>showArticle(related),'text-link'));
    const actions=element('div',null,'event-actions');
    actions.append(action('Get involved',()=>memberUI.apply('Volunteer',item.title+' · '+item.location),'btn'),
      element('span','Ask about the next date','sample-note'));
    box.append(cover,copy,actions);
    dates.append(box);
    continue;
  }
  const date=new Date(indiaTime(item.date));
  const finish=new Date(eventEnd(item));
  const format=(opts,when=date)=>when.toLocaleString('en-IN',{...opts,timeZone:'Asia/Kolkata'});
  const clock={hour:'numeric',minute:'2-digit'};
  const dateOnly={day:'numeric',month:'short',year:'numeric'};
  const sameDay=format(dateOnly)===format(dateOnly,finish);
  const hours=format(clock)+' – '+(sameDay?'':format(dateOnly,finish)+' ')+format(clock,finish)+' IST';
  const day=element('time');
  day.dateTime=date.toISOString();
  day.append(element('strong',format({day:'numeric'})),format({month:'short',year:'numeric'}));
  const ended=eventEnd(item)<=now;
  const venue=item.location.trim().replace(/\s*,\s*/g,', ');
  const period=sameDay?format(dateOnly):format(dateOnly)+' – '+format(dateOnly,finish);
  const paragraphs=item.details.split(/\n\s*\n/);
  copy.append(element('span',(ended?period:hours)+' · '+venue,'eyebrow'),element('h3',item.title),
    element('p',ended?paragraphs[0]:item.details));
  if(ended && paragraphs.length>1){
    const more=element('details');
    more.append(element('summary','Event details'),...paragraphs.slice(1).map(text=>element('p',text)));
    copy.append(more);
  }
  const url=location.origin+'/#'+item.id;
  const map=linkTo('View on Google Maps','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(venue));
  map.target='_blank';
  map.rel='noopener noreferrer';
  const links=element('div','','event-links');
  const share=action('Share event',async()=>{
    try{
      if(navigator.share)await navigator.share({title:item.title,text:item.title,url});
      else {await navigator.clipboard.writeText(url);share.textContent='Link copied';}
    }catch(e){if(e.name!=='AbortError')prompt('Copy this event link',url);}
  },'text-link');
  links.append(map,share);
  const albumPhoto=item.album && content.photos.find(a=>a[2]===item.album);
  if(albumPhoto)links.append(action('View album',()=>{
    gallery(item.album);location.hash='gallery';
  },'text-link'));
  if(ended){
    const cover=albumPhoto?photo(albumPhoto[0],''):day;
    if(albumPhoto)cover.className='activity-cover';
    copy.append(links);
    box.append(cover,copy);
    dates.append(box);
    continue;
  }
  const fmt=d=>d.toISOString().replaceAll('-','').replaceAll(':','').slice(0,15)+'Z';
  const start=fmt(date),end=fmt(finish);
  const title=item.title;
  const params=new URLSearchParams({action:'TEMPLATE',text:title,location:item.location,details:item.details,dates:start+'/'+end});
  const cal=linkTo('Google Calendar','https://calendar.google.com/calendar/render?'+params);
  cal.target='_blank';cal.rel='noopener noreferrer';
  const escapeICS=s=>s.replaceAll('\\','\\\\').replaceAll(';','\\;').replaceAll(',','\\,').replace(/\r?\n/g,'\\n');
  function foldLine(line){
    const encoder=new TextEncoder();
    let out='',bytes=0;
    for(const char of line){
      const size=encoder.encode(char).length;
      if(bytes+size>75){out+='\r\n ';bytes=1;}
      out+=char;
      bytes+=size;
    }
    return out;
  }
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Sanjeevini//Events//EN','BEGIN:VEVENT',
    'UID:'+escapeICS(item.id)+'@'+location.hostname,'DTSTAMP:'+fmt(new Date()),'DTSTART:'+start,'DTEND:'+end,
    'SUMMARY:'+escapeICS(title), 'LOCATION:'+escapeICS(item.location),'DESCRIPTION:'+escapeICS(item.details),'URL:'+url,'END:VEVENT','END:VCALENDAR',''].map(foldLine).join('\r\n');
  const file=linkTo('Calendar file (.ics)','data:text/calendar;charset=utf-8,'+encodeURIComponent(ics));
  file.download='sanjeevini.ics';
  links.append(cal,file);
  copy.append(links);
  const controls=element('div',null,'event-actions');
  const eventTopic=(item.title+' · '+format(dateOnly)+' · '+format(clock)+' IST · '+item.location).slice(0,320);
  controls.append(action('Volunteer at this event',()=>memberUI.apply('Volunteer',eventTopic),'btn'));
  controls.append(action('Register interest',()=>memberUI.apply('Event registration',eventTopic),'text-link'));
  box.append(day,copy,controls);
  dates.append(box);
}
if(!listedEvents.length) dates.append(action('Ask about the next event',()=>ask('Upcoming events','Please let me know about upcoming activities.'),'text-link'));
for (const [value, name] of figures) {
  const stat = element('div');
  stat.append(element('dt', name), element('dd', String(value)));
  $('.stats').append(stat);
}

function showArticle(post) {
  $('.post-image').src = imageURL(post.image);
  $('#article-title').textContent = post.title;
  $('#post .eyebrow').textContent = post.category;
  $('.prose').replaceChildren(...post.body.map(line => element('p', line)));
  const album=$('#post-album');
  album.replaceChildren();
  if(post.album){
    const photos=galleryPhotos.filter(a=>a[2]===post.album);
    if(photos.length)album.append(element('h3',(post.sample?'Related gallery photos · ':'Event photos · ')+post.album));
    for(const [id,caption] of photos){
      const figure=element('figure');
      figure.append(photo(id,caption),element('figcaption',caption));
      album.append(figure);
    }
  }
  openDialog('post');
}
function filterPosts(filter) {
  all('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  motion.clear($('#posts'));
  for (const entry of content.posts) {
    if (filter !== 'All' && entry.category !== filter) continue;
    const button = element('button');
    button.append(photo(entry.image, ''), element('span', entry.category, 'eyebrow'),
      element('span', entry.title, 'post-title'), element('span', entry.intro, 'intro'),
      element('span', 'Read story', 'text-link'));
    button.onclick = () => showArticle(entry);
    $('#posts').append(button);
  }
  motion.watch('#posts button','flip');
}
all('[data-filter]').forEach(button => button.onclick = () => filterPosts(button.dataset.filter));
filterPosts('All');
$('#stories').hidden=!content.posts.length;
$('#gallery').hidden=!content.photos.length;
$('#expand').hidden=content.photos.length<=4;
$('#expand').textContent='View all '+content.photos.length+' photos';
for(const a of all('nav a, footer a[href^="#"]')) if ($(a.hash)?.hidden) a.hidden=true;

// Photo archive with touch and keyboard controls
let current=0,visiblePhotos=[];
function showPhoto(index){
  const previous = current;
  const total=visiblePhotos.length;
  current=(index+total)%total;
  const [id,caption]=visiblePhotos[current];
  const full=$('#full');
  const changing=$('#lightbox').open && previous!==current;
  full.onload=changing?()=>motion.swap(full,index>previous?1:-1):null;
  full.src=imageURL(id);
  $('#full').alt=caption;
  $('#caption').textContent=caption;
  $('#count').textContent=(current+1)+' / '+total;
}
function gallery(album=''){
  const filters=$('#album-filters'),box=$('#photos'),expand=$('#expand');
  filters.replaceChildren();
  motion.clear(box);
  const albums=[...new Set(content.photos.map(a=>a[2]).filter(Boolean))];
  if(albums.length)for(const name of ['',...albums]){
    const b=action(name||'All photos',()=>gallery(name));
    b.setAttribute('aria-pressed',String(name===album));
    filters.append(b);
  }
  visiblePhotos=galleryPhotos.filter(a=>!album||a[2]===album);
  function draw(expanded){
    // Retain loaded thumbnails and their focus when toggling the gallery.
    if (!expanded && box.children.length > 4) motion.clear(box,4);
    const start=box.children.length;
    const end=expanded?visiblePhotos.length:Math.min(4,visiblePhotos.length);
    const tiles=document.createDocumentFragment();
    for(let i=start;i<end;i++){
      const [id,caption]=visiblePhotos[i];
      const b=action('',()=>{showPhoto(i);openDialog('lightbox');});
      const label=element('span','','photo-label');
      label.setAttribute('aria-hidden','true');
      label.append(element('span',caption));
      b.append(photo(id,caption),label);
      tiles.append(b);
    }
    box.append(tiles);
    motion.watch('#photos button','tile',start);
    expand.hidden=visiblePhotos.length<=4;
    expand.textContent=expanded?'Show fewer photos':'View all '+visiblePhotos.length+' photos';
    expand.setAttribute('aria-expanded',String(expanded));
    expand.onclick=()=>draw(!expanded);
  }
  draw(false);
}
gallery();
if(listedEvents.some(e=>'#'+e.id===location.hash))document.getElementById(location.hash.slice(1)).scrollIntoView();
all('[data-photo]').forEach(button => button.onclick = () => showPhoto(current + Number(button.dataset.photo)));
$('#lightbox').onkeydown = event => {
  if (event.key === 'ArrowRight') showPhoto(current + 1);
  if (event.key === 'ArrowLeft') showPhoto(current - 1);
};
function swipe(node, change) {
  let start;
  node.addEventListener('touchstart', event => start = event.touches.length === 1 ? event.touches[0] : null, {passive:true});
  node.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = start.clientX - end.clientX;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(start.clientY - end.clientY) * 1.5) change(Math.sign(dx));
    start = null;
  }, {passive:true});
}
swipe($('#full'), direction => showPhoto(current + direction));
swipe($('.hero'), direction => showSlide(slide + direction));

const legacy = {'#/gallery':'gallery', '#/events':'events', '#/legal':'documents', '#/trustees':'trustees', '#/donate':'donate'};
function handleLegacyLink() {
  const target = document.getElementById(legacy[location.hash]);
  if (target instanceof HTMLDialogElement) openDialog(target.id);
  else if (target) target.scrollIntoView();
}
window.addEventListener('hashchange', handleLegacyLink);
handleLegacyLink();

motion.watch('.programmes article', 'flip');
motion.watch('.trustees a', 'portrait');
motion.watch('.story .photo', 'photo');
motion.watch('.stats dd', 'turn');
motion.watch('#dates article', 'event');
motion.watch('#volunteer-cards article', 'flip');
motion.watch('#needs button', 'tile');
motion.watch('.story > div:last-child, .impact-grid .region, #voices figure, #volunteers .wrap, #celebrate .wrap, .contact .panel', 'rise');
}

// Animate visible elements only. There is no hidden pre-animation layout.
function createSiteMotion() {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 740px)');
  const running = new Map();
  const effects = new WeakMap();
  const ease = 'cubic-bezier(.19,.78,.21,1)';

  const cardEase = 'cubic-bezier(.27,.36,.16,1)';

  function play(node, transform, duration, delay = 0, opacity = .14, easing = ease) {
    if (!node?.animate || preference.matches || document.hidden || node.matches(':focus-within')) return;
    running.get(node)?.cancel();
    // Delayed mobile reveals begin with part of the card already on screen.
    if (compact.matches && effects.has(node)) opacity = Math.max(opacity, .42);
    const animation = node.animate(
      [{ transform, opacity }, { transform: 'none', opacity: 1 }],
      { duration, delay, easing, fill: 'backwards' }
    );
    running.set(node, animation);
    animation.oncancel = animation.onfinish = () => {
      if (running.get(node) === animation) running.delete(node);
    };
  }

  function stop() {
    for (const animation of running.values()) animation.cancel();
    running.clear();
  }
  preference.addEventListener?.('change', stop);
  window.addEventListener('beforeprint', stop);
  document.addEventListener('focusin', event => {
    for (const [node, animation] of running) {
      if (node.contains(event.target)) animation.cancel();
    }
  });

  function enter(node, effect, delay) {
    const small = compact.matches;
    const duration = small ? 840 : 720;
    switch (effect) {
      case 'portrait':
        play(node, 'perspective(1050px) translateY(15px) rotateY(' + (small ? -22 : -46) + 'deg)', duration + 80, delay);
        break;
      case 'flip':
        play(node, small
          ? 'perspective(1000px) translateY(12px) rotateX(-21deg)'
          : 'perspective(1100px) translateY(22px) rotateX(-48deg)',
          duration, delay, .08, cardEase);
        break;
      case 'event':
        // Keep wide rows almost flat so their links stay easy to track.
        play(node, small
          ? 'perspective(1400px) translateY(8px) rotateX(-10deg)'
          : 'perspective(1800px) translateY(12px) rotateX(-24deg)',
          small ? 700 : 570, delay, .28, cardEase);
        break;
      case 'turn':
        play(node, 'perspective(900px) rotateX(-58deg)', small ? 780 : 580, delay);
        break;
      case 'photo':
        play(node, 'translateY(16px) rotate(-2deg) scale(.94)', duration + 110, delay, .35);
        break;
      case 'tile':
        play(node, 'translateY(12px) scale(.965)', small ? 720 : 460, delay, .4);
        break;
      default:
        play(node, 'translateY(17px)', duration, delay, .36);
    }
  }

  // Stagger a row or the events entering together, with a short cap for long lists.
  function reveal(entries) {
    const rows = new Map();
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const node = entry.target;
      // A sliver at the bottom of a phone screen shouldn't use up the entrance.
      if (compact.matches && entry.intersectionRatio < .18 &&
          entry.intersectionRect.height < 80 && entry.boundingClientRect.top > 0) continue;
      observer.unobserve(node);
      if (preference.matches || !node.isConnected || entry.boundingClientRect.top < 0) continue;
      const effect = effects.get(node);
      const group = effect === 'event' ? 'events' : Math.round(entry.boundingClientRect.top / 8);
      const slot = rows.get(group) || 0;
      rows.set(group, slot + 1);
      const interval = compact.matches ? 95 : effect === 'event' ? 70 : 95;
      enter(node, effect, Math.min(3, slot) * interval);
    }
  }
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(reveal, {
        rootMargin: '0px 0px -12px 0px',
        threshold: [0, .05, .1, .15, .18, .3, .5, .75, 1]
      })
    : null;

  function watch(selector, effect, skip = 0) {
    if (!observer || preference.matches) return;
    const nodes = Array.from(document.querySelectorAll(selector));
    for (const node of nodes.slice(skip)) {
      effects.set(node, effect);
      observer.observe(node);
    }
  }

  function clear(container, keep = 0) {
    for (const child of Array.from(container.children).slice(keep)) {
      observer?.unobserve(child);
      running.get(child)?.cancel();
      child.remove();
    }
  }

  function swap(node, direction = 0) {
    play(node, direction ? 'translateX(' + (direction * 18) + 'px)' : 'translateY(9px)', 360, 0, .25);
  }
  return { watch, clear, swap };
}
