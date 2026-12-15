'use strict';

const profiles = {
  safe: {sandbox_mode: 'read-only', approval_policy: 'on-request', approvals_reviewer: 'user'},
  work: {sandbox_mode: 'workspace-write', approval_policy: 'on-request', approvals_reviewer: 'auto_review'},
  full: {sandbox_mode: 'danger-full-access', approval_policy: 'never', approvals_reviewer: 'user'},
};

const permissionKeys = new Set([
  'sandbox_mode', 'approval_policy', 'approvals_reviewer', 'sandbox_workspace_write',
  'default_permissions', 'permissions', 'windows',
]);

function validateSandboxedArgs(profile, args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (!arg.startsWith('-')) continue;
    const [option, inline] = arg.split(/=(.*)/s);
    const reject = () => { throw Error(`argumento incompatível com o perfil ${profile}: ${option}`); };
    if (['--dangerously-bypass-approvals-and-sandbox', '--dangerously-bypass-hook-trust', '--yolo',
      '--remote', '--remote-auth-token-env', '--profile', '--add-dir'].includes(option) ||
      /^-p/.test(option) || (profile === 'safe' && option === '--approve-for-me')) reject();
    if (option === '--sandbox' || /^-s/.test(option)) {
      const value = inline ?? (option === '--sandbox' || option === '-s' ? args[++i] : option.slice(2));
      if (value !== 'read-only' && (profile === 'safe' || value !== 'workspace-write')) reject();
    }
    if (option === '--config' || /^-c/.test(option)) {
      const assignment = option === '--config' || option === '-c' ? inline ?? args[++i] : arg.slice(2);
      const key = assignment?.split('=', 1)[0].trim().split('.', 1)[0].trim().replace(/^["']|["']$/g, '');
      if (permissionKeys.has(key)) reject();
    }
  }
}

function policyArgs(profile, args) {
  if (!Object.hasOwn(profiles, profile)) throw Error('perfil de autonomia inválido');
  const config = {...profiles[profile]};
  if (profile !== 'full') {
    validateSandboxedArgs(profile, args);
    config['windows.sandbox'] = 'unelevated';
    config['sandbox_workspace_write.network_access'] = false;
    config['sandbox_workspace_write.writable_roots'] = [];
  }
  return Object.entries(config).flatMap(([key, value]) => ['-c', `${key}=${JSON.stringify(value)}`]);
}

async function confirmFull(terminal, question) {
  return terminal && (await question()) === 'ACESSO IRRESTRITO';
}

module.exports = {policyArgs, confirmFull};
