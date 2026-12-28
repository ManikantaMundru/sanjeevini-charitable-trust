import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const database = process.env.STAGING_D1_ID;
if (!/^[0-9a-f]{32}$/i.test(account || '') ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(database || '')) {
  throw new Error('Supply the new trust account ID and STAGING_D1_ID. Nothing was deployed.');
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

const config = {
  name: 'sanjeevini-charitable-trust',
  account_id: account,
  keep_vars: true,
  vars: runtime,
  main: 'worker.mjs',
  compatibility_date: '2026-05-15',
  workers_dev: true,
  preview_urls: false,
  assets: {
    directory: './generated/assets',
    binding: 'ASSETS',
    html_handling: 'none',
    run_worker_first: true
  },
  d1_databases: [{
    binding: 'DB', database_name: 'sanjeevini-staging',
    database_id: database, migrations_dir: '../drizzle'
  }],
  r2_buckets: [{ binding: 'BUCKET', bucket_name: 'sanjeevini-staging-media' }]
};

await rm('generated/assets', { recursive: true, force: true });
await mkdir('generated/assets', { recursive: true });
await cp('../public', 'generated/assets', { recursive: true });

// Stop an incomplete checkout before it can replace a working preview.
const required = [
  'styles.css', 'sections.css', 'community.css', 'motion.css', 'editor.css',
  'site.js', 'community.js', 'content.js', 'editor.js', 'office.js', 'tree.svg'
];
for (const file of required) {
  await access('generated/assets/' + file);
}

const source = file => readFile('../' + file, 'utf8');
const asset = (file, data) => writeFile('generated/assets/' + file, data);
// Keep both methods visible. Staging labels the external, live checkout explicitly.
const homepage = (await source('homepage.html')).replace('<div id="online-payment">',
  '<div id="online-payment" data-staging><strong class="gift-preview">Live Razorpay page · Do not pay during testing.</strong>');
if (!homepage.includes('id="online-payment" data-staging') ||
    !homepage.includes('href="https://razorpay.me/@sanjeevinicharitabletrust"')) throw new Error('Review staging payment links.');
for (const page of ['homepage.html', 'editor.html']) {
  const html = page === 'homepage.html' ? homepage : await source(page);
  await asset(page, html.replace('<body>',
    '<body><div style="background:#163e2f;color:white;padding:.6rem;text-align:center">Private test site · Use fictional entries only. Do not make payments.</div>'));
}

const community = (await source('public/community.js'))
  .replace('/signout-with-chatgpt?return_to=%2F', '/cdn-cgi/access/logout')
  .replace(/    const native=linkTo\('Continue with ChatGPT'[\s\S]*?dashboard\.append\(native,status\);/,
    "    dashboard.append(status);");
if (community.includes('with-chatgpt')) throw new Error('Review sign-in routes.');
await asset('community.js', community);
await writeFile('wrangler.json', JSON.stringify(config, null, 2) + '\n');
