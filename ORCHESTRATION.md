# Multi-agent orchestration

**Status: experimental.** Offline regression tests cover routing, phases, evidence hand-off, report validation, retries and stop criteria with a fake engine. On Windows with Claude Code, a first run of all eight roles showed that the acceptance was not blind and that headless permissions blocked some roles. A blind re-run of seven roles in the isolated workspace gave five `pass` and two `blocked` (knowledge, amd), with no denied calls. `--restricted` was added after that re-run. See [VALIDATION.md](VALIDATION.md). The Codex engine adapter has not been exercised.

`aire orchestrate` turns one request into a *mission*: it picks roles from `agents/roles.json`, runs them in phases through Claude Code or Codex, validates every report against `agents/output.schema.json` and the role's evidence requirements, and consolidates facts, hypotheses and gaps.

```text
aire.cmd orchestrate [--engine claude|codex] [--autonomy safe|work] [--mcp-profile <profile>]
                     [--roles a,b] [--artifact <file>] [--diff <file>] [--workspace repo|isolated]
                     [--no-knowledge] [--run] <request>
aire.cmd mission list
aire.cmd mission show <id>
aire.cmd accept <role|all|a,b> [--engine claude|codex] [--autonomy safe|work] [--workspace isolated|repo] [--run]
```

Without `--run` the command prints the plan and the exact command line of each task and executes nothing.

## Flow

```mermaid
flowchart LR
    R[Request + artifact SHA-256] --> T[Route by role triggers]
    T --> C[context: knowledge]
    C --> A[analysis: up to maxThreads specialists in parallel]
    A --> V[review: only with a diff or review request]
    V --> S[synthesis: supervisor]
    A -. each report .-> X{schema + role evidence + artifact hash}
    X -- invalid or insufficient-evidence --> A
    S --> O[summary.json: facts, hypotheses, gaps, overlaps]
```

1. **Intake.** The artifact (`--artifact`) and diff (`--diff`) are hashed with SHA-256. Every role receives that identity.
2. **Routing.** `triggers` in `agents/roles.json` are matched at word starts. At most `agents.maxThreads` analysis roles are chosen. `knowledge` runs first unless `--no-knowledge` is set. `review` joins when a diff is given or the request asks for a review. The `supervisor` is added only when more than one specialist runs, following its own rule of using a single agent for simple tasks. `--roles` overrides routing.
3. **Phases.** `context` → `analysis` → `review` → `synthesis`. A task starts when every task of an earlier phase is terminal. Tasks of the same phase run in parallel, limited by `maxThreads`. Delegation depth is 1: only the orchestrator delegates.
4. **Evidence hand-off.** Each role receives the accepted findings of earlier phases (claim, source, line or address, SHA-256, command), capped by `maxEvidenceItems` and marked as data, not instructions. The supervisor receives all reports, the tasks that did not finish and the *overlaps*: locations (source plus line or address) cited by more than one analysis or review role with different wording. Overlaps are usually compatible statements, so they are only listed for the supervisor to check; they never add tasks. Findings of the `context` phase are not compared.
5. **Validation.** A report is accepted only if it matches the schema, names the right role, meets the role's `evidence` requirements for every finding when `status` is `done` (for example `reverse` needs `sha256` and `address|line`; `review` needs `line`), and every SHA-256 cited for the mission artifact matches the intake hash.

## Stop criteria

| Situation | Outcome |
| --- | --- |
| Valid report with `done` or `blocked` | Task finished |
| Invalid report, engine error or `insufficient-evidence` | One more attempt (`maxAttempts` = 2) with the errors or gaps added to the question; then `invalid` or `insufficient-evidence` |
| Total reported turns reach `maxTotalTurns` | Remaining tasks `skipped`; mission `budget-exhausted`. Runs that do not report turns count the role's full `maxTurns` |
| Synthesis with no accepted report | Supervisor `skipped` |
| A task exceeds `taskTimeoutMinutes` | Process stopped and treated as an engine error |

Mission status: `complete` (all tasks `done`), `partial`, `blocked` (no task `done`) or `budget-exhausted`. `aire orchestrate --run` exits with 0 only for `complete`. Limits live in `config/intelligence.json` under `orchestration`.

## Engines

