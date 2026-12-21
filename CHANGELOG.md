# Changelog

## Unreleased

- Added `Install.cmd`, which provisions the pinned portable Node.js, REA, Ghidra, Temurin JDK and an AI engine from official sources with hash verification, then tests the result. Optional: Codex and local embeddings.
- `Setup.cmd` accepts either Claude Code or Codex, names the missing prerequisites and supports `--no-ghidra`.
- Added experimental multi-agent orchestration: `aire orchestrate` routes a request to roles, runs them in phases through Claude Code or Codex, passes accepted evidence forward, validates reports against the schema, role evidence requirements and the artifact hash, retries once and stops on budget. `aire mission list|show` reads the records in `logs/missions`. See ORCHESTRATION.md.
- `agents/roles.json` gains `phase`, `triggers` and `evidence` per role. Each role has an acceptance fixture in `tests/fixtures/roles` and `aire accept` runs it in an isolated workspace, reporting `pass`, `blocked` or `fail`.
- Orchestrated Claude Code runs record permission denials and pass per-role `headless.allow` rules (RGA for `shaders`, `scripts/measure.js` for `amd`). `scripts/measure.js` times owned JavaScript fixtures. `reverse` and `debug` get fourteen read-only REA tools in headless runs.
- Isolated Claude Code runs use `--restricted` (no user, project or local settings; file tools confined to the workspace) and pass the role with `--agents`.
- Added a Claude Code engine: `Start-Claude*.cmd`, generated relocatable MCP configuration, Safe/Work/Full permission settings, dedicated `CLAUDE_CONFIG_DIR`, `CLAUDE.md`, `.claude/skills` and `.claude/agents`. See CLAUDE-CODE.md.
- Added `agents/roles.json` and `agents/output.schema.json` as the role contract.
- Launchers accept `--mcp-profile` and `--aire-agents` in any order. `aire.cmd`, `Doctor.cmd` and `Shell.cmd` clear an inherited `AIRE_NODE`.
- Doctor reports the optional Claude Code installation.
- Validated the Claude Code engine on Windows x64 with owned fixtures; see VALIDATION.md for what was not exercised.
- Knowledge MCP suggests only skills installed under `.agents/skills` or `.claude/skills` and lists the others as `unavailableSkills`.
- Launchers keep the user's PATH on Windows, where the variable is named `Path`; child processes previously received only the AIRE folders.

## v0.1.0-alpha

- Prepared a software-independent Windows x64 toolkit with portable Codex launchers, REA and Knowledge MCP.
- Added external directory registration, lightweight inventory and local project memory.
- Included local lexical, semantic and hybrid retrieval, generic fixtures and reproducible evaluations.
- Listed specialized providers separately from validated capabilities.
