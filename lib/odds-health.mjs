/** Provider-health helpers; never include the API key in user-visible output. */
export function isConfigured(key) {
  const value = String(key || '').trim();
  return value.length > 0 && !/^(your[_ -]?(api[_ -]?)?key|paste_your_api_key_here|replace.*key|example)$/i.test(value);
}

export function healthMessage(status, providerMessage = '') {
  if (status === 401 || status === 403) return 'The Odds API rejected this key. Check that it came from the-odds-api.com and has not expired.';
  if (status === 429) return 'The provider rate limit or quota has been reached. Check your subscription and try later.';
  if (status >= 500) return 'The Odds API is temporarily unavailable. Try checking the connection again.';
  return `The provider returned HTTP ${status}. Check the API key, subscription, and provider status.`;
}

export async function verifyOddsKey(key, {fetchImpl = fetch, timeoutMs = 12000} = {}) {
  if (!isConfigured(key)) return { configured:false, verified:false, status:'missing', message:'No API key found. Add ODDS_API_KEY to .env, then restart PogePicks.' };
  const url = new URL('https://api.the-odds-api.com/v4/sports/');
  url.searchParams.set('apiKey', key.trim());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {signal:controller.signal});
    if (!response.ok) {
      return {configured:true, verified:false, status:'rejected', httpStatus:response.status, message:healthMessage(response.status)};
    }
    const sports = await response.json();
    if (!Array.isArray(sports)) return {configured:true, verified:false, status:'invalid-response', message:'Unexpected reply from The Odds API. Check the connection again.'};
    return {configured:true, verified:true, status:'connected', count:sports.length, sports:sports.map(s=>s.key).filter(Boolean), message:'Key verified with The Odds API. Player props may still be unavailable for some games or plans.', remaining:response.headers?.get?.('x-requests-remaining') ?? null};
  } catch (error) {
    return {configured:true,verified:false,status:error.name==='AbortError'?'timeout':'network-error',message:error.name==='AbortError'?'The verification request timed out. Check your internet connection and retry.':'Could not contact The Odds API. Check your internet connection and firewall.'};
  } finally {
    clearTimeout(timer);
  }
}
