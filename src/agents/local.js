/**
 * Local agent — calls Ollama's /api/chat endpoint.
 * Supports a lightweight tool-call loop via structured JSON prompting.
 * Requires: `ollama serve` with a model pulled (e.g. `ollama pull qwen2.5-coder:1.5b`)
 */

const axios = require('axios');
const { executeTool, toolsAsPromptText } = require('../tools');
const config = require('../config');

const MAX_TOOL_ROUNDS = 5;

// ── System prompt ─────────────────────────────────────────────────────────────
function buildSystemPrompt() {
  return `You are LocalCodie, a helpful AI coding assistant running locally.

You have access to the following tools. To use a tool, respond with ONLY a JSON block:
\`\`\`tool
{"tool": "<name>", "input": {<args>}}
\`\`\`

Available tools:
${toolsAsPromptText()}

Rules:
- Use tools when you need to read files, run commands, or search code.
- After receiving tool output, continue reasoning and use more tools if needed.
- When you have a final answer, respond in plain text (no JSON block).
- Be concise. For code changes, show the full updated file content.`;
}

// ── Parse tool call from model response ───────────────────────────────────────
function parseToolCall(text) {
  const match = text.match(/```tool\s*([\s\S]*?)```/);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
}

// ── Main chat function ────────────────────────────────────────────────────────
async function chat(messages) {
  const ollamaMessages = [
    { role: 'system', content: buildSystemPrompt() },
    ...messages,
  ];

  let rounds = 0;

  while (rounds < MAX_TOOL_ROUNDS) {
    rounds++;

    let response;
    try {
      response = await axios.post(
        `${config.local.baseUrl}/api/chat`,
        {
          model:    config.local.model,
          messages: ollamaMessages,
          stream:   false,
          options:  { num_predict: config.local.maxTokens },
        },
        { timeout: config.local.timeout }
      );
    } catch (err) {
      const detail = err.code === 'ECONNREFUSED'
        ? `Ollama not running. Start it with: ollama serve`
        : err.response?.data?.error || err.message;
      throw new Error(`[Local] ${detail}`);
    }

    const assistantText = response.data.message?.content?.trim() || '';
    ollamaMessages.push({ role: 'assistant', content: assistantText });

    // Check for tool call
    const toolCall = parseToolCall(assistantText);
    if (!toolCall) {
      // Final text response — strip any partial json noise
      return assistantText.replace(/```tool[\s\S]*?```/g, '').trim();
    }

    // Execute tool and inject result
    const toolResult = executeTool(toolCall.tool, toolCall.input || {});
    console.log(`  [tool:${toolCall.tool}] ${JSON.stringify(toolCall.input)}`);

    ollamaMessages.push({
      role: 'user',
      content: `Tool result for ${toolCall.tool}:\n${toolResult}`,
    });
  }

  return '(Reached max tool rounds — please try a more specific request)';
}

// ── Check if Ollama is available ──────────────────────────────────────────────
async function isAvailable() {
  try {
    await axios.get(`${config.local.baseUrl}/api/tags`, { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

module.exports = { chat, isAvailable };
