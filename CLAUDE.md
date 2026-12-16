@AGENTS.md

# Claude Code no AIRE (experimental)

- Inicie pelos launchers `Start-Claude.cmd` (Work), `Start-Claude-Safe.cmd` ou `Start-Claude-Full.cmd`. Eles conectam os servidores MCP `rea` e `aire_knowledge` e aplicam o perfil de permissões; veja `CLAUDE-CODE.md`.
- Skills AIRE ficam em `.claude/skills` e os papéis em `.claude/agents/aire-*.md`. Ambos são gerados por `scripts/sync-claude-assets.js` a partir de `.agents/skills` e `agents/roles.json`; edite as fontes, não as cópias.
- Ao delegar a um papel `aire-*`, passe uma pergunta verificável e a evidência já coletada. O papel devolve JSON conforme `agents/output.schema.json`.
- Não grave em `memory/`, `projects/`, `logs/` ou `benchmarks/` sem pedido explícito e nunca os inclua em commits.
