import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { coercePendingOrderForSync } from '@/services/offline/coercePendingOrder';
import type { OfflinePosOrderRecord } from '@/types/offline';

const root = resolve(__dirname, '../../..');
const appJson = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8')) as {
  expo: {
    scheme: string;
    updates?: { enabled?: boolean; checkAutomatically?: string };
    plugins?: unknown[];
    ios?: {
      deploymentTarget?: string;
      bundleIdentifier?: string;
      privacyManifests?: {
        NSPrivacyTracking?: boolean;
        NSPrivacyAccessedAPITypes?: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[];
      };
      infoPlist?: Record<string, unknown>;
    };
    android?: { package?: string };
  };
};
const easJson = JSON.parse(readFileSync(resolve(root, 'eas.json'), 'utf8')) as {
  build: Record<string, { env?: Record<string, string> }>;
};
const pluginSrc = readFileSync(resolve(root, 'plugins/withMadarNativeConfig.js'), 'utf8');

// 1. Tracked app.json + config plugin reproducibility (never rely on gitignored ios/ or android/)
assert.equal(appJson.expo.scheme, 'madarpos');
assert.equal(appJson.expo.updates?.enabled, false);
assert.equal(appJson.expo.updates?.checkAutomatically, 'NEVER');
assert.ok(
  Array.isArray(appJson.expo.plugins) && appJson.expo.plugins.includes('./plugins/withMadarNativeConfig'),
  'app.json must register ./plugins/withMadarNativeConfig',
);

// 2. Tracked iOS config: deploymentTarget 16.4, ATS local networking, PrivacyInfo.xcprivacy
assert.equal(appJson.expo.ios?.deploymentTarget, '16.4');
assert.equal(appJson.expo.ios?.privacyManifests?.NSPrivacyTracking, false);
const apiTypes = appJson.expo.ios?.privacyManifests?.NSPrivacyAccessedAPITypes ?? [];
assert.ok(apiTypes.some((a) => a.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults'));
assert.ok(apiTypes.some((a) => a.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryFileTimestamp'));
assert.ok(apiTypes.some((a) => a.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryDiskSpace'));
assert.ok(apiTypes.some((a) => a.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategorySystemBootTime'));

// 3. Tracked plugin enforces Android allowBackup=false, RTL, adjustResize, schemes, and removes unused permissions
assert.match(pluginSrc, /'android:allowBackup'\]\s*=\s*'false'/);
assert.match(pluginSrc, /'android:supportsRtl'\]\s*=\s*'true'/);
assert.match(pluginSrc, /'android:windowSoftInputMode'\]\s*=\s*'adjustResize'/);
assert.match(pluginSrc, /android\.permission\.RECORD_AUDIO/);
assert.match(pluginSrc, /android\.permission\.SYSTEM_ALERT_WINDOW/);
assert.match(pluginSrc, /PrivacyInfo\.xcprivacy/);
assert.match(pluginSrc, /NSAllowsLocalNetworking:\s*true/);
assert.match(pluginSrc, /IPHONEOS_DEPLOYMENT_TARGET\s*=\s*'16\.4'/);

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
