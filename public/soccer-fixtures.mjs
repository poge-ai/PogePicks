/** Day-list and result helpers; past fixtures never become new pregame estimates. */
import {dayKey} from './game-picker.mjs';
export const soccerUpcoming=(matches,now=Date.now())=>matches.filter(m=>m.status==='scheduled'&&Date.parse(m.startsAt)>now);
export function soccerResearchable(matches,{includeInProgress=false,now=Date.now()}={}){
 return matches.filter(m=>m.status==='scheduled'&&Date.parse(m.startsAt)>now||includeInProgress&&m.status==='in_progress'&&Date.parse(m.startsAt)<=now&&Date.parse(m.startsAt)>now-86400000);
}
export function soccerListingWindow(matches,{now=Date.now(),days=7,timeZone='UTC',includeToday=false,includeInProgress=false}={}){
 const today=dayKey(now,timeZone),upper=now+days*86400000;
 return matches.filter(m=>Date.parse(m.startsAt)<=upper&&(includeInProgress&&m.status==='in_progress'&&Date.parse(m.startsAt)>now-86400000&&Date.parse(m.startsAt)<=now||(includeToday?dayKey(m.startsAt,timeZone)>=today:m.status==='scheduled'&&Date.parse(m.startsAt)>now))).map(m=>m.status==='scheduled'&&Date.parse(m.startsAt)<=now?{...m,status:'awaiting_update',observedScore:null}:m);
}
export function sameSoccerFixture(a,b){return !!a&&!!b&&a.id===b.id&&a.league===b.league&&a.home?.id===b.home?.id&&a.away?.id===b.away?.id&&a.startsAt===b.startsAt;}
export function soccerGoalOutcome(report,match){
 if(!sameSoccerFixture(report.event,match)||match.status!=='final'||!Number.isFinite(Date.parse(report.generatedAt))||!Number.isFinite(Date.parse(match.startsAt))||Date.parse(report.generatedAt)>=Date.parse(match.startsAt))return null;
 const score=report.period==='HT'?match.halfTime:match.fullTime;
 if(!score||!['over','under'].includes(report.side)||!['FT','HT'].includes(report.period)||!Number.isFinite(report.line)||![score.home,score.away].every(n=>Number.isInteger(n)&&n>=0&&n<=30))return null;
 const total=score.home+score.away,kind=total===report.line?'push':(report.side==='over'?total>report.line:total<report.line)?'hit':'miss';
 return {kind,total,score,label:kind==='push'?'Historical target push':kind==='hit'?'Historical target hit':'Historical target missed',note:'Recorded-score comparison; sportsbook settlement is unverified.'};
}
