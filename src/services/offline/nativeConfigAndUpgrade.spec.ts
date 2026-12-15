import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { coercePendingOrderForSync } from '@/services/offline/coercePendingOrder';
import type { OfflinePosOrderRecord } from '@/types/offline';

const root = resolve(__dirname, '../../..');
const appJson = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8')) as {
  expo: { scheme: string; ios?: { deploymentTarget?: string; bundleIdentifier?: string }; android?: { package?: string } };
};
const easJson = JSON.parse(readFileSync(resolve(root, 'eas.json'), 'utf8')) as {
  build: Record<string, { env?: Record<string, string> }>;
};
const infoPlist = readFileSync(resolve(root, 'ios/MadarERP/Info.plist'), 'utf8');
const pbxproj = readFileSync(resolve(root, 'ios/MadarERP.xcodeproj/project.pbxproj'), 'utf8');
const manifest = readFileSync(resolve(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');

// 1. iOS & Android URL scheme consistency with app.json
assert.equal(appJson.expo.scheme, 'madarpos');
assert.match(infoPlist, /<string>madarpos<\/string>/);
assert.match(manifest, /android:scheme="madarpos"/);

// 2. iOS deployment target & local networking ATS consistency
assert.equal(appJson.expo.ios?.deploymentTarget, '16.4');
assert.match(infoPlist, /<key>LSMinimumSystemVersion<\/key>\s*<string>16\.4<\/string>/);
assert.match(pbxproj, /IPHONEOS_DEPLOYMENT_TARGET = 16\.4;/);
assert.doesNotMatch(pbxproj, /IPHONEOS_DEPLOYMENT_TARGET = 15\.1;/);
assert.match(infoPlist, /<key>NSAllowsLocalNetworking<\/key>\s*<true\/>/);

// 3. Android backup disabled & no global cleartext in main manifest
assert.match(manifest, /android:allowBackup="false"/);
assert.doesNotMatch(manifest, /android:allowBackup="true"/);
assert.doesNotMatch(manifest, /android:usesCleartextTraffic="true"/);
assert.match(manifest, /android:windowSoftInputMode="adjustResize"/);
assert.match(manifest, /android:supportsRtl="true"/);

// 4. Release EAS profiles enforce HTTPS production API (no localhost or http://)
for (const profile of ['preview', 'production'] as const) {
  const url = easJson.build[profile]?.env?.EXPO_PUBLIC_API_URL ?? '';
  assert.ok(url.startsWith('https://'), `${profile} EXPO_PUBLIC_API_URL must use https://`);
  assert.ok(!url.includes('localhost') && !url.includes('127.0.0.1'), `${profile} must not use localhost`);
}

// 5. Application upgrade safety: legacy offline order preserves ownership & attribution
const legacyOrder = {
  client_order_id: 'legacy-order-001',
  client_uuid: 'uuid-legacy-001',
  tenant_slug: 'audit-restaurant-2026',
  user_id: 42,
  branch_id: 'br-001',
  register_id: 'reg-r1',
  shift_id: 'shift-001',
  payment_type: 'cash',
  paid: 60,
  lines: JSON.stringify([{ product_id: 7, quantity: 2, price: 30 }]),
} as unknown as OfflinePosOrderRecord;

const coerced = coercePendingOrderForSync(legacyOrder);
assert.ok(coerced, 'Legacy offline order must survive upgrade coercion');
assert.equal(coerced.client_order_id, 'legacy-order-001');
assert.equal(coerced.client_uuid, 'uuid-legacy-001');
assert.equal(coerced.tenant_slug, 'audit-restaurant-2026');
assert.equal(coerced.user_id, 42);
assert.equal(coerced.branch_id, 'br-001');
assert.equal(coerced.register_id, 'reg-r1');
assert.equal(coerced.shift_id, 'shift-001');
assert.equal(coerced.items.length, 1);
assert.equal(coerced.items[0]?.unit_price, 30);

console.log('nativeConfigAndUpgrade.spec.ts: OK');
