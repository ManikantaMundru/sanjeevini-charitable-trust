import {serve,scheduledTasks} from './worker.mjs';
import {productionSettings} from './settings.mjs';

export default {
  fetch(request,bindings,ctx) {
    const env=productionSettings(bindings);
    if(!env)return new Response('Check the TRUST_CONFIG runtime secret.',{status:503,headers:{'Cache-Control':'no-store'}});
    return serve(request,env,ctx,true);
  },
  scheduled(_event,bindings) {
    const env=productionSettings(bindings);
    if(!env)throw Error('Invalid TRUST_CONFIG');
    return scheduledTasks({...env,STAGING:false});
  }
};
