import admin from '../../editor.html?raw';
import { chatGPTSignInPath, getChatGPTUser } from '../chatgpt-auth';
import { env } from 'cloudflare:workers';
import { isEditor } from '../../backend.mjs';

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control':'private, no-store', 'X-Frame-Options':'SAMEORIGIN' };
  if (!user) {
    const href = chatGPTSignInPath('/admin');
    return new Response('<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles.css"><main class="wrap section"><img src="/tree.svg" alt="" width="70"><h2>Trust administration</h2><p>Only the designated site owner can open this area.</p><br><a class="btn" target="_top" href="'+ href +'">Sign in with ChatGPT</a> <a class="btn outline" href="/">Back to website</a></main>', {headers});
  }
  if (!isEditor(user, env)) return new Response('This account does not have editing access. <a href="/">Back to website</a>', {status:403,headers});
  return new Response(admin, {headers});
}
