'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {policyArgs, confirmFull} = require('../scripts/lib/autonomy');

test('perfis configuram sandbox, aprovação e rede sem alterar a retomada', () => {
  const resume = ['resume', '--all'];
  const safe = policyArgs('safe', resume).join(' ');
  const work = policyArgs('work', resume).join(' ');
  const full = policyArgs('full', resume).join(' ');
  assert.match(safe, /sandbox_mode="read-only".*approvals_reviewer="user"/);
  assert.match(work, /sandbox_mode="workspace-write".*approvals_reviewer="auto_review".*network_access=false/);
  assert.match(full, /sandbox_mode="danger-full-access".*approval_policy="never"/);
  assert.deepEqual(resume, ['resume', '--all']);
});

test('launchers com sandbox bloqueiam ampliações explícitas e preservam controles restritivos', () => {
  for (const args of [
    ['--dangerously-bypass-approvals-and-sandbox'],
    ['--yolo'],
    ['exec', '--sandbox=danger-full-access'],
    ['exec', '-sdanger-full-access'],
    ['-csandbox_mode="danger-full-access"'],
    ['exec', '--config=sandbox_workspace_write.network_access=true'],
    ['-c', 'permissions = {}'],
    ['--remote=ws://localhost'],
    ['--profile', 'other'],
  ]) {
    assert.throws(() => policyArgs('work', args), /perfil/);
  }
  assert.throws(() => policyArgs('safe', ['-sworkspace-write']), /perfil/);
  assert.throws(() => policyArgs('safe', ['--approve-for-me']), /perfil/);
  assert.doesNotThrow(() => policyArgs('work', ['-a', 'never', 'exec', '-s', 'read-only']));
  assert.doesNotThrow(() => policyArgs('work', ['--', '--remote']));
});

test('Full exige uma confirmação exata de um terminal', async () => {
  const answer = value => async () => value;
  assert.equal(await confirmFull(false, answer('ACESSO IRRESTRITO')), false);
  assert.equal(await confirmFull(true, answer('sim')), false);
  assert.equal(await confirmFull(true, answer('ACESSO IRRESTRITO')), true);
});
