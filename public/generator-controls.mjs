/** Explicit scan choices. Controls never request prices by themselves. */
export function installGeneratorControls({root,$}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;},id=(node,name)=>{node.id=root.id+'-'+name;return node;};
 const details=el('details');details.className='generator-player-settings';details.append(el('summary','Choose players & odds range (optional)'));
 const note=id(el('p','Any matched player · any offered odds. Select up to eight players, or leave the selection empty to scan available players.'),'player-note');note.className='helper-text';
 const load=id(el('button','Load players for this matchup'),'load-players');load.type='button';load.className='action-btn outline';
 const playerLabel=el('label','Players to scan'),players=id(el('select'),'players');players.multiple=true;players.size=6;players.setAttribute('aria-describedby',note.id);playerLabel.append(players);
 const reset=id(el('button','Clear player selection'),'clear-players');reset.type='button';reset.className='action-btn outline';
 const updateSelection=()=>{const count=players.selectedOptions.length;players.setAttribute('aria-invalid',String(count>8));note.textContent=count>8?`${count} players selected. Remove ${count-8} to scan at most eight.`:count?`${count} of 8 players selected. Only these players will be scanned.`:'Any matched player · any offered odds. Load players to select up to eight.';};players.addEventListener('change',updateSelection);note.setAttribute('role','status');
 const grid=el('div');grid.className='generator-form-grid';
 for(const [key,label,placeholder] of [['min-odds','Minimum odds','e.g. -150'],['max-odds','Maximum odds','e.g. +200']]){const wrap=el('label',label),input=id(el('input'),key);input.type='number';input.step='any';input.placeholder=placeholder;wrap.append(input);grid.append(wrap);}
 const help=el('p','Odds are ordered by payout: -150 is below -110, then +100 and +200. The scan, shortlist and assessed lines all respect this range. These are offered prices, not new odds created by the model.');help.className='helper-text';
 details.append(note,load,playerLabel,reset,grid,help);$('generator-market').closest('section').append(details);
 const profileLabel=el('label');profileLabel.className='tools-check';const profile=id(el('input'),'use-profile');profile.type='checkbox';profile.checked=true;profileLabel.append(profile,document.createTextNode('Apply active profile’s site restrictions'));$('generator-profile-note').before(profileLabel);
 const mode=el('label');mode.className='tools-check';const unpriced=id(el('input'),'unpriced');unpriced.type='checkbox';mode.append(unpriced,document.createTextNode('Research this target without a price'));$('generator-manual-form').querySelector('.generator-form-grid').before(mode);
 const price=$('generator-price'),fee=$('generator-manual-fee');
 const syncPrice=()=>{for(const input of [price,fee])input.closest('label').hidden=unpriced.checked;price.required=!unpriced.checked;};unpriced.addEventListener('change',syncPrice);syncPrice();
 return {details,players,load,reset,note,profile,unpriced,updateSelection,clearPlayers(){players.replaceChildren();updateSelection();},values(){return {players:[...players.selectedOptions].map(o=>o.value),minOdds:$(root.id+'-min-odds').value.trim()===''?null:Number($(root.id+'-min-odds').value),maxOdds:$(root.id+'-max-odds').value.trim()===''?null:Number($(root.id+'-max-odds').value),useProfile:profile.checked};},syncPrice};
}
