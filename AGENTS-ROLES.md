# Agent roles

Use `Start.cmd --aire-agents` to opt into native Codex multi-agent support. The stable role IDs are retained for compatibility.

| ID | Role |
| --- | --- |
| supervisor | Technical Supervisor |
| reverse | Reverse Engineering and Binary Analysis Specialist |
| shaders | Graphics and Shader Specialist |
| amd | Performance Specialist with optional AMD specialization |
| debug | Debugging and Crash Specialist |
| recompile | Recompilation Specialist |
| review | Code Reviewer |
| knowledge | Knowledge Specialist |

The contract for each role (responsibilities, non-goals, skills, tools, write access, stop criterion, budget and report schema) lives in `agents/roles.json` and `agents/output.schema.json`. The Claude Code engine exposes the roles as `.claude/agents/aire-<id>.md`, generated from that contract; the Codex TOML files are unchanged.

`aire orchestrate` distributes a request among these roles, hands accepted evidence forward and validates every report; see [ORCHESTRATION.md](ORCHESTRATION.md).

Enable a role only when the task benefits from it. The Code Reviewer role was exercised on an owned fixture. The other roles are configuration templates pending individual acceptance tests.
