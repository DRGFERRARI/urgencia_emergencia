# Identidade visual "Rótulo" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vestir o `index.html` com a identidade "Rótulo" (letra Barlow embutida, cor como código, dose em 64 px, marca "D/C") sem mudar um caractere de dose ou texto clínico.

**Architecture:** Arquivo único. Os tokens de cor são trocados no lugar; o resto do CSS entra como um bloco "Identidade Rótulo" no fim da folha de estilo, seguido das fontes em base64. No JavaScript mudam só `cartao()`, `arrumarCartao()`, o desenho da tela inicial e a cor do `theme-color`.

**Tech Stack:** HTML, CSS e JavaScript ES2015 sem dependências; testes em Playwright (`node tests/app.test.js`); fontes preparadas com fonttools (`pyftsubset`), fora do repositório.

**Spec:** `docs/superpowers/specs/2026-12-22-identidade-rotulo-design.md`

## Global Constraints

- Nenhum texto de cartão muda: `textContent` de cada cartão igual ao de antes, espaço por espaço.
- Sem `:has`, sem `gap` em flex, sem pedido de rede; ES2015.
- Classes sempre visíveis no computador; regras de navegação e busca intactas.
- Contraste AA (4,5:1) no texto, nos dois temas.
- Sem estouro lateral em 320, 1024 e 1366 px.
- `git fetch origin main` antes de editar e antes do PR; outra thread pode mexer no mesmo arquivo.

## Review Focus

- Cartão de infusão: digitar a "Dose desejada" reescreve o valor; ele não pode alternar entre partido e inteiro nem perder texto.
- Valor que não é "número + unidade" (ex.: "1x/dia", "8/8 h", "—", faixa com texto longo): fica inteiro, sem `span` vazio.
- Separador entre número e unidade que não é espaço comum (espaço duro): o `textContent` precisa continuar idêntico.
- Nome de medicamento longo no cartão e na lista com a letra nova, em 320 px: sem estouro lateral.
- Navegador sem a fonte carregada ainda (ou símbolo que a Barlow não tem): cai na letra do sistema, sem quadradinho.

---

### Task 1: Marca e ícone

**Files:** Modify `index.html` (favicon em `<head>`, `<h1>`), `icone.svg`, `icone-180.png`, `tests/app.test.js` (`testeNomeIcone`).

**Interfaces:** Produces `svg.logo` dentro de `header h1` (retângulo com "D/C"), reutilizado na Task 3 por `cloneNode(true)`.

- [ ] Trocar em `testeNomeIcone` a checagem da gota por: o `href` do ícone começa com `data:image/svg+xml,%3Csvg`, não contém `linearGradient` e o `h1` tem `svg.logo` com largura ≥ 30 px em 1366 px e ≥ 20 px em 1024 px. Rodar `SO=testeNomeIcone node tests/app.test.js` e ver falhar.
- [ ] Desenhar a marca a partir dos contornos de D, barra e C da Barlow Semi Condensed Bold: cabeçalho em linha (retângulo `var(--ink)`, letras `var(--on-ink)`), ícone quadrado com D no alto à esquerda, barra diagonal e C embaixo à direita, que inverte em `prefers-color-scheme: dark`. Regravar `icone.svg` e `icone-180.png` (180 × 180).
- [ ] Rodar o teste e ver passar. Commit.

### Task 2: Cores, formas e letra

**Files:** Modify `index.html` (`<style>`, `pintarTema`), `tests/app.test.js` (novo `testeIdentidade`).

**Interfaces:** Produces tokens `--ink`, `--on-ink`, `--aviso`, `--perigo`, `--f`, `--fc`; classes de estilo `.num`, `.un`, `.r-vo|.r-im|.r-iv`, `.capa` usadas na Task 3.

- [ ] `testeIdentidade`: (a) `document.fonts.check('700 20px "Barlow SC"')` e `'400 16px Barlow'` verdadeiros depois de `document.fonts.ready`; (b) nenhum pedido de rede ao abrir (`page.on("request")` só com `file:`); (c) `getComputedStyle(body).fontFamily` começa com Barlow; (d) contraste ≥ 4,5 de `--text` sobre `--card` e de `--muted` sobre `--card` nos dois temas, e do texto do aviso sobre o amarelo; (e) `scrollWidth <= innerWidth` em 320, 1024 e 1366 px, na tela inicial e com o cartão "Sulfametoxazol + trimetoprima" aberto. Ver falhar.
- [ ] Trocar os quatro blocos de tokens pelos da direção A; `body { font: 16px/1.45 var(--f) }`; colar o bloco "Identidade Rótulo" (o `skinA.css` aprovado, sem os tokens) e os seis `@font-face` em base64 antes de `</style>`, com o aviso de direitos e licença OFL num comentário; `theme-color` escuro `#141618`.
- [ ] Rodar `SO=testeIdentidade,testeTema,testeRedesenho` e ver passar. Commit.

### Task 3: Dose partida, via no cartão e capa

**Files:** Modify `index.html` (`cartao`, `arrumarCartao`, tela inicial), `tests/app.test.js` (`testeIdentidade`).

**Interfaces:** `partirValor(v: HTMLElement): void` — se `v` não tem filhos, a linha não tem `input` e o texto casa com `^([\d.,]+(?:\s*[–-]\s*[\d.,]+)?)(\s+)(\S.*)$` com unidade de até 14 caracteres, troca o conteúdo por `span.num` (número) e `span.un` (separador original + unidade). Caso contrário não faz nada.

- [ ] Em `testeIdentidade`: (a) para todos os itens de `PED` e `ADULTO`, em três pesos, o `textContent` de `cartao(...)` com `partirValor` desligado (`window.partirValor = () => {}`) é igual ao com ele ligado; (b) ceftriaxona 14 kg: `.dose-cx.calc .line.big .v` tem `.num` "7,4 – 11,1" e `.un` " mL", fonte ≥ 60 px em 1366 px e ≥ 52 px em 390 px; (c) "1x/dia" fica sem `.num`; (d) noradrenalina 70 kg: depois de digitar "0,3" na dose desejada, o valor mostrado é o mesmo texto de antes da mudança de código e não tem `.num`; (e) cartão VO tem classe `r-vo`, IM `r-im`, IV `r-iv`; (f) em 390 px a tela inicial começa com `.capa` (marca, "Dose e Conduta" e "revisadas em"), e em 1366 px ela está escondida. Ver falhar.
- [ ] Implementar `partirValor`, chamar em `arrumarCartao` para cada `.dose-cx .line .v`; `cartao()` soma `r-` + `viaClasse(m.via)` à classe; a tela inicial ganha `.capa` com clone do `svg.logo`.
- [ ] Rodar `SO=testeIdentidade,testeInterface,testeVoltar` e ver passar. Commit.

### Task 4: Suíte, telas e registro

**Files:** Modify `REVISAO.md`, `.superdesign/design-system.md`.

- [ ] Rodar a suíte inteira em partes paralelas; tudo verde.
- [ ] Fotografar 1366 × 768, 1512 × 900 e 440 × 900, claro e escuro, e comparar com as telas aprovadas.
- [ ] Registrar em `REVISAO.md` (o que mudou, fontes e licença, o que não mudou) e atualizar `.superdesign/design-system.md`. Commit.
- [ ] Revisão independente do ramo inteiro; corrigir o que ela achar; PR em rascunho.
