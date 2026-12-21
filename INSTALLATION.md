# Installation on Windows x64

Requirements: Windows 10 1809 or later on x64, a writable NTFS folder, about 2.5 GB free (about 4 GB with every option) and an account for the AI engine you choose. Administrator rights are not needed.

## Quick install

1. Clone the repository, or download the ZIP and extract it.
2. Open the folder and double-click `Install.cmd`, or run it in a terminal:

   ```powershell
   .\Install.cmd
   ```

3. Read the plan and confirm. When every check shows `[ok]`, start the engine and sign in:

   ```powershell
   .\Start-Claude-Safe.cmd
   ```

   Type `/login` the first time. With Codex, use `.\Start-Safe.cmd`.

## What it installs

| Component | Purpose | Default |
| --- | --- | --- |
| Node.js, portable | Runs AIRE | Always |
| REA | Connects the AI to the analysis tools | Always |
| Ghidra and Temurin JDK | Native binary analysis | Yes, unless `--no-ghidra` |
| Claude Code | AI engine | Yes, unless an engine is already installed |
| Codex | AI engine | `--engine codex` or `--engine both` |
| Local embeddings | Semantic search | `--semantic` |

| Option | Effect |
| --- | --- |
| `--engine claude\|codex\|both\|none` | Choose the AI engine |
| `--no-ghidra` | Skip Ghidra and Java |
| `--semantic` | Add local semantic search |
| `--yes` | Do not ask for confirmation |
| `--dry-run` | Only show the plan. Portable Node.js is still downloaded if missing, because the plan runs on it |

## How it behaves

- Versions, official URLs and SHA-256 values are pinned in [observed-versions.json](config/observed-versions.json). npm packages come from the lockfiles in `config/rea` and `config/semantic`. An archive with a different hash is discarded.
- Files go to `runtime/` and `tools/` inside the AIRE folder. The installer does not change the registry, the system PATH or other programs. Engines keep their login and history in your user profile.
- Run it again at any time. Installed components are kept and interrupted downloads resume. If a component folder has unrecognized content, it is renamed with an `.anterior-` suffix, not deleted.
- The installer does not upgrade components that are already present.
- It finishes by running the test suite, an REA analysis of an owned JavaScript fixture and, with Ghidra, an analysis of an owned x64 executable.
- npm install scripts are disabled. As a result, the Frida native module used by REA for dynamic instrumentation is not provisioned.
- Debuggers, graphics and performance tools are not installed. See [third-party notices](THIRD_PARTY_LICENSES.md) for their official sources.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Download fails | Run `.\Install.cmd` again. Behind a corporate proxy, set `HTTPS_PROXY` first |
| SHA-256 mismatch | Do not bypass it. A proxy or antivirus may be altering the file; try another network |
| `EPERM` or `EBUSY` | Close programs using the AIRE folder and run it again |
| A final check shows `[FAILED]` | Run `.\Doctor.cmd` and compare it with the table above |

To uninstall, delete the AIRE folder. Engine login and history are in `%LOCALAPPDATA%\AIRE-Toolkit`.

## Manual installation

Download the archives listed in [observed-versions.json](config/observed-versions.json) and verify their SHA-256 values. Extract Node.js under `runtime/node/`, the JDK under `runtime/java/`, Ghidra under `tools/ghidra/` and Codex under `runtime/codex/`. For REA, copy both files from `config/rea/` to `runtime/rea/` and run the portable npm with `ci --ignore-scripts` there. The [RAG guide](RAG.md) covers embeddings and the [skills guide](SKILLS.md) covers optional skill packs.

`Setup.cmd` checks the installation without downloading anything. It needs one engine, Claude Code or Codex. Use `Setup.cmd --no-ghidra` without native analysis, or `Setup.cmd --core` to validate Node.js alone.
