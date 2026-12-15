# Contributing

Use a dedicated clone of the release repository and create a feature branch there. Develop with owned fixtures and keep investigation workspaces separate. If a fix originates in a private installation, transfer only the reviewed source change and generic test inputs to the release clone.

Run the independent test suite and inspect the staged diff before opening a pull request. Run `node scripts/audit-release.js --git` to review reachable blobs and use a separate local audit for organization-specific sensitive patterns. Keep findings and private deny lists outside the repository and Actions. Review changes and Actions output before merging. Do not attach private data, populated indexes, dumps or external software to releases.

Explain observable behavior and how to reproduce results. Keep documentation in English and update the Portuguese overview when relevant. Contributions to original AIRE code are subject to the [MIT License](LICENSE). Preserve license and provenance notices when incorporating authorized third-party material.
