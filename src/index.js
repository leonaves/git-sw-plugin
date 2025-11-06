const { detectShellEnvironment } = require('./shell-detector');
const { install, validateEnvironment, generateInstallationSummary } = require('./installer');
const {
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
} = require('./ui');

/**
 * Main application flow
 */
async function main() {
  try {
    // Show welcome message
    showWelcome();

    // Detect shell environment
    showInfo('Detecting shell environment...');
    let shellEnv = detectShellEnvironment();

    // If detection failed, prompt user
    if (shellEnv.shell === 'unknown') {
      showWarning('Could not auto-detect shell.');
      const selectedShell = await promptShellSelection();

      // Re-detect with user's selection
      process.env.SHELL = selectedShell;
      shellEnv = detectShellEnvironment();
      shellEnv.shell = selectedShell;
    }

    showSuccess(`Detected shell: ${shellEnv.shell}`);

    if (shellEnv.existingRCFile) {
      showSuccess(`Found RC file: ${shellEnv.existingRCFile}`);
    } else {
      showWarning(`No RC file found. Will use: ${shellEnv.rcFiles[0]}`);
    }

    if (shellEnv.isOhMyZsh) {
      showInfo(`Oh-My-Zsh detected${shellEnv.theme ? ` (theme: ${shellEnv.theme})` : ''}`);
    }

    console.log('');

    // Validate environment
    try {
      validateEnvironment(shellEnv);
    } catch (error) {
      showError(error);
      process.exit(1);
    }

    // Prompt for features
    const features = await promptFeatureSelection();

    if (!features.aliases && !features.prompt) {
      showWarning('No features selected. Exiting.');
      process.exit(0);
    }

    // If prompt feature selected, get configuration
    let promptConfig = null;
    if (features.prompt) {
      promptConfig = await interactiveConfiguration(shellEnv.shell, shellEnv.existingRCFile);
    }

    // Generate summary and confirm
    const summary = generateInstallationSummary(shellEnv, features, promptConfig);
    const confirmed = await confirmInstallation(summary);

    if (!confirmed) {
      showWarning('Installation cancelled.');
      process.exit(0);
    }

    // Perform installation
    console.log('');
    showInfo('Installing...');

    const result = await install({
      shellEnv,
      features,
      promptConfig
    });

    // Show completion message
    showCompletionMessage(result);

  } catch (error) {
    showError(error);
    process.exit(1);
  }
}

/**
 * Handles graceful shutdown
 */
function setupSignalHandlers() {
  process.on('SIGINT', () => {
    console.log('\n\nInstallation cancelled by user.');
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.log('\n\nInstallation terminated.');
    process.exit(0);
  });
}

/**
 * Handles uncaught errors
 */
function setupErrorHandlers() {
  process.on('uncaughtException', (error) => {
    console.error('\nUnexpected error:', error.message);
    console.error('Please report this issue with the error details above.');
    process.exit(1);
  });

  process.on('unhandledRejection', (error) => {
    console.error('\nUnhandled rejection:', error);
    console.error('Please report this issue with the error details above.');
    process.exit(1);
  });
}

// Export main function for CLI
module.exports = {
  main,
  setupSignalHandlers,
  setupErrorHandlers
};
