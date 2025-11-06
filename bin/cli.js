#!/usr/bin/env node

const { main, setupSignalHandlers, setupErrorHandlers } = require('../src/index');

// Setup handlers
setupSignalHandlers();
setupErrorHandlers();

// Run the CLI
main().catch((error) => {
  console.error('Fatal error:', error.message);
  process.exit(1);
});
