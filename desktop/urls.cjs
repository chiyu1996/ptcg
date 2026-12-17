const APP_URL = 'pokemart://app/';

function isAppUrl(input) {
  try {
    const url = new URL(input);
    return url.protocol === 'pokemart:' && url.hostname === 'app' && !url.port && !url.username && !url.password;
  } catch { return false; }
}

function serviceUrl(input, origin) {
  if (!isAppUrl(input)) return;
  const source = new URL(input), target = new URL(origin);
  // Assign the pathname instead of resolving //host as a new network origin.
  target.pathname = source.pathname;
  target.search = source.search;
  return target.href;
}

function externalUrl(input) {
  try {
    const url = new URL(input);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return; }
}

module.exports = { APP_URL, isAppUrl, serviceUrl, externalUrl };
