/** Labels real data coverage without equating freshness of HTTP fetch with game recency. */
export function dataFreshness({latestGame,retrievedAt,stale=false,now=Date.now(),sport}={}){
 const ageHours=Number.isFinite(Date.parse(retrievedAt||''))?Math.max(0,(now-Date.parse(retrievedAt))/3600000):null;
 const gameDays=Number.isFinite(Date.parse(`${latestGame}T00:00:00Z`))?Math.max(0,(now-Date.parse(`${latestGame}T00:00:00Z`))/86400000):null;
 const ageState=stale?'cached-offline':ageHours===null?'unknown':ageHours>24?'old-fetch':ageHours>1?'cached':'recent-fetch';
 // A multi-day gap isn't automatically an error in NFL weekly play or off-season.
 const warning=gameDays!==null&&gameDays>(sport==='NFL'?10:4)?`Latest recorded game was ${Math.floor(gameDays)} days ago. Check the league calendar, offseason and player availability.`:null;
 return {state:ageState,fetchedHoursAgo:ageHours,latestGame:latestGame||null,gameDaysAgo:gameDays,warning};
}
