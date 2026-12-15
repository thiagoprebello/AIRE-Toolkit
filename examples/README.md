# Examples

## Identify a native executable

Provision REA and Ghidra, then run `aire.cmd fixture "PE x64 Ghidra"`. Compare the resulting provider version, procedure list and artifact hash with the fixture source.

## Register an external source directory

Use `aire.cmd project register sample <authorized-directory>`, then `aire.cmd project inspect sample`. Record an observation as project memory and retrieve it with `aire.cmd knowledge --project sample <query>`.

## Keep facts and hypotheses distinct

Record verified test results as `evidence` and hypotheses as `hypothesis`. Cite the build and artifact hash. Scope the next comparison to the same verified build and hardware.
