# Pediatria · fluxo no pronto-socorro — Implementation Plan

> Executar com superpowers:executing-plans, testes primeiro e revisão de software ao final.

**Goal:** Reduzir a procura por campos e os toques sem decisão, preservando as proteções pediátricas.

**Architecture:** Alterar a interação no cartão e na navegação do HTML autônomo. Reutilizar o estado do atendimento, o motor clínico, os geradores de texto e os componentes de Adulto.

**Tech Stack:** HTML, CSS, JavaScript, Playwright e GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-25-pediatria.md

## Global Constraints

- Manter catálogo, limites, avisos relevantes, perfil, identidade visual, privacidade, uso offline e edição manual. Não inferir dados ou escolhas clínicas.
- Dados fictícios e área de transferência simulada. Cobrir todas as apresentações antes e depois e conferir o domínio após os testes e a publicação.

## Review Focus

- Procurar cálculo ou ação disponível com campos inválidos, limites de idade ou peso, alteração de unidade, perfil incompatível e dados antigos. Conferir o percurso completo da busca à Ficha, à cópia e a Novo.
- Verificar se cada confirmação relevante continua explícita e vinculada à criança, à apresentação, ao regime e à medida. Testar troca seguida de retorno, restrições de uso, alergia e conflito de receita. Preservar a remoção quando um item fica bloqueado.
- Confrontar linha e alternativa exibidas com a prescrição resultante. Examinar mudança de via, infusão, preparo incompleto, edição manual e cancelamento. Não aceitar primeira escolha automática nova.
- Conferir busca por nome, marca e concentração, filtro de farmácia, navegação no celular e compatibilidade dos testes anteriores. Revisão limitada à engenharia e à experiência de uso.

### Task 1: Dados do atendimento e invalidação imediata

**Files:** index.html, tests/pediatria.test.js

- [x] Reproduzir falta de atalho, duplicação, dose durante digitação inválida e ação residual na busca.
- [x] Tornar os campos necessários acessíveis no cartão e sincronizar o resumo, os resultados e as ações com os dados digitados.
- [x] Rodar `node tests/pediatria.test.js dados` nos dois motores. Expected: nenhum resultado calculado com dados inválidos e um atalho por dado necessário.

### Task 2: Receita pediátrica

**Files:** index.html, tests/pediatria.test.js e testes de regressão dos controles modificados

- [x] Testar alternativa única, múltiplas escolhas, texto integral, invalidação e receita sem ação.
- [x] Substituir o menu de uma opção por conferência visível. Exibir alternativas, apresentação e prévia, mantendo restrições, frascos e medidas.
- [x] Rodar `node tests/pediatria.test.js receita` nos dois motores. Expected: escolha explícita, prévia equivalente e proteção na troca.

### Task 3: Conduta na unidade

**Files:** index.html, tests/pediatria.test.js e testes de regressão dos controles modificados

- [x] Reproduzir linhas ilegíveis, escolhas antigas e blocos sem ação.
- [x] Apresentar opções completas sem perder via, preparo e dose. Garantir que só a alternativa visível possa entrar na Ficha e que a troca de paciente invalide o vínculo.
- [x] Rodar `node tests/pediatria.test.js conduta` nos dois motores. Expected: texto completo, sem opção obsoleta e sem linha indevida.

### Task 4: Busca e retorno à Ficha

**Files:** index.html, tests/pediatria.test.js e testes de regressão da busca

- [x] Verificar nome, marca, apresentação, resultados ambíguos, filtro e transição entre abas.
- [x] Facilitar o acesso sem converter uma busca incompleta em escolha de concentração ou de via. Aproveitar os dados do atendimento.
- [x] Rodar `node tests/pediatria.test.js busca` nos dois motores. Expected: mesmos destinos nas duas entradas e manutenção dos dados até Novo.

### Task 5: Integração e entrega

**Files:** index.html, REVISAO.md, tests/pediatria.test.js e testes de integração

- [x] Conferir ajuda e versão e testar o percurso integrado.
- [x] Atualizar instruções, registro de revisão e identificação da versão, preservando a data da revisão clínica.
- [x] Rodar `node tests/pediatria.test.js` nos dois motores. Expected: todos os cenários passam.

## Validação da versão

- Executar as suítes do repositório, comparar os 152 cartões e suas apresentações com a base e verificar layout e cópia offline. Expected: testes aprovados, cálculos preservados e diferenças explicadas.
- Realizar revisão técnica, publicar apenas após a verificação e conferir o HTML e as principais jornadas no domínio. Entregar síntese e relatório por cartão.
