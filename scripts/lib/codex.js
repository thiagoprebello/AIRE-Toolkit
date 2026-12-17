'use strict';
// Overrides -c que conectam REA e Knowledge MCP ao Codex CLI. Usado pelos launchers
// (scripts/aire.js) e pelo orquestrador (scripts/lib/engines.js).
const path = require('node:path');

function mcpOverrides({root, node, catalog, javaHome = '', ghidraDir = '', standardTools = null}) {
  const rea = path.join(root, 'runtime', 'rea', 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  const overrides = [
    '-c', 'mcp_servers.rea.command=' + JSON.stringify(node),
    '-c', 'mcp_servers.rea.args=' + JSON.stringify([rea, 'mcp']),
    '-c', 'mcp_servers.rea.env.REA_MCP_TOOL_CATALOG_PROFILE=' + JSON.stringify(catalog),
    '-c', 'mcp_servers.rea.env.JAVA_HOME=' + JSON.stringify(javaHome || ''),
    '-c', 'mcp_servers.rea.env.GHIDRA_INSTALL_DIR=' + JSON.stringify(ghidraDir || ''),
    '-c', 'mcp_servers.aire_knowledge.command=' + JSON.stringify(node),
    '-c', 'mcp_servers.aire_knowledge.args=' + JSON.stringify([path.join(root, 'scripts', 'knowledge-mcp.js')]),
    '-c', 'mcp_servers.aire_knowledge.tool_timeout_sec=180',
  ];
  if (standardTools) overrides.push('-c', 'mcp_servers.rea.enabled_tools=' + JSON.stringify(standardTools));
  return overrides;
}

module.exports = {mcpOverrides};
