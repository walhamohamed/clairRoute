'use strict';
const fs=require('node:fs');
const {classify,recommend,rank}=require('../web/router.js');
const prompts=require('./scenarios.json');
const snapshots=JSON.parse(fs.readFileSync('results/replay_input.json'));
const report={protocol:'Rejeu sur toutes les dates de test. Un scénario soutenu par prompt et date. Référence fixe GPT-5 (high), sélection automatique à poids égaux pour eau et énergie. Scores benchmark du jour disponibles avant routage. Impact évalué sur estimations combinées CSV du jour.',dates:snapshots.length,classification:[],total:0,served:0,referencePresent:0,paired:0,baselineThresholdOK:0,actualWh:{router:0,fixed:0},actualMl:{router:0,fixed:0}};
for(const [prompt,task,level] of prompts){
  const found=classify(prompt);
  report.classification.push({prompt,expected:task,detected:found.task,level:found.level??null,ok:task===found.task && (found.level??null)===level});
  if(!task) continue;
  for(const snap of snapshots){
    report.total++;
    const result=recommend(snap.rows,{prompt});
    const fixed=snap.rows.find(r=>r.model==='GPT-5 (high)' && r.tokens===result.tokens);
    if(fixed) report.referencePresent++;
    const selected=result.matches[0];
    if(!selected) continue;
    report.served++;
    if(!fixed) continue;
    report.paired++;
    report.baselineThresholdOK+=Number.isFinite(fixed[task])&&fixed[task]>=result.threshold?1:0;
    for(const key of ['actualWh','actualMl']){
      report[key].router+=selected[key];report[key].fixed+=fixed[key];
    }
  }
}
fs.writeFileSync('results/routage.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,classification:report.classification.filter(r=>!r.ok)},null,2));
