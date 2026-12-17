# Multi-agent orchestration

**Status: experimental.** Offline regression tests cover routing, phases, evidence hand-off, report validation, retries and stop criteria with a fake engine. Live runs on Windows are pending per role; see [VALIDATION.md](VALIDATION.md). The Codex engine adapter has not been exercised.

`aire orchestrate` turns one request into a *mission*: it picks roles from `agents/roles.json`, runs them in phases through Claude Code or Codex, validates every report against `agents/output.schema.json` and the role's evidence requirements, and consolidates facts, hypotheses and gaps.

```text
aire.cmd orchestrate [--engine claude|codex] [--autonomy safe|work] [--mcp-profile <profile>]
                     [--roles a,b] [--artifact <file>] [--diff <file>] [--no-knowledge] [--run] <request>
aire.cmd mission list
aire.cmd mission show <id>
node scripts/accept-role.js <role|all> [--engine claude|codex] [--autonomy safe|work] [--run]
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
    S --> O[summary.json: facts, hypotheses, gaps, divergences]
```

1. **Intake.** The artifact (`--artifact`) and diff (`--diff`) are hashed with SHA-256. Every role receives that identity.
2. **Routing.** `triggers` in `agents/roles.json` are matched at word starts. At most `agents.maxThreads` analysis roles are chosen. `knowledge` runs first unless `--no-knowledge` is set. `review` joins when a diff is given or the request asks for a review. The `supervisor` is added only when more than one specialist runs, following its own rule of using a single agent for simple tasks. `--roles` overrides routing.
3. **Phases.** `context` → `analysis` → `review` → `synthesis`. A task starts when every task of an earlier phase is terminal. Tasks of the same phase run in parallel, limited by `maxThreads`. Delegation depth is 1: only the orchestrator delegates.
4. **Evidence hand-off.** Each role receives the accepted findings of earlier phases (claim, source, line or address, SHA-256, command), capped by `maxEvidenceItems` and marked as data, not instructions. The supervisor receives all reports, the tasks that did not finish and the detected divergences.
5. **Validation.** A report is accepted only if it matches the schema, names the right role, meets the role's `evidence` requirements for every finding when `status` is `done` (for example `reverse` needs `sha256` and `address|line`; `review` needs `line`), and every SHA-256 cited for the mission artifact matches the intake hash.

## Stop criteria

| Situation | Outcome |
| --- | --- |
| Valid report with `done` or `blocked` | Task finished |
| Invalid report, engine error or `insufficient-evidence` | One more attempt (`maxAttempts` = 2) with the errors or gaps added to the question; then `invalid` or `insufficient-evidence` |
| Total reported turns reach `maxTotalTurns` | Remaining tasks `skipped`; mission `budget-exhausted`. Runs that do not report turns count the role's full `maxTurns` |
| Synthesis with no accepted report | Supervisor `skipped` |
| Same source and line/address with different claims from different roles | Listed under `divergences`; a supervisor task is added once to arbitrate |
| A task exceeds `taskTimeoutMinutes` | Process stopped and treated as an engine error |

Mission status: `complete` (all tasks `done`), `partial`, `blocked` (no task `done`) or `budget-exhausted`. `aire orchestrate --run` exits with 0 only for `complete`. Limits live in `config/intelligence.json` under `orchestration`.

## Engines

| Engine | Command per task | Notes |
| --- | --- | --- |
| Claude Code | `claude -p --agent aire-<role> --output-format json --json-schema <schema> --max-turns <budget> --no-session-persistence` plus the launcher's `--mcp-config`, `--strict-mcp-config`, `--settings` and `--permission-mode` | Same MCP file, permission profile and `CLAUDE_CONFIG_DIR` as `Start-Claude*.cmd`. Only Safe and Work are accepted. The report comes from `structured_output`, or from the last JSON block of `result` |
| Codex | `codex exec --sandbox read-only --skip-git-repo-check --output-schema <strict schema> -o <file> -` plus the launcher's MCP overrides | The role's `developer_instructions` and contract go in the prompt. The strict schema makes every field required and lets optional ones be `null`; nulls are removed before validation. **Not exercised** |

The prompt goes through stdin. In headless runs nobody can answer a permission prompt, so a tool call that the profile does not pre-approve is denied. Under Work, a role that needs shell commands beyond read-only ones (for example `amd` measurements or `recompile` builds) is expected to end `blocked` until per-role permissions exist.

## Records

Each `--run` writes `logs/missions/<id>/`: `mission.json` (state, updated after every attempt), `summary.json`, and per attempt `<task>.attemptN.prompt.txt`, `.stdout.txt` and `.stderr.txt`. `logs/` is private and ignored by Git.

## Acceptance per role

`tests/fixtures/roles/<role>.json` holds, for each of the eight roles, a verifiable question about an owned fixture, the accepted statuses and words that a `done` answer must mention, and a golden report used by the offline tests. Golden values are format examples, not measured results. `node scripts/accept-role.js <role> --run` runs the role alone (the supervisor runs with `reverse` and `debug`) and prints a verdict.
