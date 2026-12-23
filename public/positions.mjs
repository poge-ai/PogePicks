/** NBA position labels shared by the server (defense rankings) and the browser (matchup ladder). */
export const POSITION_BUCKETS=['PG','SG','SF','PF','C','G','F'];
export const BUCKET_LABELS={PG:'Point guards',SG:'Shooting guards',SF:'Small forwards',PF:'Power forwards',C:'Centers',G:'All guards (PG, SG, G)',F:'All forwards (SF, PF, F)'};
export const BUCKET_MEMBERS={PG:['PG'],SG:['SG'],SF:['SF'],PF:['PF'],C:['C'],G:['PG','SG','G'],F:['SF','PF','F']};
export const RAW_LABELS=['PG','SG','SF','PF','C','G','F'];

/** ESPN's listed position as one of PG SG SF PF C G F, or null. A combined label such as "G-F" uses its first (primary) part. */
export function positionLabel(value){
  const text=String(value??'').trim().toUpperCase();
  if(!/^[A-Z]{1,2}(?:[-/][A-Z]{1,2})?$/.test(text))return null;
  const first=text.split(/[-/]/)[0];
  return RAW_LABELS.includes(first)?first:null;
}
