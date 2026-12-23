const ROUTES={baseball:'baseball',hockey:'hockey',football:'football',soccer:'soccer','getting-started':'help',generator:'generator',tools:'tools',dashboard:'overview','research-board':'board',analyzer:'analysis','game-log':'analysis','team-research':'teams',research:'research',combo:'combo','combo-add':'combo',odds:'odds',edge:'edge',lab:'lab',games:'games',compare:'saved',watchlist:'saved',settings:'settings',roadmap:'roadmap',import:'import'};
const TITLES={baseball:['MLB Pick Generator','Recorded batter/pitcher history, exact lines and explicit price assumptions.'],hockey:['NHL Pick Generator','Recorded skater/goalie history, exact lines and source-aware research.'],football:['NFL Football','Verified NFL history and experimental line research with an 8/16-game evidence model.'],soccer:['Soccer Over/Under','Match goals, recorded half-time results and source-backed team research.'],help:['Getting started','Three short paths from a question to evidence.'],generator:['NBA Pick Generator','Compare exact NBA lines with historical evidence, experimental estimates and current prices.'],tools:['Research tools','Book preferences, reviewed settlement rules, price alerts, history and paper execution.'],board:['Research board','Your saved lines, recent-game patterns and research notes in one place.'],overview:['Your research desk','Choose one task, keep your selections, and move between tools.'],analysis:['Player & team analysis','Review one line at a time with your controls and game history together.'],teams:['Team matchup research','Recent scores and head-to-head context for both teams.'],research:['Deeper research','Historical estimates, sample sizes and backtests for your current analysis.'],combo:['NBA combo builder','Combine plays, check the price arithmetic, and explore potential returns.'],games:['NBA games & injuries','Scores, full box scores and the injury report for each game.'],lab:['Pick lab','Daily board, player simulator, pick tracker and accuracy scorecard.'],edge:['+EV, arbitrage & cheat sheets','Price edges and two-way arbitrage found in the odds you have loaded.'],odds:['Line shopping','Compare exact contracts, check quote freshness, and see the price across books.'],saved:['Saved research','Your watchlist and side-by-side analysis snapshots.'],settings:['Settings & connections','Manage appearance and optional data sources.'],import:['CSV workspace','Bring your own game logs when you need an extra source.'],roadmap:['What’s ahead','Product progress and the evidence needed for future features.']};
export function initWorkspace(){
  const pages=[...document.querySelectorAll('[data-workspace]')];
  let active='';
  const menu=document.getElementById('mobile-nav'),toggle=document.getElementById('mobile-menu-toggle'),more=document.getElementById('mobile-more'),toggles=[toggle,more].filter(Boolean);
  let menuTrigger=toggle;
  function closeMenu(restoreFocus=false){menu.hidden=true;for(const button of toggles)button.setAttribute('aria-expanded','false');if(restoreFocus)menuTrigger.focus();}
  for(const button of toggles)button.addEventListener('click',()=>{menuTrigger=button;menu.hidden=!menu.hidden;for(const control of toggles)control.setAttribute('aria-expanded',String(!menu.hidden));});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();closeMenu(true);}});
  document.addEventListener('click',event=>{if(!menu.hidden&&!menu.contains(event.target)&&!toggles.some(button=>button.contains(event.target)))closeMenu();if(event.target.closest('[data-show-release]'))closeMenu();});
  window.matchMedia('(min-width:1051px)').addEventListener('change',event=>{if(event.matches)closeMenu();});
  function go(target='dashboard',{history=true,focus=true}={}){
    if(!Object.hasOwn(ROUTES,target))target='dashboard';
    active=ROUTES[target];
    closeMenu();
    for(const page of pages)page.hidden=!page.dataset.workspace.split(' ').includes(active);
    const [title,description]=TITLES[active];
    document.getElementById('workspace-title').textContent=title;
    document.getElementById('workspace-description').textContent=description;
    document.body.dataset.activeWorkspace=active;
    window.dispatchEvent(new CustomEvent('pogepicks:workspace',{detail:{workspace:active}}));
    document.getElementById('workspace-crumb').textContent=title;
    document.querySelectorAll('.side-nav a[href^="#"],.mobile-nav a[href^="#"],.mobile-tabs a[href^="#"],.research-shortcuts a[href^="#"],.generator-sport-picker a[href^="#"]').forEach(link=>{
      const selected=ROUTES[link.hash.slice(1)]===active||!link.closest('.generator-sport-picker')&&link.hash==='#generator'&&['baseball','hockey'].includes(active);
      link.classList.toggle('active',selected);
      if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    const jump=document.getElementById('jump-section');jump.value=target==='combo-add'?'combo':target;
    try{if(['generator','baseball','hockey','football','soccer','odds','analysis','teams'].includes(active))localStorage.setItem('pogepicks_last_workspace_v1',target);const previous=localStorage.getItem('pogepicks_last_workspace_v1'),resume=document.getElementById('resume-workspace');if(resume&&previous&&Object.hasOwn(ROUTES,previous)&&TITLES[ROUTES[previous]]){resume.hidden=false;resume.href='#'+previous;resume.textContent='Continue '+TITLES[ROUTES[previous]][0]+' →';}}catch{}
    if(history&&location.hash!=='#'+target)window.history.pushState(null,'','#'+target);
    if(focus)document.getElementById('workspace-title').focus({preventScroll:true});
    if(focus){if(['game-log','watchlist','combo-add'].includes(target))document.getElementById(target).scrollIntoView({behavior:'instant',block:'start'});else window.scrollTo({top:0,left:0,behavior:'instant'});if(target==='combo-add')document.getElementById('combo-participant').focus({preventScroll:true});}
    document.dispatchEvent(new CustomEvent('pogepicks:workspacechange',{detail:{page:active}}));
  }
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[href^="#"]');
    if(!anchor||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const target=anchor.hash.slice(1);
    if(!Object.hasOwn(ROUTES,target))return;
    event.preventDefault();go(target);
    if(anchor.dataset.helpAction==='moneylines'){const market=document.getElementById('market-select');market.value='h2h';market.dispatchEvent(new Event('change',{bubbles:true}));market.focus({preventScroll:true});market.scrollIntoView({block:'center',behavior:'instant'});}
    if(anchor.dataset.helpAction==='connect'){const input=document.getElementById('api-key-input');for(let node=input?.parentElement;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;input?.scrollIntoView({block:'center',behavior:'instant'});input?.focus({preventScroll:true});}
  });
  document.getElementById('jump-section').addEventListener('change',event=>go(event.target.value));
  const restore=()=>go(location.hash.slice(1),{history:false,focus:false});
  window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);
  restore();
  return {go,get active(){return active;}};
}
