// Production only. Use the Cloudflare build's own Wrangler login and account.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const env = process.env;
const flags = process.argv.slice(2);
const dryRun = flags.includes('--dry-run');
if (flags.some(arg => !['--dry-run', '--import'].includes(arg))) throw Error('Unsupported deployment option.');
const worker = 'sanjeevini-production';
if (env.WORKERS_CI_BRANCH && env.WORKERS_CI_BRANCH !== 'cloudflare-production')
  throw Error('Only cloudflare-production can publish this Worker.');
if (env.WRANGLER_CI_OVERRIDE_NAME && env.WRANGLER_CI_OVERRIDE_NAME !== worker)
  throw Error('Select the sanjeevini-production Worker before deploying.');

console.log('Production preflight · sanjeevini-production · ' + (env.WORKERS_CI_BRANCH || 'branch unavailable'));
const run = (...args) => execFileSync(process.execPath, args, {stdio: 'inherit'});
const cli = './node_modules/wrangler/bin/wrangler.js';
const config = 'generated/production/wrangler.json';
const deploy = [cli, 'deploy', '--config', config];
const pin = 'bc2cc7ffafefcdaa3c4b057501d7930f9c88cf6b15018479240a700f7fe5aa48';

// Explicit IDs are accepted for an offline dry run only. Discover the real bindings
// from the logged-in Cloudflare account before any remote change.
if (!dryRun) {
  const databases = JSON.parse(execFileSync(process.execPath, [cli, 'd1', 'list', '--json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
  }));
  const idFor = name => {
    const matches = databases.filter(db => db.name === name);
    if (matches.length !== 1 || !matches[0].uuid) throw Error('Check the Cloudflare account and database named ' + name);
    return matches[0].uuid;
  };
  env.PRODUCTION_D1_ID = idFor(worker);
  env.STAGING_D1_ID = idFor('sanjeevini-staging');
}
const id = env.PRODUCTION_D1_ID?.toLowerCase();
if (!id || createHash('sha256').update(id).digest('hex') !== pin)
  throw Error('The production D1 ID does not match the approved database. Deployment stopped.');
if (!env.STAGING_D1_ID || id === env.STAGING_D1_ID.toLowerCase())
  throw Error('Production and staging must use different databases.');
env.IMPORT_APPROVED_SITE = flags.includes('--import') ? 'yes' : 'no';
run('test.mjs');
run('requests.test.mjs');
run('prepare.mjs', '--production');
run(...deploy, '--dry-run', '--outdir', 'generated/production/bundle');
if (!dryRun) {
  run(cli, 'd1', 'migrations', 'apply', 'DB', '--remote', '--config', config);
  run(...deploy);
}
