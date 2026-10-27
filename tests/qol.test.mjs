import test from 'node:test';
import assert from 'node:assert/strict';
import {safePreferences,rowsToCSV,sampleLabel,summaryText} from '../public/qol.mjs';
import {summarize,importGameLogs} from '../public/analytics.mjs';
test('preference loading accepts valid selections and rejects unsafe values',()=>{
 assert.equal(safePreferences({sport:'NFL',mode:'player',teamCode:'CHI',entity:'Example',stat:'receptions',target:5.5,direction:'under',window:'20',market:'player_receptions'}).window,'20');
 const bad=safePreferences({sport:'FAKE',mode:'unknown',window:'script',target:-1,teamCode:'<script>',stat:'a!'});
 assert.deepEqual([bad.sport,bad.mode,bad.window,bad.target,bad.teamCode,bad.stat],['NBA','team','10',24.5,'CHI','points']);
 assert.equal(safePreferences({sport:'NHL',window:'40'}).window,'40');
 assert.equal(safePreferences(null),null);
});
test('export game-log CSV round-trips valid rows',()=>{
 const rows=[{sport:'NBA',type:'player',name:'Example, Jr.',team:'CHI',opponent:'BOS',date:'2026-10-20',stat:'rebounds_assists',value:13},{sport:'NFL',type:'team',name:'Washington Commanders',team:'WAS',opponent:'DAL',date:'2026-10-20',stat:'points',value:28}];
 assert.deepEqual(importGameLogs(rowsToCSV(rows)),rows);
});
test('export escapes formulas from text cells',()=>{
 const csv=rowsToCSV([{sport:'NBA',type:'player',name:'=2+2',team:'CHI',opponent:'BOS',date:'2026-10-20',stat:'points',value:5}]);
 assert.match(csv,/\'=2\+2/);
});
test('summary labels sample size and never misrepresents demo probability',()=>{
 assert.equal(sampleLabel(0),'NO DECIDED GAMES');assert.equal(sampleLabel(4),'VERY SMALL SAMPLE');assert.equal(sampleLabel(8),'SMALL SAMPLE');
 const summary=summarize([{value:26},{value:21}],24.5,'over');
 const txt=summaryText({sport:'NBA',mode:'player',entity:'Example',stat:'Points',target:24.5,direction:'over',window:'5',summary,isDemo:true});
 assert.match(txt,/DEMO — FICTIONAL DATA/);assert.match(txt,/1\/2 \(50.0%\)/);assert.match(txt,/Do not use for bets/);
});
