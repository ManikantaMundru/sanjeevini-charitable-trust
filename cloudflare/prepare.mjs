import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const production=process.argv.includes('--production');
const database=production?process.env.PRODUCTION_D1_ID:process.env.STAGING_D1_ID;
if(production&&(!database||!process.env.STAGING_D1_ID||database.toLowerCase()===process.env.STAGING_D1_ID.toLowerCase())){
  throw Error('Supply a separate PRODUCTION_D1_ID. No staging data will be used.');
}
// With Workers Builds, Wrangler can resolve the production account from its own login.
if (((!production || account) && !/^[0-9a-f]{32}$/i.test(account || '')) ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(database || '')) {
  throw new Error('Supply the new trust account ID and the correct D1 database ID. Nothing was deployed.');
}

// These three non-credential settings also belong to the running Worker.
// Never copy the build environment wholesale: it contains deployment credentials.
const runtime = {};
const settings = {
  ACCESS_TEAM: /^[a-z0-9-]+$/i,
  ACCESS_AUD: /^[a-f0-9]{64}$/i,
  TRUST_EDITOR_EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
};
for (const [name, pattern] of Object.entries(settings)) {
  const value = process.env[name]?.trim();
  if (!value) continue; // Also support installations using dashboard runtime bindings.
  if (!pattern.test(value)) throw new Error('Check the build variable ' + name + ' before deploying.');
  runtime[name] = value;
}

const assets=production?'generated/production/assets':'generated/assets';
const config = {
  name: production?'sanjeevini-production':'sanjeevini-charitable-trust',
  account_id: account,
  keep_vars: true,
  vars: runtime,
  main: production?'../../production.mjs':'worker.mjs',
  triggers: {crons:['*/10 * * * *']},
  compatibility_date: '2026-05-15',
  workers_dev: !production,
  preview_urls: false,
  assets: {
    directory: production?'./assets':'./generated/assets',
    binding: 'ASSETS',
    html_handling: 'none',
    run_worker_first: true
  },
  d1_databases: [{
    binding: 'DB', database_name: production?'sanjeevini-production':'sanjeevini-staging',
    database_id: database, migrations_dir: production?'../../../drizzle':'../drizzle'
  }],
  r2_buckets: [{ binding: 'BUCKET', bucket_name: production?'sanjeevini-production-media':'sanjeevini-staging-media' }]
};

if(production&&process.env.IMPORT_APPROVED_SITE==='yes'){
  config.r2_buckets.push({binding:'STAGING_SOURCE',bucket_name:'sanjeevini-staging-media'});
}
await rm(assets, { recursive: true, force: true });
await mkdir(assets, { recursive: true });
await cp('../public', assets, { recursive: true });

// Stop an incomplete checkout before it can replace a working preview.
const required = [
  'styles.css', 'sections.css', 'community.css', 'motion.css', 'editor.css',
  'site.js', 'community.js', 'content.js', 'editor.js', 'office.js', 'tree.svg',
  'flourish.svg', 'robots.txt', 'sitemap.xml', 'optimized/landscape.jpg',
  ...['meadow', 'meadow-small', 'forest', 'sunset', 'india', 'learning', 'meals',
    'hmvijaykumar', 'malleswari', 'radha', 'pranay', 'children', 'circle', 'gathering',
    'distribution', 'hall', 'meeting'].map(name => 'optimized/' + name + '.webp')
];
for (const file of required) {
  await access(assets+'/' + file);
}

const source = file => readFile('../' + file, 'utf8');
const asset = (file, data) => writeFile(assets+'/' + file, data);
// Keep both methods visible. Staging labels the external, live checkout explicitly.
const original=await source('homepage.html');
const homepage = production?original:original.replace('<div id="online-payment">',
  '<div id="online-payment" data-staging><strong class="gift-preview">Live Razorpay page · Do not pay during testing.</strong>');
if ((!production&&!homepage.includes('id="online-payment" data-staging')) ||
    !homepage.includes('href="https://razorpay.me/@sanjeevinicharitabletrust"')) throw new Error('Review staging payment links.');
for (const page of ['homepage.html', 'editor.html']) {
  const html = page === 'homepage.html' ? homepage : await source(page);
  await asset(page, production?html:html.replace('<body>',
    '<body><div style="background:#163e2f;color:white;padding:.6rem;text-align:center">Private test site · Use fictional entries only. Do not make payments.</div>'));
}

if(production){
  const {runInNewContext}=await import('node:vm');
  const seed=runInNewContext((await source('public/content.js'))+'\ncontent',{},{timeout:1000});
  for(const section of ['events','locations','posts','volunteers'])seed[section]=(seed[section]||[]).filter(item=>!item.sample);
  await asset('content.js','const content = '+JSON.stringify(seed)+';\n');
}
const community = (await source('public/community.js'))
  .replace('/signout-with-chatgpt?return_to=%2F', '/cdn-cgi/access/logout')
  .replace(/    const native=linkTo\('Continue with ChatGPT'[\s\S]*?dashboard\.append\(native,status\);/,
    "    dashboard.append(status);");
if (community.includes('with-chatgpt')) throw new Error('Review sign-in routes.');
await asset('community.js', community);
await writeFile(production?'generated/production/wrangler.json':'wrangler.json', JSON.stringify(config, null, 2) + '\n');
