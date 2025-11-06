#!/usr/bin/env node

const chalk = require('chalk');

const command = process.argv[2];

if (!command) {
  console.log('\n' + chalk.bold.cyan('Git Skip-Worktree Plugin'));
  console.log('\nUsage:');
  console.log('  ' + chalk.cyan('npx git-sw-plugin install') + '   - Install aliases and prompt info');
  console.log('  ' + chalk.cyan('npx git-sw-plugin uninstall') + ' - Uninstall from your shell');
  console.log('');
  process.exit(0);
}

if (command === 'install') {
  // Run the installer
  const { main, setupSignalHandlers, setupErrorHandlers } = require('../src/index');
  setupSignalHandlers();
  setupErrorHandlers();
  main();
} else if (command === 'uninstall') {
  // Run the uninstaller
  require('./uninstall');
} else {
  console.log('\n' + chalk.red('Unknown command: ') + command);
  console.log('\nAvailable commands:');
  console.log('  ' + chalk.cyan('install'));
  console.log('  ' + chalk.cyan('uninstall'));
  console.log('');
  process.exit(1);
}
