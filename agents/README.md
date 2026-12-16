# Papéis AIRE

- `roles.json`: contrato único dos oito papéis (responsabilidades, fora do escopo, skills, ferramentas e MCP permitidos, acesso de escrita, critério de parada e orçamento).
- `output.schema.json`: formato do relatório que cada papel devolve.
- `<id>.toml`: configuração usada pelo Codex com `Start.cmd --aire-agents` (`multi_agent_v2`, `max_threads` 3, `max_depth` 1).
- `.claude/agents/aire-<id>.md`: versão Claude Code (experimental), gerada por `scripts/sync-claude-assets.js` a partir de `roles.json`.

O supervisor atribui a cada papel uma pergunta verificável e a evidência já coletada. Delegue só trabalho independente ou revisão independente que faça parte do aceite. O agente principal mantém escopo, autorizações, alterações e síntese.
