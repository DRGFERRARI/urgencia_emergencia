# Primeiros passos do Dose e Conduta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar as etapas 4 a 7 no domínio do aplicativo após os testes.

**Architecture:** HTML único com superfícies auxiliares isoladas, diálogos acessíveis, fragmentos públicos fixos e guia estático. Separar as simulações da lógica clínica.

**Tech Stack:** HTML, CSS, JavaScript, Node, Playwright, GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-23-ajuda-plantao-design.md

## Global Constraints

- Manter a identidade Rótulo, alertas e cálculos da versão anterior. Preservar o uso local.
- Testar cada recurso isoladamente nos dois motores e depois executar a regressão completa.
- Publicar apenas o conteúdo verificado. Confirmar os bytes no domínio e repetir os casos públicos sem enviar mensagens.

## Review Focus

- A entrada direta e as visitas seguintes não podem bloquear o plantão, inclusive com armazenamento negado (1).
- O tutorial não pode alterar a ficha, o texto editado, as preferências, o histórico clínico ou a área de transferência (1).
- Uma busca em curso, o gesto Voltar ou a abertura por link não podem causar perda de contexto ou prender o usuário (1 e 3).
- Nenhuma ação de compartilhamento deve incluir a URL corrente ou dados do caso, contatar terceiros sem ação ou declarar sucesso indevido (2).
- Ajuda, tutorial e compartilhamento devem ser legíveis e operáveis em 320 px, nos dois temas, por teclado e offline (1 a 3).

### Task 1: Apresentação e tutorial em ambiente separado

**Files:** index.html, tests/ajuda.test.js
**Interfaces:** cartão inicial, botão Como usar, #tutorial, navegação interna e saída.

- [x] Exercitar primeira visita, dispensa, oito passos, isolamento, atalhos e retorno nos testes. Confirmar falha na versão anterior com `node tests/ajuda.test.js entrada`.
- [x] Implementar apresentação opcional, simulações e histórico independente. Garantir saída a qualquer passo.
- [x] Conferir `node tests/ajuda.test.js` em Chromium e com `WEBKIT=1`, sem erros. Inspecionar telas. Registrar o commit.

### Task 2: Compartilhamento entre colegas

**Files:** index.html, guia-rapido.pdf, compartilhar.png, tests/ajuda.test.js
**Interfaces:** painel Compartilhar, link oficial, QR local, guia, Web Share e WhatsApp.

- [x] Cobrir link privado de teste, permissões negadas, cancelamento e ausência das APIs. Confirmar que `node tests/ajuda.test.js compartilhar` falha.
- [x] Implementar painel com conteúdo fixo, QR incorporado, guia aprovado e seleção manual do link.
- [x] Repetir os testes nos dois motores, decodificar o QR renderizado e comparar o PDF com o original. Registrar o commit.

### Task 3: Página de ajuda e integração

**Files:** index.html, tests/ajuda.test.js, tests/app.test.js, .gitattributes
**Interfaces:** #ajuda, atalhos da página para tutorial e compartilhamento, navegação de retorno e versão offline.

- [x] Cobrir acesso direto, busca, referências, saída por teclado e retorno. Confirmar falha em `node tests/ajuda.test.js ajuda`.
- [x] Implementar tópicos pesquisáveis, ajuda contextual, links e rotas de retorno. Atualizar identificação do aplicativo sem alterar a data do catálogo.
- [x] Restringir os quatro rótulos em maiúsculas à central e conferir as chaves e os valores das preferências de primeiro acesso e favoritos. Tratar o PDF como binário para preservar seus bytes.
- [x] Executar toda a suíte de ajuda nos dois motores, inspecionar layout e registrar o commit. Executar também `node tests/app.test.js`, `node tests/plantao.test.js` e `node tests/clinica.test.js` antes da publicação e revisão final.
