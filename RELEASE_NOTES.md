# AIRE Toolkit v0.1.0-alpha

This Windows x64 pre-release provides a generic, agentic software investigation toolkit with Codex CLI as the current agent integration.

## Implemented and validated

- Three autonomy profiles and Codex session resumption.
- External project registration, scoped Markdown and JSONL memory, and evidence references.
- SQLite FTS5, local multilingual E5 embeddings through ONNX Runtime, and hybrid ranking with lexical fallback.
- A reduced static REA MCP catalog, a full catalog, and Knowledge MCP with context budgeting.
- Native x64 PE inspection with REA and Ghidra, JavaScript analysis, and retrieval tests using owned fixtures. See [validation](https://github.com/thiagoprebello/AIRE-Toolkit/blob/v0.1.0-alpha/VALIDATION.md).

## Requirements and installation

Use Windows x64 and the pinned portable Node.js release. Follow the [installation guide](https://github.com/thiagoprebello/AIRE-Toolkit/blob/v0.1.0-alpha/INSTALLATION.md) to check archive hashes, provision optional providers, and run `Setup.cmd --core` or `Setup.cmd`. Use `Start.cmd` for the separately provisioned Codex and REA workflow. The semantic encoder also needs the pinned runtime and model files described in the [RAG guide](https://github.com/thiagoprebello/AIRE-Toolkit/blob/v0.1.0-alpha/RAG.md). External binaries and model weights are obtained separately under their own terms.

## Limits and roadmap

Setup verifies installed prerequisites. It does not perform full automatic provisioning. This alpha has not completed disconnected relocation, update activation, or rollback validation. Active debugging, performance workflows, multiple specialist roles, graphics analysis, and additional executable formats require provider-specific acceptance. The [roadmap](https://github.com/thiagoprebello/AIRE-Toolkit/blob/v0.1.0-alpha/ROADMAP.md) also covers advanced orchestration, reflection, evaluation, and retrieval calibration.

Original AIRE code is licensed under MIT. Third-party licenses are listed in the [notices](https://github.com/thiagoprebello/AIRE-Toolkit/blob/v0.1.0-alpha/THIRD_PARTY_LICENSES.md).
