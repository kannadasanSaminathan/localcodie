/**
 * Session — manages conversation history and dispatches to the right agent.
 */

const { classify, routingLabel } = require('./router');
const localAgent  = require('./agents/local');
const claudeAgent = require('./agents/claude');

const MAX_HISTORY = 40; // messages kept in context

class Session {
  constructor() {
    this.history = []; // { role: 'user'|'assistant', content: string }
  }

  async send(userMessage) {
    // Classify complexity
    const tier  = classify(userMessage, this.history);
    const label = routingLabel(tier);

    this.history.push({ role: 'user', content: userMessage });

    let reply;

    try {
      if (tier === 'local') {
        // Check Ollama availability first
        const available = await localAgent.isAvailable();
        if (!available) {
          console.log(`  ⚠️  Ollama not reachable — escalating to Claude`);
          reply = await claudeAgent.chat(this.history, 'moderate');
        } else {
          reply = await localAgent.chat(this.history);
        }
      } else {
        reply = await claudeAgent.chat(this.history, tier);
      }
    } catch (err) {
      // If local fails, try escalating to Claude
      if (tier === 'local') {
        console.log(`  ⚠️  Local model error: ${err.message} — escalating to Claude`);
        try {
          reply = await claudeAgent.chat(this.history, 'moderate');
        } catch (claudeErr) {
          reply = `Error: ${claudeErr.message}`;
        }
      } else {
        reply = `Error: ${err.message}`;
      }
    }

    this.history.push({ role: 'assistant', content: reply });

    // Trim history to prevent context overflow
    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(-MAX_HISTORY);
    }

    return { reply, tier, label };
  }

  clear() {
    this.history = [];
  }
}

module.exports = Session;
