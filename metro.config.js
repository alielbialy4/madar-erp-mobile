const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// PERF-004: Defer module evaluation until first access to slash cold-start TTI
// on low-spec Android POS tablets (Snapdragon 662 / 3 GB RAM).
config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
};

module.exports = config;
