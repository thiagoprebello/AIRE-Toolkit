# Commands

| Entry point | Purpose |
| --- | --- |
| `Doctor.cmd` | Inventory and version checks |
| `Install.cmd` | Download, verify and test the pinned dependencies ([options](INSTALLATION.md)) |
| `Setup.cmd [--core \| --no-ghidra]` | Verify installed prerequisites and run tests |
| `Start-Safe.cmd`, `Start.cmd`, `Start-Full.cmd` | Launch the Codex CLI with the selected autonomy policy |
| `Start.cmd --mcp-profile standard` | Load the reduced REA catalog |
| `Start.cmd --mcp-profile full` | Load the complete REA catalog |
| `Start.cmd resume --all` | Open the Codex session picker |
| `Start-Claude-Safe.cmd`, `Start-Claude.cmd`, `Start-Claude-Full.cmd` | Launch Claude Code with the selected permission profile ([details](CLAUDE-CODE.md)) |
| `node scripts/sync-claude-assets.js [--check]` | Regenerate or verify `.claude/skills` and `.claude/agents` |
| `node scripts/claude-telemetry.js <run.jsonl>` | Summarize a Claude Code stream-json run |
| `aire.cmd orchestrate [--engine claude\|codex] [--roles a,b] [--artifact <file>] [--diff <file>] [--run] <request>` | Experimental: plan (default) or run a multi-agent mission ([details](ORCHESTRATION.md)) |
| `aire.cmd mission list`, `aire.cmd mission show <id>` | Read mission records in `logs/missions` |
| `aire.cmd accept <role\|all> [--run]` | Acceptance run of roles against their owned fixtures, in an isolated workspace |
| `aire.cmd project list` | List local project IDs |
| `aire.cmd project register <id> <directory>` | Register an authorized external directory |
| `aire.cmd project inspect <id>` | Inventory markers and compatible local provider candidates |
| `aire.cmd knowledge [--project <id>] [--mode lexical\|semantic\|hybrid] <query>` | Search evidence references with optional build, version and hardware filters |
| `aire.cmd fixture <JavaScript\|PE x64\|shader>` | Execute an owned fixture with the installed provider |
| `aire.cmd memory add project <id> evidence <text>` | Record project evidence |
| `aire.cmd backup <archive>`, `aire.cmd restore <archive> <new-directory>` | Back up and restore local knowledge |
| `Update.cmd check-stage <directory>` | Check a staged copy's prerequisites and tests |

For a clean test, use the portable Node executable with `--test --test-isolation=none tests/*.test.js`.
