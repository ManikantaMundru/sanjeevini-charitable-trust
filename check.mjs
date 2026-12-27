import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('dist/index.html','utf8');
const css = readFileSync('dist/styles.css','utf8');
const content = runInNewContext(readFileSync('dist/content.js','utf8') + '\ncontent');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size);
for (const [, id] of html.matchAll(/(?:href="#|data-open="|aria-labelledby="|aria-controls=")([^"]+)"/g)) {
  assert(ids.includes(id), 'Missing target ' + id);
}
function checkAsset(name) {
  assert(existsSync('dist/' + name), 'Missing file ' + name);
}
for (const [, name] of html.matchAll(/(?:src|href)="([^":#?]+)"/g)) checkAsset(name);
for (const [, name] of css.matchAll(/url\(([^"'()]+)\)/g)) checkAsset(name);
for (const [name, caption] of content.photos) {
  checkAsset('images/' + name + '.jpg');
  assert(caption.length > 0);
}
for (const post of content.posts) {
  checkAsset('images/' + post.image + '.jpg');
  assert(post.body.length > 0 && typeof post.sample === 'boolean');
}
assert.equal(content.stories.length, (html.match(/aria-label="Welcome stories"[\s\S]*?<\/div>/)[0].match(/aria-pressed/g) || []).length);
assert.equal(content.locations.length, (html.match(/class="pin /g) || []).length);
assert(html.includes('https://razorpay.me/@sanjeevinicharitabletrust"'));
console.log('Navigation, dialogs, images, fonts, map locations, stories and donation URL checked.');
