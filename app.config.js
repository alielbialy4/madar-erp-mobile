/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  const localCleartextHosts = new Set(['back.test', 'localhost', '127.0.0.1', '[::1]', '10.0.2.2']);
  let allowLocalApiCleartext = false;
  try {
    const apiUrl = new URL(process.env.EXPO_PUBLIC_API_URL ?? '');
    allowLocalApiCleartext = apiUrl.protocol === 'http:' && localCleartextHosts.has(apiUrl.hostname.toLowerCase());
  } catch {
    allowLocalApiCleartext = false;
  }

  const pluginNames = () =>
    plugins.map((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin));

  for (const plugin of [
    'expo-localization',
    'expo-image',
    'expo-secure-store',
    'expo-sharing',
    'expo-status-bar',
  ]) {
    if (!pluginNames().includes(plugin)) {
      plugins.push(plugin);
    }
  }

  const buildPropertiesIndex = pluginNames().indexOf('expo-build-properties');
  const buildPropertiesEntry = buildPropertiesIndex >= 0 ? plugins[buildPropertiesIndex] : null;
  const buildPropertiesOptions = Array.isArray(buildPropertiesEntry) ? buildPropertiesEntry[1] ?? {} : {};
  const buildProperties = [
    'expo-build-properties',
    {
      ...buildPropertiesOptions,
      android: {
        ...buildPropertiesOptions.android,
        usesCleartextTraffic: allowLocalApiCleartext,
      },
      ios: {
        ...buildPropertiesOptions.ios,
        enableSceneSupport: true,
      },
    },
  ];
  if (buildPropertiesIndex >= 0) plugins[buildPropertiesIndex] = buildProperties;
  else plugins.push(buildProperties);

  if (!pluginNames().includes('expo-splash-screen')) {
    plugins.push([
      'expo-splash-screen',
      {
        backgroundColor: '#0F172A',
        image: './assets/splash.png',
        imageWidth: 280,
        resizeMode: 'contain',
      },
    ]);
  }

  return {
    ...config,
    plugins,
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSAppTransportSecurity: {
          NSAllowsLocalNetworking: true,
        },
      },
    },
  };
};
