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

module.exports = {parseLaunchArgs};
