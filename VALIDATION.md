# Validation matrix

| Capability | Status |
| --- | --- |
| CLI, autonomous profile definitions, project memory and portable backup | Local regression tests |
| External project registration and shallow technology inventory | Local regression test with an owned C++ example |
| Hybrid retrieval and context cutoff | Previously validated on small generic corpora; optional encoder requires local provisioning |
| REA Standard and Full plus Knowledge MCP | Exercised in authenticated operational Codex sessions with owned fixtures |
| Ghidra native x64 PE and REA JavaScript | Owned fixture analysis verified in the operational installation |
| Managed .NET, Electron, debugging, memory, performance and graphical providers | Provider-specific acceptance still required |
| Setup | Core tests require portable Node. Full setup requires already provisioned dependencies |
| Automated provisioning, offline relocation, activation and rollback | Pending |

## Claude Code (experimental)

| Capability | Status |
| --- | --- |
| Generated MCP configuration, permission profiles, argument checks, role contract and asset sync | Local regression tests |
| REA and Knowledge MCP through `--mcp-config` | Exercised manually with owned fixtures before the launchers existed |
| `Start-Claude*.cmd`, dedicated `CLAUDE_CONFIG_DIR`, skill and `aire-*` role discovery | Pending Windows acceptance |
| Safe/Work/Full behavior, session resume and stream-json telemetry | Pending Windows acceptance |
