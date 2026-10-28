/** Keep the newest release first. UI always selects current + immediately previous. Full history: CHANGELOG.md. */
export const VERSION='1.10.0';
export const RELEASES=[
 {version:'1.10.0',changes:[
  'A refreshed charcoal workspace with violet navigation, compact stat tiles, clearer spacing and responsive line-shopping cards.',
  'Research board: save actual loaded lines, search and filter your cards, compare L5 / L10 / L20 / H2H counts and inspect recent-result strips. Cards are dated snapshots, not generated picks.',
  'A six-step research checklist and editable write-ups with counted historical angles, copied text and downloadable research images.',
  'API keys now save in a private computer-account folder shared across releases. Existing keys in this release’s .env migrate automatically; saved keys never go to browser storage.',
  'Dashboard and What’s New show only this release and the immediately previous release. Full release history remains in CHANGELOG.md.'
 ]},
 {version:'1.9.1',changes:[
  'Team moneylines, game totals and spreads alongside player props, with exact-contract best-price comparison and stale-quote filtering.',
  'Synchronized same-book no-vig prices, locally observed line/price history, CSV exports and sportsbook market coverage mapping.',
  'Optional deeper team score history, six roadmap initiatives and an assessment of authorized API and paper-execution approaches.'
 ]}
];
export function recentReleases(releases,current=VERSION){const index=releases.findIndex(r=>r.version===current);return index<0?[]:releases.slice(index,index+2);}
export const CHANGES=recentReleases(RELEASES).flatMap(r=>r.changes.map(change=>`v${r.version} · ${change}`));
