const clubFormProvider=process.env.POGEPICKS_UCL_FORM_FIXTURE==='1'?(await import('./ucl-form-provider.mjs')).createClubFormProvider():null;
/* Offline fixture: mocks ESPN scoreboard, ESPN roster and The Odds API. */
const FIXTURE_TIME = new Date(Date.now()+(process.env.POGEPICKS_STARTED_FIXTURE==='1'?-3600000:2*86400000)).toISOString();
const gameStart=()=>FIXTURE_TIME;
const extraTimes=process.env.POGEPICKS_WEEK_FIXTURE==='1'?[4,6,8].map(d=>new Date(Date.now()+d*86400000).toISOString()):[];
const quoteCalls=new Map();
const scoreboard=(league)=>{
 const opponents={
  'basketball/nba':['Chicago Bulls','Boston Celtics'],
  'football/nfl':['Chicago Bears','Green Bay Packers'],
  'baseball/mlb':['Chicago Cubs','Chicago White Sox'],
  'hockey/nhl':['Chicago Blackhawks','Boston Bruins']
 };
 const [home,away]=opponents[league];
 return {events:[
  ...extraTimes.map(date=>({date,status:{type:{state:'pre',completed:false}},competitions:[{date,competitors:[{homeAway:'home',team:{displayName:home}},{homeAway:'away',team:{displayName:away}}]}]})),
  {date:gameStart(),status:{type:{state:process.env.POGEPICKS_STARTED_FIXTURE==='1'?'in':'pre',completed:false}},competitions:[{date:gameStart(),competitors:[{homeAway:'home',team:{displayName:home}},{homeAway:'away',team:{displayName:away}}]}]},
  {date:new Date(Date.now()-86400000).toISOString(),status:{type:{state:'post',completed:true}},competitions:[{competitors:[{homeAway:'home',team:{displayName:home}},{homeAway:'away',team:{displayName:away}}]}]}
 ]};
};
const soccerFixtureNow=Date.now(),soccerKickoff=new Date(soccerFixtureNow+(process.env.POGEPICKS_SOCCER_INPLAY_FIXTURE==='1'?-3600000:2*86400000)).toISOString();
const soccerClubs=[{id:'359',displayName:'Arsenal',abbreviation:'ARS'},{id:'363',displayName:'Chelsea',abbreviation:'CHE'},{id:'364',displayName:'Liverpool',abbreviation:'LIV'},{id:'368',displayName:'Everton',abbreviation:'EVE'}];
function soccerEvent({eventId='9000001',league='eng.1',startsAt=soccerKickoff,season=2026,final=false,home=soccerClubs[0],away=soccerClubs[1]}={}){const playing=!final&&process.env.POGEPICKS_SOCCER_INPLAY_FIXTURE==='1';return {id:eventId,uid:`s:600~l:${league==='uefa.champions'?2:23}~e:${eventId}`,date:startsAt,league:{slug:league},season:{year:season},status:{type:{state:final?'post':playing?'in':'pre',completed:final,name:final?'STATUS_FINAL':playing?'STATUS_IN_PROGRESS':'STATUS_SCHEDULED'}},competitions:[{date:startsAt,uid:`s:600~l:${league==='uefa.champions'?2:23}~e:${eventId}`,competitors:[{homeAway:'home',team:home,...final?{score:'1',linescores:[{period:1,value:0},{period:2,value:1}]}:{}},{homeAway:'away',team:away,...final?{score:'0',linescores:[{period:1,value:0},{period:2,value:0}]}:{}}]}]};}
function soccerFixture(target){
 if(target.hostname==='site.api.espn.com'&&target.pathname.includes('/soccer/')){
  const league=target.pathname.match(/\/soccer\/(eng\.1|uefa\.champions)\//)?.[1];if(!league)return Response.json({error:'Fixture competition unavailable'},{status:503});
  if(target.pathname.endsWith('/teams'))return Response.json({sports:[{leagues:[{id:league==='uefa.champions'?'2':'23',teams:soccerClubs.map(team=>({team}))}]}]});
  if(target.pathname.endsWith('/scoreboard'))return Response.json({events:target.searchParams.get('dates')===soccerKickoff.slice(0,10).replaceAll('-','')?[soccerEvent({league,eventId:league==='uefa.champions'?'9000101':'9000001'}),...(process.env.POGEPICKS_MULTI_FIXTURE==='1'?[soccerEvent({league,eventId:'9000002',startsAt:new Date(Date.parse(soccerKickoff)+3600000).toISOString()})]:[])]:[]});
  const roster=target.pathname.match(/\/teams\/(\d+)\/roster$/);if(roster)return Response.json({team:{id:roster[1]},athletes:[{id:'7001',displayName:'Recorded Striker'},{id:'7002',displayName:'Recorded Midfielder'}]});
  if(target.pathname.endsWith('/summary')){const gameId=target.searchParams.get('event'),season=Number(gameId.slice(0,4)),i=Number(gameId.slice(4)),date=new Date(soccerFixtureNow-((2026-season)*365+(i+1)*3)*86400000).toISOString(),home=i%2?soccerClubs[1]:soccerClubs[0],away=i%2?soccerClubs[0]:soccerClubs[1];return Response.json({header:{id:gameId,competitions:[{date,status:{period:2,type:{completed:true}},competitors:[{homeAway:'home',team:home},{homeAway:'away',team:away}]}]},boxscore:{players:[home,away].map(team=>({team,statistics:[{keys:['minutesPlayed','totalShots','shotsOnTarget','goals','assists'],athletes:[{athlete:{id:'7001'},stats:['90','4','2','1','0']},{athlete:{id:'7002'},stats:['85','1','0','0','1']}]}]}))}});}
  const match=target.pathname.match(/\/teams\/(\d+)\/schedule$/);if(match){const season=Number(target.searchParams.get('season')),club=soccerClubs.find(t=>t.id===match[1]);if(!club)return Response.json({events:[]});const yearsAgo=2026-season,events=Array.from({length:24},(_,i)=>soccerEvent({league,eventId:String(season*10000+i),startsAt:new Date(soccerFixtureNow-(yearsAgo*365+(i+1)*3)*86400000).toISOString(),season,final:true,home:i%2?soccerClubs[1]:soccerClubs[0],away:i%2?soccerClubs[0]:soccerClubs[1]}));for(const e of events)for(const c of e.competitions[0].competitors)c.statistics=[{name:'totalShots',displayValue:'12'},{name:'shotsOnTarget',displayValue:'4'}];return Response.json({team:{id:club.id},season:{year:season},events:events.filter(e=>e.competitions[0].competitors.some(c=>c.team.id===club.id))});}
 }
 if(target.hostname==='api.the-odds-api.com'&&/\/sports\/(soccer_epl|soccer_uefa_champs_league)\//.test(target.pathname)){
  if(target.pathname.endsWith('/events'))return Response.json([{id:'soccerevent123456',home_team:'Arsenal',away_team:'Chelsea',commence_time:soccerKickoff}]);
  if(target.pathname.endsWith('/odds')){const inplay=process.env.POGEPICKS_SOCCER_INPLAY_FIXTURE==='1',count=(quoteCalls.get('soccer-live')||0)+1;quoteCalls.set('soccer-live',count);const line=inplay?Math.min(9.5,1.5+count):2.5;const keys=target.searchParams.get('bookmakers')?.split(',')||['book1','book2'];return Response.json({id:'soccerevent123456',sport_key:target.pathname.includes('soccer_uefa_champs_league')?'soccer_uefa_champs_league':'soccer_epl',home_team:'Arsenal',away_team:'Chelsea',commence_time:soccerKickoff,bookmakers:keys.map(key=>({key,title:key==='polymarket'?'Polymarket':key==='book1'?'Example Book':'Second Book',last_update:new Date().toISOString(),markets:[{key:'totals',outcomes:[{name:'Over',point:line,price:-105},{name:'Under',point:line,price:-110}]}]}))});}
 }
 return null;
}
function nflverseFixture(target){
 if(target.hostname==='github.com'&&target.pathname.endsWith('/players/players.csv'))return new Response('gsis_id,espn_id,display_name\n00-0000001,123456,Example Athlete\n00-0000002,654321,Second Athlete\n');
 const file=target.pathname.match(/stats_player_week_(2025|2026)\.csv$/),years=file?[Number(file[1])]:[2026,2025],records=years.flatMap(year=>Array.from({length:year===2026?8:18},(_,i)=>({year,week:(year===2026?8:18)-i,date:new Date(Date.UTC(2026,year===2026?9:0,(year===2026?27:6)-i*7)).toISOString().slice(0,10),id:`${year}_${(year===2026?8:18)-i}_GB_CHI`})));
 if(target.hostname==='github.com'&&file)return new Response('player_id,player_display_name,season,week,season_type,game_id,team,opponent_team,passing_yards,passing_tds,rushing_yards,receptions,receiving_yards,attempts,carries,targets\n'+records.flatMap(g=>['00-0000001','00-0000002'].map((id,i)=>`${id},${i?'Second':'Example'} Athlete,${g.year},${g.week},REG,${g.id},CHI,GB,${i?310:245},2,24,0,0,30,4,0`)).join('\n'));
 if(target.hostname==='raw.githubusercontent.com'&&target.pathname==='/nflverse/nfldata/master/data/games.csv')return new Response('season,week,game_type,game_id,gameday,home_team,away_team,home_score,away_score\n'+records.map(g=>`${g.year},${g.week},REG,${g.id},${g.date},CHI,GB,24,21`).join('\n'));
 return null;
}
globalThis.fetch=async(url,options={})=>{
 const target=new URL(String(url));
 if(clubFormProvider&&target.hostname==='site.api.espn.com'&&target.pathname.includes('/soccer/'))return clubFormProvider.fetchImpl(url);
 const nfl=nflverseFixture(target);if(nfl)return nfl;
 if(target.hostname==='site.api.espn.com'&&target.pathname.includes('/soccer/'))return soccerFixture(target)||Response.json({}, {status:404});
 if(target.hostname==='www.realtimesportsapi.com'){
   const authorized=options.headers?.Authorization==='Bearer rtsp_live.abc+231==';
   if(target.pathname.endsWith('/sports'))return authorized?Response.json({success:true,data:[{slug:'football'}],meta:{rateLimit:{limit:125,remaining:124}}}):Response.json({error:'unauthorized'},{status:401});
   return Response.json({error:'not available in test fixture'},{status:404});
 }
 if(target.hostname==='site.web.api.espn.com'){
  const sport=target.pathname.includes('football/nfl')?'NFL':target.pathname.includes('baseball/mlb')?'MLB':target.pathname.includes('hockey/nhl')?'NHL':'NBA';
  const y=Number(target.searchParams.get('season')||'2027');
  const nflExtended=sport==='NFL'&&target.pathname.includes('/athletes/654321/');
  const extended=sport==='NBA'&&target.pathname.includes('/athletes/654321/');
  const countExtended=['MLB','NHL'].includes(sport)&&target.pathname.includes('/athletes/654321/');
  const dates=countExtended?Array.from({length:50},(_,i)=>new Date(Date.now()-((sport==='MLB'?y===2026:y===2027)?i+1:400+i)*86400000).toISOString().slice(0,10)):nflExtended?Array.from({length:y===2026?8:18},(_,i)=>new Date(Date.UTC(2026,y===2026?9:0,(y===2026?27:6)-i*7)).toISOString().slice(0,10)):extended?(y===2027?[1,3].map(d=>new Date(Date.now()-d*86400000).toISOString().slice(0,10)):Array.from({length:58},(_,i)=>new Date(Date.UTC(2026,3,14-i)).toISOString().slice(0,10))):y===2027?['2026-10-25','2026-10-23']:['2026-04-11','2026-04-09'];
  const events={};dates.forEach((d,i)=>{events[String(y*100+i)]={eventId:String(y*100+i),gameDate:d,opponent:{abbreviation:sport==='NFL'?(i?'GB':'DET'):sport==='MLB'?(i?'CHW':'NYM'):sport==='NHL'?(i?'BOS':'NYR'):(i?'BOS':'NYK')},atVs:i?'@':'vs',gameResult:'W'};});
  const categories={
   NBA:[{displayName:'general',labels:['MIN','FG','3PT','REB','AST','BLK','STL','TO','PTS'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['30','8-15','3-8',String(extended?7:7+i),'6','1','1','2',String(extended?31:26+i)]}))}],
   NFL:[{displayName:'passing',labels:['YDS','TD','CMP/ATT'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:[String(nflExtended?310:240+i),'2','22-30']}))},{displayName:'rushing',labels:['YDS'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['24']}))}],
   MLB:[{displayName:'batting',labels:['H','TB','RBI','PA','AB'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['2','3','1','4','4']}))},{displayName:'pitching',labels:['SO','H','IP'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['9','4','6.1']}))}],
   NHL:[{displayName:'skating',labels:['G','A','SOG','PTS','TOI'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['1','2','4','3','21:30']}))},{displayName:'goaltending',labels:['SV'],events:dates.map((d,i)=>({eventId:String(y*100+i),stats:['29']}))}]
  };
  return Response.json({events,seasonTypes:[{id:'2',categories:categories[sport]}]});
 }
 if(target.hostname==='site.api.espn.com'){
  const parts=target.pathname;
  const names={'basketball/nba':{id:'4',displayName:'Chicago Bulls',abbreviation:'CHI'},'football/nfl':{id:'3',displayName:'Chicago Bears',abbreviation:'CHI'},'baseball/mlb':{id:'16',displayName:'Chicago Cubs',abbreviation:'CHC'},'hockey/nhl':{id:'4',displayName:'Chicago Blackhawks',abbreviation:'CHI'}};
  const league=Object.keys(names).find(k=>parts.includes('/'+k+'/'));
  if(!league)return new Response('{}',{status:404});
  if(parts.endsWith('/scoreboard')){
   const date=target.searchParams.get('dates')||'';
   // Replicate the September 2026 ESPN breaking change: date *ranges* return HTTP 400.
   if(date.includes('-'))return Response.json({code:400,message:'Failed to get events endpoint.'},{status:400});
   // Exercise the supported single-day fallback for NFL specifically.
   if(league==='football/nfl'&&/^\d{6}$/.test(date))return Response.json({code:400,message:'Monthly query not accepted.'},{status:400});
   const requested=[FIXTURE_TIME,...extraTimes].some(time=>{const kickoff=time.slice(0,10).replaceAll('-','');return date.length===6?kickoff.startsWith(date):date===kickoff;});
   return Response.json(requested?scoreboard(league):{events:[]});
  }
  const opponents={'basketball/nba':'Boston Celtics','football/nfl':'Green Bay Packers','baseball/mlb':'Chicago White Sox','hockey/nhl':'Boston Bruins'};
  if(parts.endsWith('/teams'))return Response.json({sports:[{leagues:[{teams:[{team:names[league]},{team:{id:'99',displayName:opponents[league]}}]}]}]});
  if(parts.endsWith('/schedule')){
   const stage=Number(target.searchParams.get('seasontype')),season=Number(target.searchParams.get('season'));
   const own=names[league],isOpponent=parts.includes('/teams/99/');
   const current=['basketball/nba','hockey/nhl'].includes(league)?(new Date().getUTCMonth()>=8?new Date().getUTCFullYear()+1:new Date().getUTCFullYear()):league==='football/nfl'?(new Date().getUTCMonth()>=7?new Date().getUTCFullYear():new Date().getUTCFullYear()-1):new Date().getUTCFullYear();
   const events=stage===2?[0,1].map(i=>({id:`${league.replace('/','-')}-${season}-${i}`,date:new Date(Date.now()-(i+1+(current-season)*365)*86400000).toISOString(),seasonType:{type:2},competitions:[{status:{type:{state:'post',completed:true,description:'Final'}},competitors:[
    {homeAway:'home',team:own,score:{value:i?102:118}},
    {homeAway:'away',team:{id:'99',displayName:opponents[league]},score:{value:i?108:110}}
   ]}]})):[];
   // Return the current season only; prior season is a genuine empty fixture.
   return Response.json({team:{id:isOpponent?'99':own.id},season:{year:season},events:season===current?events:[]});
  }
  if(parts.endsWith('/roster'))return Response.json({athletes:[{items:parts.includes('/teams/99/')?[{id:'777777',displayName:'Opponent Guard',position:{abbreviation:'PG'}}]:[{id:'123456',displayName:'Example Athlete',position:{abbreviation:'PG'}},{id:'654321',displayName:'Second Athlete',position:{abbreviation:'SG'}}]}]});
  return new Response('{}',{status:404});
 }
 if(target.hostname!=='api.the-odds-api.com')throw Error('Unexpected external destination');
 if(target.searchParams.get('apiKey')!=='test_1234567890123456')return Response.json({message:'Bad API key'},{status:401});
 const soccer=soccerFixture(target);if(soccer)return soccer;
 const h={'Content-Type':'application/json','x-requests-remaining':'490'};
 if(target.pathname==='/v4/sports/')return new Response(JSON.stringify([{key:'basketball_nba',active:true}]),{status:200,headers:h});
 const leagueInfo={basketball_nba:['Chicago Bulls','Boston Celtics','exampleevent123456'],americanfootball_nfl:['Chicago Bears','Green Bay Packers','eventnfl12345678'],baseball_mlb:['Chicago Cubs','Chicago White Sox','eventmlb12345678'],icehockey_nhl:['Chicago Blackhawks','Boston Bruins','eventnhl12345678']};
 const eventMatch=target.pathname.match(/^\/v4\/sports\/([^/]+)\/events$/);
 if(eventMatch&&leagueInfo[eventMatch[1]]){
  const [home,away,id]=leagueInfo[eventMatch[1]];
  return Response.json([{id,home_team:home,away_team:away,commence_time:gameStart()},...extraTimes.slice(0,1).map(commence_time=>({id:"weekevent123456",home_team:home,away_team:away,commence_time})),...(eventMatch[1]==='basketball_nba'?[{id:'bogusevent123456',home_team:home,away_team:'Los Angeles Lakers',commence_time:gameStart()}]:[])],{headers:h});
 }
 const oddsMatch=target.pathname.match(/^\/v4\/sports\/([^/]+)\/events\/([^/]+)\/odds$/);
 if(oddsMatch&&leagueInfo[oddsMatch[1]]){
  const priceStart=oddsMatch[2]==='weekevent123456'?extraTimes[0]:gameStart();
  const [home,away]=leagueInfo[oddsMatch[1]],market=target.searchParams.get('markets'),key=oddsMatch[1]+':'+market;
  if(['baseball_mlb','icehockey_nhl'].includes(oddsMatch[1])){const lines=oddsMatch[1]==='baseball_mlb'?{batter_hits:.5,batter_total_bases:1.5,batter_rbis:.5,pitcher_strikeouts:5.5,pitcher_outs:17.5}:{player_shots_on_goal:2.5,player_goals:.5,player_assists:.5,player_points:1.5,player_total_saves:26.5};if(market.split(',').every(m=>Object.hasOwn(lines,m)))return Response.json({id:oddsMatch[2],sport_key:oddsMatch[1],home_team:home,away_team:away,commence_time:priceStart,bookmakers:[{key:'book1',title:'Example Book',markets:market.split(',').map(m=>({key:m,last_update:new Date().toISOString(),outcomes:['Over','Under'].map(name=>({name,description:'Second Athlete',point:lines[m],price:-110}))}))}]},{headers:h});}
  if(oddsMatch[1]==='americanfootball_nfl'&&market.includes(',')){const markets=market.split(','),stamp=new Date().toISOString(),old=new Date(Date.now()-31*60000).toISOString();return Response.json({id:oddsMatch[2],sport_key:oddsMatch[1],home_team:home,away_team:away,commence_time:priceStart,bookmakers:[{key:'book1',title:'Example Book',markets:markets.filter(m=>['player_pass_yds','player_pass_tds'].includes(m)).map(m=>({key:m,last_update:m==='player_pass_tds'?old:stamp,outcomes:[{name:'Over',description:'Second Athlete',point:m==='player_pass_tds'?1.5:239.5,price:-110},{name:'Under',description:'Second Athlete',point:m==='player_pass_tds'?1.5:239.5,price:-110}]}))}]},{headers:h});}
  if(oddsMatch[1]==='americanfootball_nfl'&&market==='player_pass_tds')return Response.json({id:oddsMatch[2],sport_key:oddsMatch[1],home_team:home,away_team:away,commence_time:priceStart,bookmakers:[{key:'book1',title:'Example Book',markets:[{key:market,last_update:new Date(Date.now()-31*60000).toISOString(),outcomes:[{name:'Over',description:'Second Athlete',point:1.5,price:-110},{name:'Under',description:'Second Athlete',point:1.5,price:-110}]}]}]},{headers:h});
  const count=(quoteCalls.get(key)||0)+1;quoteCalls.set(key,count);
  const time=new Date().toISOString(),old=new Date(Date.now()-31*60000).toISOString();
  const book=(key,title,outcomes,updated=time)=>({key,title,...updated?{last_update:updated}:{},markets:[{key:market,...updated?{last_update:updated}:{},outcomes}]});
  let books;
  if(market==='h2h')books=[
   book('book1','Example Book',[{name:home,price:count===1?-120:-130},{name:away,price:110}]),
   book('book2','Second Book',[{name:home,price:-125},{name:away,price:115}]),
   book('oldbook','Old Snapshot Book',[{name:home,price:300},{name:away,price:-400}],old),
   book('unknownbook','Unknown Time Book',[{name:home,price:500},{name:away,price:-600}],null)
  ];
  else if(market==='totals'){
   const line=oddsMatch[1]==='basketball_nba'?224.5:oddsMatch[1]==='americanfootball_nfl'?46.5:oddsMatch[1]==='baseball_mlb'?8.5:5.5;
   books=[book('book1','Example Book',[{name:'Over',point:line+(count>1?1:0),price:-110},{name:'Under',point:line+(count>1?1:0),price:-110}]),book('book2','Second Book',[{name:'Over',point:line+1,price:-110},{name:'Under',point:line+1,price:-110}])];
  }else if(market==='spreads')books=[book('book1','Example Book',[{name:home,point:-3.5,price:-110},{name:away,point:3.5,price:-110}]),book('book2','Second Book',[{name:home,point:-4.5,price:-110},{name:away,point:4.5,price:-110}])];
  else if(market==='player_points'&&oddsMatch[1]==='basketball_nba')books=['book1','book2'].map((key,i)=>book(key,i?'Second Book':'Example Book',['Example Athlete','Second Athlete',...(process.env.POGEPICKS_WEEK_FIXTURE==='1'?['Opponent Guard']:[])].flatMap(name=>[{name:'Over',description:name,point:24.5,price:i?-105:-110},{name:'Under',description:name,point:24.5,price:-110}])));
  else if(market==='player_pass_yds'&&oddsMatch[1]==='americanfootball_nfl')books=['book1','book2'].map(key=>book(key,key==='book1'?'Example Book':'Second Book',[{name:'Over',description:'Second Athlete',point:239.5,price:-110},{name:'Under',description:'Second Athlete',point:239.5,price:-110}]));
  else books=[book('book1','Example Book',[{name:'Over',description:'Example Player',point:12.5,price:-115},{name:'Under',description:'Example Player',point:12.5,price:-105}])];
  // Distinct exchange fixtures intentionally omit player props. Include unrelated books
  // to verify exact named-source filtering even when an upstream response is broad.
  if(['h2h','totals'].includes(market))for(const key of (target.searchParams.get('bookmakers')||'').split(',')){
   if(!['polymarket','polymarket_us'].includes(key))continue;
   books.push(book(key,key==='polymarket'?'Polymarket':'Polymarket US',market==='h2h'?[{name:home,price:-119},{name:away,price:109}]:[{name:'Over',point:224.5,price:-108},{name:'Under',point:224.5,price:-112}]));
  }
  return Response.json({id:oddsMatch[2],sport_key:oddsMatch[1],home_team:home,away_team:away,commence_time:priceStart,bookmakers:books},{headers:h});
 }
 return new Response('{}',{status:404});
};
