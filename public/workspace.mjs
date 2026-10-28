const ROUTES={dashboard:'overview','research-board':'board',analyzer:'analysis','game-log':'analysis','team-research':'teams',research:'research',combo:'combo','combo-add':'combo',odds:'odds',compare:'saved',watchlist:'saved',settings:'settings',roadmap:'roadmap',import:'import'};
const TITLES={board:['Research board','Your saved lines, recent-game patterns and research notes in one place.'],overview:['Your research desk','Choose one task, keep your selections, and move between tools.'],analysis:['Player & team analysis','Review one line at a time with your controls and game history together.'],teams:['Team matchup research','Recent scores and head-to-head context for both teams.'],research:['Deeper research','Historical estimates, sample sizes and backtests for your current analysis.'],combo:['NBA combo builder','Combine plays, check the price arithmetic, and explore potential returns.'],odds:['Line shopping','Compare exact contracts, check quote freshness, and see the price across books.'],saved:['Saved research','Your watchlist and side-by-side analysis snapshots.'],settings:['Settings & connections','Manage appearance and optional data sources.'],import:['CSV workspace','Bring your own game logs when you need an extra source.'],roadmap:['What’s ahead','Product progress and the evidence needed for future features.']};
export function initWorkspace(){
  const pages=[...document.querySelectorAll('[data-workspace]')];
  let active='';
  function go(target='dashboard',{history=true,focus=true}={}){
    if(!Object.hasOwn(ROUTES,target))target='dashboard';
    active=ROUTES[target];
    for(const page of pages)page.hidden=!page.dataset.workspace.split(' ').includes(active);
    const [title,description]=TITLES[active];
    document.getElementById('workspace-title').textContent=title;
    document.getElementById('workspace-description').textContent=description;
    document.body.dataset.activeWorkspace=active;
    document.querySelectorAll('.side-nav a[href^="#"]').forEach(link=>{
      const selected=ROUTES[link.hash.slice(1)]===active;
      link.classList.toggle('active',selected);
      if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    const jump=document.getElementById('jump-section');jump.value=target==='combo-add'?'combo':target;
    if(history&&location.hash!=='#'+target)window.history.pushState(null,'','#'+target);
    if(focus)document.getElementById('workspace-title').focus({preventScroll:true});
    if(focus){const el=['game-log','watchlist','combo-add'].includes(target)?document.getElementById(target):document.getElementById('workspace-title');el.scrollIntoView({behavior:'instant',block:'start'});if(target==='combo-add')document.getElementById('combo-participant').focus({preventScroll:true});}
    document.dispatchEvent(new CustomEvent('pogepicks:workspacechange',{detail:{page:active}}));
  }
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[href^="#"]');
    if(!anchor||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const target=anchor.hash.slice(1);
    if(!Object.hasOwn(ROUTES,target))return;
    event.preventDefault();go(target);
  });
  document.getElementById('jump-section').addEventListener('change',event=>go(event.target.value));
  const restore=()=>go(location.hash.slice(1),{history:false,focus:false});
  window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);
  restore();
  return {go,get active(){return active;}};
}
