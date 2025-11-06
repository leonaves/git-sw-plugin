const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const chalk = require('chalk');

// Debug logging
const debugLog = path.join(os.homedir(), 'install-git-sw-plugin-prompt-debug.log');
function debug(msg) {
  try {
    fs.appendFileSync(debugLog, `${new Date().toISOString()} ${msg}\n`);
  } catch (e) {}
}

// Cache for the base prompt template
let cachedPromptTemplate = null;
let cachedShell = null;
let cachedRcFile = null;

/**
 * Attempts to generate a preview using the user's actual prompt
 * @param {string} shell - Shell type
 * @param {string} rcFile - Path to RC file
 * @param {object} config - Skip-worktree configuration
 * @returns {Promise<string|null>} Preview or null if failed
 */
async function generateRealPromptPreview(shell, rcFile, config) {
  try {
    debug(`=== generateRealPromptPreview called ===`);
    debug(`Shell: ${shell}, RC file: ${rcFile}`);
    debug(`Config: ${JSON.stringify(config)}`);

    // Check if we have a cached template
    if (cachedPromptTemplate && cachedShell === shell && cachedRcFile === rcFile) {
      debug('Using cached template');
      // Use cached template and do string replacement
      return injectIntoTemplate(cachedPromptTemplate, config);
    }

    debug('No cache, generating new preview');

    // Build the skip-worktree function code
    const { buildBashFunction, buildZshFunction, buildOhMyZshSegment } = require('./prompt-builder');

    let functionCode;
    if (shell === 'bash') {
      functionCode = buildBashFunction(config);
    } else {
      // For zsh, check if it's oh-my-zsh
      const isOhMyZsh = rcFile.includes('.oh-my-zsh') || rcFile.includes('oh-my-zsh');
      functionCode = isOhMyZsh
        ? buildOhMyZshSegment(config)
        : buildZshFunction(config);
    }

    // Create a temporary test script
    const testScript = buildTestScript(shell, rcFile, functionCode);
    debug(`Test script:\n${testScript}`);

    // Execute it
    const result = await executeInShell(shell, testScript);

    if (result && result.trim()) {
      // Cache this as the template
      cachedPromptTemplate = result.trim();
      cachedShell = shell;
      cachedRcFile = rcFile;

      return cachedPromptTemplate;
    }

    return null;
  } catch (error) {
    // Silently fail and return null for fallback
    return null;
  }
}

/**
 * Maps color names to ANSI codes
 */
const COLOR_TO_ANSI = {
  // Foreground colors
  fg: {
    black: '30',
    red: '31',
    green: '32',
    yellow: '33',
    blue: '34',
    magenta: '35',
    cyan: '36',
    white: '37'
  },
  // Background colors
  bg: {
    black: '40',
    red: '41',
    green: '42',
    yellow: '43',
    blue: '44',
    magenta: '45',
    cyan: '46',
    white: '47'
  }
};

/**
 * Injects skip-worktree info into cached template
 * @param {string} template - Cached prompt template
 * @param {object} config - Configuration
 * @returns {string} Updated prompt
 */
