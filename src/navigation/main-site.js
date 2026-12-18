export const PUBLIC_MAIN_SITE = 'https://www.wise-invest.org';

// The two local acceptance servers share the same Wise Invest instance.
// Node prerendering and public deployments must always produce public URLs.
export function mainSiteOrigin(location = globalThis.location) {
  if (location && ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
    && ['5555','5556'].includes(location.port)) return 'http://127.0.0.1:3002';
  return PUBLIC_MAIN_SITE;
}
