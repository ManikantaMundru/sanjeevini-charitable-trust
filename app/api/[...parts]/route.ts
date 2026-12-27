import { getChatGPTUser } from '../../chatgpt-auth';
import { env } from 'cloudflare:workers';
import { handle } from '../../../backend.mjs';

export const dynamic = 'force-dynamic';
async function endpoint(request: Request) {
  return handle(request, env, await getChatGPTUser());
}
export { endpoint as GET, endpoint as POST, endpoint as PUT, endpoint as DELETE };
