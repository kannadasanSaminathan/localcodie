#!/usr/bin/env node

'use strict';

require('dotenv').config();

const readline = require('readline');
const Session  = require('../src/session');
const config   = require('../src/config');
const { classify, routingLabel } = require('../src/router');

// ── Banner ────────────────────────────────────────────────────────────────────
function printBanner() {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║  LocalCodie  —  Local-first AI coding assistant          ║
║  Simple tasks → ${padR(config.local.model, 18)}  (Ollama)     ║
║  Complex tasks → Claude API (auto-escalation)            ║
╚══════════════════════════════════════════════════════════╝

  Commands:
    /clear   — clear conversation history
    /model   — show current model config
    /exit    — quit

  Type your coding question or task and press Enter.
`);
}

function padR(str, len) {
  return str.length >= len ? str.slice(0, len) : str + ' '.repeat(len - str.length);
}

// ── Spinner ───────────────────────────────────────────────────────────────────
function startSpinner(label) {
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
  let i = 0;
  const id = setInterval(() => {
    process.stdout.write(`\r  ${frames[i++ % frames.length]}  Thinking via ${label}...`);
  }, 80);
  return () => {
    clearInterval(id);
    process.stdout.write('\r' + ' '.repeat(60) + '\r');
  };
}

// ── REPL ──────────────────────────────────────────────────────────────────────
async function main() {
  // Single-shot mode: localcodie "some task"
  const args = process.argv.slice(2).join(' ').trim();
  if (args && !args.startsWith('/')) {
    const session = new Session();
    const tier    = classify(args, []);
    const label   = routingLabel(tier);
    const stop    = startSpinner(label);
    const { reply } = await session.send(args);
    stop();
    console.log('\n' + reply + '\n');
    process.exit(0);
  }

  // Interactive REPL mode
  printBanner();

  const session = new Session();
  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
    prompt: '\n▶  ',
  });

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();
    if (!input) { rl.prompt(); return; }

    // Slash commands
    if (input === '/exit' || input === '/quit') {
      console.log('\nBye!\n');
      process.exit(0);
    }
    if (input === '/clear') {
      session.clear();
      console.log('  ✓ History cleared.');
      rl.prompt();
      return;
    }
    if (input === '/model') {
      console.log(`\n  Local   : ${config.local.model} @ ${config.local.baseUrl}`);
      console.log(`  Moderate: ${config.claude.modelModerate}`);
      console.log(`  Complex : ${config.claude.modelComplex}`);
      console.log(`  Token threshold: ${config.routing.tokenThreshold}`);
      rl.prompt();
      return;
    }

    // Preview routing before calling
    const tier  = classify(input, session.history);
    const label = routingLabel(tier);
    const stop  = startSpinner(label);

    try {
      const { reply } = await session.send(input);
      stop();
      console.log('\n' + reply);
    } catch (err) {
      stop();
      console.error('\n  ✗ ' + err.message);
    }

    rl.prompt();
  });

  rl.on('close', () => {
    console.log('\nBye!\n');
    process.exit(0);
  });
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
