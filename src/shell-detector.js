const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Detects the current shell environment
 * @returns {string} 'bash', 'zsh', or 'unknown'
 */
function detectShell() {
  // Check version-specific environment variables (most reliable)
  if (process.env.ZSH_VERSION) return 'zsh';
  if (process.env.BASH_VERSION) return 'bash';

  // Check SHELL environment variable
  const shellPath = process.env.SHELL || '';
  const shellName = path.basename(shellPath).toLowerCase();

  if (shellName.includes('zsh')) return 'zsh';
  if (shellName.includes('bash')) return 'bash';

  return 'unknown';
}

/**
 * Gets possible RC file paths for a given shell
 * @param {string} shell - The shell name ('bash' or 'zsh')
 * @returns {string[]} Array of possible RC file paths
 */
function getShellRCFiles(shell) {
  const home = os.homedir();

  const rcFiles = {
    bash: [
      path.join(home, '.bashrc'),
      path.join(home, '.bash_profile'),
      path.join(home, '.profile')
    ],
    zsh: [
      path.join(home, '.zshrc')
    ]
  };

  return rcFiles[shell] || [];
}

/**
 * Finds the first existing RC file for a shell
 * @param {string} shell - The shell name
 * @returns {string|null} Path to existing RC file or null
 */
function findExistingRCFile(shell) {
  const rcFiles = getShellRCFiles(shell);
  return rcFiles.find(file => fs.existsSync(file)) || null;
}

/**
 * Detects if Oh-My-Zsh is installed
 * @returns {string|null} Path to Oh-My-Zsh directory or null
 */
function detectOhMyZsh() {
  const home = os.homedir();

  // Check ZSH environment variable first
  if (process.env.ZSH && fs.existsSync(process.env.ZSH)) {
    return process.env.ZSH;
  }

  // Check standard installation location
  const ohmyzshPath = path.join(home, '.oh-my-zsh');
  if (fs.existsSync(ohmyzshPath)) {
    return ohmyzshPath;
  }

  return null;
}

/**
 * Gets the Oh-My-Zsh custom directory
 * @returns {string|null} Path to custom directory or null
 */
function getZshCustomDir() {
  // Check ZSH_CUSTOM env var
  if (process.env.ZSH_CUSTOM && fs.existsSync(process.env.ZSH_CUSTOM)) {
    return process.env.ZSH_CUSTOM;
  }

  const ohmyzshPath = detectOhMyZsh();
  if (ohmyzshPath) {
    const defaultCustom = path.join(ohmyzshPath, 'custom');
    if (fs.existsSync(defaultCustom)) {
      return defaultCustom;
    }
  }

  return null;
}

/**
 * Detects the current Oh-My-Zsh theme from .zshrc
 * @param {string} zshrcPath - Path to .zshrc file
 * @returns {string|null} Theme name or null
 */
function detectZshTheme(zshrcPath) {
  if (!fs.existsSync(zshrcPath)) {
    return null;
  }

  try {
    const content = fs.readFileSync(zshrcPath, 'utf8');
    const match = content.match(/ZSH_THEME=["']([^"']+)["']/);
    return match ? match[1] : null;
  } catch (error) {
    return null;
  }
}

/**
 * Gets paths to theme directories
 * @returns {object|null} Object with builtin and custom theme directories
 */
function getThemeDirectories() {
  const ohmyzshPath = detectOhMyZsh();
  if (!ohmyzshPath) return null;

  const customDir = getZshCustomDir();

  return {
    builtin: path.join(ohmyzshPath, 'themes'),
    custom: customDir ? path.join(customDir, 'themes') : null
  };
}

/**
 * Finds the theme file path for a given theme name
 * @param {string} themeName - Name of the theme
 * @returns {string|null} Path to theme file or null
 */
function findThemeFile(themeName) {
  const themeDirs = getThemeDirectories();
  if (!themeDirs) return null;

  const themeFileName = `${themeName}.zsh-theme`;

  // Check custom directory first
  if (themeDirs.custom) {
    const customPath = path.join(themeDirs.custom, themeFileName);
    if (fs.existsSync(customPath)) {
      return customPath;
    }
  }

  // Check builtin directory
  const builtinPath = path.join(themeDirs.builtin, themeFileName);
  if (fs.existsSync(builtinPath)) {
    return builtinPath;
  }

  return null;
}

/**
 * Comprehensive shell environment detection
 * @returns {object} Shell environment information
 */
function detectShellEnvironment() {
  const shell = detectShell();
  const rcFiles = getShellRCFiles(shell);
  const existingRCFile = findExistingRCFile(shell);

  const result = {
    shell,
    rcFiles,
    existingRCFile,
    isOhMyZsh: false,
    ohmyzshPath: null,
    customDir: null,
    theme: null,
    themeFile: null
  };

  // Add Oh-My-Zsh info if using zsh
  if (shell === 'zsh') {
    result.ohmyzshPath = detectOhMyZsh();
    result.isOhMyZsh = result.ohmyzshPath !== null;

    if (result.isOhMyZsh) {
      result.customDir = getZshCustomDir();

      if (existingRCFile) {
        result.theme = detectZshTheme(existingRCFile);

        if (result.theme) {
          result.themeFile = findThemeFile(result.theme);
        }
      }
    }
  }

  return result;
}

module.exports = {
  detectShell,
  getShellRCFiles,
  findExistingRCFile,
  detectOhMyZsh,
  getZshCustomDir,
  detectZshTheme,
  getThemeDirectories,
  findThemeFile,
  detectShellEnvironment
};
