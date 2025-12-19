/**
 * Custom tsc-alias replacer
 * Fixes incorrectly transformed npm package imports
 * (tsc-alias mistakenly transforms 'electron' to '../../electron')
 *
 * @see https://github.com/justkey007/tsc-alias#replacers
 */

// npm packages that were incorrectly transformed to relative paths
const NPM_PACKAGES = ['electron'];

/**
 * @param {Object} args
 * @param {string} args.orig - Original require statement (entire line)
 * @param {string} args.file - File being processed
 * @returns {string} - Fixed require statement
 */
function replacer({ orig }) {
  // Check if this is an incorrectly transformed npm package
  for (const pkg of NPM_PACKAGES) {
    // Match patterns like require("../../electron") or require('../../../electron')
    const pattern = new RegExp(`require\\(["'](\\.\\.\\/)+${pkg}["']\\)`);
    if (pattern.test(orig)) {
      // Fix: replace with proper npm package require
      return orig.replace(pattern, `require("${pkg}")`);
    }
  }

  // Return original for everything else
  return orig;
}

module.exports = { default: replacer };
