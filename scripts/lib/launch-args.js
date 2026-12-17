'use strict';

// Lê as opções próprias do AIRE no início da linha de comando, em qualquer ordem,
// e devolve o restante intacto para o motor (Codex ou Claude Code).
function parseLaunchArgs(args, {profiles, defaultProfile}) {
  const rest = [...args];
  let profile = defaultProfile;
  let agents = false;
  for (;;) {
    if (rest[0] === '--mcp-profile') {
      if (rest.length < 2) throw Error('use --mcp-profile ' + profiles.join(' ou '));
      profile = rest.splice(0, 2)[1];
    } else if (rest[0]?.startsWith('--mcp-profile=')) {
      profile = rest.shift().slice('--mcp-profile='.length);
    } else if (rest[0] === '--aire-agents') {
      rest.shift();
      agents = true;
    } else break;
  }
  if (!profiles.includes(profile)) throw Error('use --mcp-profile ' + profiles.join(' ou '));
  return {profile, agents, rest};
}

// Coloca as pastas do AIRE à frente do PATH do usuário, mantendo uma única chave.
// No Windows a variável costuma se chamar "Path"; com "PATH" e "Path" juntas o processo filho
// pode receber só as pastas do AIRE e perder o PATH do usuário (ex.: .local\bin do Claude Code).
function prependPath(env, dirs, delimiter = require('node:path').delimiter) {
  const keys = Object.keys(env).filter(key => key.toUpperCase() === 'PATH');
  const userPath = keys.map(key => env[key]).find(Boolean);
  for (const key of keys) delete env[key];
  env.PATH = [...new Set(dirs), userPath].filter(Boolean).join(delimiter);
  return env;
}

module.exports = {parseLaunchArgs, prependPath};