| Engine | Command per task | Notes |
| --- | --- | --- |
| Claude Code | `claude -p --agent aire-<role> --output-format json --json-schema <schema> --max-turns <budget> --no-session-persistence` plus the launcher's `--mcp-config`, `--strict-mcp-config`, `--settings` and `--permission-mode` | Same MCP file, permission profile and `CLAUDE_CONFIG_DIR` as `Start-Claude*.cmd`. Only Safe and Work are accepted. The report comes from `structured_output`, or from the last JSON block of `result` |
| Codex | `codex exec --sandbox read-only --skip-git-repo-check --output-schema <strict schema> -o <file> -` plus the launcher's MCP overrides | The role's `developer_instructions` and contract go in the prompt. The strict schema makes every field required and lets optional ones be `null`; nulls are removed before validation. **Not exercised** |

The prompt goes through stdin. In headless runs nobody can answer a permission prompt, so a tool call that the profile does not pre-approve is denied. Denied calls are recorded per task as `permissionDenials` in `mission.json` and `summary.json`.

A role can declare `headless.allow` in `agents/roles.json`: specific rules passed with `--allowedTools` only to that role's orchestrated runs, never to the launchers and never a whole shell. Current rules: `reverse` and `debug` may call fourteen read-only REA tools (`binary_overview`, `list_segments`, `procedure_info`, `procedure_assembly`, `read_function_instructions`, `procedure_pseudo_code`, `analyze_function`, `procedure_references`, `procedure_callers`, `inspect_native_instruction`, `read_bytes`, `inspect_native_exports`, `inspect_native_load_image`, `inspect_byte_entropy`), chosen from the denials of the first Windows run and checked against the REA 7.0.0 catalog: none takes an output path or edits the analysis. `inspect_with_objdump` is excluded because it runs an external executable with caller-chosen arguments, and executing the artifact stays denied; `shaders` may run `rga`; `amd` may run `node scripts/measure.js`, which only times `.js` files under `tests/fixtures` (1–20 runs, wall time per process, with hash, Node version and CPU). `headless.hint` tells the role how to use them. Every prompt also states that chained shell commands, executing binaries and reads outside the working directory are denied, and that the artifact hash is already computed, because most denied calls in the first run were `cd … && sha256sum …` chains. Anything else that needs the shell, such as executing a binary to reproduce a crash or invoking a compiler, still ends `blocked` or `insufficient-evidence` under Work.

## Workspace

`--workspace repo` (default for `orchestrate`) runs the roles in the AIRE folder. `--workspace isolated` (default for `accept`) creates a temporary folder outside AIRE with only `AGENTS.md`, `CLAUDE.md`, `.claude/agents`, `.claude/skills`, `scripts/measure.js` and the mission's artifact and diff at their relative paths, runs the roles there and deletes it at the end. With Claude Code each task also runs with `--restricted`: user, project and local settings files are ignored, so directories or rules granted in earlier interactive sessions do not apply; built-in file tools are confined to the working directory; and the shell exists only if the role lists `Bash` in `tools` (named with `--tools`). Restricted mode does not load `.claude/agents`, so the role is passed with `--agents <file>` (its contract rendered as the prompt, with its AIRE skills embedded) and selected with `--agent`. Managed settings, `--settings` (the AIRE profile) and `--mcp-config` still apply. The MCP servers run from the AIRE folder, and REA tools that take a file path can still open files outside the workspace. Codex's read-only sandbox can read absolute paths, so isolation is weaker there.

## Records

Each `--run` writes `logs/missions/<id>/`: `mission.json` (state, updated after every attempt), `summary.json`, and per attempt `<task>.attemptN.prompt.txt`, `.stdout.txt` and `.stderr.txt`. `logs/` is private and ignored by Git.

## Acceptance per role

`tests/fixtures/roles/<role>.json` holds, for each of the eight roles, a verifiable question about an owned fixture, the acceptance rule and a golden report used by the offline tests. Golden values are format examples, not measured results. `aire.cmd accept <role> --run` runs the role alone in an isolated workspace (the supervisor runs with `reverse` and `debug`) and prints one verdict per role:

| Outcome | Meaning |
| --- | --- |
| `pass` | `done`, and the claims mention every word in `accept.mustMention` |
| `blocked` | `blocked` or `insufficient-evidence` allowed by `accept.status`, and the role's gaps match `accept.prerequisite` (for example a missing RGA or compiler). The question was not answered |
| `fail` | Anything else |

Exit code: 0 when every role passes, 3 when nothing failed but some role was blocked, 1 when any role failed. `passed` is true only for `pass`.
