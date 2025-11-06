/**
 * Builds prompt code for displaying git skip-worktree info
 */

/**
 * Builds git aliases code (shell-agnostic)
 * @returns {string} Alias definitions
 */
function buildAliases() {
  return `# Git skip-worktree aliases
alias git-sw-list='git ls-files -v | grep "^S"'
alias git-sw='git status --short | grep "^ M" | cut -c 4- | xargs -r git update-index --skip-worktree'
alias git-unsw='git ls-files -v | grep "^S" | cut -c 3- | xargs -r git update-index --no-skip-worktree'`;
}

/**
 * Builds a bash PS1 function for skip-worktree info
 * @param {object} config - Configuration options
 * @param {string} config.icon - Icon/emoji to display
 * @param {string} config.colorStyle - 'colored' or 'plain'
 * @param {string} config.bgColor - Background color code (30-37)
 * @param {string} config.fgColor - Foreground color code (30-37)
 * @returns {string} Bash function code
 */
function buildBashFunction(config) {
  const { icon, colorStyle, bgColor, fgColor } = config;

  // Build the display format
  const displayFormat = (icon === '' || icon === null)
    ? 'SW:\${skip_count}'
    : `${icon} SW:\${skip_count}`;

  if (colorStyle === 'plain') {
    return `git_skip_worktree_info() {
  if git rev-parse --git-dir > /dev/null 2>&1; then
    local skip_count=$(git ls-files -v 2>/dev/null | grep '^S' | wc -l | tr -d ' ')
    if [ "$skip_count" -gt 0 ]; then
      echo -ne "${displayFormat} "
    fi
  fi
}`;
  }

  // Colored version
  const bg = bgColor ? `\\e[${bgColor}m` : '';
  const fg = fgColor ? `\\e[${fgColor}m` : '';
  const reset = (bg || fg) ? '\\e[0m' : '';

  const colorPrefix = (bg || fg) ? `\\[${bg}${fg}\\]` : '';
  const colorSuffix = (bg || fg) ? `\\[${reset}\\]` : '';

  return `git_skip_worktree_info() {
  if git rev-parse --git-dir > /dev/null 2>&1; then
    local skip_count=$(git ls-files -v 2>/dev/null | grep '^S' | wc -l | tr -d ' ')
    if [ "$skip_count" -gt 0 ]; then
      echo -ne "${colorPrefix}${displayFormat}${colorSuffix} "
    fi
  fi
}`;
}

/**
 * Builds a zsh PROMPT function for skip-worktree info
 * @param {object} config - Configuration options
 * @param {string} config.icon - Icon/emoji to display
 * @param {string} config.colorStyle - 'colored' or 'plain'
 * @param {string} config.bgColor - Background color name or number
 * @param {string} config.fgColor - Foreground color name or number
 * @returns {string} Zsh function code
 */
function buildZshFunction(config) {
  const { icon, colorStyle, bgColor, fgColor } = config;

  // Build the display format
  const displayFormat = (icon === '' || icon === null)
    ? 'SW:\${skip_count}'
    : `${icon} SW:\${skip_count}`;

  if (colorStyle === 'plain') {
    return `git_skip_worktree_info() {
  if git rev-parse --git-dir > /dev/null 2>&1; then
    local skip_count=$(git ls-files -v 2>/dev/null | grep '^S' | wc -l | tr -d ' ')
    if [ "$skip_count" -gt 0 ]; then
      echo "${displayFormat} "
    fi
  fi
}`;
  }

  // Colored version
  const bg = bgColor ? `%K{${bgColor}}` : '';
  const fg = fgColor ? `%F{${fgColor}}` : '';
  const reset = (bgColor || fgColor) ? '%k%f' : '';

  return `git_skip_worktree_info() {
  if git rev-parse --git-dir > /dev/null 2>&1; then
    local skip_count=$(git ls-files -v 2>/dev/null | grep '^S' | wc -l | tr -d ' ')
    if [ "$skip_count" -gt 0 ]; then
      echo "${bg}${fg}${displayFormat}${reset} "
    fi
  fi
}`;
}

/**
 * Builds an oh-my-zsh prompt segment function
 * @param {object} config - Configuration options
 * @param {string} config.icon - Icon/emoji to display
 * @param {string} config.bgColor - Background color name
 * @param {string} config.fgColor - Foreground color name
 * @returns {string} Oh-My-Zsh segment function code
 */
function buildOhMyZshSegment(config) {
  const { icon, bgColor = 'magenta', fgColor = 'white' } = config;

  // Build the display format
  const displayFormat = (icon === '' || icon === null)
    ? 'SW:\${skip_count}'
    : `${icon} SW:\${skip_count}`;

  // Handle no background color case
  const bgColorArg = bgColor || 'default';

  return `prompt_gitskipworktree() {
  if git rev-parse --git-dir > /dev/null 2>&1; then
    local skip_count=$(git ls-files -v 2>/dev/null | grep '^S' | wc -l | tr -d ' ')
    if [ "$skip_count" -gt 0 ]; then
      prompt_segment ${bgColorArg} ${fgColor} "${displayFormat}"
    fi
  fi
}`;
}

/**
 * Builds code to add item to BULLETTRAIN_PROMPT_ORDER
 * @param {string} insertAfter - Item to insert after (usually 'git')
 * @returns {string} Code to modify prompt order
 */
