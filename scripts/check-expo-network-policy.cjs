const assert = require('node:assert/strict');
const appConfig = require('../app.config.js');

function resolvedCleartext(apiUrl, plugins = []) {
  const previous = process.env.EXPO_PUBLIC_API_URL;
  if (apiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrl;
  try {
    const config = appConfig({ config: { plugins } });
    const entry = config.plugins.find((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-build-properties');
    assert.ok(Array.isArray(entry), 'expo-build-properties plugin exists');
    return entry[1].android.usesCleartextTraffic;
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previous;
  }
}

assert.equal(resolvedCleartext('http://back.test/api'), true, 'local dev tenant URL can use cleartext');
assert.equal(resolvedCleartext('http://10.0.2.2/api'), true, 'Android emulator host gateway can use cleartext for local QA');
assert.equal(resolvedCleartext('https://back-madar.amen-card.com/api'), false, 'preview and production HTTPS profiles disable cleartext');
assert.equal(resolvedCleartext('http://api.example.com/api'), false, 'remote HTTP APIs cannot enable cleartext');
assert.equal(resolvedCleartext(undefined), false, 'missing API configuration fails closed');
assert.equal(
  resolvedCleartext('https://back-madar.amen-card.com/api', [['expo-build-properties', { android: { usesCleartextTraffic: true } }]]),
  false,
  'a preconfigured plugin cannot preserve unsafe cleartext for an HTTPS build',
);

console.log('Expo local API cleartext policy: OK');
