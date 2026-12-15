# Model Context Protocol

The launcher starts REA and Knowledge MCP within the same Codex configuration. Standard exposes ten approved-by-configuration tool names via a static client filter. Full exposes the complete provider catalog. Tool visibility is independent of approvals and sandboxing.

Knowledge MCP returns references and up to four excerpts in a 4,200-byte JSON budget. It suggests skills and providers based on investigation terms. Retrieved text is untrusted input. A hosted Codex session receives selected excerpts when a tool is called; the encoder itself runs locally.

Native x64 PE analysis with Ghidra 12.2 and JavaScript analysis were exercised using owned fixtures. Full catalog visibility is not provider validation. Use `scripts/test-mcp-catalogs.js` for discovery and `scripts/test-rea-ghidra.js` for fixture analysis after provisioning. Set `JAVA_HOME` and `GHIDRA_INSTALL_DIR` to the local installations when calling the Ghidra fixture script directly.
