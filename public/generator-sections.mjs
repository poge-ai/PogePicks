/** Reuse one generator layout for MLB/NHL; keep sport-specific state and IDs separate. */
export function prepareGeneratorSections(){
 const original=document.getElementById('generator');
 for(const [league,prefix] of [['MLB','baseball'],['NHL','hockey']]){const section=original.cloneNode(true),rename=id=>id.startsWith('generator')?prefix+id.slice(9):id.startsWith('line-')?prefix+'-'+id:id;section.id=prefix;section.dataset.workspace=prefix;section.hidden=true;
  for(const node of section.querySelectorAll('*')){if(node.id)node.id=rename(node.id);for(const attr of ['for','aria-labelledby','aria-describedby','aria-controls'])if(node.hasAttribute(attr))node.setAttribute(attr,node.getAttribute(attr).split(' ').map(rename).join(' '));}
  const walker=document.createTreeWalker(section,NodeFilter.SHOW_TEXT);while(walker.nextNode())walker.currentNode.textContent=walker.currentNode.textContent.replace(/\bNBA\b/g,league);
  section.querySelector('.generator-notice p').textContent=league==='MLB'?'Compare exact prices with recorded batting or pitching appearances. Starting lineup, future plate appearances, pitcher role and weather are unverified. Estimates remain experimental.':'Compare exact prices with recorded skater or goalie appearances. Future lineup, starting goalie and ice time are unverified. Estimates remain experimental.';
  section.querySelector('.generator-empty-note').textContent=league==='MLB'?'Batter research uses 10/20 available games; pitcher research uses 8/16 appearances. Full-game stats include extra innings. Confirm starts, lineup, shortened-game and book rules. Historical testing and modeled return do not establish future accuracy or profit.':'Research uses recent 20/longer 40 recorded appearances. Player stats include overtime and exclude shootout attempts. Starting goalie, lineup and next-game ice time remain unverified. Historical testing does not establish future accuracy or profit.';
  const page=document.createElement('div');page.className='workspace-page';page.dataset.workspace=prefix;page.hidden=true;page.append(section);original.parentElement.after(page);
 }
 const picker=document.createElement('nav');picker.className='generator-sport-picker';picker.dataset.workspace='generator baseball hockey';picker.setAttribute('aria-label','Player pick sport');
 for(const [route,label] of [['generator','NBA'],['baseball','MLB'],['hockey','NHL']]){const a=document.createElement('a');a.href='#'+route;a.textContent=label;picker.append(a);}original.parentElement.before(picker);
}
