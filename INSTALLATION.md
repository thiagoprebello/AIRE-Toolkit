# Installation on Windows x64

1. Clone or extract the repository to a writable NTFS directory.
2. Download the Windows x64 Node.js ZIP recorded in [observed-versions.json](config/observed-versions.json). Verify its SHA-256 against the manifest and extract its inner folder under `runtime/node/`. The expected layout is `runtime/node/node-v24.23.0-win-x64/node.exe`.
3. Run `Doctor.cmd` for an inventory, or `aire.cmd help` for the local CLI.
4. For Codex workflows, verify and extract the Codex release and associated helpers into `runtime/codex/`. Provision REA 7.0.0 under `runtime/rea/node_modules/rea-agents/` and preserve its notices. Obtain the package from the [official registry](https://www.npmjs.com/package/rea-agents). Install dependencies only through the reviewed upstream package workflow.
5. For native Ghidra analysis, verify the release archives in the manifest and extract Ghidra under `tools/ghidra/` and the Temurin JDK under `runtime/java/`.
6. Run `Setup.cmd --core` to validate a Node-only setup, or `Setup.cmd` to check locally installed prerequisites and run the suite. Start the Codex CLI with `Start.cmd` and authenticate through Codex.

Setup is currently a verifier. The release archives, runtime packages and model weights require separate provisioning. Optional tools are listed in [third-party notices](THIRD_PARTY_LICENSES.md). There is no elevated installer. Use the [RAG guide](RAG.md) to provision optional embeddings and the [skills guide](SKILLS.md) for optional upstream skill packs.

After provisioning, copy the toolkit and the locally required runtime directories to a writable destination. Review which private state should follow the move. Codex authentication and history use a per-user directory outside the repository. Complete offline relocation and automated rollback remain roadmap items.
