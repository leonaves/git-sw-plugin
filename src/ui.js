const { Select, Confirm } = require('enquirer');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { generateSegmentPreview } = require('./preview');
const { COLOR_MAPS } = require('./prompt-builder');

// Setup debug logging
const logFile = path.join(os.homedir(), 'install-git-sw-plugin-debug.log');
function debugLog(message) {
  const timestamp = new Date().toISOString();
  fs.appendFileSync(logFile, `[${timestamp}] ${message}\n`);
}

// Clear log file on start
try {
  fs.writeFileSync(logFile, `=== Debug Log Started ===\n`);
} catch (e) {
  // Ignore
}

/**
 * Custom Select prompt with live preview
 */
class SelectWithPreview extends Select {
  constructor(options) {
    super(options);
    this.previewFn = options.preview;
    debugLog(`SelectWithPreview created with preview function: ${!!this.previewFn}`);
  }

  async footer() {
    debugLog(`footer called, previewFn: ${!!this.previewFn}, focused: ${!!this.focused}`);

    if (!this.previewFn || !this.focused) {
      debugLog(`footer early return: no previewFn or focused`);
      return '';
    }

    try {
      const focusedValue = this.focused.value;
      debugLog(`footer focused value: ${focusedValue}`);

      // Await the preview function since it's async
      const preview = await this.previewFn(focusedValue);
      debugLog(`footer generated preview: ${preview}`);

      const output = '\n' + chalk.dim('─'.repeat(60)) + '\n' +
             chalk.bold('Live Preview: ') + preview + '\n' +
             chalk.dim('─'.repeat(60));

      debugLog(`footer returning output length: ${output.length}`);
      return output;
    } catch (error) {
      debugLog(`footer error: ${error.message}, stack: ${error.stack}`);
      return '';
    }
  }
}

/**
 * Shows welcome message
 */
function showWelcome() {
  console.log('\n' + chalk.bold.cyan('━'.repeat(60)));
  console.log(chalk.bold.cyan('  Git Skip-Worktree Plugin Installer'));
  console.log(chalk.bold.cyan('━'.repeat(60)) + '\n');
  console.log('This tool will install git skip-worktree aliases and prompt info.');
  console.log(chalk.dim(`Debug log: ${logFile}`));
  console.log('');
}

/**
 * Prompts user to select shell if detection failed
 * @returns {Promise<string>} Selected shell
 */
async function promptShellSelection() {
  const prompt = new Select({
    name: 'shell',
    message: 'Select your shell:',
    choices: [
      { name: 'bash', message: 'Bash' },
      { name: 'zsh', message: 'Zsh' }
    ]
  });

  return await prompt.run();
}

/**
 * Prompts user to select what to install
 * @returns {Promise<object>} Selected features
 */
async function promptFeatureSelection() {
  const prompt = new Select({
    name: 'features',
    message: 'What would you like to install?',
    choices: [
      {
        name: 'both',
        message: 'Both aliases and prompt info',
        value: { aliases: true, prompt: true }
      },
      {
        name: 'aliases',
        message: 'Aliases only (git-sw, git-unsw, git-sw-list)',
        value: { aliases: true, prompt: false }
      },
      {
        name: 'prompt',
        message: 'Prompt info only (skip-worktree count display)',
        value: { aliases: false, prompt: true }
      }
    ]
  });

  const selected = await prompt.run();
  // Enquirer returns the name by default, we need to find the value
  const choice = prompt.choices.find(c => c.name === selected);
  return choice ? choice.value : { aliases: true, prompt: true };
}


/**
 * Interactive configuration with live preview
 * @param {string} shell - Shell type
 * @param {string} rcFile - Path to RC file
 * @returns {Promise<object>} Complete configuration
 */
