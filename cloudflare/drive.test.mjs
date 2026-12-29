import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/office.js',import.meta.url),'utf8');
const origin='https://admin.example.invalid';
let callback,close,escape,locked,failLoad=true,failShow=false,disposed=0;
const document={
  documentElement:{classList:{add(){locked=true;},remove(){locked=false;}}},
  body:{append(button){close=button;}},
  addEventListener(event,fn){assert.equal(event,'keydown');escape=fn;},
  removeEventListener(event,fn){assert.equal(fn,escape);escape=null;}
};
const picker={
  Action:{PICKED:'picked',CANCEL:'cancel',ERROR:'error'},Feature:{MULTISELECT_ENABLED:'multi'},
  DocsView:class{setMimeTypes(){return this;}},
  PickerBuilder:class{
    addView(){return this;} setAppId(){return this;} setDeveloperKey(){return this;}
    setOrigin(value){assert.equal(value,origin);return this;}
    setSize(w,h){assert.deepEqual([w,h],[566,650]);return this;}
    setOAuthToken(){return this;} enableFeature(){return this;}
    setCallback(fn){callback=fn;return this;}
    build(){
      return {
        setVisible(show){if(!show)callback({action:'cancel'});else if(failShow)throw Error('show failed');},
        dispose(){disposed++;}
      };
    }
  }
};
const gapi={load(name,options){failLoad?options.onerror():options.callback();}};
const google={picker,accounts:{oauth2:{initTokenClient:options=>({
  requestAccessToken(){options.callback({access_token:'fixture'});}
})}}};
const ctx={google,gapi,window:{google,gapi,location:{origin},innerWidth:390,innerHeight:850},
  document,button:(label,onclick)=>({onclick,remove(){close=null;}}),setTimeout,clearTimeout,
  api:async()=>({drive:{}})};
const {chooseDriveFiles,drivePicker}=runInNewContext(source+'\n({chooseDriveFiles,drivePicker})',ctx);
function released(expected){
  assert.equal(locked,false);
  assert.ok(!escape&&!close);
  assert.equal(disposed,expected);
}
for(const [i,action] of ['cancel','close','escape','error','failed'].entries()){
  failShow=action==='failed';
  const pending=chooseDriveFiles({},'fixture');
  if(action==='failed')await assert.rejects(pending,/show failed/);
  else{
    assert.ok(locked&&close);
    if(action==='escape')escape({key:'Escape',preventDefault(){}});
    else if(action==='close')close.onclick();
    else callback({action});
    if(action==='error')await assert.rejects(pending,/Picker failed/);
    else assert.equal((await pending).length,0);
  }
  callback({action:'picked',docs:[{}]});
  released(i+1);
}
failShow=false;
const batches=[];
const start=()=>drivePicker(list=>batches.push(list),()=>{},()=>true);
await assert.rejects(start(),/did not load/);
failLoad=false;
const selection=start();
await new Promise(resolve=>setImmediate(resolve));
callback({action:'picked',docs:[{id:'a'},{id:'b'}]});
await selection;
assert.deepEqual(batches,[[{id:'a'},{id:'b'}]]);
released(6);
console.log('Drive picker retries, cancellations, errors, cleanup and multi-select passed.');
