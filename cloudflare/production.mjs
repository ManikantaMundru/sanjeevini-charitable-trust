import {serve,scheduledTasks} from './worker.mjs';

export default {
  fetch:(request,env,ctx)=>serve(request,env,ctx,true),
  scheduled:(_event,env)=>scheduledTasks({...env,STAGING:false})
};
