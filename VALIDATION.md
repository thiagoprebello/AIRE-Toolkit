# Validation matrix

| Capability | Status |
| --- | --- |
| CLI, autonomous profile definitions, project memory and portable backup | Local regression tests |
| External project registration and shallow technology inventory | Local regression test with an owned C++ example |
| Hybrid retrieval and context cutoff | Previously validated on small generic corpora; optional encoder requires local provisioning |
| REA Standard and Full plus Knowledge MCP | Exercised in authenticated operational Codex sessions with owned fixtures |
| Ghidra native x64 PE and REA JavaScript | Owned fixture analysis verified in the operational installation |
| Managed .NET, Electron, debugging, memory, performance and graphical providers | Provider-specific acceptance still required |
| Setup | Core tests require portable Node. Full setup requires provisioned dependencies and one engine |
| `Install.cmd --yes` from scratch, default and `--engine both --semantic`, followed by REA JavaScript and Ghidra x64 fixture analysis | Validated on a clean GitHub Actions Windows runner |
| Interactive confirmation of the installer, engine login after installation | Not exercised |
| Offline relocation, activation and rollback | Pending |

## Claude Code

Windows x64 acceptance with Claude Code 2.1.351 and owned fixtures. Fixture hashes and the Git tree were unchanged after each run.

| Capability | Status |
| --- | --- |
| Generated MCP configuration, permission profiles, argument checks, role contract and asset sync | Local regression tests and Windows CI |
| `Start-Claude*.cmd`, Doctor detection and dedicated `CLAUDE_CONFIG_DIR` (separate login) | Validated on Windows |
| Discovery of the seven AIRE skills and eight `aire-*` roles | Validated on Windows |
| Safe headless session with Knowledge MCP (`search_knowledge`) | Validated on Windows |
| Work headless session: `aire-reverse` on the native x64 fixture with REA `open_binary`, `list_procedures`, `get_evidence_bundle`, `close_binary` | Validated on Windows |
| Safe/Work rejection of permission-widening arguments; Full cancelled without the interactive confirmation | Validated on Windows |
| stream-json telemetry summary | Validated on Windows |
| Interactive Full session, session resume, the other seven roles, Standard profile context effect | Not exercised |
