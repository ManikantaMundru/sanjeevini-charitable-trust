'use strict';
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
  img.alt = description;
  img.src = 'images/' + name + '.jpg';
  return img;
}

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
  let index = areas.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .32);
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) index = areas.length - 1;
  navLinks.forEach((link, i) => {
    if (i === Math.max(0, index)) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', markArea, {passive:true});
markArea();

// The original site's picture slider stays still until a visitor changes it.
let slide = 0;
function showSlide(index) {
  slide = (index + content.stories.length) % content.stories.length;
  const entry = content.stories[slide];
  $('.hero h1').replaceChildren(entry.title, element('br'), element('em', entry.emphasis));
  $('.hero p').textContent = entry.description;
  $('.hero').classList.toggle('long-title', slide === 2);
  all('.dots button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === slide)));
  all('.scenes img').forEach((image, i) => image.classList.toggle('active', i === slide));
}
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
  const interest = data.get('interest');
  const note = data.get('notes').trim();
  const text = [
    'Hello Sanjeevini Charitable Trust, my name is ' + data.get('name').trim() + '.',
    'I would like to volunteer. My interest is ' + interest.toLowerCase() + '.',
    note,
    'Could you share the next available opportunity?'
  ].filter(Boolean).join('\n');
  const message = encodeURIComponent(text);
  const whatsapp = event.submitter?.value !== 'email';
  const url = whatsapp ? 'https://wa.me/919880798085?text=' + message :
    'mailto:sanjeevinicharitabletrusts@gmail.com?subject=Volunteer%20enquiry&body=' + message;
  $('#handoff').textContent = 'Send the draft in ' + (whatsapp ? 'WhatsApp' : 'your email app') +
    '. If it didn’t open, please call +91 98807 98085.';
  if (whatsapp) window.open(url, '_blank', 'noopener,noreferrer');
  else location.href = url;
};

function selectCity(i) {
  all('[data-city]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.city) === i)));
  $('.place h3').textContent = content.locations[i].title;
  $('.place p').textContent = content.locations[i].text;
}
all('[data-city]').forEach(button => button.onclick = () => selectCity(Number(button.dataset.city)));
selectCity(0);
for (const [value, name] of content.statistics) {
  const stat = element('div');
  stat.append(element('dt', name), element('dd', value));
  $('.stats').append(stat);
}

function showArticle(post) {
  $('.post-image').src = 'images/' + post.image + '.jpg';
  $('#article-title').textContent = post.title;
  $('#post .eyebrow').textContent = (post.sample ? 'Sample · ' : '') + post.category;
  $('.prose').replaceChildren(...post.body.map(line => element('p', line)));
  openDialog('post');
}
function filterPosts(filter) {
  all('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  $('#posts').replaceChildren();
  for (const entry of content.posts) {
    if (filter !== 'All' && entry.category !== filter) continue;
    const button = element('button');
    button.append(photo(entry.image, ''), element('span', (entry.sample ? 'Sample · ' : '') + entry.category, 'eyebrow'),
      element('span', entry.title, 'post-title'), element('span', entry.intro, 'intro'),
      element('span', 'Read story', 'text-link'));
    button.onclick = () => showArticle(entry);
    $('#posts').append(button);
  }
}
all('[data-filter]').forEach(button => button.onclick = () => filterPosts(button.dataset.filter));
filterPosts('All');

// Photo archive with touch and keyboard controls
let current = 0;
function showPhoto(index) {
  const total = content.photos.length;
  current = (index + total) % total;
  const [name, description] = content.photos[current];
  $('#full').src = 'images/' + name + '.jpg';
  $('#full').alt = description;
  $('#caption').textContent = description;
  $('#count').textContent = (current + 1) + ' / ' + total;
}
content.photos.forEach(([name, description], index) => {
  const button = element('button');
  button.hidden = index >= 4;
  button.append(photo(name, description));
  button.onclick = () => {
    showPhoto(index);
    openDialog('lightbox');
  };
  $('#photos').append(button);
});
$('#expand').onclick = event => {
  const button = event.currentTarget;
  const expanded = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(expanded));
  button.textContent = expanded ? 'Show fewer photos' : 'View all ' + content.photos.length + ' photos';
  all('#photos button').slice(4).forEach(item => item.hidden = !expanded);
};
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

const legacy = {'#/gallery':'gallery', '#/events':'stories', '#/trustees':'trustees', '#/donate':'donate'};
function handleLegacyLink() {
  const target = document.getElementById(legacy[location.hash]);
  if (target instanceof HTMLDialogElement) openDialog(target.id);
  else if (target) target.scrollIntoView();
}
window.addEventListener('hashchange', handleLegacyLink);
handleLegacyLink();
