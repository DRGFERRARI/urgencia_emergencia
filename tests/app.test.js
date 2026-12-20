/* Testes da página: abre o index.html no Chromium e confere cálculos e telas.
   Uso: node tests/app.test.js   (termina com código 0 e "OK <n> verificações", ou 1 com a lista de falhas) */
const path = require("path");
const { chromium } = require("playwright");

const falhas = [];
let total = 0;
function checa(nome, condicao, detalhe) {
  total++;
  if (!condicao) falhas.push(nome + (detalhe ? " — " + detalhe : ""));
}

/* Clica no item da lista (pelo nome) e devolve o cartão de detalhe dele. */
async function item(page, nome) {
  await page.locator("#rol .it", { has: page.locator(".nm", { hasText: nome }) }).first().click();
  return page.locator("#det .card.med");
}

async function abrir(browser, largura, esquema) {
  const page = await browser.newPage({ viewport: { width: largura || 1440, height: 900 }, colorScheme: esquema || "light" });
  page.setDefaultTimeout(8000);   // uma ação que não acontece falha logo, sem segurar a suíte
  const erros = [];
  page.on("pageerror", e => erros.push(e.message));
  page.on("console", m => { if (m.type() === "error") erros.push(m.text()); });
  await page.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  return { page, erros };
}

/* ---------- Base: cálculos sem erro e campos obrigatórios ---------- */
async function testeBase(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(() => {
    const ruins = [];
    let n = 0;
    [MEDS, ADULTO].forEach(lista => {
      const ped = lista === MEDS;
      lista.forEach(m0 => {
        for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
          apSel[chave(m0)] = k;
          const m = efetivo(m0);
          [3, 10, 14, 40, 70, 100].forEach(w => {
            (ped ? [null, 2, 18, 60, 150] : [null]).forEach(i => {
              n++;
              let s = "";
              try {
                s = JSON.stringify(calcular(m, w, i)) + regra(m, i) + (m.rx && ped ? JSON.stringify(itemReceita(m, w, i)) : "");
                if (m.inf) s += [vazao(m.inf, m.inf.min, w), vazao(m.inf, m.inf.max, w), m.inf.sol / fatorInf(m.inf, w)].join(",");
              } catch (e) { s = "ERRO " + e.message; }
              if (/NaN|undefined|Infinity|null|ERRO/.test(s)) ruins.push(m0.nome + " ap" + k + " " + w + "kg " + i + "m: " + s.slice(-120));
            });
          });
          if (!ped) ["ind", "obs", "apres", "sus", "fonte", "via"].forEach(c => { if (!m[c]) ruins.push(m0.nome + " ap" + k + ": falta " + c); });
          apSel[chave(m0)] = 0;
        }
      });
    });
    return { n: n, ruins: ruins };
  });
  checa("página abre sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  checa("varredura de cálculos (" + r.n + " combinações)", r.ruins.length === 0, r.ruins.slice(0, 5).join(" || "));
  await page.close();
}

/* ---------- Linhas de prescrição na unidade ---------- */
async function testePS(browser) {
  const { page } = await abrir(browser);
  const r = await page.evaluate(() => {
    const ef = (nome, ap) => { const m0 = ADULTO.filter(x => x.nome === nome)[0]; apSel[chave(m0)] = ap || 0; const m = efetivo(m0); apSel[chave(m0)] = 0; return m; };
    const ruins = [];
    ADULTO.forEach(m0 => { for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) { apSel[chave(m0)] = k; const m = efetivo(m0);
      [null, 70].forEach(w => linhasPS(m, w).forEach(t => { if (t !== t.toLocaleUpperCase("pt-BR") || /UNDEFINED|NAN|NULL/.test(t)) ruins.push(m0.nome + ": " + t); }));
      apSel[chave(m0)] = 0; } });
    infSel["A:Noradrenalina|0"] = "0,2";
    const nora = linhasPS(ef("Noradrenalina"), 70);
    infSel["A:Noradrenalina|0"] = "5";
    const noraFora = linhasPS(ef("Noradrenalina"), 70);
    infSel["A:Noradrenalina|0"] = "";
    return {
      dzp40: linhasPS(ef("Diazepam — crise convulsiva"), 40), dzp80: linhasPS(ef("Diazepam — crise convulsiva"), 80), dzpSem: linhasPS(ef("Diazepam — crise convulsiva"), null),
      nalo: linhasPS(ef("Naloxona"), 70), ome: linhasPS(ef("Omeprazol injetável"), 70), noraFora: noraFora,
      onda: linhasPS(ef("Ondansetrona"), 70), ruins: ruins,
      dexa: linhasPS(ef("Dexametasona injetável"), 70), dexaTem: temPS(ADULTO.filter(x => x.nome === "Dexametasona injetável")[0]),
      noraSemPeso: linhasPS(ef("Noradrenalina"), null), nora: nora, noraSemDose: linhasPS(ef("Noradrenalina"), 70),
      vaso: linhasPS(ef("Vasopressina"), null), comPS: ADULTO.filter(temPS).length,
    };
  });
  checa("ondansetrona: menor dose primeiro e tempo do cartão", r.onda[0] === "ONDANSETRONA 4 MG (1 AMP DE 2 ML) EV EM 2–5 MIN" && r.onda[1] === "ONDANSETRONA 8 MG (1 AMP DE 4 ML) EV EM 2–5 MIN", JSON.stringify(r.onda));
  checa("diazepam segue o peso (40 kg = 8 mg) com teto de 10 mg", /^DIAZEPAM 8 MG \(1,6 ML\)/.test(r.dzp40[0] || "") && /^DIAZEPAM 10 MG \(2 ML\)/.test(r.dzp80[0] || "") && r.dzpSem.length === 0, JSON.stringify([r.dzp40, r.dzp80, r.dzpSem]));
  checa("naloxona sem diluição fora do cartão", r.nalo.length === 1 && r.nalo[0] === "NALOXONA 0,4 MG (1 AMP) EV", JSON.stringify(r.nalo));
  checa("omeprazol cita o diluente próprio", r.ome.every(t => /DILUENTE/.test(t)), JSON.stringify(r.ome));
  checa("infusão fora da faixa do cartão sai sem vazão", /A ___ ML\/H$/.test(r.noraFora[0] || ""), JSON.stringify(r.noraFora));
  checa("toda linha em maiúsculas e sem lixo", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("item com dose não verificada não tem linha", r.dexa.length === 0 && r.dexaTem === false, JSON.stringify(r.dexa));
  checa("infusão por kg sem peso é omitida", r.noraSemPeso.length === 0, JSON.stringify(r.noraSemPeso));
  checa("infusão com dose usa a vazão calculada", r.nora.length === 1 && r.nora[0] === "NORADRENALINA 16 MG DE BASE (4 AMP = 16 ML) + SG 5% 234 ML EV EM BIC A 13,1 ML/H (0,2 MCG/KG/MIN)", JSON.stringify(r.nora));
  checa("infusão sem dose sai com a vazão em branco", r.noraSemDose.length === 1 && /A ___ ML\/H$/.test(r.noraSemDose[0]), JSON.stringify(r.noraSemDose));
  checa("infusão que não depende do peso aparece sem peso", r.vaso.length === 1, JSON.stringify(r.vaso));
  checa("pelo menos 40 itens de emergência com linha", r.comPS >= 40, String(r.comPS));
  await page.close();
}

/* ---------- Conduta da ficha em lista numerada ---------- */
async function testeConduta(browser) {
  const { page, erros } = await abrir(browser);
  await page.click("#modoFicha");
  const ini = await page.evaluate(() => ({ cd: ficha.cd, texto: textoFicha() }));
  checa("conduta começa com o item fixo", ini.cd === "ANAMNESE + EXAME FÍSICO", JSON.stringify(ini.cd));
  checa("ficha intocada não gera texto", ini.texto === "", JSON.stringify(ini.texto));
  await page.evaluate(() => addConduta("RAIO X DE TÓRAX"));
  await page.fill("#f-conc", "alta");
  const t1 = await page.inputValue("#rxTexto");
  checa("formato da conduta numerada", t1 === "CONDUTA:\n1. ANAMNESE + EXAME FÍSICO\n2. RAIO X DE TÓRAX\nCONCLUSÃO: ALTA", JSON.stringify(t1));
  checa("campo da conduta mostra o item acrescentado", (await page.inputValue("#f-cd")) === "ANAMNESE + EXAME FÍSICO\nRAIO X DE TÓRAX");
  await page.fill("#f-cd", "1. ANAMNESE + EXAME FÍSICO\n\n3) raio x de tórax\n   \n- hemograma");
  await page.evaluate(() => addConduta("URINA 1"));
  const t2 = await page.inputValue("#rxTexto");
  checa("renumera após edição manual, sem linhas vazias", t2.indexOf("1. ANAMNESE + EXAME FÍSICO\n2. RAIO X DE TÓRAX\n3. HEMOGRAMA\n4. URINA 1\n") >= 0, JSON.stringify(t2));
  await page.click("text=RECEITA DOMICILIAR");
  await page.locator(".fcampo .btn", { hasText: /^ECG$/ }).click();
  await page.locator(".fcampo .btn", { hasText: /^REAVALIAÇÃO APÓS MEDIDAS$/ }).click();
  const t3 = await page.inputValue("#rxTexto");
  checa("botões rápidos acrescentam itens", /5\. RECEITA DOMICILIAR\n6\. ECG\n/.test(t3), JSON.stringify(t3));
  checa("atalho de conclusão soma com ' + '", /CONCLUSÃO: ALTA \+ REAVALIAÇÃO APÓS MEDIDAS$/.test(t3), JSON.stringify(t3));
  page.once("dialog", d => d.accept()); await page.click("#limparRx");   // há ficha preenchida: o site pergunta antes
  const fim = await page.evaluate(() => ({ cd: ficha.cd, conc: ficha.conc || "", texto: textoFicha(), campo: document.getElementById("f-cd").value }));
  checa("Limpar devolve a conduta ao item fixo", fim.cd === "ANAMNESE + EXAME FÍSICO" && fim.conc === "" && fim.texto === "" && fim.campo === "ANAMNESE + EXAME FÍSICO", JSON.stringify(fim));
  checa("aba Ficha sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Marcar medicamentos para a conduta ---------- */
async function testeMarcar(browser) {
  const { page, erros } = await abrir(browser);
  const b = await page.evaluate(() => ({
    sem: buscarPS("nausea", 70).map(x => x.nome), com: buscarPS("náusea", 70).map(x => x.nome),
    nora: buscarPS("noradrenalina", null).filter(x => x.nome.indexOf("Noradrenalina") === 0), vazio: buscarPS("a", 70).length, muitos: buscarPS("am", 70).length,
  }));
  checa("busca ignora acentos", JSON.stringify(b.sem) === JSON.stringify(b.com) && b.sem.length > 0, JSON.stringify(b));
  checa("busca por indicação acha ondansetrona", b.sem.some(n => n.indexOf("Ondansetrona") === 0), JSON.stringify(b.sem));
  checa("item por kg sem peso vem sem linha", b.nora.length > 0 && b.nora.every(x => x.linha === null), JSON.stringify(b.nora));
  checa("busca exige 2 letras e devolve no máximo 12", b.vazio === 0 && b.muitos <= 12, b.vazio + " / " + b.muitos);

  const ordem = await page.evaluate(() => ["sal", "dor", "nor", "cal"].map(q => {
    const nq = semAcento(q), r = buscarPS(q, 70).map(x => semAcento(x.item).indexOf(nq) >= 0);
    return { q: q, ok: r.every((porNome, k) => porNome || r.slice(k).every(v => !v)), n: r.length };
  }));
  checa("resultados por nome vêm antes dos achados só pela indicação", ordem.every(o => o.ok), JSON.stringify(ordem));

  await page.click("#modoFicha");
  await page.fill("#f-busca-med", "ondans");
  await page.locator("#f-res .btn").first().click();
  const cd1 = await page.evaluate(() => ficha.cd);
  checa("clique no resultado acrescenta a linha", cd1 === "ANAMNESE + EXAME FÍSICO\nONDANSETRONA 4 MG (1 AMP DE 2 ML) EV EM 2–5 MIN", JSON.stringify(cd1));
  await page.fill("#f-busca-med", "noradrenalina");
  checa("na ficha, item por kg sem peso pede o peso", /informe o peso/i.test(await page.locator("#f-res").innerText()));
  await page.fill("#peso", "70");
  checa("com o peso, a linha por kg aparece na ficha", /NORADRENALINA 16 MG DE BASE/.test(await page.locator("#f-res").innerText()));

  await page.click("#modoAdu");
  await page.fill("#busca", "tramadol"); await page.waitForTimeout(300);
  const card = (await item(page, /^Tramadol(?! oral)/));
  checa("cartão tem seletor de linha e botão", (await card.locator("select.ps option").count()) === 2 && (await card.locator(".btn", { hasText: "+ Conduta" }).count()) === 1);
  await card.locator("select.ps").selectOption("1");
  await card.locator(".btn", { hasText: "+ Conduta" }).click();
  const cd2 = await page.evaluate(() => ({ cd: ficha.cd, classe: document.body.className, aba: document.getElementById("modoFicha").textContent }));
  checa("botão do cartão acrescenta a linha escolhida", /\nTRAMADOL 100 MG \(1 AMP DE 2 ML\) \+ SF 0,9% 100 ML EV EM 20–30 MIN$/.test(cd2.cd), JSON.stringify(cd2.cd));
  checa("marcar no modo Adulto não troca de aba", cd2.classe.indexOf("fichamodo") < 0, cd2.classe);
  checa("aba Ficha mostra quantos itens foram marcados", cd2.aba === "Ficha (3)", cd2.aba);
  await page.fill("#peso", ""); await page.fill("#busca", "noradrenalina"); await page.waitForTimeout(300);
  const nora = (await item(page, "Noradrenalina"));
  checa("item por kg sem peso tem o botão desabilitado", await nora.locator(".btn", { hasText: "+ Conduta" }).isDisabled());
  checa("marcação sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Receita de alta no modo Adulto ---------- */
async function testeReceitaAdulto(browser) {
  const { page, erros } = await abrir(browser);
  await page.fill("#peso", "14"); await page.fill("#idade", "3");
  await (await item(page, "Amoxicilina — dose padrão")).locator(".btn", { hasText: "+ Receita" }).click();
  const ped = await page.inputValue("#rxTexto");
  checa("receita pediátrica inalterada", ped === "USO ORAL\n\n1) Amoxicilina 250 mg/5 mL, suspensão oral — 95 mL no total\n   Dar 4,5 mL por via oral de 8 em 8 horas por 7 dias.", JSON.stringify(ped));
  await page.click("#limparRx");

  await page.click("#modoAdu"); await page.fill("#peso", "");
  checa("sem itens marcados, o painel fica oculto no modo Adulto", !(await page.locator("#painel").isVisible()));
  await page.fill("#busca", "prednisona"); await page.waitForTimeout(300);
  const card = (await item(page, /^Prednisona/));
  await card.locator(".btn", { hasText: "+ Receita" }).click();
  checa("painel de receita visível no modo Adulto", await page.locator("#painel").isVisible());
  const r1 = await page.inputValue("#rxTexto");
  checa("receita de adulto com texto fixo", r1 === "USO ORAL\n\n1) Prednisona 20 mg, comprimido\n   Tomar 2 comprimidos (40 mg) por via oral 1 vez ao dia por 5 dias.", JSON.stringify(r1));
  await card.locator("select").first().selectOption("1");
  const r2 = await page.inputValue("#rxTexto");
  checa("trocar a apresentação exibida não mexe no que já está na receita", r2 === r1 && (await card.locator(".btn", { hasText: "+ Receita" }).count()) === 1 && /Na receita: Comprimido 20 mg/.test(await card.innerText()), JSON.stringify(r2));
  await card.locator(".btn", { hasText: "+ Receita" }).click();
  const r2b = await page.inputValue("#rxTexto");
  checa("cada apresentação marcada vira um item da receita", r2b.indexOf("1) Prednisona 20 mg, comprimido") >= 0 && r2b.indexOf("2) Prednisona 5 mg, comprimido\n   Tomar 8 comprimidos (40 mg)") >= 0, JSON.stringify(r2b));
  await card.locator(".btn", { hasText: "✓ Na receita" }).click();
  const r3 = await page.evaluate(() => {
    const m = ADULTO.filter(x => x.nome === "Captopril")[0];
    m.rx = { nome: "Antibiótico de teste 500 mg", txt: "Tomar 1 comprimido de 8 em 8 horas por 7 dias.", ctrl: "atm" };
    selecionados["A:Captopril"] = true;
    return gerarReceita(null, null);
  });
  checa("antimicrobiano entra na mesma lista dos comuns, sem cabeçalho", /^USO ORAL\n\n1\) Antibiótico de teste 500 mg\n   Tomar 1 comprimido[^\n]*\n\n2\) Prednisona[^\n]*\n[^\n]*$/.test(r3) && !/ANTIMICROBIANO|2 VIAS|VÁLIDA POR 10 DIAS/.test(r3), JSON.stringify(r3));
  checa("receita de adulto sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Desempenho com a lista grande ---------- */
async function testeDesempenho(browser) {
  const { page, erros } = await abrir(browser);
  await page.click("#modoAdu");
  const nCats = await page.evaluate(() => catsMed().length);
  checa("modo Adulto em 'Todos' não desenha cartões", (await page.locator("#lista .card.med").count()) === 0);
  checa("mostra um botão por categoria", (await page.locator("#lista .abrecat").count()) === nCats, String(nCats));
  await page.locator("#lista .abrecat").first().click();
  checa("abrir a categoria desenha a lista dela e um cartão", (await page.locator("#rol .it").count()) > 0 && (await page.locator("#lista .card.med").count()) === 1);
  checa("o filtro ativo acompanha a categoria aberta", (await page.locator(".chip.on").innerText()) === (await page.evaluate(() => catAtual)) && (await page.evaluate(() => catAtual)) !== "Todos");
  await page.locator(".chip", { hasText: /^Todos$/ }).click();
  await page.evaluate(() => { window.nDesenhos = 0; const original = window.render; window.render = function () { window.nDesenhos++; return original.apply(this, arguments); }; });
  await page.type("#busca", "noradre", { delay: 15 });
  await page.waitForTimeout(400);
  checa("digitar na busca redesenha uma vez só", (await page.evaluate(() => window.nDesenhos)) === 1, String(await page.evaluate(() => window.nDesenhos)));
  checa("a busca desenha os itens encontrados", (await page.locator("#rol .it").count()) > 0 && (await page.locator("#lista .card.med").count()) === 1);
  await page.click("#modoPed");
  checa("a pediatria continua listando tudo em 'Todos'", (await page.locator("#rol .it").count()) > 50);
  checa("desempenho sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Fase 2: medicamentos de pronto-socorro geral e de alta ---------- */
async function testeFase2Dados(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(() => {
    const ruins = [], novos = ADULTO.filter(m => CATS_EMERG.indexOf(m.cat) < 0);
    const nomes = {};
    ADULTO.forEach(m => { if (nomes[m.nome]) ruins.push("nome repetido: " + m.nome); nomes[m.nome] = 1; });
    const ATM = /amoxicilina|cefalexina|cefuroxima|azitromicina|claritromicina|doxiciclina|ciprofloxacino|levofloxacino|norfloxacino|nitrofuranto|fosfomicina|sulfametoxazol|metronidazol|clindamicina|mupirocina|fusídico|neomicina|sulfadiazina|tobramicina|cloranfenicol|polimixina/i;
    const SIMPLES = /fluconazol|aciclovir|oseltamivir|ivermectina|albendazol|secnidazol|nistatina|miconazol|cetoconazol|terbinafina|permetrina/i;
    const C1 = /tramadol|codeína|haloperidol/i, B1 = /diazepam|clonazepam/i;
    let nRx = 0, nPs = 0;
    novos.forEach(m0 => {
      ["cat", "nome", "via", "ind", "obs", "sus", "fonte"].forEach(c => { if (!m0[c]) ruins.push(m0.nome + ": falta " + c); });
      if (!m0.apres && !(m0.aps && m0.aps.length && m0.aps.every(a => a.rot))) ruins.push(m0.nome + ": falta apresentação");
      if (!temPS(m0) && !m0.rx) ruins.push(m0.nome + ": sem linha de conduta e sem receita");
      const variantes = m0.aps ? m0.aps.map((a, k) => { apSel[chave(m0)] = k; return efetivo(m0); }) : [efetivo(m0)];
      delete apSel[chave(m0)];
      variantes.forEach(m => {
        [50, 70, 100].forEach(w => linhasPS(m, w).forEach(l => { nPs++; if (!l || /NAN|UNDEFINED|NULL|INFINITY/.test(l) || l !== l.toLocaleUpperCase("pt-BR")) ruins.push(m.nome + ": linha ruim (" + w + " kg): " + l); }));
        const rx = m.rx;
        if (!rx || !rx.nome) return;
        nRx++;
        const textos = rx.opc ? rx.opc.map(o => o[1]) : [rx.txt];
        if (rx.opc && rx.opc.some(o => !o[0])) ruins.push(m.nome + ": opção de receita sem rótulo");
        textos.forEach(t => { const v = typeof t === "function" ? t(70) : t; if (!v || typeof v !== "string" || /undefined|NaN/.test(v)) ruins.push(m.nome + ": texto de receita ruim: " + v); });
        if (rx.uso && ["ORAL", "INALATÓRIO", "NASAL", "OFTÁLMICO", "OTOLÓGICO", "TÓPICO", "VAGINAL", "RETAL", "INJETÁVEL"].indexOf(rx.uso) < 0) ruins.push(m.nome + ": uso desconhecido " + rx.uso);
        if (rx.ctrl && !(rx.ctrl in CTRL_ROT)) ruins.push(m.nome + ": receituário desconhecido " + rx.ctrl);
        if (ATM.test(rx.nome) && !/bacitracina/i.test(rx.nome) && rx.ctrl !== "atm") ruins.push(m.nome + ": antimicrobiano sem receita em 2 vias");
        if (!ATM.test(rx.nome) && SIMPLES.test(rx.nome) && rx.ctrl) ruins.push(m.nome + ": receita simples marcada como especial");
        if (C1.test(rx.nome) && rx.ctrl !== "c1") ruins.push(m.nome + ": falta receita de controle especial");
        if (B1.test(rx.nome) && rx.ctrl !== "b1") ruins.push(m.nome + ": falta notificação B");
      });
    });
    ADULTO.forEach(m => { if (m.nvDose && (linhasPS(efetivo(m), 70).length || (m.rx && m.rx.nome))) ruins.push(m.nome + ": dose não verificada com linha ou receita"); });
    return { ruins: ruins, novos: novos.length, cats: novos.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k), nRx: nRx, nPs: nPs, rot: CTRL_ROT };
  });
  checa("itens novos com campos obrigatórios, linhas e receitas válidas", r.ruins.length === 0, r.ruins.slice(0, 12).join(" | "));
  checa("a fase 2 traz os itens do desenho", r.novos >= 120 && r.cats.length >= 15, r.novos + " itens em " + r.cats.length + " categorias");
  checa("há receitas e linhas de conduta nos itens novos", r.nRx >= 100 && r.nPs >= 300, r.nRx + " receitas, " + r.nPs + " linhas");
  checa("cabeçalhos de receituário", !r.rot.atm && r.rot.c1 === "Controle especial" && /^Notificação B/.test(r.rot.b1), JSON.stringify(r.rot));
  checa("dados da fase 2 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

async function testeFase2Tela(browser) {
  const { page, erros } = await abrir(browser);
  await page.click("#modoAdu");
  const chips0 = await page.locator("#chips .chip").allTextContents();
  checa("Adulto abre com as classes de pronto-socorro geral no topo", chips0.indexOf("Dor e febre") >= 0 && chips0.indexOf("Pele e tópicos") >= 0 && chips0.indexOf("PCR e arritmias") < 0, chips0.join(", "));
  const tit = await page.locator("#lista h2").allTextContents();
  checa("'Todos' separa emergência e pronto-socorro geral", tit.indexOf("Emergência") >= 0 && tit.indexOf("Pronto-socorro geral e alta") >= 0, tit.join(", "));
  await page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  checa("abre a categoria nova", (await page.locator("#lista h2").allTextContents()).join("|") === "Dor e febre" && (await page.locator("#rol .it").count()) >= 12);
  checa("a categoria aberta aparece nos filtros, logo depois de 'Todos'", (await page.locator("#chips .chip.on").allTextContents()).join("|") === "Dor e febre" && (await page.locator("#chips .chip").allTextContents())[1] === "Dor e febre");
  checa("o botão do modo deixou de dizer 'emergência'", (await page.locator("#modoAdu").innerText()).trim() === "Adulto");

  /* Conduta: linha acompanha a apresentação escolhida. */
  const dip = (await item(page, /^Dipirona oral/));
  await dip.locator("select").first().selectOption("1");
  await dip.locator(".btn", { hasText: "+ Conduta" }).click();
  checa("linha de conduta de item novo", (await page.evaluate(() => ficha.cd)) === "ANAMNESE + EXAME FÍSICO\nDIPIRONA 1 G (2 CP DE 500 MG) VO", JSON.stringify(await page.evaluate(() => ficha.cd)));

  /* Receita com opções. */
  const ibu = (await item(page, /^Ibuprofeno/));
  await ibu.locator(".btn", { hasText: "+ Receita" }).click();
  const r1 = await page.inputValue("#rxTexto");
  checa("receita de item novo usa a primeira opção", r1 === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.", JSON.stringify(r1));
  await ibu.locator("select[aria-label='Opção da receita']").selectOption("1");
  const r2 = await page.inputValue("#rxTexto");
  checa("trocar a opção muda o texto da receita", /após as refeições, se dor\.$/.test(r2), JSON.stringify(r2));
  await ibu.locator("select").first().selectOption("2");
  const r3 = await page.inputValue("#rxTexto");
  checa("a receita guarda a apresentação e a opção marcadas", r3 === r2 && (await ibu.locator("select[aria-label='Opção da receita']").count()) === 0, JSON.stringify(r3));

  /* Receituários próprios, na ordem: comum, antimicrobiano, controle especial, notificação B. */
  const r4 = await page.evaluate(() => { ["Amoxicilina|0", "Tramadol oral|0", "Diazepam oral"].forEach(n => { selecionados["A:" + n] = true; }); return gerarReceita(null, null); });
  checa("partes da receita na ordem: comum com antibiótico, controle especial, benzodiazepínico", /^USO ORAL\n\n1\) Ibuprofeno[\s\S]*\n\n2\) Amoxicilina[\s\S]*\n\n\nUSO ORAL\n\n1\) Cloridrato de tramadol[\s\S]*\n\n\nUSO ORAL\n\n1\) Diazepam/.test(r4), JSON.stringify(r4));

  checa("o texto da receita não traz aviso de receituário", !/ANTIMICROBIANO|RECEITA DE CONTROLE|NOTIFICAÇÃO|2 VIAS|VÁLIDA POR/i.test(r4), JSON.stringify(r4));
  const r5 = await page.evaluate(() => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); Object.keys(opSel).forEach(k => { delete opSel[k]; }); ["Amoxicilina|0", "Mupirocina", "Ibuprofeno|0"].forEach(n => { selecionados["A:" + n] = true; }); render(); return { t: document.getElementById("rxTexto").value, info: document.getElementById("rxInfo").textContent }; });
  checa("antibiótico tópico na mesma receita, com a via de uso", r5.t === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.\n\n2) Amoxicilina 500 mg, cápsula\n   Tomar 1 cápsula por via oral de 8 em 8 horas por 7 dias.\n\n\nUSO TÓPICO\n\n3) Mupirocina 20 mg/g, pomada\n   Aplicar fina camada na lesão, após limpeza com água e sabão, 3 vezes ao dia por 7 dias.", JSON.stringify(r5.t));
  checa("a linha de informação não fala mais em bloco separado", !/bloco separado/i.test(r5.info), r5.info);
  await page.evaluate(() => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); render(); });

  /* Linha por peso em item novo e na busca da Ficha. */
  const b = await page.evaluate(() => ({ sem: buscarPS("clorpromazina", null).map(x => x.linha), com: buscarPS("clorpromazina", 70).map(x => x.linha), dip: buscarPS("dipirona oral", null).map(x => x.linha) }));
  checa("linha por peso aparece só com o peso", b.sem.indexOf("CLORPROMAZINA 25 MG (1 AMP) IM PROFUNDA") >= 0 && b.sem.every(l => !/^CLORPROMAZINA 7 MG/.test(l || "")) && b.com.indexOf("CLORPROMAZINA 7 MG (1,4 ML) IM PROFUNDA") >= 0, JSON.stringify(b));
  checa("busca da Ficha encontra item novo", b.dip.indexOf("DIPIRONA 1 G (1 CP) VO") >= 0, JSON.stringify(b.dip));
  checa("telas da fase 2 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Fase 2: linhas de conduta que faltavam nos itens de emergência ---------- */
async function testeFase2Emergencia(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(() => {
    const item = (nome, ap) => { const m0 = ADULTO.filter(x => x.nome === nome)[0]; if (ap != null) apSel[chave(m0)] = ap; const e = efetivo(m0); delete apSel[chave(m0)]; return e; };
    const ls = (nome, w, ap) => linhasPS(item(nome, ap), w);
    return {
      semLinha: ADULTO.filter(m => CATS_EMERG.indexOf(m.cat) >= 0 && !temPS(m)).map(m => m.nome),
      eto: ls("Etomidato", 70), feno120: ls("Fenobarbital", 120), feno70: ls("Fenobarbital", 70),
      feni70: ls("Fenitoína", 70), feni45: ls("Fenitoína", 45), enox: ls("Enoxaparina", 64),
      altIam: ls("Alteplase — IAM com supra", 65), altCard: calcular(item("Alteplase — IAM com supra"), 65, null).linhas.map(l => l[1]).join(" | "),
      mg: ls("Sulfato de magnésio", 70, 0), kcl: ls("Cloreto de potássio", 70, 0), dip: ls("Dipirona injetável", 70),
      sux0: ls("Succinilcolina (suxametônio)", 70, 0), dex: ls("Cetamina", 95, 0), nacl: ls("Cloreto de sódio hipertônico 3%", 70),
      semPeso: ls("Etomidato", null),
    };
  });
  checa("só ficam sem linha os itens de dose não verificada ou variável", r.semLinha.sort().join("|") === ["Bicarbonato de sódio 8,4%", "Dexametasona injetável", "Manitol 20%", "Protamina"].join("|"), r.semLinha.join(", "));
  checa("etomidato: dose arredondada ao mL e tempo da bula", r.eto[0] === "ETOMIDATO 20 MG (10 ML; 0,3 MG/KG) EV LENTO EM 30–60 S" && r.eto.length === 2, JSON.stringify(r.eto));
  checa("linha por kg não aparece sem peso", r.semPeso.length === 0, JSON.stringify(r.semPeso));
  checa("fenobarbital nunca passa de 50 mg/min", r.feno120[1] === "FENOBARBITAL 2.400 MG (24 ML; 20 MG/KG) EV LENTO EM 50 MIN (MÁX. 50 MG/MIN)" && r.feno70[0] === "FENOBARBITAL 1.050 MG (10,5 ML; 15 MG/KG) EV LENTO EM 30 MIN (MÁX. 50 MG/MIN)", JSON.stringify([r.feno120, r.feno70]));
  checa("fenitoína: diluição a pelo menos 5 mg/mL e no máximo 50 mg/min", r.feni70[0] === "FENITOÍNA 1.400 MG (28 ML) + SF 0,9% 150 ML EV EM 30 MIN (MÁX. 50 MG/MIN)" && r.feni45[0] === "FENITOÍNA 900 MG (18 ML) + SF 0,9% 100 ML EV EM 20 MIN (MÁX. 50 MG/MIN)", JSON.stringify([r.feni70, r.feni45]));
  checa("enoxaparina arredondada para a seringa", r.enox[0] === "ENOXAPARINA 60 MG SC DE 12/12 H (1 MG/KG)" && /1 VEZ AO DIA/.test(r.enox[1]), JSON.stringify(r.enox));
  checa("alteplase no IAM: dose cheia a partir de 65 kg, na linha e no cartão", r.altIam[1] === "ALTEPLASE 50 MG (50 ML) EV EM BIC A 100 ML/H POR 30 MIN" && r.altIam[2] === "ALTEPLASE 35 MG (35 ML) EV EM BIC A 35 ML/H POR 60 MIN" && /50 mg, a 100 mL\/h/.test(r.altCard) && /35 mg, a 35 mL\/h/.test(r.altCard), JSON.stringify([r.altIam, r.altCard]));
  checa("sulfato de magnésio: toda linha diz a indicação", r.mg.length === 4 && r.mg.every(l => /\((ASMA GRAVE|ECLÂMPSIA[^)]*|TORSADES[^)]*)\)$/.test(l)) && /ASMA GRAVE/.test(r.mg[0]), JSON.stringify(r.mg));
  checa("potássio: só a linha periférica, com velocidade máxima", r.kcl.length === 1 && r.kcl[0] === "KCL 19,1% 16 ML (40 MEQ) + SF 0,9% 1.000 ML EV EM BIC A ATÉ 250 ML/H (MÁX. 10 MEQ/H)", JSON.stringify(r.kcl));
  checa("dipirona injetável: diluente e tempo da bula", r.dip[0] === "DIPIRONA 1 G (1 AMP) + SF 0,9% 18 ML EV LENTO, EM 5 MIN" && r.dip.length === 3, JSON.stringify(r.dip));
  checa("succinilcolina informa o número de frascos", r.sux0[0] === "SUCCINILCOLINA 100 MG (10 ML DA SOLUÇÃO DE 10 MG/ML = 1 FR; 1,5 MG/KG) EV EM BÓLUS", JSON.stringify(r.sux0));
  checa("dextrocetamina: menor dose primeiro, mg e mL coerentes", r.dex[0] === "DEXTROCETAMINA 45 MG (0,9 ML; 0,5 MG/KG) EV EM 60 S" && r.dex[1] === "DEXTROCETAMINA 95 MG (1,9 ML; 1 MG/KG) EV EM 60 S", JSON.stringify(r.dex));
  checa("salina a 3% com preparo executável", r.nacl[0] === "NACL 3% (SF 0,9% 445 ML + NACL 20% 55 ML) 150 ML EV EM 20 MIN (BIC A 450 ML/H)", JSON.stringify(r.nacl));
  checa("linhas de emergência sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Achados da revisão final ---------- */
async function testeRevisaoFinal(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  const cartao = nome => item(page, nome);

  /* 1. Rivaroxabana: as duas etapas na mesma receita. */
  await page.locator(".abrecat", { hasText: /^Cardiovascular oral/ }).click();
  const riva = await cartao(/^Rivaroxabana/);
  await riva.locator(".btn", { hasText: "+ Receita" }).click();
  await riva.locator("select").first().selectOption("1");
  const a1 = await page.inputValue("#rxTexto");
  checa("rivaroxabana: trocar para 20 mg não tira os 21 dias de 15 mg da receita", /Rivaroxabana 15 mg/.test(a1) && !/Rivaroxabana 20 mg/.test(a1), JSON.stringify(a1));
  await riva.locator(".btn", { hasText: "+ Receita" }).click();
  const a2 = await page.inputValue("#rxTexto");
  checa("rivaroxabana: as duas apresentações entram na receita", /1\) Rivaroxabana 15 mg[\s\S]*2\) Rivaroxabana 20 mg/.test(a2) && (await page.locator("#abrirRx").textContent()) === "Ver receita (2)", JSON.stringify(a2));
  await page.click("#limparRx");
  await page.locator("#chips .chip", { hasText: /^Todos$/ }).click();

  /* 2. IM na unidade + VO para casa. */
  await page.fill("#busca", "cetoprofeno"); await page.waitForTimeout(300);
  const ceto = await cartao(/^Cetoprofeno(?! injet)/);
  await ceto.locator("select").first().selectOption("1");
  await ceto.locator(".btn", { hasText: "+ Receita" }).click();
  await ceto.locator("select").first().selectOption("0");
  await ceto.locator(".btn", { hasText: "+ Conduta" }).click();
  const b1 = await page.inputValue("#rxTexto"), b2 = await page.evaluate(() => ficha.cd);
  checa("receita oral permanece ao escolher a ampola para a conduta", /Cetoprofeno 100 mg, comprimido revestido/.test(b1) && /CETOPROFENO 100 MG \(1 AMP\) IM PROFUNDA/.test(b2) && /Na receita: Comprimido revestido 100 mg/.test(await ceto.innerText()), JSON.stringify([b1, b2]));
  await page.click("#limparRx");

  /* 5. A linha escolhida aparece por extenso no cartão. */
  await page.fill("#busca", "sulfato de magnésio"); await page.waitForTimeout(300);
  const mg = await cartao(/^Sulfato de magnésio/);
  const p0 = await mg.locator(".pslinha").innerText();
  await mg.locator("select.ps").selectOption("3");
  const p3 = await mg.locator(".pslinha").innerText();
  checa("prévia da linha de conduta acompanha o seletor", /\(ASMA GRAVE\)$/.test(p0.trim()) && /\(TORSADES OU PCR\)$/.test(p3.trim()), JSON.stringify([p0, p3]));
  await page.fill("#busca", "deslanosídeo"); await page.waitForTimeout(300);
  checa("item de linha única também mostra a prévia", (await (await cartao(/^Deslanosídeo/)).locator(".pslinha").innerText()).trim() === "DESLANOSÍDEO 0,4 MG (1 AMP) EV LENTO");

  /* 6. Rótulo longo não espreme o valor. */
  await page.fill("#peso", "70"); await page.fill("#busca", "anestesia local"); await page.waitForTimeout(300);
  const larg = await (await cartao(/^Lidocaína — anestesia local/)).locator(".res .line .v").first().evaluate(e => e.getBoundingClientRect().width);
  await page.fill("#busca", "alteplase — iam"); await page.waitForTimeout(300);
  const larg2 = await (await cartao(/^Alteplase — IAM/)).locator(".res .line .v").nth(1).evaluate(e => e.getBoundingClientRect().width);
  checa("valores legíveis com rótulo longo em 1366 px", larg >= 110 && larg2 >= 110, larg + " / " + larg2);

  /* 3. Peso fora da faixa não gera linha por kg, nem no cartão nem na Ficha. */
  await page.fill("#peso", "400"); await page.fill("#busca", "clorpromazina"); await page.waitForTimeout(300);
  const clor = await cartao(/^Clorpromazina injetável/);
  const visto = (await clor.locator(".pslinha").innerText()).trim();
  await clor.locator(".btn", { hasText: "+ Conduta" }).click();
  const posto = (await page.evaluate(() => ficha.cd)).split("\n").pop();
  checa("com peso inválido, o clique insere exatamente a linha exibida", visto === "CLORPROMAZINA 25 MG (1 AMP) IM PROFUNDA" && posto === visto, JSON.stringify([visto, posto]));
  await page.click("#modoFicha");
  const res = async (peso, busca) => { await page.fill("#peso", peso); await page.fill("#f-busca-med", busca); await page.waitForTimeout(100); return (await page.locator("#f-res").innerText()); };
  const f700 = await res("700", "rocuronio"), f12 = await res("12", "enoxaparina"), f1200 = await res("1.200", "rocuronio"), f70 = await res("70", "rocuronio");
  checa("Ficha: peso fora de 30–300 kg não calcula linha por kg", !/ROCURÔNIO \d/.test(f700) && !/1 MG\/KG/.test(f12) && !/ROCURÔNIO \d/.test(f1200) && /30 a 300 kg/.test(f700), JSON.stringify([f700, f12, f1200]));
  checa("Ficha: mostra o peso usado no cálculo", /ROCURÔNIO 80 MG/.test(f70) && /calculad[ao]s? para 70 kg/i.test(f70), JSON.stringify(f70));

  /* 4. Busca da Ficha agrupada por item. */
  const fa = await res("70", "alteplase");
  const grupos = await page.locator("#f-res .fgrupo").allTextContents();
  checa("Ficha: cada grupo de linhas traz o nome do item", grupos.join("|") === "Alteplase — IAM com supra|Alteplase — TEP|Alteplase — AVC isquêmico", grupos.join("|"));
  const fc = await res("", "clorpromazina");
  checa("Ficha: avisa quando há linhas por kg escondidas por falta de peso", /CLORPROMAZINA 25 MG/.test(fc) && /informe o peso/i.test(fc), JSON.stringify(fc));

  /* 7. Numeração não corta doses digitadas. */
  await page.fill("#f-cd", "1. ANAMNESE + EXAME FÍSICO\n2.400.000 UI PENICILINA BENZATINA IM\n12.5 MG CAPTOPRIL VO\n1.000 ML SF 0,9% EV\n3) raio x\n4.HEMOGRAMA\n- urina 1");
  const it = await page.evaluate(() => itensConduta());
  checa("numeração manual sai sem cortar doses", it.join("|") === "ANAMNESE + EXAME FÍSICO|2.400.000 UI PENICILINA BENZATINA IM|12.5 MG CAPTOPRIL VO|1.000 ML SF 0,9% EV|raio x|HEMOGRAMA|urina 1", it.join("|"));
  await page.fill("#peso", "70");
  page.once("dialog", d => d.accept()); await page.click("#limparRx");   // há ficha preenchida: o site pergunta antes
  checa("Limpar na Ficha apaga também o peso", (await page.inputValue("#peso")) === "");

  /* 8. O que não foi verificado não vira linha nem receita. */
  const d = await page.evaluate(() => {
    const item = (nome, ap) => { const m0 = ADULTO.filter(x => x.nome === nome)[0]; if (ap != null) apSel[chave(m0)] = ap; const e = efetivo(m0); delete apSel[chave(m0)]; return e; };
    const k = item("Cloreto de potássio oral", 0);
    return { kPs: linhasPS(k, 70), kRx: !!(k.rx && k.rx.nome), amp: linhasPS(item("Ampicilina + sulbactam"), 70), cef: linhasPS(item("Cefepima"), 70),
      nv: ADULTO.filter(m => m.nvDose).map(m => m.nome).sort().join("|") };
  });
  checa("xarope de potássio sem linha nem receita (posologia não lida em bula)", d.kPs.length === 0 && !d.kRx, JSON.stringify(d));
  checa("volume de diluente não confirmado sai entre colchetes", /\+ SF 0,9% \[100 ML\] EV EM 30 MIN$/.test(d.amp[0]) && d.cef.every(l => /\[100 ML\]/.test(l)), JSON.stringify([d.amp, d.cef]));
  const ox = await page.evaluate(() => linhasPS(efetivo(ADULTO.filter(x => x.nome === "Oxacilina")[0]), 70));
  checa("oxacilina IV direta: cerca de 10 min por grama", /^OXACILINA 1 G .* EV LENTO EM 10 MIN$/.test(ox[0]) && /^OXACILINA 2 G .* EV LENTO EM 20 MIN$/.test(ox[1]), JSON.stringify(ox));
  checa("dose não verificada é marcada no próprio item", d.nv === "Bicarbonato de sódio 8,4%|Dexametasona injetável|Manitol 20%", d.nv);
  /* 9. Manitol e bicarbonato conferidos em 15/12/2026. */
  const mb = await page.evaluate(() => {
    const m = nome => ADULTO.filter(x => x.nome === nome)[0];
    const dose = (nome, w) => calcular(efetivo(m(nome)), w, null).linhas.filter(l => l[0] === "Dose")[0][1];
    return { manFreq: m("Manitol 20%").freq, man70: dose("Manitol 20%", 70),
      bic40: dose("Bicarbonato de sódio 8,4%", 40), bic70: dose("Bicarbonato de sódio 8,4%", 70), bic50: dose("Bicarbonato de sódio 8,4%", 50) };
  });
  checa("manitol: infusão em pelo menos 30 min (bula)", /pelo menos 30 min/.test(mb.manFreq) && !/15–20/.test(mb.manFreq), mb.manFreq);
  checa("manitol: faixa de dose mantida (35–70 g com 70 kg)", /35/.test(mb.man70) && /70/.test(mb.man70), mb.man70);
  checa("bicarbonato: 1 mEq/kg por bólus, máx. 50 mEq", /^40 mEq/.test(mb.bic40) && !/–/.test(mb.bic40) && /^50 mEq/.test(mb.bic70) && !/70|140/.test(mb.bic70) && /^50 mEq/.test(mb.bic50), JSON.stringify(mb));
  checa("revisão final sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Hidratação oral na dengue (Ministério da Saúde, 6ª ed., 2024) ---------- */
async function testeDengue(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(() => {
    const ped = MEDS.filter(m => /^Hidratação oral na dengue/.test(m.nome))[0], adu = ADULTO.filter(m => /^Hidratação oral na dengue/.test(m.nome))[0];
    const lin = (m, w, i) => calcular(m, w, i).linhas.map(l => l[1]).join(" | ");
    return { temPed: !!ped, temAdu: !!adu,
      p14: lin(ped, 14, 36), p10: lin(ped, 10, 12), p11: lin(ped, 11, 18), p25: lin(ped, 25, 96), p50adol: lin(ped, 50, 168), pSemIdade: lin(ped, 14, null),
      rxPed: itemReceita(ped, 14, 36).texto, catPed: ped.cat, fontePed: ped.fonte,
      a70: lin(adu, 70, null), psA: linhasPS(efetivo(adu), 70), psSem: linhasPS(efetivo(adu), null), rxA: instrucaoRx(efetivo(adu), "A:" + adu.nome)(70), catAdu: adu.cat };
  });
  checa("dengue: item existe nos dois modos, em Hidratação", r.temPed && r.temAdu && r.catPed === "Hidratação" && r.catAdu === "Metabólico e hidratação" && /6ª ed/.test(r.fontePed), JSON.stringify([r.catPed, r.catAdu]));
  checa("dengue criança 14 kg: 100 mL/kg/dia, 1/3 em soro oral", /^1\.400 mL/.test(r.p14) && /450 mL/.test(r.p14) && /950 mL/.test(r.p14), r.p14);
  checa("dengue criança: faixas do manual (10 kg = 130; 11 kg = 100; 25 kg = 80 mL/kg)", /^1\.300 mL/.test(r.p10) && /^1\.100 mL/.test(r.p11) && /^2\.000 mL/.test(r.p25), [r.p10, r.p11, r.p25].join(" || "));
  checa("dengue: 13 anos ou mais usa a regra do adulto (60 mL/kg)", /^3\.000 mL/.test(r.p50adol), r.p50adol);
  checa("dengue: sem idade, a pediatria usa a regra da criança e avisa", /^1\.400 mL/.test(r.pSemIdade) && /13 anos/.test(r.pSemIdade), r.pSemIdade);
  checa("dengue adulto 70 kg: 4,2 L por dia, 1,4 L de soro oral", /^4\.200 mL/.test(r.a70) && /1\.400 mL/.test(r.a70) && /2\.800 mL/.test(r.a70), r.a70);
  checa("dengue adulto: linha de conduta com o volume das primeiras horas", r.psA.indexOf("HIDRATAÇÃO ORAL COM SRO 1.400 ML NAS PRIMEIRAS 4 A 6 H") >= 0 && r.psSem.length === 1 && !/\d{3}/.test(r.psSem[0]), JSON.stringify([r.psA, r.psSem]));
  checa("dengue: receita traz volumes, duração e o que evitar", /4\.200 mL/.test(r.rxA) && /1\.400 mL de soro/.test(r.rxA) && /2\.800 mL/.test(r.rxA) && /24 a 48 horas/.test(r.rxA) && /anti-inflamat/.test(r.rxA) && /1\.400 mL/.test(r.rxPed) && /450 mL de soro/.test(r.rxPed), JSON.stringify([r.rxA, r.rxPed]));
  checa("dengue sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Redesenho: lista e detalhe, tema escuro, resposta visual ---------- */
async function testeRedesenho(browser) {
  const { page, erros } = await abrir(browser, 1366, "dark");
  const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  checa("computador em modo escuro abre no tema escuro", fundo === "rgb(14, 19, 24)", fundo);
  await page.fill("#peso", "14"); await page.fill("#idade", "3");
  checa("Pediatria: lista de itens e um cartão de detalhe", (await page.locator("#rol .it").count()) > 50 && (await page.locator("#det .card.med").count()) === 1);
  const corPed = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim());
  const dipPed = await page.locator("#rol .it", { has: page.locator(".nm", { hasText: /^Dipirona oral/ }) }).innerText();
  checa("Pediatria: o item mostra a dose em mg, sem volume (que depende do frasco)", /140\s*–\s*250 mg/.test(dipPed) && !/mL/.test(dipPed), JSON.stringify(dipPed));

  await page.click("#modoAdu"); await page.fill("#peso", "70");
  const corAdu = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim());
  checa("cor de destaque diferente em Pediatria e Adulto", corPed === "#5fd4c4" && corAdu === "#6db3ff", corPed + " / " + corAdu);
  checa("cabeçalho em 1366 px não passa de 135 px", (await page.locator("header").evaluate(e => e.offsetHeight)) <= 135, String(await page.locator("header").evaluate(e => e.offsetHeight)));
  checa("'Todos' no Adulto continua só com as categorias", (await page.locator("#rol").count()) === 0 && (await page.locator(".abrecat").count()) > 20);
  await page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  const linhas = page.locator("#rol .it");
  checa("categoria: lista à esquerda com o primeiro item escolhido", (await linhas.count()) === 14 && /\bon\b/.test(await linhas.first().getAttribute("class")) && /^Dipirona oral/.test(await page.locator("#det h3").innerText()));
  const l0 = await linhas.first().innerText();
  checa("item da lista traz via e resumo da dose", /VO/.test(l0) && /500 mg a 1 g por dose/.test(l0) && (await linhas.first().locator(".via.vo").count()) === 1, JSON.stringify(l0));
  const caixas = await page.evaluate(() => { const r = document.getElementById("rol").getBoundingClientRect(), d = document.getElementById("det").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.right), Math.round(d.left)]; });
  checa("lista à esquerda do detalhe", caixas[0] >= 260 && caixas[0] <= 340 && caixas[2] >= caixas[1], caixas.join(","));
  const ceto = await item(page, /^Cetoprofeno/);
  checa("clicar no item troca o detalhe e o destaque", /^Cetoprofeno/.test(await ceto.locator("h3").innerText()) && (await page.locator("#rol .it.on .nm").innerText()) === "Cetoprofeno" && (await page.locator("#rol .it.on").count()) === 1);
  const tx = await ceto.innerText();
  checa("detalhe separa 'Na unidade', 'Para casa' e 'Cuidados'", /NA UNIDADE/i.test(tx) && /PARA CASA/i.test(tx) && /Cuidados/i.test(tx) && /não tem receita/i.test(tx), JSON.stringify(tx.slice(0, 400)));
  await page.keyboard.press("ArrowDown");
  checa("seta para baixo escolhe o próximo item", (await page.locator("#rol .it.on .nm").innerText()) === "Diclofenaco" && /^Diclofenaco/.test(await page.locator("#det h3").innerText()));
  const ibu = await item(page, /^Ibuprofeno/);
  await ibu.locator(".btn", { hasText: "+ Receita" }).click();
  checa("item marcado mostra '✓ na receita' na lista", /na receita/i.test(await page.locator("#rol .it", { has: page.locator(".nm", { hasText: /^Ibuprofeno/ }) }).innerText()) && (await page.locator("#rol .it.on .nm").innerText()) === "Ibuprofeno");
  checa("a idade da Pediatria não aparece na receita do Adulto", !/anos|meses/.test(await page.locator("#rxInfo").innerText()), await page.locator("#rxInfo").innerText());
  const tr = await page.evaluate(() => ["#rol .it", "#chips .chip", "#det .btn", "#peso"].map(s => getComputedStyle(document.querySelector(s)).transitionDuration));
  checa("elementos clicáveis têm transição visual", tr.every(t => t && t !== "0s"), tr.join(","));
  const antes = await page.evaluate(() => getComputedStyle(document.querySelectorAll("#rol .it")[5]).backgroundColor);
  await page.locator("#rol .it").nth(5).hover(); await page.waitForTimeout(250);
  const depois = await page.evaluate(() => getComputedStyle(document.querySelectorAll("#rol .it")[5]).backgroundColor);
  checa("passar o cursor muda o fundo do item", antes !== depois, antes + " → " + depois);
  await page.click("#limparRx");
  await page.locator("#chips .chip", { hasText: /^Todos$/ }).click();
  await page.fill("#busca", "tramadol"); await page.waitForTimeout(300);
  checa("busca: itens de categorias diferentes, com o primeiro aberto", (await page.locator("#rol .it").count()) >= 2 && (await page.locator("#rol h2").count()) >= 2 && /^Tramadol/.test(await page.locator("#det h3").innerText()));
  checa("redesenho sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();

  const m = await abrir(browser, 400);
  await m.page.click("#modoAdu");
  await m.page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  await m.page.locator("#rol .it", { has: m.page.locator(".nm", { hasText: /^Paracetamol$/ }) }).click();
  const viz = await m.page.evaluate(() => { const d = document.getElementById("det"), a = d.previousElementSibling; return { classe: a ? a.className : "", nome: a ? a.querySelector(".nm").textContent : "", larg: document.documentElement.scrollWidth <= window.innerWidth + 1 }; });
  checa("tela estreita: o detalhe abre logo abaixo do item escolhido, sem rolagem lateral", /\bon\b/.test(viz.classe) && viz.nome === "Paracetamol" && viz.larg, JSON.stringify(viz));
  checa("tela estreita sem erro de JavaScript", m.erros.length === 0, m.erros.join(" | "));
  await m.page.close();
}

/* ---------- Revisão do redesenho: resumo da lista, busca, foco e teclado ---------- */
async function testeRevisaoRedesenho(browser) {
  const { page, erros } = await abrir(browser, 1366);
  const linha = nome => page.locator("#rol .it", { has: page.locator(".nm", { hasText: nome }) }).first();
  await page.fill("#peso", "14"); await page.fill("#idade", "3");
  const dip = await item(page, /^Dipirona oral/);
  const antes = await linha(/^Dipirona oral/).innerText();
  await dip.locator("select").first().selectOption("1");
  const depois = await linha(/^Dipirona oral/).innerText();
  checa("o resumo da lista não muda com a apresentação escolhida", antes === depois && !/mL/.test(depois), JSON.stringify([antes, depois]));
  const dengue = await linha(/^Hidratação oral na dengue/).innerText();
  checa("resumo sem linha de dose traz o rótulo do valor", /Volume por dia/.test(dengue) && /1\.400 mL/.test(dengue), JSON.stringify(dengue));
  checa("resumo completo no título e em até duas linhas", (await linha(/^Dipirona oral/).locator(".rs").getAttribute("title")) !== null && (await linha(/^Dipirona oral/).locator(".rs").evaluate(e => getComputedStyle(e).whiteSpace)) !== "nowrap");
  await page.fill("#peso", "5"); await page.fill("#idade", "2"); await page.selectOption("#idadeUn", "m");
  const ibu = await linha(/^Ibuprofeno/).innerText();
  checa("abaixo da idade mínima, a lista avisa em vez de mostrar dose", /abaixo da idade mínima/i.test(ibu) && !/\d\s*(mg|mL)/.test(ibu.replace(/^.*\n/, "")), JSON.stringify(ibu));
  await page.fill("#peso", "14"); await page.fill("#idade", "3"); await page.selectOption("#idadeUn", "a");

  /* Busca nova e troca de categoria começam do primeiro item. */
  await item(page, /^Amoxicilina \+ clavulanato/);
  await page.fill("#busca", "amox"); await page.waitForTimeout(300);
  checa("busca nova abre o primeiro resultado", /^Amoxicilina — dose padrão/.test(await page.locator("#det h3").innerText()), await page.locator("#det h3").innerText());
  await page.fill("#busca", ""); await page.waitForTimeout(300);
  await page.locator("#rol .it").nth(40).click();
  await page.locator("#chips .chip", { hasText: /^Antibióticos VO$/ }).click();
  const cat = await page.evaluate(() => ({ topo: document.getElementById("rol").scrollTop, on: document.querySelector("#rol .it.on") === document.querySelector("#rol .it") }));
  checa("trocar de categoria volta ao topo da lista e ao primeiro item", cat.topo === 0 && cat.on, JSON.stringify(cat));

  /* Teclado e foco. */
  checa("só o item escolhido entra na ordem do Tab", (await page.locator("#rol .it[tabindex='0']").count()) === 1 && (await page.locator("#rol .it.on[tabindex='0']").count()) === 1);
  await page.focus("#busca"); await page.keyboard.press("ArrowDown");
  checa("seta para baixo na busca leva o foco à lista", await page.evaluate(() => document.activeElement.classList.contains("it") && document.activeElement.classList.contains("on")));
  const det = page.locator("#det .card.med");
  await det.locator(".btn", { hasText: "+ Receita" }).focus(); await page.keyboard.press("Enter");
  checa("o foco fica no botão depois de marcar a receita", await page.evaluate(() => document.activeElement.tagName === "BUTTON" && /Na receita/.test(document.activeElement.textContent)));
  await det.locator("select").first().focus(); await det.locator("select").first().selectOption("1");
  checa("o foco fica no seletor depois de trocar a apresentação", await page.evaluate(() => document.activeElement.tagName === "SELECT" && /^Apresentação/.test(document.activeElement.getAttribute("aria-label"))));
  await page.click("#limparRx");

  /* Adulto: peso fora da faixa não gera resumo calculado; filtros rolam com a roda do mouse. */
  await page.click("#modoAdu"); await page.fill("#peso", "");
  await page.locator("#grupos .btn", { hasText: /^Emergência$/ }).click();
  await page.locator("#chips .chip", { hasText: /^Intubação e sedação$/ }).click();
  const semPeso = await page.locator("#rol").innerText();
  await page.fill("#peso", "20");
  const pesoRuim = await page.locator("#rol").innerText();
  await page.fill("#peso", "70");
  const pesoBom = await page.locator("#rol").innerText();
  checa("Adulto com menos de 30 kg: a lista não mostra dose calculada", semPeso === pesoRuim && pesoBom !== semPeso, JSON.stringify(pesoRuim.slice(0, 160)));
  const vis = await page.evaluate(() => { const c = document.getElementById("chips"), L = window.innerWidth; return { rola: c.scrollWidth > c.clientWidth + 1, fora: Array.prototype.filter.call(c.children, x => x.getBoundingClientRect().right > L || x.getBoundingClientRect().left < 0).length }; });
  checa("todas as classes do grupo ficam à vista, sem rolagem lateral", !vis.rola && vis.fora === 0, JSON.stringify(vis));
  checa("revisão do redesenho sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Adulto: grupos de classes no topo e busca em todas as classes ---------- */
async function testeGruposAdulto(browser) {
  const { page, erros } = await abrir(browser, 1366);
  checa("Pediatria não mostra o seletor de grupo", (await page.locator("#grupos .btn").count()) === 0);
  await page.click("#modoAdu");
  const g0 = await page.locator("#grupos .btn").allTextContents(), on0 = await page.locator("#grupos .btn.on").allTextContents();
  checa("Adulto: seletor com os dois grupos, abrindo em pronto-socorro geral", g0.join("|") === "PS geral e alta|Emergência" && on0.join("|") === "PS geral e alta", g0.join("|") + " / " + on0.join("|"));
  await page.locator("#chips .chip", { hasText: /^Anti-infecciosos orais$/ }).click();
  checa("classe de via oral a um clique, sem passar por 'Todos'", /^Amoxicilina/.test(await page.locator("#det h3").innerText()) && (await page.locator("#rol .it").count()) >= 20);
  await page.locator("#grupos .btn", { hasText: /^Emergência$/ }).click();
  const ce = await page.locator("#chips .chip").allTextContents();
  checa("grupo Emergência troca os filtros e volta à tela de classes", ce.indexOf("PCR e arritmias") >= 0 && ce.indexOf("Dor e febre") < 0 && (await page.locator("#chips .chip.on").innerText()) === "Todos" && (await page.locator(".abrecat").count()) > 20, ce.join(", "));
  await page.locator(".abrecat", { hasText: /^Pele e tópicos/ }).click();
  checa("abrir pela tela de classes acerta o grupo do topo", (await page.locator("#grupos .btn.on").innerText()) === "PS geral e alta" && (await page.locator("#chips .chip.on").innerText()) === "Pele e tópicos");
  /* A busca vale para todas as classes, mesmo com uma aberta. */
  await page.fill("#busca", "noradrenalina"); await page.waitForTimeout(300);
  checa("busca com uma classe aberta procura em todas", /^Noradrenalina/.test(await page.locator("#det h3").innerText()) && (await page.locator("#chips .chip.on").innerText()) === "Todos", await page.locator("#lista").innerText().then(t => t.slice(0, 80)));
  await page.fill("#busca", ""); await page.waitForTimeout(300);
  await page.click("#modoPed"); await page.fill("#peso", "14");
  await page.locator("#chips .chip", { hasText: /^Antibióticos VO$/ }).click();
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(300);
  checa("Pediatria: busca com uma classe aberta também procura em todas", /^Dipirona/.test(await page.locator("#det h3").innerText()));
  await page.click("#modoAdu");
  checa("o grupo escolhido é lembrado ao voltar ao Adulto", (await page.locator("#grupos .btn.on").innerText()) === "PS geral e alta");
  checa("grupos do Adulto sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Entrega 1: tema claro, receita em partes, novo paciente ---------- */
async function testeTema(browser) {
  const { page, erros } = await abrir(browser, 1366);
  const lido = () => page.evaluate(() => ({ tema: document.documentElement.getAttribute("data-tema"), fundo: getComputedStyle(document.body).backgroundColor, texto: getComputedStyle(document.body).color, cor: getComputedStyle(document.body).getPropertyValue("--accent").trim() }));
  const a = await lido();
  checa("computador em modo claro abre no tema claro", a.tema === "claro" && a.fundo === "rgb(241, 244, 248)" && a.cor === "#076c63", JSON.stringify(a));
  await page.click("#modoAdu");
  checa("tema claro: Adulto em azul", (await lido()).cor === "#0b5cab", JSON.stringify(await lido()));
  await page.click("#tema");
  const b = await lido();
  checa("o botão troca para o tema escuro", b.tema === "escuro" && b.fundo === "rgb(14, 19, 24)" && b.cor === "#6db3ff", JSON.stringify(b));
  await page.reload();
  checa("a escolha de tema fica lembrada no navegador", (await lido()).tema === "escuro");
  await page.click("#tema");
  checa("o botão volta para o claro", (await lido()).tema === "claro");
  /* Contraste do texto secundário e dos cuidados no tema claro. */
  await page.click("#modoAdu"); await page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  const cr = await page.evaluate(() => {
    const lum = c => { const v = c.match(/\d+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const razao = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const par = (sel, fundoSel) => razao(getComputedStyle(document.querySelector(sel)).color, getComputedStyle(document.querySelector(fundoSel)).backgroundColor);
    return [par("#rol .it .rs", "#rol"), par(".cuid .obs", ".cuid"), par("#det .line.big .v", "#det .card"), par("#det .fonte", "#det .card"), par("#rol .it.on .nm", "#rol .it.on")].map(x => Math.round(x * 10) / 10);
  });
  checa("tema claro com contraste de leitura (4,5:1 ou mais)", cr.every(x => x >= 4.5), cr.join(" / "));
  checa("tema sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

async function testeReceitaPartes(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await page.click("#modoAdu");
  checa("não há mais botão de imprimir", (await page.locator("#imprimirRx").count()) === 0 && (await page.locator("#copiarRx").count()) === 1);
  const marca = chaves => page.evaluate(ch => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); Object.keys(opSel).forEach(k => { delete opSel[k]; }); ch.forEach(n => { selecionados["A:" + n] = true; }); render();
    return { t0: document.getElementById("rxTexto").value, tit0: document.getElementById("rxTit0").textContent,
      extras: Array.prototype.map.call(document.querySelectorAll("#rxExtras .rxParte"), p => ({ tit: p.querySelector(".rxTit").textContent, txt: p.querySelector("textarea").value, bt: p.querySelector(".btn").textContent })),
      tudo: gerarReceita(null, null), info: document.getElementById("rxInfo").textContent }; }, chaves);
  const r1 = await marca(["Ibuprofeno|0", "Amoxicilina|0", "Mupirocina"]);
  checa("comuns e antibióticos na mesma parte, com numeração contínua", r1.t0 === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.\n\n2) Amoxicilina 500 mg, cápsula\n   Tomar 1 cápsula por via oral de 8 em 8 horas por 7 dias.\n\n\nUSO TÓPICO\n\n3) Mupirocina 20 mg/g, pomada\n   Aplicar fina camada na lesão, após limpeza com água e sabão, 3 vezes ao dia por 7 dias." && r1.extras.length === 0, JSON.stringify(r1));
  const r2 = await marca(["Ibuprofeno|0", "Amoxicilina|0", "Tramadol oral|0", "Diazepam oral", "Clonazepam|0"]);
  checa("controle especial em parte própria, sem aviso no texto", r2.extras.length === 3 && r2.extras[0].tit === "Controle especial" && /^USO ORAL\n\n1\) Cloridrato de tramadol 50 mg, cápsula\n/.test(r2.extras[0].txt) && !/RECEITA DE|NOTIFICAÇÃO|2 VIAS|VÁLIDA/i.test(r2.tudo) && !/tramadol/i.test(r2.t0), JSON.stringify(r2.extras));
  checa("cada benzodiazepínico em parte própria", /^Notificação B/.test(r2.extras[1].tit) && /Diazepam/.test(r2.extras[1].txt) && !/Clonazepam/.test(r2.extras[1].txt) && /Clonazepam/.test(r2.extras[2].txt) && /^USO ORAL\n\n1\) Clonazepam/.test(r2.extras[2].txt), JSON.stringify(r2.extras.slice(1)));
  checa("cada parte tem o seu botão de copiar e a tela diz o que é cada uma", r2.extras.every(x => /^Copiar/.test(x.bt)) && r2.tit0 === "Receita", JSON.stringify([r2.tit0, r2.extras.map(x => x.bt)]));
  await page.locator("#rxExtras .rxParte").first().locator(".btn").click(); await page.waitForTimeout(200);
  const colado = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  checa("copiar a parte copia só o texto dela", colado === r2.extras[0].txt && /Copiado/.test(await page.locator("#rxExtras .rxParte").first().locator(".btn").innerText()), JSON.stringify(colado));
  const r3 = await marca(["Tramadol oral|0"]);
  checa("só controlado: a primeira parte é a de controle especial", r3.tit0 === "Controle especial" && /tramadol/i.test(r3.t0) && r3.extras.length === 0, JSON.stringify(r3));
  checa("receita em partes sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

async function testeNovoPaciente(browser) {
  const { page, erros } = await abrir(browser, 1366);
  let perguntas = 0; page.on("dialog", d => { perguntas++; d.accept(); });
  await page.click("#novoPac");
  checa("nada para limpar: não pergunta", perguntas === 0);
  await page.click("#modoAdu"); await page.fill("#peso", "70");
  await page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  const ibu = await item(page, /^Ibuprofeno/);
  await ibu.locator("select").first().selectOption("2");
  await ibu.locator(".btn", { hasText: "+ Receita" }).click();
  await ibu.locator(".btn", { hasText: "+ Conduta" }).click();
  await page.click("#tema");
  await page.click("#novoPac");
  const d = await page.evaluate(() => ({ peso: document.getElementById("peso").value, sel: Object.keys(selecionados).length, ap: Object.keys(apSel).filter(k => apSel[k]).length, cd: ficha.cd, modo: modoApp, cat: catAtual, tema: document.documentElement.getAttribute("data-tema"), rx: document.getElementById("rxTexto").value }));
  checa("novo paciente limpa peso, receita, conduta e escolhas, com confirmação", perguntas === 1 && d.peso === "" && d.sel === 0 && d.ap === 0 && d.cd === "ANAMNESE + EXAME FÍSICO" && d.rx === "", JSON.stringify(d));
  checa("novo paciente mantém o modo e o tema", d.modo === "adu" && d.cat === "Todos" && d.tema === "escuro", JSON.stringify(d));
  checa("novo paciente sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Entrega 1: pendências menores ---------- */
async function testePendencias(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  await page.fill("#peso", "350");
  checa("aviso de peso do Adulto cita o limite certo", /acima de 300 kg/.test(await page.locator("#alertas").innerText()), await page.locator("#alertas").innerText());
  await page.fill("#peso", "70");
  const d = await page.evaluate(() => {
    const item = (nome, ap) => { const m0 = ADULTO.filter(x => x.nome === nome)[0]; return efetivo(m0, ap); };
    const todas = []; ADULTO.forEach(m0 => (m0.aps ? m0.aps.map((a, k) => k) : [null]).forEach(k => [35, 50, 64, 70, 95, 120].forEach(w => linhasPS(efetivo(m0, k), w).forEach(l => todas.push(l)))));
    const acima = [];   // linhas "X MG (...; K MG/KG)" em que X passa de K × peso
    ADULTO.forEach(m0 => (m0.aps ? m0.aps.map((a, k) => k) : [null]).forEach(k => [35, 50, 64, 70, 95, 120].forEach(w => linhasPS(efetivo(m0, k), w).forEach(l => {
      const m = l.match(/ ([\d.,]+) MG \([^)]*; ([\d,]+) MG\/KG\)/); if (!m) return;
      const mg = parseFloat(m[1].replace(/\./g, "").replace(",", ".")), kg = parseFloat(m[2].replace(",", "."));
      if (mg > kg * w + 0.01) acima.push(w + " kg: " + l); }))));
    return { acima: acima, milhar: todas.filter(l => /\b\d{4,} ML/.test(l)), enema: linhasPS(item("Enema de fosfato de sódio"), 70), vanco: linhasPS(item("Vancomicina"), 120)[0],
      alt: calcular(item("Alteplase — IAM com supra"), 70, null).linhas.map(l => l[0]).join(" | "), nacl: JSON.stringify(item("Cloreto de sódio hipertônico 3%").fx) };
  });
  checa("nenhuma dose por kg arredonda para cima do que o rótulo diz", d.acima.length === 0, d.acima.slice(0, 4).join(" || "));
  checa("volumes de mil ou mais com ponto de milhar", d.milhar.length === 0 && /1\.000 ML/.test(d.vanco), JSON.stringify([d.milhar.slice(0, 2), d.vanco]));
  checa("textos coerentes: enema, alteplase e salina a 3%", d.enema[0] === "ENEMA DE FOSFATO DE SÓDIO 100 ML VIA RETAL, DOSE ÚNICA" && /65 kg/.test(d.alt) && !/133,5/.test(d.nacl), JSON.stringify([d.enema, d.alt, d.nacl]));
  /* Busca: vários termos; indicação casa pelo início da palavra. */
  await page.fill("#busca", "amoxicilina clavulanato"); await page.waitForTimeout(300);
  checa("busca com dois termos acha a associação", /^Amoxicilina \+ clavulanato/.test(await page.locator("#det h3").innerText()) && (await page.locator("#rol .it").count()) === 1, await page.locator("#rol").innerText());
  const fb = await page.evaluate(() => ({ dor: buscarPS("dor", 70).map(x => x.item), muitos: buscarPS("a", 70).length, mais: buscarPS("dor", 70).mais }));
  checa("busca da Ficha: 'dor' não traz vasodilatador", fb.dor.indexOf("Esmolol") < 0 && fb.dor.length > 0, fb.dor.join(", "));
  await page.fill("#busca", ""); await page.waitForTimeout(300);
  await page.click("#modoFicha"); await page.fill("#f-busca-med", "dor"); await page.waitForTimeout(150);
  checa("busca da Ficha avisa quando há mais resultados", fb.mais === true && /mais resultados/i.test(await page.locator("#f-res").innerText()), (await page.locator("#f-res").innerText()).slice(-80));
  await page.click("#modoAdu");
  await page.locator("#chips .chip", { hasText: /^Alergia$/ }).focus(); await page.keyboard.press("Enter");
  checa("o foco fica na classe escolhida", await page.evaluate(() => document.activeElement.classList.contains("chip") && document.activeElement.classList.contains("on") && document.activeElement.textContent === "Alergia"));
  checa("pendências sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

async function testeMarcas(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  await page.fill("#busca", "profenid"); await page.waitForTimeout(300);
  const rol = await page.locator("#rol").innerText();
  checa("busca por nome comercial no Adulto: profenid acha o cetoprofeno", /Cetoprofeno/.test(rol), rol.slice(0, 200));
  const det = await page.locator("#det").innerText();
  checa("o cartão mostra os nomes comerciais", /Nomes comerciais:.*Profenid/i.test(det), det.slice(0, 300));
  await page.fill("#busca", ""); await page.click("#modoPed");
  await page.fill("#busca", "novalgina"); await page.waitForTimeout(300);
  const rolP = await page.locator("#rol").innerText();
  checa("busca por nome comercial na Pediatria: novalgina acha a dipirona", /Dipirona/.test(rolP), rolP.slice(0, 200));
  await page.fill("#busca", "nebacetin"); await page.waitForTimeout(300);
  const detT = await page.locator("#det").innerText();
  checa("nome comercial acha também os tópicos da Pediatria", /Neomicina \+ bacitracina/.test(detT) && /Nebacetin/.test(detT) && !/Permetrina/.test(detT), detT.slice(0, 200));
  await page.fill("#busca", ""); await page.click("#modoAdu");
  await page.fill("#busca", "haldol"); await page.waitForTimeout(300);
  const nHal = await page.locator("#rol .it").count();
  await page.fill("#busca", "haldol decanoato"); await page.waitForTimeout(300);
  checa("apresentação de depósito que não está no aplicativo não é confundida", nHal >= 1 && (await page.locator("#rol .it").count()) === 0, "haldol: " + nHal);
  const d = await page.evaluate(() => {
    const nomes = {}; MEDS.concat(ADULTO).forEach(m => { nomes[m.nome] = 1; }); TOPICOS.forEach(t => { nomes[t[0]] = 1; });
    const orfas = Object.keys(MARCAS).filter(k => !nomes[k]);
    const ruins = []; Object.keys(MARCAS).forEach(k => MARCAS[k].forEach(x => { if (typeof x !== "string" || x.length < 3 || x.length > 40 || /[<>"]/.test(x)) ruins.push(k + ": " + x); }));
    return { n: Object.keys(MARCAS).length, orfas: orfas, ruins: ruins, ficha: buscarPS("profenid", 70).map(x => x.item) };
  });
  checa("toda chave de marca corresponde a um item do aplicativo", d.orfas.length === 0 && d.n > 100, d.n + " chaves; órfãs: " + d.orfas.slice(0, 5).join(", "));
  checa("marcas bem formadas", d.ruins.length === 0, d.ruins.slice(0, 5).join(" | "));
  checa("a busca da Ficha também aceita nome comercial", d.ficha.some(x => /Cetoprofeno/.test(x)), d.ficha.join(", "));
  checa("marcas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Achados da revisão independente da entrega 1. */
async function marcarTres(page) {
  await page.click("#modoAdu");
  for (const q of ["ibuprofeno", "amoxicilina", "tramadol oral"]) {
    await page.fill("#busca", q); await page.waitForTimeout(250);
    await page.locator("#det button", { hasText: /receita/i }).first().click();
  }
  await page.fill("#busca", ""); await page.waitForTimeout(250);
}
async function testeRevisaoE1(browser) {
  /* I1: abaixo de 980 px a folha da receita rola por dentro e as partes extras são alcançáveis. */
  let ctx = await browser.newPage({ viewport: { width: 910, height: 512 }, colorScheme: "light" });
  await ctx.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  await marcarTres(ctx);
  await ctx.click("#abrirRx");
  checa("ao abrir a receita em tela estreita a marca de várias partes continua", await ctx.evaluate(() => /multi/.test(document.getElementById("painel").className)));
  let ok = true; try { await ctx.locator("#rxExtras .rxParte .btn").last().click({ timeout: 4000 }); } catch (e) { ok = false; }
  await ctx.waitForTimeout(400);   // a cópia é assíncrona
  checa("em tela estreita o botão de copiar da última parte é alcançável", ok && /Copiado/i.test(await ctx.locator("#rxExtras .rxParte .btn").last().innerText()), ok ? await ctx.locator("#rxExtras .rxParte .btn").last().innerText() : "clique não alcançou o botão");
  await ctx.close();

  /* I5: na altura útil de um monitor de 768 px a segunda parte fica à vista e os botões dizem "1 de 2". */
  ctx = await browser.newPage({ viewport: { width: 1366, height: 625 }, colorScheme: "light" });
  await ctx.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  await marcarTres(ctx);
  const v = await ctx.evaluate(() => { const t = document.querySelector("#rxExtras .rxTit").getBoundingClientRect(); return { baixo: t.bottom, alt: window.innerHeight, b0: document.getElementById("copiarRx").textContent, b1: document.querySelector("#rxExtras .btn").textContent, aviso: document.getElementById("rxPartes").textContent }; });
  checa("título da segunda parte visível sem rolar em 1366×625", v.baixo < v.alt, JSON.stringify(v));
  checa("botões de copiar dizem qual parte é", /1 de 2/.test(v.b0) && /2 de 2/.test(v.b1) && /Controle especial/.test(v.b1), JSON.stringify(v));
  checa("aviso de partes em destaque lista os receituários", /2 partes/.test(v.aviso) && /Controle especial/.test(v.aviso), v.aviso);
  /* "Copiado ✓" marca a parte já copiada e some quando o texto dela é editado. */
  await ctx.click("#copiarRx"); await ctx.waitForTimeout(400);
  const c1 = await ctx.locator("#copiarRx").innerText();
  await ctx.locator("#rxTexto").focus(); await ctx.keyboard.press("End"); await ctx.keyboard.type("x");
  checa("'Copiado' some quando o texto copiado é editado", /Copiado/.test(c1) && /Copiar 1 de 2/.test(await ctx.locator("#copiarRx").innerText()), c1 + " → " + await ctx.locator("#copiarRx").innerText());
  await ctx.evaluate(() => { document.getElementById("limparRx").click(); });
  await ctx.close();

  /* I4: em 1024 px a busca da Pediatria tem largura útil. */
  ctx = await browser.newPage({ viewport: { width: 1024, height: 768 }, colorScheme: "light" });
  await ctx.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  const lb = await ctx.evaluate(() => document.getElementById("busca").getBoundingClientRect().width);
  checa("busca da Pediatria com pelo menos 200 px em 1024 px", lb >= 200, "largura " + lb);
  await ctx.close();

  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  const b = await page.evaluate(() => {
    const nomes = q => buscarPS(q, 70).map(x => x.item);
    const tela = q => { document.getElementById("busca").value = q; render(); return [].slice.call(document.querySelectorAll("#rol .it")).map(e => e.textContent); };
    return { pre: nomes("pré-eclâmpsia"), conc: tela("50 mg/mL").length, dip: tela("dipirona 500 mg/mL").length, mais: tela("++").length, amig: nomes("amigdalite"), sinus: tela("sinusite").join("|"),
      dor: nomes("dor"), itu: tela("itu").join("|"), sf: tela("sf").join("|"), im: tela("im").join("|"), alergia: tela("alergia").join("|"), vazio: (document.getElementById("busca").value = "", render(), 0) };
  });
  checa("busca com hífen: pré-eclâmpsia acha hidralazina e sulfato de magnésio", b.pre.some(x => /Hidralazina/.test(x)) && b.pre.some(x => /magnésio/.test(x)), b.pre.join(", "));
  checa("busca com barra: '50 mg/mL' e 'dipirona 500 mg/mL' acham itens", b.conc > 0 && b.dip > 0, b.conc + " / " + b.dip);
  checa("busca só com sinais não lista tudo", b.mais === 0, "itens: " + b.mais);
  checa("diagnóstico composto: amigdalite acha amoxicilina e penicilina benzatina", b.amig.some(x => /^Amoxicilina/.test(x)) && b.amig.some(x => /benzatina/.test(x)), b.amig.join(", "));
  checa("sinusite acha a budesonida nasal (rinossinusite)", /Budesonida nasal/.test(b.sinus), b.sinus.slice(0, 200));
  checa("'dor' não traz esmolol nem midazolam", b.dor.length > 0 && !b.dor.some(x => /Esmolol|Midazolam/.test(x)), b.dor.join(", "));
  checa("abreviações: 'itu' acha nitrofurantoína e 'sf' acha o soro fisiológico", /Nitrofuranto/.test(b.itu) && /Soro fisiológico 0,9%/.test(b.sf), b.itu.length + " || " + b.sf.length);
  checa("'im' busca a via, não pedaços de nome", /Cetoprofeno/.test(b.im) && !/Nimesulida|Simeticona/.test(b.im), b.im.slice(0, 200));
  checa("'alergia' traz a classe Alergia", /Loratadina/.test(b.alergia) && /Dexclorfeniramina/.test(b.alergia), b.alergia.slice(0, 200));

  /* M4: "Novo paciente" zera o rótulo da aba Ficha. */
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await page.locator("#det button", { hasText: /Conduta/ }).first().click();
  const antes = await page.locator("#modoFicha").innerText();
  page.once("dialog", d => d.accept());
  await page.click("#novoPac");
  checa("'Novo paciente' zera o contador da aba Ficha", /\(/.test(antes) && (await page.locator("#modoFicha").innerText()).trim() === "Ficha", antes + " → " + await page.locator("#modoFicha").innerText());

  /* M8: o foco acompanha o grupo e a classe escolhidos pelo teclado. */
  await page.locator("#grupos button", { hasText: /Emerg/ }).focus(); await page.keyboard.press("Enter");
  checa("o foco fica no grupo escolhido", await page.evaluate(() => { const a = document.activeElement; return !!a && a.parentNode.id === "grupos" && /Emerg/.test(a.textContent); }), await page.evaluate(() => document.activeElement.tagName + " " + document.activeElement.textContent));
  await page.locator("button.abrecat", { hasText: /^Sangramento/ }).focus(); await page.keyboard.press("Enter");
  checa("abrir uma classe pela tela 'Todos' leva o foco para a classe", await page.evaluate(() => { const a = document.activeElement; return !!a && a.classList.contains("chip") && a.classList.contains("on") && a.textContent === "Sangramento"; }), await page.evaluate(() => document.activeElement.tagName + " " + document.activeElement.textContent));

  /* Textos e rótulos. */
  const t = await page.evaluate(() => {
    const vias2 = MEDS.concat(ADULTO).filter(m => /2 vias/.test((m.obs || "") + (m.ind || ""))).map(m => m.nome);
    const eto = linhasPS(ADULTO.filter(m => m.nome === "Etomidato")[0], 250);
    return { vias2: vias2, eto: eto, nacl: JSON.stringify(ADULTO.filter(m => m.nome === "Cloreto de sódio hipertônico 3%")[0].fx) };
  });
  checa("nenhum cartão fala em receita de 2 vias", t.vias2.length === 0, t.vias2.join(", "));
  checa("etomidato no teto diz 'máx. 60 mg' em vez do mg/kg", /MÁX\. 60 MG/.test(t.eto[0]) && !/0,3 MG\/KG/.test(t.eto[0]), t.eto.join(" | "));
  checa("salina a 3%: sem a linha ambígua de bólus e com o volume a programar", !/"Bólus"/.test(t.nacl) && /programar/i.test(t.nacl), t.nacl);

  /* M5: contraste do tema claro. */
  const c = await page.evaluate(() => {
    const lum = h => { const n = parseInt(h.replace("#", ""), 16), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    document.documentElement.setAttribute("data-tema", "claro");
    const v = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
    const r = document.documentElement, bd = document.body;
    const out = { ph: cr(v(r, "--ph"), v(r, "--bg")), borda: cr(v(r, "--edge"), v(r, "--card")) };
    bd.className = "ped"; out.ped = cr(v(bd, "--accent"), v(bd, "--accent-soft"));
    bd.className = "adulto"; return out;
  });
  checa("tema claro: placeholder e verde da Pediatria com contraste de 4,5:1", c.ph >= 4.5 && c.ped >= 4.5, JSON.stringify(c));
  checa("tema claro: borda de campos e chips com contraste de 3:1", c.borda >= 3, JSON.stringify(c));
  checa("revisão da entrega 1 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Aba Escalas: marcar itens, ver o resultado e enviar a linha para a Ficha. */
async function abrirEscala(page, busca, nome) {
  await page.fill("#busca", busca); await page.waitForTimeout(250);
  await page.locator("#rol .it", { hasText: nome }).first().click();
  return page.locator("#det .card.esc");
}
async function testeEscalas(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoEsc");
  checa("aba Escalas abre com lista e grupos", await page.evaluate(() => /escalas/.test(document.body.className) && document.querySelectorAll("#rol .it").length >= 30 && document.querySelectorAll("#chips .chip").length >= 3), await page.evaluate(() => document.body.className + " " + document.querySelectorAll("#rol .it").length));
  /* Glasgow: soma com opções */
  let c = await abrirEscala(page, "glasgow", /Glasgow/);
  checa("antes de responder, a escala pede os itens que faltam", /Faltam? \d+ ite/i.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  const op = async (grupo, texto) => { await c.locator(".escItem", { hasText: grupo }).locator("button.op", { hasText: texto }).first().click(); };
  await op("Abertura ocular", "Espontânea"); await op("Resposta verbal", "Orientad"); await op("Resposta motora", "Obedece");
  checa("Glasgow 4 + 5 + 6 = 15", (await page.locator("#escRes .tot").innerText()).trim() === "15", await page.locator("#escRes").innerText());
  checa("linha do Glasgow com os três componentes", /^ECG 15 \(AO 4, RV 5, RM 6\)/.test(await page.locator("#escLinha").innerText()), await page.locator("#escLinha").innerText());
  await page.click("#escFicha");
  await op("Resposta motora", "Localiza"); await page.click("#escFicha");
  const f1 = await page.evaluate(() => ficha.esc);
  checa("enviar de novo troca a linha da mesma escala na Ficha", /^ECG 14 /.test(f1) && f1.split("\n").length === 1, f1);
  await c.locator(".escItem", { hasText: "Resposta verbal" }).locator("button.op", { hasText: /NT/ }).click();
  const lnt = await page.locator("#escLinha").innerText();
  checa("componente não testável: sem total, com NT na linha", (await page.locator("#escRes .tot").count()) === 0 && /^ECG AO 4, RV NT, RM 5 \(total não informado/.test(lnt), lnt);
  c = await abrirEscala(page, "glasgow pupilar", /pupilar/);
  await op("Abertura ocular", "Espontânea"); await op("Resposta verbal", "Orientad"); await op("Resposta motora", "Localiza");
  checa("ECG-P: as pupilas precisam ser examinadas e marcadas (sem resposta pronta)", /Falta 1 item/.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  await c.locator(".escItem", { hasText: "pupilar" }).locator("button.op", { hasText: /Nenhuma/ }).click();
  checa("reatividade pupilar subtrai (ECG-P)", (await page.locator("#escRes .tot").innerText()).trim() === "12", await page.locator("#escRes").innerText());
  /* Wells TEP: meios pontos e duas leituras */
  c = await abrirEscala(page, "wells tep", /Wells para tromboembolismo/);
  await c.locator("label.ck", { hasText: "Frequência cardíaca" }).click(); await c.locator("label.ck", { hasText: "Hemoptise" }).click(); await c.locator("label.ck", { hasText: "Diagnóstico alternativo" }).click();
  const wt = await page.locator("#escRes").innerText();
  checa("Wells TEP 1,5 + 1 + 3 = 5,5: TEP provável (> 4), com a leitura em três níveis ao lado", /5,5/.test(wt) && /TEP provável/.test(wt) && /três níveis: probabilidade moderada/i.test(wt), wt);
  /* CURB-65: soma com critérios de sim/não */
  c = await abrirEscala(page, "curb", /CURB-65/);
  await c.locator("label.ck").nth(0).click(); await c.locator("label.ck").nth(2).click();
  checa("CURB-65 com dois critérios = 2", (await page.locator("#escRes .tot").innerText()).trim() === "2", await page.locator("#escRes").innerText());
  await page.click("#escFicha");
  checa("a Ficha junta as linhas de escalas diferentes", await page.evaluate(() => ficha.esc.split("\n").length === 2 && /CURB-65 2/.test(ficha.esc)), await page.evaluate(() => ficha.esc));
  /* PERC: regra */
  c = await abrirEscala(page, "perc", /PERC/);
  await page.click("#escNenhum");
  checa("regra com “nenhum critério presente” confirmado mostra o resultado negativo", /nenhum critério presente/i.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  await c.locator("label.ck").nth(0).click();
  const lp = await page.locator("#escLinha").innerText();
  checa("regra com critério marcado lista o critério na linha", /^PERC: [^:]+: .+/.test(lp), lp);
  /* Cockcroft-Gault: cálculo */
  c = await abrirEscala(page, "creatinina", /creatinina/i);
  await c.locator("input[data-id='idade']").fill("60"); await c.locator("input[data-id='peso']").fill("70"); await c.locator("input[data-id='cr']").fill("1,0");
  await c.locator(".escItem", { hasText: "Sexo" }).locator("button.op", { hasText: "Masculino" }).click();
  checa("Cockcroft-Gault: 60 anos, 70 kg, creatinina 1,0, homem = 77,8 mL/min", /77,8/.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  await c.locator(".escItem", { hasText: "Sexo" }).locator("button.op", { hasText: "Feminino" }).click();
  checa("Cockcroft-Gault: mulher × 0,85 = 66,1", /66,1/.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  /* CKD-EPI 2021 e Parkland */
  const k = await page.evaluate(() => {
    const e = id => ESCALAS.filter(x => x.id === id)[0];
    const ckd = (cr, idade, sexo) => { const r = CALC_ESC.ckd_epi_2021({ cr: cr, idade: idade, sexo: sexo }, e("ckd_epi_2021")); return r ? r.tot + " " + r.curta : null; };
    const pk = CALC_ESC.parkland({ peso: 100, scq: 50, coef: 4, horas: null, infundido: null }, e("parkland"));
    const pk2 = CALC_ESC.parkland({ peso: 70, scq: 30, coef: 2, horas: 2, infundido: 500 }, e("parkland"));
    return { h: ckd(1, 60, 0), m: ckd(1, 60, 1), baixo: ckd(2.5, 75, 0), invalido: ckd(0, 60, 0), pk: pk.linha, pk2: pk2.linha, pkRuim: CALC_ESC.parkland({ peso: 70, scq: 130, coef: 4 }, e("parkland")) };
  });
  checa("CKD-EPI 2021: homem 60 anos Cr 1,0 = 86 (G2); mulher = 64 (64,48; G2); homem 75 anos Cr 2,5 = 26 (G4)", /^86 G2/.test(k.h) && /^64 G2/.test(k.m) && /^26 G4/.test(k.baixo) && k.invalido === null, JSON.stringify(k));
  checa("Parkland 4 mL: 100 kg, 50% = 20.000 mL; 10.000 nas primeiras 8 h (1.250 mL/h) e 10.000 nas 16 h seguintes (625 mL/h)", /20\.000 mL/.test(k.pk) && /10\.000 mL nas primeiras 8 h \(1\.250 mL\/h se iniciado na hora da queimadura\)/.test(k.pk) && /16 h seguintes \(625 mL\/h\)/.test(k.pk), k.pk);
  checa("Parkland com 2 h decorridas e 500 mL já feitos: (2.100 − 500) ÷ 6 h = 267 mL/h; SCQ inválida não calcula", /4\.200 mL/.test(k.pk2) && /267 mL\/h/.test(k.pk2) && !k.pkRuim, JSON.stringify([k.pk2, k.pkRuim]));
  /* Ficha */
  await page.click("#modoFicha");
  const tf = await page.evaluate(() => textoFicha());
  checa("a ficha traz o bloco ESCORES com as linhas enviadas", /ESCORES:\n?ECG 14 .*\nCURB-65 2/.test(tf), tf);
  page.once("dialog", d => d.accept());
  await page.click("#novoPac");
  checa("'Novo paciente' limpa as escalas", await page.evaluate(() => !ficha.esc && Object.keys(escSel).length === 0), await page.evaluate(() => JSON.stringify([ficha.esc, escSel])));
  /* Integridade dos dados */
  const d = await page.evaluate(() => {
    const ruins = [], ids = {};
    ESCALAS.forEach(e => {
      if (ids[e.id]) ruins.push(e.id + ": id repetido"); ids[e.id] = 1;
      ["id", "nome", "sigla", "grupo", "quando", "fonte"].forEach(k => { if (!e[k]) ruins.push(e.id + ": falta " + k); });
      if (!e.itens || !e.itens.length) ruins.push(e.id + ": sem itens");
      if (/PROVIS/i.test(JSON.stringify(e))) ruins.push(e.id + ": dado provisório, não conferido em fonte");
      if (e.modo === "soma") {
        let mn = 0, mx = 0;
        e.itens.forEach(it => { if (it.tipo === "radio") { const ps = it.opcoes.map(o => o[1]).filter(x => x != null); mn += Math.min.apply(null, ps); mx += Math.max.apply(null, ps); } else if (it.tipo === "check") { if (it.pts > 0) mx += it.pts; else mn += it.pts; } else ruins.push(e.id + ": tipo " + it.tipo + " em soma"); });
        const meio = e.itens.some(it => it.tipo === "radio" ? it.opcoes.some(o => o[1] != null && o[1] % 1 !== 0) : it.pts % 1 !== 0);
        for (let t = mn; t <= mx; t += meio ? 0.5 : 1) if (!(e.interp || []).some(b => t >= b.min && t <= b.max)) { ruins.push(e.id + ": total " + t + " sem interpretação"); break; }
      } else if (e.modo === "regra") {
        if (!e.negativo || !e.niveis || !e.niveis.length) ruins.push(e.id + ": regra sem níveis ou negativo");
        e.itens.forEach(it => { if (it.tipo !== "check") ruins.push(e.id + ": regra com item " + it.tipo); else if (e.niveis.length > 1 && !e.niveis.some(n => n.nivel === it.nivel)) ruins.push(e.id + ": item sem nível — " + it.rot); });
      } else if (e.modo === "calc") { if (typeof CALC_ESC[e.id] !== "function") ruins.push(e.id + ": sem função de cálculo"); }
      else ruins.push(e.id + ": modo " + e.modo);
    });
    return { n: ESCALAS.length, ruins: ruins };
  });
  checa("dados das escalas íntegros (campos, níveis e interpretação para todo total possível)", d.ruins.length === 0 && d.n === 30, d.n + " escalas; " + d.ruins.slice(0, 6).join(" | "));
  checa("escalas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Entrega 2: medicamentos que faltavam, conferidos em bula. */
async function testeMedsE2(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  const d = await page.evaluate(() => {
    const it = n => ADULTO.filter(m => m.nome === n)[0];
    const nomes = ["Salbutamol spray (alta)", "Ipratrópio (alta)", "Gentamicina colírio", "Tetraciclina pomada oftálmica", "Hipromelose colírio", "Colírio anestésico (uso na unidade)", "Fluoresceína colírio",
      "Polimixina B + neomicina + fluocinolona + lidocaína", "Enoxaparina — profilaxia de TEV", "Fenitoína — manutenção", "Pantoprazol injetável"];
    const faltam = nomes.filter(n => !it(n)), semFonte = nomes.filter(n => it(n) && (!it(n).fonte || !it(n).sus));
    if (faltam.length) return { faltam: faltam };
    const rxTxt = (n, k) => { const m = efetivo(it(n), k); return m.rx ? m.rx.nome + " | " + m.rx.opc.map(o => o[1]).join(" | ") : ""; };
    const marc = ["Tramadol oral|0", "Paracetamol + codeína", "Haloperidol oral|0", "Fenitoína — manutenção"].map(k => { const p = k.split("|"); return chave(it(p[0])) + (p[1] ? "|" + p[1] : ""); });
    marc.forEach(k => { selecionados[k] = true; });
    const partes = partesReceita(70, null).map(p => p.titulo + " ## " + p.texto);
    marc.forEach(k => { delete selecionados[k]; });
    return { faltam: faltam, semFonte: semFonte, salb: rxTxt("Salbutamol spray (alta)"), salbCat: it("Salbutamol spray (alta)").cat, ipraG: rxTxt("Ipratrópio (alta)", 1), ipraS: rxTxt("Ipratrópio (alta)", 0),
      genta: rxTxt("Gentamicina colírio"), tetra: it("Tetraciclina pomada oftálmica").apres, anest: !it("Colírio anestésico (uso na unidade)").rx, anestObs: it("Colírio anestésico (uso na unidade)").obs,
      anestPs: linhasPS(it("Colírio anestésico (uso na unidade)"), 70), oto: it("Polimixina B + neomicina + fluocinolona + lidocaína").obs, enox: linhasPS(it("Enoxaparina — profilaxia de TEV"), 70),
      tnk72: linhasPS(it("Tenecteplase — IAM com supra"), 72), tnk85: linhasPS(it("Tenecteplase — IAM com supra"), 85), tnk59: linhasPS(it("Tenecteplase — IAM com supra"), 59),
      fen: linhasPS(it("Fenitoína — manutenção"), 70), fenCtrl: it("Fenitoína — manutenção").rx.ctrl, panto: linhasPS(it("Pantoprazol injetável"), 70), partes: partes };
  });
  checa("os 11 medicamentos novos existem, com fonte e situação no SUS", d.faltam.length === 0 && d.semFonte.length === 0, JSON.stringify([d.faltam, d.semFonte]));
  if (d.faltam.length) { await page.close(); return; }
  checa("salbutamol na alta: classe de alta, 2 jatos, no máximo 4 vezes ao dia", d.salbCat === "Respiratório (alta)" && /2 jatos/.test(d.salb) && /4 vezes ao dia/.test(d.salb), d.salb);
  checa("ipratrópio na alta: spray 2 jatos 4 vezes ao dia; gotas 40 gotas", /2 jatos 4 vezes ao dia/.test(d.ipraS) && /40 gotas/.test(d.ipraG) && !/20 gotas/.test(d.ipraG), d.ipraS + " ## " + d.ipraG);
  checa("gentamicina colírio 2 gotas; tetraciclina a 5 mg/g", /2 gotas/.test(d.genta) && /5 mg\/g/.test(d.tetra), d.genta + " ## " + d.tetra);
  checa("colírio anestésico: sem receita, com linha de conduta e aviso de não levar para casa", d.anest && d.anestPs.length >= 1 && /não prescrever/i.test(d.anestObs), JSON.stringify([d.anest, d.anestPs, d.anestObs]));
  checa("gota otológica: contraindicada na perfuração do tímpano", /perfuração/i.test(d.oto), d.oto);
  checa("enoxaparina profilática: 40 mg e 20 mg na insuficiência renal", /40 MG SC 1 VEZ AO DIA/.test(d.enox[0]) && /20 MG SC 1 VEZ AO DIA/.test(d.enox[1]), d.enox.join(" | "));
  checa("tenecteplase: segunda linha com meia dose por faixa de peso", d.tnk72.length === 2 && /40 MG \(8 ML\)/.test(d.tnk72[0]) && /20 MG \(4 ML\)/.test(d.tnk72[1]) && /MEIA DOSE/.test(d.tnk72[1]) && /22,5 MG \(4,5 ML\)/.test(d.tnk85[1]) && /15 MG \(3 ML\)/.test(d.tnk59[1]), JSON.stringify([d.tnk72, d.tnk85, d.tnk59]));
  checa("fenitoína de manutenção: 100 mg de 8/8 h, receita de controle especial", /100 MG/.test(d.fen[0]) && /8\/8 H/.test(d.fen[0]) && d.fenCtrl === "c1", JSON.stringify([d.fen, d.fenCtrl]));
  checa("pantoprazol: bólus de 80 mg e infusão de 8 mg/h a 12 mL/h", /80 MG/.test(d.panto[0]) && d.panto.some(l => /12 ML\/H \(8 MG\/H\)/.test(l)), d.panto.join(" | "));
  const c1 = d.partes.filter(p => /^Controle especial/.test(p));
  checa("controle especial com 4 substâncias sai em 2 receitas (máx. 3 por receita)", c1.length === 2 && /\(1 de 2\)/.test(c1[0]) && (c1[0].match(/^\d\) /gm) || []).length === 3 && (c1[1].match(/^\d\) /gm) || []).length === 1, d.partes.map(p => p.split(" ## ")[0]).join(" | "));
  /* Na tela */
  await page.fill("#busca", "salbutamol alta"); await page.waitForTimeout(300);
  checa("busca 'salbutamol alta' abre o item de alta", /Salbutamol spray \(alta\)/.test(await page.locator("#det h3").innerText()), await page.locator("#det h3").innerText());
  checa("medicamentos novos sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Achados da revisão independente da entrega 2. */
async function testeRevisaoE2(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoEsc");
  const n = await page.evaluate(() => ["1.4", "1,4", "1.000", "1 000", "7.5", "1.234,5", "0,85", "70", "abc", "-1", "1.4.2", ""].map(numEsc));
  checa("números das escalas: ponto ou vírgula decimal, ponto de milhar só com 3 dígitos", JSON.stringify(n) === JSON.stringify([1.4, 1.4, 1000, 1000, 7.5, 1234.5, 0.85, 70, null, null, null, null]), JSON.stringify(n));
  let c = await abrirEscala(page, "cockcroft", /Cockcroft/);
  await c.locator("input[data-id='idade']").fill("72"); await c.locator("input[data-id='peso']").fill("68"); await c.locator("input[data-id='cr']").fill("1.4");
  await c.locator(".escItem", { hasText: "Sexo" }).locator("button.op", { hasText: "Feminino" }).click();
  const cg = await page.locator("#escLinha").innerText();
  checa("Cockcroft-Gault com creatinina '1.4': 39 mL/min, e a linha repete os valores usados", /39 mL\/min/.test(cg) && /Cr 1,4/.test(cg) && /72 anos/.test(cg) && /68 kg/.test(cg), cg);
  const pk = await page.evaluate(() => {
    const e = ESCALAS.filter(x => x.id === "parkland")[0], f = v => { const r = CALC_ESC.parkland(v, e); return r ? r.txt + " ## " + r.linha : null; };
    return { semTempo: f({ peso: 70, scq: 30, coef: 4, horas: null, infundido: 1000 }), zero: f({ peso: 70, scq: 30, coef: 4, horas: 0, infundido: 1000 }), fim: f({ peso: 70, scq: 30, coef: 4, horas: 7.9, infundido: null }), neg: f({ peso: 70, scq: 30, coef: 4, horas: -2, infundido: null }), arred: f({ peso: 57.3, scq: 20, coef: 4, horas: null, infundido: null }) };
  });
  checa("Parkland: volume já feito sem o tempo pede o tempo; com tempo 0 desconta e diz", /informe o tempo/i.test(pk.semTempo) && /400 mL\/h/.test(pk.zero) && /descontados 1\.000 mL/.test(pk.zero), JSON.stringify([pk.semTempo, pk.zero]));
  checa("Parkland: com menos de 1 h de janela não mostra vazão absurda; tempo negativo não calcula", !/42\.000 mL\/h/.test(pk.fim) && /menos de 1 h/.test(pk.fim) && pk.neg === null, JSON.stringify([pk.fim, pk.neg]));
  checa("Parkland: vazão arredondada uma vez só (57,3 kg, 20%: 2.292 ÷ 8 = 286,5 → 287; 16 h: 143)", /4\.584 mL/.test(pk.arred) && /\(287 mL\/h se iniciado na hora da queimadura\)/.test(pk.arred) && /\(143 mL\/h\)/.test(pk.arred), pk.arred);
  /* Glasgow sem rótulo de trauma; colisão de prefixo na Ficha */
  c = await abrirEscala(page, "glasgow pediatr", /pediátrica/);
  const op = async (g, t) => { await c.locator(".escItem", { hasText: g }).locator("button.op", { hasText: t }).first().click(); };
  await op("Abertura ocular", "Espontânea"); await op("Resposta verbal", "Balbucia"); await op("Resposta motora", "espontâneos"); await page.click("#escFicha");
  await page.evaluate(() => { ficha.esc += "\nECG: ritmo sinusal, sem supra"; });
  c = await abrirEscala(page, "glasgow", /^Escala de coma de Glasgow/);
  await op("Abertura ocular", "Ao som"); await op("Resposta verbal", "Confusa"); await op("Resposta motora", "Obedece");
  const lg = await page.locator("#escLinha").innerText();
  checa("linha do Glasgow sem rótulo de trauma", /^ECG 13 \(AO 3, RV 4, RM 6\)$/.test(lg.trim()), lg);
  await page.click("#escFicha"); await op("Abertura ocular", "Espontânea"); await page.click("#escFicha");
  const fe = await page.evaluate(() => ficha.esc);
  checa("reenviar o Glasgow não apaga a linha pediátrica nem uma anotação manual que comece por ECG", /ECG pediátrica 15/.test(fe) && /ECG: ritmo sinusal/.test(fe) && /ECG 14 /.test(fe) && !/ECG 13 /.test(fe), fe);
  await c.locator(".escItem", { hasText: "Abertura ocular" }).locator("button.op.on").click();
  checa("clicar de novo na opção marcada desmarca", /Falta 1 item/.test(await page.locator("#escRes").innerText()), await page.locator("#escRes").innerText());
  /* Wells TEP: a leitura em três níveis não traz conduta */
  c = await abrirEscala(page, "wells tep", /Wells para tromboembolismo/);
  await c.locator("label.ck", { hasText: "Diagnóstico alternativo" }).click();
  const wt = await page.locator("#escRes").innerText();
  checa("Wells TEP 3: uma conduta só (D-dímero); os três níveis dão só a prevalência", /Dosar D-dímero/.test(wt) && /três níveis: probabilidade moderada/i.test(wt) && !/Exame de imagem/.test(wt), wt);
  /* NIHSS com item não testável; PERC e CURB-65 sem nada marcado; Killip */
  c = await abrirEscala(page, "nihss", /NIH/);
  await c.locator(".escItem", { hasText: "5a." }).locator("button.op", { hasText: /NT —/ }).click();
  await page.locator(".escAcoes button", { hasText: "Demais itens = 0" }).click();
  const ln = await page.locator("#escLinha").innerText();
  checa("NIHSS: item não testável aparece na linha", /^NIHSS 0 \(NT: 5a\)/.test(ln), ln);
  c = await abrirEscala(page, "perc", /PERC/);
  await page.click("#escNenhum");
  const lp = await page.locator("#escLinha").innerText();
  checa("PERC sem critério: a linha diz que nenhum critério está presente e lembra a suspeita baixa", /nenhum critério presente/i.test(lp) && /15%/.test(lp), lp);
  c = await abrirEscala(page, "curb", /CURB-65/);
  await page.click("#escNenhum");
  checa("CURB-65 sem critério: tela e linha dizem que nenhum está presente", /Nenhum critério presente/.test(await page.locator("#escRes").innerText()) && /nenhum critério presente/i.test(await page.locator("#escLinha").innerText()), await page.locator("#escRes").innerText());
  c = await abrirEscala(page, "killip", /Killip/);
  await c.locator("button.op").nth(2).click();
  checa("Killip: linha sem redundância", (await page.locator("#escLinha").innerText()).trim() === "Killip III", await page.locator("#escLinha").innerText());
  /* Busca por problema clínico */
  const b = await page.evaluate(() => { const f = q => { document.getElementById("busca").value = q; render(); return [].slice.call(document.querySelectorAll("#rol .it .nm")).map(x => x.textContent).join(" | "); };
    const r = { sepse: f("sepse"), sca: f("sca"), clearance: f("clearance"), hda: f("hda"), amig: f("amigdalite"), embolia: f("embolia"), fa: f("fa") }; f(""); return r; });
  checa("busca das escalas por problema clínico", /qSOFA/.test(b.sepse) && /HEART/.test(b.sca) && !/Glasgow|NIH/.test(b.sca) && /Cockcroft/.test(b.clearance) && /Blatchford/.test(b.hda) && /McIsaac/.test(b.amig) && /Wells/.test(b.embolia) && /CHA/.test(b.fa), JSON.stringify(b));
  /* Medicamentos */
  const m = await page.evaluate(() => { const it = n => ADULTO.filter(x => x.nome === n)[0]; return { fen: it("Fenitoína — manutenção").obs, ipra: it("Ipratrópio (alta)").obs, panto: linhasPS(it("Pantoprazol injetável"), 70).join(" | "), salb: it("Salbutamol spray (alta)").rx.opc.map(o => o[0]).join(" | ") }; });
  checa("fenitoína de manutenção traz as contraindicações da via IV", /Adams-Stokes/.test(m.fen) && /bradicardia sinusal/i.test(m.fen) && /necrose/i.test(m.fen), m.fen);
  checa("ipratrópio: hipersensibilidade à atropina; pantoprazol: duração nas linhas; salbutamol de horário rotulado como DPOC", /atropina/i.test(m.ipra) && /POR 72 H/.test(m.panto) && /POR 3 DIAS/.test(m.panto) && /DPOC/.test(m.salb), JSON.stringify(m));
  checa("revisão da entrega 2 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Entrega 3: nome e ícone. */
async function testeNomeIcone(browser) {
  const fs = require("fs");
  const { page, erros } = await abrir(browser, 1366);
  const d = await page.evaluate(() => { const l = document.querySelector('link[rel="icon"]'), a = document.querySelector('link[rel="apple-touch-icon"]'), h = document.querySelector("header h1");
    return { titulo: document.title, h1: h.textContent, svg: !!h.querySelector("svg"), nomeVisivel: h.querySelector(".nomeApp").getBoundingClientRect().width, icone: l ? l.getAttribute("href").slice(0, 25) : "", gota: l ? /M32 8C32 8/.test(decodeURIComponent(l.getAttribute("href"))) : false,
      toque: a ? a.getAttribute("href") : "", app: (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content, antigo: /Doses — P/.test(document.documentElement.outerHTML) }; });
  checa("título e cabeçalho com o nome Dose e Conduta", d.titulo === "Dose e Conduta" && /^Dose e Conduta/.test(d.h1.trim()) && d.svg && d.nomeVisivel > 80 && !d.antigo && d.app === "Dose e Conduta", JSON.stringify(d));
  checa("ícone da aba embutido na página (a gota), sem depender de rede", d.icone === "data:image/svg+xml,%3Csvg" && d.gota, d.icone);
  const arq = path.resolve(__dirname, "..", d.toque || "x");
  const png = fs.existsSync(arq) ? fs.readFileSync(arq) : Buffer.alloc(0);
  checa("ícone de atalho em PNG de 180 × 180", d.toque === "icone-180.png" && png.length > 500 && png.slice(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 180 && png.readUInt32BE(20) === 180, d.toque + " " + png.length);
  await page.close();
  const p2 = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await p2.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  const e = await p2.evaluate(() => ({ busca: document.getElementById("busca").getBoundingClientRect().width, icone: document.querySelector("header h1 svg").getBoundingClientRect().width, larg: document.documentElement.scrollWidth, topo: document.querySelector(".topo").getBoundingClientRect().height }));
  checa("em 1024 px o nome encolhe para o ícone e a busca da Pediatria segue com 200 px ou mais, numa linha só", e.busca >= 200 && e.icone >= 20 && e.larg <= 1024 && e.topo < 60, JSON.stringify(e));
  await p2.close();
  checa("nome e ícone sem erro de JavaScript", erros.length === 0, erros.join(" | "));
}

/* ---------- Correções críticas da revisão de 14/12/2026 ---------- */
async function testeCriticos(browser) {
  /* 1. Infusão: a linha de conduta acompanha a dose digitada */
  let { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu"); await page.fill("#peso", "70");
  await page.fill("#busca", "noradrenalina"); await page.waitForTimeout(250);
  let c = await item(page, /Noradrenalina/);
  const vazaoDe = t => { const m = /A ([\d.,]+) ML\/H/.exec(t); return m ? m[1] : null; };
  const visor = async () => ((await page.locator("#det .res.inf .line").last().locator(".v").innerText()).match(/[\d.,]+/) || [""])[0];
  const linhaInf = async () => (await page.locator("#det .pslinha").innerText());
  checa("infusão sem dose digitada: a linha de conduta fica com a vazão em branco", /___ ML\/H/.test(await linhaInf()), await linhaInf());
  await page.locator("#det input.dose").fill("0,1");
  const v1 = await visor(), l1 = await linhaInf();
  checa("infusão: no primeiro preenchimento a linha de conduta já traz a vazão do visor", !!v1 && vazaoDe(l1) === v1 && /0,1 MCG\/KG\/MIN/.test(l1), v1 + " | " + l1);
  await page.locator("#rol .it").nth(1).click(); await item(page, /Noradrenalina/);
  await page.locator("#det input.dose").fill("0,2");
  const v2 = await visor(), l2 = await linhaInf();
  checa("infusão: mudar a dose depois de voltar ao item muda a linha de conduta", v2 !== v1 && vazaoDe(l2) === v2 && /0,2 MCG\/KG\/MIN/.test(l2), v2 + " | " + l2);
  await page.locator("#det .acoes2 button", { hasText: "+ Conduta" }).click();
  const cd = await page.evaluate(() => ficha.cd);
  checa("infusão: o que vai para a conduta é a vazão do visor", cd.indexOf(l2) >= 0 && cd.indexOf("___") < 0, cd);
  await page.locator("#det input.dose").fill("");
  checa("infusão: apagar a dose devolve a vazão em branco à linha", /___ ML\/H/.test(await linhaInf()), await linhaInf());
  /* Todas as infusões: linha e visor iguais logo depois de digitar a dose mínima */
  const dif = await page.evaluate(() => {
    const ruins = []; let n = 0;
    $("busca").value = ""; catAtual = "Todos";
    ADULTO.forEach(m0 => { for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      apSel[chave(m0)] = k; delete infSel[chaveInf(m0)];
      const m = efetivo(m0); if (!(m.inf && m.inf.ps)) continue;
      n++;
      const card = cartao(m0, 70, null, true), campo = card.querySelector("input.dose"), pv = card.querySelector(".pslinha"), sel = card.querySelector("select.ps");
      campo.value = fmt3(m.inf.min); campo.dispatchEvent(new Event("input"));
      const esperado = linhasPS(m, 70), ult = esperado[esperado.length - 1];
      const mostrado = sel ? sel.options[sel.options.length - 1].textContent : pv.textContent;
      if (/___/.test(ult) || mostrado !== ult) ruins.push(m0.nome + " ap" + k + ": " + mostrado + " ≠ " + ult);
      delete infSel[chaveInf(m0)];
    } apSel[chave(m0)] = 0; });
    return { n: n, ruins: ruins };
  });
  checa("todas as infusões com linha de conduta (" + dif.n + " preparos) atualizam a linha ao digitar a dose", dif.n >= 20 && dif.ruins.length === 0, dif.ruins.slice(0, 4).join(" || "));

  /* 2. Peso de criança bloqueia as linhas de conduta de adulto */
  await page.click("#modoPed"); await page.fill("#peso", "10"); await page.fill("#idade", "2");
  await page.click("#modoFicha");
  await page.fill("#f-busca-med", "adrenalina pcr"); await page.waitForTimeout(250);
  let r = await page.evaluate(() => ({ botoes: document.querySelectorAll("#f-res button").length, aviso: (document.querySelector("#f-res .alert.danger") || {}).textContent || "" }));
  checa("Ficha com 10 kg: a busca de medicamento não oferece dose de adulto", r.botoes === 0 && /abaixo de 30 kg/.test(r.aviso) && /Pediatria/.test(r.aviso), JSON.stringify(r));
  await page.fill("#f-busca-med", "dipirona"); await page.waitForTimeout(250);
  checa("Ficha com 10 kg: dipirona de adulto também fica bloqueada", await page.locator("#f-res button").count() === 0);
  await page.fill("#peso", "70"); await page.waitForTimeout(250);
  r = await page.evaluate(() => ({ botoes: document.querySelectorAll("#f-res button").length, aviso: (document.querySelector("#f-res .alert.danger") || {}).textContent || "" }));
  checa("Ficha com 70 kg e idade de 2 anos esquecida: as linhas voltam, com aviso da idade", r.botoes > 0 && /2 anos/.test(r.aviso), JSON.stringify(r));
  await page.click("#modoPed"); await page.fill("#idade", ""); await page.click("#modoFicha");
  await page.fill("#f-busca-med", "dipirona"); await page.waitForTimeout(250);
  r = await page.evaluate(() => ({ botoes: document.querySelectorAll("#f-res button").length, avisos: document.querySelectorAll("#f-res .alert.danger").length }));
  checa("Ficha com 70 kg e sem idade: busca normal, sem aviso", r.botoes > 0 && r.avisos === 0, JSON.stringify(r));
  await page.fill("#peso", ""); await page.waitForTimeout(250);
  checa("Ficha sem peso: as doses fixas continuam disponíveis", await page.locator("#f-res button").count() > 0);
  await page.click("#modoAdu"); await page.fill("#peso", "10");
  await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250);
  c = await item(page, /Adrenalina — PCR/);
  const antes = await page.evaluate(() => ficha.cd);
  r = { off: await c.locator(".acoes2 button", { hasText: "+ Conduta" }).isDisabled(), aviso: await c.locator(".acoes2 .tag.danger").count() };
  await c.locator(".acoes2 button", { hasText: "+ Conduta" }).click({ force: true });
  checa("Adulto com 10 kg: “+ Conduta” fica bloqueado, com aviso", r.off && r.aviso === 1 && (await page.evaluate(() => ficha.cd)) === antes, JSON.stringify(r));
  const cond = async () => page.locator("#det .acoes2 button", { hasText: "+ Conduta" }).isDisabled();
  await page.fill("#peso", "29,9"); const b299 = await cond();
  await page.fill("#peso", "30"); const b30 = await cond();
  checa("limite do bloqueio: 29,9 kg bloqueia e 30 kg libera", b299 && !b30, b299 + " " + b30);
  await page.fill("#peso", "70");
  checa("Adulto com 70 kg: “+ Conduta” segue liberado, sem aviso", !(await cond()) && await page.locator("#det .acoes2 .tag.danger").count() === 0);
  /* idade de criança esquecida no campo escondido: aviso, sem bloqueio */
  const avisoIdade = async (v, un) => { await page.click("#modoPed"); await page.fill("#idade", v); await page.selectOption("#idadeUn", un); await page.click("#modoAdu");
    await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250); await item(page, /Adrenalina — PCR/);
    return (await page.locator("#det .acoes2 .tag.danger").allInnerTexts()).join(" "); };
  const a115 = await avisoIdade("11,5", "a"), a12 = await avisoIdade("12", "a"), a100m = await avisoIdade("100", "m");
  checa("cartão de Adulto avisa a idade abaixo de 12 anos (11,5 anos e 100 meses) e não avisa com 12 anos", /11,5 anos/.test(a115) && a12 === "" && /Idade digitada/.test(a100m) && !(await cond()), a115 + " | " + a12 + " | " + a100m);
  await page.click("#modoPed"); await page.fill("#idade", ""); await page.selectOption("#idadeUn", "a"); await page.click("#modoAdu");
  /* receita de adulto com peso de criança */
  await page.fill("#peso", "10"); await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  c = await item(page, /^Dipirona oral/);
  r = { off: await c.locator(".acoes2 button", { hasText: "+ Receita" }).isDisabled(), aviso: await c.locator(".acoes2 .tag.danger").count() };
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click({ force: true });
  checa("Adulto com 10 kg: “+ Receita” fica bloqueado, com aviso", r.off && r.aviso >= 1 && await page.evaluate(() => contaSel()) === 0, JSON.stringify(r));
  await page.fill("#peso", "70"); await page.locator("#det .acoes2 button", { hasText: "+ Receita" }).click();
  await page.click("#modoPed"); await page.fill("#peso", "10");
  r = await page.evaluate(() => ({ cls: $("rxInfo").className, txt: $("rxInfo").textContent }));
  checa("receita de adulto já marcada e peso que vira de criança: aviso vermelho no painel", /danger/.test(r.cls) && /ADULTO/.test(r.txt) && /10 kg/.test(r.txt), JSON.stringify(r));
  await page.fill("#peso", "70");
  checa("com peso de adulto o aviso do painel some", await page.evaluate(() => $("rxInfo").className === "" && !/ATENÇÃO/.test($("rxInfo").textContent)));
  /* “Limpar” da Ficha é paciente novo: idade e escalas também saem */
  await page.fill("#idade", "2"); await page.evaluate(() => { escNada.curb65 = true; escSel.x = { 0: true }; });
  await page.click("#modoFicha"); page.once("dialog", d => d.accept()); await page.click("#limparRx");
  checa("“Limpar” da Ficha apaga também a idade escondida e as escalas", await page.evaluate(() => $("idade").value === "" && $("peso").value === "" && !Object.keys(escNada).length && !Object.keys(escSel).length));
  await page.close();

  /* 3. A receita não mistura Adulto e Pediatria */
  ({ page } = await abrir(browser, 1366));
  const perguntas = []; let aceitar = false;
  page.on("dialog", d => { perguntas.push(d.message()); if (aceitar) d.accept(); else d.dismiss(); });
  await page.click("#modoAdu");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  c = await item(page, /^Dipirona oral/);
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click();
  const chavesAdu = await page.evaluate(() => Object.keys(selecionados));
  await page.click("#modoPed"); await page.fill("#peso", "10"); await page.fill("#idade", "2");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  c = await item(page, /^Dipirona oral/);
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click();
  checa("marcar item pediátrico com receita de adulto pergunta antes", perguntas.length === 1 && /Adulto/.test(perguntas[0]) && /Pediatria/.test(perguntas[0]), perguntas.join(" | "));
  checa("cancelar a pergunta mantém a receita de adulto intacta", JSON.stringify(await page.evaluate(() => Object.keys(selecionados))) === JSON.stringify(chavesAdu));
  aceitar = true;
  await page.locator("#det .acoes2 button", { hasText: "+ Receita" }).click();
  r = await page.evaluate(() => ({ chaves: Object.keys(selecionados), rx: $("rxTexto").value, info: $("rxInfo").textContent }));
  checa("aceitar troca a receita para a de Pediatria, sem o item de adulto", chavesAdu.length === 1 && r.chaves.length === 1 && !/^A:/.test(r.chaves[0]) && /gotas/.test(r.rx) && !/1 g|comprimido/i.test(r.rx) && /10 kg, 2 anos/.test(r.info), JSON.stringify(r));
  const nPerg = perguntas.length;
  await page.fill("#busca", "ibuprofeno"); await page.waitForTimeout(250);
  c = await item(page, /Ibuprofeno/);
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click();
  checa("dois itens de Pediatria entram sem pergunta", perguntas.length === nPerg && await page.evaluate(() => Object.keys(selecionados).length) === 2);
  await page.click("#modoAdu"); await page.fill("#peso", "70");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  c = await item(page, /^Dipirona oral/);
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click();
  r = await page.evaluate(() => Object.keys(selecionados));
  checa("o caminho inverso (Pediatria para Adulto) também pergunta e troca", perguntas.length === nPerg + 1 && r.length === 1 && /^A:/.test(r[0]), JSON.stringify(r));
  const misto = await page.evaluate(() => { const ped = {}; MEDS.forEach(m => { ped[m.nome] = 1; }); TOPICOS.forEach(t => { ped[t[0]] = 1; });
    return ADULTO.filter(m => !ehChaveAdulto(chave(m))).length + Object.keys(ped).filter(ehChaveAdulto).length; });
  checa("nenhuma chave de receita confunde Adulto com Pediatria", misto === 0, String(misto));
  await page.close();

  /* 4. Trocar a apresentação de um item pediátrico já marcado pede confirmação */
  ({ page } = await abrir(browser, 1366));
  const perg4 = []; let aceitar4 = false;
  page.on("dialog", d => { perg4.push(d.message()); if (aceitar4) d.accept(); else d.dismiss(); });
  await page.fill("#peso", "12"); await page.fill("#idade", "2");
  await page.fill("#busca", "acebrofilina"); await page.waitForTimeout(250);
  c = await item(page, /Acebrofilina/);
  await c.locator("select").first().selectOption("1");
  checa("trocar a apresentação sem o item na receita não pergunta", perg4.length === 0 && await page.evaluate(() => apSel["Acebrofilina"]) === 1);
  await page.locator("#det select").first().selectOption("0");
  await page.locator("#det .acoes2 button", { hasText: "+ Receita" }).click();
  const rx0 = await page.inputValue("#rxTexto");
  await page.locator("#det select").first().selectOption("1");
  r = await page.evaluate(() => ({ ap: apSel["Acebrofilina"] || 0, rx: $("rxTexto").value, sel: document.querySelector("#det select").value }));
  checa("item na receita: trocar a apresentação pergunta e, ao cancelar, nada muda", perg4.length === 1 && /já está na receita/.test(perg4[0]) && /adulto/i.test(perg4[0]) && r.ap === 0 && r.rx === rx0 && r.sel === "0" && /2,4 mL/.test(rx0), JSON.stringify(r) + perg4.join("|"));
  aceitar4 = true;
  await page.locator("#det select").first().selectOption("1");
  r = await page.evaluate(() => ({ ap: apSel["Acebrofilina"], rx: $("rxTexto").value }));
  checa("ao confirmar, a receita passa para a apresentação escolhida", r.ap === 1 && /xarope adulto/.test(r.rx) && /10 mL/.test(r.rx), JSON.stringify(r));
  await page.close();

  /* 5. Peso e idade inteiros à vista em qualquer largura de computador */
  for (const larg of [320, 360, 390]) {
    const p = await browser.newPage({ viewport: { width: larg, height: 800 } });
    await p.goto("file://" + path.resolve(__dirname, "..", "index.html"));
    await p.fill("#peso", "100,5"); await p.fill("#idade", "11,5"); await p.selectOption("#idadeUn", "m");
    const d = await p.evaluate(() => ({ peso: [$("peso").clientWidth, $("peso").scrollWidth], idade: [$("idade").clientWidth, $("idade").scrollWidth], larg: document.documentElement.scrollWidth }));
    checa("celular de " + larg + " px: peso e idade cabem inteiros, sem rolagem lateral", d.peso[1] <= d.peso[0] && d.idade[0] > 0 && d.idade[1] <= d.idade[0] && d.larg <= larg, JSON.stringify(d));
    await p.close();
  }
  for (const larg of [980, 1024, 1100, 1279, 1280, 1366, 1440, 1920]) {
    for (const modo of ["ped", "adu"]) {
      const p = await browser.newPage({ viewport: { width: larg, height: 800 } });
      await p.goto("file://" + path.resolve(__dirname, "..", "index.html"));
      if (modo === "adu") await p.click("#modoAdu");
      await p.fill("#peso", "100,5"); if (modo === "ped") { await p.fill("#idade", "11,5"); await p.selectOption("#idadeUn", "m"); }
      await p.evaluate(() => { addConduta("X"); addConduta("Y"); });   // a aba passa a "Ficha (3)", o rótulo mais largo
      const d = await p.evaluate(() => { const pe = $("peso"), id = $("idade"), vis = e => e.getBoundingClientRect().width > 0;
        return { peso: [pe.clientWidth, pe.scrollWidth], idade: vis(id) ? [id.clientWidth, id.scrollWidth] : null, un: vis($("idadeUn")) ? [$("idadeUn").clientWidth, $("idadeUn").scrollWidth] : null,
          busca: Math.round($("busca").getBoundingClientRect().width), topo: Math.round(document.querySelector(".topo").getBoundingClientRect().height), larg: document.documentElement.scrollWidth }; });
      const cabe = x => !x || (x[0] > 0 && x[1] <= x[0]);
      checa(larg + " px, " + modo + ": peso e idade cabem inteiros, busca utilizável, uma linha só, sem rolagem lateral",
        cabe(d.peso) && cabe(d.idade) && cabe(d.un) && (modo === "adu" || d.idade) && d.busca >= 150 && d.topo < 50 && d.larg <= larg, JSON.stringify(d));
      await p.close();
    }
  }

  /* 6. Escala só de caixas não gera resultado sem resposta */
  ({ page } = await abrir(browser, 1366));
  await page.click("#modoEsc");
  const esc = await page.evaluate(() => {
    const alvo = ESCALAS.filter(escSoCaixas), ruins = [];
    alvo.forEach(e => {
      delete escSel[e.id]; delete escNada[e.id];
      const a = escResultado(e); if (a.ok || !a.confirmar) ruins.push(e.sigla + ": resultado sem resposta");
      escNada[e.id] = true;
      const b = escResultado(e); if (!b.ok || !/nenhum critério presente/i.test(b.linha)) ruins.push(e.sigla + ": confirmado não gera linha");
      delete escNada[e.id];
    });
    const outras = ESCALAS.filter(e => !escSoCaixas(e)).filter(e => { delete escSel[e.id]; const x = escResultado(e); return x.ok && x.vazio; }).map(e => e.sigla);
    return { n: alvo.length, ruins: ruins, outras: outras };
  });
  checa("as " + esc.n + " escalas só de caixas pedem confirmação antes de dar resultado vazio", esc.n >= 15 && esc.ruins.length === 0 && esc.outras.length === 0, esc.ruins.concat(esc.outras).join(" || "));
  c = await abrirEscala(page, "curb", /CURB-65/);
  r = { off: await page.locator("#escFicha").isDisabled(), offCopiar: await page.locator("#escCopiar").isDisabled(), txt: await page.locator("#escRes").innerText(), linha: await page.locator("#escLinha").innerText() };
  checa("CURB-65 recém-aberto: sem resultado, sem linha e com os botões de envio desligados", r.off && r.offCopiar && /Marque os critérios/.test(r.txt) && r.linha.trim() === "", JSON.stringify(r));
  await page.click("#escNenhum");
  r = { off: await page.locator("#escFicha").isDisabled(), linha: await page.locator("#escLinha").innerText(), on: await page.getAttribute("#escNenhum", "aria-pressed") };
  checa("CURB-65 com “Nenhum critério presente”: resultado 0 liberado", !r.off && /^CURB-65 0/.test(r.linha) && /nenhum critério presente/.test(r.linha) && r.on === "true", JSON.stringify(r));
  await c.locator("label.ck").nth(0).click();
  r = { linha: await page.locator("#escLinha").innerText(), on: await page.getAttribute("#escNenhum", "aria-pressed") };
  checa("marcar um critério desfaz a confirmação de nenhum", /^CURB-65 1/.test(r.linha) && !/nenhum critério/.test(r.linha) && r.on === "false", JSON.stringify(r));
  r = { off: await page.locator("#escNenhum").isDisabled() }; await page.locator("#escNenhum").click({ force: true });
  checa("com critério marcado, “Nenhum critério presente” fica desligado e não apaga as marcas", r.off && /^CURB-65 1/.test(await page.locator("#escLinha").innerText()));
  await c.locator("label.ck").nth(0).click();
  checa("desmarcar tudo volta a pedir a confirmação", await page.locator("#escFicha").isDisabled() && /Marque os critérios/.test(await page.locator("#escRes").innerText()));
  await page.click("#escNenhum"); await page.click("#escLimpar");
  checa("“Limpar escala” desfaz a confirmação", await page.locator("#escFicha").isDisabled() && await page.evaluate(() => Object.keys(escNada).length === 0));
  await abrirEscala(page, "curb", /CURB-65/); await page.click("#escNenhum");
  page.once("dialog", d => d.accept()); await page.click("#novoPac"); await page.click("#modoEsc");
  await abrirEscala(page, "curb", /CURB-65/);
  checa("“Novo paciente” desfaz a confirmação de nenhum critério", await page.locator("#escFicha").isDisabled() && await page.evaluate(() => Object.keys(escNada).length === 0));
  await abrirEscala(page, "glasgow", /Glasgow/);
  checa("escala de opções não ganha o botão de nenhum critério", await page.locator("#escNenhum").count() === 0);
  checa("correções críticas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Erros altos e médios da revisão de 14/12/2026 ---------- */
/* Entradas: peso e idade só aceitam número; fora da faixa não calcula */
async function testeEntradas(browser) {
  const { page, erros } = await abrir(browser, 1366);
  const le = async (campo, txt) => { await page.fill("#" + campo, txt); return page.evaluate(() => { const e = lerEntradas(); return { w: e.w, i: e.i, alertas: $("alertas").textContent }; }); };
  const ruins = [];
  for (const t of ["8o", "8 0", "4,,5", "1e2", "1.000", "12,", "-5", "abc"]) { const r = await le("peso", t); if (r.w !== null || !/Peso inválido/.test(r.alertas)) ruins.push(t + "→" + r.w); }
  checa("peso com letra, espaço, vírgula dobrada, notação científica ou milhar não vira número e avisa", ruins.length === 0, ruins.join(" | "));
  const bons = [];
  for (const [t, v] of [["12,5", 12.5], ["12.5", 12.5], [" 70 ", 70], ["3,25", 3.25], ["100", 100]]) { const r = await le("peso", t); if (r.w !== v || /Peso inválido/.test(r.alertas)) bons.push(t + "→" + r.w); }
  checa("peso com vírgula ou ponto decimal continua aceito", bons.length === 0, bons.join(" | "));
  await page.fill("#peso", "10");
  let r = await le("idade", "0");
  checa("idade 0 é lida como zero e dispara o alerta", r.i === 0 && /Idade 0/.test(r.alertas), JSON.stringify(r));
  r = await le("idade", "2x");
  checa("idade com letra não vira número e avisa", r.i === null && /Idade inválida/.test(r.alertas), JSON.stringify(r));
  r = await le("idade", "2");
  checa("idade 2 anos = 24 meses, sem aviso de idade", r.i === 24 && !/Idade inválida|Idade 0/.test(r.alertas), JSON.stringify(r));
  /* fora da faixa: sem cálculo e sem receita calculada */
  await page.fill("#idade", "");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  let c = await item(page, /^Dipirona oral/);
  await c.locator(".acoes2 button", { hasText: "+ Receita" }).click();
  const fora = async w => { await page.fill("#peso", w); return page.evaluate(() => ({ card: document.querySelector("#det .card.med").innerText, rx: $("rxTexto").value, info: $("rxInfo").textContent, cls: $("rxInfo").className })); };
  for (const w of ["2,5", "200"]) {
    r = await fora(w);
    checa("Pediatria com " + w + " kg: cartão sem dose calculada e receita sem gotas", !/Volume|Gotas\n/.test(r.card) && !/\d+ gotas/.test(r.rx) && /danger/.test(r.cls) && /fora da faixa/i.test(r.info), JSON.stringify(r).slice(0, 300));
  }
  r = await fora("2,5");
  checa("peso fora da faixa: etiqueta no cartão, marcador próprio na receita e sem “Calculada para”", /fora da faixa \(3 a 150 kg\)/.test((await page.locator("#det .tag.danger").allInnerTexts()).join(" ")) && /\[peso fora da faixa: dose não calculada\]/.test(r.rx) && !/Calculada para/.test(r.info) && !/informe o peso/.test(r.rx), JSON.stringify(r).slice(0, 400));
  const lim = [];
  for (const [w, ok] of [["3", true], ["2,99", false], ["150", true], ["150,01", false]]) { const x = await fora(w); if (/Volume/.test(x.card) !== ok) lim.push(w); }
  checa("limites da Pediatria: 3 e 150 kg calculam; 2,99 e 150,01 não", lim.length === 0, lim.join(" "));
  r = await fora("10");
  checa("Pediatria com 10 kg: cálculo e receita voltam", /Volume/.test(r.card) && /\d+ gotas/.test(r.rx) && !/danger/.test(r.cls), JSON.stringify(r).slice(0, 300));
  /* peso mínimo da dipirona */
  r = await fora("4,5");
  r.tag = await page.locator("#det .tag.danger").allInnerTexts(); r.rs = await page.locator("#rol .it.on .rs").innerText();
  checa("dipirona oral com 4,5 kg: aviso de peso mínimo no cartão, na lista e na receita", /peso mínimo/i.test(r.tag.join(" ")) && /peso mínimo/i.test(r.rs) && /ATENÇÃO: abaixo do peso mínimo \(5 kg\)/.test(r.rx), JSON.stringify(r).slice(0, 400));
  r = await fora("5");
  checa("dipirona oral com 5 kg: sem aviso de peso mínimo", !/peso mínimo/i.test((await page.locator("#det .tag").allInnerTexts()).join(" ")) && !/peso mínimo/.test(r.rx));
  await page.fill("#peso", "4,5"); await item(page, /^Dipirona injetável/);
  checa("dipirona injetável com 4,5 kg: mesmo aviso de peso mínimo", /peso mínimo/i.test((await page.locator("#det .tag.danger").allInnerTexts()).join(" ")) && /SÓ IM/.test((await page.locator("#det .tag.danger").allInnerTexts()).join(" ")));
  await page.fill("#peso", "10"); await page.fill("#idade", "200");
  checa("idade de 200 anos na Pediatria avisa", /acima de 18 anos/.test(await page.locator("#alertas").innerText()));
  await page.fill("#idade", "0"); await page.selectOption("#idadeUn", "m");
  checa("idade 0 meses não manda informar em meses", /Idade 0/.test(await page.locator("#alertas").innerText()) && !/informe a idade em meses/.test(await page.locator("#alertas").innerText()));
  await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "");
  /* a receita pediátrica continua valendo com a aba Adulto aberta */
  await page.click("#modoAdu");
  r = await page.evaluate(() => ({ rx: $("rxTexto").value, cls: $("rxInfo").className, info: $("rxInfo").textContent }));
  checa("receita pediátrica de 10 kg continua calculada ao abrir a aba Adulto", /\d+ gotas/.test(r.rx) && !/fora da faixa/.test(r.info), JSON.stringify(r));
  await page.click("#modoPed");
  const inj = await page.evaluate(() => { const m = MEDS.filter(x => x.nome === "Dipirona injetável")[0]; return [8, 8.9, 9, 5].map(w => { const f = faixaDose(m, w, 12); return [w, f.b, Math.round(f.b / m.conc * 100) / 100]; }); });
  checa("dipirona injetável de 5 a 8 kg: no máximo 100 mg (0,2 mL), como na bula; 9 kg segue a faixa seguinte", inj[0][1] === 100 && inj[0][2] === 0.2 && inj[1][1] === 100 && inj[2][1] === 225 && inj[3][1] === 100, JSON.stringify(inj));
  /* adulto fora da faixa */
  await page.click("#modoAdu"); await page.fill("#peso", "5");
  await page.fill("#busca", "alteplase"); await page.waitForTimeout(250);
  c = await item(page, /Alteplase — TEP/);
  r = await c.innerText();
  checa("Adulto com 5 kg: alteplase no TEP não mostra dose negativa nem cálculo", !/[−-]\d/.test(r.replace(/\d[–-]\d/g, "")) && !/Restante em 2 h/.test(r) && /fora da faixa/i.test(r), r.slice(0, 400));
  await page.fill("#peso", "70");
  checa("Adulto com 70 kg: alteplase no TEP calcula 100 mg", /Restante em 2 h/.test(await page.locator("#det .card.med").innerText()));
  checa("entradas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Infusões: teto por hora na linha e dose guardada por preparo */
async function testeInfusoesTeto(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  const r = await page.evaluate(() => {
    const m0 = ADULTO.filter(x => x.nome === "Heparina não fracionada")[0], k = chave(m0);
    apSel[k] = 0; const m = efetivo(m0);
    const linha = w => { infSel[chaveInf(m)] = "12"; const ls = linhasPS(m, w); return ls[ls.length - 1]; };
    const out = { l100: linha(100), l70: linha(70), l83: linha(83.3) };
    delete infSel[chaveInf(m)]; return out;
  });
  checa("heparina na SCA com 100 kg: a linha diz o teto e a dose efetiva, não 12 U/kg/h", /A 10 ML\/H/.test(r.l100) && /TETO DE 1\.000 U\/H/.test(r.l100) && /10 U\/KG\/H/.test(r.l100) && !/\(12 U\/KG\/H\)/.test(r.l100), r.l100);
  checa("heparina na SCA com 70 kg: abaixo do teto, a linha segue com 12 U/kg/h", /A 8,4 ML\/H \(12 U\/KG\/H\)/.test(r.l70) && !/TETO/.test(r.l70), r.l70);
  checa("heparina na SCA com 83,3 kg (999,6 U/h): ainda sem teto", /A 10 ML\/H \(12 U\/KG\/H\)/.test(r.l83) && !/TETO/.test(r.l83), r.l83);
  const fixa = await page.evaluate(() => { const m0 = ADULTO.filter(x => x.nome === "Heparina não fracionada")[0]; apSel[chave(m0)] = 0; const m = efetivo(m0); delete infSel[chaveInf(m)]; const a = linhasPS(m, 70); infSel[chaveInf(m)] = ""; const b = linhasPS(m, 70); delete infSel[chaveInf(m)];
    const n0 = ADULTO.filter(x => x.nome === "Noradrenalina")[0], n = efetivo(n0); delete infSel[chaveInf(n)]; return [a[a.length - 1], b[b.length - 1], linhasPS(n, 70).pop()]; });
  checa("infusão de dose única (heparina) já vem com a dose; apagada, volta ao branco; noradrenalina continua exigindo a dose", /8,4 ML\/H \(12 U\/KG\/H\)/.test(fixa[0]) && /___ ML\/H/.test(fixa[1]) && /___ ML\/H/.test(fixa[2]), JSON.stringify(fixa));
  await page.fill("#peso", "70"); await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250);
  await item(page, /Adrenalina — infusão/);
  await page.locator("#det select").first().selectOption("1");
  await page.locator("#det input.dose").fill("5");
  const l1 = await page.locator("#det .pslinha").innerText();
  await page.locator("#det select").first().selectOption("0");
  const d = { campo: await page.locator("#det input.dose").inputValue(), linha: await page.locator("#det .pslinha").innerText(), visor: await page.locator("#det .res.inf .line").last().locator(".v").innerText() };
  checa("adrenalina em infusão: trocar o preparo não carrega a dose digitada no outro", /5 MCG\/MIN/.test(l1) && d.campo === "" && /___ ML\/H/.test(d.linha) && !/350/.test(d.visor), JSON.stringify(d) + l1);
  await page.locator("#det input.dose").fill("0,1");
  await page.locator("#det select").first().selectOption("1");
  checa("ao voltar ao preparo anterior, a dose dele continua lá e a do outro não veio junto", await page.locator("#det input.dose").inputValue() === "5" && /5 MCG\/MIN/.test(await page.locator("#det .pslinha").innerText()));
  const lixo = [];
  for (const t of ["5,", "0,5mcg", "1e1", "2 0", "3,,5"]) { await page.locator("#det input.dose").fill(t); const v = (await page.locator("#det .res.inf .line").last().locator(".v").innerText()).trim(); if (v !== "—" || !/___ ML\/H/.test(await page.locator("#det .pslinha").innerText())) lixo.push(t + "→" + v); }
  await page.locator("#det input.dose").fill(",5"); const meia = (await page.locator("#det .res.inf .line").last().locator(".v").innerText()).trim();
  checa("dose de infusão mal digitada não vira número; “,5” vale 0,5", lixo.length === 0 && /^3,8 mL\/h/.test(meia), lixo.join(" | ") + " " + meia);
  checa("infusões com teto sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Escalas: NIHSS no coma, HEART com troponina, creatinina como digitada, Parkland sem tempo */
async function testeEscalasCoerencia(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoEsc");
  let c = await abrirEscala(page, "nihss", /NIH/);
  await c.locator(".escItem", { hasText: "1a." }).locator("button.op").nth(3).click();
  let r = { zero: await page.locator(".escAcoes button", { hasText: "Demais itens = 0" }).count(), coma: await page.locator("#escComa").count() };
  checa("NIHSS com 1a = 3: some o botão de zerar os demais e aparece o de coma", r.zero === 0 && r.coma === 1, JSON.stringify(r));
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "nihss")[0]; e.itens.forEach((it, k) => { if (k > 0) escSel.nihss[k] = 0; }); return escResultado(e); });
  checa("NIHSS com coma e os demais itens em zero não dá resultado “leve”", !r.ok && /coma/i.test(r.aviso || ""), JSON.stringify(r));
  await page.evaluate(() => { escSel.nihss = { 0: 3 }; render(); });
  await page.click("#escComa");
  r = await page.evaluate(() => ({ s: escSel.nihss, res: escResultado(ESCALAS.filter(x => x.id === "nihss")[0]) }));
  checa("botão de coma pontua os itens obrigatórios e deixa só olhar e campos visuais para o exame", r.s[1] === 2 && r.s[2] === 2 && r.s[5] === 3 && [6, 7, 8, 9].every(k => r.s[k] === 4) && r.s[10] === 0 && r.s[11] === 2 && r.s[12] === 3 && r.s[13] === 2 && r.s[14] === 2 && r.s[3] == null && r.s[4] == null && !r.res.ok && r.res.falta === 2, JSON.stringify(r));
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "nihss")[0]; escSel.nihss[3] = 0; escSel.nihss[4] = 0; return escResultado(e); });
  checa("NIHSS no coma com olhar e campos normais: 3 + 2 + 2 + 3 + 16 + 2 + 3 + 2 + 2 = 35, grave", r.ok && r.tot === 35 && /grave/.test(r.curta), JSON.stringify(r));
  /* o caminho que a revisão achou: zerar tudo, depois marcar o coma e clicar no botão */
  await page.evaluate(() => { delete escSel.nihss; render(); });
  await page.locator(".escAcoes button", { hasText: "Demais itens = 0" }).click();
  await page.locator("#det .escItem", { hasText: "1a." }).locator("button.op").nth(3).click();
  const antesBotao = await page.evaluate(() => escResultado(ESCALAS.filter(x => x.id === "nihss")[0]));
  await page.click("#escComa");
  r = await page.evaluate(() => escResultado(ESCALAS.filter(x => x.id === "nihss")[0]));
  checa("NIHSS zerado e depois marcado como coma: bloqueado até o botão, que leva a 35 e não a “moderado”", !antesBotao.ok && /coma/i.test(antesBotao.aviso || "") && r.ok && r.tot === 35, JSON.stringify([antesBotao, r]));
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "nihss")[0], base = Object.assign({}, escSel.nihss), ruins = [];
    [[1, 0], [2, 1], [11, 0], [12, 2], [6, 0], [7, 3], [8, 2], [9, 1]].forEach(x => { escSel.nihss = Object.assign({}, base); escSel.nihss[x[0]] = x[1]; if (escResultado(e).ok) ruins.push(x.join("=")); });
    escSel.nihss = Object.assign({}, base); escSel.nihss[6] = 5; const nt = escResultado(e); escSel.nihss = base; return { ruins: ruins, nt: nt.ok }; });
  checa("NIHSS no coma: cada item obrigatório fora do valor bloqueia sozinho (1b, 1c, 8, 9 e os quatro membros); membro não testável é aceito", r.ruins.length === 0 && r.nt, JSON.stringify(r));
  r = await page.evaluate(() => { escSel.nihss = { 0: 2 }; render(); return { zero: [].filter.call(document.querySelectorAll(".escAcoes button"), b => /Demais itens = 0/.test(b.textContent)).length, coma: !!$("escComa") }; });
  checa("NIHSS com 1a = 2: o botão de zerar os demais continua disponível", r.zero === 1 && !r.coma, JSON.stringify(r));
  /* HEART */
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "heart")[0];
    escSel.heart = { 0: 1, 1: 0, 2: 0, 3: 0, 4: 2 }; const alta = escResultado(e);
    escSel.heart = { 0: 0, 1: 0, 2: 1, 3: 1, 4: 1 }; const lim = escResultado(e);
    escSel.heart = { 0: 1, 1: 0, 2: 1, 3: 1, 4: 0 }; const neg = escResultado(e);
    escSel.heart = { 0: 2, 1: 2, 2: 2, 3: 0, 4: 2 }; const alto = escResultado(e);
    delete escSel.heart; return { alta: alta, lim: lim, neg: neg, alto: alto }; });
  checa("HEART 3 com troponina 2: não é baixo risco nem alta precoce", r.alta.tot === 3 && !/Apoia conduta conservadora/.test(r.alta.txt) && /não cabe alta precoce/.test(r.alta.txt) && /troponina/i.test(r.alta.curta) && /TROPONINA ELEVADA|troponina elevada/.test(r.alta.linha) && !/— baixo risco$/.test(r.alta.linha), JSON.stringify(r.alta));
  checa("HEART 3 com troponina 1: mesmo aviso", r.lim.tot === 3 && !/Apoia conduta conservadora/.test(r.lim.txt) && /troponina/i.test(r.lim.curta), JSON.stringify(r.lim));
  checa("HEART 3 com troponina normal: baixo risco, como antes", r.neg.tot === 3 && r.neg.curta === "baixo risco" && /alta precoce/.test(r.neg.txt), JSON.stringify(r.neg));
  checa("HEART 8: alto risco, sem mudança", r.alto.tot === 8 && r.alto.curta === "alto risco", JSON.stringify(r.alto));
  /* creatinina como digitada */
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "cockcroft_gault")[0], k = ESCALAS.filter(x => x.id === "ckd_epi_2021")[0];
    const cg = cr => { escSel.cockcroft_gault = { 0: "60", 1: "70", 2: cr, 3: 0 }; return escResultado(e).linha; };
    const ck = cr => { escSel.ckd_epi_2021 = { 0: "60", 1: cr, 2: 0 }; return escResultado(k).linha; };
    const out = [cg("1,44"), cg("1,40"), cg("1.44"), cg("2"), ck("1,44"), ck("0,85")]; delete escSel.cockcroft_gault; delete escSel.ckd_epi_2021; return out; });
  checa("Cockcroft-Gault e CKD-EPI mostram a creatinina como foi digitada", /Cr 1,44 mg/.test(r[0]) && /Cr 1,40 mg/.test(r[1]) && /Cr 1,44 mg/.test(r[2]) && /Cr 2 mg/.test(r[3]) && /Cr 1,44 mg/.test(r[4]) && /Cr 0,85 mg/.test(r[5]), JSON.stringify(r));
  /* Parkland */
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "parkland")[0];
    const f = (h, inf) => { escSel.parkland = { 0: "70", 1: "30", 4: 0 }; if (h != null) escSel.parkland[2] = h; if (inf != null) escSel.parkland[3] = inf; const x = escResultado(e); return x.ok ? x.linha : null; };
    const out = { nada: f(null, null), soVol: f(null, "1000"), zero: f("0", "1000"), duas: f("2", null) }; delete escSel.parkland; return out; });
  checa("Parkland sem o tempo: a vazão vem marcada como válida só se começar na hora da queimadura", /525 mL\/h se iniciado na hora da queimadura/.test(r.nada), r.nada);
  checa("Parkland com volume já feito e sem o tempo: a linha não traz vazão das primeiras 8 h", r.soVol && !/primeiras 8 h \(\d/.test(r.soVol) && /informe o tempo/i.test(r.soVol), r.soVol);
  checa("Parkland com tempo informado: vazão calculada como antes", /400 mL\/h/.test(r.zero) && /700 mL\/h nas 6 h/.test(r.duas), JSON.stringify([r.zero, r.duas]));
  checa("coerência das escalas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Doses: intervalo alternativo, comprimido sem folga, vancomicina, ceftriaxona, soro oral */
async function testeDosesMedias(browser) {
  const { page, erros } = await abrir(browser, 1366);
  let r = await page.evaluate(() => {
    const ped = n => MEDS.filter(x => x.nome === n)[0], ls = (n, w, i) => calcular(efetivo(ped(n)), w, i).linhas;
    const alt = (n, w) => { const l = ls(n, w, 60), g = k => (l.filter(x => k.test(x[0]))[0] || [])[1]; return { freq: g(/^Frequência/), dose: g(/^Dose$/), alt: g(/^Se /), rot: (l.filter(x => /^Se /.test(x[0]))[0] || [])[0], dia: g(/^Total/) }; };
    return { oxa: alt("Oxacilina", 20), cli: alt("Clindamicina", 20), pen: alt("Penicilina cristalina", 20), oxaTeto: alt("Oxacilina", 80), penTeto: alt("Penicilina cristalina", 150), diaRot: ls("Oxacilina", 20, 60).filter(x => /^Total/.test(x[0]))[0][0] };
  });
  checa("oxacilina 20 kg: 6/6 h com 500–1.000 mg e, se 4/4 h, 333–667 mg por dose", r.oxa.freq === "6/6 h" && /^500 – 1\.000 mg/.test(r.oxa.dose) && r.oxa.rot === "Se 4/4 h" && /^333 – 667 mg/.test(r.oxa.alt), JSON.stringify(r.oxa));
  checa("clindamicina 20 kg: 8/8 h e, se 6/6 h, 100–200 mg por dose", r.cli.freq === "8/8 h" && r.cli.rot === "Se 6/6 h" && /^100 – 200 mg/.test(r.cli.alt), JSON.stringify(r.cli));
  checa("penicilina cristalina 20 kg: se 4/4 h, um sexto da dose diária", r.pen.freq === "6/6 h" && r.pen.rot === "Se 4/4 h" && /^333\.333 – 833\.333 UI/.test(r.pen.alt), JSON.stringify(r.pen));
  checa("oxacilina 80 kg: o teto de 2.000 mg por dose vale também em 4/4 h (sem o teto seriam 2.667 mg)", /^1\.333 – 2\.000 mg por dose/.test(r.oxaTeto.alt), JSON.stringify(r.oxaTeto));
  checa("penicilina cristalina 150 kg: o teto diário de 24 milhões vale em 4/4 h (4 milhões por dose)", /^2\.500\.000 – 4\.000\.000 UI por dose/.test(r.penTeto.alt), JSON.stringify(r.penTeto));
  checa("com intervalo alternativo, o total diário diz a que intervalo se refere", r.diaRot === "Total/dia (6/6 h)", r.diaRot);
  r = await page.evaluate(() => { const m0 = MEDS.filter(x => x.nome === "Hidroxizina")[0]; apSel["Hidroxizina"] = 1; const m = efetivo(m0);
    const out = { k35: itemReceita(m, 35, 120).texto, k38: itemReceita(m, 37.5, 120).texto, c35: calcular(m, 35, 120).linhas.filter(l => l[0] === "Unidades")[0][1] }; apSel["Hidroxizina"] = 0; return out; });
  checa("hidroxizina 35 kg: o comprimido de 25 mg de 8/8 h passaria de 2 mg/kg/dia e não é oferecido", /não se ajusta/.test(r.k35) && /não se ajusta/.test(r.c35) && /Tomar 1 comprimido/.test(r.k38), JSON.stringify(r));
  r = await page.evaluate(() => { const m0 = MEDS.filter(x => x.nome === "Hidroxizina")[0]; apSel["Hidroxizina"] = 1; const m = efetivo(m0), ruins = [];
    for (let w = 12; w <= 60; w += 0.5) { const t = itemReceita(m, w, 120).texto, x = /Tomar (meio|\d+) comprimido/.exec(t); if (!x) continue;
      const dia = (x[1] === "meio" ? 0.5 : +x[1]) * 25 * 3; if (dia > Math.min(2 * w, 100) * 1.0001) ruins.push(w + " kg: " + dia + " mg/dia"); }
    apSel["Hidroxizina"] = 0; return ruins; });
  checa("hidroxizina em comprimido: de 12 a 60 kg a receita nunca passa de 2 mg/kg/dia nem de 100 mg/dia", r.length === 0, r.slice(0, 5).join(" | "));
  r = await page.evaluate(() => ({ ped: MEDS.filter(x => x.nome === "Fenobarbital — ataque")[0].obs }));
  checa("fenobarbital: o texto não promete 10–15 min junto com 1 mg/kg/min", !/Infundir em 10–15 min, a no máximo 1 mg\/kg\/min/.test(r.ped) && /20 min/.test(r.ped) && /60 mg\/min/.test(r.ped), r.ped);
  r = await page.evaluate(() => { const m = ADULTO.filter(x => x.nome === "Vancomicina")[0], ruins = []; let l40 = "";
    for (let w = 30; w <= 200; w += 0.5) { m.ps.forEach((f, k) => { const t = f(w), x = /Vancomicina ([\d.]+) mg \((?:ataque, )?([\d,]+) mg\/kg([^)]*)\)/.exec(t), tm = /EV em (\d+) min/.exec(t);
      if (!x) { ruins.push(w + ": " + t); return; }
      const d = +x[1].replace(/\./g, ""), pk = +x[2].replace(",", ".");
      const a = k ? 15 : 25, b = k ? 20 : 30, max = k ? 2000 : 3000;
      if (Math.abs(pk - d / w) > 0.11 || d > max || d % 250) ruins.push(w + " kg: " + t);
      if (d / w > b + 0.01) ruins.push(w + " kg acima da faixa: " + t);
      if ((d / w < a - 1e-9) !== /teto de|abaixo de/.test(x[3])) ruins.push(w + " kg sem explicar: " + t);
      if (d / w < a - 1e-9 && (d >= max) !== /teto de/.test(x[3])) ruins.push(w + " kg motivo trocado: " + t);
      if (!tm || +tm[1] < d / 10 - 0.01) ruins.push(w + " kg infusão rápida: " + t);
      if (!k && Math.ceil(a * w / 250) * 250 <= b * w && d < Math.min(Math.ceil(a * w / 250) * 250, max)) ruins.push(w + " kg ataque arredondado para baixo: " + t);
      if (k && d / w < 15 - 0.01 && d < 2000 && Math.ceil(15 * w / 250) * 250 <= 20 * w) ruins.push(w + " kg abaixo de 15: " + t);
      if (k && w === 40) l40 = t; }); }
    return { ruins: ruins, l40: l40 }; });
  checa("vancomicina: a linha mostra os mg/kg da dose realmente escrita (40 kg: 750 mg = 18,8 mg/kg)", r.ruins.length === 0 && /750 mg \(18,8 mg\/kg\)/.test(r.l40), r.ruins.slice(0, 4).join(" || ") + " " + r.l40);
  r = await page.evaluate(() => { const m = ADULTO.filter(x => x.nome === "Vancomicina")[0]; return [m.ps[1](35), m.ps[1](150), m.ps[0](130), m.ps[0](32)]; });
  checa("vancomicina fora da faixa diz o motivo: arredondamento (35 kg) ou teto por dose (150 kg; ataque em 130 kg)", /500 mg \(14,2 mg\/kg: abaixo de 15 mg\/kg pelo arredondamento/.test(r[0]) && /2\.000 mg \(13,3 mg\/kg: teto de 2\.000 mg por dose\)/.test(r[1]) && /3\.000 mg \(ataque, 23 mg\/kg: teto de 3\.000 mg por dose\)/.test(r[2]) && /750 mg \(ataque, 23,4 mg\/kg: abaixo de 25/.test(r[3]), JSON.stringify(r));
  r = await page.evaluate(() => MEDS.filter(x => x.nome === "Ceftriaxona — dose padrão")[0].aps.map(a => a.rot.slice(0, 3) + a.vias.join()).join(" "));
  checa("ceftriaxona IV/IM: cada frasco diz a via a que serve (o volume IV e o IM não se confundem)", r === "IV:IV IV:IV IM:IM IM:IM", r);
  await page.fill("#peso", "12");
  const sro = async (v, un) => { await page.fill("#idade", v); await page.selectOption("#idadeUn", un); await page.fill("#busca", "plano a"); await page.waitForTimeout(250); return (await page.locator("#rol .it .rs").first().innerText()); };
  const s2 = await sro("2", "a"), s6 = await sro("6", "m"), s11 = await sro("11", "a"), s105 = await sro("10,5", "a"), s1 = await sro("12", "m"), s11m = await sro("11", "m");
  checa("SRO Plano A: o resumo da lista segue a idade digitada", /100–200 mL/.test(s2) && !/< 1 ano/.test(s2) && /50–100 mL/.test(s6) && /quanto aceitar/.test(s11), [s2, s6, s11].join(" | "));
  checa("SRO Plano A nos limites: 11 meses 50–100; 12 meses e 10 anos e meio 100–200", /50–100 mL/.test(s11m) && /100–200 mL/.test(s1) && /100–200 mL/.test(s105), [s11m, s1, s105].join(" | "));
  await page.fill("#idade", ""); const s0 = await sro("", "a");
  checa("SRO Plano A sem idade: o resumo continua mostrando a faixa com o rótulo", /< 1 ano/.test(s0), s0);
  r = await page.evaluate(() => MEDS.filter(x => x.nome === "Plano C — desidratação grave")[0].obs);
  checa("Plano C: o texto avisa que o cartaz não fixa teto de volume", /não fixa teto/.test(r), r);
  checa("doses médias sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Receita editada à mão e detalhes da Ficha */
async function testeReceitaEditada(browser) {
  const { page, erros } = await abrir(browser, 1366);
  const pergs = []; page.on("dialog", d => { pergs.push(d.message()); d.accept(); });
  await page.fill("#peso", "10"); await page.fill("#idade", "2");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await (await item(page, /^Dipirona oral/)).locator(".acoes2 button", { hasText: "+ Receita" }).click();
  const gerado = await page.inputValue("#rxTexto");
  await page.fill("#rxTexto", gerado + "\nRETORNO EM 48 H");
  await page.fill("#busca", "ibuprofeno"); await page.waitForTimeout(250);
  await item(page, /Ibuprofeno/);
  await page.fill("#busca", ""); await page.waitForTimeout(250);
  checa("texto editado da receita sobrevive a buscar e abrir outro medicamento", /RETORNO EM 48 H/.test(await page.inputValue("#rxTexto")), await page.inputValue("#rxTexto"));
  await page.fill("#busca", "ibuprofeno"); await page.waitForTimeout(250);
  await (await item(page, /Ibuprofeno/)).locator(".acoes2 button", { hasText: "+ Receita" }).click();
  let t = await page.inputValue("#rxTexto");
  checa("marcar outro item refaz a receita (a edição sai, como avisado na tela)", /Ibuprofeno/.test(t) && !/RETORNO EM 48 H/.test(t), t);
  await page.fill("#rxTexto", t + "\nXYZ"); await page.fill("#peso", "11");
  checa("mudar o peso refaz a receita", !/XYZ/.test(await page.inputValue("#rxTexto")));
  /* texto fixo: mudar o peso ou a idade também refaz, mesmo sem mudar o texto gerado */
  await page.click("#novoPac");
  await page.fill("#peso", "10"); await page.fill("#idade", "2");
  await page.locator("#chips .chip", { hasText: "Tópicos" }).click();
  await page.locator("#det button", { hasText: "+ Receita" }).first().click();
  const fixo = await page.inputValue("#rxTexto");
  await page.fill("#rxTexto", fixo + "\n2) AMOXICILINA 4 ML 8/8 H"); await page.fill("#peso", "25");
  checa("receita de texto fixo: mudar o peso apaga a linha digitada para o paciente anterior", (await page.inputValue("#rxTexto")) === fixo, await page.inputValue("#rxTexto"));
  await page.fill("#rxTexto", fixo + "\nLINHA B"); await page.fill("#idade", "8");
  checa("receita de texto fixo: mudar a idade também refaz", (await page.inputValue("#rxTexto")) === fixo);
  /* ida e volta da Ficha: cada painel mostra o seu texto e a edição da receita volta */
  await page.fill("#rxTexto", fixo + "\nRETORNO SE PIORA");
  await page.click("#modoFicha"); await page.fill("#f-qd", "dor abdominal");
  const naFicha = await page.inputValue("#rxTexto");
  await page.fill("#rxTexto", naFicha + "\nNOTA DA FICHA");
  await page.click("#modoPed");
  const deVolta = await page.inputValue("#rxTexto");
  await page.click("#modoEsc"); await page.click("#modoFicha");
  const fichaDeNovo = await page.inputValue("#rxTexto");
  checa("ida e volta da Ficha: a receita não mostra texto da ficha e a edição dela volta", /QD: DOR ABDOMINAL/.test(naFicha) && !/USO /.test(naFicha) && deVolta === fixo + "\nRETORNO SE PIORA", JSON.stringify([naFicha, deVolta]));
  checa("a ficha editada também volta ao retornar à aba Ficha", /NOTA DA FICHA/.test(fichaDeNovo) && /QD: DOR ABDOMINAL/.test(fichaDeNovo), fichaDeNovo);
  await page.click("#modoPed"); await page.click("#limparRx");
  await page.fill("#rxTexto", "TEXTO SOLTO"); await page.click("#limparRx");
  checa("“Limpar” da receita apaga também texto digitado com a receita vazia", (await page.inputValue("#rxTexto")) === "");
  await page.fill("#rxTexto", "TEXTO SOLTO"); await page.click("#novoPac");
  checa("“Novo paciente” apaga texto digitado com a receita vazia", (await page.inputValue("#rxTexto")) === "");
  await page.fill("#peso", "10"); await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await (await item(page, /^Dipirona oral/)).locator(".acoes2 button", { hasText: "+ Receita" }).click();
  await page.fill("#busca", "ibuprofeno"); await page.waitForTimeout(250);
  await (await item(page, /Ibuprofeno/)).locator(".acoes2 button", { hasText: "+ Receita" }).click();
  /* Ficha */
  await page.click("#modoFicha");
  const bt = n => page.locator("#lista button.btn", { hasText: new RegExp("^" + n + "$") }).first();
  const avisos = () => page.locator("#lista button.btn", { hasText: "Já está na conduta" }).count();
  await bt("RAIO X").click(); const rot0 = await avisos();
  await bt("RAIO X").click(); const rot = await avisos();
  await bt("ECG").click();
  let r = await page.evaluate(() => itensConduta());
  checa("a mesma linha não entra duas vezes na conduta e o botão avisa só na repetição", r.filter(x => x === "RAIO X").length === 1 && r.indexOf("ECG") >= 0 && rot0 === 0 && rot === 1, JSON.stringify(r) + rot0 + rot);
  await page.waitForTimeout(1700);
  checa("o aviso some e o botão volta ao nome", await avisos() === 0 && await bt("RAIO X").count() === 1);
  await page.fill("#f-cd", (await page.inputValue("#f-cd")) + "\nhemograma"); await page.locator("#f-cd").dispatchEvent("input"); await bt("HEMOGRAMA").click();
  r = await page.evaluate(() => itensConduta());
  checa("a comparação de linha repetida ignora maiúsculas; repetir de propósito continua possível digitando", r.filter(x => /^hemograma$/i.test(x)).length === 1, JSON.stringify(r));
  await page.fill("#f-cd", (await page.inputValue("#f-cd")) + "\nECG"); await page.locator("#f-cd").dispatchEvent("input");
  checa("linha repetida digitada à mão é aceita (seriados)", (await page.evaluate(() => itensConduta())).filter(x => x === "ECG").length === 2);
  const cb = n => page.locator(".fcampo", { has: page.locator("#f-conc") }).locator("button.btn", { hasText: new RegExp("^" + n + "$") });
  await cb("ALTA").click(); await cb("INTERNAÇÃO").click();
  checa("ALTA e INTERNAÇÃO não ficam juntas: vale a última", await page.inputValue("#f-conc") === "INTERNAÇÃO", await page.inputValue("#f-conc"));
  await cb("TRANSFERÊNCIA").click(); await cb("OBSERVAÇÃO").click();
  checa("TRANSFERÊNCIA troca INTERNAÇÃO e aceita OBSERVAÇÃO junto", await page.inputValue("#f-conc") === "TRANSFERÊNCIA + OBSERVAÇÃO", await page.inputValue("#f-conc"));
  await cb("OBSERVAÇÃO").click();
  checa("clicar de novo no mesmo desfecho tira ele", await page.inputValue("#f-conc") === "TRANSFERÊNCIA", await page.inputValue("#f-conc"));
  await page.fill("#f-conc", "alta a pedido"); await cb("ALTA").click();
  checa("texto digitado à mão na conclusão é preservado", await page.inputValue("#f-conc") === "alta a pedido + ALTA", await page.inputValue("#f-conc"));
  await page.evaluate(() => { infSel["A:Noradrenalina|0"] = "0,3"; apSel["x"] = 1; });
  const antes = pergs.length;
  await page.click("#limparRx");
  checa("“Limpar” da Ficha com receita marcada pergunta antes e limpa tudo do paciente (receita, peso, doses digitadas)", pergs.length === antes + 1 && /receita/.test(pergs[antes]) && await page.evaluate(() => contaSel() === 0 && $("peso").value === "" && !Object.keys(infSel).length && !Object.keys(apSel).length && itensConduta().length === 1));
  await page.click("#limparRx");
  checa("“Limpar” da Ficha já vazia não pergunta de novo", pergs.length === antes + 1);
  await page.click("#modoAdu"); await page.fill("#peso", "70"); await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250);
  const c = await item(page, /Adrenalina — PCR/), bc = c.locator(".acoes2 .bloco").first().locator("button.btn").last();
  await bc.click(); await page.waitForTimeout(2200); await bc.click();
  r = { txt: await bc.innerText(), n: await page.evaluate(() => itensConduta().filter(x => /ADRENALINA 1 MG/.test(x)).length) };
  checa("“+ Conduta” repetido avisa que a linha já está lá e não duplica", /Já está na conduta/.test(r.txt) && r.n === 1, JSON.stringify(r));
  checa("receita editada e ficha sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Achados da segunda revisão independente das correções altas e médias */
async function testeRevisao2(browser) {
  const { page, erros } = await abrir(browser, 1366);
  const pergs = []; page.on("dialog", d => { pergs.push(d.message()); d.accept(); });
  /* NIHSS no coma: a convenção inteira é exigida, e NT no motor é lembrado como exceção */
  await page.click("#modoEsc"); await abrirEscala(page, "nihss", /NIH/);
  let r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "nihss")[0];
    escSel.nihss = { 0: 3, 1: 2, 2: 2, 3: 0, 4: 0, 5: 0, 6: 5, 7: 5, 8: 5, 9: 5, 10: 0, 11: 2, 12: 3, 13: 0, 14: 0 }; return escResultado(e); });
  checa("NIHSS com 1a = 3, face e fala normais e os quatro membros NT não dá “12, moderado”", !r.ok && /coma/i.test(r.aviso || ""), JSON.stringify(r));
  r = await page.evaluate(() => { const e = ESCALAS.filter(x => x.id === "nihss")[0], base = { 0: 3, 1: 2, 2: 2, 3: 0, 4: 0, 5: 3, 6: 4, 7: 4, 8: 4, 9: 4, 10: 0, 11: 2, 12: 3, 13: 2, 14: 2 }, ruins = [];
    [[5, 0], [5, 2], [10, 1], [10, 2], [13, 0], [13, 1], [14, 0], [14, 1]].forEach(x => { escSel.nihss = Object.assign({}, base); escSel.nihss[x[0]] = x[1]; if (escResultado(e).ok) ruins.push(x.join("=")); });
    const com = (k, v) => { escSel.nihss = Object.assign({}, base); if (k != null) escSel.nihss[k] = v; return escResultado(e); };
    const cheio = com(), dis = com(13, 3), atx = com(10, 3);
    escSel.nihss = Object.assign({}, base, { 6: 5, 7: 5, 8: 5, 9: 5 }); const nt = escResultado(e); escSel.nihss = base;
    return { ruins: ruins, cheio: cheio, dis: dis, atx: atx, nt: nt }; });
  checa("NIHSS no coma: facial, ataxia, disartria e extinção fora da convenção bloqueiam", r.ruins.length === 0, JSON.stringify(r.ruins));
  checa("NIHSS no coma completo: 35, grave, e o texto lembra de examinar olhar e campos", r.cheio.ok && r.cheio.tot === 35 && /olhar/i.test(r.cheio.txt) && /campos/i.test(r.cheio.txt), JSON.stringify(r.cheio));
  checa("NIHSS no coma: disartria NT (intubado) e ataxia NT são aceitas e continuam “grave”", r.dis.ok && r.dis.tot === 33 && /^grave/.test(r.dis.curta) && r.atx.ok && r.atx.tot === 35, JSON.stringify([r.dis, r.atx]));
  checa("NIHSS no coma com membros NT: aceito, mas o texto diz que NT é só amputação ou fusão", r.nt.ok && r.nt.tot === 19 && /amputação/i.test(r.nt.txt) && !/amputação/i.test(r.cheio.txt), JSON.stringify(r.nt));
  await page.evaluate(() => { escSel.nihss = { 0: 3, 13: 3, 10: 3, 6: 5 }; render(); }); await page.click("#escComa");
  r = await page.evaluate(() => escSel.nihss);
  checa("botão de coma mantém NT já marcado em membro, ataxia e disartria", r[13] === 3 && r[10] === 3 && r[6] === 5 && r[5] === 3 && r[14] === 2 && r[7] === 4, JSON.stringify(r));
  await page.evaluate(() => { delete escSel.nihss; render(); });
  /* “Limpar” da Ficha pergunta sempre que há algo do paciente a perder */
  await page.click("#modoFicha");
  let n0 = pergs.length; await page.click("#limparRx");
  checa("“Limpar” da Ficha com tudo vazio não pergunta", pergs.length === n0);
  await page.fill("#f-qd", "dor torácica"); n0 = pergs.length; await page.click("#limparRx");
  checa("“Limpar” da Ficha com texto na ficha e sem receita pergunta antes de apagar", pergs.length === n0 + 1 && await page.evaluate(() => !ficha.qd), pergs.slice(n0).join(" | "));
  await page.fill("#peso", "70"); n0 = pergs.length; await page.click("#limparRx");
  checa("“Limpar” da Ficha só com peso digitado também pergunta", pergs.length === n0 + 1 && await page.inputValue("#peso") === "");
  /* Conclusão digitada em minúsculas conta como o mesmo desfecho */
  const cb = n => page.locator(".fcampo", { has: page.locator("#f-conc") }).locator("button.btn", { hasText: new RegExp("^" + n + "$") });
  await page.fill("#f-conc", "alta"); await page.locator("#f-conc").dispatchEvent("input"); await cb("INTERNAÇÃO").click();
  checa("“alta” digitada e depois INTERNAÇÃO: fica só INTERNAÇÃO", await page.inputValue("#f-conc") === "INTERNAÇÃO", await page.inputValue("#f-conc"));
  await page.fill("#f-conc", "alta"); await page.locator("#f-conc").dispatchEvent("input"); await cb("ALTA").click();
  checa("“alta” digitada e botão ALTA não vira “ALTA + ALTA”", !/\+/.test(await page.inputValue("#f-conc")), await page.inputValue("#f-conc"));
  await page.fill("#f-conc", "alta a pedido"); await page.locator("#f-conc").dispatchEvent("input"); await cb("INTERNAÇÃO").click();
  checa("texto livre (“alta a pedido”) continua preservado", await page.inputValue("#f-conc") === "alta a pedido + INTERNAÇÃO", await page.inputValue("#f-conc"));
  await page.click("#limparRx");
  /* Dipirona injetável: menor de 1 ano vira alerta vermelho; o texto volta a citar os 9 kg */
  await page.click("#modoPed"); await page.fill("#peso", "7"); await page.fill("#idade", "5"); await page.selectOption("#idadeUn", "m");
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250); await item(page, /^Dipirona injetável/);
  let tg = { d: (await page.locator("#det .tag.danger").allInnerTexts()).join(" | "), c: await page.locator("#det .card.med").innerText() };
  checa("dipirona injetável com 5 meses: alerta vermelho de só IM", /IM/.test(tg.d) && /IV/.test(tg.d), tg.d);
  checa("dipirona injetável: cuidados citam 1 ano e 9 kg para a via IV", /1 ano/.test(tg.c) && /9 kg/.test(tg.c), tg.c.slice(-400));
  await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "3"); await page.fill("#peso", "14"); await item(page, /^Dipirona injetável/);
  tg = { d: (await page.locator("#det .tag.danger").allInnerTexts()).join(" | "), w: (await page.locator("#det .tag.warn").allInnerTexts()).join(" | ") };
  checa("dipirona injetável com 3 anos: o lembrete de só IM fica amarelo", !/IM/.test(tg.d) && /Menor de 1 ano: só IM/.test(tg.w), JSON.stringify(tg));
  /* Mensagens de faixa mostram o peso como digitado */
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await (await item(page, /^Dipirona oral/)).locator(".acoes2 button", { hasText: "+ Receita" }).click();
  await page.fill("#peso", "150,01");
  checa("aviso de peso fora da faixa mostra 150,01 kg, não 150 kg", /150,01 kg/.test(await page.locator("#rxInfo").innerText()), await page.locator("#rxInfo").innerText());
  await page.click("#novoPac");
  /* Heparina na SCA: visor e linha dizem a mesma coisa */
  await page.click("#modoAdu");
  r = await page.evaluate(() => { const m0 = ADULTO.filter(x => x.nome === "Heparina não fracionada")[0]; apSel[chave(m0)] = 0; const m = efetivo(m0), sai = [];
    [[83.34, null], [83.5, null], [100, "15"]].forEach(x => { if (x[1] == null) delete infSel[chaveInf(m)]; else infSel[chaveInf(m)] = x[1];
      const b = blocoInfusao(m, x[0], true); sai.push({ visor: b.querySelector(".v:last-child, span.v") ? [].map.call(b.querySelectorAll("span.v"), s => s.textContent).join(" ; ") : "", linha: linhasPS(m, x[0]).join(" ") }); });
    delete infSel[chaveInf(m)]; delete apSel[chave(m0)]; return sai; });
  checa("heparina SCA com 83,34 kg: visor e linha sem “teto”", !/teto/i.test(r[0].visor) && !/TETO/.test(r[0].linha), JSON.stringify(r[0]));
  checa("heparina SCA com 83,5 kg: visor e linha com “teto”", /teto/i.test(r[1].visor) && /TETO/.test(r[1].linha), JSON.stringify(r[1]));
  checa("heparina SCA com 15 U/kg/h digitado: visor diz fora da faixa, como a linha em branco", /fora da faixa/.test(r[2].visor) && !/\(teto\)/.test(r[2].visor) && /___ ML\/H/.test(r[2].linha), JSON.stringify(r[2]));
  checa("segunda revisão sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}


/* ---------- Lote de 20/12: conduta e receita injetável na Pediatria; itens novos ---------- */
async function testeLote1(browser) {
  const { page, erros } = await abrir(browser);
  /* Pediatria: antimicrobiano injetável com botão de conduta e de receita */
  let c = await item(page, /^Ceftriaxona — dose padrão/);
  checa("ceftriaxona pediátrica sem peso: botão de conduta existe e fica desligado, com aviso", await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled() && /Digite o peso/.test(await c.innerText()));
  await page.fill("#peso", "14"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "3");
  c = await item(page, /^Ceftriaxona — dose padrão/);
  await c.locator("select").first().selectOption({ index: 2 });
  c = page.locator("#det .card.med");
  const L1 = "CEFTRIAXONA 700 MG (2,8 ML DA SOLUÇÃO DE 250 MG/ML) IM, 1X/DIA", L2 = "CEFTRIAXONA 1.000 MG (4 ML DA SOLUÇÃO DE 250 MG/ML) IM, 1X/DIA";
  checa("ceftriaxona IM 14 kg: linha de conduta com dose, volume e concentração do frasco IM", (await c.locator(".pslinha").innerText()) === L1, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("ceftriaxona IM: a linha entra na conduta da Ficha", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L1, await page.evaluate(() => ficha.cd));
  await c.locator("select.ps").selectOption({ index: 1 });
  checa("escolher a segunda linha muda o visor (teto de 1 g no frasco IM)", (await c.locator(".pslinha").innerText()) === L2, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("o botão acrescenta a linha escolhida, não a primeira", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L2, await page.evaluate(() => ficha.cd));
  await page.fill("#peso", "9");
  checa("mudar o peso devolve a escolha à primeira linha (a posição guardada seria outra dose)", (await page.locator("#det .card.med .pslinha").innerText()) === "CEFTRIAXONA 450 MG (1,8 ML DA SOLUÇÃO DE 250 MG/ML) IM, 1X/DIA", await page.locator("#det .card.med .pslinha").innerText());
  await page.fill("#peso", "14");
  c = page.locator("#det .card.med");
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("ceftriaxona IM na receita: uso injetável, 50 mg/kg por 3 dias", rx === "USO INJETÁVEL\n\n1) Ceftriaxona 1 g, pó para solução injetável intramuscular (com diluente de lidocaína 1%)\n   Aplicar 700 mg (2,8 mL da solução: 1 frasco de 1 g dissolvido nos 3,5 mL do diluente) por via intramuscular profunda, 1 vez ao dia, por 3 dias (3 frascos). Aplicar em serviço de saúde.", JSON.stringify(rx));
  await page.locator("#det .card.med .bloco select[aria-label='Duração na receita']").selectOption({ index: 1 });
  rx = await page.inputValue("#rxTexto");
  checa("duração “dose única” muda o texto da receita", /intramuscular profunda, em dose única\. Aplicar em serviço de saúde\.$/.test(rx) && !/3 dias/.test(rx), JSON.stringify(rx));
  let aviso = "";
  page.once("dialog", d => { aviso = d.message(); d.accept(); });
  await page.locator("#det .card.med select").first().selectOption({ index: 0 });
  rx = await page.inputValue("#rxTexto");
  checa("trocar para o frasco IV avisa que ele não tem receita", /não tem receita/.test(aviso) && /retirar o item da receita/.test(aviso), aviso);
  checa("trocar para o frasco IV tira a ceftriaxona da receita e não deixa item sem nome", !/undefined/.test(rx) && !/Ceftriaxona/.test(rx) && !(await page.evaluate(() => !!selecionados["Ceftriaxona — dose padrão"])), JSON.stringify(rx));
  c = page.locator("#det .card.med");
  checa("frasco IV: linha de conduta venosa, e o bloco de receita sem seletor de duração", (await c.locator(".pslinha").innerText()) === "CEFTRIAXONA 700 MG (7,4 ML DA SOLUÇÃO DE 95 MG/ML) IV, 1X/DIA" && (await c.locator("select[aria-label='Duração na receita']").count()) === 0 && /não tem receita/.test(await c.innerText()), await c.locator(".pslinha").innerText());
  /* Sem idade, item com idade mínima não gera linha */
  await page.fill("#idade", "");
  c = await item(page, /^Prometazina/);
  checa("prometazina sem idade: botão desligado e pedido de idade", await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled() && /Informe a idade/.test(await c.innerText()), (await c.innerText()).slice(-300));
  c = await item(page, /^Amoxicilina — dose padrão/);
  checa("item de uso domiciliar por via oral não ganha botão de conduta", (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 0 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1);
  await page.locator("#chips .chip", { hasText: "Uso domiciliar" }).click();
  const domi = (await page.locator("#rol .it .nm").allInnerTexts()).join(" | ");
  checa("filtro “Uso domiciliar” não lista os injetáveis com receita", !/Ceftriaxona|Penicilina benzatina/.test(domi) && /Amoxicilina/.test(domi), domi.slice(0, 300));
  await page.locator("#chips .chip", { hasText: "Todos" }).click();
  const r = await page.evaluate(() => {
    const ped = n => MEDS.filter(x => x.nome === n)[0], sai = {};
    const lin = (n, k, w, i) => { const m0 = ped(n); apSel[chave(m0)] = k; const l = linhasPSped(efetivo(m0), w, i); apSel[chave(m0)] = 0; return l; };
    /* Varredura: todo item de uso na unidade, em toda apresentação */
    sai.vazios = []; sai.ruins = []; sai.semConc = []; sai.ceftIM = []; let n = 0;
    MEDS.filter(usoUnidadePed).forEach(m0 => { for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      apSel[chave(m0)] = k; const m = efetivo(m0);
      if (!m.mg && !m.fr && !linhasPSped(m, 20, 72).length) sai.vazios.push(m0.nome + " ap" + k);
      [3.5, 8, 14, 20, 45, 90, 150].forEach(w => [2, 8, 36, 100, 180].forEach(i => linhasPSped(m, w, i).forEach(l => { n++;
        if (/UNDEFINED|NAN|NULL|INFINITY/.test(l)) sai.ruins.push(l);
        if (/ ML/.test(l) && m.conc && !m.gotas && !/ ML DA /.test(l)) sai.semConc.push(l);
        if (m.fr) { const d = +(/ ([\d.]+) MG/.exec(l) || [])[1].replace(".", ""); if (d > m.fr || d > 1000) sai.ceftIM.push(w + " kg: " + l); } })));
      apSel[chave(m0)] = 0; } });
    sai.n = n;
    sai.dexaCp = lin("Dexametasona — crupe", ped("Dexametasona — crupe").aps.findIndex(a => a.mg), 14, 36);
    sai.dipi7 = lin("Dipirona injetável", 0, 7, 5);
    sai.soIdade = lin("Prometazina", 0, 14, 12); sai.soPeso = lin("Dipirona injetável", 0, 4, 6);
    sai.semIdade = [lin("Prometazina", 0, 14, null).length, lin("Metoclopramida injetável", 0, 14, null).length, lin("Dipirona injetável", 0, 14, null).length, lin("Plano C — desidratação grave", 0, 14, null).length, lin("Ampicilina", 0, 14, null).length, lin("Adrenalina — anafilaxia", 0, 14, null).length];
    sai.morf = lin("Morfina", 0, 20, 72); sai.morf1 = lin("Morfina", 1, 20, 72);
    sai.mida = lin("Midazolam — crise convulsiva", 0, 20, 72); sai.mida1 = lin("Midazolam — crise convulsiva", 1, 20, 72);
    sai.gotas = lin("Paracetamol", 0, 4, 4); sai.gotasMax = faixaDose(efetivo(ped("Paracetamol")), 4, 4).b;
    sai.pred = lin("Prednisolona / prednisona", 2, 14, 36).concat(lin("Prednisolona / prednisona", 0, 14, 36));
    sai.ipra = lin("Ipratrópio", 1, 14, 36);
    sai.mg14 = lin("Sulfato de magnésio — asma grave", 0, 14, 36); sai.mg50 = lin("Sulfato de magnésio — asma grave", 1, 50, 120);
    sai.benz = lin("Penicilina benzatina", 0, 25, 96);
    sai.fora = lin("Ampicilina", 0, 200, 96).length + lin("Ampicilina", 0, 2, 1).length;
    selecionados["Penicilina benzatina"] = true; sai.rxBenz = [19.9, 20].map(w => gerarReceita(w, 36)); delete selecionados["Penicilina benzatina"];
    const rxCef = (k, w, d) => { apSel["Ceftriaxona — dose padrão"] = k; durSel["Ceftriaxona — dose padrão"] = d; selecionados["Ceftriaxona — dose padrão"] = true; const t = gerarReceita(w, 96);
      delete selecionados["Ceftriaxona — dose padrão"]; apSel["Ceftriaxona — dose padrão"] = 0; durSel["Ceftriaxona — dose padrão"] = 0; return t; };
    sai.rxCef = [rxCef(3, 14, 0), rxCef(2, 30, 0), rxCef(3, 9, 1)];
    /* Adulto */
    const adu = n => ADULTO.filter(x => x.nome === n)[0];
    const nomes = ["Dexclorfeniramina + betametasona", "Naratriptana", "Alprazolam", "Lorazepam", "Bromazepam", "Zolpidem", "Sertralina", "Fluoxetina", "Escitalopram", "Amitriptilina", "Nortriptilina", "Venlafaxina", "Trazodona", "Quetiapina", "Risperidona", "Olanzapina", "Clorpromazina oral", "Levomepromazina", "Carbonato de lítio", "Ácido valproico / valproato de sódio", "Carbamazepina", "Lamotrigina", "Fenobarbital oral", "Levetiracetam", "Topiramato", "Gabapentina", "Pregabalina"];
    sai.faltam = nomes.filter(n => !adu(n));
    sai.semMarca = nomes.filter(n => adu(n) && !marcasDe(adu(n)).length);
    sai.semRx = nomes.filter(n => { const m0 = adu(n); return m0 && !(m0.aps ? m0.aps.every(a => a.rx && a.rx.nome && a.rx.opc.length) : m0.rx && m0.rx.nome && m0.rx.opc.length); });
    const ctrl = n => { const m0 = adu(n); return m0.aps ? m0.aps.map(a => a.rx.ctrl).join() : m0.rx.ctrl; };
    sai.ctrl = { zolp: ctrl("Zolpidem"), alpra: ctrl("Alprazolam"), sert: ctrl("Sertralina"), feno: ctrl("Fenobarbital oral"), nara: ctrl("Naratriptana") };
    sai.cbz = adu("Carbamazepina").aps[0].rx.opc.map(o => o[1]).join(" "); sai.lamo = adu("Lamotrigina").rx.opc.map(o => o[0]);
    sai.grupos = nomes.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).map(c => c + (ehEmerg(c) ? " (emerg)" : ""));
    selecionados["A:Ceftriaxona"] = true; selecionados["A:Zolpidem|0"] = true; selecionados["A:Sertralina"] = true;
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    ["A:Ceftriaxona", "A:Zolpidem|0", "A:Sertralina"].forEach(k => delete selecionados[k]);
    return sai;
  });
  checa("todo item pediátrico de uso na unidade gera linha de conduta em toda apresentação líquida (20 kg, 6 anos)", r.vazios.length === 0, r.vazios.join(", "));
  checa("varredura das linhas pediátricas (" + r.n + " linhas) sem texto quebrado", r.n > 2000 && r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("toda linha com volume diz de que solução é o volume", r.semConc.length === 0, r.semConc.slice(0, 3).join(" | "));
  checa("ceftriaxona IM: nenhuma linha passa de 1 g nem do conteúdo do frasco", r.ceftIM.length === 0, r.ceftIM.slice(0, 3).join(" | "));
  checa("comprimido só gera linha por via oral", r.dexaCp.length > 0 && r.dexaCp.every(l => / VO,/.test(l)), r.dexaCp.join(" | "));
  checa("dipirona injetável com 7 kg e 5 meses: só linhas IM, com o teto de 100 mg", r.dipi7.length === 2 && r.dipi7.every(l => / IM,/.test(l)) && /100 MG \(0,2 ML DA SOLUÇÃO DE 500 MG\/ML\)/.test(r.dipi7[1]), r.dipi7.join(" | "));
  checa("abaixo da idade mínima (peso normal) não há linha", r.soIdade.length === 0, r.soIdade.join(" | "));
  checa("abaixo do peso mínimo (idade normal) não há linha", r.soPeso.length === 0, r.soPeso.join(" | "));
  checa("sem idade: itens com idade mínima, via só IM ou tabela por idade ficam sem linha; os demais geram", r.semIdade.slice(0, 4).every(x => x === 0) && r.semIdade[4] > 0 && r.semIdade[5] > 0, JSON.stringify(r.semIdade));
  checa("morfina: a linha diz que o volume é da solução diluída e como diluir", r.morf.length === 2 && r.morf[0] === "MORFINA 1 MG (1 ML DA SOLUÇÃO DILUÍDA: 1 ML DA AMPOLA DE 10 MG/ML + 9 ML DE SF = 1 MG/ML) IV, TITULAR; REPETIR A CADA 2–4 H" && /DA AMPOLA DE 1 MG\/ML, SEM DILUIR/.test(r.morf1[0]), r.morf.concat(r.morf1).join(" | "));
  checa("midazolam: IM e intranasal só com 0,2 mg/kg; ampola de 1 mg/mL só por via IV", r.mida.filter(l => / I[MN],/.test(l)).length === 2 && r.mida.filter(l => / I[MN],/.test(l)).every(l => /^MIDAZOLAM 4 MG \(0,8 ML/.test(l)) && r.mida.filter(l => / IV,/.test(l)).length === 2 && r.mida1.length === 2 && r.mida1.every(l => / IV,/.test(l)), r.mida.concat(r.mida1).join(" | "));
  checa("gotas: a dose escrita é a das gotas e não passa do máximo da faixa", r.gotas.length === 2 && /^PARACETAMOL 3 GOTAS \(40 MG; SOLUÇÃO DE 200 MG\/ML\)/.test(r.gotas[0]) && /^PARACETAMOL 4 GOTAS \(53,3 MG/.test(r.gotas[1]) && 4 / 15 * 200 <= r.gotasMax + 1e-9, r.gotas.join(" | ") + " máx " + r.gotasMax);
  checa("prednisona em comprimido e prednisolona em solução saem com o nome certo", /^PREDNISONA 20 MG \(1 COMPRIMIDO\) VO/.test(r.pred[0]) && /^PREDNISOLONA 14 MG \(4,7 ML DA SOLUÇÃO DE 3 MG\/ML\) VO/.test(r.pred[1]), r.pred.join(" | "));
  checa("ipratrópio spray sai com a frequência", /^IPRATRÓPIO 2 JATOS INALATÓRIA, A CADA 20 MIN/.test(r.ipra[0]), r.ipra.join(" | "));
  checa("peso fora da faixa pediátrica não gera linha", r.fora === 0);
  checa("sulfato de magnésio 14 kg: 700 mg = 7 mL a 10%", r.mg14.length === 1 && r.mg14[0] === "SULFATO DE MAGNÉSIO 700 MG (7 ML DA SOLUÇÃO DE 100 MG/ML) IV, DOSE ÚNICA, EM 20–60 MIN", r.mg14.join(" | "));
  checa("sulfato de magnésio 50 kg: teto de 2 g = 4 mL a 50%, com a ordem de diluir", r.mg50[0] === "SULFATO DE MAGNÉSIO 2.000 MG (4 ML DA SOLUÇÃO DE 500 MG/ML) IV, DOSE ÚNICA, EM 20–60 MIN — DILUIR EM SF 0,9% ANTES DE INFUNDIR (NO MÁXIMO 20%)", r.mg50.join(" | "));
  checa("penicilina benzatina 25 kg: 1.200.000 UI na conduta", r.benz[0] === "PENICILINA BENZATINA 1.200.000 UI IM, DOSE ÚNICA", r.benz.join(" | "));
  checa("penicilina benzatina na receita: 600.000 UI abaixo de 20 kg e 1.200.000 UI a partir de 20 kg", /^USO INJETÁVEL\n\n1\) Benzilpenicilina benzatina[^\n]*\n   Aplicar 600\.000 UI \(metade do frasco/.test(r.rxBenz[0]) && /Aplicar 1\.200\.000 UI \(1 frasco\)/.test(r.rxBenz[1]), JSON.stringify(r.rxBenz));
  checa("receita de ceftriaxona IM: dose que não cabe no frasco de 500 mg manda usar o de 1 g", /\[dose de 700 mg: usar o frasco de 1 g\]/.test(r.rxCef[0]), r.rxCef[0]);
  checa("receita de ceftriaxona IM: teto de 1 g (30 kg)", /Aplicar 1\.000 mg \(4 mL da solução: 1 frasco de 1 g/.test(r.rxCef[1]), r.rxCef[1]);
  checa("receita de ceftriaxona IM no frasco de 500 mg, dose única (9 kg)", /Aplicar 450 mg \(2 mL da solução: 1 frasco de 500 mg dissolvido nos 2 mL do diluente\) por via intramuscular profunda, em dose única/.test(r.rxCef[2]), r.rxCef[2]);
  checa("os 27 itens novos de adulto existem", r.faltam.length === 0, r.faltam.join(", "));
  checa("itens novos com nome comercial", r.semMarca.length === 0, r.semMarca.join(", "));
  checa("itens novos com receita em todas as apresentações", r.semRx.length === 0, r.semRx.join(", "));
  checa("itens novos nas classes do pronto-socorro geral", r.grupos.join() === "Alergia,Cefaleia e enxaqueca,Psiquiatria,Neurologia", r.grupos.join());
  checa("receituário: zolpidem e alprazolam em Notificação B; sertralina e fenobarbital em controle especial; naratriptana comum", r.ctrl.zolp === "b1,b1" && r.ctrl.alpra === "b1" && r.ctrl.sert === "c1" && r.ctrl.feno === "c1,c1" && !r.ctrl.nara, JSON.stringify(r.ctrl));
  checa("carbamazepina comum: a receita não manda partir o comprimido", !/meio comprimido/.test(r.cbz) && /inteiro/.test(r.cbz), r.cbz);
  checa("lamotrigina: receita com e sem valproato", r.lamo.length === 2 && /sem valproato/.test(r.lamo[0]) && /dias alternados/.test(r.lamo[1]), r.lamo.join(" | "));
  checa("receita de adulto: ceftriaxona IM na parte comum como uso injetável; sertralina no controle especial; zolpidem na Notificação B",
    r.partes.length === 3 && /^Receita :: USO INJETÁVEL\n\n1\) Ceftriaxona 1 g/.test(r.partes[0]) && /^Controle especial :: USO ORAL\n\n1\) Cloridrato de sertralina/.test(r.partes[1]) && /^Notificação B :: USO ORAL\n\n1\) Hemitartarato de zolpidem/.test(r.partes[2]), JSON.stringify(r.partes));
  /* Adulto na tela: item novo abre, tem receita e marca */
  page.once("dialog", d => d.accept()); await page.click("#novoPac");
  await page.click("#modoAdu");
  await page.fill("#busca", "naratriptana"); await page.waitForTimeout(250);
  c = await item(page, /^Naratriptana/);
  checa("naratriptana: cartão com nome comercial, linha de conduta e receita", /Naramig/.test(await c.innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1);
  await page.fill("#busca", "ceftriaxona"); await page.waitForTimeout(250);
  c = await item(page, /^Ceftriaxona/);
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  rx = await page.inputValue("#rxTexto");
  checa("ceftriaxona de adulto: botão de receita gera o texto injetável", /^USO INJETÁVEL\n\n1\) Ceftriaxona 1 g[^\n]*\n   Aplicar 1 frasco \(1 g\)[^\n]*por 3 dias/.test(rx), JSON.stringify(rx));
  checa("lote de 20/12 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Lote 2 (20/12/2026): antimicrobianos, emergência, alta, psiquiatria e Pediatria ---------- */
/* LOTE2-FOTO-INICIO: a mesma função gera e confere tests/lote2-esperado.json */
const LOTE2 = {
  INJ: ["Gentamicina", "Amicacina", "Cefazolina", "Cefalotina", "Ampicilina", "Penicilina cristalina", "Aciclovir injetável", "Levofloxacino injetável", "Fluconazol injetável", "Azitromicina injetável"],
  EMERG: ["Sugamadex", "Nalbufina", "Petidina (meperidina)", "Levetiracetam injetável — estado de mal", "Terbutalina", "Glucagon"],
  ALTA: ["Cefadroxila", "Nitazoxanida", "Tinidazol", "Itraconazol", "Domperidona", "Flunarizina", "Cetirizina", "Diosmina + hesperidina", "Policresuleno + cinchocaína", "Racecadotrila", "Saccharomyces boulardii", "Trimebutina", "Paroxetina", "Duloxetina", "Mirtazapina", "Bupropiona", "Aripiprazol"],
  /* Pediatria: nome -> pares [peso em kg, idade em meses] fotografados (limites de faixa incluídos) */
  PED: {
    "Cefuroxima": [[5, 2], [5, 3], [14, 36], [20, 71], [20, 72], [40, 130], [14, null]],
    "Cefadroxila": [[14, 36], [30, 100], [48, 150], [50, 150], [14, null]],
    "Desloratadina": [[20, 5], [20, 6], [20, 11], [20, 12], [20, 71], [20, 72], [20, 143], [20, 144], [20, null]],
    "Cetirizina": [[20, 23], [20, 24], [20, 71], [20, 72], [20, 143], [20, 144], [20, null]],
    "Domperidona": [[14, 36], [14, null], [30, 150], [34.9, 143], [34.9, 144], [35, 100], [40, 144], [50, null]],
    "Budesonida nebulização — crupe": [[14, 36], [14, null]],
    "Levetiracetam — estado de mal": [[15, 48], [75, 170], [100, 170], [15, null]],
    "Nitazoxanida": [[10, 11], [14, 36], [50, 143], [50, 144], [80, 170], [50, null]],
    "Mebendazol": [[8, 11], [14, 36], [14, null]],
    "Racecadotrila": [[5, 2], [8.99, 12], [9, 12], [13.99, 60], [14, 60], [14, 30], [14, 35], [14, 36], [27, 100], [27.01, 100], [13.99, null], [14, null], [30, null]],
    "Escopolamina gotas": [[20, 11], [20, 12], [20, 83], [20, 84], [20, null]],
    "Simeticona": [[20, 23], [20, 24], [20, 144], [20, 145], [20, null]],
  },
};
function fotoLote2(L) {
  const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0];
  const txt = t => typeof t === "function" ? t(70) : t;
  const f = { emerg: CATS_EMERG.join(" | "), adulto: {}, ped: {} };
  L.INJ.concat(L.EMERG, L.ALTA).forEach(n => {
    const m0 = adu(n); if (!m0) return;
    const ks = m0.aps ? m0.aps.map((a, k) => k) : [0], ch = chave(m0), antes = apSel[ch];
    f.adulto[n] = { cat: m0.cat, via: m0.via, sus: m0.sus, apres: m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres,
      fx: (m0.fx || []).map(x => x.join(": ")), tags: m0.tags || [], aps: ks.map(k => {
      apSel[ch] = k; const m = efetivo(m0), r = m.rx;
      return { linhas: linhasPS(m, 70), rx: r ? { nome: r.nome, ctrl: r.ctrl || "", uso: r.uso || "", opc: r.opc.map(o => o[0] + " => " + txt(o[1])) } : null };
    }) };
    if (antes == null) delete apSel[ch]; else apSel[ch] = antes;
  });
  Object.keys(L.PED).forEach(n => {
    const m0 = ped(n); if (!m0) return;
    const ks = m0.aps ? m0.aps.map((a, k) => k) : [0];
    f.ped[n] = { cat: m0.cat, via: m0.via, idadeMin: m0.idadeMin == null ? null : m0.idadeMin, tags: m0.tags || [], apres: m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, aps: ks.map(k => {
      const o = {};
      L.PED[n].forEach(x => {
        apSel[n] = k; const m = efetivo(m0), w = x[0], i = x[1], p = { cartao: calcular(m, w, i).linhas.map(l => l.join(": ")).join(" | ") };
        if (m.rx && m.rx.nome) { selecionados[n] = true; p.receita = gerarReceita(w, i).split("\n").slice(2).join(" // "); delete selecionados[n]; }
        if (usoUnidadePed(m0)) p.conduta = linhasPSped(m, w, i);
        o[w + " kg, " + (i == null ? "sem idade" : i + " m")] = p;
      });
      apSel[n] = 0; return o;
    }) };
  });
  return f;
}
/* LOTE2-FOTO-FIM */

async function testeLote2(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia: classe, via, RENAME, apresentações, faixas de dose, linhas de conduta, receitas e cartões
        conferidos na revisão de 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const esperado = JSON.parse(require("fs").readFileSync(path.join(__dirname, "lote2-esperado.json"), "utf8"));
  const foto = await page.evaluate(fotoLote2, LOTE2);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const pe = plano(esperado, "", {}), pf = plano(foto, "", {});
  const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k] + "», veio «" + pf[k] + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k] + "»"));
  checa("lote 2: os 33 itens de adulto e os 12 de Pediatria batem com o conteúdo revisado (tests/lote2-esperado.json)", dif.length === 0 && Object.keys(pe).length > 600, dif.length + " diferença(s): " + dif.slice(0, 4).join(" || "));
  checa("lote 2: as dez classes de emergência seguem as mesmas", foto.emerg === "PCR e arritmias | Drogas vasoativas | Intubação e sedação | Analgesia e sintomáticos | Cardiovascular | Neurológico | Respiratório e anafilaxia | Metabólico e eletrólitos | Antídotos e reversores | Sangramento", foto.emerg);
  const r = await page.evaluate(L => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0];
    const la = (n, w, k) => { const m0 = adu(n); if (k != null) apSel[chave(m0)] = k; const l = linhasPS(efetivo(m0), w); delete apSel[chave(m0)]; return l; };
    const lp = (n, k, w, i) => { const m0 = ped(n); apSel[n] = k; const l = linhasPSped(efetivo(m0), w, i); apSel[n] = 0; return l; };
    const rx = (n, k, w, i) => { apSel[n] = k; selecionados[n] = true; const t = gerarReceita(w, i); delete selecionados[n]; apSel[n] = 0; return t.split("\n").slice(2).join("\n"); };
    const dose = (n, k, w, i) => { const m0 = ped(n); apSel[n] = k; const l = calcular(efetivo(m0), w, i).linhas.filter(x => x[0] === "Dose")[0]; apSel[n] = 0; return l ? l[1] : ""; };
    const INJ = L.INJ, EMERG = L.EMERG, ALTA = L.ALTA, PED = Object.keys(L.PED), todosAdu = INJ.concat(EMERG, ALTA);
    sai.faltam = todosAdu.filter(n => !adu(n)).concat(PED.filter(n => !ped(n)).map(n => "ped: " + n));
    sai.semMarca = todosAdu.filter(n => adu(n) && !marcasDe(adu(n)).length).concat(PED.filter(n => ped(n) && !marcasDe(ped(n)).length));
    sai.semLinha = INJ.concat(EMERG).filter(n => !temPS(adu(n)));
    sai.injComRx = INJ.concat(EMERG).filter(n => adu(n).rx);
    sai.semRx = ALTA.filter(n => { const m0 = adu(n); return !(m0.aps ? m0.aps.every(a => a.rx && a.rx.nome && a.rx.opc.length) : m0.rx && m0.rx.nome && m0.rx.opc.length); });
    sai.emergFora = EMERG.filter(n => !ehEmerg(adu(n).cat)).concat(INJ.concat(ALTA).filter(n => ehEmerg(adu(n).cat)));
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    const ctrl = n => { const m0 = adu(n); return m0.aps ? m0.aps.map(a => a.rx.ctrl || "").join() : m0.rx.ctrl || ""; };
    sai.ctrl = ALTA.map(n => n + "=" + ctrl(n)).join("; ");
    /* Tetos e arredondamentos fora dos 70 kg da fotografia */
    sai.amica120 = la("Amicacina", 120)[0]; sai.leve90 = la("Levetiracetam injetável — estado de mal", 90)[0];
    sai.suga = [39.9, 69.9].map(w => la("Sugamadex", w).map(l => / ([\d.,]+) MG \(([\d,]+) ML/.exec(l).slice(1).join("/")).join(" "));
    sai.leveCartao = calcular(efetivo(adu("Levetiracetam injetável — estado de mal")), 70, null).linhas.map(l => l.join(": ")).join(" | ");
    const PORKG = ["Gentamicina", "Amicacina", "Aciclovir injetável", "Sugamadex", "Levetiracetam injetável — estado de mal"];
    sai.semPeso = PORKG.filter(n => la(n, null).length);
    sai.semKg = PORKG.filter(n => !precisaPeso(adu(n)));
    /* Varredura de 30 a 300 kg: nenhuma dose acima da regra por kg nem do teto, e nenhuma abaixo dela por um passo de arredondamento ou mais;
       aciclovir nunca acima de 5 mg/mL e com frascos suficientes */
    sai.acima = [];
    const num = t => +t.replace(/\./g, "").replace(",", ".");
    const mg = l => num(/ ([\d.,]+) MG \(/.exec(l)[1]);
    for (let w = 30; w <= 300; w += 0.5) {
      [["Gentamicina", [5], Infinity, [20]], ["Amicacina", [15], 1500, [50]], ["Sugamadex", [16, 4, 2], Infinity, [20, 10, 5]], ["Levetiracetam injetável — estado de mal", [60], 4500, [100]]].forEach(x => {
        const ls = la(x[0], w);
        if (ls.length !== x[1].length) sai.acima.push(w + " kg: " + x[0] + " com " + ls.length + " linha(s)");
        else ls.forEach((l, k) => { const d = mg(l), alvo = Math.min(x[1][k] * w, x[2]); if (d > alvo + 1e-6 || d <= alvo - x[3][k] + 1e-6) sai.acima.push(w + " kg: " + l); });
      });
      la("Aciclovir injetável", w).forEach((l, k) => {
        const d = mg(l), v = num(/SF 0,9% ([\d.,]+) ML/.exec(l)[1]), fr = +/= (\d+) FR/.exec(l)[1], alvo = (k ? 5 : 10) * w;
        if (d > alvo + 1e-6 || d <= alvo - 25 + 1e-6 || d / (v + d / 25) > 5 || fr * 250 < d || (fr - 1) * 250 >= d) sai.acima.push(w + " kg: " + l);
      });
    }
    /* Pediatria: uso na unidade */
    sai.pedUnid = PED.filter(n => usoUnidadePed(ped(n)));
    /* Pediatria, 3 a 150 kg: o volume da receita nunca passa da dose máxima por kg nem do teto, nem fica muito abaixo do alvo */
    sai.pedAcima = [];
    const mlRx = t => { const m = /Dar ([\d.,]+) mL/.exec(t); return m ? num(m[1]) : null; };
    for (let w = 3; w <= 150; w += 0.5) {
      [["Cefuroxima", 0, 50, 15, 15, 500], ["Cefadroxila", 0, 50, 15, 25, 1000], ["Cefadroxila", 1, 100, 15, 25, 1000], ["Nitazoxanida", 0, 20, 7.5, 7.5, 500]].forEach(x => {
        const t = rx(x[0], x[1], w, 150), v = mlRx(t), d = v == null ? null : v * x[2], teto = Math.min(x[4] * w, x[5]), alvo = Math.min(x[3] * w, x[5]);
        if (d == null || d > teto + 1e-6 || d < alvo * 0.8) sai.pedAcima.push(x[0] + " ap" + x[1] + " " + w + " kg: " + (d == null ? t : d + " mg"));
      });
      const ll = lp("Levetiracetam — estado de mal", 0, w, 150);
      const al = [Math.min(40 * w, 4500), Math.min(60 * w, 4500)].filter((x, k, a) => a.indexOf(x) === k);   // com as duas doses no teto, sai uma linha só
      if (ll.length !== al.length || ll.some((l, k) => mg(l) > al[k] + 1e-6 || mg(l) < al[k] * 0.9)) sai.pedAcima.push("Levetiracetam " + w + " kg: " + ll.join(" | "));
      const td = rx("Domperidona", 0, w, 150), vd = mlRx(td);
      const ad = w >= 35 ? 10 : 0.25 * w;   // a partir de 35 kg a bula dá 10 mg fixos; abaixo disso (≥ 12 anos), 0,25 mg/kg
      if (vd == null || vd > ad + 1e-6 || vd <= ad - 0.1 - 1e-6) sai.pedAcima.push("Domperidona " + w + " kg: " + td);
      /* Abaixo de 12 anos e de 35 kg a bula brasileira não tem dose: nem cartão nem receita podem dar volume */
      if (w < 35 && (mlRx(rx("Domperidona", 0, w, 143)) != null || !/não usar/.test(dose("Domperidona", 0, w, 143)))) sai.pedAcima.push("Domperidona " + w + " kg, 11 anos: deu dose");
    }
    /* Pediatria: cartão e receita dizem a mesma dose em todas as idades (mês a mês) */
    sai.desacordo = [];
    for (let i = 1; i <= 216; i++) {
      [["Desloratadina", 6], ["Cetirizina", 24]].forEach(x => {
        const c = /^([\d,]+) mL/.exec(dose(x[0], 0, 20, i)), t = /Dar ([\d,]+) mL/.exec(rx(x[0], 0, 20, i));
        if (!c || !t || c[1] !== t[1]) sai.desacordo.push(x[0] + " " + i + " m");
        const cp = dose(x[0], 1, 20, i), tp = rx(x[0], 1, 20, i);
        if (i < 144 ? /Tomar|^1 comprimido/.test(tp + cp) || !/usar/.test(tp) : !/^1 comprimido/.test(cp) || !/Tomar 1 comprimido/.test(tp)) sai.desacordo.push(x[0] + " comprimido " + i + " m");
      });
      [["Escopolamina gotas"], ["Simeticona"]].forEach(x => {
        const c = /^(\d+)(?:–(\d+))? gotas/.exec(dose(x[0], 0, 20, i)), t = /Dar (\d+) gotas/.exec(rx(x[0], 0, 20, i));
        if (!c || !t || +t[1] < +c[1] || +t[1] > +(c[2] || c[1])) sai.desacordo.push(x[0] + " " + i + " m");
      });
      const tn = rx("Nitazoxanida", 1, 50, i), cn = dose("Nitazoxanida", 1, 50, i);
      const tc = rx("Cefuroxima", 1, 20, i);
      if ((i < 72) !== /abaixo da idade mínima \(6 anos\)/.test(tc)) sai.desacordo.push("Cefuroxima comprimido " + i + " m");
      if (i < 144 ? /Tomar/.test(tn) || !/não usar/.test(cn) : !/Tomar 1 comprimido/.test(tn) || !/^1 comprimido/.test(cn)) sai.desacordo.push("Nitazoxanida comprimido " + i + " m");
    }
    /* Racecadotrila: faixas de peso da bula, e nunca o sachê de 30 mg abaixo de 3 anos */
    sai.race = [];
    for (let w = 3; w <= 60; w += 0.25) [3, 30, 35, 36, 100, null].forEach(i => {
      const c = /^\d sach\S+ de \d+ mg/.exec(dose("Racecadotrila", 0, w, i)), t = /Dar (\d sach\S+ de \d+ mg)/.exec(rx("Racecadotrila", 0, w, i));
      const certo = w < 9 ? "1 sachê de 10 mg" : w < 14 || (i != null && i < 36) ? "2 sachês de 10 mg" : w <= 27 ? "1 sachê de 30 mg" : "2 sachês de 30 mg";
      if (i == null && w >= 14) {   // sem idade e com 14 kg ou mais: as duas opções, nunca o sachê de 30 mg sozinho
        apSel["Racecadotrila"] = 0; const ls = calcular(efetivo(ped("Racecadotrila")), w, null).linhas.map(l => l.join(": ")).join(" | "), tt = rx("Racecadotrila", 0, w, null);
        if (ls.indexOf("≥ 3 anos: " + certo + " | < 3 anos: 2 sachês de 10 mg | Atenção: o sachê de 30 mg é contraindicado em < 3 anos") !== 0 || tt.indexOf("Dar [" + certo + " se ≥ 3 anos | 2 sachês de 10 mg se < 3 anos] por via oral") < 0) sai.race.push(w + " kg sem idade: " + ls + " / " + tt);
        return;
      }
      if (!c || !t || c[0] !== t[1] || t[1] !== certo || (i != null && i < 36 && /30 mg/.test(t[1]))) sai.race.push(w + " kg " + i + " m: " + (c && c[0]) + " / " + (t && t[1]));
    });
    /* Varredura das receitas e dos cartões pediátricos novos, com e sem idade */
    sai.ruins = [];
    PED.forEach(n => { const m0 = ped(n); for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      [4, 8.5, 14, 22, 35, 60].forEach(w => [null, 2, 8, 30, 100, 160].forEach(i => {
        apSel[n] = k; const m = efetivo(m0);
        const c = JSON.stringify(calcular(m, w, i).linhas);
        const t = m.rx && m.rx.nome ? rx(n, k, w, i) : "";
        if (/null|undefined|NaN|Infinity/.test(c + t) || (m.rx && m.rx.nome && !t)) sai.ruins.push(n + " ap" + k + " " + w + " kg " + i + " m: " + c + " / " + t);
      })); apSel[n] = 0; } });
    /* Receita de adulto em partes */
    const SEL = ["A:Cefadroxila", "A:Duloxetina", "A:Policresuleno + cinchocaína", "A:Paroxetina|1", "A:Itraconazol"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE2);
  checa("lote 2: os 33 itens de adulto e os 12 de Pediatria existem", r.faltam.length === 0, r.faltam.join(", "));
  checa("lote 2: todo item novo tem nome comercial", r.semMarca.length === 0, r.semMarca.join(", "));
  checa("lote 2: injetáveis e itens de emergência têm linha de conduta e não têm receita", r.semLinha.length === 0 && r.injComRx.length === 0, r.semLinha.concat(r.injComRx).join(", "));
  checa("lote 2: itens de alta têm receita em todas as apresentações", r.semRx.length === 0, r.semRx.join(", "));
  checa("lote 2: itens de emergência nas classes de emergência e os demais fora delas", r.emergFora.length === 0, r.emergFora.join(", "));
  checa("lote 2 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 2: receituário (cefadroxila em 2 vias; antiparasitários e antifúngico comuns; psicotrópicos em controle especial)",
    r.ctrl === "Cefadroxila=atm; Nitazoxanida=; Tinidazol=; Itraconazol=; Domperidona=; Flunarizina=; Cetirizina=; Diosmina + hesperidina=; Policresuleno + cinchocaína=; Racecadotrila=; Saccharomyces boulardii=; Trimebutina=; Paroxetina=c1,c1; Duloxetina=c1; Mirtazapina=c1; Bupropiona=c1; Aripiprazol=c1", r.ctrl);
  checa("amicacina 120 kg: teto de 1,5 g", /^AMICACINA 1\.500 MG \(6 ML DA SOLUÇÃO DE 250 MG\/ML; MÁX\. 1\.500 MG\)/.test(r.amica120), r.amica120);
  checa("levetiracetam de adulto 90 kg: teto de 4.500 mg", r.leve90 === "LEVETIRACETAM 4.500 MG (45 ML; MÁX. 4.500 MG) + SF 0,9% 100 ML EV EM 10–15 MIN", r.leve90);
  checa("levetiracetam de adulto 70 kg: o cartão mostra a mesma dose da linha (4.200 mg em 42 mL)", /4\.200 mg/.test(r.leveCartao) && /42 mL/.test(r.leveCartao), r.leveCartao);
  checa("sugamadex: arredonda para baixo em passos de 20, 10 e 5 mg", r.suga[0] === "620/6,2 150/1,5 75/0,75" && r.suga[1] === "1.100/11 270/2,7 135/1,4", r.suga.join(" | "));
  checa("lote 2: linha por kg não aparece sem peso e o item pede o peso", r.semPeso.length === 0 && r.semKg.length === 0, r.semPeso.concat(r.semKg).join(", "));
  checa("lote 2, 30 a 300 kg: nenhuma linha passa da regra por kg nem do teto (nem fica um passo de arredondamento abaixo); aciclovir a no máximo 5 mg/mL e com os frascos certos", r.acima.length === 0, r.acima.length + ": " + r.acima.slice(0, 3).join(" | "));
  checa("lote 2, Pediatria: só a budesonida e o levetiracetam são de uso na unidade", r.pedUnid.join() === "Budesonida nebulização — crupe,Levetiracetam — estado de mal", r.pedUnid.join());
  checa("lote 2, Pediatria, 3 a 150 kg: receita e conduta dentro da dose por kg e do teto; domperidona sem dose abaixo de 12 anos e 35 kg", r.pedAcima.length === 0, r.pedAcima.length + ": " + r.pedAcima.slice(0, 4).join(" | "));
  checa("lote 2, Pediatria: cartão e receita dizem a mesma dose em todas as idades (desloratadina, cetirizina, escopolamina, simeticona, comprimido de nitazoxanida; comprimido de cefuroxima só a partir de 6 anos)", r.desacordo.length === 0, r.desacordo.length + ": " + r.desacordo.slice(0, 6).join(" | "));
  checa("racecadotrila: faixas da bula (9, 14 e 27 kg) no cartão e na receita, sem sachê de 30 mg abaixo de 3 anos nem sozinho quando falta a idade", r.race.length === 0, r.race.length + ": " + r.race.slice(0, 4).join(" | "));
  checa("nitazoxanida em comprimido sem idade: cartão e receita mostram as duas opções", /^≥ 12 anos: 1 comprimido \(500 mg\) \| < 12 anos: usar a suspensão/.test(foto.ped["Nitazoxanida"].aps[1]["50 kg, sem idade"].cartao) && /\[1 comprimido de 12 em 12 horas por 3 dias se ≥ 12 anos; abaixo disso, usar a suspensão\]/.test(foto.ped["Nitazoxanida"].aps[1]["50 kg, sem idade"].receita), JSON.stringify(foto.ped["Nitazoxanida"] && foto.ped["Nitazoxanida"].aps[1]["50 kg, sem idade"]));
  checa("lote 2, Pediatria: cartão e receita sem campo vazio, com e sem idade", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("lote 2, receita de adulto: antibiótico e antifúngico na parte comum, pomada como uso retal, psicotrópicos no controle especial",
    r.partes.length === 2 && /^Receita :: USO ORAL\n\n1\) Cefadroxila 500 mg, cápsula[\s\S]*2\) Itraconazol 100 mg, cápsula[\s\S]*USO RETAL\n\n3\) Policresuleno/.test(r.partes[0]) && /^Controle especial :: USO ORAL\n\n1\) Cloridrato de paroxetina 10 mg[\s\S]*2\) Cloridrato de duloxetina 30 mg/.test(r.partes[1]), JSON.stringify(r.partes));
  /* Na tela: adulto */
  await page.click("#modoAdu");
  await page.fill("#peso", "70");
  await page.fill("#busca", "gentamicina"); await page.waitForTimeout(250);
  let c = await item(page, /^Gentamicina/);
  checa("gentamicina na tela: nome comercial, linha pelo peso e botão de conduta", /Garamicina/.test(await c.innerText()) && /GENTAMICINA 340 MG/.test(await c.locator(".pslinha").innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 300));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("gentamicina: a linha entra na conduta da Ficha", /GENTAMICINA 340 MG \(8,5 ML/.test(await page.evaluate(() => ficha.cd)), await page.evaluate(() => ficha.cd));
  await page.fill("#busca", "glucagon"); await page.waitForTimeout(250);
  c = await item(page, /^Glucagon/);
  checa("glucagon na tela: item de emergência com linha de conduta", /GlucaGen/.test(await c.innerText()) && /GLUCAGON 1 MG \(1 FR \+ DILUENTE\) IM/.test(await c.locator(".pslinha").innerText()), (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "duloxetina"); await page.waitForTimeout(250);
  c = await item(page, /^Duloxetina/);
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("duloxetina: botão de receita gera o texto", /Cloridrato de duloxetina 30 mg[^\n]*\n   Tomar 1 cápsula \(30 mg\)/.test(rx), JSON.stringify(rx));
  /* Na tela: Pediatria */
  page.once("dialog", d => d.accept()); await page.click("#novoPac");
  await page.click("#modoPed");
  await page.fill("#peso", "14"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "3");
  await page.fill("#busca", "budesonida neb"); await page.waitForTimeout(250);
  c = await item(page, /^Budesonida nebulização — crupe/);
  checa("budesonida no crupe na tela: linha e botão de conduta, sem receita", /BUDESONIDA NEBULIZAÇÃO 2 MG \(4 ML/.test(await c.locator(".pslinha").innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "domperidona"); await page.waitForTimeout(250);
  c = await item(page, /^Domperidona/);
  checa("domperidona pediátrica na tela, 3 anos e 14 kg: o cartão diz que não há dose de bula", /sem dose de bula em < 12 anos com menos de 35 kg/.test(await c.innerText()), (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "desloratadina"); await page.waitForTimeout(250);
  c = await item(page, /^Desloratadina/);
  checa("desloratadina pediátrica na tela: receita sim, conduta não", (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 0 && /Desalex/.test(await c.innerText()), (await c.innerText()).slice(0, 300));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  rx = await page.inputValue("#rxTexto");
  checa("desloratadina 3 anos: receita com 2,5 mL", /Desloratadina 0,5 mg\/mL, xarope\n   Dar 2,5 mL por via oral 1 vez ao dia por 5 dias\./.test(rx), JSON.stringify(rx));
  checa("lote 2 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Lote 3 (20/12/2026): sedação e emergência na Pediatria, emergência e cardiovasculares orais no adulto ---------- */
/* LOTE3-INICIO: a fotografia usa a mesma função do lote 2 (fotoLote2) e confere tests/lote3-esperado.json */
const LOTE3 = {
  INJ: [],   // olanzapina e ziprasidona injetáveis saíram na revisão: não são vendidas no Brasil (como o fondaparinux)
  EMERG: ["Metaraminol", "Tiopental", "Ticagrelor", "Prasugrel", "Nimodipino", "Neostigmina", "Pralidoxima", "Hidroxocobalamina", "Azul de metileno", "Complexo protrombínico"],
  ALTA: ["Atenolol", "Metoprolol succinato", "Carvedilol", "Enalapril", "Hidroclorotiazida", "Espironolactona", "Atorvastatina", "Sinvastatina", "Varfarina", "Apixabana", "Metildopa", "Nifedipino retard", "Hidralazina oral", "Digoxina", "Amiodarona oral"],
  /* Pediatria: nome -> pares [peso em kg, idade em meses] fotografados (limites de faixa e de teto incluídos) */
  PED: {
    "Fentanil": [[4, 2], [15, 48], [50, 150], [51, 150], [100, 170], [15, null]],
    "Cetamina": [[5, 2], [5, 3], [15, 48], [70, 170], [15, null]],
    "Midazolam — sedação": [[8, 5], [8, 6], [20, 71], [20, 72], [60, 60], [70, 60], [50, 155], [50, 156], [70, 170], [150, 150], [20, null], [150, null]],
    "Etomidato": [[4, 2], [15, 48], [70, 170], [15, null]],
    "Rocurônio": [[4, 2], [15, 48], [70, 170], [15, null]],
    "Succinilcolina": [[3.4, 1], [4, 2], [9.9, 10], [10, 10], [15, 48], [70, 170], [15, null]],
    "Atropina": [[3, 1], [5, 2], [15, 48], [25, 90], [30, 100], [15, null]],
    "Adenosina": [[4, 2], [15, 48], [60, 150], [70, 170], [15, null]],
    "Amiodarona — PCR": [[4, 2], [15, 48], [30, 100], [60, 150], [70, 170], [15, null]],
    "Naloxona": [[4, 2], [15, 48], [20, 60], [70, 170], [15, null]],
    "Flumazenil": [[8, 11], [8, 12], [15, 48], [20, 60], [70, 170], [15, null]],
    "Gluconato de cálcio 10%": [[4, 2], [15, 48], [20, 60], [34, 100], [70, 170], [15, null]],
    "Bicarbonato de sódio 8,4%": [[4, 2], [15, 48], [50, 150], [70, 170], [15, null]],
    "Furosemida": [[4, 2], [15, 48], [20, 60], [70, 170], [15, null]],
    "Carvão ativado": [[4, 2], [15, 48], [50, 150], [70, 170], [15, null]],
    "Dexametasona — crise de asma": [[4, 2], [10, 12], [15, 48], [20, 60], [26.7, 90], [40, 120], [70, 170], [15, null]],
    "Metilprednisolona": [[4, 2], [15, 48], [30, 100], [60, 150], [70, 170], [15, null]],
  },
};
/* LOTE3-FIM */

function fotoTextosLote3(L) {
  const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0], o = { adulto: {}, ped: {} };
  const campos = m0 => ({ ind: m0.ind || "", obs: m0.obs || "", fonte: m0.fonte || "", nv: m0.nv || "", apresPai: m0.apres || "", kg: !!m0.kg, marcas: marcasDe(m0).join(" | "), obsAp: (m0.aps || []).map(a => a.obsAp || "").join(" | ") });
  L.INJ.concat(L.EMERG, L.ALTA).forEach(n => { if (adu(n)) o.adulto[n] = campos(adu(n)); });
  Object.keys(L.PED).forEach(n => { const m0 = ped(n); if (!m0) return; o.ped[n] = campos(m0);
    o.ped[n].regra = (m0.aps || [0]).map((a, k) => [null, 48, 100].map(i => regra(efetivo(m0, k), i)).join(" / ")); });
  return o;
}
async function testeLote3(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const esperado = JSON.parse(require("fs").readFileSync(path.join(__dirname, "lote3-esperado.json"), "utf8"));
  const foto = await page.evaluate(fotoLote2, LOTE3);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const pe = plano(esperado, "", {}), pf = plano(foto, "", {});
  const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k] + "», veio «" + pf[k] + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k] + "»"));
  checa("lote 3: os 25 itens de adulto e os 17 de Pediatria batem com o conteúdo revisado (tests/lote3-esperado.json)", dif.length === 0 && Object.keys(pe).length > 600, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  checa("lote 3: as dez classes de emergência seguem as mesmas", foto.emerg === "PCR e arritmias | Drogas vasoativas | Intubação e sedação | Analgesia e sintomáticos | Cardiovascular | Neurológico | Respiratório e anafilaxia | Metabólico e eletrólitos | Antídotos e reversores | Sangramento", foto.emerg);
  /* 1b) Textos que a fotografia não cobre: indicação, cuidados, fonte, "não verificado", apresentação do item-pai, kg, nomes comerciais e regra do cartão */
  const textos = await page.evaluate(fotoTextosLote3, LOTE3);
  const textosEsp = JSON.parse(require("fs").readFileSync(path.join(__dirname, "lote3-textos.json"), "utf8"));
  const pt = plano(textosEsp, "", {}), pv = plano(textos, "", {});
  const difT = Object.keys(pt).filter(k => pt[k] !== pv[k]).map(k => k + ": esperado «" + pt[k].slice(0, 80) + "», veio «" + String(pv[k]).slice(0, 80) + "»").concat(Object.keys(pv).filter(k => !(k in pt)).map(k => k + ": a mais"));
  checa("lote 3: indicação, cuidados, fonte, não verificado, nomes comerciais e regra do cartão batem com tests/lote3-textos.json", difT.length === 0 && Object.keys(pt).length > 300, difT.length + " diferença(s) em " + Object.keys(pt).length + ": " + difT.slice(0, 4).join(" || "));
  const r = await page.evaluate(L => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0];
    const la = (n, w) => linhasPS(efetivo(adu(n)), w);
    const lp = (n, k, w, i) => { const m0 = ped(n); apSel[n] = k; const l = linhasPSped(efetivo(m0), w, i); apSel[n] = 0; return l; };
    const PED = Object.keys(L.PED), todosAdu = L.INJ.concat(L.EMERG, L.ALTA);
    sai.faltam = todosAdu.filter(n => ADULTO.filter(x => x.nome === n).length !== 1).concat(PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1).map(n => "ped: " + n));
    if (sai.faltam.length) return sai;
    /* Sem nome comercial só os que são vendidos apenas como genérico ou solução hospitalar */
    sai.semMarca = todosAdu.filter(n => !marcasDe(adu(n)).length).concat(PED.filter(n => !marcasDe(ped(n)).length).map(n => "ped: " + n)).join("; ");
    sai.semLinha = L.INJ.concat(L.EMERG).filter(n => !temPS(adu(n)));
    sai.injComRx = L.INJ.concat(L.EMERG).filter(n => adu(n).rx);
    sai.semRx = L.ALTA.filter(n => { const m0 = adu(n); return !(m0.aps ? m0.aps.every(a => a.rx && a.rx.nome && a.rx.opc.length) : m0.rx && m0.rx.nome && m0.rx.opc.length); });
    sai.ctrl = L.ALTA.filter(n => { const m0 = adu(n); return m0.aps ? m0.aps.some(a => a.rx.ctrl) : m0.rx.ctrl; });
    sai.emergFora = L.EMERG.filter(n => !ehEmerg(adu(n).cat)).concat(L.INJ.concat(L.ALTA).filter(n => ehEmerg(adu(n).cat)));
    sai.catsAlta = L.ALTA.map(n => adu(n).cat).concat(L.INJ.map(n => adu(n).cat)).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    sai.catsPed = MEDS.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.iot = MEDS.filter(m => m.cat === "Sedação e intubação").map(m => m.nome).join(", ");
    sai.pedSemUnid = PED.filter(n => !usoUnidadePed(ped(n)) || ped(n).rx);
    /* Adulto: linha por kg não aparece sem peso, e o item pede o peso */
    const PORKG = ["Tiopental", "Neostigmina", "Pralidoxima", "Azul de metileno", "Complexo protrombínico"];
    sai.semPeso = PORKG.filter(n => la(n, null).length).concat(PORKG.filter(n => !precisaPeso(adu(n))).map(n => n + " não pede peso"));
    sai.tioRotulo = [200, 250].map(w => la("Tiopental", w)[1].replace(/^.*; ([^;)]+)\).*$/, "$1")).join(" | ");
    /* Adulto, 30 a 300 kg: dose nunca acima da regra por kg nem do teto, e nunca um passo de arredondamento abaixo */
    const num = t => +t.replace(/\./g, "").replace(",", ".");
    const dose = l => num(/ ([\d.,]+) (?:MG|MCG|MEQ|G|UI)\b/.exec(l)[1]);
    const passo = x => x >= 100 ? 0.5 : x >= 1 ? 0.05 : 0.005;   // a linha mostra dose e volume arredondados pelo fmt
    const perto = (d, alvo) => Math.abs(d - alvo) <= passo(alvo) + 1e-9;
    sai.acima = [];
    for (let w = 30; w <= 300; w += 0.5) {
      [["Tiopental", [3, 5], 1000, 25, 25], ["Neostigmina", [0.04], 5, 0.5, 0.5], ["Azul de metileno", [1, 2], Infinity, 10, 10]].forEach(x => {   // [nome, mg/kg, teto, passo, concentração em mg/mL]
        const ls = la(x[0], w);
        if (ls.length !== x[1].length) sai.acima.push(w + " kg: " + x[0] + " com " + ls.length + " linha(s)");
        else ls.forEach((l, k) => { const d = dose(l), alvo = Math.min(x[1][k] * w, x[2]), mv = /\(([\d.,]+) ML[; ]/.exec(l), v = mv ? num(mv[1]) : NaN;
          if (d > alvo + 1e-6 || d <= alvo - x[3] + 1e-6) sai.acima.push(w + " kg: " + l);
          if (!(Math.abs(v * x[4] - d) <= passo(v) * x[4] + 1e-9)) sai.acima.push(w + " kg, volume: " + l); });
      });
      const pr = la("Pralidoxima", w), dp = pr.length === 1 ? dose(pr[0]) : NaN, ap = Math.min(Math.max(30 * w, 1000), 2000), fr = pr.length === 1 ? +/\((\d+) FR DE 200 MG, CADA UM RECONSTITUÍDO EM 10 ML\)/.exec(pr[0])[1] : 0;
      if (!(dp >= 1000 && dp <= 2000 && dp <= Math.max(ap, 1000) + 1e-6 && dp > ap - 200 - 1e-6 && fr * 200 === dp)) sai.acima.push(w + " kg: " + pr.join(" | "));
      const cp = la("Complexo protrombínico", w);
      if (cp.length !== 3) sai.acima.push(w + " kg: complexo protrombínico com " + cp.length + " linha(s)");
      else cp.forEach((l, k) => { const d = dose(l), alvo = [25, 35, 50][k] * Math.min(w, 100), fr = +/= (\d+) FR SE O FRASCO FOR DE 500 UI\)/.exec(l)[1];
        if (Math.abs(d - alvo) > 250 + 1e-6 || d > [2500, 3500, 5000][k] || fr * 500 !== d || (w > 100) !== /CALCULADA PARA 100 KG/.test(l) || !new RegExp("\\(REGRA DE " + [25, 35, 50][k] + " UI/KG").test(l) || !/EV LENTO, MÁX\. 210 UI\/MIN$/.test(l)) sai.acima.push(w + " kg: " + l); });
    }
    /* Pediatria, 3 a 150 kg em várias idades: cada linha de conduta dentro da dose por kg e do teto, com o volume certo para a concentração */
    const REGRA = {   // [mínimo por kg, máximo por kg, teto da dose, piso da dose, concentração por apresentação]
      "Fentanil": i => [1, 2, 100, 0, [50]],
      "Midazolam — sedação": i => i < 72 ? [0.05, 0.1, 6, 0, [1, 5]] : [0.025, 0.05, i < 156 ? 10 : 2.5, 0, [1, 5]],   // a partir de 13 anos, dose inicial de adulto (até 2,5 mg)
      "Etomidato": i => [0.3, 0.3, Infinity, 0, [2]],
      "Rocurônio": i => [1, 1.2, Infinity, 0, [10]],
      "Atropina": i => [0.02, 0.02, 0.5, 0.1, [0.25, 0.5]],
      "Amiodarona — PCR": i => [5, 5, 300, 0, [50]],
      "Naloxona": i => [0.1, 0.1, 2, 0, [0.4]],
      "Flumazenil": i => [0.01, 0.01, 0.2, 0, [0.1]],
      "Gluconato de cálcio 10%": i => [60, 100, 2000, 0, [100]],
      "Bicarbonato de sódio 8,4%": i => [1, 1, 50, 0, [1]],
      "Furosemida": i => [1, 1, 20, 0, [10]],
      "Carvão ativado": i => [1, 1, 50, 0, [null]],
      "Metilprednisolona": i => [1, 2, 60, 0, [40, 62.5]],
    };
    const IDADE_MIN = { "Cetamina": 3, "Midazolam — sedação": 6, "Flumazenil": 12 };
    sai.pedAcima = [];
    const vol = l => { const m = /\(([\d.,]+) ML DA SOLUÇÃO DE ([\d.,]+) /.exec(l); return m ? [num(m[1]), num(m[2])] : null; };
    const erro = (n, k, w, i, t) => { if (sai.pedAcima.length < 40) sai.pedAcima.push(n + " ap" + k + " " + w + " kg " + i + " m: " + t); };
    for (let w = 3; w <= 150; w += 0.5) [1, 2, 3, 5, 6, 11, 12, 23, 24, 71, 72, 150, 155, 156, 200].forEach(i => {
      Object.keys(REGRA).forEach(n => { const g = REGRA[n](i); g[4].forEach((conc, k) => {
        const ls = lp(n, k, w, i), vias = ped(n).via.split(" / ").length;
        if (IDADE_MIN[n] && i < IDADE_MIN[n]) { if (ls.length) erro(n, k, w, i, "linha abaixo da idade mínima"); return; }
        if (n === "Midazolam — sedação" && k === 1 && w < 15) { if (ls.length) erro(n, k, w, i, "ampola de 5 mg/mL abaixo de 15 kg"); return; }
        const lim = [0, 1].map(e => Math.max(Math.min(g[e] * w, g[2]), g[3])).filter((x, e, a) => a.findIndex(y => fmt(y) === fmt(x)) === e);
        if (ls.length !== lim.length * vias) return erro(n, k, w, i, ls.length + " linha(s), esperadas " + lim.length * vias);
        ls.forEach((l, e) => { const d = dose(l), alvo = lim[Math.floor(e / vias) % lim.length], alvo2 = lim[e % lim.length], v = vol(l);
          if (!perto(d, alvo) && !perto(d, alvo2)) erro(n, k, w, i, "dose " + d + ": " + l);
          const mx = Math.max(Math.min(g[1] * w, g[2]), g[3]);
          if (d > mx + passo(mx) + 1e-9) erro(n, k, w, i, "acima do máximo: " + l);
          if (conc != null && (!v || v[1] !== conc || Math.abs(v[0] * conc - d) > passo(d) + passo(v[0]) * conc + 1e-9)) erro(n, k, w, i, "volume: " + l); });
      }); });
      /* Cetamina: IV pela faixa da apresentação e IM pela faixa própria; dextrocetamina com metade da racêmica */
      [[0.5, 1, 2, 2.5], [1, 2, 4, 5]].forEach((g, k) => { const ls = lp("Cetamina", k, w, i);
        if (i < 3) { if (ls.length) erro("Cetamina", k, w, i, "linha abaixo de 3 meses"); return; }
        const d = ls.map(dose), via = ls.map(l => / (IV|IM), /.exec(l)[1]).join();
        if (ls.length !== 4 || via !== "IV,IV,IM,IM" || d.some((x, e) => !perto(x, g[e] * w)) || ls.some(l => { const v = vol(l); return !v || v[1] !== 50 || Math.abs(v[0] * 50 - dose(l)) > passo(dose(l)) + passo(v[0]) * 50 + 1e-9; }) || ls.slice(2).some(l => /IV EM|IV LENTO/.test(l))) erro("Cetamina", k, w, i, ls.join(" | ")); });
      /* Succinilcolina: 2 mg/kg abaixo de 10 kg e 1,5 mg/kg a partir daí, arredondada ao mg mais próximo (na sequência rápida o risco é a subdose) */
      [10, 50].forEach((conc, k) => { const ls = lp("Succinilcolina", k, w, i), alvo = (w < 10 ? 2 : 1.5) * w, d = ls.length === 1 ? dose(ls[0]) : NaN, v = ls.length === 1 ? vol(ls[0]) : null;
        if (!(Math.abs(d - alvo) <= 0.5 + 1e-6) || !v || v[1] !== conc || Math.abs(v[0] * conc - d) > passo(v[0]) * conc + 1e-9 || !new RegExp("; " + (w < 10 ? "2" : "1,5") + " MG/KG\\)").test(ls[0])) erro("Succinilcolina", k, w, i, ls.join(" | ")); });
      /* Adenosina: 0,1 mg/kg (máx. 6 mg) e depois 0,2 mg/kg (máx. 12 mg) */
      [[0.1, 6], [0.2, 12]].forEach((g, k) => { const ls = lp("Adenosina", k, w, i), alvo = Math.min(g[0] * w, g[1]);
        if (ls.length !== 2 || ls.some(l => !perto(dose(l), alvo) || !vol(l) || vol(l)[1] !== 3 || Math.abs(vol(l)[0] * 3 - alvo) > passo(vol(l)[0]) * 3 + 1e-9)) erro("Adenosina", k, w, i, ls.join(" | ")); });
      /* Dexametasona na asma: 0,3–0,6 mg/kg, máx. 12 mg (GINA 2026). Comprimidos inteiros de 4 mg só entre 85% do mínimo e 110% do máximo (regra geral do app), nunca acima de 12 mg */
      const dx = lp("Dexametasona — crise de asma", 0, w, i), dl = lp("Dexametasona — crise de asma", 1, w, i), da = Math.min(0.3 * w, 12), db = Math.min(0.6 * w, 12);
      const dc = dx.length === 1 ? dose(dx[0]) : null;
      if (dx.length > 1 || (dc != null && (dc > 12 || dc % 4 !== 0 || dc < da * 0.85 - 1e-9 || dc > db * 1.1 + 1e-9 || !new RegExp("\\(" + dc / 4 + " COMPRIMIDOS?\\) VO,").test(dx[0]))) || (dc == null && [4, 8, 12].some(x => x >= da && x <= db))) erro("Dexametasona — crise de asma", 0, w, i, dx.join(" | "));
      const dlim = [da, db].filter((x, e, a) => a.findIndex(y => fmt(y) === fmt(x)) === e);
      if (dl.length !== dlim.length * 2 || dl.some(l => !dlim.some(x => perto(dose(l), x))) || dl.some(l => dose(l) > 12 || !vol(l) || vol(l)[1] !== 4 || Math.abs(vol(l)[0] * 4 - dose(l)) > passo(dose(l)) + passo(vol(l)[0]) * 4 + 1e-9) || dl.map(l => / (VO|IM), /.exec(l)[1]).sort().join() !== (dlim.length === 2 ? "IM,IM,VO,VO" : "IM,VO")) erro("Dexametasona — crise de asma", 1, w, i, dl.join(" | "));
      /* Bicarbonato: a linha traz a diluição dos menores de 2 anos */
      if (lp("Bicarbonato de sódio 8,4%", 0, w, i).some(l => !/EM < 2 ANOS, DILUIR 1:1/.test(l))) erro("Bicarbonato", 0, w, i, "sem a diluição");
      /* Amiodarona: a linha avisa o teto de 150 mg das repetições */
      if (lp("Amiodarona — PCR", 0, w, i).some(l => !/A 2ª E A 3ª COM MÁX\. 150 MG CADA/.test(l))) erro("Amiodarona", 0, w, i, "sem o teto das repetições");
    });
    /* Midazolam: os dois tetos (6 mg antes dos 6 anos, 10 mg depois e sem idade) têm de ser alcançados em algum caso */
    sai.midTeto = [[150, null], [150, 150], [70, 60], [60, 60], [70, 170]].map(x => { const c = calcular(efetivo(ped("Midazolam — sedação")), x[0], x[1]); return c.linhas[0][1] + (c.teto ? " (teto)" : ""); }).join(" | ");
    /* Sem peso não há linha; sem idade, só os itens cuja dose não depende dela */
    sai.semPesoPed = PED.filter(n => lp(n, 0, null, 48).length);
    sai.semIdade = PED.filter(n => !lp(n, 0, 15, null).length).join(", ");
    /* Linha da via IM/IO não pode trazer instrução de outra via */
    sai.viaTrocada = [];
    PED.forEach(n => { const m0 = ped(n); for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) lp(n, k, 15, 48).forEach(l => { if (/ (IM|IO|VO|SNG), .*\bIV\b/.test(l) || / IV, IV\b/.test(l)) sai.viaTrocada.push(l); }); });
    /* Cartões sem campo vazio, com e sem idade */
    sai.ruins = [];
    PED.forEach(n => { const m0 = ped(n); for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      [3, 4, 8.5, 14, 22, 35, 60, 150].forEach(w => [null, 1, 2, 8, 30, 100, 160].forEach(i => {
        apSel[n] = k; const c = JSON.stringify(calcular(efetivo(m0), w, i).linhas) + JSON.stringify(linhasPSped(efetivo(m0), w, i));
        if (/null|undefined|NaN|Infinity/.test(c)) sai.ruins.push(n + " ap" + k + " " + w + " kg " + i + " m: " + c);
      })); apSel[n] = 0; } });
    /* Receita de adulto: os cardiovasculares orais saem na receita comum */
    const SEL = ["A:Atenolol", "A:Varfarina", "A:Atorvastatina"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE3);
  checa("lote 3: os 25 itens de adulto e os 17 de Pediatria existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 3: sem nome comercial só os vendidos como genérico ou solução hospitalar e os dois sem produto registrado (nimodipino, pralidoxima)", r.semMarca === "Nimodipino; Pralidoxima; Azul de metileno; Digoxina; ped: Gluconato de cálcio 10%; ped: Bicarbonato de sódio 8,4%; ped: Carvão ativado", r.semMarca);
  checa("lote 3: injetáveis e itens de emergência têm linha de conduta e não têm receita", r.semLinha.length === 0 && r.injComRx.length === 0, r.semLinha.concat(r.injComRx).join(", "));
  checa("lote 3: cardiovasculares orais têm receita em todas as apresentações, nenhuma de controle especial", r.semRx.length === 0 && r.ctrl.length === 0, r.semRx.concat(r.ctrl).join(", "));
  checa("lote 3: itens de emergência nas classes de emergência e os demais fora delas (Cardiovascular oral)", r.emergFora.length === 0 && r.catsAlta === "Cardiovascular oral", r.emergFora.join(", ") + " / " + r.catsAlta);
  checa("lote 3 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 3, Pediatria: classe nova de sedação e intubação, antes da Emergência", r.catsPed === "Analgésicos | Antibióticos VO | Antibióticos IV/IM | Anti-histamínicos | Antieméticos | Corticoides | Inalatórios | Respiratório | Sedação e intubação | Emergência | Hidratação | Outros | Olhos, ouvidos e pele" && r.iot === "Fentanil, Cetamina, Midazolam — sedação, Etomidato, Rocurônio, Succinilcolina", r.catsPed + " / " + r.iot);
  checa("lote 3, Pediatria: os 17 itens são de uso na unidade e não têm receita", r.pedSemUnid.length === 0, r.pedSemUnid.join(", "));
  checa("tiopental: o rótulo da linha troca de 5 mg/kg para máx. 1 g só quando a regra passa de 1 g", r.tioRotulo === "5 MG/KG | MÁX. 1 G", r.tioRotulo);
  checa("lote 3, adulto: linha por kg não aparece sem peso e o item pede o peso", r.semPeso.length === 0, r.semPeso.join(", "));
  checa("lote 3, adulto, 30 a 300 kg: tiopental, neostigmina, azul de metileno, pralidoxima e complexo protrombínico dentro da regra por kg, do teto e dos frascos", r.acima.length === 0, r.acima.length + ": " + r.acima.slice(0, 3).join(" | "));
  checa("lote 3, Pediatria, 3 a 150 kg: linhas de conduta dentro da dose por kg, do teto e da idade mínima, com o volume da concentração escolhida", r.pedAcima.length === 0, r.pedAcima.length + ": " + r.pedAcima.slice(0, 4).join(" | "));
  checa("lote 3, Pediatria: tetos do midazolam (6 mg antes dos 6 anos; 10 mg de 6 a 12 anos e sem idade; 2,5 mg de dose inicial a partir de 13 anos)", r.midTeto === "3,8 – 10 mg (teto) | 3,8 – 7,5 mg | 3,5 – 6 mg (teto) | 3 – 6 mg | 1,8 – 2,5 mg (teto)", r.midTeto);
  checa("lote 3, Pediatria: sem peso não há linha; sem idade só fica sem linha o que depende dela (cetamina, midazolam, flumazenil)", r.semPesoPed.length === 0 && r.semIdade === "Cetamina, Midazolam — sedação, Flumazenil", r.semPesoPed.join(", ") + " / " + r.semIdade);
  checa("lote 3, Pediatria: linha de via IM, IO ou oral não traz instrução de via IV", r.viaTrocada.length === 0, r.viaTrocada.slice(0, 3).join(" | "));
  checa("lote 3, Pediatria: cartão e conduta sem campo vazio, com e sem idade", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("lote 3, receita de adulto: cardiovasculares orais em uma parte só, de uso oral", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Atenolol[\s\S]*2\) Atorvastatina[\s\S]*3\) Varfarina/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela: Pediatria */
  await page.click("#modoPed");
  await page.fill("#peso", "15"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "4");
  await page.fill("#busca", "fentanil"); await page.waitForTimeout(250);
  let c = await item(page, /^Fentanil/);
  checa("fentanil pediátrico na tela: nome comercial, linha em mcg, botão de conduta e nenhuma receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Fentanest (confira forma e concentração)." && /FENTANIL 15 MCG \(0,3 ML DA SOLUÇÃO DE 50 MCG\/ML\) IV/.test(await c.locator(".pslinha").first().innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("fentanil pediátrico: a linha entra na conduta da Ficha", /FENTANIL 15 MCG \(0,3 ML DA SOLUÇÃO DE 50 MCG\/ML\) IV/.test(await page.evaluate(() => ficha.cd)), await page.evaluate(() => ficha.cd));
  await page.fill("#busca", ""); await page.waitForTimeout(150);
  await page.locator("#chips .chip", { hasText: "Sedação e intubação" }).click(); await page.waitForTimeout(250);
  const nomes = await page.locator("#rol .it .nm").allInnerTexts();
  checa("classe Sedação e intubação na tela da Pediatria: os seis itens na lista", nomes.join(", ") === "Fentanil, Cetamina, Midazolam — sedação, Etomidato, Rocurônio, Succinilcolina", nomes.join(" | "));
  /* Na tela: adulto */
  page.once("dialog", d => d.accept()); await page.click("#novoPac");
  await page.click("#modoAdu");
  await page.fill("#peso", "70");
  await page.fill("#busca", "metaraminol"); await page.waitForTimeout(250);
  c = await item(page, /^Metaraminol/);
  checa("metaraminol na tela: nome comercial, linha com a diluição e botão de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Aramin (confira forma e concentração)." && /METARAMINOL 0,5 MG \(1 ML DA SOLUÇÃO DE 0,5 MG\/ML/.test(await c.locator(".pslinha").first().innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await page.fill("#busca", "atenolol"); await page.waitForTimeout(250);
  c = await item(page, /^Atenolol/);
  checa("atenolol na tela: nome comercial e botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Angipress (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("atenolol: botão de receita gera o texto de uso oral", /^USO ORAL\n\n1\) Atenolol \d+ mg[^\n]*\n   Tomar 1 comprimido/.test(rx), JSON.stringify(rx));
  checa("lote 3 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* LOTE4-INICIO: a fotografia usa fotoLote2 e fotoTextosLote3 e confere tests/lote4-esperado.json e tests/lote4-textos.json */
const LOTE4 = {
  INJ: [],
  EMERG: ["Fenoterol"],
  ALTA: ["Salmeterol + fluticasona", "Formoterol + beclometasona", "Fluticasona + vilanterol", "Tiotrópio", "Umeclidínio + vilanterol", "Tiotrópio + olodaterol", "Fluticasona + umeclidínio + vilanterol",
    "Fluticasona nasal", "Mometasona nasal", "Benzidamina", "Triancinolona em orabase",
    "Clotrimazol creme", "Cetoconazol + betametasona", "Betametasona + gentamicina + tolnaftato + clioquinol", "Clobetasol", "Mometasona creme", "Desonida", "Colagenase", "Polissulfato de mucopolissacarídeo", "Ácido fusídico + betametasona", "Lidocaína + prilocaína",
    "Nistatina vaginal", "Clotrimazol vaginal", "Fenticonazol",
    "Moxifloxacino colírio", "Tobramicina + dexametasona colírio", "Cetotifeno colírio"],
  PED: {},
};
/* LOTE4-FIM */

async function testeLote4(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote4-esperado.json", await page.evaluate(fotoLote2, LOTE4), 300, "lote 4: classe, via, RENAME, apresentações, doses, linhas de conduta e receitas dos 28 itens batem com o conteúdo revisado");
  compara("lote4-textos.json", await page.evaluate(fotoTextosLote3, LOTE4), 200, "lote 4: indicação, cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(L => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0];
    const todos = L.EMERG.concat(L.ALTA);
    sai.faltam = todos.filter(n => ADULTO.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const rxs = n => { const m0 = adu(n); return m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]; };
    sai.semMarca = todos.filter(n => !marcasDe(adu(n)).length).join("; ");
    sai.fenoterol = linhasPS(efetivo(adu("Fenoterol")), 70).join(" | ") + " // rx: " + !!adu("Fenoterol").rx + " // emerg: " + ehEmerg(adu("Fenoterol").cat);
    sai.semRx = L.ALTA.filter(n => !rxs(n).every(x => x && x.nome && x.opc.length && x.opc.every(o => o[0] && typeof o[1] === "string" && o[1].length > 20)));
    sai.atm = L.ALTA.map(n => rxs(n).map((x, k) => x.ctrl ? n + (rxs(n).length > 1 ? "|" + k : "") + "=" + x.ctrl : "").filter(Boolean).join(";")).filter(Boolean).join("; ");
    /* Via de uso de cada receita, por classe */
    const USO = { "Respiratório (alta)": "INALATÓRIO", "Olhos": "OFTÁLMICO", "Urinário e ginecológico": "VAGINAL", "Pele e tópicos": "TÓPICO", "Procedimentos e profilaxias": "TÓPICO" };
    sai.usoErrado = L.ALTA.filter(n => { const m0 = adu(n), esp = n === "Triancinolona em orabase" ? "TÓPICO" : m0.cat === "Nariz e garganta" ? "NASAL" : USO[m0.cat]; return !rxs(n).every((x, k) => (x.uso || "ORAL") === (n === "Benzidamina" ? (k === 0 ? "ORAL" : "TÓPICO") : esp)); });
    sai.emergFora = L.ALTA.filter(n => ehEmerg(adu(n).cat));
    sai.cats = L.ALTA.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    /* Nenhum item do lote depende do peso; só o creme anestésico tem linha de conduta além do fenoterol */
    sai.pedePeso = todos.filter(n => precisaPeso(adu(n)));
    sai.comLinha = L.ALTA.filter(n => temPS(adu(n))).join(", ");
    sai.vazios = todos.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && m0.fx && m0.fx.length); });
    /* Texto de receita não pode contradizer a faixa de dose do próprio item. Vale mesmo quando a fotografia é regravada junto com o erro:
       - as vezes por dia da receita estão entre as que a faixa admite ("12/12 h", "2 a 3 vezes ao dia", "a cada 4–6 h", "à noite");
       - a quantidade por vez (jatos, inalações, acionamentos, gotas, pastilhas, aplicadores) está entre as que a faixa cita;
       - a duração da receita não passa da maior duração que a faixa cita;
       - o rótulo da opção anuncia a mesma frequência e a mesma duração do texto. */
    const norm = t => t.replace(/(\d+) em \1 horas/g, "$1/$1 h"), dias = (q, u) => q * (/semana/.test(u) ? 7 : 1);
    const admite = t => { const s = {}, add = (a, b) => { for (let v = Math.ceil(a); v <= Math.floor(b); v++) s[v] = 1; }, laco = (re, f) => { let m; while ((m = re.exec(t))) f(m); };
      laco(/(\d+)\/\1 h/g, m => add(24 / m[1], 24 / m[1])); laco(/a cada (\d+)–(\d+) h/g, m => add(24 / m[2], 24 / m[1]));
      laco(/(\d+) (?:a|ou) (\d+) vezes/g, m => add(+m[1], +m[2])); laco(/(\d+) ou mais vezes/g, m => add(+m[1], 24));
      laco(/(\d+) vez(?:es)?(?: ao dia|, se preciso)/g, m => add(+m[1], +m[1])); if (/à noite|dose única/.test(t)) add(1, 1); return s; };
    const maxDias = t => { let mx = 0, m; const re = /(\d+) (dias|semanas?)/g; while ((m = re.exec(t))) mx = Math.max(mx, dias(+m[1], m[2])); return mx; };
    const porDia = t => { let m; return (m = /(\d+)\/\1 h/.exec(t)) ? 24 / m[1] : (m = /(\d+) vez(?:es)? ao dia/.exec(t)) ? +m[1] : /à noite|dose única/.test(t) ? 1 : null; };
    const FAM = [/^(?:jatos?|inalaç(?:ão|ões)|doses?)$/, /^acionamentos?$/, /^gotas?$/, /^pastilhas?$/, /^aplicador(?:es)?$/], fam = p => FAM.findIndex(re => re.test(p));
    const qtds = t => { const s = {}; let m; const re = /(?:(\d+)–)?(\d+) ([a-zçãõ]+)/g; while ((m = re.exec(t))) { const f = fam(m[3]); if (f >= 0) for (let v = +(m[1] || m[2]); v <= +m[2]; v++) s[f + ":" + v] = 1; } return s; };
    const qtd1 = t => { let m; const re = /(\d+) ([a-zçãõ]+)/g; while ((m = re.exec(t))) if (fam(m[2]) >= 0) return [fam(m[2]) + ":" + m[1], m[0]]; return null; };
    sai.incoerentes = []; sai.nOpc = 0; sai.nQtd = 0;
    L.ALTA.forEach(n => { const fx = norm(adu(n).fx.map(x => x.join(": ")).join(" ; ")), adm = admite(fx), mxF = maxDias(fx), qF = qtds(fx);
      rxs(n).forEach(x => x.opc.forEach(o => { sai.nOpc++; const t = norm(o[1]), fr = porDia(t), d = /por (?:até )?(\d+) (dias|semanas?)/.exec(t), q = qtd1(t);
        const rot = o[0].replace(/(\d+)x\/dia/g, "$1 vezes ao dia").replace(/1 vezes/, "1 vez"), frR = /(\d+)\/\1 h|vez(?:es)? ao dia/.test(rot) ? porDia(rot) : null, dR = /(\d+) (dias|semanas?)/.exec(o[0]);
        if (fr != null && !adm[fr]) sai.incoerentes.push(n + " [" + o[0] + "]: " + fr + "x/dia na receita; a faixa admite " + (Object.keys(adm).join(", ") || "nenhuma"));
        if (q) { sai.nQtd++; if (!qF[q[0]]) sai.incoerentes.push(n + " [" + o[0] + "]: «" + q[1] + "» na receita não está na faixa de dose"); }
        if (d && mxF && dias(+d[1], d[2]) > mxF) sai.incoerentes.push(n + " [" + o[0] + "]: " + d[0] + " na receita; a faixa cita no máximo " + mxF + " dias");
        if (frR != null && fr != null && frR !== fr) sai.incoerentes.push(n + " [" + o[0] + "]: o rótulo diz " + frR + "x/dia e o texto " + fr + "x/dia");
        if (dR && d && dias(+dR[1], dR[2]) !== dias(+d[1], d[2])) sai.incoerentes.push(n + " [" + o[0] + "]: rótulo e texto com durações diferentes");
        /* O rótulo anuncia a mesma quantidade por vez do texto; o teto diário escrito na receita é o da faixa, e a dose vezes a frequência cabe nele. */
        const qR = qtd1(o[0]), teto = /no máximo (\d+) [a-zçãõ]+ por dia/.exec(t);
        if (qR && q && qR[0] !== q[0]) sai.incoerentes.push(n + " [" + o[0] + "]: o rótulo diz «" + qR[1] + "» e o texto «" + q[1] + "»");
        if (teto && fx.indexOf("máx. " + teto[1] + " ") < 0) sai.incoerentes.push(n + " [" + o[0] + "]: «" + teto[0] + "» na receita não é o teto da faixa");
        if (teto && q && fr != null && parseInt(q[1], 10) * fr > +teto[1]) sai.incoerentes.push(n + " [" + o[0] + "]: " + q[1] + " x " + fr + " ao dia passa do teto da própria receita (" + teto[1] + ")");
      })); });
    /* Toda concentração do nome da receita (o que vem antes do travessão) aparece na apresentação que o cartão mostra; "1%" vale por "10 mg/g". */
    const nums = t => { const s = {}; let m; const re = /(\d+(?:\.\d{3})*(?:,\d+)?)(%?)/g; while ((m = re.exec(t))) { s[m[1]] = 1; if (m[2]) s[String(Math.round(parseFloat(m[1].replace(",", ".")) * 10000) / 1000).replace(".", ",")] = 1; } return s; };
    sai.concFora = [];
    L.ALTA.forEach(n => { const m0 = adu(n); (m0.aps || [m0]).forEach(a => { const ap = m0.aps ? a.rot : m0.apres, na = nums(ap);
      Object.keys(nums(a.rx.nome.split(" — ")[0])).forEach(v => { if (!na[v]) sai.concFora.push(n + ": «" + v + "» de «" + a.rx.nome.slice(0, 60) + "» não está em «" + ap.slice(0, 60) + "»"); }); }); });
    /* A fotografia lê campos fixos do item. Um campo a mais (idade ou peso mínimos, que viram aviso no cartão) ou posto dentro de uma
       apresentação (faixa, cuidados, via ou aviso próprios, que no cartão substituem os do item) passaria sem ser visto. */
    const OK_ITEM = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "tags", "obs", "aps", "rx", "ps", "chave"], OK_AP = ["rot", "rx", "obsAp"], OK_RX = ["nome", "uso", "ctrl", "opc"];
    sai.camposFora = [];
    todos.forEach(n => { const m0 = adu(n), fora = (o, ok, onde) => Object.keys(o).forEach(k => { if (ok.indexOf(k) < 0) sai.camposFora.push(n + onde + ": " + k); });
      fora(m0, OK_ITEM, ""); if (m0.rx) fora(m0.rx, OK_RX, " (receita)");
      (m0.aps || []).forEach((a, k) => { fora(a, OK_AP, " (apresentação " + k + ")"); if (a.rx) fora(a.rx, OK_RX, " (receita da apresentação " + k + ")"); }); });
    /* Os 27 itens de alta ficam juntos e na ordem revisada, sem item a mais no meio; o total do adulto diz se entrou item fora da lista do lote. */
    const pos = L.ALTA.map(n => ADULTO.indexOf(adu(n)));
    sai.foraDeOrdem = L.ALTA.filter((n, k) => k > 0 && pos[k] !== pos[k - 1] + 1);
    sai.nAdulto = ADULTO.length;
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !ADULTO.some(m => m.nome === k) && !MEDS.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    /* Nome comercial de duas palavras digitado inteiro acha o item, e só ele (a palavra curta sozinha não casa com marca) */
    const acha = q => ADULTO.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome).join("; ");
    sai.buscaMarca = ["neo mistatin", "verutex b", "omcilon-a orabase", "relvar ellipta"].map(q => q + " = " + acha(q)).join(" | ");
    /* A frase só vale no início de palavra da marca, com 4 letras ou mais, e nunca no texto do item; termo solto de 1 letra não casa com marca. */
    sai.buscaNao = ["erutex b", "n o", "pomada 0"].map(q => q + " = " + acha(q)).join(" | ") + " | b acha Fenoterol: " + (acha("b").split("; ").indexOf("Fenoterol") >= 0);
    /* Receita real: um inalador, um colírio com antibiótico, um creme vaginal e um tópico, cada um na sua via */
    const SEL = ["A:Tiotrópio", "A:Moxifloxacino colírio", "A:Fenticonazol|1", "A:Colagenase|2", "A:Benzidamina|0", "A:Fluticasona nasal|1"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE4);
  checa("lote 4: os 28 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 4: todos os itens têm nome comercial", r.semMarca === "", r.semMarca);
  checa("lote 4: fenoterol fica na emergência, com as duas linhas de conduta (dose da bula e dose de protocolo) e sem receita", r.fenoterol === "FENOTEROL 1,25 MG (5 GOTAS) + SF 0,9% 3 ML EM NEBULIZAÇÃO (MÁXIMO POR DOSE NA BULA; A BULA LIMITA O TOTAL A 8 GOTAS POR DIA, COM INTERVALO MÍNIMO DE 4 H) | FENOTEROL 2,5 MG (10 GOTAS) + SF 0,9% 3 ML EM NEBULIZAÇÃO A CADA 20 MIN NA 1ª HORA (DOSE DE PROTOCOLO, ACIMA DA BULA) // rx: false // emerg: true", r.fenoterol);
  checa("lote 4: os 27 itens de alta têm receita em todas as apresentações", r.semRx.length === 0, r.semRx.join(", "));
  checa("lote 4: receita de antimicrobiano só nos cinco que têm antibiótico (gentamicina, cloranfenicol, ácido fusídico, moxifloxacino, tobramicina)", r.atm === "Betametasona + gentamicina + tolnaftato + clioquinol=atm; Colagenase|2=atm; Ácido fusídico + betametasona=atm; Moxifloxacino colírio=atm; Tobramicina + dexametasona colírio=atm", r.atm);
  checa("lote 4: cada receita sai na via de uso da sua classe (inalatório, nasal, oftálmico, vaginal, tópico; benzidamina: pastilha oral, colutório e spray tópicos)", r.usoErrado.length === 0, r.usoErrado.join(", "));
  checa("lote 4: itens de alta fora das classes de emergência, nas seis classes previstas", r.emergFora.length === 0 && r.cats === "Respiratório (alta) | Nariz e garganta | Pele e tópicos | Procedimentos e profilaxias | Urinário e ginecológico | Olhos", r.emergFora.join(", ") + " / " + r.cats);
  checa("lote 4 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 4: nenhum item pede peso; além do fenoterol, só o creme anestésico tem linha de conduta", r.pedePeso.length === 0 && r.comLinha === "Lidocaína + prilocaína", r.pedePeso.join(", ") + " / " + r.comLinha);
  checa("lote 4: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 4: frequência, quantidade por vez e duração de cada opção de receita cabem na faixa de dose do item, e o rótulo da opção diz o mesmo que o texto", r.incoerentes.length === 0 && r.nOpc === 49 && r.nQtd === 28, r.nOpc + " opções, " + r.nQtd + " com quantidade; " + r.incoerentes.join(" || "));
  checa("lote 4: as concentrações do nome de cada receita são as da apresentação mostrada no cartão", r.concFora.length === 0, r.concFora.join(" || "));
  checa("lote 4: nenhum campo fora dos que a fotografia confere, nem campo do item posto dentro de uma apresentação", r.camposFora.length === 0, r.camposFora.join("; "));
  checa("lote 4: os itens de alta ficam juntos e na ordem revisada, e o adulto segue com 340 itens (item novo entra na lista LOTE4 e na fotografia)", r.foraDeOrdem.length === 0 && r.nAdulto === 340, r.foraDeOrdem.join(", ") + " / " + r.nAdulto + " itens");
  checa("lote 4: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 4: nome comercial de duas palavras digitado inteiro na busca acha o item, e só ele", r.buscaMarca === "neo mistatin = Nistatina vaginal | verutex b = Ácido fusídico + betametasona | omcilon-a orabase = Triancinolona em orabase | relvar ellipta = Fluticasona + vilanterol", r.buscaMarca);
  checa("lote 4: a frase de marca só casa no início de palavra da marca, com 4 letras ou mais, e não no texto do item", r.buscaNao === "erutex b =  | n o =  | pomada 0 =  | b acha Fenoterol: false", r.buscaNao);
  checa("lote 4, receita: uma parte só, com oral, inalatório, nasal, oftálmico, tópico e vaginal nessa ordem e numeração seguida", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Cloridrato de benzidamina 3 mg, pastilha[\s\S]*\n\n\nUSO INALATÓRIO\n\n2\) Brometo de tiotrópio[\s\S]*\n\n\nUSO NASAL\n\n3\) Furoato de fluticasona 27,5 mcg[\s\S]*\n\n\nUSO OFTÁLMICO\n\n4\) Cloridrato de moxifloxacino[\s\S]*\n\n\nUSO TÓPICO\n\n5\) Colagenase 0,6 U\/g \+ cloranfenicol[\s\S]*\n\n\nUSO VAGINAL\n\n6\) Nitrato de fenticonazol 600 mg, óvulo vaginal[^\n]*\n   Introduzir 1 óvulo por via vaginal à noite, ao deitar, em dose única\.$/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "seretide"); await page.waitForTimeout(250);
  let c = await item(page, /^Salmeterol \+ fluticasona/);
  checa("salmeterol + fluticasona na tela: achado pela marca, com nome comercial e botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Seretide, Combiwave (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("salmeterol + fluticasona: a receita sai como uso inalatório, com a primeira apresentação (25 + 125 mcg)", /^USO INALATÓRIO\n\n1\) Xinafoato de salmeterol 25 mcg \+ propionato de fluticasona 125 mcg por dose[^\n]*\n   Aplicar 2 jatos, de preferência com espaçador, de 12 em 12 horas/.test(rx), JSON.stringify(rx));
  await page.fill("#busca", "fenoterol"); await page.waitForTimeout(250);
  c = await item(page, /^Fenoterol/);
  checa("fenoterol na tela: marca Berotec, aviso de dose acima da bula e botão de conduta, sem receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Berotec (confira forma e concentração)." && /Dose de protocolo, acima da bula/.test(await c.innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 500));
  await page.fill("#busca", "tobradex"); await page.waitForTimeout(250);
  c = await item(page, /^Tobramicina \+ dexametasona colírio/);
  checa("tobramicina + dexametasona na tela: aviso de corticoide ocular e nomes comerciais", /Corticoide ocular: só com diagnóstico firmado/.test(await c.innerText()) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Tobradex, Tobracort (confira forma e concentração).", (await c.innerText()).slice(0, 400));
  checa("lote 4 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* LOTE5-INICIO: a fotografia usa fotoLote2 e fotoTextosLote3 e confere tests/lote5-esperado.json e tests/lote5-textos.json */
const LOTE5 = {
  INJ: [], EMERG: [],
  ALTA: ["Simeticona"],   // adulto: o número de gotas depende da marca (Luftal 13, Flagass 16, Mylicon 7)
  /* Pediatria: nome -> pares [peso em kg, idade em meses] fotografados (limites de faixa incluídos) */
  PED: {
    "Cetoprofeno gotas": [[10, 11], [10, 12], [18, 60], [24.4, 83], [24.6, 83], [30, 83], [30, 84], [40, 143], [40, 144], [18, null], [30, null]],
    "Fexofenadina": [[8, 5], [8, 6], [11, 23], [11, 24], [10, 30], [10.5, 30], [10.6, 30], [30, 143], [30, 144], [20, null], [10, null]],
    "Beclometasona spray — manutenção": [[20, 72], [20, null]],
    "Fluticasona spray — manutenção": [[9, 11], [9, 12], [15, 47], [15, 48], [50, 192], [60, 203], [60, 204], [20, null]],
    "Salmeterol + fluticasona": [[15, 47], [15, 48], [20, null]],
    "Formoterol + budesonida 6 + 100 mcg": [[15, 47], [15, 48], [40, 143], [40, 144], [20, null]],
    "Montelucaste": [[7, 5], [7, 6], [11, 23], [11, 24], [20, 71], [20, 72], [50, 179], [50, 180], [20, null]],
    "Ambroxol": [[5, 6], [10, 23], [10, 24], [20, 71], [20, 72], [40, 143], [40, 144], [45, 155], [45, 156], [20, null]],
    "Mometasona spray nasal": [[12, 23], [12, 24], [40, 143], [40, 144], [20, null]],
    "Fluticasona spray nasal": [[12, 23], [12, 24], [15, 47], [15, 48], [40, 143], [40, 144], [20, null]],
    "Tobramicina colírio": [[4, 1], [5, 2], [20, null]],
    "Cetotifeno colírio": [[14, 35], [14, 36], [20, null]],
    "Ciprofloxacino + hidrocortisona otológico": [[9, 11], [9, 12], [20, null]],
    "Lidocaína + prilocaína": [[4, 2], [5, 3], [9, 11], [9, 12], [20, 71], [20, 72], [40, 143], [40, 144], [20, null]],
    "Desonida creme": [[5, 2], [5, 3], [20, null]],
    "Mometasona creme": [[12, 23], [12, 24], [20, null]],
  },
  TOP: ["Óxido de zinco + vitaminas A e D pomada", "Dexpantenol 5% pomada", "Mupirocina 2% pomada"],
};
/* Doses conferidas nas bulas, escritas por inteiro: [item, apresentação, peso, idade em meses ou null, cartão inteiro, título da receita, texto inteiro da receita].
   Não sai da fotografia: se o app e a fotografia forem regravados com o mesmo erro, estas listas ainda o pegam. Mudou de propósito? Conferir na bula e corrigir aqui à mão. */
const LOTE5_EXATO = [
  ["Cetoprofeno gotas",0,7.4,24,"Dose: 7 gotas (7 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 7 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,10.5,24,"Dose: 11 gotas (11 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 11 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,18,60,"Dose: 18 gotas (18 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 18 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,30,83,"Dose: 25 gotas (25 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 25 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,22,84,"Dose: 25 gotas (25 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 25 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,40,143,"Dose: 25 gotas (25 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 25 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,40,144,"Dose (de adulto): 50 gotas (50 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 50 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,45,150,"Dose (de adulto): 50 gotas (50 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 50 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,18,null,"1–6 anos (1 gota/kg): 18 gotas (18 mg) | 7–11 anos: 25 gotas (25 mg) | ≥ 12 anos (dose de adulto): 50 gotas (50 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar [18 gotas se 1–6 anos | 25 gotas se 7–11 anos | 50 gotas se ≥ 12 anos], diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Cetoprofeno gotas",0,14,36,"Dose: 14 gotas (14 mg) | Frequência: a cada 6–8 h","Cetoprofeno 20 mg/mL, solução oral (gotas)","Dar 14 gotas, diluídas em um pouco de água, por via oral de 8 em 8 horas, se dor, por até 3 dias."],
  ["Mometasona spray nasal",0,40,143.9,"Dose: 1 jato em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fexofenadina",0,11,23.9,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,9,6,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,11,23,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,11,24,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10,30,"Dose (até 10,5 kg): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10.5,30,"Dose (até 10,5 kg): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10.6,30,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,30,143,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,30,144,"Dose: a partir de 12 anos: usar o comprimido","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","[≥ 12 anos: usar o comprimido de 120 ou de 180 mg, 1 vez ao dia]"],
  ["Fexofenadina",0,20,null,"6 meses a < 2 anos (só urticária), ou até 10,5 kg: 15 mg (2,5 mL), 12/12 h | 2–11 anos, com mais de 10,5 kg: 30 mg (5 mL), 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar [2,5 mL se 6 meses a < 2 anos ou até 10,5 kg | 5 mL se 2–11 anos com mais de 10,5 kg] por via oral de 12 em 12 horas por 7 dias. Agitar o frasco antes de usar."],
  ["Fexofenadina",1,40,144,"Dose: 1 comprimido (120 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 120 mg, comprimido","Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias."],
  ["Fexofenadina",1,20,null,"Dose: 1 comprimido (120 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 120 mg, comprimido","[só a partir de 12 anos] Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias."],
  ["Fexofenadina",2,40,144,"Dose: 1 comprimido (180 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 180 mg, comprimido","Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias."],
  ["Fexofenadina",2,20,null,"Dose: 1 comprimido (180 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 180 mg, comprimido","[só a partir de 12 anos] Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias."],
  ["Beclometasona spray — manutenção",0,20,72,"Dose inicial: 2 jatos (100 mcg) de 12/12 h | Teto de bula na criança: 8 jatos por dia (400 mcg), em 2 a 4 tomadas","Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Beclometasona spray — manutenção",0,20,null,"Dose inicial: 2 jatos (100 mcg) de 12/12 h | Teto de bula na criança: 8 jatos por dia (400 mcg), em 2 a 4 tomadas","Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,10,12,"Dose: 2 jatos (100 mcg) | Frequência: 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador e máscara, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,15,47,"Dose: 2 jatos (100 mcg) | Frequência: 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador e máscara, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,15,48,"Dose: 1 a 4 jatos (50–200 mcg), conforme a gravidade | Frequência: 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 1 jato, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. [bula: de 1 a 4 jatos por vez, conforme a gravidade] Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,60,203,"Dose: 1 a 4 jatos (50–200 mcg), conforme a gravidade | Frequência: 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 1 jato, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. [bula: de 1 a 4 jatos por vez, conforme a gravidade] Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,60,204,"Dose (> 16 anos): 100 a 1.000 mcg, conforme a gravidade (2 jatos ou mais; para doses altas, usar o spray de 250 mcg) | Frequência: 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. [bula, acima de 16 anos: 100 a 1.000 mcg por vez, conforme a gravidade] Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Fluticasona spray — manutenção",0,20,null,"1 a 4 anos: 2 jatos (100 mcg) de 12/12 h | 4 a 16 anos: 1 a 4 jatos (50–200 mcg) de 12/12 h | > 16 anos: 100 a 1.000 mcg de 12/12 h","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar [2 jatos, com espaçador e máscara, se 1 a 3 anos | 1 jato, com espaçador, de 4 a 16 anos (bula: 1 a 4 jatos) | 2 jatos, com espaçador, se > 16 anos], de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",0,15,48,"Dose: 2 jatos (50 + 100 mcg) | Frequência: 12/12 h","Xinafoato de salmeterol 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",0,20,null,"Dose: 2 jatos (50 + 100 mcg) | Frequência: 12/12 h","Xinafoato de salmeterol 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","Aplicar 2 jatos, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",1,15,48,"Dose: 1 inalação (50 + 100 mcg) | Frequência: 12/12 h","Xinafoato de salmeterol 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",1,20,null,"Dose: 1 inalação (50 + 100 mcg) | Frequência: 12/12 h","Xinafoato de salmeterol 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,15,48,"Manutenção em dose fixa: 1–2 inalações de 12/12 h (máx. 4 por dia) | Manutenção e alívio com o mesmo inalador: 1 inalação 1x/dia + 1 inalação se sintomas; no máximo 4 de uma vez; mais de 4 por dia só por pouco tempo (até 8)","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Manter o salbutamol para alívio das crises. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,40,143,"Manutenção em dose fixa: 1–2 inalações de 12/12 h (máx. 4 por dia) | Manutenção e alívio com o mesmo inalador: 1 inalação 1x/dia + 1 inalação se sintomas; no máximo 4 de uma vez; mais de 4 por dia só por pouco tempo (até 8)","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Manter o salbutamol para alívio das crises. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,40,144,"Manutenção em dose fixa: 1–2 inalações, 1 ou 2 vezes ao dia | Manutenção e alívio com o mesmo inalador: 2 inalações por dia + 1 inalação se sintomas; no máximo 6 de uma vez; mais de 8 por dia só por pouco tempo (até 12)","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Manter o salbutamol para alívio das crises. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,20,null,"4–11 anos: manutenção em dose fixa: 1–2 inalações de 12/12 h (máx. 4 por dia) | 4–11 anos: manutenção e alívio com o mesmo inalador: 1 inalação 1x/dia + 1 inalação se sintomas; no máximo 4 de uma vez; mais de 4 por dia só por pouco tempo (até 8) | ≥ 12 anos: manutenção em dose fixa: 1–2 inalações, 1 ou 2 vezes ao dia | ≥ 12 anos: manutenção e alívio com o mesmo inalador: 2 inalações por dia + 1 inalação se sintomas; no máximo 6 de uma vez; mais de 8 por dia só por pouco tempo (até 12)","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Manter o salbutamol para alívio das crises. Uso contínuo até a reavaliação."],
  ["Montelucaste",0,7,5,"Dose: nesta idade: não usar abaixo de 6 meses","Montelucaste de sódio 4 mg, granulado (sachê)","[apresentação fora da faixa de idade; nesta idade: não usar abaixo de 6 meses]"],
  ["Montelucaste",0,8,6,"Dose: 1 sachê (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, granulado (sachê)","Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite, direto na boca ou misturado a uma colher de alimento pastoso frio ou em temperatura ambiente. Dar logo depois de abrir o sachê. Uso contínuo até a reavaliação."],
  ["Montelucaste",0,20,71,"Dose: 1 sachê (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, granulado (sachê)","Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite, direto na boca ou misturado a uma colher de alimento pastoso frio ou em temperatura ambiente. Dar logo depois de abrir o sachê. Uso contínuo até a reavaliação."],
  ["Montelucaste",0,20,72,"Dose: nesta idade: comprimido mastigável de 5 mg","Montelucaste de sódio 4 mg, granulado (sachê)","[apresentação fora da faixa de idade; nesta idade: comprimido mastigável de 5 mg]"],
  ["Montelucaste",0,20,null,"Dose: 1 sachê (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, granulado (sachê)","[só 6 meses a 5 anos] Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite, direto na boca ou misturado a uma colher de alimento pastoso frio ou em temperatura ambiente. Dar logo depois de abrir o sachê. Uso contínuo até a reavaliação."],
  ["Montelucaste",1,7,5,"Dose: nesta idade: não usar abaixo de 6 meses","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: não usar abaixo de 6 meses]"],
  ["Montelucaste",1,8,6,"Dose: nesta idade: sachê de granulado de 4 mg","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: sachê de granulado de 4 mg]"],
  ["Montelucaste",1,11,23,"Dose: nesta idade: sachê de granulado de 4 mg","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: sachê de granulado de 4 mg]"],
  ["Montelucaste",1,12,24,"Dose: 1 comprimido mastigável (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",1,20,72,"Dose: nesta idade: comprimido mastigável de 5 mg","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: comprimido mastigável de 5 mg]"],
  ["Montelucaste",1,20,null,"Dose: 1 comprimido mastigável (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, comprimido mastigável","[só 2 a 5 anos] Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",2,11,23,"Dose: nesta idade: sachê de granulado de 4 mg","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: sachê de granulado de 4 mg]"],
  ["Montelucaste",2,12,24,"Dose: nesta idade: sachê de granulado ou comprimido mastigável de 4 mg","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: sachê de granulado ou comprimido mastigável de 4 mg]"],
  ["Montelucaste",2,20,71,"Dose: nesta idade: sachê de granulado ou comprimido mastigável de 4 mg","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: sachê de granulado ou comprimido mastigável de 4 mg]"],
  ["Montelucaste",2,20,72,"Dose: 1 comprimido mastigável (5 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 5 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",2,50,179,"Dose: 1 comprimido mastigável (5 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 5 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",2,50,180,"Dose: nesta idade: comprimido de 10 mg","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa de idade; nesta idade: comprimido de 10 mg]"],
  ["Montelucaste",2,20,null,"Dose: 1 comprimido mastigável (5 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 5 mg, comprimido mastigável","[só 6 a 14 anos] Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",3,50,179,"Dose: nesta idade: comprimido mastigável de 5 mg","Montelucaste de sódio 10 mg, comprimido revestido","[apresentação fora da faixa de idade; nesta idade: comprimido mastigável de 5 mg]"],
  ["Montelucaste",3,50,180,"Dose: 1 comprimido (10 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 10 mg, comprimido revestido","Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Montelucaste",3,20,null,"Dose: 1 comprimido (10 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 10 mg, comprimido revestido","[só a partir de 15 anos] Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Uso contínuo até a reavaliação."],
  ["Ambroxol",0,5,6,"Dose: 7,5 mg (2,5 mL) | Frequência: 2x/dia | Pela regra de 0,5 mg/kg (bula): 2,4 mg (0,8 mL), 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL por via oral de 12 em 12 horas por 5 dias."],
  ["Ambroxol",0,10,23,"Dose: 7,5 mg (2,5 mL) | Frequência: 2x/dia | Pela regra de 0,5 mg/kg (bula): 5,1 mg (1,7 mL), 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL por via oral de 12 em 12 horas por 5 dias."],
  ["Ambroxol",0,10,24,"Dose: 7,5 mg (2,5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,20,71,"Dose: 7,5 mg (2,5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,20,72,"Dose: 15 mg (5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 5 mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,45,155,"Dose: 15 mg (5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 5 mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,45,156,"Dose: a partir de 13 anos: usar o xarope adulto","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","[a partir de 13 anos: usar o xarope adulto]"],
  ["Ambroxol",0,20,null,"< 2 anos: 7,5 mg (2,5 mL), 2x/dia | 2–5 anos: 7,5 mg (2,5 mL), 3x/dia | 6–12 anos: 15 mg (5 mL), 3x/dia","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar [2,5 mL de 12 em 12 horas se < 2 anos | 2,5 mL de 8 em 8 horas se 2–5 anos | 5 mL de 8 em 8 horas se 6–12 anos], por via oral, por 5 dias."],
  ["Ambroxol",1,45,155,"Dose: 30 mg (5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","Tomar 5 mL por via oral 3 vezes ao dia por 5 dias."],
  ["Ambroxol",1,45,156,"Dose: 30 mg (5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","Tomar 5 mL por via oral 3 vezes ao dia por 5 dias."],
  ["Ambroxol",1,20,null,"Dose: 30 mg (5 mL) | Frequência: 3x/dia","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","[só a partir de 13 anos] Tomar 5 mL por via oral 3 vezes ao dia por 5 dias."],
  ["Mometasona spray nasal",0,12,24,"Dose: 1 jato em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,40,143,"Dose: 1 jato em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,40,144,"Dose: 2 jatos em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,20,null,"2–11 anos: 1 jato em cada narina 1x/dia | ≥ 12 anos: 2 jatos em cada narina 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar [1 jato se 2–11 anos | 2 jatos se ≥ 12 anos] em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,12,24,"Dose: 1 jato em cada narina (sem resposta, 2 jatos) | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,40,143,"Dose: 1 jato em cada narina (sem resposta, 2 jatos) | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,40,144,"Dose: 2 jatos em cada narina | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,20,null,"2–11 anos: 1 jato em cada narina 1x/dia (sem resposta, 2 jatos) | ≥ 12 anos: 2 jatos em cada narina 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar [1 jato se 2–11 anos | 2 jatos se ≥ 12 anos] em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,15,48,"Dose: 1 jato em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 2 jatos em cada narina por dia","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,40,143,"Dose: 1 jato em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 2 jatos em cada narina por dia","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,40,144,"Dose: 2 jatos em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 4 jatos em cada narina por dia","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,20,null,"4–11 anos: 1 jato em cada narina 1x/dia (máx. 2 jatos em cada narina por dia) | ≥ 12 anos: 2 jatos em cada narina 1x/dia (máx. 4 jatos em cada narina por dia)","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar [1 jato se 4–11 anos | 2 jatos se ≥ 12 anos] em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Tobramicina colírio",0,5,2,"Dose: 1–2 gotas no olho afetado a cada 4 h | Casos graves: 2 gotas de hora em hora até melhorar; depois, espaçar","Tobramicina 3 mg/mL, solução oftálmica — 1 frasco","Pingar 1 gota no olho afetado de 4 em 4 horas (enquanto acordado) por 7 dias. Não encostar o bico do frasco no olho."],
  ["Tobramicina colírio",0,20,null,"Dose: 1–2 gotas no olho afetado a cada 4 h | Casos graves: 2 gotas de hora em hora até melhorar; depois, espaçar","Tobramicina 3 mg/mL, solução oftálmica — 1 frasco","Pingar 1 gota no olho afetado de 4 em 4 horas (enquanto acordado) por 7 dias. Não encostar o bico do frasco no olho."],
  ["Cetotifeno colírio",0,14,36,"Dose: 1 gota em cada olho 2 vezes ao dia, pela manhã e à noite | Máx.: 4 vezes ao dia","Fumarato de cetotifeno 0,25 mg/mL, solução oftálmica — 1 frasco","Pingar 1 gota em cada olho 2 vezes ao dia, pela manhã e à noite, enquanto durarem os sintomas, até o retorno."],
  ["Cetotifeno colírio",0,20,null,"Dose: 1 gota em cada olho 2 vezes ao dia, pela manhã e à noite | Máx.: 4 vezes ao dia","Fumarato de cetotifeno 0,25 mg/mL, solução oftálmica — 1 frasco","Pingar 1 gota em cada olho 2 vezes ao dia, pela manhã e à noite, enquanto durarem os sintomas, até o retorno."],
  ["Ciprofloxacino + hidrocortisona otológico",0,9,12,"Dose: 3 gotas no ouvido afetado | Frequência: 12/12 h, por 7 dias","Cloridrato de ciprofloxacino 2 mg/mL + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco","Agitar o frasco e pingar 3 gotas no ouvido afetado de 12 em 12 horas por 7 dias. Não molhar o ouvido."],
  ["Ciprofloxacino + hidrocortisona otológico",0,20,null,"Dose: 3 gotas no ouvido afetado | Frequência: 12/12 h, por 7 dias","Cloridrato de ciprofloxacino 2 mg/mL + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco","Agitar o frasco e pingar 3 gotas no ouvido afetado de 12 em 12 horas por 7 dias. Não molhar o ouvido."],
  ["Lidocaína + prilocaína",0,4,0,"Dose máxima: até 1 g em 10 cm²; não passar de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 1 g (um quinto da bisnaga) e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,4,2,"Dose máxima: até 1 g em 10 cm²; não passar de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 1 g (um quinto da bisnaga) e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,5,3,"Dose máxima: até 2 g em 20 cm²; cerca de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 2 g (menos da metade da bisnaga) e retirar depois de cerca de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,9,11,"Dose máxima: até 2 g em 20 cm²; cerca de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 2 g (menos da metade da bisnaga) e retirar depois de cerca de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,9,12,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,60,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,71,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,72,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,30,100,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,40,143,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,40,144,"Dose (≥ 12 anos): camada espessa, cerca de 1,5–2 g por 10 cm², sob curativo oclusivo, por no mínimo 1 h (máx. 5 h)","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,null,"0–2 meses: até 1 g em 10 cm²; não passar de 1 h | 3–11 meses: até 2 g em 20 cm²; cerca de 1 h | 1–5 anos: até 10 g em 100 cm²; de 1 a 5 h | 6–11 anos: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. [quantidade máxima: 1 g até 2 meses | 2 g de 3 a 11 meses | 10 g de 1 a 5 anos | 20 g de 6 a 11 anos] Não aplicar em pele ferida."],
  ["Desonida creme",0,5,3,"Dose: fina camada 1 vez ao dia","Desonida 0,5 mg/g, creme","Aplicar fina camada na área afetada 1 vez ao dia por 7 dias."],
  ["Desonida creme",0,20,null,"Dose: fina camada 1 vez ao dia","Desonida 0,5 mg/g, creme","Aplicar fina camada na área afetada 1 vez ao dia por 7 dias."],
  ["Mometasona creme",0,12,24,"Dose: fina camada 1 vez ao dia, sem curativo fechado","Furoato de mometasona 1 mg/g, creme","Aplicar fina camada na área afetada 1 vez ao dia por 7 dias."],
  ["Mometasona creme",0,20,null,"Dose: fina camada 1 vez ao dia, sem curativo fechado","Furoato de mometasona 1 mg/g, creme","Aplicar fina camada na área afetada 1 vez ao dia por 7 dias."],
];
const LOTE5_FIXO = {
  "Cetoprofeno gotas": {"ap":["Solução oral 20 mg/mL (20 gotas/mL; 1 gota = 1 mg)"],"rx":["Cetoprofeno 20 mg/mL, solução oral (gotas)"],"tags":["Contraindicado na suspeita de dengue (bula)"],"marcas":["Profenid","Cetofenid"]},
  "Fexofenadina": {"ap":["Suspensão oral 6 mg/mL","Comprimido 120 mg (≥ 12 anos)","Comprimido 180 mg (≥ 12 anos)"],"rx":["Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Cloridrato de fexofenadina 120 mg, comprimido","Cloridrato de fexofenadina 180 mg, comprimido"],"tags":[],"marcas":["Allegra","Altiva","Allexofedrin"]},
  "Beclometasona spray — manutenção": {"ap":["Aerossol de 50 mcg por jato (200 doses), com espaçador"],"rx":["Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco"],"tags":[],"marcas":["Clenil HFA"]},
  "Fluticasona spray — manutenção": {"ap":["Aerossol de 50 mcg por jato (120 doses), com espaçador"],"rx":["Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco"],"tags":[],"marcas":["Flixotide"]},
  "Salmeterol + fluticasona": {"ap":["Spray 25 + 50 mcg/jato, com espaçador","Pó (Diskus) 50 + 100 mcg/dose"],"rx":["Xinafoato de salmeterol 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","Xinafoato de salmeterol 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador"],"tags":[],"marcas":["Seretide","Combiwave"]},
  "Formoterol + budesonida 6 + 100 mcg": {"ap":["Pó para inalação de 6 + 100 mcg por dose (inalador multidose)"],"rx":["Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador"],"tags":[],"marcas":["Symbicort Turbuhaler","Alenia"]},
  "Montelucaste": {"ap":["Sachê de granulado 4 mg (6 meses a 5 anos)","Comprimido mastigável 4 mg (2 a 5 anos)","Comprimido mastigável 5 mg (6 a 14 anos)","Comprimido 10 mg (a partir de 15 anos)"],"rx":["Montelucaste de sódio 4 mg, granulado (sachê)","Montelucaste de sódio 4 mg, comprimido mastigável","Montelucaste de sódio 5 mg, comprimido mastigável","Montelucaste de sódio 10 mg, comprimido revestido"],"tags":[],"marcas":["Singulair","Montelair","Piemonte"]},
  "Ambroxol": {"ap":["Xarope pediátrico 15 mg/5 mL (3 mg/mL)","Xarope adulto 30 mg/5 mL (a partir de 13 anos)"],"rx":["Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto"],"tags":[],"marcas":["Mucosolvan"]},
  "Mometasona spray nasal": {"ap":["Suspensão nasal de 50 mcg por jato (60 ou 120 doses)"],"rx":["Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco"],"tags":[],"marcas":["Nasonex"]},
  "Fluticasona spray nasal": {"ap":["Furoato 27,5 mcg/jato (≥ 2 anos)","Propionato 50 mcg/jato (≥ 4 anos)"],"rx":["Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco"],"tags":[],"marcas":["Avamys","Flixonase","Plurair"]},
  "Tobramicina colírio": {"ap":["Solução oftálmica 0,3% (3 mg/mL)"],"rx":["Tobramicina 3 mg/mL, solução oftálmica — 1 frasco"],"tags":[],"marcas":["Tobrex"]},
  "Cetotifeno colírio": {"ap":["Solução oftálmica de 0,25 mg/mL (5 mL)"],"rx":["Fumarato de cetotifeno 0,25 mg/mL, solução oftálmica — 1 frasco"],"tags":[],"marcas":["Octifen"]},
  "Ciprofloxacino + hidrocortisona otológico": {"ap":["Suspensão otológica de 2 mg/mL + 10 mg/mL"],"rx":["Cloridrato de ciprofloxacino 2 mg/mL + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco"],"tags":[],"marcas":["Otociriax"]},
  "Lidocaína + prilocaína": {"ap":["Creme de 25 mg/g + 25 mg/g (bisnaga de 5 g, com curativos oclusivos)"],"rx":["Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g"],"tags":["Prematuros (< 37 semanas): não usar"],"marcas":["Emla","Medicaína"]},
  "Desonida creme": {"ap":["Creme, pomada ou gel creme 0,05% (0,5 mg/g)"],"rx":["Desonida 0,5 mg/g, creme"],"tags":[],"marcas":["Adinos"]},
  "Mometasona creme": {"ap":["Furoato de mometasona 0,1% (1 mg/g), creme ou pomada"],"rx":["Furoato de mometasona 1 mg/g, creme"],"tags":[],"marcas":["Topison"]},
};
const LOTE5_TOPICOS = [
  ["Óxido de zinco + vitaminas A e D pomada","Proteção da pele contra assaduras (dermatite de fraldas): camada generosa a cada troca de fralda, sobre a pele limpa. O Hipoglós contém lanolina e óleo de amendoim.","TÓPICO","Aplicar uma camada sobre a pele limpa da área das fraldas a cada troca.",["Hipoglós"]],
  ["Dexpantenol 5% pomada","Prevenção e tratamento da dermatite de fraldas: uma camada a cada troca de fralda, sobre a pele limpa. Sem restrição de idade na bula.","TÓPICO","Aplicar uma camada sobre a pele limpa da área das fraldas a cada troca.",["Bepantriz","Cicatenol","Depantex"]],
  ["Mupirocina 2% pomada","Impetigo localizado, foliculite e furunculose: até 3x/dia, por no máximo 10 dias. Lesões extensas ou múltiplas pedem antibiótico oral. Não usar dentro do nariz nem em feridas abertas extensas (a base de polietilenoglicol é absorvida; cautela na doença renal).","TÓPICO","Aplicar fina camada na lesão, após limpeza com água e sabão, 3 vezes ao dia por 7 dias.",["Bactroban","Bacrocin"]],
];
const LOTE5_SIM = {"fx":[["Gotas 75 mg/mL","3 vezes ao dia; o número de gotas muda com a marca: Luftal (25 gotas/mL), 13 gotas; Flagass (30 gotas/mL), 16 gotas; Mylicon (11 a 12 gotas/mL), 7 gotas"],["Cápsula 125 mg","1 cápsula até 4 vezes ao dia"],["Máx.","500 mg/dia"]],"ps":["Simeticona 13 gotas VO (Luftal; Flagass: 16 gotas; Mylicon: 7 gotas)"],"rx":{"nome":"Simeticona 75 mg/mL, emulsão oral (gotas)","opc":[["13 gotas 3x/dia (Luftal)","Tomar 13 gotas por via oral 3 vezes ao dia, após as refeições. [dose do Luftal (25 gotas/mL); Flagass: 16 gotas; Mylicon: 7 gotas]"],["16 gotas 3x/dia (Flagass)","Tomar 16 gotas por via oral 3 vezes ao dia, após as refeições. [dose do Flagass (30 gotas/mL); Luftal: 13 gotas; Mylicon: 7 gotas]"]]},"fonte":"bulas Luftal, Flagass e Mylicon (cópias).","cap":{"rot":"Cápsula gelatinosa 125 mg","ps":["Simeticona 125 mg (1 cáps) VO"],"rx":{"nome":"Simeticona 125 mg, cápsula gelatinosa","opc":[["3x/dia após as refeições","Tomar 1 cápsula por via oral 3 vezes ao dia, após as refeições."]]}},"obs":"Não é absorvida; sem contraindicações relevantes além de obstrução ou perfuração intestinal.","ind":"Excesso de gases e distensão abdominal.","marcas":["Luftal","Flagass","Mylicon"]};
/* Frases de segurança que os cuidados de cada item têm de conter (idade de bula, contraindicação, aviso). */
const LOTE5_OBS = {
  "Cetoprofeno gotas": ["Contraindicado em menores de 1 ano e na suspeita de dengue", "evitar na varicela", "máx. 300 mg/dia", "o app limita a dose a 25 gotas", "acima de 1 ano, 1 gota por kg; de 7 a 11 anos, 25 gotas; adulto, 50 gotas; a cada 6 ou 8 horas", "em adolescente de baixo peso, considerar 25 gotas", "por prudência, evitar na varicela e reavaliar se a febre ou a dor persistirem", "evitar na desidratação e na doença renal, na úlcera ou sangramento digestivo e na asma ou alergia desencadeada por AAS ou anti-inflamatórios"],
  "Fexofenadina": ["Contraindicada abaixo de 2 anos na rinite alérgica e abaixo de 6 meses na urticária; os comprimidos, abaixo de 12 anos", "até 10,5 kg", "suco de frutas", "de 6 meses a 2 anos incompletos (ou até 10,5 kg), 15 mg de 12/12 h, só para urticária; de 2 a 11 anos (ou acima de 10,5 kg), 30 mg de 12/12 h", "O app dá 15 mg sempre que a criança tem menos de 2 anos ou pesa até 10,5 kg", "comprimido de 120 mg (rinite) ou de 180 mg (urticária) 1 vez ao dia", "Não dar com suco de frutas nem com refeição gordurosa; antiácido com alumínio ou magnésio, só com 2 horas de intervalo"],
  "Beclometasona spray — manutenção": ["não serve para alívio da crise", "a bula proíbe em crianças as de 200 e de 250 mcg", "velocidade de crescimento", "Usar com espaçador e enxaguar a boca após cada uso", "a dose baixa de 6 a 11 anos é de 100–200 mcg/dia e, em menores de 6 anos, de 100 mcg/dia", "No adulto, a dose inicial de bula é de 4 jatos de 12/12 h"],
  "Fluticasona spray — manutenção": ["não serve para alívio da crise", "de 1 a 4 anos, 100 mcg de 12/12 h; de 4 a 16 anos, 50 a 200 mcg de 12/12 h; acima de 16 anos, 100 a 1.000 mcg de 12/12 h", "espaçador com máscara", "velocidade de crescimento", "a dose baixa de 6 a 11 anos é de 50–100 mcg/dia e, em menores de 6 anos, de 50 mcg/dia", "a dose de bula de 1 a 4 anos (200 mcg/dia) é 4 vezes isso", "Existe também com 250 mcg por jato"],
  "Salmeterol + fluticasona": ["a partir de 4 anos", "Não serve para alívio da crise", "alergia grave à proteína do leite", "velocidade de crescimento", "spray de 25 + 50 mcg ou pó de 50 + 100 mcg", "Não serve para alívio da crise: manter o salbutamol", "A dose de bula (fluticasona 200 mcg/dia) é dose média na GINA 2026 para 6 a 11 anos"],
  "Formoterol + budesonida 6 + 100 mcg": ["a partir de 4 anos", "manter o salbutamol para alívio", "velocidade de crescimento", "Contém lactose", "Vannair, de 6 a 11 anos: 2 jatos de 12/12 h", "o Foraseq não tem 6 + 100 mcg", "manutenção e alívio com o mesmo inalador é uma das opções preferenciais dos 6 aos 11 anos (etapas 3 e 4) e, a partir de 12 anos, a dose usual desse esquema é com 6 + 200 mcg", "De 4 a 11 anos, a apresentação de 6 + 200 mcg só entra em dose fixa (1 inalação de 12/12 h) e a de 12 + 400 mcg não foi estudada", "O Alenia 6 + 100 mcg é cápsula com inalador (a partir de 4 anos; a bula só traz dose fixa, de 1 cápsula 1 ou 2 vezes ao dia, máx. 4 por dia)"],
  "Montelucaste": ["Asma a partir de 6 meses e rinite alérgica a partir de 2 anos", "não serve para a crise", "ideias suicidas", "suspender e avisar o médico", "fenilalanina", "em até 15 minutos", "menos eficaz que o corticoide inalatório", "Na rinite alérgica, reservar para quem não respondeu ou não tolera as outras opções"],
  "Ambroxol": ["Abaixo de 2 anos, a bula só admite o uso com prescrição médica", "maiores de 12 anos", "intolerância à frutose", "lesão de pele ou de mucosa", "a bula também permite calcular 0,5 mg/kg por dose, 3 vezes ao dia", "em lactente pequeno a dose fixa passa de 0,5 mg/kg por dose", "o app usa o pediátrico até completar 13 anos"],
  "Mometasona spray nasal": ["contraindicada em menores de 2 anos", "velocidade de crescimento", "A partir de 12 anos, depois do controle, reduzir para 1 jato em cada narina", "longe do septo"],
  "Fluticasona spray nasal": ["O furoato é contraindicado em menores de 2 anos e o propionato em menores de 4 anos", "máx. 2 jatos em cada narina por dia", "velocidade de crescimento", "sem resposta, 2 jatos, voltando a 1 depois do controle", "no furoato, depois do controle, 1 jato pode bastar na manutenção (bula do Avamys)"],
  "Tobramicina colírio": ["a partir de 2 meses", "Conjuntivite bacteriana", "Não encostar o bico do frasco no olho"],
  "Cetotifeno colírio": ["a partir de 3 anos", "Ardor passageiro ao pingar"],
  "Ciprofloxacino + hidrocortisona otológico": ["Contraindicada em menores de 1 ano, na perfuração timpânica, suspeita ou confirmada, e na otite média", "Manter o ouvido seco"],
  "Lidocaína + prilocaína": ["meta-hemoglobinemia", "G6PD", "Não usar em prematuros (menos de 37 semanas) nem em menores de 1 ano que recebam medicamentos indutores de meta-hemoglobina", "mucosa genital de crianças", "antes da curetagem de molusco, 30 minutos", "o tempo máximo é de 4 horas a partir de 3 meses (aqui: cerca de 1 hora de 3 a 11 meses e até 5 horas de 1 a 11 anos), a criança de 6 anos fica no limite de 10 g e, se o peso for menor que 5 kg, 10 kg ou 20 kg, vale o limite da faixa de idade anterior", "Não usar em ferida aberta, no ouvido com tímpano perfurado nem na mucosa genital de crianças", "maior em lactentes pequenos", "contraindicado na meta-hemoglobinemia congênita ou idiopática"],
  "Desonida creme": ["a partir de 3 meses", "Não aplicar nas pálpebras", "proteína do leite", "Corticoide de baixa potência", "a bula considera prolongado o uso por mais de 2 semanas", "cuidado redobrado em face, dobras e em crianças", "em crianças, 1 aplicação ao dia", "Não usar em lesões por vírus (herpes, varicela)"],
  "Mometasona creme": ["Contraindicado em menores de 2 anos", "não passar de 3 semanas", "área de fraldas", "Corticoide de potência média a alta", "evitar face, dobras e área de fraldas", "Não usar em lesão infectada"],
};
/* Idade mínima de bula, em meses, por item e por apresentação (null = sem idade mínima na bula lida). */
const LOTE5_IDADE = { "Cetoprofeno gotas": [12], "Fexofenadina": [6, 144, 144], "Beclometasona spray — manutenção": [null], "Fluticasona spray — manutenção": [12], "Salmeterol + fluticasona": [48, 48],
  "Formoterol + budesonida 6 + 100 mcg": [48], "Montelucaste": [6, 24, 72, 180], "Ambroxol": [null, 156], "Mometasona spray nasal": [24], "Fluticasona spray nasal": [24, 48], "Tobramicina colírio": [2], "Cetotifeno colírio": [36],
  "Ciprofloxacino + hidrocortisona otológico": [12], "Lidocaína + prilocaína": [null], "Desonida creme": [3], "Mometasona creme": [24] };
/* Classe, via do cartão e via de uso da receita de cada apresentação, escritas à mão. */
const LOTE5_VIA = {"Cetoprofeno gotas":["Analgésicos","VO","ORAL"],"Fexofenadina":["Anti-histamínicos","VO","ORAL","ORAL","ORAL"],"Beclometasona spray — manutenção":["Respiratório","Inalatória","INALATÓRIO"],"Fluticasona spray — manutenção":["Respiratório","Inalatória","INALATÓRIO"],"Salmeterol + fluticasona":["Respiratório","Inalatória","INALATÓRIO","INALATÓRIO"],"Formoterol + budesonida 6 + 100 mcg":["Respiratório","Inalatória","INALATÓRIO"],"Montelucaste":["Respiratório","VO","ORAL","ORAL","ORAL","ORAL"],"Ambroxol":["Respiratório","VO","ORAL","ORAL"],"Mometasona spray nasal":["Respiratório","Nasal","NASAL"],"Fluticasona spray nasal":["Respiratório","Nasal","NASAL","NASAL"],"Tobramicina colírio":["Olhos, ouvidos e pele","Oftálmica","OFTÁLMICO"],"Cetotifeno colírio":["Olhos, ouvidos e pele","Oftálmica","OFTÁLMICO"],"Ciprofloxacino + hidrocortisona otológico":["Olhos, ouvidos e pele","Otológica","OTOLÓGICO"],"Lidocaína + prilocaína":["Olhos, ouvidos e pele","Tópica","TÓPICO"],"Desonida creme":["Olhos, ouvidos e pele","Tópica","TÓPICO"],"Mometasona creme":["Olhos, ouvidos e pele","Tópica","TÓPICO"]};
/* Degraus: idades (meses inteiros, de 0 a 215, com 20 e 40 kg) em que o cartão ou a receita de cada apresentação mudam. Fora delas, nada muda. */
const LOTE5_DEGRAUS = {"Cetoprofeno gotas":[[84,144]],"Fexofenadina":[[24,144],[],[]],"Beclometasona spray — manutenção":[[]],"Fluticasona spray — manutenção":[[48,204]],"Salmeterol + fluticasona":[[],[]],"Formoterol + budesonida 6 + 100 mcg":[[144]],"Montelucaste":[[6,72,180],[6,24,72,180],[6,24,72,180],[6,24,72,180]],"Ambroxol":[[24,72,156],[]],"Mometasona spray nasal":[[144]],"Fluticasona spray nasal":[[144],[144]],"Tobramicina colírio":[[]],"Cetotifeno colírio":[[]],"Ciprofloxacino + hidrocortisona otológico":[[]],"Lidocaína + prilocaína":[[3,12,72,144]],"Desonida creme":[[]],"Mometasona creme":[[]]};
/* LOTE5-FIM */

async function testeLote5(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  const faltam = await page.evaluate(L => Object.keys(L.PED).filter(n => MEDS.filter(x => x.nome === n).length !== 1).concat(L.TOP.filter(n => TOPICOS.filter(t => t[0] === n).length !== 1), L.ALTA.filter(n => ADULTO.filter(x => x.nome === n).length !== 1)), LOTE5);
  checa("lote 5: os 16 itens novos da Pediatria, os 3 tópicos e a simeticona de adulto existem, uma vez cada", faltam.length === 0, faltam.join(", "));
  if (faltam.length) { await page.close(); return; }
  /* 1) Fotografia do conteúdo revisado em 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  compara("lote5-esperado.json", await page.evaluate(fotoLote2, LOTE5), 300, "lote 5: classe, via, idade mínima, apresentações, doses por idade e receitas dos 16 itens da Pediatria e a simeticona de adulto batem com o conteúdo revisado");
  const textos = await page.evaluate(fotoTextosLote3, LOTE5);
  textos.topicos = await page.evaluate(L => L.TOP.map(n => TOPICOS.filter(t => t[0] === n)[0].join(" :: ") + " :: " + (MARCAS[n] || []).join(" | ")), LOTE5);
  compara("lote5-textos.json", textos, 150, "lote 5: cuidados, fonte, não verificado, nomes comerciais e os 3 tópicos batem com o conteúdo revisado");

  const r = await page.evaluate(arg => {
    const L = arg.L, sai = {};
    const ped = n => MEDS.filter(x => x.nome === n)[0];
    const nomes = Object.keys(L.PED);
    const USOS = ["ORAL", "INALATÓRIO", "NASAL", "OFTÁLMICO", "OTOLÓGICO", "TÓPICO", "VAGINAL", "RETAL", "INJETÁVEL"];
    const VIA_USO = { "VO": "ORAL", "Inalatória": "INALATÓRIO", "Nasal": "NASAL", "Oftálmica": "OFTÁLMICO", "Otológica": "OTOLÓGICO", "Tópica": "TÓPICO" };
    const cartao = (m, w, i) => calcular(m, w, i).linhas.map(l => l.join(": ")).join(" | ");
    /* a) doses escritas à mão a partir das bulas */
    sai.bula = [];
    arg.EXATO.forEach(x => { const m = efetivo(ped(x[0]), x[1]), it = itemReceita(m, x[2], x[3]), onde = x[0] + " [" + x[1] + "] " + x[2] + " kg, " + x[3] + " m: ";
      [[cartao(m, x[2], x[3]), x[4], "cartão"], [it.titulo, x[5], "título"], [it.texto, x[6], "receita"]].forEach(q => { if (q[0] !== q[1]) sai.bula.push(onde + q[2] + " «" + q[0] + "»"); }); });
    sai.nBula = arg.EXATO.length;
    /* a2) apresentação, título da receita, avisos, nomes comerciais e frases dos cuidados, pelas listas escritas à mão */
    sai.fixo = [];
    nomes.forEach(n => { const m0 = ped(n), F = arg.FIXO[n] || {}, ks = m0.aps ? m0.aps.map((a, k) => k) : [0];
      const tem = { ap: m0.aps ? m0.aps.map(a => a.rot) : [m0.apres], rx: ks.map(k => efetivo(m0, k).rx.nome), tags: m0.tags || [], marcas: marcasDe(m0) };
      Object.keys(tem).forEach(c => { if (JSON.stringify(tem[c]) !== JSON.stringify(F[c])) sai.fixo.push(n + ": " + c + " " + JSON.stringify(tem[c])); });
      /* a concentração escrita no título da receita tem de estar na apresentação que o cartão mostra */
      ks.forEach(k => (tem.rx[k].split(" — ")[0].match(/\d+(,\d+)?(?= ?(mg|mcg))/g) || []).forEach(v => { if (!new RegExp("(^|[^\\d,])" + v + "([^\\d,]|$)").test(tem.ap[k])) sai.fixo.push(n + " [" + k + "]: " + v + " está no título da receita e não na apresentação"); }));
      const fr = arg.OBS[n]; if (!fr || !fr.length) sai.fixo.push(n + ": sem frases de cuidados na lista"); else fr.forEach(f => { if (m0.obs.indexOf(f) < 0) sai.fixo.push(n + ": cuidados sem «" + f + "»"); }); });
    arg.TOPF.forEach(t => { const a = TOPICOS.filter(x => x[0] === t[0])[0]; if (!a || JSON.stringify(a.concat([MARCAS[t[0]]])) !== JSON.stringify(t)) sai.fixo.push("tópico " + t[0] + ": " + JSON.stringify(a)); });
    /* a3) ordem: os 10 itens do bloco ficam juntos antes da sedação, os 6 da classe nova fecham a lista, e os tópicos entram depois dos seus vizinhos */
    const pos = nomes.map(n => MEDS.indexOf(ped(n)));
    sai.ordem = nomes.filter((n, k) => k > 0 && k !== 10 && pos[k] !== pos[k - 1] + 1).join(", ") + " / " + (pos[9] + 1 === MEDS.indexOf(ped("Fentanil"))) + " / " + (pos[15] === MEDS.length - 1) + " / " + TOPICOS.map(t => t[0]).join("; ");
    /* b) idade mínima por item e por apresentação, e o aviso na receita abaixo dela (e só abaixo dela) */
    sai.idade = []; sai.nAviso = 0;
    nomes.forEach(n => { const m0 = ped(n), esp = arg.IDADE[n], ks = m0.aps ? m0.aps.map((a, k) => k) : [0];
      if (!esp || esp.length !== ks.length) { sai.idade.push(n + ": " + ks.length + " apresentações"); return; }
      ks.forEach(k => { const m = efetivo(m0, k), im = m.idadeMin == null ? null : m.idadeMin;
        if (im !== esp[k]) sai.idade.push(n + " [" + k + "]: idade mínima " + im + ", esperada " + esp[k]);
        const antes = apSel[n]; apSel[n] = k; selecionados[n] = true;
        const aviso = i => /\[ATENÇÃO: abaixo da idade mínima \(/.test(gerarReceita(20, i));
        if (esp[k] != null) { sai.nAviso++; if (!aviso(esp[k] - 1) || aviso(esp[k])) sai.idade.push(n + " [" + k + "]: aviso de idade mínima errado em torno de " + esp[k] + " meses"); }
        else if (aviso(0)) sai.idade.push(n + " [" + k + "]: aviso de idade sem idade mínima");
        delete selecionados[n]; if (antes == null) delete apSel[n]; else apSel[n] = antes; }); });
    /* b2) classe, via e via de uso, pela lista escrita à mão */
    sai.via = nomes.filter(n => { const m0 = ped(n), ks = m0.aps ? m0.aps.map((a, k) => k) : [0]; return JSON.stringify([m0.cat, m0.via].concat(ks.map(k => efetivo(m0, k).rx.uso || "ORAL"))) !== JSON.stringify(arg.VIA[n]); });
    /* b3) degraus de idade */
    sai.degraus = [];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { const m = efetivo(m0, k), d = []; let ant = null;
      for (let i = 0; i < 216; i++) { const s = [20, 40].map(w => cartao(m, w, i) + "§" + itemReceita(m, w, i).texto).join("§§"); if (ant != null && s !== ant) d.push(i); ant = s; }
      if (JSON.stringify(d) !== JSON.stringify((arg.DEGRAUS[n] || [])[k])) sai.degraus.push(n + " [" + k + "]: muda em " + d.join(", ")); }); });
    /* b4) as contas que dependem do peso, refeitas aqui de 3 a 60 kg (de 0,1 em 0,1) */
    sai.peso = [];
    for (let p = 30; p <= 600; p++) { const w = p / 10, g = Math.min(25, Math.round(w)), ce = efetivo(ped("Cetoprofeno gotas"), 0), fe = efetivo(ped("Fexofenadina"), 0), am = efetivo(ped("Ambroxol"), 0);
      if (cartao(ce, w, 36) !== "Dose: " + g + " gotas (" + g + " mg) | Frequência: a cada 6–8 h" || itemReceita(ce, w, 36).texto.indexOf("Dar " + g + " gotas,") !== 0) sai.peso.push("cetoprofeno 3 anos, " + w + " kg");
      if (cartao(ce, w, 100).indexOf("Dose: 25 gotas (25 mg)") !== 0 || itemReceita(ce, w, 100).texto.indexOf("Dar 25 gotas,") !== 0) sai.peso.push("cetoprofeno 8 anos, " + w + " kg");
      if (cartao(fe, w, 30).indexOf(w <= 10.5 ? "Dose (até 10,5 kg): 15 mg (2,5 mL)" : "Dose: 30 mg (5 mL)") !== 0 || itemReceita(fe, w, 30).texto.indexOf(w <= 10.5 ? "Dar 2,5 mL " : "Dar 5 mL ") !== 0) sai.peso.push("fexofenadina " + w + " kg");
      const q = /Pela regra de 0,5 mg\/kg \(bula\): ([\d,]+) mg \(([\d,]+) mL\), 3x\/dia$/.exec(cartao(am, w, 12)), nn = s => parseFloat(s.replace(",", "."));
      const ml = w / 6 < 2 ? Math.round(w / 6 * 10) / 10 : Math.round(w / 6 * 2) / 2;
      if (!q || Math.abs(nn(q[2]) - ml) > 0.0001 || Math.abs(nn(q[1]) - ml * 3) > 0.0001) sai.peso.push("ambroxol " + w + " kg: " + (q ? q[0] : "sem linha")); }
    /* c) varredura de idade (0 a 215 meses) e peso: receita e cartão sem lixo, e a quantidade e a frequência da receita estão no cartão da mesma idade */
    sai.varre = []; sai.nVarre = 0; sai.nQtd = 0; sai.nFreq = 0;
    const pesos = [3, 7.4, 10.5, 18, 24.6, 33, 52, 80];
    const FREQ = [[/de 12 em 12 horas/, /12\/12 h|2x\/dia|2 vezes ao dia/], [/de 8 em 8 horas/, /3x\/dia|a cada 6–8 h/], [/de 4 em 4 horas/, /a cada 4 h/], [/1 vez ao dia/, /1x\/dia|1 vez ao dia/], [/2 vezes ao dia/, /2 vezes ao dia/], [/3 vezes ao dia/, /3x\/dia/]];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { const m = efetivo(m0, k);
      for (let i = -1; i < 216; i++) pesos.forEach(w => { const id = i < 0 ? null : i, c = cartao(m, w, id), t = itemReceita(m, w, id).texto, onde = n + " [" + k + "] " + w + " kg, " + id + " m";
        sai.nVarre++;
        if (!c || !t || /undefined|NaN|null|Infinity|\s{2}|^\s|\s$/.test(c + "§" + t)) { sai.varre.push(onde + ": texto estranho «" + c + " § " + t + "»"); return; }
        if (id == null || t.charAt(0) === "[") return;
        const q = /(\d+(?:,\d+)?) (jato|gota|mL|inalaç|sachê|comprimido|g\b)/.exec(t.replace(/\[[^\]]*\]/g, ""));
        if (q) { sai.nQtd++; if (!new RegExp("(^|[^\\d,])" + q[1] + "([–-]\\d+| a \\d+)? " + q[2]).test(c)) sai.varre.push(onde + ": receita com " + q[0] + ", cartão «" + c + "»"); }
        FREQ.forEach(f => { if (f[0].test(t)) { sai.nFreq++; if (!f[1].test(c)) sai.varre.push(onde + ": receita «" + f[0].source + "», cartão «" + c + "»"); } });
      }); }); });
    /* d) estrutura: via de uso da receita, nome comercial, campos preenchidos, classes */
    sai.uso = []; sai.semMarca = []; sai.vazios = []; sai.semRx = [];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { const m = efetivo(m0, k);
      if (!m.rx || !m.rx.nome || !m.rx.txt) { sai.semRx.push(n + " [" + k + "]"); return; }
      const uso = m.rx.uso || "ORAL"; if (USOS.indexOf(uso) < 0 || VIA_USO[m.via] !== uso) sai.uso.push(n + " [" + k + "]: via " + m.via + ", uso " + uso); });
      if (!marcasDe(m0).length) sai.semMarca.push(n);
      if (!m0.obs || !m0.fonte || !/RENAME 2024/.test(m0.fonte + (m0.nv || ""))) sai.vazios.push(n); });
    sai.cats = nomes.map(n => ped(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.catsMed = catsMed().join(" | ");
    sai.nMeds = MEDS.length; sai.nTop = TOPICOS.length; sai.nAdulto = ADULTO.length;
    sai.novaClasse = MEDS.filter(m => m.cat === "Olhos, ouvidos e pele").map(m => m.nome).join("; ");
    sai.domi = nomes.filter(n => usoUnidadePed(ped(n)));
    sai.top = L.TOP.map(n => { const t = TOPICOS.filter(x => x[0] === n)[0]; return t.length === 4 && t[2] === "TÓPICO" && t[1].trim() === t[1] && t[3].trim() === t[3] && /\.$/.test(t[3]) && (MARCAS[n] || []).length > 0; }).join(",");
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !ADULTO.some(m => m.nome === k) && !MEDS.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    /* e) busca por nome comercial na Pediatria */
    const acha = q => MEDS.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome).concat(TOPICOS.filter(t => casaBusca(q, t[0], t[1], (MARCAS[t[0]] || []).join(" "))).map(t => t[0])).join("; ");
    sai.busca = ["clenil", "flixotide", "singulair", "montelair", "profenid", "allegra", "avamys", "nasonex", "otociriax", "tobrex", "octifen", "emla", "adinos", "topison", "hipoglos", "bepantriz", "bactroban", "symbicort", "seretide", "mucosolvan"].map(q => q + " = " + acha(q)).join(" | ");
    /* f) simeticona de adulto: 13 gotas na conduta e na receita, igual à dose de > 12 anos da Pediatria */
    const sim = efetivo(ADULTO.filter(x => x.nome === "Simeticona")[0], 0), simPed = ped("Simeticona");
    const sim0 = ADULTO.filter(x => x.nome === "Simeticona")[0];
    sai.sim = JSON.stringify({ fx: sim0.fx, ps: sim0.aps[0].ps, rx: sim0.aps[0].rx, fonte: sim0.fonte, cap: sim0.aps[1], obs: sim0.obs, ind: sim0.ind, marcas: marcasDe(sim0) }) + " // " + linhasPS(sim, 70).join(" | ") + " // ped: " + [23, 24, 144, 145].map(i => itemReceita(efetivo(simPed), 50, i).texto.slice(0, 12)).join("|");
    /* g) receita real: um item de cada via, na ordem das vias */
    const SEL = ["Montelucaste", "Beclometasona spray — manutenção", "Mometasona spray nasal", "Tobramicina colírio", "Ciprofloxacino + hidrocortisona otológico", "Desonida creme", "Mupirocina 2% pomada"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(20, 60).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, { L: LOTE5, EXATO: LOTE5_EXATO, FIXO: LOTE5_FIXO, OBS: LOTE5_OBS, TOPF: LOTE5_TOPICOS, IDADE: LOTE5_IDADE, VIA: LOTE5_VIA, DEGRAUS: LOTE5_DEGRAUS });
  checa("lote 5: " + LOTE5_EXATO.length + " linhas conferidas nas bulas e escritas por inteiro (cartão, título e texto da receita; limites de idade e casos sem idade)", r.bula.length === 0 && r.nBula === 107, r.nBula + " linhas; " + r.bula.slice(0, 4).join(" || "));
  checa("lote 5: apresentação, título da receita, avisos, nomes comerciais, frases dos cuidados e tópicos iguais às listas escritas à mão; a concentração do título está na apresentação", r.fixo.length === 0, r.fixo.slice(0, 6).join(" || "));
  checa("lote 5: os itens ficam na ordem revisada (bloco antes da sedação, classe nova no fim) e os tópicos depois dos seus vizinhos", r.ordem === " / true / true / Permetrina 5% loção; Permetrina 1% loção; Nistatina + óxido de zinco pomada (100.000 UI/g + 200 mg/g); Óxido de zinco + vitaminas A e D pomada; Dexpantenol 5% pomada; Miconazol creme 2%; Neomicina + bacitracina pomada; Mupirocina 2% pomada; Sulfadiazina de prata 1% creme; Hidrocortisona 1% creme; Dexametasona 0,1% creme; Cloreto de sódio 0,9% — lavagem nasal; Cloreto de sódio 0,9% — inalação", r.ordem);
  checa("lote 5: idade mínima de bula em cada item e apresentação, com aviso na receita abaixo dela e só abaixo dela", r.idade.length === 0 && r.nAviso === 21, r.nAviso + " avisos; " + r.idade.slice(0, 4).join(" || "));
  checa("lote 5: classe, via e via de uso da receita iguais à lista escrita à mão", r.via.length === 0, r.via.join(", "));
  checa("lote 5: o cartão e a receita só mudam nas idades da lista de degraus", r.degraus.length === 0, r.degraus.slice(0, 6).join(" || "));
  checa("lote 5: gotas do cetoprofeno, dose da fexofenadina e regra do ambroxol conferem com a conta refeita no teste, de 3 a 60 kg", r.peso.length === 0, r.peso.length + ": " + r.peso.slice(0, 6).join(" || "));
  checa("lote 5: de 0 a 17 anos e em 8 pesos, cartão e receita sem texto quebrado, e a quantidade e a frequência da receita estão no cartão da mesma idade", r.varre.length === 0 && r.nVarre === 24 * 217 * 8 && r.nQtd === 30480 && r.nFreq === 33840, r.nVarre + " casos, " + r.nQtd + " quantidades, " + r.nFreq + " frequências; " + r.varre.slice(0, 4).join(" || "));
  checa("lote 5: toda apresentação tem receita, na via de uso do item (oral, inalatório, nasal, oftálmico, otológico, tópico)", r.semRx.length === 0 && r.uso.length === 0, r.semRx.concat(r.uso).join(", "));
  checa("lote 5: todos os itens têm nome comercial, cuidados, fonte e situação na RENAME", r.semMarca.length === 0 && r.vazios.length === 0, r.semMarca.concat(r.vazios).join(", "));
  checa("lote 5: os itens ficam em Analgésicos, Anti-histamínicos, Respiratório e na classe nova, que entra depois de Outros", r.cats === "Analgésicos | Anti-histamínicos | Respiratório | Olhos, ouvidos e pele" && /\| Outros \| Olhos, ouvidos e pele$/.test(r.catsMed), r.cats + " / " + r.catsMed);
  checa("lote 5: a classe nova tem os 6 itens revisados, na ordem", r.novaClasse === "Tobramicina colírio; Cetotifeno colírio; Ciprofloxacino + hidrocortisona otológico; Lidocaína + prilocaína; Desonida creme; Mometasona creme", r.novaClasse);
  checa("lote 5: a Pediatria passa a 111 itens e 13 tópicos, e o adulto segue com 340 (item novo entra na lista LOTE5 e na fotografia)", r.nMeds === 111 && r.nTop === 13 && r.nAdulto === 340, r.nMeds + " / " + r.nTop + " / " + r.nAdulto);
  checa("lote 5: todos os itens aparecem em Uso domiciliar", r.domi.length === 0, r.domi.join(", "));
  checa("lote 5: os 3 tópicos têm descrição, grupo TÓPICO, texto de receita e nome comercial", r.top === "true,true,true", r.top);
  checa("lote 5: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 5: a busca na Pediatria acha cada item pelo nome comercial", r.busca === "clenil = Beclometasona spray — manutenção | flixotide = Fluticasona spray — manutenção | singulair = Montelucaste | montelair = Montelucaste | profenid = Cetoprofeno gotas | allegra = Fexofenadina | avamys = Fluticasona spray nasal | nasonex = Mometasona spray nasal | otociriax = Ciprofloxacino + hidrocortisona otológico | tobrex = Tobramicina colírio | octifen = Cetotifeno colírio | emla = Lidocaína + prilocaína | adinos = Desonida creme | topison = Mometasona creme | hipoglos = Óxido de zinco + vitaminas A e D pomada | bepantriz = Dexpantenol 5% pomada | bactroban = Mupirocina 2% pomada | symbicort = Formoterol + budesonida 6 + 100 mcg | seretide = Salmeterol + fluticasona | mucosolvan = Ambroxol", r.busca);
  checa("lote 5: simeticona de adulto com o número de gotas de cada marca (Luftal 13, Flagass 16, Mylicon 7) na faixa, na conduta e nas duas opções de receita; a Pediatria segue com 13 gotas acima de 12 anos", r.sim === JSON.stringify(LOTE5_SIM) + " // SIMETICONA 13 GOTAS VO (LUFTAL; FLAGASS: 16 GOTAS; MYLICON: 7 GOTAS) // ped: Dar 4 gotas |Dar 8 gotas |Dar 8 gotas |Dar 13 gotas", r.sim);
  checa("lote 5, receita: uma parte só, com oral, inalatório, nasal, oftálmico, otológico e tópico nessa ordem e numeração seguida", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Montelucaste de sódio 4 mg, granulado \(sachê\)[^\n]*\n   Dar o conteúdo de 1 sachê[\s\S]*\n\n\nUSO INALATÓRIO\n\n2\) Dipropionato de beclometasona 50 mcg\/dose[\s\S]*\n\n\nUSO NASAL\n\n3\) Furoato de mometasona 50 mcg\/dose[^\n]*\n   Aplicar 1 jato em cada narina[\s\S]*\n\n\nUSO OFTÁLMICO\n\n4\) Tobramicina 3 mg\/mL[\s\S]*\n\n\nUSO OTOLÓGICO\n\n5\) Cloridrato de ciprofloxacino 2 mg\/mL \+ hidrocortisona 10 mg\/mL[\s\S]*\n\n\nUSO TÓPICO\n\n6\) Desonida 0,5 mg\/g, creme[^\n]*\n   Aplicar fina camada na área afetada 1 vez ao dia por 7 dias\.\n\n7\) Mupirocina 2% pomada[^\n]*\n   Aplicar fina camada na lesão, após limpeza com água e sabão, 3 vezes ao dia por 7 dias\.$/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.fill("#idade", "5");
  const chips = await page.locator("#chips .chip").allInnerTexts();
  checa("lote 5 na tela: a classe Olhos, ouvidos e pele aparece entre Outros e Tópicos", chips.indexOf("Olhos, ouvidos e pele") === chips.indexOf("Outros") + 1 && chips.indexOf("Tópicos") === chips.indexOf("Olhos, ouvidos e pele") + 1, chips.join(" | "));
  await page.locator("#chips .chip", { hasText: "Olhos, ouvidos e pele" }).click(); await page.waitForTimeout(250);
  const itens = await page.locator("#rol .it .nm").allInnerTexts();
  checa("lote 5 na tela: a classe nova lista os 6 itens", itens.join("; ") === "Tobramicina colírio; Cetotifeno colírio; Ciprofloxacino + hidrocortisona otológico; Lidocaína + prilocaína; Desonida creme; Mometasona creme", itens.join("; "));
  await page.locator("#chips .chip", { hasText: "Todos" }).click();
  await page.fill("#busca", "singulair"); await page.waitForTimeout(250);
  let c = await item(page, /^Montelucaste/);
  checa("montelucaste na tela (20 kg, 5 anos): achado pela marca, com dose do sachê, nomes comerciais e botão de receita", /1 sachê \(4 mg\)/.test(await c.innerText()) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Singulair, Montelair, Piemonte (confira forma e concentração)." && (await c.locator("button", { hasText: "+ Receita" }).count()) === 1, (await c.innerText()).slice(0, 500));
  await c.locator("button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("montelucaste: a receita sai como uso oral, com 1 sachê à noite", /^USO ORAL\n\n1\) Montelucaste de sódio 4 mg, granulado \(sachê\)[^\n]*\n   Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite/.test(rx), JSON.stringify(rx));
  await page.fill("#idade", "1"); await page.fill("#busca", "nasonex"); await page.waitForTimeout(250);
  c = await item(page, /^Mometasona spray nasal/);
  checa("mometasona nasal na tela com 1 ano: a etiqueta vermelha do cartão e o resumo da lista avisam a idade mínima de 2 anos", (await c.locator(".tag.danger").allInnerTexts()).join(" | ") === "ABAIXO da idade mínima: 2 anos" && (await page.locator("#rol .it.on .rs.alerta").allInnerTexts()).join(" | ") === "abaixo da idade mínima: 2 anos", (await c.locator(".tag").allInnerTexts()).join(" | ") + " / " + (await page.locator("#rol .it.on .rs").innerText()));
  await page.fill("#busca", ""); await page.locator("#chips .chip", { hasText: "Uso domiciliar" }).click(); await page.waitForTimeout(250);
  const domTela = await page.locator("#rol .it .nm").allInnerTexts(), foraDomi = Object.keys(LOTE5.PED).filter(k => domTela.indexOf(k) < 0);
  checa("lote 5 na tela: os 16 itens e o cartão de tópicos aparecem no filtro Uso domiciliar", foraDomi.length === 0 && domTela.indexOf("Tópicos, nasais e soro para inalação") >= 0 && domTela.indexOf("Fentanil") < 0 && domTela.indexOf("Dipirona injetável") < 0, foraDomi.join(", ") + " / " + domTela.slice(-2).join("; "));
  await page.locator("#chips .chip", { hasText: "Todos" }).click();
  await page.fill("#busca", "hipoglos"); await page.waitForTimeout(250);
  const top = await page.locator("#det .card").innerText();
  checa("óxido de zinco + vitaminas A e D na tela: achado pela marca no cartão de tópicos, com nome comercial", /Óxido de zinco \+ vitaminas A e D pomada: Proteção da pele contra assaduras \(dermatite de fraldas\): camada generosa a cada troca de fralda, sobre a pele limpa\. O Hipoglós contém lanolina e óleo de amendoim\./.test(top) && /Nomes comerciais: Hipoglós \(confira forma e concentração\)\./.test(top), top.slice(0, 400));
  checa("lote 5 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

const testes = [testeBase, testePS, testeConduta, testeMarcar, testeReceitaAdulto, testeDesempenho, testeFase2Dados, testeFase2Tela, testeFase2Emergencia, testeRevisaoFinal, testeDengue, testeRedesenho, testeRevisaoRedesenho, testeGruposAdulto, testeTema, testeReceitaPartes, testeNovoPaciente, testePendencias, testeMarcas, testeRevisaoE1, testeEscalas, testeMedsE2, testeRevisaoE2, testeNomeIcone, testeCriticos, testeEntradas, testeInfusoesTeto, testeEscalasCoerencia, testeDosesMedias, testeReceitaEditada, testeRevisao2, testeLote1, testeLote2, testeLote3, testeLote4, testeLote5]
  .filter(t => !process.env.SO || process.env.SO.split(",").indexOf(t.name) >= 0);   // SO=testeX,testeY roda só esses

(async () => {
  const browser = await chromium.launch();
  for (const t of testes) {
    try { await t(browser); } catch (e) { falhas.push(t.name + ": exceção — " + e.message.split("\n")[0] + (process.env.PILHA ? " @ " + (e.stack.match(/app\.test\.js:\d+/g) || []).join(" ") : "")); total++; }
  }
  await browser.close();
  if (falhas.length) { console.log("FALHOU " + falhas.length + " de " + total + ":\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("OK " + total + " verificações");
})();

