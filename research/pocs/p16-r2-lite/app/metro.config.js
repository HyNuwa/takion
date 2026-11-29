// Metro config: lets the app consume ../core (linked via "file:../core") as TypeScript source.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const coreDir = path.resolve(__dirname, '../core');

config.watchFolders = [...(config.watchFolders ?? []), coreDir];
// core's own dependencies (@noble/*, @scure/*, @solana/kit) live in core/node_modules.
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(coreDir, 'node_modules'),
];

module.exports = config;
