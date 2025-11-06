const { spawn } = require('child_process');
const chalk = require('chalk');
const os = require('os');

/**
 * Cache for preview method that worked
 */
let workingMethod = null;

/**
 * Attempts to preview prompt using real shell execution
 * @param {string} shell - Shell type ('bash' or 'zsh')
 * @param {string} functionCode - The function code to test
 * @param {object} config - Configuration
 * @returns {Promise<string|null>} Preview output or null if failed
 */
async function previewWithRealShell(shell, functionCode, config) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      resolve(null);
    }, 2000); // 2 second timeout

    const shellArgs = shell === 'bash' ? ['--norc', '--noprofile'] : ['-f'];
    const proc = spawn(shell, shellArgs, {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let output = '';
    let errorOutput = '';

    proc.stdout.on('data', (data) => {
      output += data.toString();
    });

    proc.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    proc.on('error', () => {
      clearTimeout(timeout);
      resolve(null);
    });

    proc.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0 && output) {
        resolve(output);
      } else {
        resolve(null);
      }
    });

    // Write the function and test it
    try {
      const testScript = shell === 'bash'
        ? `${functionCode}\ncd /tmp\necho "$(git_skip_worktree_info)Preview> "\n`
        : `${functionCode}\ncd /tmp\necho "$(git_skip_worktree_info)Preview> "\n`;

      proc.stdin.write(testScript);
      proc.stdin.end();
    } catch (error) {
      clearTimeout(timeout);
      resolve(null);
    }
  });
}

/**
 * Creates a mock preview using chalk
 * @param {object} config - Configuration
 * @param {string} shell - Shell type
 * @returns {string} Colored preview string
 */
function createMockPreview(config, shell) {
  const { icon, colorStyle, bgColor, fgColor } = config;

  let preview = '';

  // Mock a typical prompt prefix
  if (shell === 'bash') {
    preview += chalk.green('user@host');
    preview += ':';
    preview += chalk.blue('~/projects/myapp');
  } else {
    preview += chalk.cyan('~/projects/myapp');
  }

  // Add mock git info
  preview += ' ' + chalk.yellow('(main)');

  // Add our skip-worktree info
  preview += ' ';

  // Build the text content
  let textContent;
  if (icon === '' || icon === null) {
    // Text only - no icon, just SW:count
    textContent = 'SW:3';
  } else {
    // Icon + SW:count
    textContent = `${icon} SW:3`;
  }

  if (colorStyle === 'plain') {
    preview += textContent;
  } else {
    const text = ` ${textContent} `;

    // Build chalk chain properly with background and foreground
    let chalkFn = chalk;

    // Apply background color
    if (bgColor) {
      const bgMethod = 'bg' + bgColor.charAt(0).toUpperCase() + bgColor.slice(1);
      if (chalk[bgMethod]) {
        chalkFn = chalkFn[bgMethod];
      }
    }

    // Apply foreground color
    if (fgColor && chalkFn[fgColor]) {
      chalkFn = chalkFn[fgColor];
    }

    // Apply the styling
    preview += chalkFn(text);
  }

  preview += ' ' + chalk.yellow('❯');

  return preview;
}

/**
 * Generates a simple text preview (no colors, for fallback)
 * @param {object} config - Configuration
 * @returns {string} Simple text preview
 */
function createSimplePreview(config) {
  const { icon } = config;
  const textContent = (icon === '' || icon === null) ? 'SW:3' : `${icon} SW:3`;
  return `~/projects/myapp (main) ${textContent} ❯`;
}

/**
 * Main preview function with hybrid approach
 * @param {string} shell - Shell type
 * @param {string} functionCode - Function code to preview
 * @param {object} config - Configuration
 * @returns {Promise<{preview: string, method: string}>}
 */
async function generatePreview(shell, functionCode, config) {
  // Try real shell first if we haven't determined it doesn't work
  if (workingMethod !== 'mock') {
    try {
      const realPreview = await previewWithRealShell(shell, functionCode, config);
      if (realPreview && realPreview.trim()) {
        workingMethod = 'real';
        return {
          preview: realPreview.trim(),
          method: 'real'
        };
      }
    } catch (error) {
      // Fall through to mock
    }
  }

  // Fall back to mock preview
  workingMethod = 'mock';
  try {
    const mockPreview = createMockPreview(config, shell);
    return {
      preview: mockPreview,
      method: 'mock'
    };
  } catch (error) {
    // Ultimate fallback to simple text
    return {
      preview: createSimplePreview(config),
      method: 'simple'
    };
  }
}

/**
 * Generates a preview of just the skip-worktree info segment
 * @param {object} config - Configuration
 * @param {string} shell - Shell type
 * @returns {string} Preview of just the SW info
 */
function generateSegmentPreview(config, shell) {
  const { icon, colorStyle, bgColor, fgColor } = config;

  // Build the text content
  let textContent;
  if (icon === '' || icon === null) {
    // Text only - no icon, just SW:count
    textContent = 'SW:3';
  } else {
    // Icon + SW:count
    textContent = `${icon} SW:3`;
  }

  if (colorStyle === 'plain') {
    return textContent;
  }

  try {
    const text = ` ${textContent} `;

    // Build chalk chain properly with background and foreground
    let chalkFn = chalk;

    // Apply background color
    if (bgColor) {
      const bgMethod = 'bg' + bgColor.charAt(0).toUpperCase() + bgColor.slice(1);
      if (chalk[bgMethod]) {
        chalkFn = chalkFn[bgMethod];
      }
    }

    // Apply foreground color
    if (fgColor && chalkFn[fgColor]) {
      chalkFn = chalkFn[fgColor];
    }

    // Apply the styling
    return chalkFn(text);
  } catch (error) {
    return textContent;
  }
}

/**
 * Resets the cached working method (useful for testing)
 */
function resetPreviewCache() {
  workingMethod = null;
}

module.exports = {
  generatePreview,
  generateSegmentPreview,
  createMockPreview,
  createSimplePreview,
  resetPreviewCache
};