function injectIntoTemplate(template, config) {
  const { icon, bgColor, fgColor, colorStyle } = config;

  // Build the new display text
  let displayText;
  if (icon === '' || icon === null) {
    displayText = 'SW:3';
  } else {
    displayText = `${icon} SW:3`;
  }

  debug(`Replacing with: ${displayText}, bgColor: ${bgColor}, fgColor: ${fgColor}`);

  // Find " SW:" in the template
  const swIndex = template.indexOf(' SW:');
  if (swIndex === -1) {
    debug('Could not find " SW:" in template');
    return template;
  }

  debug(`Found " SW:" at index ${swIndex}`);

  // Look backwards to find ANSI codes and icon start
  let startIndex = swIndex;
  let ansiStart = swIndex;

  // First, check for icon right before " SW:"
  const allIcons = ['🔒', '⏭', '🚫', '⊗', '●'];
  let foundIcon = false;

  for (const testIcon of allIcons) {
    const testStart = swIndex - testIcon.length;
    if (testStart >= 0 && template.substring(testStart, swIndex) === testIcon) {
      startIndex = testStart;
      foundIcon = true;
      debug(`Found icon "${testIcon}" at index ${testStart}`);
      break;
    }
  }

  if (!foundIcon) {
    // No icon found, just replace from " SW:"
    startIndex = swIndex + 1; // Skip the leading space
    debug('No icon found, replacing from SW: position');
  }

  // Now look backwards from startIndex to find ANSI codes
  // ANSI codes look like \x1b[XXm where XX is 30-37 (fg) or 40-47 (bg)
  let searchPos = startIndex - 1;
  const ansiPattern = /\x1b\[(\d+)m/g;

  // Search backwards up to 20 chars for ANSI codes
  const searchStart = Math.max(0, startIndex - 20);
  const beforeText = template.substring(searchStart, startIndex);

  // Find all ANSI codes in this section
  let lastAnsiEnd = 0;
  let match;
  const beforeRegex = /\x1b\[(\d+)m/g;
  while ((match = beforeRegex.exec(beforeText)) !== null) {
    lastAnsiEnd = match.index + match[0].length;
  }

  // ansiStart is where the ANSI codes begin
  ansiStart = searchStart + lastAnsiEnd;

  debug(`ANSI codes start at index ${ansiStart}`);
  debug(`Content starts at index ${startIndex}`);

  // Find the end - right after the digit(s) following "SW:"
  let endIndex = swIndex + 4; // Start after " SW:"
  while (endIndex < template.length && /\d/.test(template[endIndex])) {
    endIndex++;
  }

  // Also look for reset code (\x1b[0m) after the text
  const afterText = template.substring(endIndex, endIndex + 10);
  const resetMatch = afterText.match(/\x1b\[0m/);
  if (resetMatch) {
    endIndex = endIndex + resetMatch.index + resetMatch[0].length;
    debug(`Found reset code, extending end to ${endIndex}`);
  }

  debug(`Replacing from index ${ansiStart} to ${endIndex}`);
  debug(`Old text: "${template.substring(ansiStart, endIndex)}"`);

  // Build new ANSI codes based on config
  let newDisplay = '';

  if (colorStyle === 'plain' || (!bgColor && !fgColor)) {
    // No colors
    newDisplay = displayText;
  } else {
    // Build ANSI codes
    let codes = [];
    if (bgColor && COLOR_TO_ANSI.bg[bgColor]) {
      codes.push(`\x1b[${COLOR_TO_ANSI.bg[bgColor]}m`);
    }
    if (fgColor && COLOR_TO_ANSI.fg[fgColor]) {
      codes.push(`\x1b[${COLOR_TO_ANSI.fg[fgColor]}m`);
    }

    const prefix = codes.join('');
    const suffix = (codes.length > 0) ? '\x1b[0m' : '';

    newDisplay = prefix + displayText + suffix;
  }

  debug(`New display with codes: ${JSON.stringify(newDisplay)}`);

  // Build the new template
  const before = template.substring(0, ansiStart);
  const after = template.substring(endIndex);
  const updated = before + newDisplay + after;

  debug(`New template length: ${updated.length} (was ${template.length})`);

  return updated;
}

/**
 * Builds a test script to preview the prompt
 * @param {string} shell - Shell type
 * @param {string} rcFile - RC file path
 * @param {string} functionCode - Skip-worktree function
 * @returns {string} Test script
 */
function buildTestScript(shell, rcFile, functionCode) {
  if (shell === 'bash') {
    return `
# Source the RC file
source "${rcFile}" 2>/dev/null || true

# Define our function
${functionCode}

# Mock git to return fake data for preview
git() {
  if [[ "$1" == "rev-parse" && "$2" == "--git-dir" ]]; then
    echo ".git"
    return 0
  fi
  if [[ "$1" == "ls-files" && "$2" == "-v" ]]; then
    echo "S file1.js"
    echo "S file2.js"
    echo "S file3.js"
    return 0
  fi
  command git "$@"
}

# Create a fake git prompt directory
cd /tmp 2>/dev/null || cd ~

# Try to get the prompt
# Evaluate PS1 to expand it
eval "echo \\"$PS1\\""
`;
  } else {
    // zsh
    return `
# Disable auto-update
export DISABLE_AUTO_UPDATE="true"

# Source the RC file fully
source "${rcFile}" 2>/dev/null || true

# Define our skip-worktree function
${functionCode}

# Add to BULLETTRAIN_PROMPT_ORDER if it exists
if [[ -n "\${BULLETTRAIN_PROMPT_ORDER[@]}" ]]; then
  # Check if gitskipworktree is not already in the array
  if [[ ! "\${BULLETTRAIN_PROMPT_ORDER[@]}" =~ "gitskipworktree" ]]; then
    # Find index of 'git' and insert after it
    local order=("\${BULLETTRAIN_PROMPT_ORDER[@]}")
    local new_order=()
    for item in "\${order[@]}"; do
      new_order+=("$item")
      if [[ "$item" == "git" ]]; then
        new_order+=("gitskipworktree")
      fi
    done
    BULLETTRAIN_PROMPT_ORDER=("\${new_order[@]}")
  fi
fi

# Enable prompt substitution
setopt prompt_subst 2>/dev/null || true

# Mock git to return fake data for preview
git() {
  if [[ "$1" == "rev-parse" && "$2" == "--git-dir" ]]; then
    echo ".git"
    return 0
  fi
  if [[ "$1" == "ls-files" && "$2" == "-v" ]]; then
    echo "S file1.js"
    echo "S file2.js"
    echo "S file3.js"
    return 0
  fi
  command git "$@"
}

# Create a fake git environment
cd /tmp 2>/dev/null || cd ~
export USER=\${USER:-"user"}
export HOST=\${HOST:-"host"}

# Mock common git prompt functions
if (( \${+functions[git_prompt_info]} )); then
  git_prompt_info() { echo " (main)" }
fi

if (( \${+functions[git_prompt_status]} )); then
  git_prompt_status() { echo "" }
fi

# For bullet-train themes, manually build prompt by calling segments
if (( \${+functions[build_prompt]} )); then
  # Build each segment in order
  local prompt_output=""
  for segment in "\${BULLETTRAIN_PROMPT_ORDER[@]}"; do
    if (( \${+functions[prompt_$segment]} )); then
      prompt_output+="\$(prompt_$segment)"
    fi
  done
  # Expand and print
  print -P "\$prompt_output"
elif [[ -n "$PROMPT" ]]; then
  # Use print -P to fully expand the prompt
  print -P "$PROMPT" 2>/dev/null
else
  # Fallback
  echo "~ ❯"
fi
`;
  }
}

/**
 * Executes script in a shell
 * @param {string} shell - Shell type
 * @param {string} script - Script to execute
 * @returns {Promise<string|null>} Output or null
 */
function executeInShell(shell, script) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      resolve(null);
    }, 5000); // 5 second timeout for oh-my-zsh to load

    const shellArgs = shell === 'bash'
      ? ['-c', script]
      : ['-i', '-c', script];  // -i for interactive mode (loads oh-my-zsh properly)

    const proc = spawn(shell, shellArgs, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        // Disable Oh-My-Zsh auto-update
        DISABLE_AUTO_UPDATE: 'true'
      }
    });

    let output = '';
    let errorOutput = '';

    proc.stdout.on('data', (data) => {
      output += data.toString();
    });

    proc.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    proc.on('error', (err) => {
      debug(`Shell error: ${err.message}`);
      clearTimeout(timeout);
      resolve(null);
    });

    proc.on('close', (code) => {
      clearTimeout(timeout);

      debug(`Shell exited with code ${code}`);
      debug(`Full output length: ${output.length}`);
      debug(`Full output: ${JSON.stringify(output)}`);
      debug(`Error output: ${errorOutput}`);

      // Don't filter or strip - keep everything including ANSI codes
      const lines = output.split('\n').filter(l => l.length > 0);
      debug(`Number of lines: ${lines.length}`);
      lines.forEach((line, i) => debug(`Line ${i}: ${JSON.stringify(line)}`));

      if (lines.length === 0) {
        debug('No lines found');
        resolve(null);
        return;
      }

      // Filter out lines with unexpanded zsh codes (containing %{ or %K{ etc)
      // These are the raw prompt before expansion - we want the rendered version
      const renderedLines = lines.filter(line => {
        // Keep lines that have ANSI codes (\u001b[) or plain text
        // Skip lines with zsh format codes (%{, %K{, %F{, etc)
        const hasZshCodes = line.includes('%{') || line.includes('%K{') || line.includes('%F{');
        return !hasZshCodes;
      });

      debug(`Filtered to ${renderedLines.length} rendered lines`);
      renderedLines.forEach((line, i) => debug(`Rendered line ${i}: ${JSON.stringify(line)}`));

      if (renderedLines.length === 0) {
        debug('No rendered lines found');
        resolve(null);
        return;
      }

      // Join the rendered lines
      const promptLine = renderedLines.join('\n');
      debug(`Final prompt: ${JSON.stringify(promptLine)}`);

      if (promptLine && promptLine.length > 0) {
        resolve(promptLine);
      } else {
        debug('No prompt found, resolving null');
        resolve(null);
      }
    });
  });
}

/**
 * Main function with fallback
 * @param {string} shell - Shell type
 * @param {string} rcFile - RC file path
 * @param {object} config - Configuration
 * @returns {Promise<{preview: string, isReal: boolean}>}
 */
async function generatePromptPreview(shell, rcFile, config) {
  // Try real preview first
  const realPreview = await generateRealPromptPreview(shell, rcFile, config);

  if (realPreview) {
    // We got a real preview!
    // Don't strip ANSI codes - we want the colors
    // Just validate it's reasonable length
    if (realPreview.length > 0 && realPreview.length < 1000) {
      return {
        preview: realPreview,
        isReal: true
      };
    }
  }

  // Fall back to mock preview
  const { createMockPreview } = require('./preview');
  return {
    preview: createMockPreview(config, shell),
    isReal: false
  };
}

/**
 * Resets the cached prompt template
 */
function resetCache() {
  cachedPromptTemplate = null;
  cachedShell = null;
  cachedRcFile = null;
}

module.exports = {
  generatePromptPreview,
  generateRealPromptPreview,
  resetCache
};
