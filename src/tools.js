const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ── Tool definitions (Claude tool_use schema) ─────────────────────────────────
const TOOL_SCHEMAS = [
  {
    name: 'read_file',
    description: 'Read the contents of a file from disk.',
    input_schema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute or relative path to the file' },
      },
      required: ['file_path'],
    },
  },
  {
    name: 'write_file',
    description: 'Write or overwrite a file on disk.',
    input_schema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Path to write to' },
        content:   { type: 'string', description: 'Full file content to write' },
      },
      required: ['file_path', 'content'],
    },
  },
  {
    name: 'list_dir',
    description: 'List files and directories at a given path.',
    input_schema: {
      type: 'object',
      properties: {
        dir_path: { type: 'string', description: 'Directory path (defaults to current directory)' },
      },
    },
  },
  {
    name: 'bash',
    description: 'Run a shell command and return stdout/stderr. Avoid destructive commands.',
    input_schema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Shell command to execute' },
      },
      required: ['command'],
    },
  },
  {
    name: 'search_files',
    description: 'Search for a pattern in files using grep.',
    input_schema: {
      type: 'object',
      properties: {
        pattern:   { type: 'string', description: 'Regex or text pattern to search' },
        directory: { type: 'string', description: 'Directory to search in (default: .)' },
        glob:      { type: 'string', description: 'File glob filter, e.g. "*.js"' },
      },
      required: ['pattern'],
    },
  },
];

// ── Tool executors ────────────────────────────────────────────────────────────
function read_file({ file_path }) {
  try {
    return fs.readFileSync(file_path, 'utf8');
  } catch (e) {
    return `Error reading file: ${e.message}`;
  }
}

function write_file({ file_path, content }) {
  try {
    fs.mkdirSync(path.dirname(file_path), { recursive: true });
    fs.writeFileSync(file_path, content, 'utf8');
    return `Written: ${file_path}`;
  } catch (e) {
    return `Error writing file: ${e.message}`;
  }
}

function list_dir({ dir_path = '.' }) {
  try {
    const entries = fs.readdirSync(dir_path, { withFileTypes: true });
    return entries
      .map(e => `${e.isDirectory() ? '[dir] ' : '      '}${e.name}`)
      .join('\n');
  } catch (e) {
    return `Error listing directory: ${e.message}`;
  }
}

function bash({ command }) {
  try {
    const output = execSync(command, { timeout: 15000, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return output || '(no output)';
  } catch (e) {
    return `Exit ${e.status}: ${e.stderr || e.message}`;
  }
}

function search_files({ pattern, directory = '.', glob }) {
  try {
    const globFlag = glob ? `--include="${glob}"` : '';
    const cmd = `grep -rn ${globFlag} "${pattern}" "${directory}" 2>/dev/null | head -50`;
    const out = execSync(cmd, { encoding: 'utf8' });
    return out || 'No matches found.';
  } catch {
    return 'No matches found.';
  }
}

// ── Dispatcher ────────────────────────────────────────────────────────────────
function executeTool(name, input) {
  const map = { read_file, write_file, list_dir, bash, search_files };
  const fn = map[name];
  if (!fn) return `Unknown tool: ${name}`;
  return fn(input);
}

// ── Compact prompt description for local model ────────────────────────────────
function toolsAsPromptText() {
  return TOOL_SCHEMAS.map(t =>
    `- ${t.name}(${Object.keys(t.input_schema.properties || {}).join(', ')}): ${t.description}`
  ).join('\n');
}

module.exports = { TOOL_SCHEMAS, executeTool, toolsAsPromptText };
