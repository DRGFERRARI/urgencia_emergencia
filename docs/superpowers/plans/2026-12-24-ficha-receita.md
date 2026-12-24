# Dados do atendimento e receita — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduzir o trabalho ao preencher dados e ao transferir medicamentos para o sistema de prescrição.

**Architecture:** Manter o arquivo único, reutilizar as entradas fixas e agrupar os itens após as validações. Separar os avisos de receituário do texto do paciente.

**Tech Stack:** HTML, CSS, JavaScript, Node, Playwright e GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-24-ficha-receita-design.md

## Global Constraints

- Preservar a identidade visual, a navegação, as doses, os limites e a privacidade.
- Usar apenas dados fictícios e testar localmente antes de publicar. Repetir verificações na página pública.

## Review Focus

- A ação para completar um dado deve chegar ao campo correto, sem perder a busca, o cartão ou o perfil (1).
- A ciclobenzaprina precisa manter as restrições de idade, alergia e interação e expor o esquema antes do clique (1).
- A divisão por documento deve usar a apresentação correta em ambos os catálogos e nos tópicos, sem duplicações ou omissões (2).
- Cópia individual e conjunta devem respeitar edições, bloqueios, falhas de permissão, troca de paciente e mudanças durante a cópia (2 e 3).
- Conferir legibilidade e navegação por teclado e em celular, inclusive a atualização de ajuda e versão local (1 a 3).

### Task 1: Acesso direto aos dados do atendimento

**Files:** index.html, tests/fluxo.test.js, tests/app.test.js, tests/clinica.test.js
**Interfaces:** peso, idade, unidade, escolha do perfil, busca da Ficha, cartão de adulto.

- [x] Reproduzir a barreira em Adulto e Ficha com `node tests/fluxo.test.js dados`.
- [x] Mostrar campos e atalhos no mesmo atendimento. Trocar a escolha única por aviso e inclusão explícita na ciclobenzaprina.
- [x] Testar sincronização, idade ausente, inválida e limítrofe, mudança de contexto e larguras nos dois motores.

### Task 2: Agrupamento do receituário

**Files:** index.html, tests/fluxo.test.js, tests/plantao.test.js, tests/app.test.js
**Interfaces:** partesReceita, etiquetas por apresentação, títulos e alertas do painel.

- [ ] Reproduzir a separação com `node tests/fluxo.test.js receita` e verificar classificação por apresentação.
- [ ] Agrupar itens compatíveis conservando vias, ordem e numeração. Explicar as exceções.
- [ ] Testar analgesia, controle especial, antimicrobianos, B, lotes, bloqueios e edições nos dois motores.

### Task 3: Cópia do conjunto, ajuda e entrega

**Files:** index.html, REVISAO.md, tests/fluxo.test.js, tests/ajuda.test.js
**Interfaces:** painel de saída, área de transferência, Novo, ajuda, tutorial e arquivo local.

- [ ] Exercitar `node tests/fluxo.test.js copia` antes da implementação.
- [ ] Acrescentar cópia conjunta para o prontuário com salvaguardas. Atualizar ajuda e registrar critérios.
- [ ] Rodar testes locais e regressão, rever o conjunto das mudanças e corrigir achados antes da publicação.
