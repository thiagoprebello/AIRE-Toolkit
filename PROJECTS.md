# Projects and private state

Register a stable ID and an authorized directory. The source stays at its existing path. AIRE stores the absolute path only in the ignored local registration. First-level inventory uses file names and extensions as hints. It does not establish a complete technology inventory or permission to execute a binary.

```powershell
.\aire.cmd project register lab 'D:\Authorized\Example'
.\aire.cmd project inspect lab
.\aire.cmd memory add project lab evidence "The owned fixture build passed the smoke test."
.\aire.cmd knowledge --project lab "build smoke test"
```

Project memory lives under `projects/<id>/memory/`. Keep private evidence, logs and benchmark files under that project's ignored directory and link them from memory. Toolkit-generated logs use the ignored `logs/` directory. A query scoped to a project reads that project plus global memory. Promote only reviewed, generalized findings to `memory/`; no automatic promotion is performed.

A fresh clone has no project registrations, stored knowledge or populated index. Review external path registrations after relocation.
