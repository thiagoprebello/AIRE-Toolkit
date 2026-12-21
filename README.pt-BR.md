# AIRE Toolkit

**Artificial Intelligence Reverse Engineering Toolkit**

[![Licença MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Testes Windows](https://github.com/thiagoprebello/AIRE-Toolkit/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/thiagoprebello/AIRE-Toolkit/actions/workflows/tests.yml)
[![v0.1.0-alpha](https://img.shields.io/badge/Release-v0.1.0--alpha-blue.svg)](https://github.com/thiagoprebello/AIRE-Toolkit/releases/tag/v0.1.0-alpha)
[![Windows x64](https://img.shields.io/badge/Platform-Windows%20x64-informational.svg)](INSTALLATION.md)
[![Alpha](https://img.shields.io/badge/Stage-Alpha-orange.svg)](ROADMAP.md)

Uma plataforma portátil de inteligência artificial agêntica para engenharia reversa de software, análise de binários, debugging e investigação de desempenho.

## Instalação

Baixe ou clone este repositório em um Windows x64 e execute:

```powershell
.\Install.cmd
```

O instalador mostra o que vai baixar, pede confirmação, instala Node.js portátil, REA, Ghidra, Java e Claude Code dentro da pasta do AIRE e testa o resultado. Depois, abra `.\Start-Claude-Safe.cmd` e faça login com a sua conta. Para usar o Codex, rode `.\Install.cmd --engine codex`. Veja [todas as opções](INSTALLATION.md).

## Visão geral

O AIRE combina ferramentas especializadas, memória de investigação e um agente atualmente integrado ao Codex. O núcleo serve a qualquer software autorizado. Shaders, pipelines gráficos e diagnóstico AMD são especializações opcionais.

Os launchers configuram a autonomia do Codex. O REA MCP conecta os provedores de análise, como o Ghidra. O Knowledge MCP recupera evidências por escopo com SQLite FTS5 e embeddings multilíngues locais, dentro de um orçamento de contexto. [Diagrama de arquitetura](ARCHITECTURE.md) · [RAG local](RAG.md) · [Perfis MCP](MCP.md)

`Start-Claude-Safe.cmd`, `Start-Claude.cmd` e `Start-Claude-Full.cmd` iniciam o Claude Code com os mesmos servidores MCP, skills e papéis, validados no Windows com fixtures próprias. O perfil Work do Claude Code não é sandbox de SO. Veja [Claude Code](CLAUDE-CODE.md).

Experimental: `aire.cmd orchestrate` distribui um pedido entre os oito papéis, passa adiante a evidência aceita e valida cada relatório antes de consolidar. Veja [orquestração](ORCHESTRATION.md).

A versão **v0.1.0-alpha** é destinada ao Windows x64. As validações com fixtures próprias cobrem PE nativo x64 com REA/Ghidra, JavaScript, recuperação local e uso simultâneo de REA MCP e Knowledge MCP em sessões autenticadas. Depuração ativa, outros formatos e análises avançadas precisam de validação por provedor.

O instalador automático é posterior a essa versão e está na `main`. A relocação offline completa e o rollback seguem no roadmap. O código próprio usa a [licença MIT](LICENSE). Os componentes externos mantêm [suas licenças e atribuições](THIRD_PARTY_LICENSES.md).

Consulte [instalação](INSTALLATION.md), [comandos](COMMANDS.md), [arquitetura](ARCHITECTURE.md) e [roadmap](ROADMAP.md).
