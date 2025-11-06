#!/usr/bin/env node

const { uninstall, findInstallations } = require('../src/uninstaller');
const { Select, Confirm } = require('enquirer');
const chalk = require('chalk');

async function main() {
  try {
    console.log('\n' + chalk.bold.cyan('━'.repeat(60)));
    console.log(chalk.bold.cyan('  Git Skip-Worktree Plugin Uninstaller'));
    console.log(chalk.bold.cyan('━'.repeat(60)) + '\n');

    // Find installations
    console.log(chalk.blue('ℹ') + '  Searching for installations...\n');
    const installations = findInstallations();

    if (installations.length === 0) {
      console.log(chalk.yellow('⚠') + '  No installations found.');
      console.log('');
      process.exit(0);
    }

    console.log(chalk.green('✓') + '  Found installations in:');
    installations.forEach(file => {
      console.log(`  - ${file}`);
    });
    console.log('');

    // Select which one to uninstall
    let fileToUninstall;
    if (installations.length === 1) {
      fileToUninstall = installations[0];
    } else {
      const prompt = new Select({
        name: 'file',
        message: 'Which installation would you like to uninstall?',
        choices: installations
      });
      fileToUninstall = await prompt.run();
    }

    // Confirm
    const confirmPrompt = new Confirm({
      name: 'confirm',
      message: `Uninstall from ${fileToUninstall}?`,
      initial: true
    });

    const confirmed = await confirmPrompt.run();

    if (!confirmed) {
      console.log('\n' + chalk.yellow('Uninstall cancelled.'));
      console.log('');
      process.exit(0);
    }

    // Perform uninstall
    console.log('\n' + chalk.blue('ℹ') + '  Uninstalling...\n');
    const result = uninstall(fileToUninstall);

    // Show success
    console.log(chalk.bold.green('━'.repeat(60)));
    console.log(chalk.bold.green('  ✓ Uninstall Complete!'));
    console.log(chalk.bold.green('━'.repeat(60)) + '\n');

    console.log(chalk.bold('Details:'));
    console.log(`  File: ${result.rcFile}`);
    console.log(`  Backup: ${result.backupFile}`);
    console.log(`  Removed: ${result.removedLines} lines`);
    console.log('');

    console.log(chalk.bold('To activate:'));
    console.log(`  ${chalk.cyan(`source ${result.rcFile}`)}`);
    console.log('  Or restart your terminal');
    console.log('');

  } catch (error) {
    console.log('\n' + chalk.bold.red('━'.repeat(60)));
    console.log(chalk.bold.red('  ✗ Uninstall Failed'));
    console.log(chalk.bold.red('━'.repeat(60)) + '\n');
    console.log(chalk.red('Error: ') + error.message);
    console.log('');
    process.exit(1);
  }
}

// Handle Ctrl+C
process.on('SIGINT', () => {
  console.log('\n\nUninstall cancelled by user.');
  process.exit(0);
});

main();
