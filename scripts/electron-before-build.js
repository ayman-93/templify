/**
 * Electron Builder beforeBuild hook
 * Creates placeholder directories for missing sharp optional dependencies
 * This fixes cross-platform build issues when building Windows on Linux
 */

const fs = require('fs');
const path = require('path');

// Sharp optional dependencies that might not be installed on the build platform
const sharpOptionalDeps = [
  '@img/sharp-darwin-arm64',
  '@img/sharp-darwin-x64',
  '@img/sharp-libvips-darwin-arm64',
  '@img/sharp-libvips-darwin-x64',
  '@img/sharp-libvips-linux-arm',
  '@img/sharp-libvips-linux-arm64',
  '@img/sharp-libvips-linux-ppc64',
  '@img/sharp-libvips-linux-s390x',
  '@img/sharp-linux-arm',
  '@img/sharp-linux-arm64',
  '@img/sharp-linux-ppc64',
  '@img/sharp-linux-s390x',
  '@img/sharp-linuxmusl-arm64',
  '@img/sharp-wasm32',
  '@img/sharp-win32-arm64',
  '@img/sharp-win32-ia32',
  '@img/sharp-win32-x64',
];

module.exports = async function(context) {
  console.log('Running beforeBuild hook...');

  const nodeModulesPath = path.join(context.appDir, 'node_modules', '@img');

  // Ensure @img directory exists
  if (!fs.existsSync(nodeModulesPath)) {
    fs.mkdirSync(nodeModulesPath, { recursive: true });
  }

  // Create placeholder directories for missing optional dependencies
  for (const dep of sharpOptionalDeps) {
    const depName = dep.replace('@img/', '');
    const depPath = path.join(nodeModulesPath, depName);

    if (!fs.existsSync(depPath)) {
      fs.mkdirSync(depPath, { recursive: true });
      // Create a minimal package.json to satisfy scandir
      fs.writeFileSync(
        path.join(depPath, 'package.json'),
        JSON.stringify({ name: dep, version: '0.0.0-placeholder' }, null, 2)
      );
      console.log(`Created placeholder: ${dep}`);
    }
  }

  console.log('beforeBuild hook completed');
};
