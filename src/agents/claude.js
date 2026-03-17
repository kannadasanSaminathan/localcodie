/**
 * Claude agent — uses Anthropic SDK with native tool use.
 * Requires: ANTHROPIC_API_KEY env var.
 */

const Anthropic = require('@anthropic-ai/sdk');
const { TOOL_SCHEMAS, executeTool } = require('../tools');
const config = require('../config');

const MAX_TOOL_ROUNDS = 10;

const SYSTEM_PROMPT =
  'You are LocalCodie, a helpful AI coding assistant. ' +
  'Use the provided tools to read files, run commands, and make code changes. ' +
  'Be concise and precise. When making edits, always read the file first, then write the full updated content.';

// ── Main chat function ────────────────────────────────────────────────────────
async function chat(messages, tier = 'moderate') {
  if (!config.claude.apiKey) {
    throw new Error('ANTHROPIC_API_KEY not set. Add it to your .env file.');
  }

  const client  = new Anthropic({ apiKey: config.claude.apiKey });
  const model   = tier === 'complex' ? config.claude.modelComplex : config.claude.modelModerate;

  // Convert our history format to Anthropic format
  // (Anthropic expects alternating user/assistant, no system in messages array)
  let apiMessages = messages.map(m => ({ role: m.role, content: m.content }));

  let rounds = 0;

  while (rounds < MAX_TOOL_ROUNDS) {
    rounds++;

    const response = await client.messages.create({
      model,
      max_tokens:  config.claude.maxTokens,
      system:      SYSTEM_PROMPT,
      tools:       TOOL_SCHEMAS,
      messages:    apiMessages,
    });

    // Collect text content from response
    const textBlocks = response.content.filter(b => b.type === 'text').map(b => b.text);
    const toolBlocks = response.content.filter(b => b.type === 'tool_use');

    // Append assistant turn
    apiMessages.push({ role: 'assistant', content: response.content });

    if (response.stop_reason === 'end_turn' || toolBlocks.length === 0) {
      return textBlocks.join('\n').trim();
    }

    // Execute all tool calls in this turn
    const toolResults = [];
    for (const tool of toolBlocks) {
      console.log(`  [tool:${tool.name}] ${JSON.stringify(tool.input)}`);
      const result = executeTool(tool.name, tool.input);
      toolResults.push({
        type:        'tool_result',
        tool_use_id: tool.id,
        content:     String(result),
      });
    }

    // Inject tool results as next user turn
    apiMessages.push({ role: 'user', content: toolResults });
  }

  return '(Reached max tool rounds — please try a more specific request)';
}

module.exports = { chat };
