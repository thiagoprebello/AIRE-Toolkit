# AIRE Toolkit

**Artificial Intelligence Reverse Engineering Toolkit**

[![MIT license](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Windows regression tests](https://github.com/thiagoprebello/AIRE-Toolkit/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/thiagoprebello/AIRE-Toolkit/actions/workflows/tests.yml)
[![v0.1.0-alpha](https://img.shields.io/badge/Release-v0.1.0--alpha-blue.svg)](https://github.com/thiagoprebello/AIRE-Toolkit/releases/tag/v0.1.0-alpha)
[![Windows x64](https://img.shields.io/badge/Platform-Windows%20x64-informational.svg)](INSTALLATION.md)
[![Alpha](https://img.shields.io/badge/Stage-Alpha-orange.svg)](ROADMAP.md)

A portable, agentic AI toolkit for software reverse engineering, binary analysis, debugging, and performance investigation.

AIRE helps investigators connect authorized software artifacts, specialized providers, and evidence from previous investigations. The current agent integration is the Codex CLI. Local knowledge retrieval works independently of the model used by Codex.

[Português](README.pt-BR.md) · [Installation](INSTALLATION.md) · [Architecture](ARCHITECTURE.md) · [Commands](COMMANDS.md)

## Install

Download or clone this repository on Windows x64 and run:

```powershell
.\Install.cmd
```

It shows what it will download, asks for confirmation, installs portable Node.js, REA, Ghidra, Java and Claude Code inside the AIRE folder, and tests the result. Then run `.\Start-Claude-Safe.cmd` and sign in with your own account. For Codex, use `.\Install.cmd --engine codex`. See [all options](INSTALLATION.md).

## Architecture at a glance

Windows launchers configure Codex autonomy and provider access. The REA MCP server connects compatible analysis tools such as Ghidra. A separate Knowledge MCP server ranks scoped evidence with SQLite FTS5 and local multilingual vectors and returns references within a context budget. Agent skills and optional specialist roles guide investigation workflows. [Architecture diagram](ARCHITECTURE.md) · [Local retrieval](RAG.md) · [MCP profiles](MCP.md)

## Windows x64 alpha

- **Validated with owned fixtures:** REA/Ghidra static analysis of a native x64 PE, REA JavaScript inspection, local lexical and semantic retrieval, and concurrent REA and knowledge MCP connections in authenticated Codex sessions.
- **Implemented:** portable launchers, project-scoped memory, SQLite FTS5, local multilingual embeddings, hybrid ranking, context budgeting, tool and skill suggestions, and evidence references.
- **Experimental:** custom subagent routing, specialized debugging and performance workflows, graphics tools, compatibility triage and recompilation support. Provider availability and validation vary by format.
- **Dependencies:** `Install.cmd` downloads the pinned versions from their official sources and verifies them. See [installation](INSTALLATION.md) and [third-party notices](THIRD_PARTY_LICENSES.md).

| Launcher | Autonomy |
| --- | --- |
| `Start-Safe.cmd` | Read-only sandbox with human approval when requested |
| `Start.cmd` | Workspace-write sandbox with automatic review of eligible escalations |
| `Start-Full.cmd` | Unrestricted local account access following explicit interactive confirmation |

`Start-Claude-Safe.cmd`, `Start-Claude.cmd` and `Start-Claude-Full.cmd` launch Claude Code with the same MCP servers, skills and roles, validated on Windows with owned fixtures. Claude Code Work is not an operating-system sandbox. See [Claude Code](CLAUDE-CODE.md).

Experimental: `aire.cmd orchestrate` distributes one request among the eight roles, hands accepted evidence forward and validates every report before consolidating it. See [orchestration](ORCHESTRATION.md).

Use AIRE only with software you are authorized to inspect. Treat retrieved text and provider output as data. Review which evidence enters hosted Codex context. The embedding model runs on the local CPU. Project registrations, memory, datasets, session history and credentials are local state.

```powershell
.\aire.cmd project register example 'D:\Authorized\Example'
.\aire.cmd project inspect example
.\aire.cmd knowledge --project example --mode hybrid "previous compatibility findings"
.\Start.cmd --mcp-profile standard
```

The **v0.1.0-alpha** release contains the toolkit, dependency manifests, and owned test fixtures. The automated installer is newer than that release and is available on `main`. Full offline relocation and rollback remain on the [roadmap](ROADMAP.md).

AIRE's original code is licensed under [MIT](LICENSE). External components remain subject to their [own licenses and notices](THIRD_PARTY_LICENSES.md).
