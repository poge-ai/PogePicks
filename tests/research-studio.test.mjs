import test from 'node:test';
import assert from 'node:assert/strict';
import {researchCard,cardStats,parseBoard,filterCards,writeup,researchSvg} from '../public/research-studio.mjs';
import {recentReleases,RELEASES,VERSION,CHANGES} from '../public/release.mjs';
const context={sport:'NBA',entity:'Real <Athlete>',stat:'points',statLabel:'Points',target:20,direction:'over',opponent:'BOS',source:'Imported CSV',rows:[{date:'2026-10-24',value:20,opponent:'BOS'},{date:'2026-10-23',value:25,opponent:'NYK'},{date:'2026-10-22',value:26,opponent:'BOS'},{date:'2026-10-21',value:10,opponent:'NYK'},{date:'2026-10-20',value:22,opponent:'BOS'}]};
test('research windows retain real sample sizes, pushes, H2H and a streak interrupted by a push',()=>{
 const card=researchCard(context),s=cardStats(card);assert.equal(s.l5.hits,3);assert.equal(s.l5.decided,4);assert.equal(s.l5.pushes,1);assert.equal(s.l20.count,5);assert.equal(s.h2h.hits,2);assert.equal(s.h2h.decided,2);assert.equal(s.streak,0);assert.equal(s.kind,'push');assert.deepEqual(s.results,['push','hit','hit','miss','hit']);
});
test('demo and empty records cannot become research cards; persistence is bounded and deduplicated',()=>{
 assert.throws(()=>researchCard({...context,isDemo:true}));assert.throws(()=>researchCard({...context,rows:[]}));assert.throws(()=>researchCard({...context,target:NaN}));
 const card=researchCard(context);assert.equal(parseBoard(JSON.stringify([card,card,{sport:'fake'}])).length,1);assert.deepEqual(parseBoard('{bad'),[]);
 const many=researchCard({...context,rows:Array.from({length:700},()=>context.rows[0])});assert.equal(many.rows.length,500);
});
test('board filters and write-ups describe counts, source and fixed-line history',()=>{
 const card=researchCard(context);assert.equal(filterCards([card],{search:'points',sport:'NBA',side:'over'}).length,1);assert.equal(filterCards([card],{side:'under'}).length,0);
 const note=writeup(card,['l5','h2h','bogus']);assert.match(note,/3\/4 decided hits \(75%\)/);assert.match(note,/Against BOS: 2\/2/);assert.match(note,/not a next-game forecast/);assert.match(note,/Imported CSV/);
 const svg=researchSvg(card);assert.match(svg,/Real &lt;Athlete&gt;/);assert.doesNotMatch(svg,/<Athlete>/);assert.match(svg,/image|<svg/);assert.match(svg,/1 pushes in L10 excluded/);
});
test('release panel shows current and immediately previous release across minor-version gaps',()=>{
 const releases=[{version:'1.10.0'},{version:'1.9.1'},{version:'1.9.0'},{version:'1.8.0'}];assert.deepEqual(recentReleases(releases,'1.9.0').map(r=>r.version),['1.9.0','1.8.0']);assert.equal(recentReleases(RELEASES,VERSION).length,2);assert.deepEqual([...new Set(CHANGES.map(s=>s.split(' · ')[0]))],[...recentReleases(RELEASES,VERSION).map(r=>'v'+r.version)]);
});
