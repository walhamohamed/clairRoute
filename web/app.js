'use strict';
const el=id=>document.getElementById(id);
const make=(tag,content,cls)=>{const n=document.createElement(tag);n.textContent=content;if(cls)n.className=cls;return n};
const format=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:3});
const examples=['Crée un site vitrine pour un café avec son menu et un bouton de contact.','Crée un site web complexe avec authentification, paiement et base de données.','Résous cette équation et justifie chaque étape : 3x + 7 = 28.'];
let manualQuality=false;
const request=()=>({prompt:el('prompt').value,task:el('task').value||undefined,level:el('level').value===''?undefined:Number(el('level').value),tokens:Number(el('tokens').value)||undefined,threshold:manualQuality?Number(el('quality').value):undefined});
const configKey=r=>JSON.stringify([r.model,r.api,r.host]);
let available=[];
let serial=0;
let latest=null;
function showCompanyMessage(box,result,top,reference,suggested){
  const status=ClairRoute.compareQuality(top,reference,top?.[result.task]>=suggested);
  const panel=make('div','','company '+status);
  const headings={unknown:'Comparaison indisponible',quality:'Qualité à vérifier',sobriety:'Objectif de sobriété atteint',high:'Consommation estimée plus élevée',tradeoff:'Compromis entre eau et énergie'};
  panel.append(make('strong',headings[status]));
  if(!reference){
    panel.append(make('p','Aucun modèle de référence au seuil conseillé de '+suggested+'/100 pour cette longueur.'));
  }else{
    const note={
      unknown:'Essayez le seuil conseillé pour retrouver une option disponible.',
      quality:'Le modèle proposé est sous le niveau de qualité conseillé pour la tâche. Validez sa réponse avant de retenir ce réglage.',
      sobriety:'Ce modèle atteint le niveau conseillé. Ses deux estimations sont inférieures ou égales à celles de la référence.',
      high:'Ce réglage augmente au moins une ressource sans réduire l’autre. Si le niveau conseillé suffit, utilisez « Revenir au seuil conseillé ».',
      tradeoff:'Une ressource diminue et l’autre augmente. Comparez les deux valeurs avant de choisir votre seuil.'
    };
    panel.append(make('p',note[status]),make('small','Référence au seuil conseillé de '+suggested+'/100 : '+reference.model+' · '+format(reference.wh)+' Wh · '+format(reference.ml)+' mL.'));
  }
  box.append(panel);
}
function render(){
  serial++;latest=null;
  const box=el('result'), others=el('others');
  box.replaceChildren();others.replaceChildren();
  const req=request();
  let result;
  try{result=ClairRoute.recommend(CATALOG.rows,req);}catch(error){box.append(make('p',error.message));return;}
  el('quality').disabled=!result.task;
  if(result.task){
    el('quality').value=result.threshold;
    el('qualityValue').textContent=result.threshold+'/100'+(manualQuality?'':' · conseillé');
  }else el('qualityValue').textContent='Indéterminé';
  if(result.task) box.append(make('p',ClairRoute.tasks[result.task][0]+' · '+ClairRoute.levels[result.level]+' · '+result.tokens+' tokens de sortie','muted'));
  const top=result.matches[0];
  const suggested=result.task?ClairRoute.tasks[result.task][2][result.level]:null;
  const reference=result.task?ClairRoute.rank(CATALOG.rows,{task:result.task,tokens:result.tokens,threshold:suggested}).matches[0]:null;
  if(!top){
    box.append(make('h3','Aucune recommandation'),make('p',result.reason));
    if(result.task)showCompanyMessage(box,result,top,reference,suggested);
    return;
  }
  box.append(make('h3',top.model),make('p',top.host+' · '+top.api,'muted'));
  const metrics=make('div','','metrics');
  for(const [value,label] of [[format(top.wh)+' Wh','Énergie estimée'],[format(top.ml)+' mL','Eau estimée'],[top[result.task]+'/100',ClairRoute.tasks[result.task][1]]]){
    const entry=make('div','');entry.append(make('strong',value),make('small',label));metrics.append(entry);
  }
  box.append(metrics,make('p','Compromis eau et énergie parmi '+result.matches.length+' configurations ayant atteint le seuil de '+result.threshold+'/100. Les deux ressources ont le même poids après normalisation.'));
  showCompanyMessage(box,result,top,reference,suggested);
  const fixed=CATALOG.rows.find(r=>r.model==='GPT-5 (high)' && r.tokens===result.tokens);
  if(fixed) box.append(make('p','Référence fixe GPT-5 (high) pour cette longueur : '+format(fixed.wh)+' Wh et '+format(fixed.ml)+' mL estimés.','muted'));
  latest={req,result};
  const copy=make('button','Copier la recommandation','secondary');copy.type='button';
  copy.onclick=async()=>{const content=JSON.stringify({prompt:req.prompt,model:top.model,api:top.api,host:top.host,tokens:result.tokens,wh:top.wh,ml:top.ml,score:top[result.task]},null,2);try{await navigator.clipboard.writeText(content);copy.textContent='Recommandation copiée';}catch{box.append(make('pre',content));}};
  box.append(copy);
  if(available.includes(configKey(top))){
    const send=make('button','Envoyer ce prompt au fournisseur','secondary');box.append(send);
    send.onclick=async()=>{const gen=serial;send.disabled=true;try{const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)});const data=await response.json();if(gen===serial)box.append(make('pre',data.answer||data.error));}catch{if(gen===serial)box.append(make('p','Connexion au fournisseur indisponible.'));}finally{send.disabled=false;}};
  }
  if(result.matches.length>1){
    others.append(make('h2','Autres configurations admissibles'));
    const table=make('table','');let row=table.insertRow();
    for(const t of ['Modèle','Score','Énergie estimée','Eau estimée'])row.append(make('th',t));
    result.matches.slice(1,4).forEach(r=>{row=table.insertRow();[r.model,r[result.task]+'/100',format(r.wh)+' Wh',format(r.ml)+' mL'].forEach(t=>row.append(make('td',t)));});
    others.append(table);
  }
}
for(const [k,info] of Object.entries(ClairRoute.tasks))el('task').add(new Option(info[0],k));
document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{el('form').reset();manualQuality=false;el('prompt').value=examples[Number(b.dataset.example)];render();});
el('form').onsubmit=e=>{e.preventDefault();render();};
el('autoQuality').onclick=()=>{manualQuality=false;render();};
el('form').oninput=event=>{
  if(event.target.id==='quality'){manualQuality=true;render();return;}
  if(event.target.id!=='prompt'){manualQuality=false;render();return;}
  manualQuality=false;el('qualityValue').textContent='Auto';el('quality').disabled=true;serial++;latest=null;el('result').replaceChildren(make('p','Relancez la comparaison avec ces paramètres.'));el('others').replaceChildren();};
el('prompt').value=examples[0];el('snapshot').textContent='Catalogue du '+CATALOG.date;render();
if(location.protocol==='http:' || location.protocol==='https:')fetch('/api/config').then(r=>r.json()).then(r=>{available=r.available||[];if(latest && available.length)render();}).catch(()=>{});
