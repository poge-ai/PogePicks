/** Bounded browser-only snapshots. No price requests or live probability updates. */
import {lineExpired} from './generator-filters.mjs';
const KEY='pogepicks-player-reports-v1',MAX_CHARS=2_000_000;
function valid(r){return r&&['NBA','NFL','MLB','NHL'].includes(r.league)&&Number.isFinite(Date.parse(r.generatedAt))&&r.event&&Array.isArray(r.candidates)&&r.candidates.length>0&&Array.isArray(r.shortlist)&&Array.isArray(r.warnings)&&r.budget&&r.diagnostics;}
function scenarioKey(report){return JSON.stringify([report.league,report.event.id,report.market,report.mode,...report.mode==='live'?[]:report.candidates.map(c=>[c.player?.id,c.player?.opponent,c.stat,c.line,c.side,c.quote?.price,c.value?.commission])]);}
export function readPlayerReports(storage){try{const list=JSON.parse(storage.getItem(KEY)||'[]');return Array.isArray(list)?list.filter(valid).slice(0,8):[];}catch{return [];}}
export function savePlayerReport(storage,report){
 if(!valid(report))return false;
 try{let snapshot=report;
  if(JSON.stringify(report).length>MAX_CHARS){
   const compact=c=>({...c,model:{...c.model,evidence:undefined,validation:{...c.model.validation,predictions:undefined,joint:c.model.validation.joint?{...c.model.validation.joint,predictions:undefined}:undefined}}}),candidates=report.candidates.map(compact),byId=new Map(candidates.map(c=>[c.id,c]));
   snapshot={...report,candidates,shortlist:report.shortlist.map(c=>byId.get(c.id)),leaders:(report.leaders||[]).map(c=>byId.get(c.id)),snapshotDetails:'Summary snapshot: full training records and per-game replay predictions were omitted to fit browser storage. Estimates, aggregate testing, source times and chart records are retained. Export the original scan for full evidence.'};
  }
  const previous=readPlayerReports(storage),key=scenarioKey(report),reports=[snapshot,...previous.filter(r=>scenarioKey(r)!==key)].slice(0,8);
  while(reports.length>1&&JSON.stringify(reports).length>MAX_CHARS)reports.pop();
  const json=JSON.stringify(reports);if(json.length>MAX_CHARS)return false;storage.setItem(KEY,json);return true;
 }catch{return false;}
}
export function playerReportView(report,now=Date.now()){
 const started=report.mode==='live'&&Date.parse(report.event.startsAt)<=now;
 const candidates=report.candidates.map(c=>({...c,eligible:c.eligible&&!report.restored&&!report.researchOnly&&!started&&!lineExpired(c,now)})),byId=new Map(candidates.map(c=>[c.id,c]));
 return {...report,researchOnly:started||report.researchOnly,candidates,shortlist:report.shortlist.map(c=>byId.get(c.id)).filter(c=>c?.eligible),leaders:(report.leaders||[]).map(c=>({...byId.get(c.id),researchOnly:true})).filter(c=>c.id&&(started||report.restored||!lineExpired(c,now)))};
}
