'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {recommend}=require('./web/router.js');
require('./web/catalog.js');
const root=path.join(__dirname,'web');
const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/catalog.js':['catalog.js','text/javascript'],'/router.js':['router.js','text/javascript'],'/style.css':['style.css','text/css']};
const configs=process.env.CLAIRROUTE_CONFIG ? JSON.parse(fs.readFileSync(process.env.CLAIRROUTE_CONFIG,'utf8')) : [];
const key=c=>JSON.stringify([c.model,c.api,c.host]);
const connectors=new Map();
for(const c of configs){
  if(!process.env[c.keyEnv]) continue;
  const url=new URL(c.endpoint);
  if(url.protocol!=='https:' || url.username || url.password)throw Error('Le fournisseur doit avoir un endpoint HTTPS.');
  connectors.set(key(c),c);
}
async function body(req){
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>64000)throw Error('Requête trop grande.');chunks.push(chunk);}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!data || typeof data!=='object'||Array.isArray(data)) throw Error('Objet JSON attendu.');
  return data;
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
const port=Number(process.env.PORT || 8787);
http.createServer(async(req,res)=>{
  const hosts=['localhost:'+port,'127.0.0.1:'+port];
  if(!hosts.includes(req.headers.host))return json(res,403,{error:'Hôte local requis.'});
  if(req.method==='GET' && Object.hasOwn(assets,req.url)){
    const [name,mime]=assets[req.url];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','X-Content-Type-Options':'nosniff'});fs.createReadStream(path.join(root,name)).pipe(res);return;
  }
  if(req.method==='GET' && req.url==='/api/config')return json(res,200,{available:[...connectors.keys()]});
  if(req.method!=='POST' || !['/api/recommend','/api/generate'].includes(req.url))return json(res,404,{error:'Route inconnue.'});
  if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'Origine refusée.'});
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,415,{error:'JSON requis.'});
  let input,result;
  try{input=await body(req);result=recommend(CATALOG.rows,input);}catch(e){return json(res,400,{error:e.message});}
  if(req.url==='/api/recommend')return json(res,200,{...result,matches:result.matches.slice(0,5),candidateCount:result.matches.length});
  const top=result.matches[0];
  const cfg=top && connectors.get(key(top));
  if(!cfg)return json(res,409,{error:'Aucun fournisseur configuré pour cette recommandation.'});
  try{
    const payload={model:cfg.deployment,messages:[{role:'user',content:input.prompt}],[cfg.tokenParameter || 'max_tokens']:result.tokens};
    if(cfg.reasoningEffort)payload.reasoning_effort=cfg.reasoningEffort;
    const answer=await fetch(cfg.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:'Bearer '+process.env[cfg.keyEnv],'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!answer.ok)return json(res,502,{error:'Le fournisseur a refusé la requête (HTTP '+answer.status+').'});
    const data=await answer.json();const content=data.choices?.[0]?.message?.content;
    if(typeof content!=='string'||!content.trim())return json(res,502,{error:'Aucun texte exploitable dans la réponse fournisseur.'});
    return json(res,200,{model:top.model,answer:content});
  }catch{return json(res,502,{error:'Le fournisseur est indisponible ou son délai est dépassé.'});}
}).listen(port,'127.0.0.1',()=>console.log('ClairRoute : http://127.0.0.1:'+port));
