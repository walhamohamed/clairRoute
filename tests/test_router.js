'use strict';
const assert=require('node:assert/strict');
const {classify,recommend,rank}=require('../web/router.js');
require('../web/catalog.js');
for(const [prompt,task,level] of require('./scenarios.json')){
  const res=classify(prompt);assert.equal(res.task,task,prompt);assert.equal(res.level??null,level,prompt);
}
const rows=CATALOG.rows;
const req={prompt:'Code une fonction Python',water:30};
const rec=recommend(rows,req);
assert.ok(rec.matches.length);
for(const item of rec.matches)assert.ok(item.code>=rec.threshold && item.ml<=rec.water);
assert.equal(rec.matches[0].wh,Math.min(...rec.matches.map(r=>r.wh)));
assert.equal(recommend(rows,{...req,water:0}).matches.length,0);
assert.equal(recommend(rows,{...req,tokens:2000}).matches.length,0);
assert.equal(recommend(rows,{prompt:'Génère une vidéo'}).matches.length,0);
assert.equal(recommend(rows,{prompt:'Bonjour',task:'math'}).task,'math');
assert.throws(()=>recommend(rows,{prompt:''}));
assert.throws(()=>recommend(rows,{...req,water:-1}));
assert.equal(rank([{tokens:300,code:null,wh:0,ml:0}],{task:'code',tokens:300,threshold:0,water:30}).matches.length,0);
console.log('Tests du routeur réussis.');
const mock=[
  {model:'Sobre en énergie',tokens:300,code:70,wh:1,ml:80},
  {model:'Compromis',tokens:300,code:70,wh:4,ml:35},
  {model:'Sobre en eau',tokens:300,code:70,wh:12,ml:20},
  {model:'Score insuffisant',tokens:300,code:10,wh:0,ml:0}
];
const inputs={prompt:'Code une fonction Python'};
assert.equal(recommend(mock,inputs).matches[0].model,'Compromis');
assert.equal(recommend(mock.map(r=>({...r,ml:r.ml/1000})),inputs).matches[0].model,'Compromis');
assert.equal(recommend(mock,{...inputs,water:30}).matches[0].model,'Sobre en eau');
assert.equal(recommend(mock.map(r=>({...r,ml:0})),inputs).matches[0].model,'Sobre en énergie');
assert.equal(recommend(mock.map(r=>({...r,ml:NaN})),inputs).matches.length,0);
const {compareQuality}=require('../web/router.js');
const ref={wh:2,ml:4};
assert.equal(compareQuality(ref,ref,true),'sobriety');
assert.equal(compareQuality({wh:1,ml:2},ref,true),'sobriety');
assert.equal(compareQuality({wh:3,ml:4},ref,true),'high');
assert.equal(compareQuality({wh:1,ml:6},ref,true),'tradeoff');
assert.equal(compareQuality(ref,ref,false),'quality');
assert.equal(compareQuality(undefined,ref,true),'unknown');
assert.equal(compareQuality(ref,undefined,true),'unknown');
