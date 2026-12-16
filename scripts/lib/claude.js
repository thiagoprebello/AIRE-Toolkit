'use strict';
// Integração experimental do Claude Code como motor alternativo do AIRE.
// Funções puras (sem efeitos colaterais) para facilitar testes; scripts/aire.js faz a E/S.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const profiles = {
  safe: {permissionMode: 'plan', settings: 'safe.json'},
  work: {permissionMode: 'acceptEdits', settings: 'work.json'},
  full: {permissionMode: 'bypassPermissions', settings: 'full.json'},
};

// Opções que ampliam permissões, trocam a configuração MCP/settings ou carregam código extra.
// Bloqueadas em Safe e Work; Full aceita tudo (o usuário já confirmou ACESSO IRRESTRITO).
const blocked = new Set([
  '--dangerously-skip-permissions', '--allow-dangerously-skip-permissions', '--permission-mode',
  '--settings', '--setting-sources', '--mcp-config', '--add-dir', '--allowedTools', '--allowed-tools',
  '--permission-prompt-tool', '--plugin-dir', '--agents',
]);

function validateClaudeArgs(profile, args) {
  if (!Object.hasOwn(profiles, profile)) throw Error('perfil de autonomia inválido');
  if (profile === 'full') return;
  for (const arg of args) {
    if (arg === '--') break;
    const option = arg.split('=', 1)[0];
    if (blocked.has(option)) throw Error(`argumento incompatível com o perfil ${profile}: ${option}`);
  }
}

function stateDir(env) {
  if (env.AIRE_CLAUDE_CONFIG_DIR) return env.AIRE_CLAUDE_CONFIG_DIR;
  const base = env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share');
  return path.join(base, 'AIRE-Toolkit', 'claude');
}

// Mesma configuração que scripts/aire.js passa ao Codex, no formato --mcp-config do Claude Code.
// Os caminhos são resolvidos a cada execução a partir da pasta do AIRE, então a instalação é relocável.
function mcpConfig({root, node, catalog, javaHome = '', ghidraDir = ''}) {
  const rea = path.join(root, 'runtime', 'rea', 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  const reaEnv = {REA_MCP_TOOL_CATALOG_PROFILE: catalog, JAVA_HOME: javaHome, GHIDRA_INSTALL_DIR: ghidraDir};
  return {
    mcpServers: {
      rea: {type: 'stdio', command: node, args: [rea, 'mcp'], env: reaEnv},
      aire_knowledge: {type: 'stdio', command: node, args: [path.join(root, 'scripts', 'knowledge-mcp.js')],
        env: {AIRE_ROOT: root}},
    },
  };
}

function launchPlan({root, node, autonomy, mcpProfile, catalog, env, args}) {
  validateClaudeArgs(autonomy, args);
  const {permissionMode, settings} = profiles[autonomy];
  const configDir = stateDir(env);
  const mcpPath = path.join(configDir, 'aire', `mcp-${mcpProfile}.json`);
  const config = mcpConfig({root, node, catalog, javaHome: env.JAVA_HOME, ghidraDir: env.GHIDRA_INSTALL_DIR});
  return {
    configDir, mcpPath, config,
    env: {
      ...env,
      CLAUDE_CONFIG_DIR: configDir,
      MCP_TIMEOUT: env.MCP_TIMEOUT || '60000',
      MCP_TOOL_TIMEOUT: env.MCP_TOOL_TIMEOUT || '180000',
    },
    args: ['--mcp-config', mcpPath, '--strict-mcp-config',
      '--settings', path.join(root, 'config', 'claude', settings),
      '--permission-mode', permissionMode, ...args],
  };
}

// Localiza o executável do Claude Code: AIRE_CLAUDE, runtime\claude ou PATH.
// No Windows só claude.exe (instalador nativo): um .cmd exigiria shell e quebraria argumentos com espaços.
function findClaude(root, env, platform = process.platform) {
  const names = platform === 'win32' ? ['claude.exe'] : ['claude'];
  const candidates = [];
  if (env.AIRE_CLAUDE) candidates.push(env.AIRE_CLAUDE);
  for (const name of names) candidates.push(path.join(root, 'runtime', 'claude', name));
  // No Windows o objeto copiado de process.env pode ter PATH e Path ao mesmo tempo; considere ambos.
  const dirs = Object.keys(env).filter(key => key.toUpperCase() === 'PATH')
    .flatMap(key => String(env[key] || '').split(path.delimiter)).filter(Boolean);
  for (const dir of dirs) for (const name of names) candidates.push(path.join(dir, name));
  return candidates.find(file => { try { return fs.statSync(file).isFile(); } catch { return false; } }) || null;
}

// Resume a saída `--output-format stream-json --verbose` para o protocolo A/B/C.
function summarizeStreamJson(text) {
  const summary = {events: 0, assistantMessages: 0, toolCalls: {}, toolErrors: 0, result: null, invalidLines: 0};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try { event = JSON.parse(line); } catch { summary.invalidLines++; continue; }
    summary.events++;
    if (event.type === 'assistant') {
      summary.assistantMessages++;
      for (const part of event.message?.content || []) {
        if (part.type === 'tool_use') summary.toolCalls[part.name] = (summary.toolCalls[part.name] || 0) + 1;
      }
    } else if (event.type === 'user') {
      for (const part of event.message?.content || []) if (part.type === 'tool_result' && part.is_error) summary.toolErrors++;
    } else if (event.type === 'result') {
      const usage = event.usage || {};
      summary.result = {
        subtype: event.subtype, isError: Boolean(event.is_error), durationMs: event.duration_ms,
        durationApiMs: event.duration_api_ms, turns: event.num_turns, costUsd: event.total_cost_usd,
        inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
        cacheReadTokens: usage.cache_read_input_tokens, cacheCreationTokens: usage.cache_creation_input_tokens,
      };
    }
  }
  summary.totalToolCalls = Object.values(summary.toolCalls).reduce((a, b) => a + b, 0);
  return summary;
}

module.exports = {profiles, validateClaudeArgs, stateDir, mcpConfig, launchPlan, findClaude, summarizeStreamJson};
