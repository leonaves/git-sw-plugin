const RCFileManager = require('./rc-file-manager');
const { parsePromptConfig, parseThemeFile, determineInstallationStrategy } = require('./prompt-parser');
const { buildInstallationCode, COLOR_MAPS } = require('./prompt-builder');

/**
 * Installs git skip-worktree configuration
 * @param {object} options - Installation options
 * @param {object} options.shellEnv - Shell environment info
 * @param {object} options.features - Selected features (aliases, prompt)
 * @param {object} options.promptConfig - Prompt configuration (icon, colors)
 * @returns {Promise<object>} Installation result
 */
async function install(options) {
  const { shellEnv, features, promptConfig } = options;
  const { shell, existingRCFile, theme, themeFile } = shellEnv;

  if (!existingRCFile) {
    throw new Error(`No RC file found for ${shell}. Please create ${shellEnv.rcFiles[0]} first.`);
  }

  const rcManager = new RCFileManager(existingRCFile);

  // Check if already installed
  if (rcManager.hasMarker()) {
    throw new Error(
      'Git skip-worktree plugin is already installed. ' +
      'Please remove the existing installation first by deleting the ' +
      '"# install-git-sw-plugin" section from your RC file.'
    );
  }

  // Validate file is writable
  try {
    rcManager.validateWritable();
  } catch (error) {
    throw new Error(`Cannot write to RC file: ${error.message}`);
  }

  const result = {
    installed: {
      aliases: false,
      prompt: false
    },
    rcFile: existingRCFile,
    backupFile: null,
    instructions: [],
    manualSteps: [],
    strategy: null
  };

  // Determine installation strategy if installing prompt
  let strategy = null;
  let installCode = null;

  if (features.prompt) {
    // Parse existing configuration
    const rcConfig = parsePromptConfig(existingRCFile, shell);
    const themeConfig = themeFile ? parseThemeFile(themeFile) : null;

    // Determine best strategy
    strategy = determineInstallationStrategy(rcConfig, themeConfig);
    result.strategy = strategy.type;

    // Convert color config to appropriate format for the shell
    const config = normalizeColorConfig(promptConfig, shell);

    // Build installation code
    const codeResult = buildInstallationCode(
      strategy,
      config,
      shell,
      features.aliases
    );

    installCode = codeResult.code;
    result.instructions = codeResult.instructions;

    if (codeResult.requiresManualIntegration) {
      result.manualSteps = generateManualIntegrationSteps(strategy, shell, config);
    }
  } else if (features.aliases) {
    // Just aliases, no prompt
    const { buildAliases } = require('./prompt-builder');
    installCode = buildAliases();
  }

  if (!installCode) {
    throw new Error('No installation code generated');
  }

  // Create backup
  const backupPath = rcManager.backup();
  if (backupPath) {
    result.backupFile = backupPath;
  }

  // Install the code
  try {
    const description = features.prompt && features.aliases
      ? 'Git skip-worktree aliases and prompt info'
      : features.prompt
      ? 'Git skip-worktree prompt info'
      : 'Git skip-worktree aliases';

    rcManager.append(installCode, description);

    result.installed.aliases = features.aliases;
    result.installed.prompt = features.prompt;

    return result;
  } catch (error) {
    // Try to restore backup on failure
    if (backupPath) {
      try {
        rcManager.restore();
      } catch (restoreError) {
        throw new Error(
          `Installation failed and backup restoration also failed: ${error.message}. ` +
          `Original error: ${restoreError.message}`
        );
      }
    }

    throw new Error(`Installation failed: ${error.message}`);
  }
}

/**
 * Normalizes color configuration for the target shell
 * @param {object} config - User's color config
 * @param {string} shell - Target shell
 * @returns {object} Normalized config
 */
function normalizeColorConfig(config, shell) {
  const normalized = { ...config };

  if (config.colorStyle === 'colored' && shell === 'bash') {
    // Convert color names to ANSI codes for bash
    normalized.bgColor = COLOR_MAPS.bashBg[config.bgColor] || COLOR_MAPS.bashBg.magenta;
    normalized.fgColor = COLOR_MAPS.bash[config.fgColor] || COLOR_MAPS.bash.white;
  }

  return normalized;
}

