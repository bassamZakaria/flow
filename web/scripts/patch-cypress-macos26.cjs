#!/usr/bin/env node
/**
 * Patches Cypress's smoke test to skip on macOS 26+ where the bundled
 * Electron binary doesn't accept --smoke-test / --no-sandbox flags.
 *
 * This is a known compatibility issue:
 * - macOS 26 (Darwin 25+) changes how .app bundles launch Electron binaries
 * - Cypress's needsSandbox() treats macOS like Linux (os.platform() !== 'win32')
 * - The smoke test passes --smoke-test --ping=N which the binary rejects
 *
 * Run after `npm install` or apply via postinstall.
 * Safe to run on any OS — it only patches when on macOS 26+.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

if (os.platform() !== 'darwin') {
  console.log('[patch-cypress] Not macOS, skipping.');
  process.exit(0);
}

const darwinMajor = parseInt(os.release().split('.')[0], 10);
if (darwinMajor < 25) {
  console.log('[patch-cypress] macOS < 26 (Darwin %s), skipping.', os.release());
  process.exit(0);
}

// Find the spawn file — walk up from this script until we hit a
// `node_modules/cypress/dist` directory. Handles web/node_modules,
// root node_modules, and git worktrees that share the parent's
// node_modules (where neither relative path matches directly).
const candidates = [];
{
  let dir = path.resolve(__dirname, '..');
  for (let i = 0; i < 6; i++) {
    candidates.push(path.join(dir, 'node_modules', 'cypress', 'dist'));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}

let spawnFile = null;
for (const dir of candidates) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const match = files.find((f) => f.startsWith('spawn-') && f.endsWith('.js'));
  if (match) {
    spawnFile = path.join(dir, match);
    break;
  }
}

if (!spawnFile) {
  console.warn('[patch-cypress] Could not find Cypress spawn file. Skipping patch.');
  process.exit(0);
}

let content = fs.readFileSync(spawnFile, 'utf8');

// Patch 1: Fix needsSandbox to only apply on Linux
if (content.includes("const needsSandbox = () => isLinuxLike()")) {
  content = content.replace(
    "const needsSandbox = () => isLinuxLike()",
    "const needsSandbox = () => os.platform() === 'linux'"
  );
  console.log('[patch-cypress] Patched needsSandbox to Linux-only.');
}

// Patch 2: Skip smoke test on macOS 26+
const smokeTestMarker = 'const runSmokeTest = (binaryDir, options) => {';
const patchCheck = "// PATCH: Skip smoke test on macOS 26+";

if (content.includes(smokeTestMarker) && !content.includes(patchCheck)) {
  content = content.replace(
    smokeTestMarker,
    `${smokeTestMarker}
    ${patchCheck}
    if (os.platform() === 'darwin') {
        const release = os.release();
        const major = parseInt(release.split('.')[0], 10);
        if (major >= 25) {
            return Promise.resolve();
        }
    }`
  );
  console.log('[patch-cypress] Patched runSmokeTest to skip on macOS 26+.');
}

fs.writeFileSync(spawnFile, content);
console.log('[patch-cypress] Done. Cypress should now work on macOS 26.');
