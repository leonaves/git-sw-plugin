const fs = require('fs');
const path = require('path');

class RCFileManager {
  constructor(rcPath, marker = 'install-git-sw-plugin') {
    this.rcPath = rcPath;
    this.marker = marker;
    this.backupPath = `${rcPath}.backup.${Date.now()}`;
  }

  /**
   * Checks if the RC file exists
   * @returns {boolean}
   */
  exists() {
    return fs.existsSync(this.rcPath);
  }

  /**
   * Validates that we can write to the RC file
   * @throws {Error} If file is not writable
   */
  validateWritable() {
    // If file doesn't exist, check if parent directory is writable
    if (!this.exists()) {
      const dir = path.dirname(this.rcPath);
      try {
        fs.accessSync(dir, fs.constants.W_OK);
      } catch (error) {
        throw new Error(`Cannot write to directory: ${dir}`);
      }
      return;
    }

    // File exists, check if it's writable
    try {
      fs.accessSync(this.rcPath, fs.constants.W_OK);
    } catch (error) {
      throw new Error(`No write permission for: ${this.rcPath}`);
    }
  }

  /**
   * Creates a backup of the RC file
   * @returns {string|null} Path to backup file or null if file doesn't exist
   */
  backup() {
    if (!this.exists()) {
      return null;
    }

    try {
      fs.copyFileSync(this.rcPath, this.backupPath);
      return this.backupPath;
    } catch (error) {
      throw new Error(`Failed to create backup: ${error.message}`);
    }
  }

  /**
   * Restores from backup
   * @returns {boolean} True if restored, false if no backup exists
   */
  restore() {
    if (!fs.existsSync(this.backupPath)) {
      return false;
    }

    try {
      fs.copyFileSync(this.backupPath, this.rcPath);
      return true;
    } catch (error) {
      throw new Error(`Failed to restore from backup: ${error.message}`);
    }
  }

  /**
   * Reads the RC file content
   * @returns {string} File content or empty string if file doesn't exist
   */
  read() {
    if (!this.exists()) {
      return '';
    }

    try {
      return fs.readFileSync(this.rcPath, 'utf8');
    } catch (error) {
      throw new Error(`Failed to read RC file: ${error.message}`);
    }
  }

  /**
   * Writes content to the RC file
   * @param {string} content - Content to write
   */
  write(content) {
    try {
      fs.writeFileSync(this.rcPath, content, 'utf8');
    } catch (error) {
      throw new Error(`Failed to write RC file: ${error.message}`);
    }
  }

  /**
   * Checks if our marker already exists in the file
   * @returns {boolean}
   */
  hasMarker() {
    const content = this.read();
    return content.includes(`# ${this.marker}`);
  }

  /**
   * Appends code to the end of the file with markers
   * @param {string} code - Code to append
   * @param {string} description - Optional description of what's being added
   */
  append(code, description = null) {
    this.validateWritable();

    if (this.hasMarker()) {
      throw new Error('Configuration already exists. Please remove it manually first.');
    }

    this.backup();

    const content = this.read();
    const header = description
      ? `# ${this.marker}: ${description}`
      : `# ${this.marker}`;

    const block = `\n${header}\n${code}\n# End ${this.marker}\n`;

    this.write(content + block);
  }

  /**
   * Inserts code after a specific line pattern
   * @param {string} targetPattern - Pattern to search for
   * @param {string} code - Code to insert
   * @param {string} description - Optional description
   * @returns {boolean} True if inserted, false if target not found
   */
  insertAfter(targetPattern, code, description = null) {
    this.validateWritable();

    if (this.hasMarker()) {
      throw new Error('Configuration already exists. Please remove it manually first.');
    }

    this.backup();

    const content = this.read();
    const lines = content.split('\n');
    const targetIndex = lines.findIndex(line => line.includes(targetPattern));

    if (targetIndex === -1) {
      return false;
    }

    const header = description
      ? `# ${this.marker}: ${description}`
      : `# ${this.marker}`;

    const insertLines = [
      header,
      ...code.split('\n'),
      `# End ${this.marker}`
    ];

    lines.splice(targetIndex + 1, 0, ...insertLines);
    this.write(lines.join('\n'));

    return true;
  }

  /**
   * Inserts code before a specific line pattern
   * @param {string} targetPattern - Pattern to search for
   * @param {string} code - Code to insert
   * @param {string} description - Optional description
   * @returns {boolean} True if inserted, false if target not found
   */
  insertBefore(targetPattern, code, description = null) {
    this.validateWritable();

    if (this.hasMarker()) {
      throw new Error('Configuration already exists. Please remove it manually first.');
    }

    this.backup();

    const content = this.read();
    const lines = content.split('\n');
    const targetIndex = lines.findIndex(line => line.includes(targetPattern));

    if (targetIndex === -1) {
      return false;
    }

    const header = description
      ? `# ${this.marker}: ${description}`
      : `# ${this.marker}`;

    const insertLines = [
      header,
      ...code.split('\n'),
      `# End ${this.marker}`
    ];

    lines.splice(targetIndex, 0, ...insertLines);
    this.write(lines.join('\n'));

    return true;
  }

  /**
   * Removes all code blocks marked with our marker
   * @returns {boolean} True if something was removed
   */
  remove() {
    if (!this.exists()) {
      return false;
    }

    this.backup();

    const content = this.read();
    const startMarker = `# ${this.marker}`;
    const endMarker = `# End ${this.marker}`;

    // Match everything between markers (including the markers themselves)
    const regex = new RegExp(
      `${escapeRegex(startMarker)}[\\s\\S]*?${escapeRegex(endMarker)}\\n?`,
      'g'
    );

    const newContent = content.replace(regex, '');

    if (newContent === content) {
      return false; // Nothing was removed
    }

    this.write(newContent);
    return true;
  }

  /**
   * Finds all lines matching a pattern
   * @param {string} pattern - Pattern to search for
   * @returns {Array<{line: string, index: number}>}
   */
  findLines(pattern) {
    const content = this.read();
    const lines = content.split('\n');
    const results = [];

    lines.forEach((line, index) => {
      if (line.includes(pattern)) {
        results.push({ line, index });
      }
    });

    return results;
  }

  /**
   * Replaces a line matching a pattern
   * @param {string} pattern - Pattern to search for
   * @param {string} newLine - New line content
   * @returns {boolean} True if replaced
   */
  replaceLine(pattern, newLine) {
    this.validateWritable();
    this.backup();

    const content = this.read();
    const lines = content.split('\n');
    const targetIndex = lines.findIndex(line => line.includes(pattern));

    if (targetIndex === -1) {
      return false;
    }

    lines[targetIndex] = newLine;
    this.write(lines.join('\n'));

    return true;
  }
}

/**
 * Escapes special regex characters
 * @param {string} str - String to escape
 * @returns {string}
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = RCFileManager;