function buildPromptOrderModification(insertAfter = 'git') {
  return `# Add gitskipworktree to prompt order if not already present
if [[ ! "\${BULLETTRAIN_PROMPT_ORDER[@]}" =~ "gitskipworktree" ]]; then
  # Find index of '${insertAfter}' and insert after it
  local order=("\${BULLETTRAIN_PROMPT_ORDER[@]}")
  local new_order=()
  for item in "\${order[@]}"; do
    new_order+=("$item")
    if [[ "$item" == "${insertAfter}" ]]; then
      new_order+=("gitskipworktree")
    fi
  done
  BULLETTRAIN_PROMPT_ORDER=("\${new_order[@]}")
fi`;
}

/**
 * Builds code to integrate function into existing PS1/PROMPT
 * @param {string} shell - Shell type
 * @param {string} existingPrompt - Existing prompt value
 * @param {number} insertPosition - Position to insert at (-1 for end)
 * @returns {string} Modified prompt code
 */
function buildPromptIntegration(shell, existingPrompt, insertPosition = -1) {
  const functionCall = shell === 'bash'
    ? '$(git_skip_worktree_info)'
    : '$(git_skip_worktree_info)';

  if (insertPosition === -1 || insertPosition >= existingPrompt.length) {
    // Insert at end (before final prompt character)
    const endChars = shell === 'bash' ? '\\$ ' : '%# ';
    const endIndex = existingPrompt.lastIndexOf(endChars);

    if (endIndex !== -1) {
      const newPrompt = existingPrompt.slice(0, endIndex) +
                       functionCall + ' ' +
                       existingPrompt.slice(endIndex);
      return shell === 'bash'
        ? `PS1='${newPrompt}'`
        : `PROMPT='${newPrompt}'`;
    }

    // Fallback: just append
    return shell === 'bash'
      ? `PS1='${existingPrompt}${functionCall} '`
      : `PROMPT='${existingPrompt}${functionCall} '`;
  }

  // Insert at specific position
  const newPrompt = existingPrompt.slice(0, insertPosition) +
                   functionCall + ' ' +
                   existingPrompt.slice(insertPosition);

  return shell === 'bash'
    ? `PS1='${newPrompt}'`
    : `PROMPT='${newPrompt}'`;
}

/**
 * Builds complete installation code based on strategy
 * @param {object} strategy - Installation strategy
 * @param {object} config - Prompt configuration
 * @param {string} shell - Shell type
 * @param {boolean} includeAliases - Whether to include aliases
 * @returns {object} Installation code and instructions
 */
function buildInstallationCode(strategy, config, shell, includeAliases = true) {
  const parts = [];
  const instructions = [];

  // Add aliases if requested
  if (includeAliases) {
    parts.push(buildAliases());
  }

  // Add prompt function based on strategy
  switch (strategy.type) {
    case 'prompt_order_array':
      parts.push('');
      parts.push(buildOhMyZshSegment(config));
      parts.push('');
      parts.push(buildPromptOrderModification());
      instructions.push('Added custom prompt segment to Oh-My-Zsh');
      instructions.push(`Modified ${strategy.details.arrayName} array`);
      break;

    case 'theme_segment':
      parts.push('');
      parts.push(buildOhMyZshSegment(config));
      instructions.push('Added custom prompt segment function');
      instructions.push('Note: You may need to manually add "gitskipworktree" to your theme\'s prompt order');
      break;

    case 'direct_prompt':
      if (shell === 'bash') {
        parts.push('');
        parts.push(buildBashFunction(config));
        instructions.push('Added git_skip_worktree_info function');
      } else {
        parts.push('');
        parts.push('setopt prompt_subst  # Enable command substitution in prompt');
        parts.push(buildZshFunction(config));
        instructions.push('Added git_skip_worktree_info function');
        instructions.push('Enabled prompt substitution');
      }
      instructions.push('Note: You\'ll need to manually add $(git_skip_worktree_info) to your prompt');
      break;

    case 'prompt_command':
      parts.push('');
      parts.push(buildBashFunction(config));
      instructions.push('Added git_skip_worktree_info function');
      instructions.push('Note: Add $(git_skip_worktree_info) to your PROMPT_COMMAND');
      break;

    case 'precmd':
      parts.push('');
      parts.push(buildZshFunction(config));
      instructions.push('Added git_skip_worktree_info function');
      instructions.push('Note: Call git_skip_worktree_info in your precmd function');
      break;

    case 'manual':
    default:
      const funcCode = shell === 'bash'
        ? buildBashFunction(config)
        : buildZshFunction(config);
      parts.push('');
      parts.push(funcCode);
      instructions.push('Added git_skip_worktree_info function');
      instructions.push(`Manual integration required: Add $(git_skip_worktree_info) to your ${shell === 'bash' ? 'PS1' : 'PROMPT'} variable`);
      break;
  }

  return {
    code: parts.join('\n'),
    instructions,
    requiresManualIntegration: ['direct_prompt', 'manual', 'prompt_command', 'precmd'].includes(strategy.type)
  };
}

/**
 * Color mappings for different shells
 */
const COLOR_MAPS = {
  bash: {
    black: '30',
    red: '31',
    green: '32',
    yellow: '33',
    blue: '34',
    magenta: '35',
    cyan: '36',
    white: '37'
  },
  bashBg: {
    black: '40',
    red: '41',
    green: '42',
    yellow: '43',
    blue: '44',
    magenta: '45',
    cyan: '46',
    white: '47'
  },
  zsh: {
    black: 'black',
    red: 'red',
    green: 'green',
    yellow: 'yellow',
    blue: 'blue',
    magenta: 'magenta',
    cyan: 'cyan',
    white: 'white'
  }
};

module.exports = {
  buildAliases,
  buildBashFunction,
  buildZshFunction,
  buildOhMyZshSegment,
  buildPromptOrderModification,
  buildPromptIntegration,
  buildInstallationCode,
  COLOR_MAPS
};
