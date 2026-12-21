# Claude Code engine

AIRE can launch [Claude Code](https://code.claude.com/docs) as an alternative agent engine. Codex remains the default and its launchers are unchanged. **Status: validated on Windows x64 with owned fixtures** (Claude Code 2.1.351): launchers, Safe and Work headless sessions, Knowledge MCP, REA through the `aire-reverse` role, skill and role discovery, argument checks and the Full cancellation path. Interactive Full sessions, session resume, the other seven roles and the Standard profile's context effect were not exercised. See [VALIDATION.md](VALIDATION.md).

## Requirements

- Claude Code. `Install.cmd` places a pinned copy in `runtime\claude` when no engine is found. You can also use your own copy, installed with the native Windows installer (`claude.exe`) and reachable through `PATH`, `runtime\claude\claude.exe`, or the `AIRE_CLAUDE` variable.
- The same portable Node.js and REA runtime used by the Codex launchers.

## Launchers

| Launcher | Permission mode | Settings file |
| --- | --- | --- |
| `Start-Claude-Safe.cmd` | `plan` | `config/claude/safe.json`: edits, web tools, `git push` and network shell commands denied; Knowledge MCP pre-approved |
| `Start-Claude.cmd` | `acceptEdits` | `config/claude/work.json`: web access asks, `git push` denied, file-tool writes limited to working directories; Knowledge MCP and the ten Standard REA tools pre-approved |
| `Start-Claude-Full.cmd` | `bypassPermissions` | `config/claude/full.json`; requires typing `ACESSO IRRESTRITO` in a terminal |

Each launcher:

1. Generates `mcp-<profile>.json` with the REA and Knowledge MCP servers, using paths resolved from the current AIRE folder, so the installation can be moved. It passes it with `--mcp-config` and `--strict-mcp-config`.
2. Sets `MCP_TIMEOUT=60000` and `MCP_TOOL_TIMEOUT=180000` unless already defined.
3. Sets `CLAUDE_CONFIG_DIR` to `%LOCALAPPDATA%\AIRE-Toolkit\claude` (override with `AIRE_CLAUDE_CONFIG_DIR`), so sessions, history and login stay out of the user profile. The first start asks you to log in again in this dedicated folder.
4. Synchronizes `.claude/skills` and `.claude/agents` from their sources.
5. Passes the remaining arguments to `claude` unchanged. `--mcp-profile` and `--aire-agents` are accepted in any order before them.

Run the launchers as `.\Start-Claude.cmd` (also `.\Doctor.cmd`, `.\aire.cmd`). Windows can be configured with `NoDefaultCurrentDirectoryInExePath=1`, and then CMD does not look for scripts in the current folder by bare name.

The first start of each launcher with a new `CLAUDE_CONFIG_DIR` has no login. Open `.\Start-Claude-Safe.cmd` interactively and run `/login` before any `-p` run; otherwise `-p` stops with `Not logged in`.

Safe and Work reject arguments that widen permissions or replace the configuration (`--dangerously-skip-permissions`, `--permission-mode`, `--settings`, `--mcp-config`, `--add-dir`, `--allowedTools`, `--plugin-dir`, …). Put the prompt after `--` when using `-p`, for example `Start-Claude.cmd -p -- "question"`.

**Work is not an operating-system sandbox.** Codex Work runs commands inside the Windows sandbox; Claude Code relies on permission rules and prompts. Shell commands approved in Work run with your account's access. Use Safe for untrusted material.

## Instructions, skills and roles

- `CLAUDE.md` imports `AGENTS.md`, so both engines receive the same working rules.
- `.claude/skills/<name>/SKILL.md` are byte copies of `.agents/skills/`. Third-party skills provisioned into `.agents/skills` are copied on launch too.
- `.claude/agents/aire-<id>.md` are generated from `agents/roles.json`, the single contract for the eight roles: responsibilities, non-goals, skills, allowed tools and MCP servers, write access, stop criterion, turn budget and the report format in `agents/output.schema.json`. All roles are read-only; changes stay with the main agent. The Codex `agents/*.toml` files are unchanged.
- Edit the sources, then run `node scripts/sync-claude-assets.js`. `--check` verifies without writing; the test suite fails when the copies drift.

`--aire-agents` is accepted for symmetry but has no effect: Claude Code always discovers the `aire-*` roles.

## MCP profiles

Every profile, Safe included, sees the full REA catalog by default, as the Codex launchers do. Tool visibility is not permission: Safe pre-approves only Knowledge MCP, so every REA call asks first, and a `-p` run with no one to answer denies it. Work pre-approves the ten Standard REA tools plus `get_evidence_bundle` (marked `readOnlyHint` by REA 7.0.0) and `inspect_analysis_view`, which only read Evidence the session already retained. No AIRE profile adds an allow rule for Bash, but Claude Code itself runs a built-in set of read-only commands (`ls`, `cat`, `head`, `grep`, `find`, `wc`, `cd`, read-only `git`, and similar) without a prompt when they act on paths inside the working directories; observed in the Windows smoke with `sha256sum` on a fixture. Other shell commands, paths outside the working directories and network commands still prompt, and a `-p` run denies them. Work (`acceptEdits`) also auto-accepts file edits and common filesystem commands such as `mkdir`, `touch`, `mv` and `cp` inside the working directories. See [read-only commands](https://code.claude.com/docs/en/permissions#read-only-commands) and [permission modes](https://code.claude.com/docs/en/permissions#permission-modes). In every profile the REA catalog stays `full`; only the pre-approved list differs.

Claude Code loads MCP tool schemas on demand, so the full REA catalog does not cost the context the Codex Standard filter was designed to save. `--mcp-profile standard` sets the same REA catalog variable but does not filter tools. This difference has not been measured.

## Telemetry

```cmd
.\Start-Claude.cmd -p --output-format stream-json --verbose -- "question" > run.jsonl
node scripts\claude-telemetry.js run.jsonl
```

The summary reports duration, turns, tokens, cost and calls per tool for A/B/C comparisons. Keep run outputs under `logs\`, which is excluded from Git.
