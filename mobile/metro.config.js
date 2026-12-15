// The business rules (fees, expiry, validation, monthly records...) are the web app's own files in
// ../src/lib, so the two apps can't disagree. Metro only looks inside this folder unless told otherwise.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.watchFolders = [path.resolve(__dirname, '../src/lib')];
// Anything those shared files need (Babel helpers) comes from this app, not from the web app.
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = config;
