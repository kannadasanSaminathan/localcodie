// ── Configuration ─────────────────────────────────────────────────────────────

module.exports = {
  // Local model via Ollama (must be running: `ollama serve`)
  local: {
    baseUrl:    process.env.OLLAMA_URL  || 'http://localhost:11434',
    model:      process.env.LOCAL_MODEL || 'qwen2.5-coder:1.5b',  // fast & small
    maxTokens:  parseInt(process.env.LOCAL_MAX_TOKENS) || 2048,
    timeout:    parseInt(process.env.LOCAL_TIMEOUT_MS) || 60000,
  },

  // Claude API via Anthropic SDK
  claude: {
    apiKey:         process.env.ANTHROPIC_API_KEY,
    // Routing tiers
    modelModerate:  process.env.CLAUDE_MODERATE_MODEL || 'claude-haiku-4-5-20251001',
    modelComplex:   process.env.CLAUDE_COMPLEX_MODEL  || 'claude-sonnet-4-6',
    maxTokens:      parseInt(process.env.CLAUDE_MAX_TOKENS) || 4096,
  },

  // Complexity routing thresholds
  routing: {
    // Estimated input tokens above this → escalate to Claude
    tokenThreshold: parseInt(process.env.COMPLEX_TOKEN_THRESHOLD) || 800,
    // Enable/disable local model (set LOCAL_ONLY=true to never call Claude)
    localOnly:  process.env.LOCAL_ONLY  === 'true',
    claudeOnly: process.env.CLAUDE_ONLY === 'true',
  },
};
