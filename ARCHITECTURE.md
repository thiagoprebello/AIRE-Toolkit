# Architecture

```mermaid
flowchart LR
    U[Investigator] --> L[Windows launchers]
    L --> C[Codex CLI and autonomy policy]
    L --> A[AIRE CLI and project registry]
    C --> S[Agent skills and optional roles]
    C --> R[REA MCP]
    C --> K[Knowledge MCP]
    R --> G[Ghidra and available analysis providers]
    G --> F[Authorized artifacts]
    K --> H[Context ranking and budget]
    A --> H
    H --> I[SQLite FTS5 and vector index]
    M[Global and per-project Markdown and JSONL] --> I
    E[Local E5 encoder and ONNX Runtime] --> I
    A --> M
```

The platform resolves dependencies relative to its own root. A project registration keeps the location of an authorized external directory in private local state. The registry inventories top-level markers and file extensions without running target code. Provider results and retrieved evidence should be independently checked against artifact identity, build and source.

See [projects](PROJECTS.md), [skills](SKILLS.md), [agents](AGENTS-ROLES.md), [orchestration](ORCHESTRATION.md), [retrieval](RAG.md) and [MCP](MCP.md).