async function interactiveConfiguration(shell, rcFile) {
  console.log(chalk.bold('\n📝 Prompt Configuration\n'));

  // Start with default config (no background color)
  let config = {
    icon: '🔒',
    colorStyle: 'colored',
    bgColor: null,
    fgColor: 'white'
  };

  // Get icon with live preview
  const iconPrompt = new SelectWithPreview({
    name: 'icon',
    message: 'Select an icon for skip-worktree info:',
    choices: [
      { name: '🔒', message: '🔒  Lock (default)' },
      { name: '⏭', message: '⏭  Skip symbol' },
      { name: '🚫', message: '🚫  Prohibited' },
      { name: '⊗', message: '⊗  Circled X' },
      { name: '●', message: '●  Dot' },
      { name: 'NONE', message: 'Text only (no icon)' }
    ],
    preview: async (icon) => {
      // Convert NONE to empty string for preview
      const previewIcon = icon === 'NONE' ? '' : icon;
      const previewConfig = { ...config, icon: previewIcon };
      return generateSegmentPreview(previewConfig, shell);
    }
  });

  const selectedIcon = await iconPrompt.run();
  // Convert NONE to empty string
  config.icon = selectedIcon === 'NONE' ? '' : selectedIcon;

  // Clear screen before next prompt
  console.clear();
  console.log(chalk.bold('\n📝 Prompt Configuration\n'));
  console.log(chalk.dim(`Selected icon: ${config.icon || 'Text only'}\n`));

  // Get color style
  const stylePrompt = new Select({
    name: 'colorStyle',
    message: 'Choose a color style:',
    choices: [
      { name: 'colored', message: 'Colored (custom background and text colors)' },
      { name: 'plain', message: 'Plain (no colors, just text)' }
    ]
  });

  config.colorStyle = await stylePrompt.run();

  if (config.colorStyle === 'plain') {
    config.bgColor = null;
    config.fgColor = null;
    console.clear();
    return config;
  }

  // Clear screen before background color selection
  console.clear();
  console.log(chalk.bold('\n📝 Prompt Configuration\n'));
  console.log(chalk.dim(`Icon: ${config.icon || 'Text only'}`));
  console.log(chalk.dim(`Style: Colored\n`));

  // Select background color with live preview
  const bgPrompt = new SelectWithPreview({
    name: 'bgColor',
    message: 'Select background color:',
    choices: [
      { name: null, message: 'None (default)' },
      { name: 'magenta', message: chalk.bgMagenta.white('  Magenta  ') },
      { name: 'blue', message: chalk.bgBlue.white('  Blue  ') },
      { name: 'cyan', message: chalk.bgCyan.black('  Cyan  ') },
      { name: 'yellow', message: chalk.bgYellow.black('  Yellow  ') },
      { name: 'red', message: chalk.bgRed.white('  Red  ') },
      { name: 'green', message: chalk.bgGreen.black('  Green  ') },
      { name: 'black', message: chalk.bgBlack.white('  Black  ') },
      { name: 'white', message: chalk.bgWhite.black('  White  ') }
    ],
    preview: async (bgColor) => {
      const previewConfig = { ...config, bgColor };
      return generateSegmentPreview(previewConfig, shell);
    }
  });

  config.bgColor = await bgPrompt.run();

  // Clear screen before text color selection
  console.clear();
  console.log(chalk.bold('\n📝 Prompt Configuration\n'));
  console.log(chalk.dim(`Icon: ${config.icon || 'Text only'}`));
  console.log(chalk.dim(`Style: Colored`));
  console.log(chalk.dim(`Background: ${config.bgColor || 'None'}\n`));

  // Select foreground color with live preview
  const fgPrompt = new SelectWithPreview({
    name: 'fgColor',
    message: 'Select text color:',
    choices: [
      { name: 'white', message: chalk.white('  White  ') + ' (default)' },
      { name: 'black', message: chalk.black.bgWhite('  Black  ') }
    ],
    preview: async (fgColor) => {
      const previewConfig = { ...config, fgColor };
      return generateSegmentPreview(previewConfig, shell);
    }
  });

  config.fgColor = await fgPrompt.run();

  // Clear screen before final preview
  console.clear();

  // Show final preview
  console.log('\n' + chalk.bold('Final preview:'));
  console.log('─'.repeat(60));
  console.log(generateSegmentPreview(config, shell));
  console.log('─'.repeat(60) + '\n');

  return config;
}

/**
 * Confirms installation
 * @param {object} summary - Summary of what will be installed
 * @returns {Promise<boolean>}
 */
