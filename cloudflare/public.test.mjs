import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const file = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const source = read('public/site.js');
const { galleryCaption, imageURL, optimizedImages } = runInNewContext(
  source.split('const preview =')[0] + '\n({galleryCaption, imageURL, optimizedImages})', {}, {timeout:1000}
);
assert.equal(galleryCaption(['id', 'Screenshot 2025 04 06 at 21.16.35', 'Meals'], 8),'Meals · Photo 9');
assert.equal(galleryCaption(['id', 'IMG_1234', ''], 2),'Sanjeevini · Photo 3');
assert.equal(galleryCaption(['id', 'School visit', '2024'], 0),'School visit');
for (const caption of ['01234567 89ab 4def 89ab 0123456789ab', 'trust 4', 'trust3', '01234567-89ab-4def-89ab-0123456789ab.jpg']) {
  assert.equal(galleryCaption(['id',caption,''], 30),'Sanjeevini · Photo 31');
}
assert.equal(galleryCaption(['id','Trust 2026 school visit',''], 0),'Trust 2026 school visit');
assert.equal(imageURL('/api/files/abc'), '/api/files/abc');
assert.equal(imageURL('original'), '/images/original.jpg');
for (const name of optimizedImages) assert.ok(existsSync(file('public' + imageURL(name))), name);
const home = read('homepage.html');
const domain = 'https://www.sanjeevinicharitabletrust.in/';
const schema = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
assert.equal(schema.url, domain);
assert.ok(home.includes('<link rel="canonical" href="' + domain + '">'));
assert.ok(read('public/sitemap.xml').includes('<loc>' + domain + '</loc>'));
assert.ok(read('public/robots.txt').includes('Sitemap: ' + domain + 'sitemap.xml'));
console.log('Photo captions, optimized assets and public discovery checks passed.');

const kannada = JSON.parse(read('public/languages/kn.json'));
const telugu = JSON.parse(read('public/languages/te.json'));
const hindi = JSON.parse(read('public/languages/hi.json'));
const translations = [
  ['kn',kannada,/\p{Script=Kannada}/u],
  ['te',telugu,/\p{Script=Telugu}/u],
  ['hi',hindi,/\p{Script=Devanagari}/u]
];
for (const [code,words,script] of translations) {
  assert.deepEqual(Object.keys(words).sort(), Object.keys(kannada).sort());
  for (const value of Object.values(words)) assert.match(value,script);
  assert.ok(home.includes('<button type="button" value="'+code+'" lang="'+code+'"'));
  assert.ok(read('public/site.js').includes("'"+code+"'"));
  assert.ok(Buffer.byteLength(JSON.stringify(words)) < 35000);
  for (const key of ['Home','Donate now','Volunteer with us','How can we help?','Request assistance','Contact us','View PDF']) {
    assert.match(words[key], script);
  }
  const data=runInNewContext(read('public/content.js')+';content');
  for (const slide of data.stories) {
    for (const field of ['title','emphasis','description']) assert.match(words[slide[field]],script);
  }
  for (const item of data.programmes) {
    for (const field of ['title','text','action']) assert.match(words[item[field]],script);
  }
}
assert.ok(!read('editor.html').includes('id="language"'));
console.log('Public homepage languages, translation coverage and size checks passed.');

const publicData=runInNewContext(read('public/content.js')+';content');
for (const [code,words] of translations) {
  assert.ok(home.includes('data-language="'+code+'"'));
  assert.ok(words['Read original English'] && words['Read translation']);
  for (const entry of publicData.quotes) {
    assert.ok(words[entry.quote] && words[entry.role]);
    assert.ok(!Object.hasOwn(words,entry.name));
  }
}
console.log('Review translations, author names and language choices passed.');
