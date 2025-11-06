const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Uninstalls git skip-worktree plugin from RC file
 * @param {string} rcFile - Path to RC file
 * @returns {object} Result with success status and details
 */
function uninstall(rcFile) {
  // Check if file exists
  if (!fs.existsSync(rcFile)) {
    throw new Error(`RC file not found: ${rcFile}`);
  }

  // Read the file
  const content = fs.readFileSync(rcFile, 'utf8');

  // Check if installation exists
  const startMarker = '# install-git-sw-plugin:';
  const endMarker = '# End install-git-sw-plugin';

  if (!content.includes(startMarker)) {
    throw new Error('No installation found in RC file. Nothing to uninstall.');
  }

  // Create backup
  const backupFile = `${rcFile}.backup-${Date.now()}`;
  fs.writeFileSync(backupFile, content, 'utf8');

  // Remove the installation section
  const lines = content.split('\n');
  const newLines = [];
  let inInstallSection = false;
  let removedLines = 0;

  for (const line of lines) {
    if (line.includes(startMarker)) {
      inInstallSection = true;
      removedLines++;
      continue;
    }

    if (line.includes(endMarker)) {
      inInstallSection = false;
      removedLines++;
      continue;
    }

    if (inInstallSection) {
      removedLines++;
      continue;
    }

    newLines.push(line);
  }

  // Write the new content
  fs.writeFileSync(rcFile, newLines.join('\n'), 'utf8');

  return {
    success: true,
    rcFile,
    backupFile,
    removedLines
  };
}

/**
 * Detects RC files that might have installations
 * @returns {Array<string>} List of RC files with installations
 */
function findInstallations() {
  const home = os.homedir();
  const possibleFiles = [
    path.join(home, '.zshrc'),
    path.join(home, '.bashrc'),
    path.join(home, '.bash_profile')
  ];

  const foundInstallations = [];

  for (const file of possibleFiles) {
    if (fs.existsSync(file)) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('# install-git-sw-plugin:')) {
        foundInstallations.push(file);
      }
    }
  }

  return foundInstallations;
}

module.exports = {
  uninstall,
  findInstallations
};
