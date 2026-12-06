'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const port=18787;
async function main(){
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),CLAIRROUTE_CONFIG:''}});
  try {
    await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Arrêt '+code)));});
    const url='http://127.0.0.1:'+port;
    assert.equal((await fetch(url)).status,200);
    async function post(endpoint,data){return fetch(url+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});}
    const input={prompt:'Crée une page web simple'};
    const r=await post('/api/recommend',input);
    assert.equal(r.status,200);
    assert.equal((await r.json()).task,'code');
    assert.equal((await post('/api/recommend',{...input,water:-3})).status,400);
    assert.equal((await post('/api/generate',input)).status,409);
    console.log('API locale vérifiée.');
  } finally {server.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