/**
 * Generates manual integration steps based on strategy
 * @param {object} strategy - Installation strategy
 * @param {string} shell - Shell type
 * @param {object} config - Prompt config
 * @returns {string[]} Array of manual steps
 */
function generateManualIntegrationSteps(strategy, shell, config) {
  const steps = [];

  switch (strategy.type) {
    case 'direct_prompt':
      steps.push(
        `Add $(git_skip_worktree_info) to your ${shell === 'bash' ? 'PS1' : 'PROMPT'} variable.`,
        'Place it after your git info for best results.',
        `Example: ${shell === 'bash' ? "PS1='" : "PROMPT='"}...$(git_prompt_info)$(git_skip_worktree_info)...'`
      );
      break;

    case 'prompt_command':
      steps.push(
        'Add $(git_skip_worktree_info) to your PROMPT_COMMAND.',
        'Example: PROMPT_COMMAND=\'PS1="...$(git_skip_worktree_info)"\'',
      );
      break;

    case 'precmd':
      steps.push(
        'Call git_skip_worktree_info in your precmd function.',
        'Example: precmd() { PROMPT="...$(git_skip_worktree_info)..." }'
      );
      break;

    case 'theme_segment':
      steps.push(
        'Add "gitskipworktree" to your theme\'s prompt order.',
        'This varies by theme - check your theme documentation.',
        'For bullet-train: Add to BULLETTRAIN_PROMPT_ORDER array'
      );
      break;

    case 'manual':
    default:
      steps.push(
        `Manually integrate git_skip_worktree_info() into your prompt.`,
        `For ${shell}: Add $(git_skip_worktree_info) to your prompt variable.`,
        'See documentation for your specific theme/prompt setup.'
      );
      break;
  }

  return steps;
}

/**
 * Validates installation environment before proceeding
 * @param {object} shellEnv - Shell environment info
 * @throws {Error} If environment is not suitable
 */
function validateEnvironment(shellEnv) {
  if (shellEnv.shell === 'unknown') {
    throw new Error('Could not detect shell. Please specify bash or zsh.');
  }

  if (!shellEnv.existingRCFile) {
    const rcFile = shellEnv.rcFiles[0];
    throw new Error(
      `No RC file found. Please create ${rcFile} first:\n` +
      `  touch ${rcFile}`
    );
  }

  // Check if shell is actually available
  const { spawnSync } = require('child_process');
  const result = spawnSync(shellEnv.shell, ['--version'], {
    stdio: 'ignore',
    timeout: 1000
  });

  if (result.error) {
    throw new Error(`Shell '${shellEnv.shell}' is not available on this system.`);
  }
}

/**
 * Generates a summary for confirmation
 * @param {object} shellEnv - Shell environment
 * @param {object} features - Selected features
 * @param {object} promptConfig - Prompt configuration
 * @returns {object} Summary object
 */
function generateInstallationSummary(shellEnv, features, promptConfig) {
  const { shell, existingRCFile, theme } = shellEnv;

  const summary = {
    shell,
    rcFile: existingRCFile,
    aliases: features.aliases,
    prompt: features.prompt,
    theme: theme || 'none'
  };

  if (features.prompt) {
    const { generateSegmentPreview } = require('./preview');
    summary.promptPreview = generateSegmentPreview(promptConfig, shell);

    // Determine strategy for display
    const rcConfig = parsePromptConfig(existingRCFile, shell);
    const themeConfig = shellEnv.themeFile ? parseThemeFile(shellEnv.themeFile) : null;
    const strategy = determineInstallationStrategy(rcConfig, themeConfig);

    const strategyNames = {
      prompt_order_array: 'Oh-My-Zsh prompt order (automatic)',
      theme_segment: 'Oh-My-Zsh theme segment (may require manual setup)',
      direct_prompt: 'Direct prompt modification (requires manual integration)',
      prompt_command: 'PROMPT_COMMAND (requires manual integration)',
      precmd: 'precmd function (requires manual integration)',
      manual: 'Manual integration required'
    };

    summary.strategy = strategyNames[strategy.type] || strategy.type;
  }

  return summary;
}

module.exports = {
  install,
  validateEnvironment,
  generateInstallationSummary,
  normalizeColorConfig,
  generateManualIntegrationSteps
};
