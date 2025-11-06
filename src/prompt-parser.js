const fs = require('fs');

/**
 * Parses the RC file to extract prompt configuration
 * @param {string} rcPath - Path to RC file
 * @param {string} shell - Shell type ('bash' or 'zsh')
 * @returns {object} Prompt configuration details
 */
function parsePromptConfig(rcPath, shell) {
  if (!fs.existsSync(rcPath)) {
    return {
      hasPrompt: false,
      promptVariable: null,
      promptValue: null,
      hasGitInfo: false,
      shell
    };
  }

  const content = fs.readFileSync(rcPath, 'utf8');
  const promptVariable = shell === 'bash' ? 'PS1' : 'PROMPT';

  const result = {
    hasPrompt: false,
    promptVariable,
    promptValue: null,
    hasGitInfo: false,
    hasPromptCommand: false,
    hasPrecmd: false,
    hasPromptSubst: false,
    promptOrderArray: null,
    shell
  };

  // Check for prompt variable assignment
  const promptRegex = shell === 'bash'
    ? /PS1\s*=\s*['"](.+?)['"]/
    : /PROMPT\s*=\s*['"](.+?)['"]/;

  const promptMatch = content.match(promptRegex);
  if (promptMatch) {
    result.hasPrompt = true;
    result.promptValue = promptMatch[1];
  }

  // Check for git-related prompt functions
  const gitPatterns = [
    'git_prompt',
    'git-prompt',
    '__git_ps1',
    'vcs_info',
    'git_branch',
    'parse_git_branch'
  ];

  result.hasGitInfo = gitPatterns.some(pattern =>
    content.toLowerCase().includes(pattern.toLowerCase())
  );

  // Bash-specific: Check for PROMPT_COMMAND
  if (shell === 'bash') {
    result.hasPromptCommand = content.includes('PROMPT_COMMAND');
  }

  // Zsh-specific checks
  if (shell === 'zsh') {
    // Check for prompt_subst
    result.hasPromptSubst = content.includes('setopt prompt_subst') ||
                            content.includes('setopt PROMPT_SUBST');

    // Check for precmd
    result.hasPrecmd = content.includes('precmd()') ||
                       content.includes('precmd_functions');

    // Check for BULLETTRAIN_PROMPT_ORDER or similar
    const orderMatch = content.match(/BULLETTRAIN_PROMPT_ORDER\s*=\s*\(([\s\S]*?)\)/);
    if (orderMatch) {
      result.promptOrderArray = 'BULLETTRAIN_PROMPT_ORDER';
    }

    // Check for POWERLEVEL9K
    if (content.includes('POWERLEVEL9K_LEFT_PROMPT_ELEMENTS') ||
        content.includes('POWERLEVEL9K_RIGHT_PROMPT_ELEMENTS')) {
      result.promptOrderArray = 'POWERLEVEL9K';
    }
  }

  return result;
}

/**
 * Parses a theme file to understand its structure
 * @param {string} themeFilePath - Path to theme file
 * @returns {object} Theme structure information
 */
function parseThemeFile(themeFilePath) {
  if (!fs.existsSync(themeFilePath)) {
    return {
      hasPromptSegment: false,
      hasGitInfo: false,
      themeType: 'unknown'
    };
  }

  const content = fs.readFileSync(themeFilePath, 'utf8');

  const result = {
    hasPromptSegment: false,
    hasGitInfo: false,
    themeType: 'unknown',
    hasPromptOrderArray: false,
    promptOrderArrayName: null
  };

  // Check for prompt_segment function (agnoster, bullet-train style)
  if (content.includes('prompt_segment')) {
    result.hasPromptSegment = true;
    result.themeType = 'segmented';
  }

  // Check for git prompt functions
  const gitPatterns = [
    'git_prompt_info',
    'git_prompt_status',
    'git_super_status',
    'vcs_info'
  ];

  result.hasGitInfo = gitPatterns.some(pattern => content.includes(pattern));

  // Check for prompt order arrays
  if (content.includes('BULLETTRAIN_PROMPT_ORDER')) {
    result.hasPromptOrderArray = true;
    result.promptOrderArrayName = 'BULLETTRAIN_PROMPT_ORDER';
  } else if (content.includes('POWERLEVEL9K_LEFT_PROMPT_ELEMENTS')) {
    result.hasPromptOrderArray = true;
    result.promptOrderArrayName = 'POWERLEVEL9K_LEFT_PROMPT_ELEMENTS';
  }

  return result;
}

/**
 * Finds where git prompt info appears in a prompt string
 * @param {string} promptValue - The prompt string
 * @param {string} shell - Shell type
 * @returns {number} Index of git info, or -1 if not found
 */
function findGitPromptLocation(promptValue, shell) {
  if (!promptValue) return -1;

  const gitPatterns = [
    '$(git_prompt',
    '${vcs_info',
    '$(__git_ps1',
    '$(parse_git_branch',
    '$(git_branch'
  ];

  for (const pattern of gitPatterns) {
    const index = promptValue.indexOf(pattern);
    if (index !== -1) {
      // Find the end of this command substitution
      let parenCount = 0;
      let endIndex = index;
      for (let i = index; i < promptValue.length; i++) {
        if (promptValue[i] === '(') parenCount++;
        if (promptValue[i] === ')') {
          parenCount--;
          if (parenCount === 0) {
            endIndex = i + 1;
            break;
          }
        }
      }
      return endIndex;
    }
  }

  return -1;
}

/**
 * Determines the best strategy for inserting skip-worktree info
 * @param {object} rcConfig - RC file configuration
 * @param {object} themeConfig - Theme configuration (if applicable)
 * @returns {object} Installation strategy
 */
function determineInstallationStrategy(rcConfig, themeConfig = null) {
  const strategy = {
    type: 'unknown',
    confidence: 'low',
    details: {}
  };

  // Strategy 1: Oh-My-Zsh with prompt order array (highest confidence)
  if (rcConfig.shell === 'zsh' && rcConfig.promptOrderArray) {
    strategy.type = 'prompt_order_array';
    strategy.confidence = 'high';
    strategy.details.arrayName = rcConfig.promptOrderArray;
    strategy.details.insertAfter = 'git';
    return strategy;
  }

  // Strategy 2: Theme file with prompt_segment (high confidence)
  if (themeConfig && themeConfig.hasPromptSegment) {
    strategy.type = 'theme_segment';
    strategy.confidence = 'high';
    strategy.details.themeType = themeConfig.themeType;
    return strategy;
  }

  // Strategy 3: Direct prompt modification (medium confidence)
  if (rcConfig.hasPrompt && rcConfig.promptValue) {
    strategy.type = 'direct_prompt';
    strategy.confidence = 'medium';

    if (rcConfig.hasGitInfo) {
      const gitLocation = findGitPromptLocation(rcConfig.promptValue, rcConfig.shell);
      strategy.details.insertAfterGit = gitLocation !== -1;
      strategy.details.gitLocation = gitLocation;
    } else {
      strategy.details.insertAtEnd = true;
    }

    return strategy;
  }

  // Strategy 4: PROMPT_COMMAND or precmd (medium confidence)
  if (rcConfig.shell === 'bash' && rcConfig.hasPromptCommand) {
    strategy.type = 'prompt_command';
    strategy.confidence = 'medium';
    return strategy;
  }

  if (rcConfig.shell === 'zsh' && rcConfig.hasPrecmd) {
    strategy.type = 'precmd';
    strategy.confidence = 'medium';
    return strategy;
  }

  // Strategy 5: Fallback - just add function and provide instructions
  strategy.type = 'manual';
  strategy.confidence = 'low';
  strategy.details.reason = rcConfig.hasPrompt
    ? 'Complex prompt structure detected'
    : 'No prompt configuration found';

  return strategy;
}

/**
 * Extracts the BULLETTRAIN_PROMPT_ORDER array from RC content
 * @param {string} content - RC file content
 * @returns {Array<string>|null} Array items or null
 */
function extractPromptOrderArray(content) {
  const match = content.match(/BULLETTRAIN_PROMPT_ORDER\s*=\s*\(([\s\S]*?)\)/);
  if (!match) return null;

  const arrayContent = match[1];
  const items = arrayContent
    .split(/\s+/)
    .map(item => item.trim())
    .filter(item => item && !item.startsWith('#'));

  return items;
}

/**
 * Checks if a custom prompt function already exists
 * @param {string} rcContent - RC file content
 * @param {string} functionName - Function name to check
 * @returns {boolean}
 */
function hasCustomPromptFunction(rcContent, functionName) {
  const patterns = [
    new RegExp(`function\\s+${functionName}\\s*\\(`),
    new RegExp(`${functionName}\\s*\\(\\s*\\)\\s*\\{`),
    new RegExp(`prompt_${functionName}\\s*\\(\\s*\\)\\s*\\{`)
  ];

  return patterns.some(pattern => pattern.test(rcContent));
}

module.exports = {
  parsePromptConfig,
  parseThemeFile,
  findGitPromptLocation,
  determineInstallationStrategy,
  extractPromptOrderArray,
  hasCustomPromptFunction
};
