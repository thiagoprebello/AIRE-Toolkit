# Changelog

## Unreleased

- Added `Install.cmd`, which provisions the pinned portable Node.js, REA, Ghidra, Temurin JDK and an AI engine from official sources with hash verification, then tests the result. Optional: Codex and local embeddings.
- `Setup.cmd` accepts either Claude Code or Codex, names the missing prerequisites and supports `--no-ghidra`.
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
