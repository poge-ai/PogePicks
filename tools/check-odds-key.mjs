/** Validate a The Odds API (the-odds-api.com) v4 key without spending quota credits.
 *  Uses the /v4/sports endpoint; does not print the key or persist credentials.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = await fs.readFile(path.join(root, '.env'), 'utf8').catch(() => '');
let key = process.env.ODDS_API_KEY?.trim() || '';
for (const line of env.split(/\r?\n/)) {
  const match = /^\s*ODDS_API_KEY\s*=\s*(.*?)\s*$/.exec(line);
  if (match && !key) key = match[1].replace(/^['"]|['"]$/g, '').trim();
}
if (!key || key === 'PASTE_YOUR_API_KEY_HERE' || /your[_ -]?(api[_ -]?)?key/i.test(key)) {
  console.error('No API key found. Open the .env file beside server.js and fill in ODDS_API_KEY=...');
  process.exitCode = 1;
} else {
  const url = new URL('https://api.the-odds-api.com/v4/sports/');
  url.searchParams.set('apiKey', key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 401 || response.status === 403) {
      console.error(`Key rejected by The Odds API (HTTP ${response.status}). Check you copied the right key from the-odds-api.com.`);
      process.exitCode = 1;
    } else if (!response.ok) {
      console.error(`The Odds API returned HTTP ${response.status}. Try again or check your provider account.`);
      process.exitCode = 1;
    } else {
      const sports = await response.json();
      if (!Array.isArray(sports)) throw new Error('Unexpected sports response');
      const remaining = response.headers.get('x-requests-remaining');
      console.log('SUCCESS: The Odds API accepted your key.');
      console.log(`Available in-season sports returned: ${sports.length}`);
      if (remaining !== null) console.log(`API credits remaining: ${remaining}`);
      console.log('This free-to-query check does not prove that player props are posted for every event.');
      console.log('Next: double-click start-windows.bat, then open http://localhost:3000');
    }
  } catch (err) {
    console.error(err.name === 'AbortError' ? 'Connection timed out. Check your internet and try again.' : 'Could not contact The Odds API. Check your internet connection.');
    process.exitCode = 1;
  } finally {
    clearTimeout(timer);
  }
}
