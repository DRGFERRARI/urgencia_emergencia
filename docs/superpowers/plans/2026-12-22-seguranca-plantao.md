# Segurança e agilidade no plantão — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar cálculo, conduta e receita e ampliar os recursos de plantão preservando o Rótulo.

**Architecture:** Preservar o arquivo único. Centralizar as decisões de inclusão e cópia, metadados transitórios do paciente e verificações numéricas. Separar as ferramentas por função.

**Tech Stack:** HTML, CSS, JavaScript sem dependências no navegador. Node e Playwright nos testes.

**Spec:** docs/superpowers/specs/2026-12-22-seguranca-plantao.md

## Global Constraints

- Sem dados de paciente em disco, histórico de URL ou rede.
- Preservar quatro abas, Barlow, marca D/C, filetes de via, temas, atalhos e layout de 320 a 1440 px.
- Repetir a verificação original com `node tests/app.test.js` e registrar mudanças deliberadas de expectativas incompatíveis com o escopo.
- Revisar o conjunto e verificar o domínio após a publicação autorizada.

## Review Focus

- A troca de aba não transforma criança em adulto. Revalidar itens antigos.
- Uma contraindicação superveniente impede copiar uma receita já editada, inclusive controlados.
- Apresentação, unidade e concentração não podem migrar silenciosamente entre pacientes ou preparos.
- Alterar escore, creatinina, horário ou peso exige distinguir correção, medida nova e histórico.
- O modo estreito, o tema escuro e a navegação voltar não ocultam alertas nem restauram dados de outro atendimento.

---

### Task 1: Perfil e saídas pediátricas

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`.
**Interfaces:** Consome lerEntradas(), calcular(), itemReceita(), partesReceita(). Produz restricaoPaciente(m, ped, w, i), validarSaidas(), perfil do atendimento.

- [x] Escrever os casos no grupo `perfil`. 8 anos e 32 kg não admitem 1 mg pela Ficha. 4 meses e 4,5 kg impedem receita de dipirona. 4,5 kg preservam 0,045 mg e 0,45 mL de adrenalina. Idade zero não libera ceftriaxona.
- [x] Rodar `node tests/plantao.test.js perfil`. Espera-se falha no comportamento atual.
- [x] Um perfil entre as abas, travas nas ações pediátricas e adultas, recálculo dos itens já marcados e precisão de massa e volume.
- [x] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [x] Conferir o diff e registrar a etapa com `git commit -m "Perfil e saídas pediátricas"`.


### Task 2: Conferência clínica e escalas

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`.
**Interfaces:** Consome restricaoPaciente(), linhasPS(), escResultado(). Produz linhasPS(), escResultado(), escolha de indicação por apresentação.

- [ ] Escrever os casos no grupo `clinica`. HEART 3 com desvio de ST sem apoio à alta, qSOFA parcial sem negativo, “1 4” inválido, 26 h sem vazão e ceftriaxona IV com tempo. Enoxaparina no IAM com supra após fibrinólise em 80 anos e 120 kg sem bólus, primeiras duas doses limitadas.
- [ ] Rodar `node tests/plantao.test.js clinica`. Espera-se falha no comportamento atual.
- [ ] Selecionar indicação, idade e função renal na enoxaparina. Corrigir cuidados com magnésio, ceftriaxona, vancomicina e hidratação. Tratar limites clínicos e dados parciais de HEART, qSOFA, Parkland e Cockcroft–Gault.
- [ ] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [ ] Conferir o diff e registrar a etapa com `git commit -m "Conferência clínica e escalas"`.


### Task 3: Ficha e integridade da prescrição

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`.
**Interfaces:** Consome perfil, linhasPS(), ficha e partesReceita(). Produz addConduta(texto, origem), copiarDe(), validarSaidas(), eventos da Ficha.

- [ ] Escrever os casos no grupo `ficha`. Alvo inválido não entra. Fentanil 10 a 10,1 kg exige revisão. Dipirona referida impede associação. Edições sobrevivem à mudança de origem. Falha de cópia não mostra sucesso. Não criar exame por padrão.
- [ ] Rodar `node tests/plantao.test.js ficha`. Espera-se falha no comportamento atual.
- [ ] Validar infusões, rastrear plano, preparo e confirmação, evitar duplicação e marcar desatualizados. Conferir alergias e associações. Preservar rascunhos e verificar a cópia.
- [ ] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [ ] Conferir o diff e registrar a etapa com `git commit -m "Ficha e integridade da prescrição"`.


### Task 4: Busca, atalhos e emergência

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`.
**Interfaces:** Consome buscarPS(), abrirPrimeiro(), trocarModo(), perfil, addConduta(). Produz resultados de busca, rotas de emergência e acesso à revisão.

- [ ] Escrever os casos no grupo `busca`. Paracetamol, prednisolona e alteplase TEP no topo. AVCi, EAP, SRI, EHH e IAMCSST localizam temas. Revisar sem perder busca. 320 px sem overflow.
- [ ] Rodar `node tests/plantao.test.js busca`. Espera-se falha no comportamento atual.
- [ ] Ordenar por nome e indicação nas duas abas. Abrir revisão da Ficha em uma ação. Criar roteiros para PCR, anafilaxia e SRI e corrigir a hierarquia das vazões.
- [ ] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [ ] Conferir o diff e registrar a etapa com `git commit -m "Busca, atalhos e emergência"`.


### Task 5: Ampliação clínica para o plantão

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`.
**Interfaces:** Consome linhasPS(), perfil, addConduta(), escResultado(), apresentação e eventos. Produz controles locais de bomba, alta, função renal, reavaliação, transferência e estoque conferido.

- [ ] Escrever os casos no grupo `recursos`. 13,1 mL/h a 64 ou 128 mcg/mL por 70 kg produzem 0,200 ou 0,399. 105 mL requerem dois frascos úteis de 60. Novo apaga o caso, preserva apenas preferências. Não transferir depuração antiga.
- [ ] Rodar `node tests/plantao.test.js recursos`. Espera-se falha no comportamento atual.
- [ ] Conferência inversa da bomba, dose efetiva e duração, reavaliação e transferência, frascos com estabilidade, contexto renal e apresentações do serviço.
- [ ] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [ ] Conferir o diff e registrar a etapa com `git commit -m "Ampliação clínica para o plantão"`.


### Task 6: Verificação integrada e registro

**Files:** `index.html`, `tests/plantao.test.js`, `tests/app.test.js`, `REVISAO.md`.
**Interfaces:** Consome todas as interfaces anteriores. Produz versão testada e registro de revisão.

- [ ] Escrever os casos no grupo `integracao`. Usar novo paciente e voltar sem recuperar dados anteriores. Zero pedidos externos espontâneos. Executar testes antigos e novos e conferir o arquivo publicado.
- [ ] Rodar `node tests/plantao.test.js integracao`. Espera-se falha no comportamento atual.
- [ ] Confirmar regressões, acessibilidade, fontes, ausência de gravação de dados do caso, modo local sem rede, temas e tamanhos de tela. Atualizar o registro e as referências sem alegar revisão clínica integral.
- [ ] Rodar `node tests/plantao.test.js` e a suíte original. Conferir a ausência de regressões e de exceções.
- [ ] Conferir o diff e registrar a etapa com `git commit -m "Verificação integrada e registro"`.
