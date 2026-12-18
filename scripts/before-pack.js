'use strict';

// electron-builder beforePack hook: always ship a freshly built, sandbox-ready AI-view preload,
// however the build was started (npm run dist:*, npx electron-builder, or the release workflow).
const { buildPreloads } = require('./build-preload');

module.exports = async function beforePack() {
  await buildPreloads();
};
