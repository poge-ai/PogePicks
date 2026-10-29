/** Saved reading preference uses rem-based type without scaling chart labels down. */
export const READING_KEY='pogepicks_reading_v112';
export function readingSize(value){return value==='large'?'large':'comfortable';}
export function initReading(){const select=document.getElementById('reading-size');let value='comfortable';try{value=readingSize(localStorage.getItem(READING_KEY));}catch{}
 const apply=()=>{document.documentElement.dataset.reading=value;select.value=value;window.dispatchEvent(new Event('pogepicks:readingchange'));};apply();select.addEventListener('change',()=>{value=readingSize(select.value);apply();try{localStorage.setItem(READING_KEY,value);}catch{}});
}
