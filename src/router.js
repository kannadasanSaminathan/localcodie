const config = require('./config');

// ── Complexity signals ────────────────────────────────────────────────────────

const COMPLEX_PATTERNS = [
  /\b(refactor|redesign|architect|restructure|rewrite)\b/i,
  /\b(debug|trace|diagnose|investigate|root.?cause)\b/i,
  /\b(implement|build|create)\b.{0,30}\b(feature|system|service|framework|pipeline)\b/i,
  /\b(review|audit|analyze)\b.{0,30}\b(entire|whole|all|codebase|project)\b/i,
  /\b(explain|understand)\b.{0,40}\b(how|why|architecture|design)\b/i,
  /multiple.{0,20}files?/i,
  /across.{0,20}(codebase|project|repo)/i,
  /\b(security|performance|scalability|optimization)\b/i,
];

const SIMPLE_PATTERNS = [
  /\b(fix typo|rename|format|lint|prettify)\b/i,
  /\b(add|write)\b.{0,20}\b(comment|docstring|jsdoc|type hint)\b/i,
  /\bwhat (is|does|are)\b/i,
  /\bshow me\b/i,
  /\b(list|print|display)\b.{0,30}\b(files?|functions?|methods?)\b/i,
  /\brun\b.{0,30}\b(test|command|script)\b/i,
];

// Rough token estimator (1 token ≈ 4 chars)
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

/**
 * Returns 'local' | 'moderate' | 'complex'
 * - local    → small Ollama model
 * - moderate → claude-haiku
 * - complex  → claude-sonnet
 */
function classify(userMessage, conversationHistory = []) {
  if (config.routing.localOnly)  return 'local';
  if (config.routing.claudeOnly) return 'complex';

  const contextText = conversationHistory.map(m => m.content).join(' ');
  const totalTokens = estimateTokens(userMessage + contextText);

  // Always escalate large context
  if (totalTokens > config.routing.tokenThreshold * 2) return 'complex';

  // Check explicit complexity signals
  const isComplex = COMPLEX_PATTERNS.some(p => p.test(userMessage));
  if (isComplex) return totalTokens > config.routing.tokenThreshold ? 'complex' : 'moderate';

  // Check explicit simplicity signals
  const isSimple = SIMPLE_PATTERNS.some(p => p.test(userMessage));
  if (isSimple) return 'local';

  // Token-based fallback
  if (totalTokens > config.routing.tokenThreshold) return 'moderate';

  return 'local';
}

function routingLabel(tier) {
  return {
    local:    `local  (${config.local.model})`,
    moderate: `claude (${config.claude.modelModerate})`,
    complex:  `claude (${config.claude.modelComplex})`,
  }[tier];
}

module.exports = { classify, routingLabel, estimateTokens };
