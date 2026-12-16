# Agent skills

The repository includes seven AIRE skills under `.agents/skills/`. They cover reverse engineering, crash investigation, performance measurement, recompilation, project memory, AMD optimization and shader debugging. GPU-specific skills are optional and should be selected only where relevant.

The REA and Superpowers skill packs are provisioned separately. Copy the REA skill from the verified REA 7.0.0 package and the Superpowers skills from the pinned revision `22f0b463e7a5e579904dd6211a520321035526f7`, preserving their bytes and notices. The operational system previously discovered all 23 after those packs were provisioned. The clean repository includes the seven owned skills only.

The experimental Claude Code engine reads byte copies under `.claude/skills/`, kept in sync by `scripts/sync-claude-assets.js` and checked by the test suite.

Use `scripts/test-codex-skills.js` with portable Node after provisioning Codex to inspect native discovery. [REA](https://github.com/morluto/rea) · [Superpowers](https://github.com/obra/superpowers)
