'use strict';
// Adaptadores de motor do orquestrador. Cada motor monta o comando de uma tarefa (command)
// e interpreta a saída (parse); spawnTask faz a E/S. O núcleo fica em orchestrator.js.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {plainSchema, strictSchema, extractJson} = require('./report');

const tail = text => String(text || '').trim().split(/\r?\n/).slice(-5).join(' | ').slice(0, 600);

// Resume permission_denials do Claude Code: ferramenta e, para shell, o início do comando.
function denials(list) {
  if (!Array.isArray(list) || !list.length) return undefined;
  return [...new Set(list.map(item => {
    const command = item.tool_input?.command;
    return command ? `${item.tool_name}(${String(command).slice(0, 80)})` : String(item.tool_name);
  }))];
}

// Claude Code: `claude -p --agent aire-<papel>` com o MCP e o perfil dos launchers.
// isolated: --restricted (ignora settings de usuário, projeto e local, confina as ferramentas de arquivo
// ao diretório de trabalho e remove o shell, salvo o que --tools nomear) e o papel via --agents.
function claudeEngine({root, executable, node, env, autonomy = 'work', mcpProfile, catalog, schema, isolated = false, workDir = null, schemaPath = 'agents/output.schema.json'}) {
  if (!['safe', 'work'].includes(autonomy)) throw Error('orquestrador aceita só os perfis safe e work');
  const {launchPlan} = require('./claude');
  const base = launchPlan({root, node, autonomy, mcpProfile, catalog, env, args: []});
  if (isolated && !workDir) throw Error('modo isolado exige workDir');
  const agentsFile = role => path.join(workDir, `agent-${role.id}.json`);
  return {
    name: 'claude', autonomy, isolated,
    prepare(roles = []) {
      fs.mkdirSync(path.dirname(base.mcpPath), {recursive: true});
      fs.writeFileSync(base.mcpPath, JSON.stringify(base.config, null, 2));
      if (!isolated) return;
      const {agentDefinition} = require('./claude-assets');
      fs.mkdirSync(workDir, {recursive: true});
      for (const role of roles) {
        fs.writeFileSync(agentsFile(role), JSON.stringify({[`aire-${role.id}`]: agentDefinition(root, role, schemaPath)}, null, 2));
      }
    },
    command(task, prompt, role) {
      const plan = launchPlan({root, node, autonomy, mcpProfile, catalog, env, args: [
        '-p', '--agent', `aire-${role.id}`, '--output-format', 'json', '--no-session-persistence',
        '--max-turns', String(task.maxTurns), '--json-schema', JSON.stringify(plainSchema(schema)),
      ]});
      // Pré-aprovação específica do papel (agents/roles.json headless.allow), só nas execuções
      // do orquestrador: em -p ninguém responde a pedidos de permissão. Nunca libera o shell inteiro.
      const allow = role.headless?.allow || [];
      const args = isolated ? [...plan.args, '--restricted', '--tools', role.tools.join(','), '--agents', agentsFile(role)] : [...plan.args];
      if (allow.length) args.push('--allowedTools', ...allow);
      return {file: executable, args, env: plan.env, input: prompt};
    },
    parse({code, stdout, stderr}) {
      let result;
      try { result = JSON.parse(stdout); } catch { return {exitCode: code, error: `saída do Claude Code não é JSON (código ${code}): ${tail(stderr || stdout)}`}; }
      const report = result.structured_output ?? extractJson(result.result);
      const out = {exitCode: code, report, turns: result.num_turns, costUsd: result.total_cost_usd, sessionId: result.session_id,
        permissionDenials: denials(result.permission_denials)};
      if (!report) out.error = `Claude Code terminou sem relatório (${result.subtype || 'sem subtipo'}): ${tail(result.result)}`;
      return out;
    },
  };
}

function codexInstructions(root, roleId) {
  const file = path.join(root, 'agents', `${roleId}.toml`);
  const match = /^developer_instructions\s*=\s*("(?:[^"\\]|\\.)*")\s*$/m.exec(fs.readFileSync(file, 'utf8'));
  return match ? JSON.parse(match[1]) : '';
}

// Codex CLI: `codex exec` em sandbox somente leitura com schema estrito. Ainda não validado no Windows.
function codexEngine({root, executable, node, env, catalog, schema, workDir}) {
  const {mcpOverrides} = require('./codex');
  const schemaFile = path.join(workDir, 'output.strict.schema.json');
  const overrides = mcpOverrides({root, node, catalog, javaHome: env.JAVA_HOME, ghidraDir: env.GHIDRA_INSTALL_DIR});
  return {
    name: 'codex', autonomy: 'read-only',
    prepare() {
      fs.mkdirSync(workDir, {recursive: true});
      fs.writeFileSync(schemaFile, JSON.stringify(strictSchema(schema), null, 2));
      fs.mkdirSync(env.CODEX_HOME, {recursive: true});
    },
    command(task, prompt, role) {
      const out = path.join(workDir, `${task.id}.attempt${task.attempts + 1}.last.txt`);
      const header = [`Papel AIRE ${role.id}: ${codexInstructions(root, role.id)}`,
        'Responsabilidades:', ...role.responsibilities.map(item => `- ${item}`),
        'Fora do escopo:', ...role.nonGoals.map(item => `- ${item}`), 'Siga AGENTS.md. Não edite arquivos.', ''];
      return {file: executable, args: ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', ...overrides,
        '--output-schema', schemaFile, '-o', out, '-'], env, input: header.join('\n') + prompt, outputFile: out};
    },
    parse({code, stdout, stderr}, command) {
      const text = command?.outputFile && fs.existsSync(command.outputFile) ? fs.readFileSync(command.outputFile, 'utf8') : stdout;
      const report = extractJson(text);
      return report ? {exitCode: code, report} : {exitCode: code, error: `Codex terminou sem relatório (código ${code}): ${tail(stderr || text)}`};
    },
  };
}

function spawnTask({file, args, env, cwd, input, timeoutMs}) {
  return new Promise(resolve => {
    const child = spawn(file, args, {env, cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true});
    let stdout = '', stderr = '', timedOut = false;
    const timer = timeoutMs ? setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs) : null;
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => { clearTimeout(timer); resolve({code: null, stdout, stderr: stderr + error.message}); });
    child.on('close', code => { clearTimeout(timer); resolve({code, stdout, stderr: timedOut ? stderr + '\ntempo limite excedido' : stderr, timedOut}); });
    child.stdin.on('error', () => {});
    child.stdin.end(input || '');
  });
}

module.exports = {denials, claudeEngine, codexEngine, codexInstructions, spawnTask};