async function confirmInstallation(summary) {
  console.log(chalk.bold('\n📋 Installation Summary:\n'));

  if (summary.aliases) {
    console.log(chalk.green('✓') + ' Git aliases:');
    console.log('  - git-sw-list (list skip-worktree files)');
    console.log('  - git-sw (add modified files to skip-worktree)');
    console.log('  - git-unsw (remove all files from skip-worktree)');
    console.log('');
  }

  if (summary.prompt) {
    console.log(chalk.green('✓') + ' Prompt info:');
    console.log(`  - Shows: ${summary.promptPreview}`);
    console.log(`  - Strategy: ${summary.strategy}`);
    console.log('');
  }

  console.log(chalk.bold('Installation location:'));
  console.log(`  ${summary.rcFile}`);
  console.log('');

  const prompt = new Confirm({
    name: 'confirm',
    message: 'Proceed with installation?',
    initial: true
  });

  return await prompt.run();
}

/**
 * Shows installation complete message
 * @param {object} result - Installation result
 */
function showCompletionMessage(result) {
  console.log('\n' + chalk.bold.green('━'.repeat(60)));
  console.log(chalk.bold.green('  ✓ Installation Complete!'));
  console.log(chalk.bold.green('━'.repeat(60)) + '\n');

  if (result.installed.aliases) {
    console.log(chalk.bold('Installed aliases:'));
    console.log('  ' + chalk.cyan('git-sw-list') + ' - List all skip-worktree files');
    console.log('  ' + chalk.cyan('git-sw') + ' - Add modified files to skip-worktree');
    console.log('  ' + chalk.cyan('git-unsw') + ' - Remove all files from skip-worktree');
    console.log('');
  }

  if (result.installed.prompt) {
    console.log(chalk.bold('Installed prompt function:'));
    console.log('  ' + chalk.cyan('git_skip_worktree_info()'));
    console.log('');

    if (result.instructions && result.instructions.length > 0) {
      console.log(chalk.bold('Notes:'));
      result.instructions.forEach(instruction => {
        console.log('  ' + chalk.yellow('•') + ' ' + instruction);
      });
      console.log('');
    }
  }

  console.log(chalk.bold('Installation details:'));
  console.log(`  Location: ${result.rcFile}`);
  if (result.backupFile) {
    console.log(`  Backup: ${result.backupFile}`);
  }
  console.log('');

  console.log(chalk.bold('To activate:'));
  console.log(`  ${chalk.cyan(`source ${result.rcFile}`)}`);
  console.log('  Or restart your terminal');
  console.log('');

  if (result.manualSteps && result.manualSteps.length > 0) {
    console.log(chalk.bold.yellow('⚠  Manual integration required:'));
    result.manualSteps.forEach(step => {
      console.log(`  ${step}`);
    });
    console.log('');
  }

  console.log(chalk.bold('To remove this installation:'));
  console.log(`  1. Open ${result.rcFile}`);
  console.log('  2. Find and delete the section marked with:');
  console.log(`     ${chalk.gray('# install-git-sw-plugin')}`);
  console.log(`     ${chalk.gray('# End install-git-sw-plugin')}`);
  console.log('');

  console.log(chalk.bold('Test it:'));
  console.log('  1. Navigate to a git repository');
  console.log('  2. Run: ' + chalk.cyan('git-sw-list') + ' (should show skip-worktree files)');
  if (result.installed.prompt) {
    console.log('  3. If you have skip-worktree files, the count will appear in your prompt');
  }
  console.log('');
}

/**
 * Shows error message
 * @param {Error} error - Error object
 */
function showError(error) {
  console.log('\n' + chalk.bold.red('━'.repeat(60)));
  console.log(chalk.bold.red('  ✗ Installation Failed'));
  console.log(chalk.bold.red('━'.repeat(60)) + '\n');
  console.log(chalk.red('Error: ') + error.message);
  console.log('');
}

/**
 * Shows info message
 * @param {string} message - Message to show
 */
function showInfo(message) {
  console.log(chalk.blue('ℹ') + '  ' + message);
}

/**
 * Shows warning message
 * @param {string} message - Message to show
 */
function showWarning(message) {
  console.log(chalk.yellow('⚠') + '  ' + message);
}

/**
 * Shows success message
 * @param {string} message - Message to show
 */
function showSuccess(message) {
  console.log(chalk.green('✓') + '  ' + message);
}

module.exports = {
  showWelcome,
  promptShellSelection,
  promptFeatureSelection,
  interactiveConfiguration,
  confirmInstallation,
  showCompletionMessage,
  showError,
  showInfo,
  showWarning,
  showSuccess
};
