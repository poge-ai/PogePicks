import test from 'node:test';import assert from 'node:assert/strict';
import {teamsInLabel,injuryFor,scoreLine,rankBoard,SIM_WEIGHT} from '../public/pick-board.mjs';
import {createLabData} from '../public/lab-data.mjs';
import {impliedProbability} from '../public/research.mjs';

const cand=(o={})=>({key:'k'+(o.name||'a'),participant:o.name||'A Player',price:o.price??110,implied:impliedProbability(o.price??110),fair:o.fair??0.5,...o});
const sim=(p,games=25)=>({available:true,pDecided:p,games});

test('teams are read from an event label, in order',()=>{
  assert.deepEqual(teamsInLabel('Charlotte Hornets @ New York Knicks'),['CHA','NYK']);
  assert.deepEqual(teamsInLabel('Los Angeles Lakers vs Golden State Warriors'),['LAL','GSW']);
  assert.deepEqual(teamsInLabel('Something else'),[]);assert.deepEqual(teamsInLabel(''),[]);
});

test('blending mixes books and simulator evenly, and falls back to books alone',()=>{
  const c=cand({fair:0.5}),both=scoreLine(c,{sim:sim(0.6)});
  assert.ok(Math.abs(both.blended-(SIM_WEIGHT*0.6+(1-SIM_WEIGHT)*0.5))<1e-12);assert.equal(both.basis,'books + simulator');
  assert.ok(Math.abs(both.edge-(both.blended-c.implied))<1e-12);
  assert.equal(scoreLine(c).blended,0.5);assert.equal(scoreLine(c).basis,'books only');
  const thin=scoreLine(c,{sim:sim(0.9,8)});assert.equal(thin.blended,0.5);assert.match(thin.flags.join(),/Thin history/);
  assert.match(scoreLine(c,{sim:{available:false}}).flags.join(),/No simulator/);
});

test('a recent change in minutes is flagged on the board',()=>{
  const r=scoreLine(cand(),{sim:{...sim(0.5),minutes:{flag:'down',recent:22,average:32}}});assert.match(r.flags.join(),/Minutes trending down/);
  assert.doesNotMatch(scoreLine(cand(),{sim:{...sim(0.5),minutes:{flag:null}}}).flags.join(),/Minutes/);
});

test('strong disagreement is flagged and never trusted blindly',()=>{
  const r=scoreLine(cand({fair:0.45}),{sim:sim(0.75)});
  assert.match(r.flags.join(),/disagree strongly/);assert.ok(r.blended<0.65,'the simulator cannot dominate');
});

test('injuries: Out is excluded, uncertain statuses are flagged and ranked lower',()=>{
  const injuries={teams:[{code:'NYK',players:[{name:'Jalen Brunson',status:'Out',detail:'Ankle'},{name:'Josh Hart',status:'Day-To-Day',detail:'Knee'},{name:'OG Anunoby',status:'Doubtful'}]}]};
  assert.equal(injuryFor(injuries,['CHA','NYK'],'Jalen Brunson').status,'Out');assert.equal(injuryFor(injuries,['CHA'],'Jalen Brunson'),null);assert.equal(injuryFor(null,['NYK'],'x'),null);
  const out=scoreLine(cand({name:'Jalen Brunson'}),{injury:injuryFor(injuries,['NYK'],'Jalen Brunson')});assert.equal(out.excluded,true);
  const base=scoreLine(cand({name:'Healthy',fair:0.55})),dtd=scoreLine(cand({name:'Josh Hart',fair:0.55}),{injury:injuryFor(injuries,['NYK'],'Josh Hart')}),doubt=scoreLine(cand({name:'OG Anunoby',fair:0.55}),{injury:injuryFor(injuries,['NYK'],'OG Anunoby')});
  assert.ok(base.score>dtd.score&&dtd.score>doubt.score);assert.match(dtd.flags.join(),/Day-To-Day \(Knee\)/);
  assert.deepEqual(rankBoard([out,doubt,base,dtd]).map(r=>r.participant),['Healthy','Josh Hart','OG Anunoby']);
});

test('lab data caches, limits concurrency and does not cache failures',async()=>{
  let calls=0,active=0,peak=0,fail=true;
  const fetchImpl=async url=>{calls++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,5));active--;
    if(url.includes('/api/roster'))return Response.json({players:[{id:'1',name:'A'}]});
    if(url.includes('/api/nba/injuries')){return fail?new Response('{"error":"down"}',{status:502}):Response.json({teams:[]});}
    return Response.json({rows:[{stat:'points',value:1,date:'2026-12-01'}]});};
  const data=createLabData({fetchImpl,concurrency:2});
  await Promise.all(['BOS','NYK','CHA','MIA','DAL'].map(t=>data.roster(t)));assert.ok(peak<=2,`peak ${peak}`);
  await data.roster('BOS');assert.equal(calls,5,'cached');
  await assert.rejects(()=>data.injuries(),/down/);fail=false;assert.deepEqual((await data.injuries()).teams,[]);
  assert.equal((await data.logs({id:'9',name:'X',team:'BOS'})).length,1);
});
