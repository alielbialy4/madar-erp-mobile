const fs = require('node:fs');
const path = require('node:path');
const {
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('@expo/config-plugins');

const PRIVACY_MANIFEST_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>CA92.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>C617.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryDiskSpace</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>E174.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategorySystemBootTime</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>35F9.1</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
`;

const UNUSED_ANDROID_PERMISSIONS = new Set([
  'android.permission.RECORD_AUDIO',
  'android.permission.SYSTEM_ALERT_WINDOW',
]);

function withMadarAndroidConfig(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    if (Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = manifest['uses-permission'].filter((perm) => {
        const name = perm?.$?.['android:name'];
        return !UNUSED_ANDROID_PERMISSIONS.has(name);
      });
    }

    const app = manifest.application?.[0];
    if (app) {
      app.$ = app.$ || {};
      app.$['android:allowBackup'] = 'false';
      app.$['android:supportsRtl'] = 'true';

      const mainActivity = app.activity?.find(
        (act) => act?.$?.['android:name'] === '.MainActivity',
      );
      if (mainActivity) {
        mainActivity.$['android:windowSoftInputMode'] = 'adjustResize';
        const filters = mainActivity['intent-filter'] || [];
        const deepLinkFilter = filters.find((f) =>
          (f.category || []).some((c) => c?.$?.['android:name'] === 'android.intent.category.BROWSABLE'),
        );
        if (deepLinkFilter) {
          deepLinkFilter.data = deepLinkFilter.data || [];
          const existingSchemes = new Set(
            deepLinkFilter.data.map((d) => d?.$?.['android:scheme']).filter(Boolean),
          );
          for (const scheme of ['madarpos', 'madarerp']) {
            if (!existingSchemes.has(scheme)) {
              deepLinkFilter.data.push({ $: { 'android:scheme': scheme } });
            }
          }
        }
      }
    }

    return cfg;
  });
}

function withMadarIosConfig(config) {
  config = withInfoPlist(config, (cfg) => {
    const plist = cfg.modResults;
    plist.LSMinimumSystemVersion = '16.4';
    plist.NSAppTransportSecurity = {
      ...(plist.NSAppTransportSecurity && typeof plist.NSAppTransportSecurity === 'object'
        ? plist.NSAppTransportSecurity
        : {}),
      NSAllowsLocalNetworking: true,
    };
    delete plist.NSMicrophoneUsageDescription;

    const existingServices = Array.isArray(plist.NSBonjourServices) ? plist.NSBonjourServices : [];
    if (!existingServices.includes('_printer._tcp')) {
      plist.NSBonjourServices = [...existingServices, '_printer._tcp'];
    }

    const urlTypes = Array.isArray(plist.CFBundleURLTypes) ? plist.CFBundleURLTypes : [];
    const primary = urlTypes[0] || { CFBundleURLSchemes: [] };
    const schemes = new Set(Array.isArray(primary.CFBundleURLSchemes) ? primary.CFBundleURLSchemes : []);
    schemes.add('madarpos');
    schemes.add('madarerp');
    primary.CFBundleURLSchemes = [...schemes];
    plist.CFBundleURLTypes = [primary, ...urlTypes.slice(1)];

    return cfg;
  });

  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configurations)) {
      const entry = configurations[key];
      if (entry && typeof entry === 'object' && entry.buildSettings) {
        if (entry.buildSettings.IPHONEOS_DEPLOYMENT_TARGET) {
          entry.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = '16.4';
        }
      }
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectName = cfg.modRequest.projectName || 'MadarPOS';
      const targetDir = path.join(cfg.modRequest.platformProjectRoot, projectName);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'PrivacyInfo.xcprivacy'), PRIVACY_MANIFEST_XML, 'utf8');
      return cfg;
    },
  ]);

  return config;
}

module.exports = function withMadarNativeConfig(config) {
  config = withMadarAndroidConfig(config);
  config = withMadarIosConfig(config);
  return config;
};
