'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseLaunchArgs} = require('../scripts/lib/launch-args');

const options = {profiles: ['standard', 'full'], defaultProfile: 'full'};

test('opções AIRE são aceitas em qualquer ordem e o restante é repassado intacto', () => {
  for (const args of [
    ['--aire-agents', '--mcp-profile', 'standard', 'resume', '--all'],
    ['--mcp-profile', 'standard', '--aire-agents', 'resume', '--all'],
    ['--mcp-profile=standard', '--aire-agents', 'resume', '--all'],
  ]) {
    assert.deepEqual(parseLaunchArgs(args, options), {profile: 'standard', agents: true, rest: ['resume', '--all']});
  }
  assert.deepEqual(parseLaunchArgs([], options), {profile: 'full', agents: false, rest: []});
  assert.deepEqual(parseLaunchArgs(['exec', '--aire-agents'], options),
    {profile: 'full', agents: false, rest: ['exec', '--aire-agents']});
});

test('perfil MCP inválido ou sem valor é rejeitado', () => {
  assert.throws(() => parseLaunchArgs(['--mcp-profile', 'mini'], options), /standard ou full/);
  assert.throws(() => parseLaunchArgs(['--mcp-profile'], options), /standard ou full/);
});
