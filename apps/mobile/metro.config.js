const { getDefaultConfig } = require('expo/metro-config');

// Expo configures the pnpm monorepo (watch folders, node_modules lookup) on its own. The one addition: the bundled
// food database is a .db file, served as an asset.
const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('db');

module.exports = config;
