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
  // Compara o texto de catálogo com os lotes históricos até fora do escopo.
  // Abaixo do limite a saída para o atendimento é testada separadamente em plantao.test.js.
  await page.addInitScript(() => {
    window.receitaCatalogo = (n,w,i) => {
      const m=efetivo(MEDS.find(m=>m.nome===n)), it=itemReceita(m,w,i);
      if(m.idadeMin && i!=null && i<m.idadeMin) it.texto+="\n   [ATENÇÃO: abaixo da idade mínima ("+idadeTxt(m.idadeMin)+")]";
      if(m.pesoMin && w && w<m.pesoMin) it.texto+="\n   [ATENÇÃO: abaixo do peso mínimo ("+fmt(m.pesoMin)+" kg)]";
      return "USO "+(m.rx.uso||"ORAL")+"\n\n1) "+it.titulo+"\n   "+it.texto;
    };
  });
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
  checa("busca de adulto requer o perfil do paciente", !(await page.locator("#f-res button").count()));
  await page.click("#casoAtual"); await page.selectOption("#perfil","adu");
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

  await page.evaluate(()=>limparPaciente());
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
  await page.click("#modoPed"); await page.fill("#busca", ""); await page.waitForTimeout(250);   // a busca acompanha a troca entre Adulto e Pediatria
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
  checa("sem indicação, idade e função renal a enoxaparina não gera linha", r.enox.length===0, JSON.stringify(r.enox));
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
  checa("prévia da linha de conduta acompanha o seletor", /\(ASMA GRAVE\)$/.test(p0.trim()) && /\(TORSADES RECORRENTE COM PULSO E QT LONGO\)$/.test(p3.trim()), JSON.stringify([p0, p3]));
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
  checa("peso incompatível bloqueia até a linha de dose fixa", visto === "CLORPROMAZINA 25 MG (1 AMP) IM PROFUNDA" && await clor.locator(".btn", { hasText: "+ Conduta" }).isDisabled());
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
  checa("computador em modo escuro abre no tema escuro", fundo === "rgb(11, 12, 14)", fundo);
  await page.fill("#peso", "14"); await page.fill("#idade", "3");
  checa("Pediatria: lista de itens e um cartão de detalhe", (await page.locator("#rol .it").count()) > 50 && (await page.locator("#det .card.med").count()) === 1);
  const corPed = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim());
  const dipPed = await page.locator("#rol .it", { has: page.locator(".nm", { hasText: /^Dipirona oral/ }) }).innerText();
  checa("Pediatria: o item mostra a dose em mg, sem volume (que depende do frasco)", /140\s*–\s*250 mg/.test(dipPed) && !/mL/.test(dipPed), JSON.stringify(dipPed));

  await page.evaluate(()=>limparPaciente());
  await page.click("#modoAdu"); await page.fill("#peso", "70");
  const corAdu = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim());
  checa("cor de destaque diferente em Pediatria e Adulto", corPed === "#3fd6a0" && corAdu === "#8fb0ff", corPed + " / " + corAdu);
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
  checa("busca: itens de categorias diferentes, com o primeiro aberto", (await page.locator("#rol .it").count()) >= 2 && (await page.locator("#rol .it .cl").evaluateAll(e => new Set(e.map(x => x.textContent)).size)) >= 2 && /^Tramadol/.test(await page.locator("#det h3").innerText()));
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
  await page.locator(".abrecat", { hasText: /^Intubação e sedação/ }).click();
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
  await page.locator(".abrecat", { hasText: /^Anti-infecciosos orais/ }).click();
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
  checa("computador em modo claro abre no tema claro", a.tema === "claro" && a.fundo === "rgb(236, 234, 228)" && a.cor === "#00704c", JSON.stringify(a));
  await page.click("#modoAdu");
  checa("tema claro: Adulto em azul", (await lido()).cor === "#1747d1", JSON.stringify(await lido()));
  await page.click("#tema");
  const b = await lido();
  checa("o botão troca para o tema escuro", b.tema === "escuro" && b.fundo === "rgb(11, 12, 14)" && b.cor === "#8fb0ff", JSON.stringify(b));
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
    return [par("#rol .it .rs", "#rol"), par(".cuid .obs", "#det .card"), par("#det .line.big .v", "#det .card"), par("#det .fonte", "#det .card"), par("#rol .it.on .nm", "#rol .it.on")].map(x => Math.round(x * 10) / 10);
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
  checa("busca com dois termos acha a associação (oral e, desde o lote 7, injetável), e só ela", /^Amoxicilina \+ clavulanato(?! injetável)/.test(await page.locator("#det h3").innerText()) && (await page.locator("#rol .it .nm").allInnerTexts()).join(" | ") === "Amoxicilina + clavulanato | Amoxicilina + clavulanato injetável", await page.locator("#rol").innerText());
  const fb = await page.evaluate(() => ({ dor: buscarPS("dor", 70).map(x => x.item), muitos: buscarPS("a", 70).length, mais: buscarPS("dor", 70).mais }));
  checa("busca da Ficha: 'dor' não traz vasodilatador", fb.dor.indexOf("Esmolol") < 0 && fb.dor.length > 0, fb.dor.join(", "));
  await page.fill("#busca", ""); await page.waitForTimeout(300);
  await page.click("#modoFicha"); await page.fill("#f-busca-med", "dor"); await page.waitForTimeout(150);
  checa("busca da Ficha avisa quando há mais resultados", fb.mais === true && /mais resultados/i.test(await page.locator("#f-res").innerText()), (await page.locator("#f-res").innerText()).slice(-80));
  await page.click("#modoAdu");
  await page.locator("button.abrecat", { hasText: /^Alergia/ }).focus(); await page.keyboard.press("Enter");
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
    if (!(await page.locator("#det").count())) await page.locator("#rol .it").first().click();   // celular: com dois nomes iguais, o cartão espera o toque
    await page.locator("#det button", { hasText: /receita/i }).first().click();
  }
  await page.fill("#busca", ""); await page.waitForTimeout(250);
}
async function testeRevisaoE1(browser) {
  /* I1: abaixo de 980 px a folha da receita rola por dentro e as partes extras são alcançáveis. */
  let ctx = await browser.newPage({ viewport: { width: 910, height: 512 }, colorScheme: "light" });
  await ctx.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  await marcarTres(ctx);
  await ctx.click("#abaRx");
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
  await page.locator("button.abrecat", { hasText: /^Dor e febre/ }).click();
  await page.locator("#grupos button", { hasText: /Emerg/ }).focus(); await page.keyboard.press("Enter");
  checa("trocar de grupo volta às classes, com o foco na primeira do grupo", await page.evaluate(() => { const a = document.activeElement; return !!a && a.classList.contains("abrecat") && /^PCR/.test(a.textContent); }), await page.evaluate(() => document.activeElement.tagName + " " + document.activeElement.textContent));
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
  await page.click("#escRestantes");
  const wt = await page.locator("#escRes").innerText();
  checa("Wells TEP 1,5 + 1 + 3 = 5,5: TEP provável (> 4), com a leitura em três níveis ao lado", /5,5/.test(wt) && /TEP provável/.test(wt) && /três níveis: probabilidade moderada/i.test(wt), wt);
  /* CURB-65: soma com critérios de sim/não */
  c = await abrirEscala(page, "curb", /CURB-65/);
  await c.locator("label.ck").nth(0).click(); await c.locator("label.ck").nth(2).click();
  await page.click("#escRestantes");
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
  checa("profilaxia exige confirmação do contexto clínico e renal", d.enox.length===0, d.enox.join(" | "));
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
  checa("números das escalas: ponto ou vírgula decimal, rejeita ambiguidade e espaços internos", JSON.stringify(n) === JSON.stringify([1.4, 1.4, null, null, 7.5, 1234.5, 0.85, 70, null, null, null, null]), JSON.stringify(n));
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
  await page.click("#escRestantes");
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
    return { titulo: document.title, h1: h.textContent, svg: !!h.querySelector("svg"), nomeVisivel: h.querySelector(".nomeApp").getBoundingClientRect().width, icone: l ? l.getAttribute("href").slice(0, 25) : "", marca: l ? !/linearGradient|M32 8C32 8/.test(decodeURIComponent(l.getAttribute("href"))) && /prefers-color-scheme:dark/.test(decodeURIComponent(l.getAttribute("href"))) : false, logo: h.querySelector("svg.logo") ? h.querySelector("svg.logo").getBoundingClientRect().width : 0, letras: h.querySelectorAll("svg.logo path.ml").length,
      toque: a ? a.getAttribute("href") : "", app: (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content, antigo: /Doses — P/.test(document.documentElement.outerHTML) }; });
  checa("título e cabeçalho com o nome Dose e Conduta", d.titulo === "Dose e Conduta" && /^Dose e Conduta/.test(d.h1.trim()) && d.svg && d.nomeVisivel > 80 && !d.antigo && d.app === "Dose e Conduta", JSON.stringify(d));
  checa("ícone da aba embutido na página (a marca D/C, que inverte no tema escuro), sem depender de rede", d.icone === "data:image/svg+xml,%3Csvg" && d.marca, d.icone);
  checa("cabeçalho com a marca D/C desenhada (três letras), com 30 px ou mais de largura", d.logo >= 30 && d.letras === 3, d.logo + " / " + d.letras);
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
  checa("Ficha com 70 kg e idade de 2 anos: bloqueia a dose de adulto", r.botoes === 0 && /2 anos/.test(r.aviso), JSON.stringify(r));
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
  /* idade pediátrica no perfil ativo bloqueia a inclusão mesmo em peso de adulto */
  const avisoIdade = async (v, un) => { await page.click("#modoPed"); await page.fill("#idade", v); await page.selectOption("#idadeUn", un); await page.click("#modoAdu");
    await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250); await item(page, /Adrenalina — PCR/);
    return (await page.locator("#det .acoes2 .tag.danger").allInnerTexts()).join(" "); };
  const a115 = await avisoIdade("11,5", "a"), a12 = await avisoIdade("12", "a"), a100m = await avisoIdade("100", "m");
  checa("cartão de Adulto bloqueia 11,5 anos, 12 anos e 100 meses", /11,5 anos/.test(a115) && /12 anos/.test(a12) && /Idade digitada/.test(a100m) && (await cond()), a115 + " | " + a12 + " | " + a100m);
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
  await page.click("#casoAtual"); await page.selectOption("#perfil","ped");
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
  await page.fill("#idade", ""); await page.selectOption("#perfil","adu");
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
  checa("ao confirmar apresentação de adulto incompatível, a receita fica bloqueada", r.ap === 1 && /xarope adulto/.test(r.rx) && /abaixo da idade mínima|abaixo de 12 anos/.test(r.rx) && await page.isDisabled("#copiarRx") && !/10 mL/.test(r.rx.split("\n").slice(3).join(" ")), JSON.stringify(r));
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
  checa("marcar um critério desfaz a confirmação e mantém a leitura parcial", !r.linha && r.on==="false" && await page.isDisabled("#escFicha"), JSON.stringify(r));
  await page.click("#escRestantes");
  checa("com critério marcado só se confirmam os restantes", await page.isDisabled("#escNenhum") && /^CURB-65 1/.test(await page.locator("#escLinha").innerText()));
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
  await page.fill("#idade", "2");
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
  await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "2");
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
  checa("HEART 3 com troponina normal: confirmar tempo e ECG antes de discutir alta", r.neg.tot === 3 && /verificar/.test(r.neg.curta) && /isolado não autoriza alta precoce/.test(r.neg.txt), JSON.stringify(r.neg));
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
    const out = { nada: f(null, null), soVol: f(null, "1000"), zero: f("0", "1000"), duas: f("2", "0"), semVol:f("2",null) }; delete escSel.parkland; return out; });
  checa("Parkland sem o tempo: a vazão vem marcada como válida só se começar na hora da queimadura", /525 mL\/h se iniciado na hora da queimadura/.test(r.nada), r.nada);
  checa("Parkland com volume já feito e sem o tempo: a linha não traz vazão das primeiras 8 h", r.soVol && !/primeiras 8 h \(\d/.test(r.soVol) && /informe o tempo/i.test(r.soVol), r.soVol);
  checa("Parkland sem volume, com duas horas transcorridas: não pressupõe zero", !/mL\/h/.test(r.semVol));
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
  await page.click("#modoFicha"); await page.fill("#f-subj", "dor abdominal");
  const naFicha = await page.inputValue("#rxTexto");
  await page.fill("#rxTexto", naFicha + "\nNOTA DA FICHA");
  await page.click("#modoPed");
  const deVolta = await page.inputValue("#rxTexto");
  await page.click("#modoEsc"); await page.click("#modoFicha");
  const fichaDeNovo = await page.inputValue("#rxTexto");
  checa("ida e volta da Ficha: a receita não mostra texto da ficha e a edição dela volta", /S: DOR ABDOMINAL/.test(naFicha) && !/USO /.test(naFicha) && deVolta === fixo + "\nRETORNO SE PIORA", JSON.stringify([naFicha, deVolta]));
  checa("a ficha editada também volta ao retornar à aba Ficha", /NOTA DA FICHA/.test(fichaDeNovo) && /S: DOR ABDOMINAL/.test(fichaDeNovo), fichaDeNovo);
  await page.click("#modoPed"); await page.click("#limparRx");
  await page.fill("#rxTexto", "TEXTO SOLTO"); await page.click("#limparRx");
  checa("“Limpar” da receita apaga também texto digitado com a receita vazia", (await page.inputValue("#rxTexto")) === "");
  await page.fill("#rxTexto", "TEXTO SOLTO"); await page.click("#novoPac");
  checa("“Novo paciente” apaga texto digitado com a receita vazia", (await page.inputValue("#rxTexto")) === "");
  await page.fill("#peso", "10"); await page.fill("#idade","3"); await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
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
  await page.fill("#f-subj", "dor torácica"); n0 = pergs.length; await page.click("#limparRx");
  checa("“Limpar” da Ficha com texto na ficha e sem receita pergunta antes de apagar", pergs.length === n0 + 1 && await page.evaluate(() => !ficha.subj), pergs.slice(n0).join(" | "));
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
  const L1 = "CEFTRIAXONA 700 MG (2,46 ML DA SOLUÇÃO DE 285 MG/ML) IM, 1X/DIA — LIDOCAÍNA 1%, NUNCA IV", L2 = "CEFTRIAXONA 1.000 MG (3,51 ML DA SOLUÇÃO DE 285 MG/ML) IM, 1X/DIA — LIDOCAÍNA 1%, NUNCA IV";
  checa("ceftriaxona IM 14 kg: linha de conduta com dose, volume e concentração do frasco IM", (await c.locator(".pslinha").innerText()) === L1, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("ceftriaxona IM: a linha entra na conduta da Ficha", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L1, await page.evaluate(() => ficha.cd));
  await c.locator("select.ps").selectOption({ index: 1 });
  checa("escolher a segunda linha muda o visor (teto de 1 g no frasco IM)", (await c.locator(".pslinha").innerText()) === L2, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("o botão acrescenta a linha escolhida, não a primeira", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L2, await page.evaluate(() => ficha.cd));
  await page.fill("#peso", "9");
  checa("mudar o peso devolve a escolha à primeira linha (a posição guardada seria outra dose)", (await page.locator("#det .card.med .pslinha").innerText()) === "CEFTRIAXONA 450 MG (1,58 ML DA SOLUÇÃO DE 285 MG/ML) IM, 1X/DIA — LIDOCAÍNA 1%, NUNCA IV", await page.locator("#det .card.med .pslinha").innerText());
  await page.fill("#peso", "14");
  c = page.locator("#det .card.med");
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("ceftriaxona IM na receita: uso injetável, 50 mg/kg por 3 dias", rx === "USO INJETÁVEL\n\n1) Ceftriaxona 1 g, pó para solução injetável intramuscular (com diluente de lidocaína 1%)\n   Aplicar 700 mg (≈ 2,46 mL a 285 mg/mL, referência Rocefin 1 g em 2,9 mL de lidocaína 1%, nunca IV) por via intramuscular profunda, 1 vez ao dia, por 3 dias (3 frascos). Aplicar em serviço de saúde.", JSON.stringify(rx));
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
  checa("frasco IV: linha de conduta venosa, e o bloco de receita sem seletor de duração", (await c.locator(".pslinha").innerText()) === "CEFTRIAXONA 700 MG (7 ML DA SOLUÇÃO DE 100 MG/ML) IV, 1X/DIA — DILUIR SEM CÁLCIO E INFUNDIR EM PELO MENOS 30 MIN" && (await c.locator("select[aria-label='Duração na receita']").count()) === 0 && /não tem receita/.test(await c.innerText()), await c.locator(".pslinha").innerText());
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
  checa("ipratrópio spray sai com a frequência", /^IPRATRÓPIO 4 JATOS INALATÓRIA, ATÉ 3X, A CADA 20–30 MIN, JUNTO DO Β2$/.test(r.ipra[0]), r.ipra.join(" | "));
  checa("peso fora da faixa pediátrica não gera linha", r.fora === 0);
  checa("sulfato de magnésio 14 kg: 700 mg = 7 mL a 10%", r.mg14.length === 1 && r.mg14[0] === "SULFATO DE MAGNÉSIO 700 MG (7 ML DA SOLUÇÃO DE 100 MG/ML) IV, DOSE ÚNICA, EM 20–60 MIN", r.mg14.join(" | "));
  checa("sulfato de magnésio 50 kg: teto de 2 g = 4 mL a 50%, com a ordem de diluir", r.mg50[0] === "SULFATO DE MAGNÉSIO 2.000 MG (4 ML DA SOLUÇÃO DE 500 MG/ML) IV, DOSE ÚNICA, EM 20–60 MIN — DILUIR EM SF 0,9% ANTES DE INFUNDIR (NO MÁXIMO 20%)", r.mg50.join(" | "));
  checa("penicilina benzatina 25 kg: 1.200.000 UI na conduta", r.benz[0] === "PENICILINA BENZATINA 1.200.000 UI IM, DOSE ÚNICA", r.benz.join(" | "));
  checa("penicilina benzatina na receita: 600.000 UI abaixo de 20 kg e 1.200.000 UI a partir de 20 kg", /^USO INJETÁVEL\n\n1\) Benzilpenicilina benzatina[^\n]*\n   Aplicar 600\.000 UI \(metade do frasco/.test(r.rxBenz[0]) && /Aplicar 1\.200\.000 UI \(1 frasco\)/.test(r.rxBenz[1]), JSON.stringify(r.rxBenz));
  checa("receita de ceftriaxona IM: dose que não cabe no frasco de 500 mg manda usar o de 1 g", /\[dose de 700 mg: usar o frasco de 1 g\]/.test(r.rxCef[0]), r.rxCef[0]);
  checa("receita de ceftriaxona IM: teto de 1 g (30 kg)", /Aplicar 1\.000 mg \(≈ 3,51 mL a 285 mg\/mL, referência Rocefin 1 g/.test(r.rxCef[1]), r.rxCef[1]);
  checa("receita de ceftriaxona IM no frasco de 500 mg, dose única (9 kg)", /Aplicar 450 mg \(≈ 1,8 mL a 250 mg\/mL, referência Rocefin 500 mg em 1,7 mL de lidocaína 1%, nunca IV\) por via intramuscular profunda, em dose única/.test(r.rxCef[2]), r.rxCef[2]);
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
        if (m.rx && m.rx.nome) { selecionados[n] = true; p.receita = receitaCatalogo(n,w,i).split("\n").slice(2).join(" // "); delete selecionados[n]; }
        if (usoUnidadePed(m0)) p.conduta = linhasCatalogoPed(m, w, i);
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
    const rx = (n, k, w, i) => { apSel[n] = k; selecionados[n] = true; const t = receitaCatalogo(n,w,i); delete selecionados[n]; apSel[n] = 0; return t.split("\n").slice(2).join("\n"); };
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
  checa("lote 2: todo item novo tem nome comercial (menos a amicacina, que em 20/12/2026 só tem genérico com registro ativo na Anvisa)", r.semMarca.join(", ") === "Amicacina", r.semMarca.join(", "));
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
      "Metilprednisolona": i => [1, 2, 60, 0, [62.5, 62.5]],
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
  checa("lote 3, Pediatria: classe nova de sedação e intubação, antes da Emergência (a de infusão contínua veio no lote 9 e a de neurologia no lote 10)", r.catsPed === "Analgésicos | Antibióticos VO | Antibióticos IV/IM | Anti-histamínicos | Antieméticos | Corticoides | Inalatórios | Respiratório | Sedação e intubação | Emergência | Infusão contínua | Hidratação | Outros | Neurologia | Olhos, ouvidos e pele" && r.iot === "Fentanil, Cetamina, Midazolam — sedação, Etomidato, Rocurônio, Succinilcolina", r.catsPed + " / " + r.iot);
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
  checa("lote 4: os itens de alta ficam juntos e na ordem revisada, e o adulto tem 358 itens (340 até o lote 6, mais os 14 do lote 7 e os 4 do lote 8; item novo entra na lista do seu lote e na fotografia)", r.foraDeOrdem.length === 0 && r.nAdulto === 358, r.foraDeOrdem.join(", ") + " / " + r.nAdulto + " itens");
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
  checa("lote 5: os itens ficam em Analgésicos, Anti-histamínicos, Respiratório e na classe nova, que é a última e entra depois de Outros (a Neurologia do lote 10 fica entre as duas)", r.cats === "Analgésicos | Anti-histamínicos | Respiratório | Olhos, ouvidos e pele" && /\| Outros \| Neurologia \| Olhos, ouvidos e pele$/.test(r.catsMed), r.cats + " / " + r.catsMed);
  checa("lote 5: a classe nova tem os 6 itens revisados, na ordem", r.novaClasse === "Tobramicina colírio; Cetotifeno colírio; Ciprofloxacino + hidrocortisona otológico; Lidocaína + prilocaína; Desonida creme; Mometasona creme", r.novaClasse);
  checa("lote 5: a Pediatria tem 152 itens (111 até o lote 5, mais os 15 do lote 6, os 5 do lote 8, os 8 do lote 9, os 8 do lote 10 e os 5 do lote 12) e 13 tópicos, e o adulto tem 358 (340 até o lote 6, mais os 14 do lote 7 e os 4 do lote 8)", r.nMeds === 152 && r.nTop === 13 && r.nAdulto === 358, r.nMeds + " / " + r.nTop + " / " + r.nAdulto);
  checa("lote 5: todos os itens aparecem em Uso domiciliar", r.domi.length === 0, r.domi.join(", "));
  checa("lote 5: os 3 tópicos têm descrição, grupo TÓPICO, texto de receita e nome comercial", r.top === "true,true,true", r.top);
  checa("lote 5: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 5: a busca na Pediatria acha cada item pelo nome comercial", r.busca === "clenil = Beclometasona spray — manutenção | flixotide = Fluticasona spray — manutenção | singulair = Montelucaste | montelair = Montelucaste | profenid = Cetoprofeno gotas | allegra = Fexofenadina | avamys = Fluticasona spray nasal | nasonex = Mometasona spray nasal | otociriax = Ciprofloxacino + hidrocortisona otológico | tobrex = Tobramicina colírio | octifen = Cetotifeno colírio | emla = Lidocaína + prilocaína | adinos = Desonida creme | topison = Mometasona creme | hipoglos = Óxido de zinco + vitaminas A e D pomada | bepantriz = Dexpantenol 5% pomada | bactroban = Mupirocina 2% pomada | symbicort = Formoterol + budesonida 6 + 100 mcg | seretide = Salmeterol + fluticasona | mucosolvan = Ambroxol", r.busca);
  checa("lote 5: simeticona de adulto com o número de gotas de cada marca (Luftal 13, Flagass 16, Mylicon 7) na faixa, na conduta e nas duas opções de receita; a Pediatria segue com 13 gotas acima de 12 anos", r.sim === JSON.stringify(LOTE5_SIM) + " // SIMETICONA 13 GOTAS VO (LUFTAL; FLAGASS: 16 GOTAS; MYLICON: 7 GOTAS) // ped: Dar 4 gotas |Dar 8 gotas |Dar 8 gotas |Dar 13 gotas", r.sim);
  checa("lote 5, receita: uma parte só, com oral, inalatório, nasal, oftálmico, otológico e tópico nessa ordem e numeração seguida", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Montelucaste de sódio 4 mg, granulado \(sachê\)[^\n]*\n   Dar o conteúdo de 1 sachê[\s\S]*\n\n\nUSO INALATÓRIO\n\n2\) Dipropionato de beclometasona 50 mcg\/dose[\s\S]*\n\n\nUSO NASAL\n\n3\) Furoato de mometasona 50 mcg\/dose[^\n]*\n   Aplicar 1 jato em cada narina[\s\S]*\n\n\nUSO OFTÁLMICO\n\n4\) Tobramicina 3 mg\/mL[\s\S]*\n\n\nUSO OTOLÓGICO\n\n5\) Cloridrato de ciprofloxacino 2 mg\/mL \+ hidrocortisona 10 mg\/mL[\s\S]*\n\n\nUSO TÓPICO\n\n6\) Desonida 0,5 mg\/g, creme[^\n]*\n   Aplicar fina camada na área afetada 1 vez ao dia por 7 dias\.\n\n7\) Mupirocina 2% pomada[^\n]*\n   Aplicar fina camada na lesão, após limpeza com água e sabão, 3 vezes ao dia por 7 dias\.$/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.fill("#idade", "5");
  const chips = await page.locator("#chips .chip").allInnerTexts();
  checa("lote 5 na tela: a classe Olhos, ouvidos e pele aparece depois de Outros e de Neurologia (lote 10) e logo antes de Tópicos", chips.indexOf("Neurologia") === chips.indexOf("Outros") + 1 && chips.indexOf("Olhos, ouvidos e pele") === chips.indexOf("Neurologia") + 1 && chips.indexOf("Tópicos") === chips.indexOf("Olhos, ouvidos e pele") + 1, chips.join(" | "));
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
  checa("mometasona nasal na tela com 1 ano: a etiqueta vermelha do cartão e o resumo da lista avisam a idade mínima de 2 anos", (await c.locator(".tag.danger").allInnerTexts()).join(" | ").includes("ABAIXO da idade mínima: 2 anos") && (await page.locator("#rol .it.on .rs.alerta").allInnerTexts()).join(" | ") === "abaixo da idade mínima: 2 anos", (await c.locator(".tag").allInnerTexts()).join(" | ") + " / " + (await page.locator("#rol .it.on .rs").innerText()));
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

/* LOTE6-INICIO: a fotografia usa fotoLote2 e fotoTextosLote3 e confere tests/lote6-esperado.json e tests/lote6-textos.json */
const LOTE6 = {
  INJ: [], EMERG: [], ALTA: [], TOP: [],
  /* Pediatria: nome -> pares [peso em kg, idade em meses] fotografados (idade mínima, tetos e casos sem idade incluídos) */
  PED: {
    "Cefaclor": [[3, 0], [3, 1], [8, 10], [12, 24], [20, 72], [25, 96], [26, 96], [40, 144], [60, 180], [12, null]],
    "Doxiciclina — febre maculosa": [[10, 24], [20, 72], [44, 120], [44.9, 130], [45, 130], [60, 180], [20, null]],
    "Rifampicina — contato de meningite": [[3, 0], [3, 0.5], [3, 1], [4.5, 1], [10.5, 12], [10, 12], [20, 72], [30, 100], [31, 100], [60, 144], [61, 150], [70, 180], [20, null]],
    "Cefazolina": [[3, 0], [3, 1], [12, 12], [20, 72], [60, 144], [61, 150], [70, 180], [150, 200], [20, null]],
    "Cefepima": [[4, 1], [4, 2], [12, 12], [20, 72], [40, 144], [41, 150], [60, 180], [150, 200], [20, null]],
    "Ceftazidima": [[4, 1], [4, 2], [12, 12], [20, 72], [40, 144], [41, 150], [60, 180], [150, 200], [20, null]],
    "Cefotaxima": [[3, 0], [3, 1], [12, 12], [20, 72], [40, 144], [41, 150], [70, 180], [150, 200], [20, null]],
    "Vancomicina": [[3, 0], [3, 1], [5, 2.9], [5, 3], [40, null], [12, 12], [20, 72], [50, 144], [51, 150], [150, 200], [20, null]],
    "Meropenem": [[5, 2], [5, 3], [12, 12], [20, 72], [50, 144], [51, 150], [150, 200], [20, null]],
    "Meropenem — meningite": [[5, 2], [5, 3], [12, 12], [20, 72], [50, 144], [51, 150], [70, 180], [150, 200], [20, null]],
    "Piperacilina + tazobactam": [[11, 23], [11, 24], [20, 72], [40, 144], [41, 150], [70, 180], [150, 200], [20, null]],
    "Ampicilina + sulbactam": [[3, 0], [3, 1], [8, 11.9], [8, 12], [20, 72], [40, 144], [41, 150], [70, 180], [150, 200], [20, null]],
    "Amicacina": [[3, 0], [12, 12], [20, 72], [100, 180], [101, 200], [150, 200], [20, null]],
    "Metronidazol injetável": [[3, 0], [12, 12], [20, 72], [40, 143.9], [40, 144], [66, 100], [67, 100], [150, 100], [150, 200], [20, null]],
    "Aciclovir injetável": [[3, 0], [12, 12], [20, 72], [40, 143.9], [40, 144], [60, 180], [150, 100], [150, 200], [20, null]],
  },
};
/* Tabela escrita à mão a partir das bulas e diretrizes (não sai do index.html). Por apresentação:
   m = "dia" (mg/kg/dia dividido em n tomadas) ou "dose" (mg/kg por dose); fx = faixa em mg/kg, ou degraus [idade em meses a partir da qual vale, mínimo, máximo];
   td = teto por dose (mg); tdia = teto por dia (mg); c = mg/mL; ps = nome na conduta; sol = texto do frasco; f = frequência; fim = fecho da linha da conduta; alt = [tomadas, rótulo] do intervalo alternativo.
   O teste refaz as contas com ela, de 3 a 150 kg. */
const LOTE6_TAB = {
  "Cefaclor": [{ m: "dia", fx: [[0, 20, 40]], n: 3, tdia: 1000, c: 50, f: "8/8 h" }, { m: "dia", fx: [[0, 20, 40]], n: 2, tdia: 1000, c: 75, f: "12/12 h" }],
  "Cefazolina": [{ m: "dia", fx: [[0, 25, 100]], n: 3, tdia: 6000, c: 94, ps: "CEFAZOLINA", sol: "DA SOLUÇÃO DE 94 MG/ML", f: "8/8 h", alt: [4, "6/6 h"] }],
  "Cefepima": [{ m: "dose", fx: [[0, 50, 50]], n: 1, td: 2000, c: 90, ps: "CEFEPIMA", sol: "DA SOLUÇÃO DE 90 MG/ML", f: "12/12 h" }, { m: "dose", fx: [[0, 50, 50]], n: 1, td: 2000, c: 160, ps: "CEFEPIMA", sol: "DA SOLUÇÃO DE 160 MG/ML", f: "12/12 h" }],
  "Ceftazidima": [{ m: "dia", fx: [[0, 100, 150]], n: 3, tdia: 6000, ps: "CEFTAZIDIMA", f: "8/8 h" }],
  "Cefotaxima": [{ m: "dia", fx: [[0, 100, 200]], n: 4, td: 2000, c: 95, ps: "CEFOTAXIMA", sol: "DA SOLUÇÃO DE 95 MG/ML", f: "6/6 h", alt: [3, "8/8 h"] }],
  "Vancomicina": [{ m: "dose", fx: [[0, 10, 10], [3, 10, 15]], n: 1, td: 750, c: 50, ps: "VANCOMICINA", sol: "DA SOLUÇÃO DE 50 MG/ML", f: "6/6 h", fim: " — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN" }],
  "Meropenem": [{ m: "dose", fx: [[0, 10, 20]], n: 1, td: 1000, c: 50, ps: "MEROPENEM", sol: "DA SOLUÇÃO DE 50 MG/ML", f: "8/8 h" }],
  "Meropenem — meningite": [{ m: "dose", fx: [[0, 40, 40]], n: 1, td: 2000, c: 50, ps: "MEROPENEM", sol: "DA SOLUÇÃO DE 50 MG/ML", f: "8/8 h" }],
  "Piperacilina + tazobactam": [{ m: "dose", fx: [[0, 100, 100]], n: 1, td: 4000, c: 174, ps: "PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA)", sol: "DA SOLUÇÃO DO FRASCO DE 4,5 G RECONSTITUÍDO COM 20 ML", f: "8/8 h" }],
  "Ampicilina + sulbactam": [{ m: "dia", fx: [[0, 150, 150], [12, 150, 300]], n: 4, td: 3000, c: 375, ps: "AMPICILINA + SULBACTAM", sol: "DA SOLUÇÃO DE 375 MG/ML", f: "6/6 h", alt: [3, "8/8 h"] }],
  "Amicacina": [{ m: "dia", fx: [[0, 15, 15]], n: 2, tdia: 1500, c: 250, ps: "AMICACINA", sol: "DA SOLUÇÃO DE 250 MG/ML", f: "12/12 h", alt: [3, "8/8 h"] }, { m: "dia", fx: [[0, 15, 15]], n: 2, tdia: 1500, c: 50, ps: "AMICACINA", sol: "DA SOLUÇÃO DE 50 MG/ML", f: "12/12 h", alt: [3, "8/8 h"] }],
  "Metronidazol injetável": [{ m: "dose", fx: [[0, 7.5, 7.5]], n: 1, td: 500, c: 5, ps: "METRONIDAZOL", sol: "DA SOLUÇÃO DE 5 MG/ML", f: "8/8 h", fim: " — INFUNDIR EM 20 A 60 MIN" }],
  "Aciclovir injetável": [{ m: "dose", fx: [[0, 10, 20], [144, 5, 10]], n: 1, c: 25, ps: "ACICLOVIR", sol: "DA SOLUÇÃO DE 25 MG/ML", f: "8/8 h", fim: " — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA" }],
};
/* Idades (meses, de 0 a 215, com 20 e 40 kg) em que o cartão, a linha da conduta ou o texto da receita mudam, por apresentação. Fora delas, nada muda. */
const LOTE6_DEGRAUS = { "Cefaclor": [[1], [1]], "Doxiciclina — febre maculosa": [[]], "Rifampicina — contato de meningite": [[1], [1]], "Cefazolina": [[1]], "Cefepima": [[2], [2]], "Ceftazidima": [[2]], "Cefotaxima": [[1]], "Vancomicina": [[1, 3]], "Meropenem": [[3]], "Meropenem — meningite": [[3]], "Piperacilina + tazobactam": [[24]], "Ampicilina + sulbactam": [[1, 12]], "Amicacina": [[], []], "Metronidazol injetável": [[]], "Aciclovir injetável": [[144]] };
/* Frases de segurança que têm de estar nos cuidados de cada item. */
const LOTE6_OBS = {
  "Cefaclor": ["20 mg/kg/dia nas infecções comuns e 40 mg/kg/dia na otite média e nos casos graves, máx. 1 g/dia", "a de 375 mg/5 mL, de 12 em 12 horas", "o rótulo americano só prevê 12/12 h na otite média e na faringite", "Tomar 1 hora antes ou 2 horas depois das refeições", "Contraindicado em menores de 1 mês", "Faringoamigdalite estreptocócica: 10 dias"],
  "Doxiciclina — febre maculosa": ["em qualquer idade e gravidade", "abaixo de 45 kg, 2,2 mg/kg de 12/12 h", "a partir de 45 kg, 100 mg de 12/12 h", "dura em geral 7 dias e é mantido até 3 dias depois do fim da febre (o que for mais longo)", "via endovenosa, em internação", "Notificação imediata.", "A bula contraindica a doxiciclina em menores de 8 anos", "dar uma parte é adaptação; medir a água com seringa, mexer bem, aspirar logo e, se possível, dar a primeira dose no serviço", "Pode ser dada com alimento ou leite se houver enjoo (a absorção muda pouco)", "separar de antiácidos e ferro"],
  "Rifampicina — contato de meningite": ["10 mg/kg (máx. 600 mg) de 12/12 h por 2 dias; menores de 1 mês, 5 mg/kg", "20 mg/kg (máx. 600 mg) 1 vez ao dia por 4 dias; menores de 1 mês, 10 mg/kg", "nas primeiras 48 horas", "Dar em jejum (30 min antes ou 2 horas depois das refeições)", "Quem chega a 600 mg pode usar 2 cápsulas de 300 mg", "A suspensão não é vendida em farmácia: é fornecida pela vigilância (SUS); o Rifaldin só existe em cápsula de 300 mg", "a nota da SMS-SP não recomenda (usar ceftriaxona); o Guia do Ministério admite o uso, a critério médico", "vigilância epidemiológica (notificação imediata)", "reduz o efeito do anticoncepcional hormonal"],
  "Cefazolina": ["25–50 mg/kg/dia; grave, 100 mg/kg/dia; em 3 ou 4 doses", "Limite do adulto: 6 g/dia", "Abaixo de 1 mês a bula traz 20 mg/kg a cada 8 ou 12 horas", "A bula contraindica em quem já teve reação alérgica a penicilinas ou a outras cefalosporinas"],
  "Cefepima": ["De 2 meses a 16 anos e até 40 kg: 50 mg/kg por dose a cada 12 horas", "na neutropenia febril, a cada 8 horas", "dose do adulto (2 g)", "Infundir em cerca de 30 min", "encefalopatia"],
  "Ceftazidima": ["30 a 100 mg/kg/dia em 2 ou 3 doses", "até 150 mg/kg/dia em 3 doses, máx. 6 g/dia", "menores de 2 meses: 25 a 60 mg/kg/dia em 2 doses"],
  "Cefotaxima": ["50 a 100 mg/kg/dia a cada 6 a 12 horas", "150 a 200 mg/kg/dia", "a partir de 50 kg, dose de adulto", "até 7 dias, 50 mg/kg a cada 12 horas; de 8 a 28 dias, 50 mg/kg a cada 8 horas", "IV lenta em 3 a 5 min ou infusão: bólus em menos de 1 min por cateter central causou arritmia grave"],
  "Vancomicina": ["10 mg/kg a cada 6 horas (ou 20 mg/kg a cada 12 horas)", "60 a 80 mg/kg/dia a cada 6 a 8 horas (a partir de 3 meses)", "não precisa de mais de 3 g/dia (máximo empírico habitual: 3,6 g/dia)", "abaixo de 3 meses, só os 10 mg/kg da bula", "para em 750 mg por dose (3 g/dia)", "dose inicial de 15 mg/kg e depois 10 mg/kg a cada 12 horas (1ª semana) ou a cada 8 horas (até 1 mês)", "síndrome do homem vermelho", "ajustar pela função renal"],
  "Meropenem": ["10 a 40 mg/kg a cada 8 horas", "neutropenia febril, 20 mg/kg", "Acima de 50 kg, dose de adulto", "bólus de cerca de 5 min ou infusão em 15 a 30 min", "Reduz o nível do ácido valproico"],
  "Meropenem — meningite": ["40 mg/kg a cada 8 horas, sem passar de 2 g por dose", "Preferir infusão em 15 a 30 min", "ácido valproico"],
  "Piperacilina + tazobactam": ["de 2 a 12 anos e até 40 kg", "100 mg de piperacilina + 12,5 mg de tazobactam por kg a cada 8 horas", "com menos de 50 kg, 80 mg + 10 mg por kg a cada 6 horas", "de 2 a 9 meses, 80 mg + 10 mg por kg a cada 8 horas", "Infundir em 30 min"],
  "Ampicilina + sulbactam": ["150 mg/kg/dia (100 mg de ampicilina + 50 mg de sulbactam) a cada 6 ou 8 horas", "na 1ª semana de vida, 75 mg/kg/dia de 12/12 h", "300 mg/kg/dia a cada 6 horas a partir de 1 ano", "Abaixo de 1 mês não há linha de conduta, e o número do cartão (150 mg/kg/dia) não vale para a 1ª semana de vida", "o app não distingue os dias de vida", "Máx. 12 g/dia (4 g de sulbactam)", "IV lenta em pelo menos 3 min"],
  "Amicacina": ["15 mg/kg/dia em 2 ou 3 doses (7,5 mg/kg a cada 12 horas ou 5 mg/kg a cada 8 horas), máx. 1,5 g/dia", "dose inicial de 10 mg/kg e depois 7,5 mg/kg a cada 12 horas", "infundir em 30 a 60 min (lactentes, 1 a 2 horas)", "Nefro e ototóxica"],
  "Metronidazol injetável": ["7,5 mg/kg (1,5 mL/kg) a cada 8 horas", "maiores de 12 anos, 500 mg (1 bolsa) a cada 8 horas, sem falar em peso", "O cartão mantém 7,5 mg/kg com teto de 500 mg em qualquer idade, porque 500 mg num adolescente de 25 kg seriam 20 mg/kg por dose", "(7,5 mg/kg a cada 6 horas, cerca de 500 mg para 70 kg)", "Infundir em 20 a 60 min (a bula brasileira manda 5 mL/min para a bolsa de 100 mL; o rótulo americano, 1 hora)", "Menores de 4 meses (rótulo americano, infecção intra-abdominal): ataque de 15 mg/kg e, 24 horas depois, 7,5 mg/kg a cada 12 horas (idade pós-menstrual de 23 a menos de 34 semanas), a cada 8 horas (34 a 40 semanas) ou a cada 6 horas (mais de 40 até 48 semanas)"],
  "Aciclovir injetável": ["Menores de 12 anos: 20 mg/kg na encefalite herpética (10 dias) e na varicela ou zóster do imunodeprimido (7 dias); 10 mg/kg no herpes simples", "A partir de 12 anos: 10 mg/kg e 5 mg/kg", "Sempre a cada 8 horas", "10 mg/kg a cada 8 horas por 10 dias; diretrizes usam 20 mg/kg por 14 a 21 dias", "250 ou 500 mg/m² a cada 8 horas", "No obeso, calcular pelo peso ideal", "Ajustar na insuficiência renal"],
};
/* Situação na RENAME 2024, conferida no texto da RENAME, e os nomes comerciais do adulto que o lote mexeu. */
const LOTE6_RENAME = { "Cefaclor": false, "Doxiciclina — febre maculosa": true, "Rifampicina — contato de meningite": true, "Cefazolina": false, "Cefepima": false, "Ceftazidima": false, "Cefotaxima": true, "Vancomicina": false, "Meropenem": false, "Meropenem — meningite": false, "Piperacilina + tazobactam": false, "Ampicilina + sulbactam": false, "Amicacina": true, "Metronidazol injetável": false, "Aciclovir injetável": true };
const LOTE6_MARCAS_ADULTO = { "Cefepima": ["Clocef", "Unifepim"], "Ampicilina + sulbactam": ["Ampctan", "Ulctam"], "Amicacina": [], "Meropenem": ["Meronem"], "Vancomicina": ["Vancocina CP", "Vancoson", "Novamicin"], "Metronidazol injetável": ["Metronack", "Hidazol", "Endonidazol"], "Aciclovir injetável": ["Uni-Vir"] };
const LOTE6_EXATO = [
  ["Cefaclor",0,3,0,"Dose: 20 – 40 mg | Volume: 0,4 – 0,8 mL | Frequência: 8/8 h | Total/dia: 60 – 120 mg","","Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total","Dar 0,8 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",0,3,1,"Dose: 20 – 40 mg | Volume: 0,4 – 0,8 mL | Frequência: 8/8 h | Total/dia: 60 – 120 mg","CEFACLOR 20 MG (0,4 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 40 MG (0,8 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total","Dar 0,8 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",0,12,24,"Dose: 80 – 160 mg | Volume: 1,6 – 3,2 mL | Frequência: 8/8 h | Total/dia: 240 – 480 mg","CEFACLOR 80 MG (1,6 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 160 MG (3,2 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 90 mL no total","Dar 3 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",0,25,96,"Dose: 167 – 333 mg | Volume: 3,3 – 6,7 mL | Frequência: 8/8 h | Total/dia: 500 – 1.000 mg","CEFACLOR 167 MG (3,3 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 333 MG (6,7 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 195 mL no total","Dar 6,5 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",0,60,180,"Dose: 333 mg | Volume: 6,7 mL | Frequência: 8/8 h | Total/dia: 1.000 mg","CEFACLOR 333 MG (6,7 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 195 mL no total","Dar 6,5 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",0,12,null,"Dose: 80 – 160 mg | Volume: 1,6 – 3,2 mL | Frequência: 8/8 h | Total/dia: 240 – 480 mg","","Cefaclor 250 mg/5 mL, suspensão oral — 90 mL no total","Dar 3 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Cefaclor",1,12,24,"Dose: 120 – 240 mg | Volume: 1,6 – 3,2 mL | Frequência: 12/12 h | Total/dia: 240 – 480 mg","CEFACLOR 120 MG (1,6 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H || CEFACLOR 240 MG (3,2 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H","Cefaclor 375 mg/5 mL, suspensão oral — 60 mL no total","Dar 3 mL por via oral de 12 em 12 horas por 10 dias."],
  ["Cefaclor",1,60,180,"Dose: 500 mg | Volume: 6,7 mL | Frequência: 12/12 h | Total/dia: 1.000 mg","CEFACLOR 500 MG (6,7 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H","Cefaclor 375 mg/5 mL, suspensão oral — 130 mL no total","Dar 6,5 mL por via oral de 12 em 12 horas por 10 dias."],
  ["Doxiciclina — febre maculosa",0,10,24,"Dose: 22 mg (2,2 mg/kg) | Frequência: 12/12 h | Como dar: dissolver 1 comprimido solúvel de 100 mg em 50 mL de água (2 mg/mL) e dar 11 mL; desprezar o resto | Duração: em geral 7 dias; manter até completar 3 dias sem febre","DOXICICLINA 22 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar 11 mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre (para 7 dias, 14 comprimidos). Dar com bastante água; pode ser com alimento ou leite se enjoar; não dar junto com antiácido ou ferro."],
  ["Doxiciclina — febre maculosa",0,44.9,130,"Dose: 99 mg (2,2 mg/kg) | Frequência: 12/12 h | Como dar: dissolver 1 comprimido solúvel de 100 mg em 50 mL de água (2 mg/mL) e dar 49,5 mL; desprezar o resto | Duração: em geral 7 dias; manter até completar 3 dias sem febre","DOXICICLINA 99 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar 49,5 mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre (para 7 dias, 14 comprimidos). Dar com bastante água; pode ser com alimento ou leite se enjoar; não dar junto com antiácido ou ferro."],
  ["Doxiciclina — febre maculosa",0,45,130,"Dose: 100 mg (1 comprimido; peso ≥ 45 kg) | Frequência: 12/12 h | Duração: em geral 7 dias; manter até completar 3 dias sem febre","DOXICICLINA 100 MG (1 COMPRIMIDO; PESO ≥ 45 KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Tomar 1 comprimido por via oral de 12 em 12 horas. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre (para 7 dias, 14 comprimidos). Dar com bastante água; pode ser com alimento ou leite se enjoar; não dar junto com antiácido ou ferro."],
  ["Doxiciclina — febre maculosa",0,20,null,"Dose: 44 mg (2,2 mg/kg) | Frequência: 12/12 h | Como dar: dissolver 1 comprimido solúvel de 100 mg em 50 mL de água (2 mg/mL) e dar 22 mL; desprezar o resto | Duração: em geral 7 dias; manter até completar 3 dias sem febre","DOXICICLINA 44 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar 22 mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre (para 7 dias, 14 comprimidos). Dar com bastante água; pode ser com alimento ou leite se enjoar; não dar junto com antiácido ou ferro."],
  ["Rifampicina — contato de meningite",0,3,0,"Dose: 15 mg (5 mg/kg) | Volume: 0,8 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 15 MG (5 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 0,8 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,3,0.5,"Dose: 15 mg (5 mg/kg) | Volume: 0,8 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 15 MG (5 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 0,8 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,3,1,"Dose: 30 mg (10 mg/kg) | Volume: 1,5 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 30 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 1,5 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,4.5,1,"Dose: 45 mg (10 mg/kg) | Volume: 2,3 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 45 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 2,3 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,10.5,12,"Dose: 105 mg (10 mg/kg) | Volume: 5,5 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 105 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 5,5 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,20,72,"Dose: 200 mg (10 mg/kg) | Volume: 10 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 200 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 10 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,30,100,"Dose: 300 mg (10 mg/kg) | Volume: 15 mL da suspensão de 20 mg/mL (ou 1 cápsula de 300 mg) | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 300 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 15 mL (ou 1 cápsula de 300 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,61,150,"Dose: 600 mg (10 mg/kg) | Volume: 30 mL da suspensão de 20 mg/mL (ou 2 cápsulas de 300 mg) | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 600 MG (10 MG/KG) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","Dar 30 mL (ou 2 cápsulas de 300 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,20,null,"Dose: 200 mg (10 mg/kg; 5 mg/kg se < 1 mês) | Volume: 10 mL da suspensão de 20 mg/mL | Frequência: 12/12 h, por 2 dias (4 doses)","RIFAMPICINA 200 MG (10 MG/KG; 5 MG/KG SE < 1 MÊS) VO, 12/12 H, POR 2 DIAS (4 DOSES)","Rifampicina 20 mg/mL, suspensão oral","[dose para 1 mês ou mais; abaixo de 1 mês, metade] Dar 10 mL por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",1,3,0.5,"Dose: 30 mg (10 mg/kg) | Volume: 1,5 mL da suspensão de 20 mg/mL | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 30 MG (10 MG/KG) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","Dar 1,5 mL por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,3,1,"Dose: 60 mg (20 mg/kg) | Volume: 3 mL da suspensão de 20 mg/mL | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 60 MG (20 MG/KG) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","Dar 3 mL por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,20,72,"Dose: 400 mg (20 mg/kg) | Volume: 20 mL da suspensão de 20 mg/mL | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 400 MG (20 MG/KG) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","Dar 20 mL por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,15,40,"Dose: 300 mg (20 mg/kg) | Volume: 15 mL da suspensão de 20 mg/mL (ou 1 cápsula de 300 mg) | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 300 MG (20 MG/KG) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","Dar 15 mL (ou 1 cápsula de 300 mg) por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,31,100,"Dose: 600 mg (20 mg/kg) | Volume: 30 mL da suspensão de 20 mg/mL (ou 2 cápsulas de 300 mg) | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 600 MG (20 MG/KG) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","Dar 30 mL (ou 2 cápsulas de 300 mg) por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,20,null,"Dose: 400 mg (20 mg/kg; 10 mg/kg se < 1 mês) | Volume: 20 mL da suspensão de 20 mg/mL | Frequência: 1x/dia, por 4 dias","RIFAMPICINA 400 MG (20 MG/KG; 10 MG/KG SE < 1 MÊS) VO, 1X/DIA, POR 4 DIAS","Rifampicina 20 mg/mL, suspensão oral","[dose para 1 mês ou mais; abaixo de 1 mês, metade] Dar 20 mL por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Cefazolina",0,3,0,"Dose: 25 – 100 mg | Volume: 0,27 – 1,1 mL | Frequência: 8/8 h | Se 6/6 h: 18,8 – 75 mg por dose (0,2 – 0,8 mL) | Total/dia (8/8 h): 75 – 300 mg","","",""],
  ["Cefazolina",0,3,1,"Dose: 25 – 100 mg | Volume: 0,27 – 1,1 mL | Frequência: 8/8 h | Se 6/6 h: 18,8 – 75 mg por dose (0,2 – 0,8 mL) | Total/dia (8/8 h): 75 – 300 mg","CEFAZOLINA 25 MG (0,27 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H || CEFAZOLINA 100 MG (1,1 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H","",""],
  ["Cefazolina",0,20,72,"Dose: 167 – 667 mg | Volume: 1,8 – 7,1 mL | Frequência: 8/8 h | Se 6/6 h: 125 – 500 mg por dose (1,3 – 5,3 mL) | Total/dia (8/8 h): 500 – 2.000 mg","CEFAZOLINA 167 MG (1,8 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H || CEFAZOLINA 667 MG (7,1 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H","",""],
  ["Cefazolina",0,70,180,"Dose: 583 – 2.000 mg | Volume: 6,2 – 21,3 mL | Frequência: 8/8 h | Se 6/6 h: 438 – 1.500 mg por dose (4,7 – 16 mL) | Total/dia (8/8 h): 1.750 – 6.000 mg","CEFAZOLINA 583 MG (6,2 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H || CEFAZOLINA 2.000 MG (21,3 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H","",""],
  ["Cefazolina",0,20,null,"Dose: 167 – 667 mg | Volume: 1,8 – 7,1 mL | Frequência: 8/8 h | Se 6/6 h: 125 – 500 mg por dose (1,3 – 5,3 mL) | Total/dia (8/8 h): 500 – 2.000 mg","","",""],
  ["Cefepima",0,4,1,"Dose: 200 mg | Volume: 2,2 mL | Frequência: 12/12 h","","",""],
  ["Cefepima",0,4,2,"Dose: 200 mg | Volume: 2,2 mL | Frequência: 12/12 h","CEFEPIMA 200 MG (2,2 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H","",""],
  ["Cefepima",0,20,72,"Dose: 1.000 mg | Volume: 11,1 mL | Frequência: 12/12 h","CEFEPIMA 1.000 MG (11,1 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H","",""],
  ["Cefepima",0,41,150,"Dose: 2.000 mg | Volume: 22,2 mL | Frequência: 12/12 h","CEFEPIMA 2.000 MG (22,2 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H","",""],
  ["Cefepima",0,150,200,"Dose: 2.000 mg | Volume: 22,2 mL | Frequência: 12/12 h","CEFEPIMA 2.000 MG (22,2 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H","",""],
  ["Cefepima",1,20,72,"Dose: 1.000 mg | Volume: 6,3 mL | Frequência: 12/12 h","CEFEPIMA 1.000 MG (6,3 ML DA SOLUÇÃO DE 160 MG/ML) IV, 12/12 H","",""],
  ["Ceftazidima",0,4,2,"Dose: 133 – 200 mg | Frequência: 8/8 h | Total/dia: 400 – 600 mg","CEFTAZIDIMA 133 MG IV, 8/8 H || CEFTAZIDIMA 200 MG IV, 8/8 H","",""],
  ["Ceftazidima",0,20,72,"Dose: 667 – 1.000 mg | Frequência: 8/8 h | Total/dia: 2.000 – 3.000 mg","CEFTAZIDIMA 667 MG IV, 8/8 H || CEFTAZIDIMA 1.000 MG IV, 8/8 H","",""],
  ["Ceftazidima",0,60,180,"Dose: 2.000 mg | Frequência: 8/8 h | Total/dia: 6.000 mg","CEFTAZIDIMA 2.000 MG IV, 8/8 H","",""],
  ["Cefotaxima",0,3,1,"Dose: 75 – 150 mg | Volume: 0,79 – 1,6 mL | Frequência: 6/6 h | Se 8/8 h: 100 – 200 mg por dose (1,1 – 2,1 mL) | Total/dia (6/6 h): 300 – 600 mg","CEFOTAXIMA 75 MG (0,79 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H || CEFOTAXIMA 150 MG (1,6 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H","",""],
  ["Cefotaxima",0,20,72,"Dose: 500 – 1.000 mg | Volume: 5,3 – 10,5 mL | Frequência: 6/6 h | Se 8/8 h: 667 – 1.333 mg por dose (7 – 14 mL) | Total/dia (6/6 h): 2.000 – 4.000 mg","CEFOTAXIMA 500 MG (5,3 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H || CEFOTAXIMA 1.000 MG (10,5 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H","",""],
  ["Cefotaxima",0,70,180,"Dose: 1.750 – 2.000 mg | Volume: 18,4 – 21,1 mL | Frequência: 6/6 h | Se 8/8 h: 2.000 mg por dose (21,1 mL) | Total/dia (6/6 h): 7.000 – 8.000 mg","CEFOTAXIMA 1.750 MG (18,4 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H || CEFOTAXIMA 2.000 MG (21,1 ML DA SOLUÇÃO DE 95 MG/ML) IV, 6/6 H","",""],
  ["Vancomicina",0,3,1,"Dose: 30 mg | Volume: 0,6 mL | Frequência: 6/6 h","VANCOMICINA 30 MG (0,6 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN","",""],
  ["Vancomicina",0,5,2.9,"Dose: 50 mg | Volume: 1 mL | Frequência: 6/6 h","VANCOMICINA 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN","",""],
  ["Vancomicina",0,5,3,"Dose: 50 – 75 mg | Volume: 1 – 1,5 mL | Frequência: 6/6 h","VANCOMICINA 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN || VANCOMICINA 75 MG (1,5 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN","",""],
  ["Vancomicina",0,40,null,"Dose: 400 – 600 mg | Volume: 8 – 12 mL | Frequência: 6/6 h","","",""],
  ["Vancomicina",0,20,72,"Dose: 200 – 300 mg | Volume: 4 – 6 mL | Frequência: 6/6 h","VANCOMICINA 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN || VANCOMICINA 300 MG (6 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN","",""],
  ["Vancomicina",0,50,144,"Dose: 500 – 750 mg | Volume: 10 – 15 mL | Frequência: 6/6 h","VANCOMICINA 500 MG (10 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN || VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 75 MIN","",""],
  ["Vancomicina",0,51,150,"Dose: 510 – 750 mg | Volume: 10,2 – 15 mL | Frequência: 6/6 h","VANCOMICINA 510 MG (10,2 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 60 MIN || VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 75 MIN","",""],
  ["Vancomicina",0,150,200,"Dose: 750 mg | Volume: 15 mL | Frequência: 6/6 h","VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM PELO MENOS 75 MIN","",""],
  ["Meropenem",0,5,2,"Dose: 50 – 100 mg | Volume: 1 – 2 mL | Frequência: 8/8 h","","",""],
  ["Meropenem",0,5,3,"Dose: 50 – 100 mg | Volume: 1 – 2 mL | Frequência: 8/8 h","MEROPENEM 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H || MEROPENEM 100 MG (2 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Meropenem",0,20,72,"Dose: 200 – 400 mg | Volume: 4 – 8 mL | Frequência: 8/8 h","MEROPENEM 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H || MEROPENEM 400 MG (8 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Meropenem",0,51,150,"Dose: 510 – 1.000 mg | Volume: 10,2 – 20 mL | Frequência: 8/8 h","MEROPENEM 510 MG (10,2 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H || MEROPENEM 1.000 MG (20 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Meropenem — meningite",0,5,3,"Dose: 200 mg | Volume: 4 mL | Frequência: 8/8 h","MEROPENEM 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Meropenem — meningite",0,20,72,"Dose: 800 mg | Volume: 16 mL | Frequência: 8/8 h","MEROPENEM 800 MG (16 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Meropenem — meningite",0,51,150,"Dose: 2.000 mg | Volume: 40 mL | Frequência: 8/8 h","MEROPENEM 2.000 MG (40 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H","",""],
  ["Piperacilina + tazobactam",0,11,23,"Dose: 1.100 mg | Volume: 6,3 mL | Frequência: 8/8 h","","",""],
  ["Piperacilina + tazobactam",0,11,24,"Dose: 1.100 mg | Volume: 6,3 mL | Frequência: 8/8 h","PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA) 1.100 MG (6,3 ML DA SOLUÇÃO DO FRASCO DE 4,5 G RECONSTITUÍDO COM 20 ML) IV, 8/8 H","",""],
  ["Piperacilina + tazobactam",0,20,72,"Dose: 2.000 mg | Volume: 11,5 mL | Frequência: 8/8 h","PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA) 2.000 MG (11,5 ML DA SOLUÇÃO DO FRASCO DE 4,5 G RECONSTITUÍDO COM 20 ML) IV, 8/8 H","",""],
  ["Piperacilina + tazobactam",0,41,150,"Dose: 4.000 mg | Volume: 23 mL | Frequência: 8/8 h","PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA) 4.000 MG (23 ML DA SOLUÇÃO DO FRASCO DE 4,5 G RECONSTITUÍDO COM 20 ML) IV, 8/8 H","",""],
  ["Ampicilina + sulbactam",0,3,0,"Dose: 113 mg | Volume: 0,3 mL | Frequência: 6/6 h | Se 8/8 h: 150 mg por dose (0,4 mL) | Total/dia (6/6 h): 450 mg","","",""],
  ["Ampicilina + sulbactam",0,3,1,"Dose: 113 mg | Volume: 0,3 mL | Frequência: 6/6 h | Se 8/8 h: 150 mg por dose (0,4 mL) | Total/dia (6/6 h): 450 mg","AMPICILINA + SULBACTAM 113 MG (0,3 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H","",""],
  ["Ampicilina + sulbactam",0,8,11.9,"Dose: 300 mg | Volume: 0,8 mL | Frequência: 6/6 h | Se 8/8 h: 400 mg por dose (1,1 mL) | Total/dia (6/6 h): 1.200 mg","AMPICILINA + SULBACTAM 300 MG (0,8 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H","",""],
  ["Ampicilina + sulbactam",0,8,12,"Dose: 300 – 600 mg | Volume: 0,8 – 1,6 mL | Frequência: 6/6 h | Se 8/8 h: 400 – 800 mg por dose (1,1 – 2,1 mL) | Total/dia (6/6 h): 1.200 – 2.400 mg","AMPICILINA + SULBACTAM 300 MG (0,8 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H || AMPICILINA + SULBACTAM 600 MG (1,6 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H","",""],
  ["Ampicilina + sulbactam",0,20,72,"Dose: 750 – 1.500 mg | Volume: 2 – 4 mL | Frequência: 6/6 h | Se 8/8 h: 1.000 – 2.000 mg por dose (2,7 – 5,3 mL) | Total/dia (6/6 h): 3.000 – 6.000 mg","AMPICILINA + SULBACTAM 750 MG (2 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H || AMPICILINA + SULBACTAM 1.500 MG (4 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H","",""],
  ["Ampicilina + sulbactam",0,70,180,"Dose: 2.625 – 3.000 mg | Volume: 7 – 8 mL | Frequência: 6/6 h | Se 8/8 h: 3.000 mg por dose (8 mL) | Total/dia (6/6 h): 10.500 – 12.000 mg","AMPICILINA + SULBACTAM 2.625 MG (7 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H || AMPICILINA + SULBACTAM 3.000 MG (8 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H","",""],
  ["Ampicilina + sulbactam",0,20,null,"Dose: 750 – 1.500 mg | Volume: 2 – 4 mL | Frequência: 6/6 h | Se 8/8 h: 1.000 – 2.000 mg por dose (2,7 – 5,3 mL) | Total/dia (6/6 h): 3.000 – 6.000 mg","","",""],
  ["Amicacina",0,12,12,"Dose: 90 mg | Volume: 0,36 mL | Frequência: 12/12 h | Se 8/8 h: 60 mg por dose (0,24 mL) | Total/dia (12/12 h): 180 mg","AMICACINA 90 MG (0,36 ML DA SOLUÇÃO DE 250 MG/ML) IV, 12/12 H || AMICACINA 90 MG (0,36 ML DA SOLUÇÃO DE 250 MG/ML) IM, 12/12 H","",""],
  ["Amicacina",0,101,200,"Dose: 750 mg | Volume: 3 mL | Frequência: 12/12 h | Se 8/8 h: 500 mg por dose (2 mL) | Total/dia (12/12 h): 1.500 mg","AMICACINA 750 MG (3 ML DA SOLUÇÃO DE 250 MG/ML) IV, 12/12 H || AMICACINA 750 MG (3 ML DA SOLUÇÃO DE 250 MG/ML) IM, 12/12 H","",""],
  ["Amicacina",1,20,72,"Dose: 150 mg | Volume: 3 mL | Frequência: 12/12 h | Se 8/8 h: 100 mg por dose (2 mL) | Total/dia (12/12 h): 300 mg","AMICACINA 150 MG (3 ML DA SOLUÇÃO DE 50 MG/ML) IV, 12/12 H || AMICACINA 150 MG (3 ML DA SOLUÇÃO DE 50 MG/ML) IM, 12/12 H","",""],
  ["Metronidazol injetável",0,12,12,"Dose: 90 mg | Volume: 18 mL | Frequência: 8/8 h","METRONIDAZOL 90 MG (18 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Metronidazol injetável",0,40,143.9,"Dose: 300 mg | Volume: 60 mL | Frequência: 8/8 h","METRONIDAZOL 300 MG (60 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Metronidazol injetável",0,40,144,"Dose: 300 mg | Volume: 60 mL | Frequência: 8/8 h","METRONIDAZOL 300 MG (60 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Metronidazol injetável",0,67,100,"Dose: 500 mg | Volume: 100 mL | Frequência: 8/8 h","METRONIDAZOL 500 MG (100 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Metronidazol injetável",0,150,200,"Dose: 500 mg | Volume: 100 mL | Frequência: 8/8 h","METRONIDAZOL 500 MG (100 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Metronidazol injetável",0,20,null,"Dose: 150 mg | Volume: 30 mL | Frequência: 8/8 h","METRONIDAZOL 150 MG (30 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — INFUNDIR EM 20 A 60 MIN","",""],
  ["Aciclovir injetável",0,20,72,"Dose: 200 – 400 mg | Volume: 8 – 16 mL | Frequência: 8/8 h","ACICLOVIR 200 MG (8 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA || ACICLOVIR 400 MG (16 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA","",""],
  ["Aciclovir injetável",0,40,143.9,"Dose: 400 – 800 mg | Volume: 16 – 32 mL | Frequência: 8/8 h","ACICLOVIR 400 MG (16 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA || ACICLOVIR 800 MG (32 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA","",""],
  ["Aciclovir injetável",0,40,144,"Dose: 200 – 400 mg | Volume: 8 – 16 mL | Frequência: 8/8 h","ACICLOVIR 200 MG (8 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA || ACICLOVIR 400 MG (16 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA","",""],
  ["Aciclovir injetável",0,150,100,"Dose: 1.500 – 3.000 mg | Volume: 60 – 120 mL | Frequência: 8/8 h","ACICLOVIR 1.500 MG (60 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA || ACICLOVIR 3.000 MG (120 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA","",""],
  ["Aciclovir injetável",0,20,null,"Dose: 100 – 400 mg | Volume: 4 – 16 mL | Frequência: 8/8 h","","",""]
];
const LOTE6_FIXO = {
  "Cefaclor": {"cat":"Antibióticos VO","via":"VO","ap":["Suspensão 250 mg/5 mL (50 mg/mL)","Suspensão 375 mg/5 mL (75 mg/mL)"],"tags":[],"marcas":["Ceclor"],"idade":[1,1],"rx":["Cefaclor 250 mg/5 mL, suspensão oral","Cefaclor 375 mg/5 mL, suspensão oral"],"regra":["20–40 mg/kg/dia ÷ 3 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 3 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 3 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 3 · máx. 1.000 mg/dia","20–40 mg/kg/dia ÷ 2 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 2 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 2 · máx. 1.000 mg/dia / 20–40 mg/kg/dia ÷ 2 · máx. 1.000 mg/dia"],"fonte":"Bula Ceclor suspensão (EMS Sigma Pharma); rótulo americano do cefaclor suspensão (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"","obsAp":["",""]},
  "Doxiciclina — febre maculosa": {"cat":"Antibióticos VO","via":"VO","ap":["Comprimido solúvel de 100 mg"],"tags":["Suspeita de febre maculosa: começar já, em qualquer idade, sem esperar exame"],"marcas":["Vibramicina"],"idade":[null],"rx":["Doxiciclina 100 mg, comprimido solúvel"],"regra":[" /  /  / "],"fonte":"Ministério da Saúde: Nota Técnica de 2022 sobre o tratamento da febre maculosa e Nota Técnica nº 49/2026-CGZHA/DEDT/SVSA/MS; bula Vibramicina (Pfizer, cópia em agregador). RENAME 2024 (componente estratégico).","nv":"Dar uma parte do comprimido dissolvido (a bula só diz que o comprimido solúvel pode ser dissolvido em 50 mL de água; não há estudo da uniformidade da dose assim); os 7 dias lidos como mínimo (a nota do Ministério diz \"rotineiramente por um período de sete dias, devendo ser mantida por três dias após o término da febre\").","apresPai":"Comprimido solúvel de 100 mg","obsAp":[]},
  "Rifampicina — contato de meningite": {"cat":"Antibióticos VO","via":"VO","ap":["Contato de doença meningocócica (2 dias)","Contato de doença invasiva por H. influenzae b (4 dias)"],"tags":[],"marcas":["Rifaldin"],"idade":[null,null],"rx":["Rifampicina 20 mg/mL, suspensão oral","Rifampicina 20 mg/mL, suspensão oral"],"regra":[" /  /  / "," /  /  / "],"fonte":"Guia de Vigilância em Saúde, 6ª ed. revisada (Ministério da Saúde, 2024), Quadros 3 e 11; nota técnica de quimioprofilaxia das meningites da Secretaria Municipal da Saúde de São Paulo (07/11/2024); bula Rifaldin (cópia em agregador); tabela de preços da Anvisa. RENAME 2024 (componente estratégico).","nv":"","apresPai":"Suspensão 20 mg/mL (fornecida pelo SUS); cápsula 300 mg","obsAp":["",""]},
  "Cefazolina": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1 g + 10 mL de AD (≈ 94 mg/mL)"],"tags":[],"marcas":["Kefazol","Fazolon"],"idade":[1],"rx":[null],"regra":["25–100 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 25–100 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 25–100 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 25–100 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia"],"fonte":"Bula Kefazol (ABL, cópia em agregador); rótulo americano da cefazolina (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"Frasco 1 g + 10 mL de AD (≈ 94 mg/mL)","obsAp":[]},
  "Cefepima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1 g + 10 mL de AD (≈ 90 mg/mL)","Frasco 2 g + 10 mL de AD (≈ 160 mg/mL)"],"tags":["Neutropenia febril: a mesma dose a cada 8 horas"],"marcas":["Clocef","Unifepim"],"idade":[2,2],"rx":[null,null],"regra":["50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose","50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose / 50 mg/kg/dose · máx. 2.000 mg/dose"],"fonte":"Rótulo americano da cefepima (DailyMed); bula Maxcef (cópia em agregador: uso pediátrico acima de 2 meses, reconstituição e superdose). Não consta na RENAME 2024.","nv":"Posologia pediátrica na bula brasileira do profissional (a cópia lida é a do paciente, sem doses).","apresPai":"","obsAp":["",""]},
  "Ceftazidima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1 g + 10 mL de AD"],"tags":[],"marcas":["Kefadim","Ceftazidon","Cefazima"],"idade":[2],"rx":[null],"regra":["100–150 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 100–150 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 100–150 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia / 100–150 mg/kg/dia ÷ 3 · máx. 6.000 mg/dia"],"fonte":"Bula Fortaz (GSK, cópia em agregador); rótulo americano da ceftazidima (DailyMed). Não consta na RENAME 2024.","nv":"Concentração depois de reconstituído (a cópia de bula lida não traz o volume final): calcular o volume pelo rótulo.","apresPai":"Frasco 1 g + 10 mL de AD","obsAp":[]},
  "Cefotaxima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1 g + 10 mL de AD (≈ 95 mg/mL)"],"tags":["Volume calculado para 1 g reconstituído com 10 mL: com os 4 mL do diluente que vem na caixa a solução fica bem mais concentrada"],"marcas":["Clafordil","Cetazima"],"idade":[1],"rx":[null],"regra":["100–200 mg/kg/dia ÷ 4 · máx. 2.000 mg/dose / 100–200 mg/kg/dia ÷ 4 · máx. 2.000 mg/dose / 100–200 mg/kg/dia ÷ 4 · máx. 2.000 mg/dose / 100–200 mg/kg/dia ÷ 4 · máx. 2.000 mg/dose"],"fonte":"Bula Claforan (Sanofi, cópia em agregador); rótulo americano da cefotaxima (DailyMed: 1 g + 10 mL, 95 mg/mL); RENAME 2024 (frasco de 500 mg).","nv":"Teto de 2 g por dose; preferência sobre a ceftriaxona no lactente pequeno; concentração com os 4 mL de diluente; bula brasileira do profissional (as cópias lidas são resumos de agregador).","apresPai":"Frasco 1 g + 10 mL de AD (≈ 95 mg/mL)","obsAp":[]},
  "Vancomicina": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Novamicin 500 mg + 10 mL de água para injetáveis (≈ 50 mg/mL). Diluir antes de infundir"],"tags":["Máximo de 10 mg/min e de 5 mg/mL. Mínimo de 60 min por dose, 75 min para 750 mg. Nunca em bólus","Abaixo de 3 meses: só 10 mg/kg (informe a idade)"],"marcas":["Vancocina CP","Vancoson","Novamicin"],"idade":[1],"rx":[null],"regra":["10–15 mg/kg/dose · máx. 750 mg/dose / 10 mg/kg/dose · máx. 750 mg/dose / 10–15 mg/kg/dose · máx. 750 mg/dose / 10–15 mg/kg/dose · máx. 750 mg/dose"],"fonte":"Bula profissional de Novamicin (Fresenius Kabi), seção 8; rótulo americano da vancomicina (DailyMed); diretriz ASHP/IDSA/PIDS/SIDP de monitorização da vancomicina, 2020 (resumo executivo, doi:10.1093/jpids/piaa057). Não consta na RENAME 2024.","nv":"Texto integral da diretriz de 2020 (lido só o resumo executivo).","apresPai":"Novamicin 500 mg + 10 mL de água para injetáveis (≈ 50 mg/mL). Diluir antes de infundir","obsAp":[]},
  "Meropenem": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)"],"tags":[],"marcas":["Meronem"],"idade":[3],"rx":[null],"regra":["10–20 mg/kg/dose · máx. 1.000 mg/dose / 10–20 mg/kg/dose · máx. 1.000 mg/dose / 10–20 mg/kg/dose · máx. 1.000 mg/dose / 10–20 mg/kg/dose · máx. 1.000 mg/dose"],"fonte":"Bula de meropeném (cópia em agregador); rótulo americano do meropenem (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)","obsAp":[]},
  "Meropenem — meningite": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)"],"tags":[],"marcas":["Meronem"],"idade":[3],"rx":[null],"regra":["40 mg/kg/dose · máx. 2.000 mg/dose / 40 mg/kg/dose · máx. 2.000 mg/dose / 40 mg/kg/dose · máx. 2.000 mg/dose / 40 mg/kg/dose · máx. 2.000 mg/dose"],"fonte":"Bula de meropeném (cópia em agregador); rótulo americano do meropenem (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)","obsAp":[]},
  "Piperacilina + tazobactam": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 4,5 g (4 g de piperacilina + 0,5 g de tazobactam) + 20 mL (volume final ≈ 23 mL; ≈ 174 mg/mL de piperacilina)"],"tags":["Dose escrita em piperacilina: 100 mg/kg = 112,5 mg/kg da associação"],"marcas":["Tazocin"],"idade":[24],"rx":[null],"regra":["100 mg/kg/dose · máx. 4.000 mg/dose / 100 mg/kg/dose · máx. 4.000 mg/dose / 100 mg/kg/dose · máx. 4.000 mg/dose / 100 mg/kg/dose · máx. 4.000 mg/dose"],"fonte":"Bula Tazocin (Pfizer, cópia em agregador: 20 mL de diluente e volume final de cerca de 23 mL); rótulo americano de piperacilina + tazobactam (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"Frasco 4,5 g (4 g de piperacilina + 0,5 g de tazobactam) + 20 mL (volume final ≈ 23 mL; ≈ 174 mg/mL de piperacilina)","obsAp":[]},
  "Ampicilina + sulbactam": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1,5 g + 3,2 mL ou 3 g + 6,4 mL de AD (≈ 375 mg/mL da soma)"],"tags":["Dose escrita como a soma: 150 mg = 100 mg de ampicilina + 50 mg de sulbactam","Menores de 1 ano: 150 mg/kg/dia (bula); 300 mg/kg/dia só a partir de 1 ano","Recém-nascido: conta à parte (na 1ª semana de vida, 75 mg/kg/dia de 12/12 h)"],"marcas":["Ampctan","Ulctam"],"idade":[1],"rx":[null],"regra":["150–300 mg/kg/dia ÷ 4 · máx. 3.000 mg/dose / 150 mg/kg/dia ÷ 4 · máx. 3.000 mg/dose / 150–300 mg/kg/dia ÷ 4 · máx. 3.000 mg/dose / 150–300 mg/kg/dia ÷ 4 · máx. 3.000 mg/dose"],"fonte":"Bula Unasyn injetável (Pfizer, cópia em agregador); rótulo americano de ampicilina + sulbactam (DailyMed). Não consta na RENAME 2024.","nv":"","apresPai":"Frasco 1,5 g + 3,2 mL ou 3 g + 6,4 mL de AD (≈ 375 mg/mL da soma)","obsAp":[]},
  "Amicacina": {"cat":"Antibióticos IV/IM","via":"IV / IM","ap":["Ampola 250 mg/mL (500 mg/2 mL)","Ampola 50 mg/mL (100 mg/2 mL)"],"tags":["Confira a ampola (50 ou 250 mg/mL); abaixo de 10 kg, usar a de 50 mg/mL"],"marcas":[],"idade":[null,null],"rx":[null,null],"regra":["15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia","15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia / 15 mg/kg/dia ÷ 2 · máx. 1.500 mg/dia"],"fonte":"Bula Amicilon (Blau, cópia em agregador); rótulo americano da amicacina (DailyMed); RENAME 2024 (ampola de 250 mg/mL, componente estratégico).","nv":"Esquema de dose única diária em crianças.","apresPai":"","obsAp":["",""]},
  "Metronidazol injetável": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Bolsa 500 mg/100 mL (5 mg/mL)"],"tags":["A partir de 12 anos a bula dá 500 mg (1 bolsa) de 8/8 h sem falar em peso; o cartão mantém 7,5 mg/kg até o teto de 500 mg","Menores de 4 meses: esquema próprio, com dose de ataque (ver observação)"],"marcas":["Metronack","Hidazol","Endonidazol"],"idade":[null],"rx":[null],"regra":["7,5 mg/kg/dose · máx. 500 mg/dose / 7,5 mg/kg/dose · máx. 500 mg/dose / 7,5 mg/kg/dose · máx. 500 mg/dose / 7,5 mg/kg/dose · máx. 500 mg/dose"],"fonte":"Bula Flagyl injetável (cópia em agregador); rótulo americano do metronidazol injetável (DailyMed). Não consta na RENAME 2024 na forma injetável.","nv":"","apresPai":"Bolsa 500 mg/100 mL (5 mg/mL)","obsAp":[]},
  "Aciclovir injetável": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 250 mg + 10 mL de AD ou SF (25 mg/mL)"],"tags":["Menores de 12 anos: 10 a 20 mg/kg; a partir de 12 anos: 5 a 10 mg/kg (informe a idade)","Infundir em 1 hora, diluído a no máximo 5 mg/mL","Manter hidratado (risco de lesão renal); no obeso, calcular pelo peso ideal"],"marcas":["Uni-Vir"],"idade":[null],"rx":[null],"regra":["5–20 mg/kg/dose / 10–20 mg/kg/dose / 10–20 mg/kg/dose / 5–10 mg/kg/dose"],"fonte":"Rótulo americano do aciclovir sódico injetável (DailyMed); bula Zovirax injetável (GSK, cópia em agregador). RENAME 2024.","nv":"Dose de 20 mg/kg no herpes neonatal (diretriz não aberta).","apresPai":"Frasco 250 mg + 10 mL de AD ou SF (25 mg/mL)","obsAp":[]}
};
/* LOTE6-FIM */

async function testeLote6(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  const faltam = await page.evaluate(L => Object.keys(L.PED).filter(n => MEDS.filter(x => x.nome === n).length !== 1), LOTE6);
  checa("lote 6: os 15 antimicrobianos novos da Pediatria existem, uma vez cada", faltam.length === 0 && Object.keys(LOTE6.PED).length === 15, faltam.join(", "));
  if (faltam.length) { await page.close(); return; }
  /* 1) Fotografia do conteúdo revisado em 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  compara("lote6-esperado.json", await page.evaluate(fotoLote2, LOTE6), 300, "lote 6: classe, via, idade mínima, apresentações, doses, linhas de conduta e receitas dos 15 itens batem com o conteúdo revisado");
  compara("lote6-textos.json", await page.evaluate(fotoTextosLote3, LOTE6), 120, "lote 6: cuidados, fonte, não verificado, nomes comerciais e regra de dose batem com o conteúdo revisado");

  const r = await page.evaluate(arg => {
    const L = arg.L, sai = {};
    const ped = n => MEDS.filter(x => x.nome === n)[0];
    const nomes = Object.keys(L.PED), ORAIS = nomes.slice(0, 3), INJ = nomes.slice(3);
    const aps = m0 => m0.aps ? m0.aps.map((a, k) => k) : [0];
    const cartao = (m, w, i) => calcular(m, w, i).linhas.map(l => l.join(": ")).join(" | ");
    const linha = (m, w, i, rot) => { const l = calcular(m, w, i).linhas.filter(x => x[0] === rot)[0]; return l ? l[1] : null; };
    const num = s => parseFloat(s.replace(/\./g, "").replace(",", "."));
    const tol = v => (v >= 100 ? 0.5 : v >= 1 ? 0.05 : 0.005) + 1e-9;
    /* a) linhas escritas por inteiro: cartão, conduta, título e texto da receita */
    sai.exato = [];
    arg.EXATO.forEach(x => { const m = efetivo(ped(x[0]), x[1]), it = m.rx ? itemReceita(m, x[2], x[3]) : { titulo: "", texto: "" }, onde = x[0] + " [" + x[1] + "] " + x[2] + " kg, " + x[3] + " m: ";
      [[cartao(m, x[2], x[3]), x[4], "cartão"], [linhasCatalogoPed(m, x[2], x[3]).join(" || "), x[5], "conduta"], [it.titulo, x[6], "título"], [it.texto, x[7], "receita"]].forEach(q => { if (q[0] !== q[1]) sai.exato.push(onde + q[2] + " «" + q[0] + "»"); }); });
    sai.nExato = arg.EXATO.length;
    /* b) classe, via, apresentação, avisos, nomes comerciais, idade mínima e título da receita, pelas listas escritas à mão; frases dos cuidados; RENAME */
    sai.fixo = [];
    nomes.forEach(n => { const m0 = ped(n), F = arg.FIXO[n] || {}, ks = aps(m0);
      const tem = { cat: m0.cat, via: m0.via, ap: m0.aps ? m0.aps.map(a => a.rot) : [m0.apres], tags: m0.tags || [], marcas: marcasDe(m0), idade: ks.map(k => { const e = efetivo(m0, k); return e.idadeMin == null ? null : e.idadeMin; }), rx: ks.map(k => { const e = efetivo(m0, k); return e.rx ? e.rx.nome : null; }), regra: ks.map(k => [null, 2, 48, 150].map(i => regra(efetivo(m0, k), i)).join(" / ")), fonte: m0.fonte, nv: m0.nv || "", apresPai: m0.apres || "", obsAp: (m0.aps || []).map(a => a.obsAp || "") };
      if (Object.keys(F).sort().join() !== Object.keys(tem).sort().join()) sai.fixo.push(n + ": campos da lista " + Object.keys(F).join());
      Object.keys(tem).forEach(c => { if (JSON.stringify(tem[c]) !== JSON.stringify(F[c])) sai.fixo.push(n + ": " + c + " " + JSON.stringify(tem[c])); });
      const fr = arg.OBS[n]; if (!fr || !fr.length) sai.fixo.push(n + ": sem frases de cuidados na lista"); else fr.forEach(f => { if (m0.obs.indexOf(f) < 0) sai.fixo.push(n + ": cuidados sem «" + f + "»"); });
      const naRename = /RENAME 2024 \(|RENAME 2024\.$/.test(m0.fonte) && !/Não consta na RENAME 2024/.test(m0.fonte), fora = /Não consta na RENAME 2024( na forma injetável)?\.$/.test(m0.fonte);
      if (naRename === fora || naRename !== arg.RENAME[n]) sai.fixo.push(n + ": situação na RENAME «" + m0.fonte.slice(-60) + "»");
      [m0.obs, m0.fonte, m0.nv == null ? "x" : m0.nv, m0.apres || "x"].concat(m0.tags || [], (m0.aps || []).map(a => a.rot)).forEach(s => { if (!s || /\s{2}|^\s|\s$/.test(s)) sai.fixo.push(n + ": texto vazio ou com espaço sobrando «" + String(s).slice(0, 30) + "»"); }); });
    Object.keys(arg.MADU).forEach(n => { const a = ADULTO.filter(x => x.nome === n); if (a.length !== 1 || JSON.stringify(marcasDe(a[0])) !== JSON.stringify(arg.MADU[n])) sai.fixo.push("adulto " + n + ": marcas " + JSON.stringify(a.map(marcasDe))); });
    /* c) as contas refeitas aqui com a tabela escrita à mão, de 3 a 150 kg (de 0,5 em 0,5), nas idades dos degraus: dose, volume, total do dia, intervalo alternativo, regra escrita e linha da conduta */
    sai.conta = []; sai.nConta = 0;
    const par = (s, un) => { const q = new RegExp("^([\\d.,]+)(?: – ([\\d.,]+))? " + un + "$").exec(s || ""); return q ? [num(q[1]), num(q[2] || q[1]), q] : null; };
    const perto = (g, a, b) => g && Math.abs(g[0] - a) <= tol(a) && Math.abs(g[1] - b) <= tol(b);
    Object.keys(arg.TAB).forEach(n => { const m0 = ped(n), im = arg.FIXO[n].idade; arg.TAB[n].forEach((T, k) => { const m = efetivo(m0, k), vias = arg.FIXO[n].via.split(" / ");
      [0, 0.5, 1, 2, 2.9, 3, 11.9, 12, 24, 60, 143.9, 144, 150, 215].filter(i => im[k] == null || i >= im[k]).forEach(i => { for (let p = 6; p <= 300; p++) { const w = p / 2, onde = n + " [" + k + "] " + w + " kg, " + i + " m: ";
        const fx = T.fx.filter(x => i >= x[0]).pop(), td = T.td == null ? Infinity : T.td, tdia = T.tdia == null ? Infinity : T.tdia;
        const cap = Math.min(td, tdia / T.n), a = Math.min(w * fx[1] / T.n, cap), b = Math.min(w * fx[2] / T.n, cap);
        const d = par(linha(m, w, i, "Dose"), "mg"); sai.nConta++;
        if (!perto(d, a, b)) { sai.conta.push(onde + "dose «" + linha(m, w, i, "Dose") + "», esperado " + a + " a " + b); continue; }
        if (linha(m, w, i, "Frequência") !== T.f) sai.conta.push(onde + "frequência " + linha(m, w, i, "Frequência"));
        const rg = regra(m, i), rgEsp = (fx[1] === fx[2] ? String(fx[1]).replace(".", ",") : fx[1] + "–" + fx[2]) + " mg/kg/" + (T.m === "dia" ? "dia ÷ " + T.n : "dose");
        if (rg.indexOf(rgEsp) !== 0 || /máx\./.test(rg) !== (T.td != null || T.tdia != null) || (T.td != null && rg.indexOf("máx. " + T.td.toLocaleString("pt-BR") + " mg/dose") < 0) || (T.tdia != null && rg.indexOf("máx. " + T.tdia.toLocaleString("pt-BR") + " mg/dia") < 0)) sai.conta.push(onde + "regra «" + rg + "»");
        let v = null;
        if (T.c != null) { v = par(linha(m, w, i, "Volume"), "mL"); if (!perto(v, a / T.c, b / T.c)) sai.conta.push(onde + "volume «" + linha(m, w, i, "Volume") + "», esperado " + a / T.c + " a " + b / T.c); }
        else if (linha(m, w, i, "Volume") != null) sai.conta.push(onde + "volume sem concentração conferida");
        const ls = calcular(m, w, i).linhas, tot = ls.filter(l => /^Total\/dia/.test(l[0]))[0], se = ls.filter(l => /^Se /.test(l[0]))[0];
        if (T.m === "dia") { if (!tot || !perto(par(tot[1], "mg"), a * T.n, b * T.n)) sai.conta.push(onde + "total do dia «" + (tot ? tot.join(": ") : "ausente") + "»"); } else if (tot) sai.conta.push(onde + "total do dia sem ser dose diária");
        if (T.alt) { const ca = Math.min(td, tdia / T.alt[0]), a2 = Math.min(w * fx[1] / T.alt[0], ca), b2 = Math.min(w * fx[2] / T.alt[0], ca), q = se && se[0] === "Se " + T.alt[1] ? /^(.*) por dose(?: \((.*)\))?$/.exec(se[1]) : null;
          if (!q || !perto(par(q[1], "mg"), a2, b2) || (T.c != null && !perto(par(q[2], "mL"), a2 / T.c, b2 / T.c))) sai.conta.push(onde + "intervalo alternativo «" + (se ? se.join(": ") : "ausente") + "», esperado " + a2 + " a " + b2); }
        else if (se) sai.conta.push(onde + "intervalo alternativo fora da tabela");
        if (!T.ps) continue;   // itens orais: sem linha de conduta na tela
        /* a linha da conduta repete a dose e o volume do cartão, na via e na frequência da tabela, com o fecho da tabela */
        const esp = []; vias.forEach(via => (d[2][2] ? [1, 2] : [1]).forEach(q => esp.push(T.ps + " " + d[2][q] + " MG" + (v ? " (" + (v[2][q] || v[2][1]) + " ML " + T.sol + ")" : "") + " " + via + ", " + T.f.toUpperCase() + (T.ps==="VANCOMICINA" ? T.fim.replace("60 MIN",Math.max(60,Math.ceil((q===1?a:b)/10))+" MIN") : T.fim || ""))));
        if (JSON.stringify(linhasCatalogoPed(m, w, i)) !== JSON.stringify(esp)) sai.conta.push(onde + "conduta «" + linhasCatalogoPed(m, w, i).join(" || ") + "», esperado «" + esp.join(" || ") + "»"); } }); }); });
    /* c2) doxiciclina e rifampicina: contas refeitas aqui, sem copiar o arredondamento do app (o volume tem de dar a dose, com folga de meia graduação) */
    const dx = efetivo(ped("Doxiciclina — febre maculosa"), 0), rf = [0, 1].map(k => efetivo(ped("Rifampicina — contato de meningite"), k));
    const DUR = " | Duração: em geral 7 dias; manter até completar 3 dias sem febre", CAUDA = " Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre (para 7 dias, 14 comprimidos). Dar com bastante água; pode ser com alimento ou leite se enjoar; não dar junto com antiácido ou ferro.";
    for (let p = 30; p <= 1500; p++) { const w = p / 10; sai.nConta++;
      const c = cartao(dx, w, 60), t = itemReceita(dx, w, 60).texto;
      if (w < 45) { const q = /^Dose: ([\d,]+) mg \(2,2 mg\/kg\) \| Frequência: 12\/12 h \| Como dar: dissolver 1 comprimido solúvel de 100 mg em 50 mL de água \(2 mg\/mL\) e dar ([\d,]+) mL; desprezar o resto(.*)$/.exec(c);
        if (!q || q[3] !== DUR || Math.abs(num(q[1]) - 2.2 * w) > 0.5 + 1e-9 || Math.abs(num(q[2]) * 2 - 2.2 * w) > 0.5 + 1e-9 || num(q[2]) >= 50 || t !== "Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar " + q[2] + " mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose." + CAUDA) sai.conta.push("doxiciclina " + w + " kg: «" + c + "» / «" + t + "»"); }
      else if (c !== "Dose: 100 mg (1 comprimido; peso ≥ 45 kg) | Frequência: 12/12 h" + DUR || t !== "Tomar 1 comprimido por via oral de 12 em 12 horas." + CAUDA) sai.conta.push("doxiciclina " + w + " kg: «" + c + "» / «" + t + "»");
      [[0, 0, 5], [0, 0.9, 5], [0, 1, 10], [0, 60, 10], [0, null, 10], [1, 0, 10], [1, 0.9, 10], [1, 1, 20], [1, 60, 20], [1, null, 20]].forEach(x => { const mg = Math.min(600, x[2] * w), m = rf[x[0]], cc = cartao(m, w, x[1]), tt = itemReceita(m, w, x[1]).texto;
        const caps = mg === 300 ? " (ou 1 cápsula de 300 mg)" : mg === 600 ? " (ou 2 cápsulas de 300 mg)" : "";
        const semId = x[1] == null ? "; " + x[2] / 2 + " mg/kg se < 1 mês" : "", pre = x[1] == null ? "[dose para 1 mês ou mais; abaixo de 1 mês, metade] " : "";
        const q = /^Dose: ([\d.,]+) mg \((\d+) mg\/kg([^)]*)\) \| Volume: ([\d,]+) mL da suspensão de 20 mg\/mL(.*) \| Frequência: (12\/12 h, por 2 dias \(4 doses\)|1x\/dia, por 4 dias)$/.exec(cc);
        if (!q || Math.abs(num(q[1]) - mg) > tol(mg) || +q[2] !== x[2] || q[3] !== semId || Math.abs(num(q[4]) * 20 - mg) > (mg < 100 ? 1 : 5) + 1e-9 || num(q[4]) > 30 || q[5] !== caps || q[6] !== (x[0] === 0 ? "12/12 h, por 2 dias (4 doses)" : "1x/dia, por 4 dias") || tt !== pre + "Dar " + q[4] + " mL" + caps + " por via oral, em jejum, " + (x[0] === 0 ? "de 12 em 12 horas por 2 dias (4 doses)." : "1 vez ao dia por 4 dias.")) sai.conta.push("rifampicina [" + x[0] + "] " + w + " kg, " + x[1] + " m: «" + cc + "» / «" + tt + "»"); }); }
    /* c3) cefaclor: as duas doses e as duas durações da receita, escritas à mão (12 kg; 250 mg/5 mL de 8/8 h e 375 mg/5 mL de 12/12 h) */
    const cf = ped("Cefaclor"); sai.cefaclor = [];
    [[0, 0, 0, "Cefaclor 250 mg/5 mL, suspensão oral — 90 mL no total", "Dar 3 mL por via oral de 8 em 8 horas por 10 dias."], [0, 0, 1, "Cefaclor 250 mg/5 mL, suspensão oral — 63 mL no total", "Dar 3 mL por via oral de 8 em 8 horas por 7 dias."],
     [0, 1, 0, "Cefaclor 250 mg/5 mL, suspensão oral — 48 mL no total", "Dar 1,6 mL por via oral de 8 em 8 horas por 10 dias."], [1, 1, 1, "Cefaclor 375 mg/5 mL, suspensão oral — 23 mL no total", "Dar 1,6 mL por via oral de 12 em 12 horas por 7 dias."],
     [1, 0, 0, "Cefaclor 375 mg/5 mL, suspensão oral — 60 mL no total", "Dar 3 mL por via oral de 12 em 12 horas por 10 dias."],
     /* 4,2 kg, 40 mg/kg/dia, 7 dias: 1,1 mL x 3 x 7 = 23,1, que sobe para 24 mL; 16 kg, 20 mg/kg/dia: 2,1 mL (2 mL ficaria 6% abaixo do mínimo da bula); 15,4 kg: 2 mL (2,6% abaixo, dentro da folga de 5%); 70 kg: teto de 1 g/dia */
     [0, 0, 1, "Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total", "Dar 1,1 mL por via oral de 8 em 8 horas por 7 dias.", 4.2], [0, 1, 0, "Cefaclor 250 mg/5 mL, suspensão oral — 63 mL no total", "Dar 2,1 mL por via oral de 8 em 8 horas por 10 dias.", 16],
     [0, 1, 0, "Cefaclor 250 mg/5 mL, suspensão oral — 60 mL no total", "Dar 2 mL por via oral de 8 em 8 horas por 10 dias.", 15.4],
     [0, 1, 0, "Cefaclor 250 mg/5 mL, suspensão oral — 195 mL no total", "Dar 6,5 mL por via oral de 8 em 8 horas por 10 dias.", 70], [1, 0, 1, "Cefaclor 375 mg/5 mL, suspensão oral — 91 mL no total", "Dar 6,5 mL por via oral de 12 em 12 horas por 7 dias.", 70]].forEach(x => { alvoSel["Cefaclor"] = x[1]; durSel["Cefaclor"] = x[2]; const it = itemReceita(efetivo(cf, x[0]), x[5] || 12, 24);
      if (it.titulo !== x[3] || it.texto !== x[4]) sai.cefaclor.push(x.slice(0, 3).join("/") + ": «" + it.titulo + " :: " + it.texto + "»"); });
    /* varredura de 3 a 80 kg nas 8 combinações: a receita fica entre 95% do mínimo da bula (89% da dose de 40, que arredonda para baixo para não passar do máximo) e a dose escolhida mais 12,5% (meio passo de 0,5 mL num volume de 2 mL; ou uma graduação de 0,1 mL acima, nos volumes abaixo de 1 mL), sem passar de 40 mg/kg/dia nem de 1 g/dia; o total é volume x tomadas x dias, para cima */
    sai.nCef = 0;
    [0, 1].forEach(k => [0, 1].forEach(al => [0, 1].forEach(du => { alvoSel["Cefaclor"] = al; durSel["Cefaclor"] = du;
      for (let p = 30; p <= 800; p++) { const w = p / 10, it = itemReceita(efetivo(cf, k), w, 24), n = k ? 2 : 3, cc = k ? 75 : 50, dias = du ? 7 : 10, alvo = Math.min((al ? 20 : 40) * w, 1000);
        const q = /^Dar ([\d,]+) mL por via oral de (8 em 8|12 em 12) horas por (10|7) dias\.$/.exec(it.texto), tt = /^Cefaclor (250|375) mg\/5 mL, suspensão oral — ([\d.]+) mL no total$/.exec(it.titulo); sai.nCef++;
        if (!q || !tt) { sai.cefaclor.push(k + "/" + al + "/" + du + " " + w + " kg: «" + it.titulo + " :: " + it.texto + "»"); continue; }
        const v = num(q[1]), dia = v * cc * n;
        if (dia < alvo * (al ? 0.95 : 0.89) - 1e-6 || (dia > alvo * 1.125 + 1e-6 && v - alvo / cc / n > 0.1 + 1e-9) || dia > 40 * w + 1e-6 || dia > 1000 + 1e-6 || +q[3] !== dias || (q[2] === "8 em 8") !== (k === 0) || (tt[1] === "250") !== (k === 0) || num(tt[2]) !== Math.ceil(Math.round(v * n * dias * 100) / 100))
          sai.cefaclor.push(k + "/" + al + "/" + du + " " + w + " kg: " + dia / w + " mg/kg/dia, «" + it.titulo + " :: " + it.texto + "»"); } })));
    delete alvoSel["Cefaclor"]; delete durSel["Cefaclor"];
    sai.cefaclorOpc = JSON.stringify([cf.rx.alvos, cf.rx.durs]);
    const t3 = itemReceita(efetivo(cf, 0), 3, 1); sai.cefaclor3 = t3.titulo + " :: " + t3.texto;
    /* d) varredura de idade (sem idade e de 0 a 215 meses) em 8 pesos: textos sem lixo; injetável sem receita e com linha de conduta a partir da idade mínima; oral com receita e sem conduta */
    sai.varre = []; sai.nVarre = 0; sai.nLinhas = 0;
    const pesos = [3, 7.4, 10.5, 18, 24.6, 33, 52, 80, 120, 150], idades = [null, 0.5, 143.9], lixo = /undefined|NaN|null|Infinity|\s{2}|^\s|\s$/;
    for (let i = 0; i < 216; i++) idades.push(i);
    nomes.forEach(n => { const m0 = ped(n), oral = ORAIS.indexOf(n) >= 0; aps(m0).forEach(k => { const im = arg.FIXO[n].idade[k], m = efetivo(m0, k), pedeIdade = im != null || n === "Aciclovir injetável";
      idades.forEach(id => pesos.forEach(w => { const c = cartao(m, w, id), ps = linhasPSped(m, w, id), onde = n + " [" + k + "] " + w + " kg, " + id + " m";
        sai.nVarre++;
        if (!c || lixo.test(c) || ps.some(l => !l || lixo.test(l) || l !== l.toUpperCase())) { sai.varre.push(onde + ": texto estranho «" + c + " § " + ps.join(" || ") + "»"); return; }
        if (oral) { const t = itemReceita(m, w, id); if (!t.titulo || !t.texto || lixo.test(t.titulo + "§" + t.texto)) sai.varre.push(onde + ": receita estranha «" + t.titulo + " :: " + t.texto + "»"); return; }
        const semLinha = (id == null && pedeIdade) || (id != null && (id < 1 || (im != null && id < im)));
        if (semLinha !== (ps.length === 0)) sai.varre.push(onde + ": " + ps.length + " linha(s) de conduta");
        sai.nLinhas += ps.length; })); }); });
    /* e) degraus de idade */
    sai.degraus = [];
    nomes.forEach(n => { const m0 = ped(n); aps(m0).forEach(k => { const m = efetivo(m0, k), d = []; let ant = null; apSel[n] = k; selecionados[n] = true;
      for (let i = 0; i < 216; i++) { const s = [20, 40].map(w => cartao(m, w, i) + "§" + linhasCatalogoPed(m, w, i).join("|") + "§" + (m.rx ? receitaCatalogo(n,w,i) : "")).join("§§"); if (ant != null && s !== ant) d.push(i); ant = s; }
      delete selecionados[n]; delete apSel[n];
      if (JSON.stringify(d) !== JSON.stringify((arg.DEGRAUS[n] || [])[k])) sai.degraus.push(n + " [" + k + "]: muda em " + d.join(", ")); }); });
    /* f) estrutura */
    sai.estr = [];
    INJ.forEach(n => { const m0 = ped(n); if (m0.rx || aps(m0).some(k => efetivo(m0, k).rx) || !usoUnidadePed(m0)) sai.estr.push(n + ": injetável com receita ou sem botão de conduta"); });
    ORAIS.forEach(n => { const m0 = ped(n); aps(m0).forEach(k => { const e = efetivo(m0, k); if (!e.rx || !e.rx.nome || (e.rx.uso || "ORAL") !== "ORAL" || usoUnidadePed(m0)) sai.estr.push(n + " [" + k + "]: oral sem receita de uso oral"); }); });
    const pos = nomes.map(n => MEDS.indexOf(ped(n)));
    sai.ordem = pos.map((p, k) => k === 0 || k === 3 || p === pos[k - 1] + 1).join(",") + " / " + [MEDS[pos[0] - 1].nome, MEDS[pos[2] + 1].nome, MEDS[pos[3] - 1].nome, MEDS[pos[14] + 1].nome].join("; ");
    sai.cats = nomes.map(n => ped(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ") + " // " + catsMed().join(" | ");
    sai.n = [MEDS.length, TOPICOS.length, ADULTO.length].join("/");
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !ADULTO.some(m => m.nome === k) && !MEDS.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    /* aviso de idade mínima na receita do cefaclor, abaixo de 1 mês e só abaixo */
    selecionados["Cefaclor"] = true; sai.aviso = [0, 1].map(i => /\[ATENÇÃO: abaixo da idade mínima \(/.test(gerarReceita(4, i))).join(","); delete selecionados["Cefaclor"];
    /* g) busca por nome comercial na Pediatria */
    const acha = q => MEDS.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome).join("; ");
    sai.busca = ["ceclor", "vibramicina", "rifaldin", "kefazol", "clocef", "kefadim", "clafordil", "vancoson", "meronem", "tazocin", "ampctan", "metronack", "uni-vir", "flagyl", "zovirax", "amicilon"].map(q => q + " = " + acha(q)).join(" | ");
    /* h) receita real com os 3 itens orais */
    ORAIS.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(20, 72).map(p => p.titulo + " :: " + p.texto);
    ORAIS.forEach(k => delete selecionados[k]);
    return sai;
  }, { L: LOTE6, EXATO: LOTE6_EXATO, FIXO: LOTE6_FIXO, OBS: LOTE6_OBS, TAB: LOTE6_TAB, DEGRAUS: LOTE6_DEGRAUS, RENAME: LOTE6_RENAME, MADU: LOTE6_MARCAS_ADULTO });
  checa("lote 6: " + LOTE6_EXATO.length + " linhas conferidas nas fontes e escritas por inteiro (cartão, linha da conduta, título e texto da receita; idade mínima, tetos e casos sem idade)", r.exato.length === 0 && r.nExato === 84, r.nExato + " linhas; " + r.exato.slice(0, 4).join(" || "));
  checa("lote 6: classe, via, apresentação, avisos, nomes comerciais, idade mínima, título da receita, frases dos cuidados e situação na RENAME iguais às listas escritas à mão; marcas do adulto sem registro inativo", r.fixo.length === 0, r.fixo.slice(0, 6).join(" || "));
  checa("lote 6: dose, volume, frequência, linha da conduta, total do dia, intervalo alternativo e regra escrita conferem com a conta refeita no teste pela tabela escrita à mão, de 3 a 150 kg e nas idades dos degraus (doxiciclina e rifampicina incluídas)", r.conta.length === 0 && r.nConta === 56046, r.nConta + " contas, " + r.conta.length + " erradas: " + r.conta.slice(0, 5).join(" || "));
  checa("lote 6: sem idade e de 0 a 17 anos (com 15 dias e 143,9 meses), em 10 pesos de 3 a 150 kg, textos sem lixo; injetável ganha linha a partir de 1 mês ou do limite superior cadastrado (e pede a idade quando a dose depende dela); oral tem receita", r.varre.length === 0 && r.nVarre === 19 * 219 * 10 && r.nLinhas === 46292, r.nVarre + " casos, " + r.nLinhas + " linhas de conduta; " + r.varre.slice(0, 4).join(" || "));
  checa("lote 6: cefaclor com as duas doses (40 e 20 mg/kg/dia) e as duas durações (10 e 7 dias) na receita, de 3 a 80 kg, sem cair abaixo do mínimo da bula nem passar do teto, e total em mL sem erro de arredondamento (0,8 mL x 3 x 10 = 24 mL)", r.cefaclor.length === 0 && r.nCef === 8 * 771 && r.cefaclorOpc === JSON.stringify([[[40, "40 mg/kg/dia — otite e casos graves"], [20, "20 mg/kg/dia — demais infecções"]], [[10, "10 dias"], [7, "7 dias"]]]) && r.cefaclor3 === "Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total :: Dar 0,8 mL por via oral de 8 em 8 horas por 10 dias.", r.cefaclor.length + " de " + r.nCef + ": " + r.cefaclor.slice(0, 4).join(" || ") + " / " + r.cefaclorOpc + " / " + r.cefaclor3);
  checa("lote 6: cartão, conduta e receita só mudam nas idades da lista de degraus", r.degraus.length === 0, r.degraus.slice(0, 6).join(" || "));
  checa("lote 6: os 12 injetáveis não têm receita e ganham botão de conduta; os 3 orais têm receita de uso oral e não ganham botão de conduta", r.estr.length === 0, r.estr.join(", "));
  checa("lote 6: os 3 orais ficam juntos depois da cefadroxila e os 12 injetáveis depois da penicilina cristalina, antes dos anti-histamínicos", r.ordem === "true,true,true,true,true,true,true,true,true,true,true,true,true,true,true / Cefadroxila; Penicilina benzatina; Penicilina cristalina; Dexclorfeniramina", r.ordem);
  checa("lote 6: nenhuma classe nova na Pediatria (a de infusão contínua veio no lote 9 e a de neurologia no lote 10)", r.cats === "Antibióticos VO | Antibióticos IV/IM // Analgésicos | Antibióticos VO | Antibióticos IV/IM | Anti-histamínicos | Antieméticos | Corticoides | Inalatórios | Respiratório | Sedação e intubação | Emergência | Infusão contínua | Hidratação | Outros | Neurologia | Olhos, ouvidos e pele", r.cats);
  checa("lote 6: a Pediatria passa a 126 itens (152 com os 5 do lote 8, os 8 do lote 9, os 8 do lote 10 e os 5 do lote 12); tópicos (13) não mudam e o adulto tem 358 (340 até o lote 6, mais os 14 do lote 7 e os 4 do lote 8; item novo entra na lista do seu lote e na fotografia)", r.n === "152/13/358", r.n);
  checa("lote 6: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 6: a receita do cefaclor avisa a idade mínima abaixo de 1 mês, e só abaixo", r.aviso === "true,false", r.aviso);
  checa("lote 6: a busca na Pediatria acha cada item pelo nome comercial com registro ativo (e não acha mais por Flagyl, Zovirax e Amicilon nos injetáveis: Zovirax só acha o aciclovir oral do lote 10)", r.busca === "ceclor = Cefaclor | vibramicina = Doxiciclina — febre maculosa | rifaldin = Rifampicina — contato de meningite | kefazol = Cefazolina | clocef = Cefepima | kefadim = Ceftazidima | clafordil = Cefotaxima | vancoson = Vancomicina | meronem = Meropenem; Meropenem — meningite | tazocin = Piperacilina + tazobactam | ampctan = Ampicilina + sulbactam | metronack = Metronidazol injetável | uni-vir = Aciclovir injetável | flagyl = Metronidazol — giardíase; Metronidazol — amebíase | zovirax = Aciclovir — varicela; Aciclovir — gengivoestomatite herpética | amicilon = ", r.busca);
  checa("lote 6, receita: os 3 orais saem numa parte só, de uso oral, com numeração seguida", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Cefaclor 250 mg\/5 mL, suspensão oral — 150 mL no total\n   Dar 5 mL por via oral de 8 em 8 horas por 10 dias\.\n\n2\) Doxiciclina 100 mg, comprimido solúvel\n   Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar 22 mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose\. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre \(para 7 dias, 14 comprimidos\)\.[^\n]*\n\n3\) Rifampicina 20 mg\/mL, suspensão oral\n   Dar 10 mL por via oral, em jejum, de 12 em 12 horas por 2 dias \(4 doses\)\.$/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "kefadim"); await page.waitForTimeout(250);
  let c = await item(page, /^Ceftazidima/);
  const L1 = "CEFTAZIDIMA 667 MG IV, 8/8 H";
  checa("ceftazidima na tela (20 kg, 6 anos): achada pela marca, com dose, nomes comerciais, botão de conduta e sem botão de receita", /667 – 1\.000 mg/.test(await c.innerText()) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Kefadim, Ceftazidon, Cefazima (confira forma e concentração)." && (await c.locator(".pslinha").innerText()) === L1 && (await c.locator(".bloco button", { hasText: "+ Conduta" }).isEnabled()) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 600));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("ceftazidima: a linha entra na conduta da Ficha", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L1, await page.evaluate(() => ficha.cd));
  await page.fill("#idade", ""); await page.fill("#busca", "uni-vir"); await page.waitForTimeout(250);
  c = await item(page, /^Aciclovir injetável/);
  checa("aciclovir injetável sem idade: botão de conduta desligado e pedido de idade (a faixa muda aos 12 anos)", (await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled()) && /Informe a idade para gerar a linha da conduta/.test(await c.innerText()) && /Menores de 12 anos: 10 a 20 mg\/kg; a partir de 12 anos: 5 a 10 mg\/kg \(informe a idade\)/.test(await c.innerText()), (await c.innerText()).slice(-400));
  await page.fill("#idade", "13"); await page.waitForTimeout(250);
  c = page.locator("#det .card.med");
  checa("aciclovir injetável com 13 anos e 20 kg: a linha da conduta usa 5 a 10 mg/kg", (await c.locator(".pslinha").innerText()) === "ACICLOVIR 100 MG (4 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — DILUIR A NO MÁXIMO 5 MG/ML E INFUNDIR EM 1 HORA", await c.locator(".pslinha").innerText());
  await page.fill("#idade", "1"); await page.fill("#busca", "tazocin"); await page.waitForTimeout(250);
  c = await item(page, /^Piperacilina \+ tazobactam/);
  checa("piperacilina + tazobactam na tela com 1 ano: etiqueta vermelha de idade mínima de 2 anos e botão de conduta desligado", (await c.locator(".tag.danger").allInnerTexts()).join(" | ").includes("ABAIXO da idade mínima: 2 anos") && (await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled()), (await c.locator(".tag").allInnerTexts()).join(" | "));
  await page.fill("#idade", "6"); await page.fill("#busca", "vibramicina"); await page.waitForTimeout(250);
  c = await item(page, /^Doxiciclina — febre maculosa/);
  checa("doxiciclina na tela (20 kg): 44 mg, 22 mL do comprimido dissolvido, aviso de começar já, botão de receita e sem botão de conduta", /44 mg \(2,2 mg\/kg\)/.test(await c.innerText()) && /dar 22 mL; desprezar o resto/.test(await c.innerText()) && /em geral 7 dias; manter até completar 3 dias sem febre/.test(await c.innerText()) && /Suspeita de febre maculosa: começar já, em qualquer idade, sem esperar exame/.test(await c.innerText()) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 0, (await c.innerText()).slice(0, 600));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("doxiciclina: a receita sai como uso oral, com o volume do comprimido dissolvido", /^USO ORAL\n\n1\) Doxiciclina 100 mg, comprimido solúvel\n   Dissolver 1 comprimido em 50 mL de água medidos com a seringa, mexer bem e dar 22 mL logo em seguida, por via oral, de 12 em 12 horas; desprezar o resto e preparar de novo a cada dose\. Manter por 7 dias e, se a febre demorar a ceder, até completar 3 dias sem febre/.test(rx), JSON.stringify(rx));
  await page.fill("#busca", "ceclor"); await page.waitForTimeout(250);
  c = await item(page, /^Cefaclor/);
  const selDose = c.locator("select", { has: page.locator("option", { hasText: "Receita: 20 mg/kg/dia — demais infecções" }) }), selDur = c.locator("select", { has: page.locator("option", { hasText: "Receita: 7 dias" }) });
  checa("cefaclor na tela: seletores de dose (40 ou 20 mg/kg/dia) e de duração (10 ou 7 dias) da receita", (await selDose.count()) === 1 && (await selDur.count()) === 1 && (await selDose.locator("option").allInnerTexts()).join(" | ") === "Receita: 40 mg/kg/dia — otite e casos graves | Receita: 20 mg/kg/dia — demais infecções", (await c.locator("select option").allInnerTexts()).join(" | "));
  await selDose.selectOption({ index: 1 }); await page.waitForTimeout(150);
  c = page.locator("#det .card.med");
  await c.locator("select", { has: page.locator("option", { hasText: "Receita: 7 dias" }) }).selectOption({ index: 1 }); await page.waitForTimeout(150);
  await page.locator("#det .card.med .bloco button", { hasText: "+ Receita" }).click();
  const rx2 = await page.inputValue("#rxTexto");
  checa("cefaclor (20 kg): escolher 20 mg/kg/dia e 7 dias muda a receita para 2,7 mL de 8/8 h, 57 mL no total", /^USO ORAL\n\n1\) Cefaclor 250 mg\/5 mL, suspensão oral — 57 mL no total\n   Dar 2,7 mL por via oral de 8 em 8 horas por 7 dias\./.test(rx2), JSON.stringify(rx2));
  checa("lote 6 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* LOTE7-INICIO: 14 antimicrobianos de adulto (11 injetáveis e 3 orais). A fotografia usa fotoLote2 e fotoTextosLote3 e confere
   tests/lote7-esperado.json e tests/lote7-textos.json. */
const LOTE7 = {
  INJ: ["Ceftazidima", "Cefotaxima", "Cefuroxima injetável", "Amoxicilina + clavulanato injetável", "Ertapenem", "Imipenem + cilastatina", "Teicoplanina", "Linezolida injetável", "Polimixina B", "Sulfametoxazol + trimetoprima injetável", "Moxifloxacino injetável"],
  EMERG: [],
  ALTA: ["Linezolida", "Moxifloxacino", "Rifampicina — contato de meningite"],
  PED: {},
};
/* Escrito à mão a partir das bulas, rótulos e diretrizes lidos em 20/12/2026 (não sai do aplicativo): vale mesmo se a fotografia
   for regravada junto com um erro. via | apresentação | faixas de dose | linhas de conduta a 70 kg | nomes comerciais. */
const LOTE7_EXATO = {
  "Ceftazidima": ["IV / IM", "Frasco-ampola 1 g (pó)",
    "Dose usual: 1 g a cada 8 h ou 2 g a cada 12 h | Infecção grave, imunossuprimido ou neutropênico: 2 g a cada 8 h (ou a cada 12 h) | Infecção urinária e infecções menos graves: 500 mg–1 g a cada 12 h",
    "CEFTAZIDIMA 1 G (1 FR + AD 10 ML) + SF 0,9% 100 ML EV EM 30 MIN | CEFTAZIDIMA 2 G (2 FR DE 1 G, CADA UM + AD 10 ML) + SF 0,9% 100 ML EV EM 30 MIN",
    "Kefadim, Ceftazidon, Cefazima"],
  "Cefotaxima": ["IV / IM", "Frascos de 500 mg e 1 g (pó)",
    "Infecção não complicada: 1 g a cada 12 h | Infecção moderada a grave: 1–2 g a cada 8 h | Infecção que pede dose alta (sepse): 2 g a cada 6–8 h | Infecção com risco de vida: 2 g a cada 4 h; máx. 12 g/dia",
    "CEFOTAXIMA 1 G (1 FR DE 1 G) + AD 10 ML EV LENTO EM 3–5 MIN | CEFOTAXIMA 2 G (2 FR DE 1 G, CADA UM + AD 10 ML) EV LENTO EM 3–5 MIN",
    "Clafordil, Cetazima"],
  "Cefuroxima injetável": ["IV / IM", "Frasco-ampola 750 mg (pó)",
    "Dose usual: 750 mg a cada 8 h | Infecção grave: 1,5 g a cada 8 h (a cada 6 h se houver risco de vida) | Profilaxia cirúrgica: 1,5 g IV na indução da anestesia",
    "CEFUROXIMA 750 MG (1 FR) + AD 8 ML EV LENTO EM 3–5 MIN | CEFUROXIMA 1,5 G (2 FR DE 750 MG, CADA UM + AD 8 ML) EV LENTO EM 3–5 MIN",
    "Keroxime, Monocef"],
  "Amoxicilina + clavulanato injetável": ["IV", "Frasco-ampola 1 g + 200 mg (pó); também 500 mg + 100 mg",
    "Dose: 1,2 g (1 g + 200 mg) a cada 8 h; a cada 6 h nas infecções mais graves | Profilaxia cirúrgica: 1,2 g na indução da anestesia; até 4 doses em 24 h nas cirurgias longas",
    "AMOXICILINA + CLAVULANATO 1,2 G (1 FR + AD 20 ML) EV LENTO EM 3–4 MIN | AMOXICILINA + CLAVULANATO 1,2 G (1 FR + AD 20 ML) + SF 0,9% 100 ML EV EM 30–40 MIN",
    "Doclaxin"],
  "Ertapenem": ["IV / IM", "Frasco-ampola 1 g (pó)",
    "Dose: 1 g 1 vez ao dia | Depuração de creatinina ≤ 30 mL/min: 500 mg 1 vez ao dia | Profilaxia em cirurgia colorretal: 1 g IV em dose única, 1 hora antes da incisão",
    "ERTAPENEM 1 G (1 FR + AD 10 ML) + SF 0,9% 50 ML EV EM 30 MIN, 1X/DIA | ERTAPENEM 1 G (1 FR + LIDOCAÍNA 1% SEM VASOCONSTRITOR 3,2 ML) IM PROFUNDA, 1X/DIA",
    "Invanz"],
  "Imipenem + cilastatina": ["IV", "Frasco-ampola 500 mg + 500 mg (pó)",
    "Germe sensível: 500 mg a cada 6 h ou 1 g a cada 8 h | Germe de sensibilidade intermediária: 1 g a cada 6 h | Máx.: 4 g/dia; abaixo de 70 kg, reduzir em proporção ao peso (bula brasileira: não passar de 50 mg/kg/dia)",
    "IMIPENEM + CILASTATINA 500 MG (1 FR) + SF 0,9% 100 ML EV EM 30 MIN | IMIPENEM + CILASTATINA 1 G (2 FR, CADA UM EM 100 ML DE SF 0,9%; 200 ML NO TOTAL) EV EM 40–60 MIN",
    "Tiepem, Imicil, Penexil"],
  "Teicoplanina": ["IV / IM", "Frascos de 200 mg e 400 mg (pó), com ou sem ampola de diluente (3 mL)",
    "Ataque: 400 mg IV a cada 12 h, por 3 doses | Manutenção: 400 mg IV ou IM 1 vez ao dia | Infecção grave (sepse, osso e articulação, endocardite, pneumonia grave): o ataque de 400 mg a cada 12 h pode ir até 4 dias (8 doses) | Acima de 85 kg: 6 mg/kg por dose, em vez de 400 mg | Queimado grave infectado ou endocardite por S. aureus: manutenção de até 12 mg/kg IV | Osso, articulação e endocardite (texto europeu): 12 mg/kg a cada 12 h por 3 a 5 doses e depois 12 mg/kg 1 vez ao dia; acompanhar a creatinina (dados de segurança limitados)",
    "TEICOPLANINA 400 MG (1 FR DE 400 MG + AD 3 ML) EV LENTO EM 3–5 MIN OU EM INFUSÃO DE 30 MIN, DE 12/12 H POR 3 DOSES (ATAQUE; ACIMA DE 85 KG: 6 MG/KG) | TEICOPLANINA 400 MG (1 FR DE 400 MG + AD 3 ML) EV LENTO EM 3–5 MIN OU EM INFUSÃO DE 30 MIN, 1X/DIA (ACIMA DE 85 KG: 6 MG/KG)",
    "Targocid, Bactomax, Teicoston, Koplan, Teiplan"],
  "Linezolida injetável": ["IV", "Bolsa ou frasco 600 mg/300 mL (2 mg/mL)",
    "Dose: 600 mg a cada 12 h | Duração: 10–14 dias; enterococo resistente à vancomicina: 14–28 dias",
    "LINEZOLIDA 600 MG (300 ML) EV EM 30–120 MIN, DE 12/12 H",
    "Zyvox, Lynoz, Lizbi"],
  "Polimixina B": ["IV", "Frasco-ampola 500.000 UI (pó)",
    "Dose: 15.000–25.000 UI/kg/dia, divididas a cada 12 h; máx. 25.000 UI/kg/dia | Ataque (consenso internacional de 2019; fora da bula): 20.000–25.000 UI/kg em 1 hora; depois 12.500–15.000 UI/kg a cada 12 h | Insuficiência renal: reduzir, partindo de 15.000 UI/kg/dia para baixo (bula); o consenso de 2019 recomenda não reduzir: decidir com a infectologia",
    "POLIMIXINA B 1.400.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 3 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS | POLIMIXINA B 850.000 UI (12.500 UI/KG; 2 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H",
    "Polixil B, Poly B, Polycid, Spox"],
  "Sulfametoxazol + trimetoprima injetável": ["IV", "Ampola de 5 mL com 400 mg + 80 mg (80 mg/mL + 16 mg/mL)",
    "Pneumocistose: 15–20 mg/kg/dia de trimetoprima, divididos a cada 6–8 h, por 21 dias (diretriz; o rótulo americano traz 14 dias) | Infecção urinária grave e shigelose: 8–10 mg/kg/dia de trimetoprima, divididos a cada 6, 8 ou 12 h, por 14 dias (shigelose: 5 dias) | Máx. do rótulo americano: 60 mL/dia (12 ampolas; 960 mg de trimetoprima); a diretriz de pneumocistose não traz teto",
    "SULFAMETOXAZOL + TRIMETOPRIMA 22,5 ML (4,5 AMP; 360 MG DE TRIMETOPRIMA; 15,4 MG/KG/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG/DIA) + SG 5% 575 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE) | SULFAMETOXAZOL + TRIMETOPRIMA 20 ML (4 AMP; 320 MG DE TRIMETOPRIMA; 9,1 MG/KG/DIA) + SG 5% 500 ML EV EM 60–90 MIN, DE 12/12 H",
    "Bac-Sulfitrin"],
  "Moxifloxacino injetável": ["IV", "Bolsa ou frasco 400 mg/250 mL (1,6 mg/mL)",
    "Dose: 400 mg 1 vez ao dia",
    "MOXIFLOXACINO 400 MG (1 BOLSA DE 250 ML) EV EM 60 MIN, 1X/DIA",
    "Moxicris"],
  "Linezolida": ["VO", "Comprimido 600 mg",
    "Dose: 600 mg a cada 12 h | Duração: 10–14 dias; enterococo resistente à vancomicina: 14–28 dias",
    "",
    "Adiloz"],
  "Moxifloxacino": ["VO", "Comprimido 400 mg",
    "Dose: 400 mg 1 vez ao dia | Duração (bula): exacerbação de bronquite crônica: 5 dias; sinusite: 7 dias; pele não complicada: 7 dias; pneumonia: 10 dias",
    "",
    "Avalox, Praiva, Neumosin, Madun"],
  "Rifampicina — contato de meningite": ["VO", "Cápsula 300 mg",
    "Doença meningocócica: 600 mg a cada 12 h por 2 dias (4 doses) | Haemophilus influenzae tipo b: 600 mg 1 vez ao dia por 4 dias | Alternativas na doença meningocócica (Guia): ceftriaxona 250 mg IM em dose única; ciprofloxacino 500 mg VO em dose única (maiores de 18 anos) | Gestante ou contraindicação à rifampicina, contato de Haemophilus (SMS-SP): ceftriaxona 1 g IM ou IV 1 vez ao dia por 2 dias",
    "",
    "Rifaldin"],
};
/* Trechos dos cuidados que não podem sumir nem mudar de número: preparo, tempo de infusão, ajuste renal e contraindicações. */
const LOTE7_OBS = {
  "Ceftazidima": ["Reconstituir cada frasco de 1 g com 10 mL de água destilada: IV direta em 3 a 5 min, ou diluir em 50–100 mL de SF 0,9% ou glicose 5% e infundir em 15 a 30 min", "31–50 mL/min: 1 g a cada 12 h; 16–30: 1 g a cada 24 h; 6–15: 500 mg a cada 24 h; < 5: 500 mg a cada 48 h", "Não misturar com aminoglicosídeo, vancomicina (precipita: lavar o equipo entre os dois) nem bicarbonato", "(na infecção grave, a dose pode ser 50% maior)", "não passar de 3 g/dia", "acima de 80 anos"],
  "Cefotaxima": ["cada frasco de 1 g em pelo menos 10 mL de água destilada", "em 3 a 5 min", "a bula brasileira só reduz a manutenção abaixo de 10 mL/min", "Não misturar com aminoglicosídeo nem com bicarbonato", "nunca em menos de 3 min", "Depuração de creatinina < 20 mL/min: metade da dose", "Acima de 2 g/dia, preferir a via IV"],
  "Cefuroxima injetável": ["pelo menos 6 mL de água destilada", "injetar em 3 a 5 min", "10–20 mL/min: 750 mg a cada 12 h", "< 10 mL/min: 750 mg 1 vez ao dia", "na hemodiálise, mais 750 mg ao fim de cada sessão", "Não misturar com aminoglicosídeo na mesma seringa", "para infusão, diluir em 50–100 mL"],
  "Amoxicilina + clavulanato injetável": ["Só por via IV, nunca IM", "20 mL de água destilada (a bula do Doclaxin manda 10 mL) e usar em até 20 min", "Frasco de 600 mg: reconstituir com 10 mL; para infusão, diluir em 50 mL", "Não diluir em glicose, dextrana ou bicarbonato (menos estável) nem misturar com aminoglicosídeo", "IV lenta em 3 a 4 min", "100 mL e infundir em 30 a 40 min", "Não diluir em glicose, dextrana ou bicarbonato", "10–30 mL/min: 1,2 g e depois 600 mg a cada 12 h", "< 10 mL/min: 1,2 g e depois 600 mg a cada 24 h", "Contraindicada na alergia a penicilinas e em quem já teve icterícia ou disfunção hepática com o medicamento"],
  "Ertapenem": ["10 mL de água destilada ou SF, passar para 50 mL de SF e infundir em 30 min", "não usar diluente com glicose", "3,2 mL de lidocaína 1% sem vasoconstritor", "essa solução nunca vai por via IV", "a via IM é contraindicada no choque, no bloqueio cardíaco grave e na alergia a anestésico local do tipo amida", "IV por até 14 dias; IM por até 7 dias", "ácido valproico", "Reduz o nível de ácido valproico (risco de convulsão): evitar a associação", "Convulsão descrita durante o tratamento"],
  "Imipenem + cilastatina": ["500 mg em 20 a 30 min e 1 g em 40 a 60 min", "nunca em injeção direta", "depuração de creatinina < 90 mL/min", "em frascos inteiros, partindo de 1 g a cada 8 h (rótulo americano): 60–89 mL/min: 500 mg a cada 6 h; 30–59: 500 mg a cada 8 h; 15–29: 500 mg a cada 12 h (mais risco de convulsão)", "no de sensibilidade intermediária, na mesma ordem: 750 mg a cada 8 h, 500 mg a cada 6 h e 500 mg a cada 12 h", "ganciclovir: evitar", "Não reconstituir em solução com lactato", "< 15 mL/min, só se a hemodiálise começar em até 48 h", "não é indicado na meningite", "ácido valproico", "cerca de 10 mL e passar para 100 mL de solução", "Reduz o nível de ácido valproico: evitar a associação"],
  "Teicoplanina": ["IV direta em 3 a 5 min ou infusão em 30 min", "sem ajuste até o 4º dia", "não é removida pela hemodiálise", "40–60 mL/min: metade da manutenção", "< 40 mL/min ou hemodiálise: um terço", "Incompatível com aminoglicosídeo na mesma solução"],
  "Linezolida injetável": ["Infundir em 30 a 120 min", "incompatível com ceftriaxona na mesma linha", "hemograma semanal", "Síndrome serotoninérgica", "além de 28 dias", "Contraindicada com inibidor da MAO em uso ou nas últimas 2 semanas; evitar na hipertensão não controlada, no feocromocitoma e na tireotoxicose", "na insuficiência renal grave e na hepática", "inibidores de recaptação de serotonina, tricíclicos, triptanos, meperidina e buspirona"],
  "Polimixina B": ["paralisia respiratória", "A via IM não é recomendada de rotina", "500.000 UI em 300 a 500 mL de glicose 5%", "o consenso de 2019 manda infundir em 1 hora", "Evitar outros nefrotóxicos e neurotóxicos (aminoglicosídeos, colistina)"],
  "Sulfametoxazol + trimetoprima injetável": ["cada ampola (5 mL) em 125 mL de glicose 5% e infundir em 60 a 90 min, em até 6 horas", "nunca em bólus", "75 mL por ampola, usando em até 2 horas", "15–30 mL/min: metade da dose; < 15 mL/min: não recomendado", "menores de 2 meses", "PaO2 < 70 mmHg em ar ambiente ou gradiente alvéolo-arterial ≥ 35 mmHg", "40 mg de 12/12 h por 5 dias, 40 mg/dia por 5 dias e 20 mg/dia por 11 dias", "primeiras 72 horas", "metilprednisolona IV em 80% da dose de prednisona", "Não associar ácido folínico (leucovorina) na pneumocistose", "Hipercalemia, sobretudo com dose alta, insuficiência renal, IECA ou BRA: acompanhar o potássio", "o aviso não é motivo para reduzir a dose", "Contraindicada na alergia a sulfas ou à trimetoprima, na anemia megaloblástica por falta de folato, na lesão hepática importante e em menores de 2 meses"],
  "Moxifloxacino injetável": ["Infundir em 60 min; nunca em bólus", "Prolonga o QT", "Sem ajuste na insuficiência renal ou hepática", "Contraindicado na gestação, na lactação e em menores de 18 anos", "antiarrítmicos das classes IA e III"],
  "Linezolida": ["hemograma semanal", "Síndrome serotoninérgica", "além de 28 dias", "Contraindicada com inibidor da MAO em uso ou nas últimas 2 semanas; evitar na hipertensão não controlada, no feocromocitoma e na tireotoxicose", "inibidores de recaptação de serotonina, tricíclicos, triptanos, meperidina e buspirona"],
  "Moxifloxacino": ["pelo menos 4 horas antes ou 8 horas depois de antiácidos", "a bula brasileira pede 2 horas antes ou 4 horas depois", "Prolonga o QT", "menores de 18 anos", "Contraindicado na gestação, na lactação e em menores de 18 anos", "Sem ajuste na insuficiência renal"],
  "Rifampicina — contato de meningite": ["primeiras 48 horas", "Tomar em jejum (30 min antes ou 2 horas depois das refeições)", "usar ceftriaxona", "anticoncepcional hormonal", "a nota da SMS-SP não recomenda rifampicina nem ciprofloxacino (usar ceftriaxona)", "no domicílio, para os contatos quando há criança menor de 4 anos não vacinada ou com vacinação incompleta, ou criança imunocomprometida; em creche, com 2 ou mais casos em 60 dias", "Na doença meningocócica, profissional de saúde só recebe se fez procedimento invasivo de via aérea sem proteção adequada"],
};
/* Trechos da indicação que mudam a escolha do antibiótico (o que o fármaco NÃO cobre, a quem se destina) e texto da RENAME dos itens que não usam a frase padrão. */
const LOTE7_IND = {
  "Moxifloxacino injetável": ["monoterapia fora da UTI ou alergia a betalactâmico", "quando não há via oral"],
  "Sulfametoxazol + trimetoprima injetável": ["Pneumocistose moderada a grave", "quando não há via oral"],
  "Linezolida": ["continuação por via oral do tratamento iniciado na veia"],
  "Rifampicina — contato de meningite": ["contatos próximos de doença meningocócica ou de meningite por Haemophilus influenzae tipo b"],
};
const LOTE7_SUS = {
  "Cefotaxima": "o frasco de 500 mg consta na RENAME 2024 (componente Básico).",
  "Linezolida injetável": "consta na RENAME 2024 (componente Estratégico); no hospital geral, compra hospitalar.",
  "Sulfametoxazol + trimetoprima injetável": "consta na RENAME 2024 (componente Básico).",
  "Linezolida": "consta na RENAME 2024 (componente Estratégico).",
  "Moxifloxacino": "consta na RENAME 2024 (componente Estratégico).",
  "Rifampicina — contato de meningite": "consta na RENAME 2024 (componentes Básico e Estratégico); na quimioprofilaxia, é fornecida pela vigilância epidemiológica.",
};
/* Receitas dos três orais, escritas à mão: nome, controle e cada opção (rótulo => texto). */
const LOTE7_RX = {
  "Linezolida": "Linezolida 600 mg, comprimido [atm] 600 mg 12/12 h por 10 dias => Tomar 1 comprimido por via oral de 12 em 12 horas por 10 dias. | 600 mg 12/12 h por 14 dias => Tomar 1 comprimido por via oral de 12 em 12 horas por 14 dias.",
  "Moxifloxacino": "Cloridrato de moxifloxacino 400 mg, comprimido [atm] 400 mg 1x/dia por 7 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias. | 400 mg 1x/dia por 10 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 10 dias. | 400 mg 1x/dia por 5 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 5 dias.",
  "Rifampicina — contato de meningite": "Rifampicina 300 mg, cápsula [atm] 600 mg 12/12 h por 2 dias => Tomar 2 cápsulas (600 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses; 8 cápsulas). | 600 mg 1x/dia por 4 dias => Tomar 2 cápsulas (600 mg) por via oral, em jejum, 1 vez ao dia por 4 dias (8 cápsulas).",
};
/* Linhas que dependem do peso, escritas à mão: polimixina B (12.500 UI/kg por dose, para baixo, em passos de 50.000 UI) e
   sulfametoxazol + trimetoprima (meia ampola = 40 mg de trimetoprima; pneumocistose 15 mg/kg/dia para cima; urinária 9 mg/kg/dia, teto de 480 mg por dose). */
const LOTE7_PESO = [
  ["Polimixina B", 40, 1, "POLIMIXINA B 500.000 UI (12.500 UI/KG; 1 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Polimixina B", 45, 1, "POLIMIXINA B 550.000 UI (12.500 UI/KG; 2 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Polimixina B", 80, 1, "POLIMIXINA B 1.000.000 UI (12.500 UI/KG; 2 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Polimixina B", 30, 0, "POLIMIXINA B 600.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 2 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS"],
  ["Polimixina B", 32, 0, "POLIMIXINA B 650.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 2 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS"],
  ["Polimixina B", 70, 0, "POLIMIXINA B 1.400.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 3 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS"],
  ["Polimixina B", 72, 0, "POLIMIXINA B 1.450.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 3 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS"],
  ["Polimixina B", 100, 0, "POLIMIXINA B 2.000.000 UI (ATAQUE DE 20.000 UI/KG, FORA DA BULA; 4 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS"],
  ["Polimixina B", 100, 1, "POLIMIXINA B 1.250.000 UI (12.500 UI/KG; 3 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 40, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 12,5 ML (2,5 AMP; 200 MG DE TRIMETOPRIMA; 15 MG/KG/DIA) + SG 5% 325 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 64, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 20 ML (4 AMP; 320 MG DE TRIMETOPRIMA; 15 MG/KG/DIA) + SG 5% 500 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 65, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 22,5 ML (4,5 AMP; 360 MG DE TRIMETOPRIMA; 16,6 MG/KG/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG/DIA) + SG 5% 575 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 80, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 25 ML (5 AMP; 400 MG DE TRIMETOPRIMA; 15 MG/KG/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG/DIA) + SG 5% 625 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 50, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 15 ML (3 AMP; 240 MG DE TRIMETOPRIMA; 9,6 MG/KG/DIA) + SG 5% 375 ML EV EM 60–90 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 80, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 22,5 ML (4,5 AMP; 360 MG DE TRIMETOPRIMA; 9 MG/KG/DIA) + SG 5% 575 ML EV EM 60–90 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 107, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 30 ML (6 AMP; 480 MG DE TRIMETOPRIMA; 9 MG/KG/DIA) + SG 5% 750 ML EV EM 60–90 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 120, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 30 ML (6 AMP; 480 MG DE TRIMETOPRIMA; 8 MG/KG/DIA: TETO DE 960 MG/DIA) + SG 5% 750 ML EV EM 60–90 MIN, DE 12/12 H"],
  /* Bordas da faixa de peso que a tela aceita (30 e 300 kg), empate do arredondamento (40 kg) e ponto de milhar (200 kg) */
  ["Polimixina B", 30, 1, "POLIMIXINA B 350.000 UI (12.500 UI/KG; 1 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Polimixina B", 200, 1, "POLIMIXINA B 2.500.000 UI (12.500 UI/KG; 5 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Polimixina B", 300, 1, "POLIMIXINA B 3.750.000 UI (12.500 UI/KG; 8 FR DE 500.000 UI) + SG 5% [500 ML] EV EM 60 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 30, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 10 ML (2 AMP; 160 MG DE TRIMETOPRIMA; 16 MG/KG/DIA) + SG 5% 250 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 30, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 7,5 ML (1,5 AMP; 120 MG DE TRIMETOPRIMA; 8 MG/KG/DIA) + SG 5% 200 ML EV EM 60–90 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 40, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 12,5 ML (2,5 AMP; 200 MG DE TRIMETOPRIMA; 10 MG/KG/DIA) + SG 5% 325 ML EV EM 60–90 MIN, DE 12/12 H"],
  ["Sulfametoxazol + trimetoprima injetável", 200, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 62,5 ML (12,5 AMP; 1.000 MG DE TRIMETOPRIMA; 15 MG/KG/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG/DIA) + SG 5% 1.575 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 300, 0, "SULFAMETOXAZOL + TRIMETOPRIMA 95 ML (19 AMP; 1.520 MG DE TRIMETOPRIMA; 15,2 MG/KG/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG/DIA) + SG 5% 2.375 ML EV EM 60–90 MIN, DE 8/8 H (PNEUMOCISTOSE)"],
  ["Sulfametoxazol + trimetoprima injetável", 300, 1, "SULFAMETOXAZOL + TRIMETOPRIMA 30 ML (6 AMP; 480 MG DE TRIMETOPRIMA; 3,2 MG/KG/DIA: TETO DE 960 MG/DIA) + SG 5% 750 ML EV EM 60–90 MIN, DE 12/12 H"],
];
/* LOTE7-FIM */

async function testeLote7(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 20/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote7-esperado.json", await page.evaluate(fotoLote2, LOTE7), 130, "lote 7: classe, via, RENAME, apresentações, doses, linhas de conduta e receitas dos 14 itens batem com o conteúdo revisado");
  compara("lote7-textos.json", await page.evaluate(fotoTextosLote3, LOTE7), 100, "lote 7: indicação, cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, EXATO, OBS, RX, PESO, IND, SUSX]) => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0];
    const todos = L.INJ.concat(L.ALTA);
    sai.faltam = todos.filter(n => ADULTO.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const la = (n, w) => linhasPS(efetivo(adu(n)), w);
    /* 2) Conteúdo escrito à mão */
    sai.exato = [];
    todos.forEach(n => { const m0 = adu(n), e = EXATO[n], v = [m0.via, m0.apres, m0.fx.map(x => x.join(": ")).join(" | "), la(n, 70).join(" | "), marcasDe(m0).join(", ")];
      if (!e) { sai.exato.push(n + ": sem linha escrita à mão"); return; }
      ["via", "apresentação", "faixa de dose", "linhas de conduta", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.exato.push(n + " (" + c + "): veio «" + v[k].slice(0, 160) + "»"); }); });
    sai.nExato = Object.keys(EXATO).length;
    sai.obs = []; sai.nObs = 0;
    todos.forEach(n => (OBS[n] || [n + ": sem trechos"]).forEach(t => { sai.nObs++; if (adu(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.rx = L.ALTA.filter(n => { const x = adu(n).rx; return !x || x.nome + " [" + (x.ctrl || "") + "] " + x.opc.map(o => o[0] + " => " + o[1]).join(" | ") !== RX[n] || (x.uso || "ORAL") !== "ORAL"; });
    sai.ind = []; sai.nInd = 0;
    Object.keys(IND).forEach(n => IND[n].forEach(t => { sai.nInd++; if ((adu(n).ind || "").indexOf(t) < 0) sai.ind.push(n + ": falta «" + t + "»"); }));
    sai.susExato = Object.keys(SUSX).filter(n => adu(n).sus !== SUSX[n]).map(n => n + ": «" + adu(n).sus + "»");
    sai.susFixo = todos.filter(n => !(n in SUSX) && ["não consta na RENAME 2024; compra hospitalar.", "o injetável não consta na RENAME 2024; compra hospitalar."].indexOf(adu(n).sus) < 0);
    sai.peso = PESO.filter(p => la(p[0], p[1])[p[2]] !== p[3]).map(p => p[0] + " a " + p[1] + " kg: veio «" + la(p[0], p[1])[p[2]] + "»");
    /* 3) Estrutura */
    sai.cats = L.INJ.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ") + " // " + L.ALTA.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.injComRx = L.INJ.filter(n => adu(n).rx || adu(n).aps);
    sai.semLinha = L.INJ.filter(n => !temPS(adu(n))).concat(L.ALTA.filter(n => temPS(adu(n))).map(n => n + " (oral com linha)"));
    sai.pedePeso = todos.filter(n => precisaPeso(adu(n))).join(" | ");
    sai.kg = todos.filter(n => adu(n).kg).join(" | ");
    sai.semPeso = la("Polimixina B", null).length + "/" + la("Sulfametoxazol + trimetoprima injetável", null).length;
    sai.emerg = todos.filter(n => ehEmerg(adu(n).cat));
    sai.vazios = todos.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && m0.fx && m0.fx.length); });
    sai.sus = todos.map(n => { const s = adu(n).sus; return /^não consta na RENAME 2024; compra hospitalar\.$/.test(s) ? "H" : /^o injetável não consta na RENAME 2024; compra hospitalar\.$/.test(s) ? "I" : /Estratégico/.test(s) && /Básico/.test(s) ? "BE" : /componente Estratégico/.test(s) ? "E" : /componente Básico/.test(s) ? "B" : "?"; }).join("");
    sai.tags = todos.filter(n => (adu(n).tags || []).length).map(n => n + "=" + adu(n).tags.join(";")).join(" | ");
    /* Colchete na linha = volume ou tempo a confirmar; só pode existir em item que declara o que não foi verificado */
    sai.nv = todos.filter(n => adu(n).nv).join(" | ");
    sai.colchete = todos.filter(n => la(n, 70).some(l => /\[/.test(l))).join(" | ");
    const OK_ITEM = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "tags", "obs", "rx", "ps", "kg", "chave"], OK_RX = ["nome", "ctrl", "opc"];
    sai.camposFora = [];
    todos.forEach(n => { const m0 = adu(n); Object.keys(m0).forEach(k => { if (OK_ITEM.indexOf(k) < 0) sai.camposFora.push(n + ": " + k); }); if (m0.rx) Object.keys(m0.rx).forEach(k => { if (OK_RX.indexOf(k) < 0) sai.camposFora.push(n + " (receita): " + k); }); });
    const pos = todos.map(n => ADULTO.indexOf(adu(n)));
    sai.ordem = ADULTO[pos[0] - 1].nome + " > " + L.INJ.filter((n, k) => k > 0 && pos[k] !== pos[k - 1] + 1).join(",") + " // " + ADULTO[pos[L.INJ.length] - 1].nome + " > " + L.ALTA.filter((n, k) => k > 0 && pos[L.INJ.length + k] !== pos[L.INJ.length + k - 1] + 1).join(",");
    sai.n = MEDS.length + "/" + TOPICOS.length + "/" + ADULTO.length;
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !ADULTO.some(m => m.nome === k) && !MEDS.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    const acha = q => ADULTO.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome).join("; ");
    /* O que o fármaco não cobre fica no aviso, fora da indicação: a busca da Ficha (que lê a indicação) não pode trazê-lo para esse germe ou foco */
    const naFicha = (q, n) => buscarPS(q, 70).some(x => x.item === n) ? q + " traz " + n : "";
    sai.fichaNeg = [naFicha("pseudomonas", "Ertapenem"), naFicha("acinetobacter", "Ertapenem"), naFicha("itu", "Moxifloxacino"), naFicha("urinaria", "Moxifloxacino"), naFicha("gram-negativos", "Linezolida injetável")].filter(Boolean).join("; ");
    /* Busca da lista (vale para os orais, que não têm linha de conduta): não acha pelo que o fármaco não cobre e segue achando pelo que cobre */
    const acha2 = q => ADULTO.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome);
    const NEG = [["pseudomonas", "Ertapenem"], ["acinetobacter", "Ertapenem"], ["urinaria", "Moxifloxacino"], ["itu", "Moxifloxacino"], ["gram-negativos", "Linezolida"], ["gram-negativos", "Linezolida injetável"], ["negativos", "Linezolida"]];
    const POS = [["pneumonia", "Ertapenem"], ["pele", "Ertapenem"], ["urinaria", "Ertapenem"], ["invanz", "Ertapenem"], ["pneumonia", "Moxifloxacino"], ["sinusite", "Moxifloxacino"], ["pneumonia", "Linezolida"], ["pele", "Linezolida injetável"]];
    sai.listaNeg = NEG.filter(c => acha2(c[0]).indexOf(c[1]) >= 0).map(c => c[0] + " traz " + c[1]).concat(POS.filter(c => acha2(c[0]).indexOf(c[1]) < 0).map(c => c[0] + " não traz " + c[1])).join("; ");
    sai.indNeg = todos.filter(n => /(^|[^a-zà-ú])(não|sem indicação)([^a-zà-ú]|$)/i.test(adu(n).ind.replace(/quando não há via oral|sinusite sem alternativa/g, ""))).join("; ");
    const NV = { "Imipenem + cilastatina": "50 mg/kg/dia", "Polimixina B": "acima de cerca de 830.000 UI por dose, 500 mL ficam mais concentrados", "Sulfametoxazol + trimetoprima injetável": "os 60–90 min são do rótulo americano, e a cópia da bula brasileira fala em 30–60 min" };
    sai.nv2 = Object.keys(NV).filter(n => (adu(n).nv || "").indexOf(NV[n]) < 0).concat(adu("Ertapenem").fonte.indexOf("bula profissional do Invanz (MSD, 04/2026)") < 0 ? ["fonte do ertapenem"] : []).join("; ");
    sai.busca = ["invanz", "targocid", "zyvox", "adiloz", "polixil b", "bac-sulfitrin", "avalox", "doclaxin", "keroxime", "tiepem", "kefadim", "clafordil", "moxicris", "teiplan"].map(q => q + " = " + acha(q)).join(" | ");
    /* 4) Sulfametoxazol + trimetoprima, de 30 a 300 kg (a faixa que a tela aceita), de meio em meio quilo: a conta é refeita aqui, sem usar a função do aplicativo */
    const num = s => parseFloat(s.replace(/\./g, "").replace(",", "."));
    sai.smx = []; sai.nSmx = 0; sai.poli = []; sai.nPoli = 0;
    const reP = /^SULFAMETOXAZOL \+ TRIMETOPRIMA ([\d,]+) ML \(([\d,]+) AMP; (\d{1,3}(?:\.\d{3})*) MG DE TRIMETOPRIMA; ([\d,]+) MG\/KG\/DIA(: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG\/DIA)?\) \+ SG 5% (\d{1,3}(?:\.\d{3})*) ML EV EM 60–90 MIN, DE 8\/8 H \(PNEUMOCISTOSE\)$/;
    const reU = /^SULFAMETOXAZOL \+ TRIMETOPRIMA ([\d,]+) ML \(([\d,]+) AMP; (\d{1,3}(?:\.\d{3})*) MG DE TRIMETOPRIMA; ([\d,]+) MG\/KG\/DIA(: TETO DE 960 MG\/DIA)?\) \+ SG 5% (\d{1,3}(?:\.\d{3})*) ML EV EM 60–90 MIN, DE 12\/12 H$/;
    const reB = /^POLIMIXINA B (\d{1,3}(?:\.\d{3})*) UI \(12\.500 UI\/KG; (\d+) FR DE 500\.000 UI\) \+ SG 5% \[500 ML\] EV EM 60 MIN, DE 12\/12 H$/;
    const reA = /^POLIMIXINA B (\d{1,3}(?:\.\d{3})*) UI \(ATAQUE DE 20\.000 UI\/KG, FORA DA BULA; (\d+) FR DE 500\.000 UI\) \+ SG 5% \[500 ML\] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS$/;
    for (let w = 30; w <= 300; w += 0.5) {
      const l = la("Sulfametoxazol + trimetoprima injetável", w), ruim = t => sai.smx.push(w + " kg: " + t);
      if (l.length !== 2) { ruim(l.length + " linhas"); continue; }
      [[reP, 3, 15], [reU, 2, 9]].forEach((c, k) => { const m = c[0].exec(l[k]); sai.nSmx++;
        if (!m) { ruim("linha " + k + " fora do formato: " + l[k]); return; }
        const mL = num(m[1]), amp = num(m[2]), d = num(m[3]), dia = num(m[4]), aviso = !!m[5], sg = num(m[6]), n = c[1], alvo = c[2] * w / n;
        if (d % 40 !== 0 || d < 40) ruim("linha " + k + ": " + d + " mg não é múltiplo de meia ampola");
        if (Math.abs(mL - d / 16) > 1e-9 || Math.abs(amp - mL / 5) > 1e-9) ruim("linha " + k + ": " + mL + " mL ou " + amp + " amp não batem com " + d + " mg (16 mg/mL; ampola de 5 mL)");
        if (Math.abs(dia - d * n / w) > 0.05 + 1e-9) ruim("linha " + k + ": mg/kg/dia escrito " + dia + ", real " + (d * n / w).toFixed(2));
        if (sg % 25 !== 0 || sg < mL * 25 - 1e-9 || sg - mL * 25 >= 25) ruim("linha " + k + ": " + sg + " mL de glicose para " + mL + " mL (125 mL por ampola, arredondado para cima a 25 mL)");
        if (k === 0) {   /* pneumocistose: o menor múltiplo de 40 mg que não fica abaixo de 15 mg/kg/dia; nunca acima de 20 */
          if (d < alvo - 1e-9 || d - 40 >= alvo - 1e-9) ruim("pneumocistose: " + d + " mg por dose para alvo de " + alvo.toFixed(1));
          if (d * 3 / w < 15 - 1e-9 || d * 3 / w > 20 + 1e-9) ruim("pneumocistose: " + (d * 3 / w).toFixed(2) + " mg/kg/dia fora de 15–20");
          if (aviso !== (d * 3 > 960)) ruim("pneumocistose: aviso do máximo do rótulo " + (aviso ? "sobrando" : "faltando") + " com " + d * 3 + " mg/dia");
        } else {         /* urinária: o múltiplo de 40 mg mais próximo de 9 mg/kg/dia, sem passar de 480 mg por dose */
          if (d > 480) ruim("urinária: " + d + " mg por dose passa do teto de 480 mg");
          if (alvo <= 480 ? Math.abs(d - alvo) > 20 + 1e-9 : d !== 480) ruim("urinária: " + d + " mg por dose para alvo de " + alvo.toFixed(1));
          if (aviso !== (alvo > 500)) ruim("urinária: aviso de teto " + (aviso ? "sobrando" : "faltando") + " com alvo de " + alvo.toFixed(1));
          if (w >= 40 && alvo <= 480 && (d * 2 / w < 8 - 1e-9 || d * 2 / w > 10 + 1e-9)) ruim("urinária: " + (d * 2 / w).toFixed(2) + " mg/kg/dia fora de 8–10");
        } });
      /* Polimixina B: 12.500 UI/kg por dose, arredondada para baixo a 50.000 UI; o dia fica entre 15.000 e 25.000 UI/kg */
      const b = la("Polimixina B", w), mb = b.length === 2 && reB.exec(b[1]), ma = b.length === 2 && reA.exec(b[0]); sai.nPoli++;
      if (!mb || !ma) { sai.poli.push(w + " kg: fora do formato: " + b.join(" | ")); continue; }
      const u = num(mb[1]), fr = +mb[2];
      if (u % 50000 !== 0 || u > 12500 * w + 1e-6 || u <= 12500 * w - 50000) sai.poli.push(w + " kg: " + u + " UI por dose (12.500 UI/kg = " + 12500 * w + ")");
      if (u * 2 / w > 25000 + 1e-6 || u * 2 / w < 15000) sai.poli.push(w + " kg: " + (u * 2 / w).toFixed(0) + " UI/kg/dia fora de 15.000–25.000");
      if (fr !== Math.ceil(u / 500000)) sai.poli.push(w + " kg: " + fr + " frasco(s) para " + u + " UI");
      /* Ataque do consenso: 20.000 UI/kg em dose única, para cima a 50.000 UI (nunca abaixo de 20.000 nem acima de 25.000 UI/kg) */
      const ua = num(ma[1]);
      if (ua % 50000 !== 0 || ua < 20000 * w - 1e-6 || ua >= 20000 * w + 50000 || ua > 25000 * w || +ma[2] !== Math.ceil(ua / 500000)) sai.poli.push(w + " kg: ataque de " + ua + " UI em " + ma[2] + " frasco(s) (20.000 UI/kg = " + 20000 * w + ")");
    }
    /* 5) Receita real com os três orais */
    const SEL = ["A:Linezolida", "A:Moxifloxacino", "A:Rifampicina — contato de meningite"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, [LOTE7, LOTE7_EXATO, LOTE7_OBS, LOTE7_RX, LOTE7_PESO, LOTE7_IND, LOTE7_SUS]);
  checa("lote 7: os 14 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 7: via, apresentação, faixas de dose, linhas de conduta a 70 kg e nomes comerciais iguais ao que foi escrito à mão a partir das fontes", r.exato.length === 0 && r.nExato === 14, r.exato.slice(0, 4).join(" || "));
  checa("lote 7: preparo, tempo de infusão, ajuste renal e contraindicações seguem nos cuidados", r.obs.length === 0 && r.nObs === 106, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || "));
  checa("lote 7: a quem cada fármaco se destina segue na indicação", r.ind.length === 0 && r.nInd === 6, r.nInd + " trechos; " + r.ind.join(" || "));
  checa("lote 7: texto da RENAME igual ao escrito à mão nos 6 itens que não usam a frase padrão, e frase padrão nos outros 8", r.susExato.length === 0 && r.susFixo.length === 0, r.susExato.concat(r.susFixo).join(" || "));
  checa("lote 7: receitas dos três orais (nome, antimicrobiano, opções e uso oral) iguais ao escrito à mão", r.rx.length === 0, r.rx.join(", "));
  checa("lote 7: linhas por peso de polimixina B e sulfametoxazol + trimetoprima iguais às escritas à mão", r.peso.length === 0, r.peso.join(" || "));
  checa("lote 7: os 11 injetáveis ficam em Antibióticos injetáveis e os 3 orais em Anti-infecciosos orais, fora das classes de emergência", r.cats === "Antibióticos injetáveis // Anti-infecciosos orais" && r.emerg.length === 0, r.cats + " / " + r.emerg.join(", "));
  checa("lote 7: injetável tem linha de conduta e não tem receita nem apresentações; oral tem receita e não tem linha", r.injComRx.length === 0 && r.semLinha.length === 0, r.injComRx.join(", ") + " / " + r.semLinha.join(", "));
  checa("lote 7: só polimixina B e sulfametoxazol + trimetoprima dependem do peso, e sem peso não geram linha", r.pedePeso === "Polimixina B | Sulfametoxazol + trimetoprima injetável" && r.kg === r.pedePeso && r.semPeso === "0/0", r.pedePeso + " / " + r.kg + " / " + r.semPeso);
  checa("lote 7: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 7: situação na RENAME 2024 de cada item (cefotaxima e sulfametoxazol + trimetoprima no Básico; linezolida e moxifloxacino oral no Estratégico; rifampicina nos dois; moxifloxacino e amoxicilina + clavulanato só o injetável fora; os demais fora)", r.sus === "HBHIHHHEHBIEEBE", r.sus);
  checa("lote 7: avisos em destaque: o que ertapenem, linezolida e moxifloxacino oral não cobrem e a unidade da dose em imipenem, polimixina B e sulfametoxazol + trimetoprima", r.tags === "Ertapenem=Não cobre Pseudomonas, Acinetobacter, enterococo nem estafilococo resistente à meticilina | Imipenem + cilastatina=Dose escrita em imipenem | Linezolida injetável=Não age contra Gram-negativos | Polimixina B=10.000 UI = 1 mg de polimixina B; 1 frasco = 500.000 UI | Sulfametoxazol + trimetoprima injetável=Dose em mg de trimetoprima: 1 ampola de 5 mL = 80 mg | Linezolida=Não age contra Gram-negativos | Moxifloxacino=Não usar em infecção urinária" && r.fichaNeg === "" && r.listaNeg === "" && r.indNeg === "", r.tags + " / " + r.fichaNeg + " / " + r.listaNeg + " / " + r.indNeg);
  checa("lote 7: o que cada item declara como não verificado e a data da bula do ertapenem seguem como escritos à mão", r.nv2 === "", r.nv2);
  checa("lote 7: volume entre colchetes só na polimixina B, que declara o que não foi verificado; imipenem e sulfametoxazol + trimetoprima declaram outro ponto", r.colchete === "Polimixina B" && r.nv === "Imipenem + cilastatina | Polimixina B | Sulfametoxazol + trimetoprima injetável", r.colchete + " / " + r.nv);
  checa("lote 7: nenhum campo fora dos que a fotografia e as listas conferem", r.camposFora.length === 0, r.camposFora.join("; "));
  checa("lote 7: os injetáveis entram juntos depois da azitromicina injetável e os orais depois do itraconazol, na ordem revisada", r.ordem === "Azitromicina injetável >  // Itraconazol > ", r.ordem);
  checa("lote 7: o adulto passa de 340 para 354 itens (358 com os 4 do lote 8), sem classe nova (28); Pediatria (152 com os lotes 8, 9, 10 e 12) e tópicos (13) não mudam (item novo entra na lista LOTE7 e na fotografia)", r.n === "152/13/358" && r.nCats === 28, r.n + " / " + r.nCats);
  checa("lote 7: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 7: a busca pelo nome comercial acha o item certo (Avalox só no comprimido; Zyvox só na bolsa; Adiloz só no comprimido)", r.busca === "invanz = Ertapenem | targocid = Teicoplanina | zyvox = Linezolida injetável | adiloz = Linezolida | polixil b = Polimixina B | bac-sulfitrin = Sulfametoxazol + trimetoprima injetável | avalox = Moxifloxacino | doclaxin = Amoxicilina + clavulanato injetável | keroxime = Cefuroxima injetável | tiepem = Imipenem + cilastatina | kefadim = Ceftazidima | clafordil = Cefotaxima | moxicris = Moxifloxacino injetável | teiplan = Teicoplanina", r.busca);
  checa("lote 7, sulfametoxazol + trimetoprima de 30 a 300 kg: dose em meias ampolas, mL, ampolas, mg/kg/dia e glicose batem com a conta refeita; pneumocistose nunca abaixo de 15 nem acima de 20 mg/kg/dia, com aviso quando passa de 960 mg/dia; urinária entre 8 e 10 mg/kg/dia de 40 kg até o teto de 480 mg por dose (abaixo de 40 kg a meia ampola não deixa: a linha mostra o valor real)", r.smx.length === 0 && r.nSmx === 1082, r.nSmx + " linhas; " + r.smx.slice(0, 4).join(" || "));
  checa("lote 7, polimixina B de 30 a 300 kg: 12.500 UI/kg por dose arredondada para baixo a 50.000 UI, dia entre 15.000 e 25.000 UI/kg, ataque de 20.000 UI/kg em dose única (para cima, entre 20.000 e 25.000 UI/kg) e número de frascos certo", r.poli.length === 0 && r.nPoli === 541, r.nPoli + " pesos; " + r.poli.slice(0, 4).join(" || "));
  checa("lote 7, receita: os três orais saem em uma parte só, como uso oral, na ordem da lista", r.partes.length === 1 && r.partes[0] === "Receita :: USO ORAL\n\n1) Linezolida 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 12 em 12 horas por 10 dias.\n\n2) Cloridrato de moxifloxacino 400 mg, comprimido\n   Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias.\n\n3) Rifampicina 300 mg, cápsula\n   Tomar 2 cápsulas (600 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses; 8 cápsulas).", JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "polixil b"); await page.waitForTimeout(250);
  let c = await item(page, /^Polimixina B/);
  let t = await c.innerText();
  checa("polimixina B na tela, sem peso: nomes comerciais, pedido de peso e aviso da unidade, sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Polixil B, Poly B, Polycid, Spox (confira forma e concentração)." && /Digite o peso para calcular a dose/.test(t) && /Digite o peso \(30 a 300 kg\) para gerar a linha da conduta/.test(t) && /10\.000 UI = 1 mg de polimixina B/.test(t) && (await c.locator(".pslinha").count()) === 0, t.slice(0, 500));
  await page.fill("#peso", "70"); await page.waitForTimeout(250);
  c = await item(page, /^Polimixina B/);
  checa("polimixina B na tela, 70 kg: linhas de ataque (1.400.000 UI) e de manutenção (850.000 UI) com o volume entre colchetes, botão de conduta e nenhum de receita", /POLIMIXINA B 1\.400\.000 UI \(ATAQUE DE 20\.000 UI\/KG, FORA DA BULA; 3 FR DE 500\.000 UI\) \+ SG 5% \[500 ML\] EV EM 60 MIN, DOSE ÚNICA; MANUTENÇÃO 12 H DEPOIS/.test(await c.innerText()) && /POLIMIXINA B 850\.000 UI \(12\.500 UI\/KG; 2 FR DE 500\.000 UI\) \+ SG 5% \[500 ML\] EV EM 60 MIN, DE 12\/12 H/.test(await c.innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0 && /Não verificado em fonte: volume de diluente por dose/.test(await c.innerText()), (await c.innerText()).slice(0, 600));
  await page.fill("#busca", "bac-sulfitrin"); await page.waitForTimeout(250);
  c = await item(page, /^Sulfametoxazol \+ trimetoprima injetável/);
  t = await c.innerText();
  checa("sulfametoxazol + trimetoprima injetável na tela, 70 kg: aviso da dose em trimetoprima, linha de pneumocistose com aviso de que a dose da diretriz passa do máximo do rótulo e linha urinária", /Dose em mg de trimetoprima: 1 ampola de 5 mL = 80 mg/.test(t) && /22,5 ML \(4,5 AMP; 360 MG DE TRIMETOPRIMA; 15,4 MG\/KG\/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG\/DIA\) \+ SG 5% 575 ML EV EM 60–90 MIN, DE 8\/8 H \(PNEUMOCISTOSE\)/.test(t) && /20 ML \(4 AMP; 320 MG DE TRIMETOPRIMA; 9,1 MG\/KG\/DIA\) \+ SG 5% 500 ML EV EM 60–90 MIN, DE 12\/12 H/.test(t) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Bac-Sulfitrin (confira forma e concentração).", t.slice(0, 900));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("sulfametoxazol + trimetoprima: a linha de pneumocistose entra na conduta da Ficha", /SULFAMETOXAZOL \+ TRIMETOPRIMA 22,5 ML \(4,5 AMP; 360 MG DE TRIMETOPRIMA; 15,4 MG\/KG\/DIA: DOSE DA DIRETRIZ; O RÓTULO AMERICANO LIMITA A 960 MG\/DIA\) \+ SG 5% 575 ML EV EM 60–90 MIN, DE 8\/8 H \(PNEUMOCISTOSE\)/.test(await page.evaluate(() => ficha.cd)), await page.evaluate(() => ficha.cd));
  await page.fill("#busca", "invanz"); await page.waitForTimeout(250);
  c = await item(page, /^Ertapenem/);
  t = await c.innerText();
  checa("ertapenem na tela: achado pela marca, com as duas linhas (IV e IM), ajuste renal e sem botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Invanz (confira forma e concentração)." && /ERTAPENEM 1 G \(1 FR \+ AD 10 ML\) \+ SF 0,9% 50 ML EV EM 30 MIN, 1X\/DIA/.test(t) && /LIDOCAÍNA 1% SEM VASOCONSTRITOR 3,2 ML\) IM PROFUNDA/.test(t) && /500 mg 1 vez ao dia/.test(t) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, t.slice(0, 700));
  await page.fill("#busca", "moxifloxacino"); await page.waitForTimeout(250);
  const nomes = (await page.locator("#rol .it .nm").allInnerTexts()).join(" | ");
  c = await item(page, /^Moxifloxacino injetável/);
  checa("moxifloxacino na busca: comprimido, injetável e colírio; o injetável aparece só com a marca da bolsa (Moxicris), sem as marcas do comprimido", nomes === "Moxifloxacino | Moxifloxacino injetável | Moxifloxacino colírio" && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Moxicris (confira forma e concentração)." && /MOXIFLOXACINO 400 MG \(1 BOLSA DE 250 ML\) EV EM 60 MIN, 1X\/DIA/.test(await c.innerText()), nomes + " / " + (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "adiloz"); await page.waitForTimeout(250);
  c = await item(page, /^Linezolida/);
  checa("linezolida oral na tela: achada pela marca Adiloz, com botão de receita e sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Adiloz (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".pslinha").count()) === 0, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("linezolida oral: a receita sai como uso oral, 1 comprimido de 12 em 12 horas por 10 dias", rx === "USO ORAL\n\n1) Linezolida 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 12 em 12 horas por 10 dias.", JSON.stringify(rx));
  checa("lote 7 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* LOTE8-INICIO: uso domiciliar. 4 itens de adulto (sulfato ferroso, ácido fólico, macrogol 3350 e montelucaste) e 5 de Pediatria
   (eritromicina, penicilina V, Saccharomyces boulardii, sulfato ferroso gotas e macrogol 3350). A fotografia usa fotoLote2 e
   fotoTextosLote3 e confere tests/lote8-esperado.json e tests/lote8-textos.json. */
const LOTE8 = {
  INJ: [], EMERG: [],
  ALTA: ["Sulfato ferroso", "Ácido fólico", "Macrogol 3350", "Montelucaste"],
  PED: { "Eritromicina": [[4, 0], [5, 2], [12, 24], [20, 72], [45, 150], [60, null]],
         "Penicilina V": [[14, 36], [20, 72], [27, 96], [45, 150], [20, null]],
         "Saccharomyces boulardii": [[8, 8], [20, null]],
         "Sulfato ferroso gotas": [[3, 0], [5, 3], [8, 7], [10, 14], [14, 30], [25, 96], [8, null]],
         "Macrogol 3350": [[18, 60], [22, 90], [35, 120], [60, 170], [90, 200], [22, null]] },
};
/* Escrito à mão a partir das bulas e diretrizes lidas em 21/12/2026 (não sai do aplicativo): vale mesmo se a fotografia for
   regravada junto com um erro. Adulto: classe | via | apresentação | faixas de dose | nomes comerciais | RENAME | receita(s). */
const LOTE8_AD = {
  "Sulfato ferroso": ["Urinário e ginecológico", "VO", "Comprimido revestido com 40 mg de ferro elementar; solução oral com 25 mg de ferro por mL (1 gota = 1 mg)",
    "Tratamento, dose única: 80 mg de ferro (2 comprimidos) 1 vez ao dia; se não tolerar, a mesma dose em dias alternados | Tratamento, esquema tradicional: 100 a 200 mg de ferro por dia em 2 ou 3 tomadas: 1 comprimido de 8/8 h (120 mg/dia) | Gestante e puérpera (profilaxia): 40 mg de ferro (1 comprimido) 1 vez ao dia, da confirmação da gravidez até o 3º mês após o parto ou aborto",
    "FURP-Sulfato Ferroso", "consta na RENAME 2024 (componente Básico).",
    "Sulfato ferroso, comprimido revestido com 40 mg de ferro elementar :: 2 comp 1x/dia => Tomar 2 comprimidos por via oral 1 vez ao dia, de preferência com o estômago vazio e com 2 horas de intervalo de outros medicamentos. As fezes ficam escuras. Uso contínuo até a reavaliação com hemograma. | 2 comp em dias alternados => Tomar 2 comprimidos por via oral 1 vez ao dia, em dias alternados (um dia sim, um dia não), de preferência com o estômago vazio e com 2 horas de intervalo de outros medicamentos. As fezes ficam escuras. Uso contínuo até a reavaliação com hemograma. | 1 comp 8/8 h => Tomar 1 comprimido por via oral de 8 em 8 horas, com 2 horas de intervalo de outros medicamentos. As fezes ficam escuras. Uso contínuo até a reavaliação com hemograma. | Gestante ou puérpera: 1 comp 1x/dia => Tomar 1 comprimido por via oral 1 vez ao dia, até o terceiro mês após o parto. As fezes ficam escuras."],
  "Ácido fólico": ["Urinário e ginecológico", "VO", "Comprimido 5 mg | Solução oral 0,2 mg/mL",
    "Gestação de risco habitual: 0,4 mg/dia (2 mL da solução de 0,2 mg/mL), de pelo menos 30 dias antes da concepção até a 12ª semana | Risco de defeito do tubo neural: 5 mg/dia (1 comprimido), no mesmo período | Diálise: 5 mg/dia por 8 a 12 semanas | Com metotrexato: 5 mg 1 vez por semana (ou 2 mg/dia) | Máx.: 15 mg/dia",
    "Endofolin, Folin, Afolic, Neo Fólico", "consta na RENAME 2024 (componente Básico).",
    "Ácido fólico 5 mg, comprimido :: 1 comp 1x/dia => Tomar 1 comprimido por via oral 1 vez ao dia. | 1 comp 1x/semana (metotrexato) => Tomar 1 comprimido por via oral 1 vez por semana, em dia diferente do metotrexato. // Ácido fólico 0,2 mg/mL, solução oral :: 2 mL 1x/dia (0,4 mg) => Tomar 2 mL por via oral 1 vez ao dia, até a 12ª semana de gestação."],
  "Macrogol 3350": ["Gastrointestinal", "VO", "Pó para solução oral com eletrólitos: envelope de 14 g (13,125 g de macrogol 3350)",
    "Constipação: 1 a 2 envelopes de 14 g por dia, cada um dissolvido em cerca de 125 mL de água; o efeito leva 1 a 2 dias | Preparo intestinal: 8 envelopes em 1 litro de água; tomar 250 mL a cada 10 a 15 min até o efluente sair claro ou até completar 4 litros (cerca de 3 a 4 horas)",
    "Muvinlax", "não consta na RENAME 2024.",
    "Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g :: 1 envelope 1x/dia => Dissolver 1 envelope em meio copo de água (125 mL) e tomar por via oral 1 vez ao dia, logo após o preparo. Ajustar a dose até obter fezes pastosas. | 1 envelope 12/12 h => Dissolver 1 envelope em meio copo de água (125 mL) e tomar por via oral de 12 em 12 horas, logo após o preparo. Ajustar a dose até obter fezes pastosas."],
  "Montelucaste": ["Respiratório (alta)", "VO", "Comprimido revestido 10 mg",
    "Dose: 10 mg 1 vez ao dia (na asma, à noite)",
    "Singulair, Montelair, Piemonte", "não consta na RENAME 2024.",
    "Montelucaste de sódio 10 mg, comprimido revestido :: 1 comp à noite => Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
};
/* Pediatria, escrito à mão: classe | via | idade mínima em meses | apresentações | nomes comerciais. */
const LOTE8_PED = {
  "Eritromicina": ["Antibióticos VO", "VO", 1, "Suspensão 250 mg/5 mL (50 mg/mL)", "Rubromicin"],
  "Penicilina V": ["Antibióticos VO", "VO", 60, "Solução 400.000 UI/5 mL (80.000 UI/mL) | Comprimido 500.000 UI (≥ 12 anos)", "Pen-Ve-Oral"],
  "Saccharomyces boulardii": ["Hidratação", "VO", null, "Sachê de pó oral de 200 mg (também de 250 mg); cápsulas de 100, 200 e 250 mg", "Floratil, Repoflor"],
  "Sulfato ferroso gotas": ["Outros", "VO", null, "Tratamento da anemia (3–6 mg/kg/dia) | Profilaxia (até 24 meses)", "FURP-Sulfato Ferroso"],
  "Macrogol 3350": ["Outros", "VO", 84, "Pó para solução oral com eletrólitos: envelope de 14 g (13,125 g de macrogol) ou de 7 g (6,56 g)", "Muvinlax"],
};
/* Cartões e receitas da Pediatria, contas feitas à mão: [item, apresentação, peso, idade em meses, "cartao" ou "receita", texto].
   Eritromicina 30–50 mg/kg/dia em 4 tomadas, teto de 500 mg por tomada, receita a 40 mg/kg/dia (50 mg/mL).
   Penicilina V 25.000–90.000 UI/kg/dia em 3 tomadas, teto de 500.000 UI por tomada, receita a 50.000 UI/kg/dia (80.000 UI/mL).
   Ferro: 1 gota = 1 mg; tratamento 3–6 mg/kg/dia com teto de 60 mg/dia; profilaxia 10–12,5 mg/dia (a termo) e 2–4 ou 1 mg/kg/dia (prematuro).
   Macrogol: 0,4 g/kg/dia em envelopes de 7 g (6,5625 g de macrogol), de 1 a 4; desimpactação 1–1,5 g/kg/dia, teto de 105 g. */
const LOTE8_CONTAS = [
  ["Eritromicina", 0, 12, 24, "cartao", "Dose: 90 – 150 mg | Volume: 1,8 – 3 mL | Frequência: 6/6 h | Total/dia: 360 – 600 mg"],
  ["Eritromicina", 0, 12, 24, "receita", "1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 100 mL no total //    Dar 2,5 mL por via oral de 6 em 6 horas por 10 dias."],
  ["Eritromicina", 0, 5, 2, "receita", "1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 40 mL no total //    Dar 1 mL por via oral de 6 em 6 horas por 10 dias."],
  ["Eritromicina", 0, 60, null, "cartao", "Dose: 450 – 500 mg | Volume: 9 – 10 mL | Frequência: 6/6 h | Total/dia: 1.800 – 2.000 mg"],
  ["Eritromicina", 0, 4, 0, "receita", "1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 32 mL no total //    Dar 0,8 mL por via oral de 6 em 6 horas por 10 dias. //    [ATENÇÃO: abaixo da idade mínima (1 mês)]"],
  ["Penicilina V", 0, 20, 72, "cartao", "Dose: 166.667 – 500.000 UI | Volume: 2,1 – 6,3 mL | Frequência: 8/8 h | Total/dia: 500.000 – 1.500.000 UI"],
  ["Penicilina V", 0, 20, 72, "receita", "1) Fenoximetilpenicilina potássica 80.000 UI/mL, pó para solução oral — 120 mL no total //    Dar 4 mL por via oral de 8 em 8 horas por 10 dias."],
  ["Penicilina V", 0, 14, 36, "receita", "1) Fenoximetilpenicilina potássica 80.000 UI/mL, pó para solução oral — 90 mL no total //    Dar 3 mL por via oral de 8 em 8 horas por 10 dias. //    [ATENÇÃO: abaixo da idade mínima (5 anos)]"],
  ["Penicilina V", 1, 45, 150, "receita", "1) Fenoximetilpenicilina potássica 500.000 UI, comprimido — 30 comprimidos //    Tomar 1 comprimido por via oral de 8 em 8 horas por 10 dias."],
  ["Penicilina V", 1, 27, 96, "receita", "1) Fenoximetilpenicilina potássica 500.000 UI, comprimido — 30 comprimidos //    Tomar 1 comprimido por via oral de 8 em 8 horas por 10 dias. //    [ATENÇÃO: abaixo da idade mínima (12 anos)]"],
  ["Saccharomyces boulardii", 0, 8, 8, "cartao", "Dose: 200 mg (1 sachê) | Frequência: 12/12 h por 5 dias"],
  ["Saccharomyces boulardii", 0, 8, 8, "receita", "1) Saccharomyces boulardii 200 mg, pó oral (sachê) //    Dar o conteúdo de 1 sachê por via oral de 12 em 12 horas por 5 dias, direto na boca ou misturado a pouco líquido ou alimento em temperatura ambiente, meia hora antes da refeição."],
  ["Sulfato ferroso gotas", 0, 8, 7, "cartao", "Dose (3–6 mg/kg/dia): 24 a 48 mg = 24 a 48 gotas por dia | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses"],
  ["Sulfato ferroso gotas", 0, 8, 7, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 24 gotas por via oral 1 vez ao dia, diluídas em água ou suco, de preferência com o estômago vazio, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; hemograma em 30 a 45 dias]"],
  ["Sulfato ferroso gotas", 0, 14, 30, "cartao", "Dose (3–6 mg/kg/dia): 42 a 60 mg = 42 a 60 gotas por dia (teto de 60 mg/dia) | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses"],
  ["Sulfato ferroso gotas", 0, 25, 96, "cartao", "Dose (3–6 mg/kg/dia): 60 mg = 60 gotas por dia (teto de 60 mg/dia) | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses"],
  ["Sulfato ferroso gotas", 0, 25, 96, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 60 gotas (cerca de 2,4 mL) por via oral 1 vez ao dia, diluídas em água ou suco, de preferência com o estômago vazio, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; hemograma em 30 a 45 dias]"],
  ["Sulfato ferroso gotas", 1, 8, 7, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 16 a 32 mg = 16 a 32 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 8, 7, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 10 gotas por via oral 1 vez ao dia, diluídas em água ou suco, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; criança a termo: ciclos aos 6 e aos 12 meses]"],
  ["Sulfato ferroso gotas", 1, 10, 14, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, 12–24 meses (1 mg/kg/dia): 10 mg = 10 gotas por dia"],
  ["Sulfato ferroso gotas", 1, 5, 3, "cartao", "A termo, peso adequado: iniciar aos 6 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 10 a 20 mg = 10 a 20 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 5, 3, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    [a termo: iniciar aos 6 meses; prematuro ou baixo peso: dose por kg, ver o cartão]"],
  ["Sulfato ferroso gotas", 1, 3, 0, "cartao", "Dose: prematuro ou baixo peso: iniciar aos 30 dias de vida; a termo: aos 6 meses"],
  ["Sulfato ferroso gotas", 1, 14, 30, "cartao", "Dose: a profilaxia vai até 24 meses"],
  ["Sulfato ferroso gotas", 1, 14, 30, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    [a profilaxia com ferro vai até 24 meses]"],
  ["Sulfato ferroso gotas", 1, 8, null, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 16 a 32 mg = 16 a 32 gotas por dia, conforme o peso ao nascer | Prematuro ou baixo peso, 12–24 meses (1 mg/kg/dia): 8 mg = 8 gotas por dia"],
  ["Macrogol 3350", 0, 22, 90, "cartao", "Manutenção (0,4 g/kg/dia): 8,8 g/dia ≈ 1 envelope de 7 g | Faixa de ajuste (0,2–0,8 g/kg/dia): 4,4 g a 17,6 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 22 g a 33 g/dia"],
  ["Macrogol 3350", 0, 22, 90, "receita", "1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 7 g //    Dissolver 1 envelope de 7 g em água (cerca de 60 mL para cada envelope) e tomar por via oral 1 vez ao dia, logo após o preparo. Ajustar a dose até obter fezes pastosas todos os dias. [2 envelopes de 7 g = 1 de 14 g]"],
  ["Macrogol 3350", 0, 35, 120, "cartao", "Manutenção (0,4 g/kg/dia): 14 g/dia ≈ 2 envelopes de 7 g (ou 1 de 14 g) | Faixa de ajuste (0,2–0,8 g/kg/dia): 7 g a 26,3 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 35 g a 52,5 g/dia"],
  ["Macrogol 3350", 0, 90, 200, "cartao", "Manutenção (0,4 g/kg/dia): 26,3 g/dia ≈ 4 envelopes de 7 g (ou 2 de 14 g) (teto da bula) | Faixa de ajuste (0,2–0,8 g/kg/dia): 18 g a 26,3 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 90 g a 105 g/dia (teto de 8 envelopes de 14 g/dia)"],
  ["Macrogol 3350", 0, 18, 60, "receita", "1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 7 g //    Dissolver 1 envelope de 7 g em água (cerca de 60 mL para cada envelope) e tomar por via oral 1 vez ao dia, logo após o preparo. Ajustar a dose até obter fezes pastosas todos os dias. [2 envelopes de 7 g = 1 de 14 g] //    [ATENÇÃO: abaixo da idade mínima (7 anos)]"],
  /* Revisão independente do lote 8: casos nos limites, que as mutações mostraram descobertos.
     Penicilina V a 10 kg: 25.000 e 90.000 UI/kg/dia ÷ 3 = 83.333 e 300.000 UI (1,04 e 3,75 mL), sem encostar no teto por tomada. */
  ["Penicilina V", 0, 10, 72, "cartao", "Dose: 83.333 – 300.000 UI | Volume: 1 – 3,8 mL | Frequência: 8/8 h | Total/dia: 250.000 – 900.000 UI"],
  /* Ferro a 7,4 kg: 3 × 7,4 = 22,2 e 6 × 7,4 = 44,4 (arredonda para baixo: pega troca de round por ceil, que os pesos de 0,5 em 0,5 kg não pegam). */
  ["Sulfato ferroso gotas", 0, 7.4, 7, "cartao", "Dose (3–6 mg/kg/dia): 22 a 44 mg = 22 a 44 gotas por dia | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses"],
  ["Sulfato ferroso gotas", 0, 7.4, 7, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 22 gotas por via oral 1 vez ao dia, diluídas em água ou suco, de preferência com o estômago vazio, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; hemograma em 30 a 45 dias]"],
  /* Profilaxia nos limites de idade: 1, 5, 6, 11, 12, 23 e 24 meses. */
  ["Sulfato ferroso gotas", 1, 5, 1, "cartao", "A termo, peso adequado: iniciar aos 6 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 10 a 20 mg = 10 a 20 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 6, 5, "cartao", "A termo, peso adequado: iniciar aos 6 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 12 a 24 mg = 12 a 24 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 6, 5, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    [a termo: iniciar aos 6 meses; prematuro ou baixo peso: dose por kg, ver o cartão]"],
  ["Sulfato ferroso gotas", 1, 7, 6, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 14 a 28 mg = 14 a 28 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 7, 6, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 10 gotas por via oral 1 vez ao dia, diluídas em água ou suco, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; criança a termo: ciclos aos 6 e aos 12 meses]"],
  ["Sulfato ferroso gotas", 1, 9, 11, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): 18 a 36 mg = 18 a 36 gotas por dia, conforme o peso ao nascer"],
  ["Sulfato ferroso gotas", 1, 9, 12, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, 12–24 meses (1 mg/kg/dia): 9 mg = 9 gotas por dia"],
  ["Sulfato ferroso gotas", 1, 12, 23, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, 12–24 meses (1 mg/kg/dia): 12 mg = 12 gotas por dia"],
  ["Sulfato ferroso gotas", 1, 12, 23, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 10 gotas por via oral 1 vez ao dia, diluídas em água ou suco, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; criança a termo: ciclos aos 6 e aos 12 meses]"],
  ["Sulfato ferroso gotas", 1, 12, 24, "cartao", "Dose: a profilaxia vai até 24 meses"],
  ["Sulfato ferroso gotas", 1, 12, 24, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    [a profilaxia com ferro vai até 24 meses]"],
  /* 2ª revisão independente: limites que as mutações das correções mostraram descobertos.
     Macrogol sem idade a 90 kg: vale o teto menor (78,75 g → "78,8 g"), nunca o de 105 g. Aos 60 kg (1–1,5 g/kg = 60 a 90 g): 78,75 g até 11 anos e 11 meses (143 m), 105 g aos 12 anos (144 m). */
  ["Macrogol 3350", 0, 90, null, "cartao", "Manutenção (0,4 g/kg/dia): 26,3 g/dia ≈ 4 envelopes de 7 g (ou 2 de 14 g) (teto da bula) | Faixa de ajuste (0,2–0,8 g/kg/dia): 18 g a 26,3 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 78,8 g/dia (teto de 12 envelopes de 7 g/dia antes dos 12 anos)"],
  ["Macrogol 3350", 0, 60, 143, "cartao", "Manutenção (0,4 g/kg/dia): 24 g/dia ≈ 4 envelopes de 7 g (ou 2 de 14 g) | Faixa de ajuste (0,2–0,8 g/kg/dia): 12 g a 26,3 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 60 g a 78,8 g/dia (teto de 12 envelopes de 7 g/dia antes dos 12 anos)"],
  ["Macrogol 3350", 0, 60, 144, "cartao", "Manutenção (0,4 g/kg/dia): 24 g/dia ≈ 4 envelopes de 7 g (ou 2 de 14 g) | Faixa de ajuste (0,2–0,8 g/kg/dia): 12 g a 26,3 g/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g/dia | Desimpactação (1–1,5 g/kg/dia, no máximo 6 dias): 60 g a 90 g/dia"],
  /* Ferro em gotas no adolescente (45 kg: 3 × 45 = 135 → teto de 60 mg = 60 gotas = 2,4 mL): a linha e o colchete da dose de adulto aparecem aos 144 meses e não aos 143. */
  ["Sulfato ferroso gotas", 0, 45, 144, "cartao", "Dose (3–6 mg/kg/dia): 60 mg = 60 gotas por dia (teto de 60 mg/dia) | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses | A partir de 12 anos: usar a dose de adulto (comprimido de 40 mg de ferro): ver Sulfato ferroso no modo Adulto"],
  ["Sulfato ferroso gotas", 0, 45, 144, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 60 gotas (cerca de 2,4 mL) por via oral 1 vez ao dia, diluídas em água ou suco, de preferência com o estômago vazio, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; hemograma em 30 a 45 dias] [a partir de 12 anos: preferir a dose de adulto, em comprimido]"],
  ["Sulfato ferroso gotas", 0, 45, 143, "cartao", "Dose (3–6 mg/kg/dia): 60 mg = 60 gotas por dia (teto de 60 mg/dia) | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses"],
  ["Sulfato ferroso gotas", 0, 45, 143, "receita", "1) Sulfato ferroso 125 mg/mL (25 mg/mL de ferro elementar), solução oral (gotas) //    Dar 60 gotas (cerca de 2,4 mL) por via oral 1 vez ao dia, diluídas em água ou suco, de preferência com o estômago vazio, por 3 meses. [conferir no frasco: 1 gota = 1 mg de ferro; hemograma em 30 a 45 dias]"],
  /* Profilaxia sem idade a 20 kg: nenhuma das duas linhas do prematuro mostra dose por kg (seriam 40 a 80 e 20 gotas). */
  ["Sulfato ferroso gotas", 1, 20, null, "cartao", "A termo, peso adequado: 10 a 12,5 mg/dia = 10 a 12 gotas, 1x/dia, em ciclos de 3 meses aos 6 e aos 12 meses | Prematuro ou baixo peso, até 12 meses (2–4 mg/kg/dia): sem idade informada e peso acima do esperado até 24 meses: informe a idade | Prematuro ou baixo peso, 12–24 meses (1 mg/kg/dia): sem idade informada e peso acima do esperado até 24 meses: informe a idade"],
  /* Penicilina V em comprimido a 16 kg: o teto de bula é 90.000 × 16 ÷ 3 = 480.000 UI por tomada; 1 comprimido (500.000 UI = 93.750 UI/kg/dia) passa e não é oferecido (semFolga). */
  ["Penicilina V", 1, 16, 156, "cartao", "Dose: 133.333 – 480.000 UI | Unidades: não se ajusta a este peso — usar forma líquida | Frequência: 8/8 h | Total/dia: 400.000 – 1.440.000 UI"],
  ["Penicilina V", 1, 16, 156, "receita", "1) Fenoximetilpenicilina potássica 500.000 UI, comprimido //    [esta apresentação não se ajusta a 16 kg — escolher forma líquida]"],
];
/* Durações que não são a primeira da lista (12 kg: 2,5 mL de 6/6 h; 2,5 × 4 × 14 = 140 mL e 2,5 × 4 × 7 = 70 mL): [item, índice da duração, peso, idade, receita]. */
const LOTE8_DURS = [
  ["Eritromicina", 1, 12, 24, "1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 140 mL no total //    Dar 2,5 mL por via oral de 6 em 6 horas por 14 dias."],
  ["Eritromicina", 2, 12, 24, "1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 70 mL no total //    Dar 2,5 mL por via oral de 6 em 6 horas por 7 dias."],
];
/* Indicação dos 4 itens de adulto, inteira, escrita à mão. */
const LOTE8_IND = {
  "Sulfato ferroso": "Anemia ferropriva e deficiência de ferro; profilaxia na gestação e no pós-parto.",
  "Ácido fólico": "Prevenção de defeitos do tubo neural (antes da concepção e no início da gestação); suplementação na diálise e no uso de metotrexato.",
  "Macrogol 3350": "Constipação intestinal funcional; preparo intestinal para exames e cirurgias.",
  "Montelucaste": "Asma (manutenção, como alternativa ou complemento ao corticoide inalatório) e rinite alérgica, a partir de 15 anos.",
};
/* Trechos a mais de apresentação, fonte e não verificado que a lista LOTE8_NV (um trecho por campo) deixa passar: [item, campo, trecho]. */
const LOTE8_MAIS = [
  ["P:Sulfato ferroso gotas", "apres", "Solução oral com 25 mg de ferro elementar por mL (125 mg/mL de sulfato ferroso; 1 gota = 1 mg de ferro)"],
  ["P:Sulfato ferroso gotas", "nv", "teto de 60 mg/dia lido em memento da SES-SP e no PCDT de 2014 por transcrição automática do PDF, sem conferência visual"],
  ["Sulfato ferroso", "nv", "dose única diária de 80 mg é leitura da recomendação internacional, que não fixa os mg"],
  ["Montelucaste", "fonte", "bulas Singulair (Organon) e Montelair"],
  ["P:Eritromicina", "fonte", "RENAME 2024 (estolato, suspensão de 50 mg/mL)"],
  ["P:Penicilina V", "nv", "(meio da faixa de bula)"],
  ["P:Saccharomyces boulardii", "nv", "uso em prematuros"],
  ["P:Macrogol 3350", "nv", "sem idade informada, a desimpactação usa o teto de menores de 12 anos"],
  ["P:Macrogol 3350", "fonte", "bulas europeias Movicol e Movicol Paediatric Plain (SmPC)"],
  ["P:Eritromicina", "nv", "A receita usa 40 mg/kg/dia, acima da tabela por peso da bula para a faringoamigdalite"],
  ["Ácido fólico", "nv", "na tabela de preços da Anvisa só aparece em embalagem hospitalar"],
];
/* Trechos dos cuidados que não podem sumir nem mudar de número ("P:" = item da Pediatria). */
const LOTE8_OBS = {
  "Sulfato ferroso": ["As doses são em ferro elementar", "Não partir nem mastigar o comprimido", "Separar 2 horas de outros medicamentos", "antiácidos e omeprazol reduzem a absorção", "tetraciclinas e ciprofloxacino", "Associar vitamina C não é recomendado de rotina", "cerca de 2 g/dL em 4 semanas", "pelo menos 3 meses depois de normalizar", "Contraindicado na hemocromatose", "A intoxicação em crianças pode ser fatal", "Tratar a causa da perda de ferro", "menos de 1 g/dL com boa adesão pede investigação", "junto de alimento (absorve menos)", "náusea, constipação e diarreia são comuns e melhoram com dose única ou em dias alternados", "o ferro reduz a de tetraciclinas e ciprofloxacino e atrapalha a ação da levotiroxina"],
  "Ácido fólico": ["uso de ácido valproico ou carbamazepina", "Contraindicado na anemia perniciosa", "mascara a falta de vitamina B12", "dosar a B12 antes", "história pessoal, de gestação anterior ou familiar", "Cautela em tumores dependentes de folato", "Engolir o comprimido inteiro", "uso de ácido valproico ou carbamazepina, diabetes antes da gestação e doenças que reduzem a absorção do folato"],
  "Macrogol 3350": ["Tomar logo depois de dissolver", "Contraindicado na obstrução ou perfuração do trato digestivo, na doença inflamatória intestinal grave em atividade, na colite tóxica e na dor abdominal sem causa definida", "Cada envelope tem 0,19 g de sódio", "retém água nas fezes e não irrita o intestino", "Em excesso causa diarreia, que cede ao suspender"],
  "Montelucaste": ["menos eficaz que o corticoide inalatório diário", "não serve para a crise (GINA 2026)", "ideias e atos suicidas", "orientar a suspender e procurar o médico", "De 6 a 14 anos a dose é de 5 mg", "sobretudo para prevenir exacerbações", "agitação, agressividade, pesadelos, insônia, depressão, ideias e atos suicidas", "Pode ser tomado com ou sem alimento"],
  "P:Eritromicina": ["30–50 mg/kg/dia em doses divididas", "20–50 mg/kg/dia por no mínimo 10 dias", "é a 3ª escolha, depois de azitromicina e claritromicina, com 40 mg/kg/dia em 4 tomadas, por 14 dias de 1 a 5 meses e por 7 a 14 dias a partir de 6 meses, máx. 2 g/dia", "Evitar em menores de 1 mês (risco de estenose hipertrófica do piloro; a bula pede cuidado nos 3 primeiros meses)", "a nota do Ministério ainda a lista como 3ª escolha nessa idade (40 mg/kg/dia por 14 dias)", "até 10 kg, 250 mg; 11–18 kg, 375 mg; 19–25 kg, 500 mg; 26–36 kg, 750 mg; acima de 36 kg, 1.000 mg", "aumenta o efeito dos anticoagulantes orais; não associar a ergotamina", "na doença hepática (hepatite colestática com o estolato)", "Prolonga o intervalo QT", "teofilina, carbamazepina, ciclosporina, sinvastatina e digoxina", "Estolato de eritromicina. Bula:", "a bula pede cuidado nos 3 primeiros meses", "Agitar antes de usar; pode ser dada com ou sem alimento"],
  "P:Penicilina V": ["25.000–90.000 UI/kg/dia em 3 a 6 tomadas", "40.000 UI/kg/dia em 2 tomadas por 10 dias", "200.000–500.000 UI a cada 6 ou 8 horas, por 10 dias", "200.000–500.000 UI de 12/12 h, sem interrupção", "contraindica a solução em menores de 5 anos e o comprimido em menores de 12 anos", "dura 7 dias em temperatura ambiente", "Não serve para infecção grave", "por 10 dias na faringoamigdalite, na escarlatina e na erisipela", "Absorve melhor com o estômago vazio", "o frasco tem 60 mL: para 10 dias, preparar um frasco de cada vez e desprezar a sobra após 7 dias", "a bula também veta o uso na alergia a cefalosporinas", "anticoncepcional oral, metotrexato e probenecida"],
  "P:Saccharomyces boulardii": ["não substitui a reidratação nem o zinco", "250–750 mg/dia por 5 a 7 dias, com recomendação fraca e evidência de baixa certeza", "1 sachê de 200 mg 2 vezes ao dia", "Não usar em criança com cateter venoso central, imunocomprometida ou gravemente doente (fungemia)", "acima de 60 °C", "Probiótico, adjuvante na diarreia aguda", "em geral 2 a 3 dias bastam", "Dar em jejum ou meia hora antes da refeição", "nem gelado", "Antifúngicos tomados junto reduzem o efeito"],
  "P:Sulfato ferroso gotas": ["3 a 6 mg/kg/dia, em dose única ou fracionada, por 3 a 6 meses", "hemograma em 30 a 45 dias (a hemoglobina deve subir 1 g/dL ou mais)", "limita a 60 mg/dia na criança", "10 a 12,5 mg/dia em dois ciclos de 3 meses, iniciados aos 6 e aos 12 meses, com 3 meses de pausa entre eles", "2 mg/kg/dia (peso ao nascer de 1.500 a 2.500 g), 3 mg/kg/dia (1.000 a 1.500 g) ou 4 mg/kg/dia (menos de 1.000 g) do 30º dia até 12 meses, e 1 mg/kg/dia dos 12 aos 24 meses", "mancha os dentes", "Separar 2 horas de outros medicamentos", "A intoxicação por ferro pode ser fatal", "calcular pelo ferro elementar", "acima de 20 kg o teto deixa a dose abaixo de 3 mg/kg/dia; a partir de 12 anos, usar a dose de adulto (comprimido de 40 mg de ferro, ver o modo Adulto)", "quem recebe leite de vaca pode precisar começar aos 4 meses", "Diluir em água ou suco e dar com canudo ou colher no fundo da boca", "absorve melhor com o estômago vazio, mas pode ser dado com alimento se houver náusea", "Fezes escuras são esperadas"],
  "P:Macrogol 3350": ["vale a partir de 7 anos e traz 1 a 2 envelopes de 14 g por dia", "a desimpactação está fora da bula", "Dissolver cada envelope de 14 g em 125 mL de água", "o efeito leva 1 a 2 dias", "Contraindicado na obstrução ou perfuração intestinal, na doença inflamatória intestinal grave em atividade, na colite tóxica e na dor abdominal sem causa definida", "a diretriz usa 1–1,5 g/kg/dia por no máximo 6 dias; parar assim que desimpactar", "de 5 a 11 anos, 4, 6, 8, 10 e 12 envelopes de 7 g em dias seguidos (teto de 12 = 78,75 g de macrogol), divididos ao longo de 12 horas, podendo ir até o 7º dia", "a partir de 12 anos, 8 envelopes de 14 g por dia, tomados em 6 horas, em geral por até 3 dias", "A bula pediátrica (5 a 11 anos) não recomenda a desimpactação na criança com doença cardíaca ou renal", "no cardiopata, não passar de 2 envelopes de 14 g por hora", "diretriz ESPGHAN/NASPGHAN de 2014, citada em revisão de 2023", "Os tetos por dia vêm das bulas europeias, que têm esquema próprio", "(o de 7 g em cerca de 60 mL) e tomar na hora", "Ajustar a dose até obter fezes pastosas todos os dias"],
};
/* O que cada item declara como não verificado e a fonte principal (trechos). */
const LOTE8_NV = {
  "Sulfato ferroso": ["a dose de 120 mg/dia foi lida no memento da SES-SP", "HemaSphere 2024 (doi:10.1002/hem3.108)"],
  "Ácido fólico": ["Dose na anemia megaloblástica por falta de folato", "Caderno dos Programas Nacionais de Suplementação de Micronutrientes (2022)"],
  "Macrogol 3350": ["", "bula Muvinlax (Libbs"],
  "Montelucaste": ["", "GINA 2026"],
  "P:Eritromicina": ["Teto de 500 mg por tomada", "Nota Técnica Conjunta nº 165/2025-DPNI/SVSA"],
  "P:Penicilina V": ["Dose de 50.000 UI/kg/dia usada na receita", "Bula Pen-Ve-Oral (Eurofarma"],
  "P:Saccharomyces boulardii": ["lido em revisão que o cita", "doi:10.5223/pghn.2024.27.1.1"],
  "P:Sulfato ferroso gotas": ["a conta usa 25 gotas/mL, da bula FURP: conferir no frasco", "anemia ferropriva em lactentes (2026)"],
  "P:Macrogol 3350": ["Bula do envelope de 7 g", "Paediatr Drugs 2023;25:343"],
};

async function testeLote8(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 21/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote8-esperado.json", await page.evaluate(fotoLote2, LOTE8), 140, "lote 8: classe, via, RENAME, apresentações, doses, cartões e receitas dos 9 itens batem com o conteúdo revisado");
  compara("lote8-textos.json", await page.evaluate(fotoTextosLote3, LOTE8), 70, "lote 8: indicação, cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, AD, PEDX, CONTAS, OBS, NV, DURS, IND, MAIS]) => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0], PED = Object.keys(L.PED);
    sai.faltam = L.ALTA.filter(n => ADULTO.filter(x => x.nome === n).length !== 1).concat(PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1).map(n => "ped: " + n));
    if (sai.faltam.length) return sai;
    const item = k => k.indexOf("P:") === 0 ? ped(k.slice(2)) : adu(k);
    /* 2) Conteúdo escrito à mão */
    const rxAd = m0 => (m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]).map(x => x ? x.nome + " :: " + x.opc.map(o => o[0] + " => " + o[1]).join(" | ") : "sem receita").join(" // ");
    sai.ad = [];
    L.ALTA.forEach(n => { const m0 = adu(n), e = AD[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, m0.fx.map(x => x.join(": ")).join(" | "), marcasDe(m0).join(", "), m0.sus, rxAd(m0)];
      ["classe", "via", "apresentação", "faixa de dose", "nomes comerciais", "RENAME", "receita"].forEach((c, k) => { if (v[k] !== e[k]) sai.ad.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nAd = Object.keys(AD).length;
    sai.ped = [];
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.idadeMin == null ? null : m0.idadeMin, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", ")];
      ["classe", "via", "idade mínima", "apresentação", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nPed = Object.keys(PEDX).length;
    const cartao = (n, k, w, i) => { apSel[n] = k; const t = calcular(efetivo(ped(n)), w, i).linhas.map(l => l.join(": ")).join(" | "); apSel[n] = 0; return t; };
    const receita = (n, k, w, i) => { apSel[n] = k; selecionados[n] = true; const t = receitaCatalogo(n,w,i).split("\n").slice(2).join(" // "); delete selecionados[n]; apSel[n] = 0; return t; };
    sai.contas = CONTAS.filter(c => (c[4] === "cartao" ? cartao : receita)(c[0], c[1], c[2], c[3]) !== c[5]).map(c => c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m (" + c[4] + "): veio «" + (c[4] === "cartao" ? cartao : receita)(c[0], c[1], c[2], c[3]) + "»");
    sai.nContas = CONTAS.length;
    /* Revisão independente: durações que não são a primeira, indicação inteira, trechos a mais e as duas funções do lote nos extremos. */
    sai.durs = DURS.filter(d => { durSel[d[0]] = d[1]; const t = receita(d[0], 0, d[2], d[3]); durSel[d[0]] = 0; return t !== d[4]; }).map(d => d[0] + ", duração " + d[1]);
    sai.ind = Object.keys(IND).filter(n => adu(n).ind !== IND[n]);
    sai.mais = MAIS.filter(x => (item(x[0])[x[1]] || "").indexOf(x[2]) < 0).map(x => x[0] + " (" + x[1] + "): falta «" + x[2] + "»");
    /* 1 gota no singular e piso de 1 gota; envelopes de 7 g: 0,4 g/kg ÷ 6,5625 g muda de 1 para 2 em 24,6 kg, de 2 para 3 em 41,0 kg e de 3 para 4 em 57,4 kg, nunca 0 nem 5 */
    sai.fun = [ferroGt(1), ferroGt(0.4), ferroGt(1, 2), ferroGt(1.4, 1.4)].join(" ; ") + " ; " + [3, 8, 8.5, 24.5, 25, 41, 41.5, 57, 57.5, 150].map(w => macrogolEnv(w)).join("");
    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(k => OBS[k].forEach(t => { sai.nObs++; if ((item(k).obs || "").indexOf(t) < 0) sai.obs.push(k + ": falta «" + t + "»"); }));
    sai.semObs = L.ALTA.concat(PED.map(n => "P:" + n)).filter(k => !OBS[k]);
    sai.nv = Object.keys(NV).filter(k => { const m0 = item(k); return (NV[k][0] ? (m0.nv || "").indexOf(NV[k][0]) < 0 : !!m0.nv) || (m0.fonte || "").indexOf(NV[k][1]) < 0; });
    sai.nNv = Object.keys(NV).length;
    /* 3) Contas refeitas aqui, sem usar as funções do aplicativo */
    const num = s => parseFloat(s.replace(/\./g, "").replace(",", "."));
    sai.ferro = []; sai.nFerro = 0;
    for (let w = 2; w <= 60; w += 0.5) { sai.nFerro++;
      const c = cartao("Sulfato ferroso gotas", 0, w, null), rc = receita("Sulfato ferroso gotas", 0, w, null);
      const a = Math.round(Math.min(3 * w, 60)), b = Math.round(Math.min(6 * w, 60));
      const esp = "Dose (3–6 mg/kg/dia): " + (a === b ? a + " mg = " + a + " gotas" : a + " a " + b + " mg = " + a + " a " + b + " gotas") + " por dia" + (6 * w > 60 ? " (teto de 60 mg/dia)" : "") + " | Frequência: 1x/dia (ou em 2 tomadas), por 3 a 6 meses";
      const m = /Dar (\d+) gotas(?: \(cerca de ([\d,]+) mL\))? por via oral 1 vez ao dia/.exec(rc), g = m ? +m[1] : -1;
      /* a partir de 25 gotas a receita traz também o volume (25 gotas = 1 mL) */
      if (m && (g >= 25 ? !m[2] || Math.abs(num(m[2]) - g / 25) > 0.05 + 1e-9 : !!m[2])) sai.ferro.push(w + " kg: volume «" + m[2] + "» para " + g + " gotas");
      if (c !== esp) sai.ferro.push(w + " kg: cartão «" + c + "»");
      if (g !== a || g > 60 || g / w > 6 + 1e-9 || (3 * w <= 60 && g / w < 2.7)) sai.ferro.push(w + " kg: receita com " + g + " gotas");
      /* com idade, a dose por kg vale no peso atual, qualquer que seja; sem idade e acima de 15 kg, o cartão pede a idade */
      const pi = cartao("Sulfato ferroso gotas", 1, w, 8), mi = /\(2–4 mg\/kg\/dia\): (\d+) a (\d+) mg = (\d+) a (\d+) gotas/.exec(pi);
      if (!mi || +mi[1] !== Math.max(1, Math.round(2 * w)) || +mi[2] !== Math.round(4 * w) || mi[1] !== mi[3] || mi[2] !== mi[4]) sai.ferro.push(w + " kg aos 8 meses: profilaxia do prematuro «" + pi + "»");
      const p = cartao("Sulfato ferroso gotas", 1, w, null), mp = /\(2–4 mg\/kg\/dia\): (\d+) a (\d+) mg = (\d+) a (\d+) gotas/.exec(p);
      if (w > 15 ? mp || !/\(2–4 mg\/kg\/dia\): sem idade informada e peso acima do esperado até 24 meses: informe a idade \| Prematuro ou baixo peso, 12–24 meses \(1 mg\/kg\/dia\): sem idade informada e peso acima do esperado até 24 meses: informe a idade$/.test(p)
                 : !mp || +mp[1] !== Math.max(1, Math.round(2 * w)) || +mp[2] !== Math.round(4 * w) || mp[1] !== mp[3] || mp[2] !== mp[4]) sai.ferro.push(w + " kg: profilaxia do prematuro «" + p + "»");
      if (!/^A termo, peso adequado: 10 a 12,5 mg\/dia = 10 a 12 gotas, 1x\/dia/.test(p)) sai.ferro.push(w + " kg: profilaxia a termo «" + p + "»");
    }
    sai.macro = []; sai.nMacro = 0;
    for (let w = 3; w <= 150; w += 0.5) [120, 156].forEach(id => { sai.nMacro++;
      const c = cartao("Macrogol 3350", 0, w, id), rc = receita("Macrogol 3350", 0, w, id), td = id >= 144 ? 105 : 78.75;
      const m = /^Manutenção \(0,4 g\/kg\/dia\): ([\d,]+) g\/dia(?: ≈ (\d) envelopes? de 7 g(?: \(ou (\d) de 14 g\))?|(: menos de 1 envelope de 7 g \(peso baixo para esta apresentação\)))( \(teto da bula\))? \| Faixa de ajuste \(0,2–0,8 g\/kg\/dia\): ([\d,]+) g(?: a ([\d,]+) g)?\/dia, em 1 ou 2 tomadas; bula: até 2 envelopes de 14 g\/dia \| Desimpactação \(1–1,5 g\/kg\/dia, no máximo 6 dias\): ([\d,]+) g(?: a ([\d,]+) g)?\/dia( \(teto de 8 envelopes de 14 g\/dia\)| \(teto de 12 envelopes de 7 g\/dia antes dos 12 anos\))?$/.exec(c);
      if (!m) { sai.macro.push(w + " kg: fora do formato «" + c + "»"); return; }
      const man = num(m[1]), n = m[2] ? +m[2] : 0, lo = num(m[6]), hi = m[7] ? num(m[7]) : lo, d1 = num(m[8]), d2 = m[9] ? num(m[9]) : d1, perto = (x, y) => Math.abs(x - y) <= (y >= 100 ? 0.5 : 0.05) + 1e-9;   /* a tela mostra uma casa decimal até 100 g e inteiros acima */
      if (!perto(man, Math.min(0.4 * w, 26.25)) || !perto(lo, Math.min(0.2 * w, 26.25)) || !perto(hi, Math.min(0.8 * w, 26.25))) sai.macro.push(w + " kg: gramas de manutenção " + man + " / " + lo + " / " + hi);
      /* desimpactação: 78,75 g (12 envelopes de 7 g) antes dos 12 anos e 105 g (8 de 14 g) depois, cada um com o seu aviso */
      const aviso = 1.5 * w > td ? (id >= 144 ? " (teto de 8 envelopes de 14 g/dia)" : " (teto de 12 envelopes de 7 g/dia antes dos 12 anos)") : undefined;
      if (!perto(d1, Math.min(w, td)) || !perto(d2, Math.min(1.5 * w, td)) || m[10] !== aviso || d2 > td + 0.5) sai.macro.push(w + " kg, " + id + " m: desimpactação " + d1 + " a " + d2 + " " + m[10]);
      if ((m[7] != null && m[6] === m[7]) || (m[9] != null && m[8] === m[9])) sai.macro.push(w + " kg: faixa com os dois extremos iguais");
      /* abaixo de 8,2 kg um envelope de 7 g (6,5625 g) passa de 0,8 g/kg/dia: o cartão não propõe envelope e a receita vira aviso */
      if (6.5625 / w > 0.8) { if (n !== 0 || !m[4] || !/^1\) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 7 g \/\/    \[peso baixo para o envelope de 7 g: até 8,2 kg, 1 envelope passa de 0,8 g\/kg\/dia\]/.test(rc) || /Dissolver/.test(rc)) sai.macro.push(w + " kg: peso baixo sem aviso «" + rc.slice(0, 140) + "»"); return; }
      if (n < 1 || n > 4 || m[4] || (n % 2 === 0 ? +m[3] !== n / 2 : m[3] != null) || !!m[5] !== (0.4 * w > 26.25)) sai.macro.push(w + " kg: " + n + " envelope(s)");
      /* o número de envelopes é o mais próximo de 0,4 g/kg/dia e nunca passa de 0,8 g/kg/dia; fica acima de 0,2 enquanto 4 envelopes alcançam isso */
      const gk = n * 6.5625 / w;
      if ((n > 1 && Math.abs(n * 6.5625 - Math.min(0.4 * w, 26.25)) > 6.5625 / 2 + 1e-9) || gk > 0.8 + 1e-9 || (w <= 131 && gk < 0.2 - 1e-9)) sai.macro.push(w + " kg: " + n + " envelope(s) = " + gk.toFixed(2) + " g/kg/dia");
      const mr = /^1\) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 7 g \/\/    Dissolver (\d) envelopes? de 7 g em água/.exec(rc);
      if (!mr || +mr[1] !== n) sai.macro.push(w + " kg: receita «" + rc.slice(0, 120) + "»");
    });
    sai.atb = []; sai.nAtb = 0;
    for (let w = 3; w <= 80; w += 0.5) {
      [["Eritromicina", 50, 4, 30, 50, 500, /Dar ([\d,]+) mL por via oral de 6 em 6 horas por 10 dias\./], ["Penicilina V", 80000, 3, 25000, 90000, 500000, /Dar ([\d,]+) mL por via oral de 8 em 8 horas por 10 dias\./]].forEach(c => { sai.nAtb++;
        const m = c[6].exec(receita(c[0], 0, w, 100)), v = m ? num(m[1]) : -1, dose = v * c[1], dia = dose * c[2] / w;
        /* a seringa arredonda a 0,1 mL abaixo de 2 mL e a 0,5 mL acima: tolera 10% fora da faixa por kg, nunca acima do teto por tomada */
        if (!m || dose > c[5] + 1e-6 || dia > c[4] * 1.1 || (dose < c[5] * 0.95 && dia < c[3] * 0.9)) sai.atb.push(c[0] + " a " + w + " kg: " + v + " mL = " + Math.round(dia) + " por kg por dia");
      });
    }
    /* 4) Estrutura */
    sai.emerg = L.ALTA.filter(n => ehEmerg(adu(n).cat));
    sai.comLinha = L.ALTA.filter(n => temPS(adu(n)));
    sai.semRx = L.ALTA.filter(n => { const m0 = adu(n); return !(m0.aps ? m0.aps.every(a => a.rx && a.rx.nome && a.rx.opc.length) : m0.rx && m0.rx.nome && m0.rx.opc.length); })
      .concat(PED.filter(n => { const m0 = ped(n); return !(m0.aps ? m0.aps.every((a, k) => efetivo(m0, k).rx && efetivo(m0, k).rx.nome) : m0.rx && m0.rx.nome); }).map(n => "ped: " + n));
    sai.usoFora = L.ALTA.filter(n => { const m0 = adu(n); return (m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]).some(x => (x.uso || "ORAL") !== "ORAL" || x.ctrl); });
    sai.vazios = L.ALTA.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && m0.fx && m0.fx.length); }).concat(PED.filter(n => !(ped(n).obs && ped(n).fonte)).map(n => "ped: " + n));
    sai.pedePeso = L.ALTA.filter(n => precisaPeso(adu(n)) || adu(n).kg);
    const OK_AD = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "obs", "rx", "aps", "chave"], OK_RX = ["nome", "opc"];
    sai.camposFora = [];
    L.ALTA.forEach(n => { const m0 = adu(n); Object.keys(m0).forEach(k => { if (OK_AD.indexOf(k) < 0) sai.camposFora.push(n + ": " + k); });
      (m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]).forEach(x => Object.keys(x).forEach(k => { if (OK_RX.indexOf(k) < 0) sai.camposFora.push(n + " (receita): " + k); }));
      (m0.aps || []).forEach(a => Object.keys(a).forEach(k => { if (["rot", "rx"].indexOf(k) < 0) sai.camposFora.push(n + " (apresentação): " + k); })); });
    const antes = (lista, m0) => lista[lista.indexOf(m0) - 1].nome, depois = (lista, m0) => lista[lista.indexOf(m0) + 1].nome;
    sai.ordem = [antes(ADULTO, adu("Sulfato ferroso")), depois(ADULTO, adu("Sulfato ferroso")), antes(ADULTO, adu("Macrogol 3350")), depois(ADULTO, adu("Macrogol 3350")), antes(ADULTO, adu("Montelucaste")),
      antes(MEDS, ped("Eritromicina")), depois(MEDS, ped("Eritromicina")), antes(MEDS, ped("Saccharomyces boulardii")), antes(MEDS, ped("Sulfato ferroso gotas")), depois(MEDS, ped("Sulfato ferroso gotas"))].join(" | ");
    sai.n = MEDS.length + "/" + TOPICOS.length + "/" + ADULTO.length;
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length + "/" + MEDS.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !ADULTO.some(m => m.nome === k) && !MEDS.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    const acha = q => ADULTO.filter(m0 => casaBusca(q, m0.nome, textoItem(m0), marcasDe(m0).join(" "))).map(m0 => m0.nome).join("; ");
    sai.busca = ["muvinlax", "endofolin", "furp-sulfato ferroso", "singulair", "anemia ferropriva", "constipação"].map(q => q + " = " + acha(q)).join(" | ");
    /* 5) Receita real do adulto com os quatro itens */
    const SEL = L.ALTA.map(n => chave(adu(n)) + (adu(n).aps ? "|1" : ""));   /* ácido fólico pela solução oral (apresentação 1) */
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, [LOTE8, LOTE8_AD, LOTE8_PED, LOTE8_CONTAS, LOTE8_OBS, LOTE8_NV, LOTE8_DURS, LOTE8_IND, LOTE8_MAIS]);
  checa("lote 8: os 9 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 8, adulto: classe, via, apresentação, faixas de dose, nomes comerciais, RENAME e receitas iguais ao que foi escrito à mão a partir das fontes", r.ad.length === 0 && r.nAd === 4, r.ad.slice(0, 4).join(" || "));
  checa("lote 8, Pediatria: classe, via, idade mínima, apresentações e nomes comerciais iguais ao escrito à mão", r.ped.length === 0 && r.nPed === 5, r.ped.slice(0, 4).join(" || "));
  checa("lote 8, Pediatria: cartões e receitas iguais às contas feitas à mão (55 casos)", r.contas.length === 0 && r.nContas === 55, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 8: doses de bula e de diretriz, contraindicações e modo de usar seguem nos cuidados dos 9 itens", r.obs.length === 0 && r.nObs === 99 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 8, eritromicina: as durações de 14 e de 7 dias mudam o texto e o volume total da receita", r.durs.length === 0, r.durs.join(", "));
  checa("lote 8, adulto: indicação dos 4 itens igual à escrita à mão", r.ind.length === 0, r.ind.join(", "));
  checa("lote 8: apresentação do ferro em gotas e trechos a mais de fonte e de não verificado", r.mais.length === 0, r.mais.join(" || "));
  checa("lote 8: ferroGt no singular e com piso de 1 gota; macrogolEnv nos pesos de troca (1 a 4 envelopes; nenhum abaixo de 8,2 kg, quando 1 envelope passaria de 0,8 g/kg/dia)", r.fun === "1 mg = 1 gota ; 1 mg = 1 gota ; 1 a 2 mg = 1 a 2 gotas ; 1 mg = 1 gota ; 0011223344", r.fun);
  checa("lote 8: o que cada item declara como não verificado e a fonte principal seguem como escritos à mão", r.nv.length === 0 && r.nNv === 9, r.nv.join(", "));
  checa("lote 8, sulfato ferroso gotas de 2 a 60 kg: 3 a 6 mg/kg/dia com teto de 60 mg/dia, 1 gota = 1 mg, receita pela dose de 3 mg/kg/dia e profilaxia do prematuro de 2 a 4 mg/kg/dia (sem idade, só até 15 kg)", r.ferro.length === 0 && r.nFerro === 117, r.nFerro + " pesos; " + r.ferro.slice(0, 4).join(" || "));
  checa("lote 8, macrogol na Pediatria de 3 a 150 kg, aos 10 e aos 13 anos: gramas por kg, tetos (2 envelopes de 14 g na manutenção; na desimpactação, 78,75 g antes dos 12 anos e 105 g depois), número de envelopes de 7 g mais próximo de 0,4 g/kg/dia e nenhum envelope quando 1 já passaria de 0,8 g/kg/dia, igual no cartão e na receita", r.macro.length === 0 && r.nMacro === 590, r.nMacro + " pesos; " + r.macro.slice(0, 4).join(" || "));
  checa("lote 8, eritromicina e penicilina V de 3 a 80 kg: o volume da receita fica na faixa por kg e nunca passa do teto por tomada (500 mg e 500.000 UI)", r.atb.length === 0 && r.nAtb === 310, r.nAtb + " contas; " + r.atb.slice(0, 4).join(" || "));
  checa("lote 8: os 4 itens de adulto ficam fora das classes de emergência, têm receita de uso oral sem controle especial, não têm linha de conduta nem dependem do peso", r.emerg.length === 0 && r.comLinha.length === 0 && r.semRx.length === 0 && r.usoFora.length === 0 && r.pedePeso.length === 0, [r.emerg, r.comLinha, r.semRx, r.usoFora, r.pedePeso].map(x => x.join(", ")).join(" / "));
  checa("lote 8: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose, e nenhum campo fora dos que as listas conferem", r.vazios.length === 0 && r.camposFora.length === 0, r.vazios.join(", ") + " / " + r.camposFora.join("; "));
  checa("lote 8: posição na lista (ferro e ácido fólico depois do levonorgestrel; macrogol depois da lactulose; montelucaste depois da levodropropizina; na Pediatria, eritromicina e penicilina V depois da azitromicina, S. boulardii depois do zinco, ferro e macrogol depois da lactulose)", r.ordem === "Levonorgestrel | Ácido fólico | Lactulose | Bisacodil | Levodropropizina | Azitromicina | Penicilina V | Zinco | Lactulose | Macrogol 3350", r.ordem);
  checa("lote 8: o adulto passa de 354 para 358 itens e a Pediatria de 126 para 131, sem classe nova (28 e 13; 152 itens e 15 classes na Pediatria com os lotes 9, 10 e 12); tópicos (13) não mudam (item novo entra na lista LOTE8 e na fotografia)", r.n === "152/13/358" && r.nCats === "28/15", r.n + " / " + r.nCats);
  checa("lote 8: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 8: a busca do adulto acha pelo nome comercial e pela indicação", r.busca === "muvinlax = Macrogol 3350 | endofolin = Ácido fólico | furp-sulfato ferroso = Sulfato ferroso | singulair = Montelucaste | anemia ferropriva = Sulfato ferroso | constipação = Lactulose; Macrogol 3350; Bisacodil; Óleo mineral; Enema de fosfato de sódio; Supositório de glicerina", r.busca);
  checa("lote 8, receita do adulto: os quatro itens saem em uma parte só, como uso oral, na ordem da lista", r.partes.length === 1 && r.partes[0] === "Receita :: USO ORAL\n\n1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g\n   Dissolver 1 envelope em meio copo de água (125 mL) e tomar por via oral 1 vez ao dia, logo após o preparo. Ajustar a dose até obter fezes pastosas.\n\n2) Montelucaste de sódio 10 mg, comprimido revestido\n   Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Não usar para alívio da crise. Uso contínuo até a reavaliação.\n\n3) Sulfato ferroso, comprimido revestido com 40 mg de ferro elementar\n   Tomar 2 comprimidos por via oral 1 vez ao dia, de preferência com o estômago vazio e com 2 horas de intervalo de outros medicamentos. As fezes ficam escuras. Uso contínuo até a reavaliação com hemograma.\n\n4) Ácido fólico 0,2 mg/mL, solução oral\n   Tomar 2 mL por via oral 1 vez ao dia, até a 12ª semana de gestação.", JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "muvinlax"); await page.waitForTimeout(250);
  let c = await item(page, /^Macrogol 3350/);
  let t = await c.innerText();
  checa("macrogol do adulto na tela: achado pela marca, com dose de constipação e de preparo, botão de receita e sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Muvinlax (confira forma e concentração)." && /1 a 2 envelopes de 14 g por dia/.test(t) && /8 envelopes em 1 litro de água/.test(t) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".pslinha").count()) === 0, t.slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("macrogol do adulto: a receita sai como uso oral, 1 envelope em meio copo de água 1 vez ao dia", rx === "USO ORAL\n\n1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g\n   Dissolver 1 envelope em meio copo de água (125 mL) e tomar por via oral 1 vez ao dia, logo após o preparo. Ajustar a dose até obter fezes pastosas.", JSON.stringify(rx));
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "pen-ve-oral"); await page.waitForTimeout(250);
  c = await item(page, /^Penicilina V/);
  t = await c.innerText();
  checa("penicilina V na tela (20 kg, 6 anos): achada pela marca, com dose em UI, volume e aviso de bula sobre a idade", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Pen-Ve-Oral (confira forma e concentração)." && /166\.667 – 500\.000 UI/.test(t) && /2,1 – 6,3 mL/.test(t) && /contraindica a solução em menores de 5 anos/.test(t), t.slice(0, 500));
  await page.fill("#busca", "furp"); await page.waitForTimeout(250);
  c = await item(page, /^Sulfato ferroso gotas/);
  t = await c.innerText();
  checa("sulfato ferroso gotas na tela (20 kg, 6 anos): tratamento com teto de 60 mg/dia e as duas apresentações (tratamento e profilaxia)", /60 mg = 60 gotas por dia \(teto de 60 mg\/dia\)/.test(t) && /Tratamento da anemia \(3–6 mg\/kg\/dia\)/.test(t) && /Profilaxia \(até 24 meses\)/.test(t), t.slice(0, 500));
  checa("lote 8 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
/* LOTE8-FIM */
/* LOTE9-INICIO: infusão contínua na Pediatria. 8 itens na classe nova "Infusão contínua" (adrenalina, noradrenalina, dopamina,
   dobutamina, milrinona, midazolam, fentanil e insulina regular), cada um com preparo, vazão em mL/h e linha de conduta.
   A fotografia usa fotoLote2 e fotoTextosLote3 e confere tests/lote9-esperado.json e tests/lote9-textos.json. */
const LOTE9 = {
  INJ: [], EMERG: [], ALTA: [],
  PED: { "Adrenalina — infusão contínua": [[3, 2], [4.5, 4], [5, 8], [10, 24], [20, 72], [20.5, 80], [40, 150], [12, null]],
         "Noradrenalina": [[3, 2], [5, 8], [10, 24], [20, 72], [25, 96], [40, 150], [12, null]],
         "Dopamina": [[3, 2], [12, 36], [40, 150], [12, null]],
         "Dobutamina": [[3, 2], [8, 12], [40, 150], [12, null]],
         "Milrinona": [[3, 2], [15, 48], [40, 150], [12, null]],
         "Midazolam — infusão contínua": [[4, 3], [12, 24], [40, 150], [12, null]],
         "Fentanil — infusão contínua": [[3, 2], [8, 12], [10, 24], [10.5, 30], [30, 108], [12, null]],
         "Insulina regular — cetoacidose": [[4, 3], [5, 8], [20, 72], [40, 150], [12, null]] },
};
/* Escrito à mão a partir das fontes lidas em 21/12/2026: [classe, via, apresentação ou preparos, nomes comerciais]. */
const LOTE9_PED = {
  "Adrenalina — infusão contínua": ["Infusão contínua", "IV contínuo", "Veia periférica: 2 mg em 122 mL (16,4 mcg/mL) | Seringa de 50 mL por faixa de peso (acesso central)", "Adren, Efrinalin"],
  "Noradrenalina": ["Infusão contínua", "IV contínuo", "Veia periférica: 1 mg em 131 mL (7,6 mcg/mL) | Seringa de 50 mL por faixa de peso (acesso central)", "Hyponor"],
  "Dopamina": ["Infusão contínua", "IV contínuo", "Ampola de 50 mg/10 mL (5 mg/mL)", "Dopacris"],
  "Dobutamina": ["Infusão contínua", "IV contínuo", "Ampola de 250 mg/20 mL (12,5 mg/mL)", "Dobtan"],
  "Milrinona": ["Infusão contínua", "IV contínuo", "Ampola de 10 mL (1 mg/mL)", "Primacor"],
  "Midazolam — infusão contínua": ["Infusão contínua", "IV contínuo", "Ampola de 5 mg/mL (3 mL = 15 mg; 10 mL = 50 mg) ou de 1 mg/mL (5 mL = 5 mg)", "Dormonid, Dormire, Dormium"],
  "Fentanil — infusão contínua": ["Infusão contínua", "IV contínuo", "Ampola de 2 ou 5 mL e frasco-ampola de 10 mL (50 mcg/mL)", "Fentanest"],
  "Insulina regular — cetoacidose": ["Infusão contínua", "IV contínuo", "Frasco de 100 U/mL", "Humulin R, Novolin R"],
};
/* Tabela escrita à mão, independente do aplicativo: para cada item e preparo, a massa posta na solução, o volume final, a unidade,
   a dose inicial e a faixa. A vazão esperada sai daqui: dose × peso × (60, se por minuto) ÷ (massa ÷ volume).
   mcg: massa em microgramas (ou em mg no midazolam, em U na insulina); banda: [peso máximo inclusive, massa]. */
const LOTE9_TAB = [
  ["Adrenalina — infusão contínua", 0, "min", [[150, 2000]], 122, [0.05, 0.1], null],          /* HC-UFMG 2025: 2 mL + 120 mL */
  ["Adrenalina — infusão contínua", 1, "min", [[4.99, 1000], [20, 4000], [150, 8000]], 50, [0.05, 0.1], [0.1, 1]],   /* Birmingham 2023: 1, 4 e 8 mg em 50 mL; PALS 2025: 0,1 a 1 */
  ["Noradrenalina", 0, "min", [[150, 1000]], 131, [0.05, 0.1], null],                           /* HC-UFMG 2025: 1 mL + 130 mL */
  ["Noradrenalina", 1, "min", [[4.99, 1000], [20, 4000], [150, 8000]], 50, [0.05, 0.1], [0.05, 2]],   /* PALS 2025: 0,05 a 2 */
  ["Dopamina", 0, "min", [[150, 160000]], 50, [5, 5], [5, 20]],                                 /* Birmingham 2023: 160 mg em 50 mL; 5 a 20 */
  ["Dobutamina", 0, "min", [[150, 250000]], 50, [5, 5], [5, 20]],                               /* Birmingham 2023: 250 mg em 50 mL; bula: 5 a 20 */
  ["Milrinona", 0, "min", [[150, 10000]], 50, [0.25, 0.25], [0.25, 0.75]],                      /* Birmingham 2023: 10 mg em 50 mL; bula: 0,25 a 0,75 */
  ["Midazolam — infusão contínua", 0, "h", [[150, 50]], 50, [0.06, 0.12], null],                /* bula Dormire: 0,06 a 0,12 mg/kg/h acima de 6 meses */
  ["Fentanil — infusão contínua", 0, "h", [[10, 500], [150, 2500]], 50, [0.5, 1], [0.5, 5]],    /* Birmingham 2023: 500 mcg/50 mL até 10 kg; puro acima */
  ["Insulina regular — cetoacidose", 0, "h", [[4.99, 10], [150, 50]], 50, [0.05, 0.1], null],   /* ISPAD 2022: 0,05 a 0,1 U/kg/h; 50 U em 50 mL */
];
/* Contas feitas à mão: [item, preparo, peso, idade em meses, "cartao" ou "ps", texto esperado]. */
const LOTE9_CONTAS = [
  /* adrenalina em veia periférica: 2.000 mcg ÷ 122 mL = 16,39 mcg/mL; 10 kg: 0,05 × 10 × 60 = 30 mcg/h ÷ 16,39 = 1,83; 0,1: 3,66 */
  ["Adrenalina — infusão contínua", 0, 10, 24, "cartao", "Preparo: 2 mg (2 mL = 2 ampolas de 1 mg/mL) + 120 mL de SG 5% ou SF 0,9% = 122 mL (16,4 mcg/mL; o protocolo arredonda para 16) | Dose inicial (0,05–0,1 mcg/kg/min): 1,8 a 3,7 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Conversão: 1 mL/h = 0,0273 mcg/kg/min"],
  ["Adrenalina — infusão contínua", 0, 10, 24, "ps", "ADRENALINA 2 MG (2 ML) + SG 5% 120 ML EV EM BIC A 1,8 ML/H (0,05 MCG/KG/MIN; 10 KG) // ADRENALINA 2 MG (2 ML) + SG 5% 120 ML EV EM BIC A 3,7 ML/H (0,1 MCG/KG/MIN; 10 KG)"],
  /* seringa: 4,5 kg usa 1 mg em 50 mL (20 mcg/mL): 0,05 × 4,5 × 60 = 13,5 ÷ 20 = 0,675 → 0,68; 0,1: 1,35 → 1,4; 1: 13,5 */
  ["Adrenalina — infusão contínua", 1, 4.5, 4, "cartao", "Preparo: 1 mg (1 mL da ampola de 1 mg/mL) + 49 mL de SG 5% = 50 mL (20 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,68 a 1,4 mL/h | Faixa (0,1–1 mcg/kg/min): 1,4 a 13,5 mL/h | Conversão: 1 mL/h = 0,0741 mcg/kg/min"],
  /* 5 kg já usa 4 mg (80 mcg/mL): 15 ÷ 80 = 0,1875 → 0,19; 0,1: 0,375 → 0,38; 1: 3,75 → 3,8 */
  ["Adrenalina — infusão contínua", 1, 5, 8, "cartao", "Preparo: 4 mg (4 mL da ampola de 1 mg/mL) + 46 mL de SG 5% = 50 mL (80 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,19 a 0,38 mL/h | Faixa (0,1–1 mcg/kg/min): 0,38 a 3,8 mL/h | Conversão: 1 mL/h = 0,267 mcg/kg/min"],
  /* 20 kg ainda 4 mg: 60 ÷ 80 = 0,75; 1,5; 15. 20,5 kg passa a 8 mg (160 mcg/mL): 61,5 ÷ 160 = 0,384 → 0,38; 0,77; 7,7 */
  ["Adrenalina — infusão contínua", 1, 20, 72, "cartao", "Preparo: 4 mg (4 mL da ampola de 1 mg/mL) + 46 mL de SG 5% = 50 mL (80 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,75 a 1,5 mL/h | Faixa (0,1–1 mcg/kg/min): 1,5 a 15 mL/h | Conversão: 1 mL/h = 0,0667 mcg/kg/min"],
  ["Adrenalina — infusão contínua", 1, 20.5, 80, "cartao", "Preparo: 8 mg (8 mL da ampola de 1 mg/mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,38 a 0,77 mL/h | Faixa (0,1–1 mcg/kg/min): 0,77 a 7,7 mL/h | Conversão: 1 mL/h = 0,13 mcg/kg/min"],
  ["Adrenalina — infusão contínua", 1, 20.5, 80, "ps", "ADRENALINA 8 MG (8 ML) + SG 5% 42 ML EV EM BIC A 0,38 ML/H (0,05 MCG/KG/MIN; 20,5 KG) // ADRENALINA 8 MG (8 ML) + SG 5% 42 ML EV EM BIC A 0,77 ML/H (0,1 MCG/KG/MIN; 20,5 KG)"],
  /* noradrenalina em veia periférica: 1.000 ÷ 131 = 7,634 mcg/mL; 20 kg: 60 ÷ 7,634 = 7,86 → 7,9; 0,1: 15,72 → 15,7 */
  ["Noradrenalina", 0, 20, 72, "cartao", "Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 130 mL de SG 5% = 131 mL (7,6 mcg/mL; o protocolo arredonda para 8) | Dose inicial (0,05–0,1 mcg/kg/min): 7,9 a 15,7 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Conversão: 1 mL/h = 0,00636 mcg/kg/min"],
  ["Noradrenalina", 0, 20, 72, "ps", "NORADRENALINA 1 MG (1 ML) + SG 5% 130 ML EV EM BIC A 7,9 ML/H (0,05 MCG/KG/MIN; 20 KG) // NORADRENALINA 1 MG (1 ML) + SG 5% 130 ML EV EM BIC A 15,7 ML/H (0,1 MCG/KG/MIN; 20 KG)"],
  /* seringa, 25 kg (8 mg, 160 mcg/mL): 75 ÷ 160 = 0,469 → 0,47; 0,1: 0,9375 → 0,94; 2: 3.000 ÷ 160 = 18,75 → 18,8 */
  ["Noradrenalina", 1, 25, 96, "cartao", "Preparo: 8 mg (8 mL da ampola de 4 mg/4 mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,47 a 0,94 mL/h | Faixa (0,05–2 mcg/kg/min): 0,47 a 18,8 mL/h | Conversão: 1 mL/h = 0,107 mcg/kg/min"],
  ["Noradrenalina", 1, 25, 96, "ps", "NORADRENALINA 8 MG (8 ML) + SG 5% 42 ML EV EM BIC A 0,47 ML/H (0,05 MCG/KG/MIN; 25 KG) // NORADRENALINA 8 MG (8 ML) + SG 5% 42 ML EV EM BIC A 0,94 ML/H (0,1 MCG/KG/MIN; 25 KG)"],
  /* dopamina 12 kg (3.200 mcg/mL): 5 × 12 × 60 = 3.600 ÷ 3.200 = 1,125 → 1,1; 20: 4,5 */
  ["Dopamina", 0, 12, 36, "cartao", "Preparo: 160 mg (32 mL) + 18 mL de SG 5% = 50 mL (3,2 mg/mL) | Dose inicial (5 mcg/kg/min): 1,1 mL/h | Faixa (5–20 mcg/kg/min): 1,1 a 4,5 mL/h | Conversão: 1 mL/h = 4,44 mcg/kg/min"],
  ["Dopamina", 0, 12, 36, "ps", "DOPAMINA 160 MG (32 ML) + SG 5% 18 ML EV EM BIC A 1,1 ML/H (5 MCG/KG/MIN; 12 KG)"],
  /* dobutamina 8 kg (5.000 mcg/mL): 5 × 8 × 60 = 2.400 ÷ 5.000 = 0,48; 20: 1,92 → 1,9 */
  ["Dobutamina", 0, 8, 12, "cartao", "Preparo: 250 mg (20 mL = 1 ampola) + 30 mL de SG 5% = 50 mL (5 mg/mL) | Dose inicial (5 mcg/kg/min): 0,48 mL/h | Faixa (5–20 mcg/kg/min): 0,48 a 1,9 mL/h | Conversão: 1 mL/h = 10,4 mcg/kg/min"],
  ["Dobutamina", 0, 8, 12, "ps", "DOBUTAMINA 250 MG (20 ML) + SG 5% 30 ML EV EM BIC A 0,48 ML/H (5 MCG/KG/MIN; 8 KG)"],
  /* milrinona 15 kg (200 mcg/mL): ataque 50 × 15 = 750 mcg = 0,75 mg; 0,25 × 15 × 60 = 225 ÷ 200 = 1,125 → 1,1; 0,75: 3,375 → 3,4 */
  ["Milrinona", 0, 15, 48, "cartao", "Preparo: 10 mg (10 mL = 1 ampola) + 40 mL de SG 5% ou SF 0,9% = 50 mL (200 mcg/mL) | Ataque (pode ser omitido se hipotensão): 50 mcg/kg = 0,75 mg = 3,8 mL da solução de 200 mcg/mL, em 30 a 60 min, de seringa à parte | Dose inicial (0,25 mcg/kg/min): 1,1 mL/h | Faixa (0,25–0,75 mcg/kg/min): 1,1 a 3,4 mL/h | Conversão: 1 mL/h = 0,222 mcg/kg/min"],
  ["Milrinona", 0, 15, 48, "ps", "MILRINONA 10 MG (10 ML) + SG 5% 40 ML EV EM BIC A 1,1 ML/H (0,25 MCG/KG/MIN; 15 KG)"],
  /* midazolam (1 mg/mL): 12 kg, 2 anos: 0,06 × 12 = 0,72; 0,12 × 12 = 1,44 → 1,4. 4 kg, 3 meses: só 0,06 × 4 = 0,24. Sem idade: só 0,06, com o teto de 0,12 à parte */
  ["Midazolam — infusão contínua", 0, 12, 24, "cartao", "Preparo: 50 mg (10 mL da ampola de 5 mg/mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (1 mg/mL) | Dose inicial (0,06–0,12 mg/kg/h): 0,72 a 1,4 mL/h | Conversão: 1 mL/h = 0,0833 mg/kg/h"],
  ["Midazolam — infusão contínua", 0, 12, 24, "ps", "MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 0,72 ML/H (0,06 MG/KG/H; 12 KG) // MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 1,4 ML/H (0,12 MG/KG/H; 12 KG)"],
  ["Midazolam — infusão contínua", 0, 4, 3, "cartao", "Preparo: 50 mg (10 mL da ampola de 5 mg/mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (1 mg/mL) | Dose inicial (0,06 mg/kg/h): 0,24 mL/h | Conversão: 1 mL/h = 0,25 mg/kg/h"],
  ["Midazolam — infusão contínua", 0, 4, 3, "ps", "MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 0,24 ML/H (0,06 MG/KG/H; 4 KG)"],
  ["Midazolam — infusão contínua", 0, 12, null, "cartao", "Preparo: 50 mg (10 mL da ampola de 5 mg/mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (1 mg/mL) | Dose inicial (0,06 mg/kg/h): 0,72 mL/h | Acima de 6 meses (até 0,12 mg/kg/h): até 1,4 mL/h | Conversão: 1 mL/h = 0,0833 mg/kg/h"],
  ["Midazolam — infusão contínua", 0, 12, null, "ps", "MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 0,72 ML/H (0,06 MG/KG/H; 12 KG)"],
  /* fentanil: 8 kg diluído (10 mcg/mL): 0,5 × 8 = 4 ÷ 10 = 0,4; 1: 0,8; 5: 4. 10 kg ainda diluído; 10,5 kg puro (50 mcg/mL): 5,25 ÷ 50 = 0,105 → 0,11 (JavaScript: 10,5 → 11); 30 kg: 0,3; 0,6; 3 */
  ["Fentanil — infusão contínua", 0, 8, 12, "cartao", "Preparo: 500 mcg (10 mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (10 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,4 a 0,8 mL/h | Faixa (0,5–5 mcg/kg/h): 0,4 a 4 mL/h | Conversão: 1 mL/h = 1,25 mcg/kg/h"],
  ["Fentanil — infusão contínua", 0, 10, 24, "ps", "FENTANIL 500 MCG (10 ML) + SF 0,9% 40 ML EV EM BIC A 0,5 ML/H (0,5 MCG/KG/H; 10 KG) // FENTANIL 500 MCG (10 ML) + SF 0,9% 40 ML EV EM BIC A 1 ML/H (1 MCG/KG/H; 10 KG)"],
  ["Fentanil — infusão contínua", 0, 30, 108, "cartao", "Preparo: puro, sem diluir: 2.500 mcg em 50 mL (50 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,3 a 0,6 mL/h | Faixa (0,5–5 mcg/kg/h): 0,3 a 3 mL/h | Conversão: 1 mL/h = 1,67 mcg/kg/h"],
  ["Fentanil — infusão contínua", 0, 30, 108, "ps", "FENTANIL 2.500 MCG (50 ML, PURO) EV EM BIC A 0,3 ML/H (0,5 MCG/KG/H; 30 KG) // FENTANIL 2.500 MCG (50 ML, PURO) EV EM BIC A 0,6 ML/H (1 MCG/KG/H; 30 KG)"],
  /* insulina: 20 kg (1 U/mL): 0,05 × 20 = 1 mL/h; 0,1: 2. 4 kg (0,2 U/mL): 0,2 ÷ 0,2 = 1; 0,4 ÷ 0,2 = 2. 5 kg já usa 1 U/mL: 0,25; 0,5 */
  ["Insulina regular — cetoacidose", 0, 20, 72, "cartao", "Preparo: 50 U (0,5 mL, medido em seringa de insulina) + SF 0,9% até 50 mL (1 U/mL) | Dose inicial (0,05–0,1 U/kg/h): 1 a 2 mL/h | Conversão: 1 mL/h = 0,05 U/kg/h"],
  ["Insulina regular — cetoacidose", 0, 20, 72, "ps", "INSULINA REGULAR 50 U + SF 0,9% ATÉ 50 ML EV EM BIC A 1 ML/H (0,05 U/KG/H; 20 KG) // INSULINA REGULAR 50 U + SF 0,9% ATÉ 50 ML EV EM BIC A 2 ML/H (0,1 U/KG/H; 20 KG)"],
  ["Insulina regular — cetoacidose", 0, 4, 3, "cartao", "Preparo: 10 U (0,1 mL, medido em seringa de insulina) + SF 0,9% até 50 mL (0,2 U/mL) | Dose inicial (0,05–0,1 U/kg/h): 1 a 2 mL/h | Conversão: 1 mL/h = 0,05 U/kg/h"],
  ["Insulina regular — cetoacidose", 0, 5, 8, "ps", "INSULINA REGULAR 50 U + SF 0,9% ATÉ 50 ML EV EM BIC A 0,25 ML/H (0,05 U/KG/H; 5 KG) // INSULINA REGULAR 50 U + SF 0,9% ATÉ 50 ML EV EM BIC A 0,5 ML/H (0,1 U/KG/H; 5 KG)"],

  /* Segunda rodada (21/12/2026), contas à mão. Adrenalina em seringa, 100 kg (8 mg, 160 mcg/mL): 0,05 × 100 × 60 = 300 ÷ 160 = 1,875 → 1,9; 0,1: 3,75 → 3,8; 1: 37,5 mL/h, e 50 ÷ 37,5 = 1,3 h (aviso). 160 ÷ 6.000 = 0,0267 */
  ["Adrenalina — infusão contínua", 1, 100, 150, "cartao", "Preparo: 8 mg (8 mL da ampola de 1 mg/mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 1,9 a 3,8 mL/h | Faixa (0,1–1 mcg/kg/min): 3,8 a 37,5 mL/h | Vazão alta: no teto da dose (37,5 mL/h) os 50 mL preparados duram menos de 2 horas: rever a concentração com o protocolo do serviço | Acima de 40 kg: a referência usa a dose de adulto (1 a 10 mcg/min); a conta por kg pode passar disso: conferir | Conversão: 1 mL/h = 0,0267 mcg/kg/min"],
  /* noradrenalina em seringa, 4,5 kg (1 mg, 20 mcg/mL): 13,5 ÷ 20 = 0,675 → 0,68; 0,1: 1,35 → 1,4; 2: 540 ÷ 20 = 27 mL/h, e 50 ÷ 27 = 1,85 h (aviso); sem linha de adulto */
  ["Noradrenalina", 1, 4.5, 4, "cartao", "Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 49 mL de SG 5% = 50 mL (20 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,68 a 1,4 mL/h | Faixa (0,05–2 mcg/kg/min): 0,68 a 27 mL/h | Vazão alta: no teto da dose (27 mL/h) os 50 mL preparados duram menos de 2 horas: rever a concentração com o protocolo do serviço | Conversão: 1 mL/h = 0,0741 mcg/kg/min"],
  /* noradrenalina em veia periférica, 100 kg (7,634 mcg/mL): 300 ÷ 7,634 = 39,3; 600 ÷ 7,634 = 78,6 mL/h, e 131 ÷ 78,6 = 1,7 h (aviso). 7,634 ÷ 6.000 = 0,00127 */
  ["Noradrenalina", 0, 100, 150, "cartao", "Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 130 mL de SG 5% = 131 mL (7,6 mcg/mL; o protocolo arredonda para 8) | Dose inicial (0,05–0,1 mcg/kg/min): 39,3 a 78,6 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Vazão alta: no teto da dose (78,6 mL/h) os 131 mL preparados duram menos de 2 horas: rever a concentração com o protocolo do serviço | Acima de 40 kg: a referência usa a dose de adulto (2 a 30 mcg/min); a conta por kg pode passar disso: conferir | Conversão: 1 mL/h = 0,00127 mcg/kg/min"],
  /* fentanil puro, 45 kg: 22,5 ÷ 50 = 0,45; 45 ÷ 50 = 0,9; 225 ÷ 50 = 4,5; 50 ÷ 45 = 1,11 */
  ["Fentanil — infusão contínua", 0, 45, 150, "cartao", "Preparo: puro, sem diluir: 2.500 mcg em 50 mL (50 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,45 a 0,9 mL/h | Faixa (0,5–5 mcg/kg/h): 0,45 a 4,5 mL/h | Acima de 40 kg: a referência usa a dose de adulto (50 a 150 mcg/h); a conta por kg pode passar disso: conferir | Conversão: 1 mL/h = 1,11 mcg/kg/h"],
  /* midazolam, 22,5 kg: 0,06 × 22,5 = 1,35 → 1,4 (meio exato sobe); 0,12 × 22,5 = 2,7 */
  ["Midazolam — infusão contínua", 0, 22.5, 24, "ps", "MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 1,4 ML/H (0,06 MG/KG/H; 22,5 KG) // MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML EV EM BIC A 2,7 ML/H (0,12 MG/KG/H; 22,5 KG)"],
];
/* Trechos dos cuidados que vêm das fontes: dose, quando usar, acesso e avisos de bula. */
const LOTE9_OBS = {
  "Adrenalina — infusão contínua": ["Dose de 0,1 a 1 mcg/kg/min, titulada pelo efeito (PALS 2025)", "começa com 0,05 a 0,1 mcg/kg/min e titula a cada 15 minutos", "adrenalina ou noradrenalina são a primeira droga", "a diretriz de 2026 não define preferência e cita a adrenalina quando há disfunção do miocárdio", "a diretriz sugere iniciar em veia periférica", "na fossa antecubital ou mais proximal, com a solução diluída e até 0,1 mcg/kg/min", "a de 1 mg em 50 mL é aceita em veia periférica na emergência"],
  "Noradrenalina": ["As doses e os preparos são em base", "Dose de 0,05 a 2 mcg/kg/min, titulada pelo efeito (PALS 2025)", "começa com 0,05 a 0,1 mcg/kg/min e titula a cada 15 minutos até a pressão alvo", "na fossa antecubital ou mais proximal, com a solução diluída e até 0,1 mcg/kg/min", "Diluir em SG 5%", "segurança e eficácia em crianças não foram estabelecidas", "pressão de pulso ampla"],
  "Dopamina": ["fica para quando não há adrenalina nem noradrenalina (PALS 2025", "Dose de 2 a 20 mcg/kg/min", "o padrão do Birmingham usa 5 a 20", "A solução de 3,2 mg/mL pode correr em veia periférica na emergência", "a segurança em crianças não foi estabelecida"],
  "Dobutamina": ["em crianças, geralmente 5 a 20 mcg/kg/min", "queda da pressão por vasodilatação", "corrigir a hipovolemia antes", "A solução de 5 mg/mL é para acesso central", "Não misturar com bicarbonato"],
  "Milrinona": ["Manutenção de 0,25 a 0,75 mcg/kg/min", "Ataque de 50 mcg/kg em 30 a 60 minutos (bula: 50 a 75 mcg/kg; PALS: 50 mcg/kg em 10 a 60 minutos)", "pode ser omitido se houver hipotensão", "uso pediátrico por até 35 horas", "não recomendada na criança com insuficiência renal", "o risco de plaquetopenia cresce com o tempo de infusão", "risco de hemorragia intraventricular", "pode retardar o fechamento do canal arterial", "a diretriz de sepse de 2026 não faz recomendação sobre inodilatadores"],
  "Midazolam — infusão contínua": ["Sedação contínua do paciente intubado e ventilado (bula)", "ataque de 0,05 a 0,2 mg/kg em pelo menos 2 a 3 minutos e manutenção de 0,06 a 0,12 mg/kg/h (1 a 2 mcg/kg/min)", "ajustada em passos de 25%", "Até 6 meses: iniciar com 0,06 mg/kg/h (0,03 mg/kg/h no prematuro com 32 semanas ou menos), sem dose de ataque no recém-nascido", "Abaixo de 15 kg a bula não recomenda solução acima de 1 mg/mL", "sobretudo depois de 24 horas", "Não tem efeito analgésico"],
  "Fentanil — infusão contínua": ["Dose de 0,5 a 5 mcg/kg/h (padrão do Birmingham; outra referência usa 1 a 5)", "Até 10 kg, diluir para 10 mcg/mL; acima de 10 kg, usar puro (50 mcg/mL)", "ter naloxona à mão", "não estabelece a segurança abaixo de 2 anos e não traz dose de infusão contínua em crianças"],
  "Insulina regular — cetoacidose": ["começar a insulina 1 hora depois de iniciar a hidratação venosa, com 0,05 a 0,1 U/kg/h de insulina regular; não dar bólus", "A dose de 0,05 U/kg/h pode ser considerada com pH acima de 7,15", "50 U em 50 mL de SF 0,9% (1 U/mL); lavar o equipo com a solução antes de ligar ao paciente", "Quando a glicemia cair para cerca de 250 a 300 mg/dL, ou antes se cair depressa, acrescentar glicose 5% ao soro", "15 a 30 minutos antes de desligar a infusão", "Abaixo de 5 kg o app usa a solução de 0,2 U/mL (padrão do Birmingham)"],
};
/* Um trecho da fonte, um do que o item declara como não verificado e as etiquetas, escritos à mão. */
const LOTE9_NV = {
  "Adrenalina — infusão contínua": ["HC-UFMG/Ebserh, protocolo de sepse em pediatria PRT.UCA.034 (07/2025)", "o PALS foi lido por ferramenta que resume o texto", "Usar a ampola de 1 mg/mL: não serve a Adren Ped 0,1 mg/mL | Bomba de infusão; conferir preparo e vazão com outra pessoa | Extravasamento causa necrose: vigiar o acesso"],
  "Noradrenalina": ["Cruz Vermelha Americana, PALS — choque séptico pediátrico (2025)", "Dupla checagem do preparo (prática corrente); estabilidade das soluções", "Bomba de infusão; conferir preparo e vazão com outra pessoa | Extravasamento causa necrose: vigiar o acesso"],
  "Dopamina": ["Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023)", "Dose inicial de 5 mcg/kg/min (piso da faixa do Birmingham)", "Só se não houver adrenalina nem noradrenalina | Extravasamento causa necrose: vigiar o acesso"],
  "Dobutamina": ["Bulas Dobtan e cloridrato de dobutamina (cópias em agregador)", "Dose inicial de 5 mcg/kg/min (piso da faixa de bula para crianças)", "Inotrópico: pode baixar a pressão"],
  "Milrinona": ["Bula Primacor (Sanofi, cópia em agregador)", "A bula foi lida em cópia de agregador", "Vasodilata: pode baixar a pressão | Bula: não usar na criança com insuficiência renal"],
  "Midazolam — infusão contínua": ["Bula Dormire (Cristália, profissional)", "Infusão no estado de mal epiléptico refratário (não incluída: exige diretriz própria)", "Só em paciente intubado e ventilado"],
  "Fentanil — infusão contínua": ["University of North Carolina, guia de infusões da UTI pediátrica (2014)", "Dose inicial de 0,5 a 1 mcg/kg/h (piso das duas referências)", "Só com via aérea segura e monitorização contínua"],
  "Insulina regular — cetoacidose": ["ISPAD, Clinical Practice Consensus Guidelines 2022", "Existe a edição de 2026 do ISPAD (Glaser e cols., Horm Res Paediatr 2026), da qual só o resumo foi lido", "Sem bólus | Começar 1 hora depois de iniciar a hidratação venosa | Potássio abaixo de 3,5 mmol/L: repor antes de ligar a insulina"],
};
/* Revisão independente do lote 9. Tabelas escritas à mão a partir do diff do lote e das apresentações (bulas e RENAME), sem copiar a saída do aplicativo.
   LOTE9_PREP: [item, preparo, massa por mL na ampola ou no frasco (na unidade do preparo), unidade do preparo, quantas unidades de massa da dose
   cabem em uma do preparo (mg → mcg = 1000), "min" ou "h", faixas de peso]. Cada faixa: [peso máximo inclusive, massa posta na solução,
   volume de diluente (null = completar até o volume final; 0 = puro), volume final, diluente escrito no cartão, diluente escrito na conduta].
   Contas: adrenalina 1 mg/mL (2 mg = 2 mL; 2 + 120 = 122 mL; 1 + 49, 4 + 46 e 8 + 42 = 50 mL); noradrenalina base 1 mg/mL (1 + 130 = 131 mL);
   dopamina 5 mg/mL (160 mg = 32 mL; 32 + 18 = 50); dobutamina 12,5 mg/mL (250 mg = 20 mL; 20 + 30 = 50); milrinona 1 mg/mL (10 mg = 10 mL; 10 + 40 = 50);
   midazolam 5 mg/mL (50 mg = 10 mL; 10 + 40 = 50); fentanil 50 mcg/mL (500 mcg = 10 mL; 10 + 40 = 50; 2.500 mcg = 50 mL, puro);
   insulina 100 U/mL (10 U = 0,1 mL; 50 U = 0,5 mL; completar até 50 mL). */
const LOTE9_CATEC = [[4.99, 1, 49, 50, "SG 5%", "SG 5%"], [20, 4, 46, 50, "SG 5%", "SG 5%"], [150, 8, 42, 50, "SG 5%", "SG 5%"]];
const LOTE9_PREP = [
  ["Adrenalina — infusão contínua", 0, 1, "mg", 1000, "min", [[150, 2, 120, 122, "SG 5% ou SF 0,9%", "SG 5%"]]],
  ["Adrenalina — infusão contínua", 1, 1, "mg", 1000, "min", LOTE9_CATEC],
  ["Noradrenalina", 0, 1, "mg", 1000, "min", [[150, 1, 130, 131, "SG 5%", "SG 5%"]]],
  ["Noradrenalina", 1, 1, "mg", 1000, "min", LOTE9_CATEC],
  ["Dopamina", 0, 5, "mg", 1000, "min", [[150, 160, 18, 50, "SG 5%", "SG 5%"]]],
  ["Dobutamina", 0, 12.5, "mg", 1000, "min", [[150, 250, 30, 50, "SG 5%", "SG 5%"]]],
  ["Milrinona", 0, 1, "mg", 1000, "min", [[150, 10, 40, 50, "SG 5% ou SF 0,9%", "SG 5%"]]],
  ["Midazolam — infusão contínua", 0, 5, "mg", 1, "h", [[150, 50, 40, 50, "SG 5% ou SF 0,9%", "SF 0,9%"]]],
  ["Fentanil — infusão contínua", 0, 50, "mcg", 1, "h", [[10, 500, 40, 50, "SG 5% ou SF 0,9%", "SF 0,9%"], [150, 2500, 0, 50, "", ""]]],
  ["Insulina regular — cetoacidose", 0, 100, "U", 1, "h", [[4.99, 10, null, 50, "SF 0,9%", "SF 0,9%"], [150, 50, null, 50, "SF 0,9%", "SF 0,9%"]]],
];
/* Pesos da varredura: de 3 a 150 kg de meio em meio quilo, mais os vizinhos das trocas de solução (5, 10 e 20 kg). */
const LOTE9_PESOS = (() => { const p = []; for (let w = 3; w <= 150; w += 0.5) p.push(w); return p.concat([4.6, 4.99, 5.01, 10.01, 10.4, 20.01, 20.4, 149.99]); })();
/* Frases dos cuidados que a lista LOTE9_OBS não cobria (um mutante que as apagava ou trocava o número passava com a fotografia regravada). */
const LOTE9_OBS_MAIS = {
  "Adrenalina — infusão contínua": ["Choque que não responde ao volume.", "As soluções em seringa de 50 mL são para acesso central", "Não misturar nem correr na mesma via de bicarbonato: a adrenalina é destruída em solução alcalina (bulas).", "Os preparos usam a ampola de 1 mL com 1 mg (1 mg/mL, 1:1.000)", "Adren Ped, de 0,1 mg/mL em ampola de 5 mL, dez vezes mais fraca, que não serve para estes preparos", "enquanto se obtém acesso central (HC-UFMG); evitar a mão e as veias distais, onde o extravasamento é mais frequente (diretriz de 2026)", "Monitorar pressão arterial, frequência cardíaca, perfusão, glicemia e lactato."],
  "Noradrenalina": ["As soluções em seringa de 50 mL são para acesso central.", "Ampola de 4 mL com 4 mg de noradrenalina base: o rótulo diz 2 mg/mL de hemitartarato, que equivalem a 1 mg/mL de base.", "evitar a mão e as veias distais, onde o extravasamento é mais frequente (diretriz de 2026)", "Diluir em SG 5% e proteger da luz; não misturar com soluções alcalinas.", "Reduzir a dose aos poucos, sem retirada abrupta.", "No extravasamento, a bula indica fentolamina."],
  "Dopamina": ["a diretriz de 2020 já recomendava as duas em vez da dopamina", "Taquiarritmia é o efeito adverso mais frequente.", "Não misturar com bicarbonato nem com outras soluções alcalinas (perde o efeito), nem com furosemida ou insulina (bula)."],
  "Dobutamina": ["Baixo débito cardíaco (a bula diz insuficiência cardíaca aguda).", "em veia periférica só enquanto não houver acesso central."],
  "Milrinona": ["Disfunção do miocárdio com má perfusão que persiste apesar das outras drogas vasoativas (PALS 2025;", "Acesso central de preferência.", "Diluir em SG 5% ou SF 0,9%; não diluir em bicarbonato e não correr furosemida nem bumetanida na mesma via (precipita)."],
  "Midazolam — infusão contínua": ["Acima de 6 meses: ataque", "No paciente instável, titular em pequenos incrementos: causa hipotensão.", "(a do app tem 1 mg/mL; com a ampola de 1 mg/mL, usar 50 mL sem diluir)", "Não misturar com bicarbonato nem com outras soluções alcalinas (precipita)."],
  "Fentanil — infusão contínua": ["Analgesia e sedação contínuas, em geral no paciente intubado.", "Depressão respiratória, rigidez torácica com bólus rápido e tolerância com o uso prolongado", "o padrão admite usar a solução de 10 mcg/mL em qualquer peso, o que facilita o ajuste na criança de 10 a 20 kg (o app não calcula essa opção)"],
  "Insulina regular — cetoacidose": ["Cetoacidose diabética (ISPAD 2022):", "(pode ser preciso 10% ou 12,5%)", "(regular: 1 a 2 horas antes)", "Dosar o potássio antes de ligar a insulina: se estiver abaixo de 3,5 mmol/L, adiar a insulina e repor potássio primeiro (sem passar de 0,5 mmol/kg/h), com monitor cardíaco; no mais, repor conforme o protocolo de cetoacidose.", "Medir a glicemia capilar a cada hora.", "Não correr a insulina em cateter central, salvo se for o único acesso."],
};
/* Fonte e "não verificado" por inteiro: [fonte, não verificado]. */
const LOTE9_FONTE = {
  "Adrenalina — infusão contínua": ["Cruz Vermelha Americana, PALS — choque séptico pediátrico (2025); Surviving Sepsis Campaign, diretriz pediátrica de 2026 (sumário executivo); HC-UFMG/Ebserh, protocolo de sepse em pediatria PRT.UCA.034 (07/2025); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); University of North Carolina, guia de infusões da UTI pediátrica (2014; dose de adulto); bulas Adren (cópia em agregador) e Efrinalin (Blau, profissional); tabela de preços da Anvisa (apresentações); RENAME 2024.",
    "Itens de monitorização e dupla checagem do preparo (prática corrente, não lidos nas fontes citadas); estabilidade das soluções; o PALS foi lido por ferramenta que resume o texto."],
  "Noradrenalina": ["Cruz Vermelha Americana, PALS — choque séptico pediátrico (2025); Surviving Sepsis Campaign, diretriz pediátrica de 2026 (sumário executivo); HC-UFMG/Ebserh, protocolo de sepse em pediatria PRT.UCA.034 (07/2025); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); University of North Carolina, guia de infusões da UTI pediátrica (2014; dose de adulto); bula Hyponor (cópia em agregador); RENAME 2024.",
    "Dupla checagem do preparo (prática corrente); estabilidade das soluções; o PALS foi lido por ferramenta que resume o texto."],
  "Dopamina": ["Cruz Vermelha Americana, PALS — choque séptico pediátrico (2025); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); bulas Dopacris e dopamina Hipolabor (cópias em agregador); RENAME 2024.",
    "Dose inicial de 5 mcg/kg/min (piso da faixa do Birmingham); taquiarritmia como efeito mais frequente."],
  "Dobutamina": ["Bulas Dobtan e cloridrato de dobutamina (cópias em agregador); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); RENAME 2024.",
    "Dose inicial de 5 mcg/kg/min (piso da faixa de bula para crianças); as bulas foram lidas em cópia resumida de agregador."],
  "Milrinona": ["Bula Primacor (Sanofi, cópia em agregador); Cruz Vermelha Americana, PALS — choque séptico pediátrico (2025); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023). Não consta na RENAME 2024.",
    "A bula foi lida em cópia de agregador; o PALS, por ferramenta que resume o texto."],
  "Midazolam — infusão contínua": ["Bula Dormire (Cristália, profissional); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); University of North Carolina, guia de infusões da UTI pediátrica (2014; dose de adulto). O injetável não consta na RENAME 2024.",
    "Infusão no estado de mal epiléptico refratário (não incluída: exige diretriz própria); a frase sobre não ter efeito analgésico é farmacologia básica, não lida nas fontes citadas."],
  "Fentanil — infusão contínua": ["Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); University of North Carolina, guia de infusões da UTI pediátrica (2014); bula Fentanest (Cristália, cópia em agregador). O injetável não consta na RENAME 2024.",
    "Dose inicial de 0,5 a 1 mcg/kg/h (piso das duas referências); a restrição ao paciente intubado ou com via aérea segura é prática corrente, não lida nas fontes citadas."],
  "Insulina regular — cetoacidose": ["ISPAD, Clinical Practice Consensus Guidelines 2022: diabetic ketoacidosis and hyperglycemic hyperosmolar state (Glaser e cols., Pediatr Diabetes 2022); Birmingham Children's Hospital, padrões de infusão contínua da UTI pediátrica (2023); RENAME 2024.",
    "Existe a edição de 2026 do ISPAD (Glaser e cols., Horm Res Paediatr 2026), da qual só o resumo foi lido: ele cita insulina basal precoce durante a infusão e opções para cetoacidose leve, e não menciona mudança na dose da infusão; a edição de 2022 foi lida na tradução francesa oficial; intervalo de 1 a 2 horas da insulina regular subcutânea na transição; reposição de potássio (o app não calcula)."],
};
async function testeLote9(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote9-esperado.json", await page.evaluate(fotoLote2, LOTE9), 60, "lote 9: classe, via, apresentações e cartões dos 8 itens batem com o conteúdo revisado");
  compara("lote9-textos.json", await page.evaluate(fotoTextosLote3, LOTE9), 30, "lote 9: cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, PEDX, TAB, CONTAS, OBS, NV, PREP, PESOS, OBSM, FONTE]) => {
    const sai = {}, ped = n => MEDS.filter(x => x.nome === n)[0], PED = Object.keys(L.PED);
    sai.faltam = PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const ef = (n, k) => efetivo(ped(n), ped(n).aps ? k : null);
    const cartao = (n, k, w, i) => calcular(ef(n, k), w, i).linhas.map(l => l.join(": ")).join(" | ");
    const ps = (n, k, w, i) => linhasPSped(ef(n, k), w, i).join(" // ");
    sai.ped = [];
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", ")];
      ["classe", "via", "apresentação", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nPed = Object.keys(PEDX).length;
    sai.contas = []; sai.nContas = CONTAS.length;
    CONTAS.forEach(c => { const v = c[4] === "ps" ? ps(c[0], c[1], c[2], c[3]) : cartao(c[0], c[1], c[2], c[3]); if (v !== c[5]) sai.contas.push(c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m (" + c[4] + "): veio «" + v + "»"); });
    /* Varredura de 3 a 150 kg: a vazão do cartão e da linha de conduta sai da tabela escrita à mão, não da fórmula do aplicativo. */
    const vzT = v => (v < 1 ? Math.round(Number((v * 100).toFixed(6))) / 100 : Math.round(Number((v * 10).toFixed(6))) / 10).toLocaleString("pt-BR")   /* meio exato sobe: 1,35 → 1,4 */, num = t => parseFloat(String(t).replace(/\./g, "").replace(",", "."));
    sai.var = []; sai.nVar = 0;
    const ADU = { "Adrenalina — infusão contínua": "1 a 10 mcg/min", "Noradrenalina": "2 a 30 mcg/min", "Midazolam — infusão contínua": "1 a 10 mg/h", "Fentanil — infusão contínua": "50 a 150 mcg/h" };   /* UNC 2014, coluna de adulto (> 40 kg) */
    TAB.forEach(t => { const n = t[0], k = t[1], porMin = t[2] === "min" ? 60 : 1;
      PESOS.forEach(w => [3, 8, 150].forEach(i => { sai.nVar++;
        const massa = t[3].filter(b => w <= b[0])[0][1], conc = massa / t[4];
        const ini = n === "Midazolam — infusão contínua" && i < 6 ? [0.06, 0.06] : t[5];
        const c = cartao(n, k, w, i), p = ps(n, k, w, i), onde = n + " [" + k + "] " + w + " kg, " + i + " m: ";
        const esp = d => vzT(d * w * porMin / conc);
        const mi = /Dose inicial \([^)]*\): ([\d.,]+)(?: a ([\d.,]+))? mL\/h/.exec(c), mf = /Faixa \([^)]*\): ([\d.,]+) a ([\d.,]+) mL\/h/.exec(c);
        if (!mi || mi[1] !== esp(ini[0]) || (ini[0] === ini[1] ? mi[2] != null : mi[2] !== esp(ini[1]))) sai.var.push(onde + "dose inicial «" + (mi ? mi[0] : c.slice(0, 80)) + "», esperado " + esp(ini[0]) + " a " + esp(ini[1]));
        if (t[6] ? !mf || mf[1] !== esp(t[6][0]) || mf[2] !== esp(t[6][1]) : !!mf) sai.var.push(onde + "faixa «" + (mf ? mf[0] : "sem faixa") + "»");
        /* a linha de conduta repete o preparo e a vazão do cartão, uma linha por dose inicial */
        const lp = p.split(" // "), doses = ini[0] === ini[1] ? [ini[0]] : ini;
        if (lp.length !== doses.length) sai.var.push(onde + lp.length + " linha(s) de conduta");
        doses.forEach((d, q) => { const ml = / EV EM BIC A ([\d.,]+) ML\/H \(([\d.,]+) /.exec(lp[q] || ""); if (!ml || ml[1] !== esp(d) || Math.abs(num(ml[2]) - d) > 1e-9 || !new RegExp("; " + w.toLocaleString("pt-BR", { maximumFractionDigits: 2 }).replace(".", "\\.") + " KG\\)$").test(lp[q])) sai.var.push(onde + "conduta «" + (lp[q] || "") + "»"); });
        /* aviso de vazão alta: no teto da dose, o volume preparado dura menos de 2 horas; linha de adulto só acima de 40 kg, com a dose escrita à mão */
        const teto = (t[6] || ini)[1] * w * porMin / conc, ma = /Vazão alta: no teto da dose \(([\d.,]+) mL\/h\) os (\d+) mL preparados duram menos de 2 horas/.exec(c);
        if ((t[4] / teto < 2) !== !!ma || (ma && (ma[1] !== vzT(teto) || +ma[2] !== t[4]))) sai.var.push(onde + "vazão alta «" + (ma ? ma[0] : "sem aviso") + "» com teto de " + teto.toFixed(2) + " mL/h em " + t[4] + " mL");
        const fa = "Acima de 40 kg: a referência usa a dose de adulto (" + ADU[n] + "); a conta por kg pode passar disso: conferir";
        if ((c.indexOf(fa) >= 0) !== (!!ADU[n] && w > 40) || (!ADU[n] && /Acima de 40 kg/.test(c))) sai.var.push(onde + "linha de adulto");
        /* a vazão arredondada nunca foge mais de 6% da dose pedida (abaixo de 0,1 mL/h a bomba não programa) */
        const v0 = num(esp(ini[0])), real = v0 * conc / (w * porMin);
        if (v0 < 0.1 || Math.abs(real - ini[0]) / ini[0] > 0.06) sai.var.push(onde + "vazão de " + v0 + " mL/h dá " + real.toFixed(4) + " e não " + ini[0]);
      }));
    });
    /* Preparo, por conta independente: o volume tirado da ampola é a massa ÷ a concentração da ampola; ampola + diluente = volume final;
       a concentração escrita é a massa ÷ o volume final; a linha "Conversão" sai da mesma concentração; a linha de conduta repete massa, volume e diluente. */
    sai.prep = []; sai.nPrep = 0;
    const perto = (a, b, tol) => a != null && !isNaN(a) && Math.abs(a - b) <= Math.abs(b) * tol + 1e-9;
    PREP.forEach(t => { const n = t[0], k = t[1], amp = t[2], un = t[3], fat = t[4], porMin = t[5] === "min" ? 60 : 1;
      PESOS.forEach(w => { sai.nPrep++;
        const bd = t[6].filter(b => w <= b[0])[0], massa = bd[1], dil = bd[2], fim = bd[3], vol = massa / amp, onde = n + " [" + k + "] " + w + " kg: ";
        const c = cartao(n, k, w, 24), pr = c.split(" | ")[0], erro = x => sai.prep.push(onde + x + " em «" + pr + "»");
        if (dil != null && dil > 0 && Math.abs(vol + dil - fim) > 1e-9) erro("tabela do teste: " + vol + " + " + dil + " ≠ " + fim);
        const mm = /^Preparo: (puro, sem diluir: )?([\d.,]+) (mg|mcg|U)\b/.exec(pr);
        if (!mm || num(mm[2]) !== massa || mm[3] !== un || !!mm[1] !== (dil === 0)) erro("massa (esperado " + massa + " " + un + ")");
        if (dil === 0) { const mp = / em ([\d,]+) mL \(/.exec(pr); if (!mp || num(mp[1]) !== fim || Math.abs(vol - fim) > 1e-9) erro("volume do puro (esperado " + fim + " mL)"); }
        else { const mv = /^Preparo: [\d.,]+ (?:mg|mcg|U) \(([\d,]+) mL[^)]*\)/.exec(pr); if (!mv || Math.abs(num(mv[1]) - vol) > 1e-9) erro("volume da ampola (esperado " + vol + " mL)");
          const md = dil == null ? /\) \+ (SF 0,9%|SG 5%|SG 5% ou SF 0,9%) até ([\d,]+) mL \(/.exec(pr) : /\) \+ ([\d,]+) mL de (SF 0,9%|SG 5%|SG 5% ou SF 0,9%) = ([\d,]+) mL \(/.exec(pr);
          if (!md || (dil == null ? md[1] !== bd[4] || num(md[2]) !== fim : num(md[1]) !== dil || md[2] !== bd[4] || num(md[3]) !== fim)) erro("diluente ou volume final (esperado " + (dil == null ? "até " : dil + " mL, total de ") + fim + " mL de " + bd[4] + ")"); }
        const mc = /\(([\d,]+) (mcg|mg|U)\/mL(?:; o protocolo arredonda para \d+)?\)$/.exec(pr), real = massa / fim;   // concentração escrita, com até 1% de arredondamento (2 mg em 122 mL = 16,39, escrito 16,4)
        if (!mc || !perto(num(mc[1]) / (mc[2] !== un && mc[2] === "mcg" ? 1000 : 1), real, 0.01) || (mc[2] !== un && !(un === "mg" && mc[2] === "mcg"))) erro("concentração escrita (esperado " + real + " " + un + "/mL)");
        const cv = /Conversão: 1 mL\/h = ([\d.,]+) (\S+)$/.exec(c);
        if (!cv || !perto(num(cv[1]) * w * porMin, real * fat, 0.006)) erro("conversão «" + (cv ? cv[0] : "") + "» (esperado " + real * fat / (w * porMin) + ")");
        const lp = ps(n, k, w, 24).split(" // ");
        lp.forEach(l => { const ml = /^.+? ([\d.,]+) (MG|MCG|U)(?: \(([\d,]+) ML(, PURO)?\))?(?: \+ (SG 5%|SF 0,9%) (ATÉ )?([\d,]+) ML)? EV EM BIC A /.exec(l);
          const ok = ml && num(ml[1]) === massa && ml[2] === un.toUpperCase() && (dil === 0 ? !!ml[4] && num(ml[3]) === fim && !ml[5]
            : !ml[4] && ml[5] === bd[5] && (dil == null ? !!ml[6] && num(ml[7]) === fim && ml[3] == null : !ml[6] && num(ml[7]) === dil && Math.abs(num(ml[3]) - vol) < 1e-9));
          if (!ok) sai.prep.push(onde + "conduta «" + l + "»"); });
      });
    });
    sai.apNor = ped("Noradrenalina").apres; sai.apAdr = ped("Adrenalina — infusão contínua").apres;   /* a apresentação do item com dois preparos só estava na fotografia */
    sai.fonte = []; sai.nFonte = Object.keys(FONTE).length;
    PED.forEach(n => { const m0 = ped(n), e = FONTE[n] || []; if (m0.fonte !== e[0]) sai.fonte.push(n + " (fonte): «" + m0.fonte + "»"); if (m0.nv !== e[1]) sai.fonte.push(n + " (não verificado): «" + m0.nv + "»"); });
    /* Limites: sem linha de conduta fora de 3 a 150 kg; adrenalina e noradrenalina em veia periférica nunca mostram dose acima de 0,1 */
    sai.lim = [];
    PED.forEach(n => (ped(n).aps || [null]).forEach((a, k) => { [2.9, 150.5].forEach(w => { if (ps(n, k, w, 24)) sai.lim.push(n + " [" + k + "] tem conduta com " + w + " kg"); }); }));
    ["Adrenalina — infusão contínua", "Noradrenalina"].forEach(n => { [3, 10, 40, 100].forEach(w => { const c = cartao(n, 0, w, 24); if (/Faixa/.test(c) || !/Acima de 0,1 mcg\/kg\/min: passar para acesso central e para a solução em seringa/.test(c)) sai.lim.push(n + " periférica " + w + " kg: «" + c + "»"); }); });
    /* midazolam: até 6 meses e sem idade só 0,06 mg/kg/h; a linha de 0,12 só com idade a partir de 6 meses */
    [[5, 5.9, 1], [5, 6, 2], [5, null, 1], [30, 150, 2]].forEach(x => { const q = ps("Midazolam — infusão contínua", 0, x[0], x[1]).split(" // ").length; if (q !== x[2]) sai.lim.push("midazolam " + x[0] + " kg, " + x[1] + " m: " + q + " linha(s)"); });
    /* milrinona: ataque de 50 mcg/kg em mg e em mL da solução preparada, de 200 mcg/mL (0,25 mL/kg) */
    PESOS.forEach(w => { const m = /50 mcg\/kg = ([\d.,]+) mg = ([\d.,]+) mL da solução de 200 mcg\/mL, em 30 a 60 min, de seringa à parte/.exec(cartao("Milrinona", 0, w, 24)); if (!m || Math.abs(num(m[1]) - 0.05 * w) > 0.005 * Math.max(1, 0.05 * w) + 1e-9 || Math.abs(num(m[2]) - 0.25 * w) > (0.25 * w < 1 ? 0.005 : 0.05) + 1e-9) sai.lim.push("milrinona " + w + " kg: ataque «" + (m ? m[0] : "") + "»"); });
    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(n => OBS[n].concat(OBSM[n] || []).forEach(t => { sai.nObs++; if (ped(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.semObs = PED.filter(n => !OBS[n]);
    sai.nv = []; sai.nNv = Object.keys(NV).length;
    PED.forEach(n => { const m0 = ped(n), e = NV[n] || [];
      if ((m0.fonte || "").indexOf(e[0]) < 0) sai.nv.push(n + " (fonte)"); if ((m0.nv || "").indexOf(e[1]) < 0) sai.nv.push(n + " (não verificado)"); if ((m0.tags || []).join(" | ") !== e[2]) sai.nv.push(n + " (etiquetas): «" + (m0.tags || []).join(" | ") + "»"); });
    sai.vazios = PED.filter(n => { const m0 = ped(n); return !m0.obs || !m0.fonte || !m0.nv || m0.rx || !usoUnidadePed(m0); });
    const nomes = MEDS.map(m => m.nome), pos = n => nomes.indexOf(n);
    sai.ordem = pos("Glicose — hipoglicemia") + 1 === pos(PED[0]) && PED.every((n, k) => pos(n) === pos(PED[0]) + k) && pos(PED[7]) + 1 === pos("Expansão volêmica — choque");
    const cats = []; MEDS.forEach(m => { if (cats.indexOf(m.cat) < 0) cats.push(m.cat); });
    sai.n = MEDS.length + "/" + TOPICOS.length + "/" + ADULTO.length; sai.cats = cats.length + ": " + cats.join(", ");
    sai.fun = [0.994, 0.995, 0.105, 0.145, 1.25, 1.35, 18.75, 1234.56].map(vzInf).join(" ; ");
    /* logo abaixo do meio não sobe: 0,14499 → 0,14; 0,33499 → 0,33; 1,3499 → 1,3; 27,4499 → 27,4 (a folga do arredondamento é só para o meio exato) */
    sai.fun2 = [0.14499, 0.33499, 1.3499, 27.4499].map(vzInf).join(" ; ");
    /* linha de adulto: nada em 40 kg; aparece em 40,01 e 40,1 kg (UNC 2014: coluna de adulto para > 40 kg), nos 6 preparos que a têm */
    [["Adrenalina — infusão contínua", 0, "1 a 10 mcg/min"], ["Adrenalina — infusão contínua", 1, "1 a 10 mcg/min"], ["Noradrenalina", 0, "2 a 30 mcg/min"], ["Noradrenalina", 1, "2 a 30 mcg/min"], ["Midazolam — infusão contínua", 0, "1 a 10 mg/h"], ["Fentanil — infusão contínua", 0, "50 a 150 mcg/h"]].forEach(x => {
      [[40, false], [40.01, true], [40.1, true]].forEach(y => { if ((cartao(x[0], x[1], y[0], 150).indexOf("Acima de 40 kg: a referência usa a dose de adulto (" + x[2] + "); a conta por kg pode passar disso: conferir") >= 0) !== y[1]) sai.lim.push(x[0] + " [" + x[1] + "] " + y[0] + " kg: linha de adulto"); }); });
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !MEDS.some(m => m.nome === k) && !ADULTO.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    return sai;
  }, [LOTE9, LOTE9_PED, LOTE9_TAB, LOTE9_CONTAS, LOTE9_OBS, LOTE9_NV, LOTE9_PREP, LOTE9_PESOS, LOTE9_OBS_MAIS, LOTE9_FONTE]);
  checa("lote 9: os 8 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 9: classe, via, apresentações e nomes comerciais iguais ao escrito à mão", r.ped.length === 0 && r.nPed === 8, r.ped.slice(0, 4).join(" || "));
  checa("lote 9: cartões e linhas de conduta iguais às contas feitas à mão (36 casos)", r.contas.length === 0 && r.nContas === 36, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 9, de 3 a 150 kg: a vazão do cartão e a da linha de conduta saem da massa, do volume e da dose escritos à mão para cada preparo, com as trocas de solução por peso (5 e 20 kg nas catecolaminas; 10 kg no fentanil; 5 kg na insulina), e nunca fogem mais de 6% da dose", r.var.length === 0 && r.nVar === 9090, r.nVar + " contas; " + r.var.slice(0, 4).join(" || "));
  checa("lote 9: sem linha de conduta fora de 3 a 150 kg; veia periférica só até 0,1 mcg/kg/min; midazolam com 0,12 mg/kg/h só a partir de 6 meses; ataque da milrinona de 50 mcg/kg", r.lim.length === 0, r.lim.slice(0, 4).join(" || "));
  checa("lote 9: doses, indicação, acesso e avisos de bula seguem nos cuidados dos 8 itens", r.obs.length === 0 && r.nObs === 84 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 9: fonte principal, o que cada item declara como não verificado e as etiquetas seguem como escritos à mão", r.nv.length === 0 && r.nNv === 8, r.nv.join(", "));
  checa("lote 9, de 3 a 150 kg: em cada preparo, o volume tirado da ampola, o diluente, o volume final, a concentração escrita e a linha de conversão batem com a conta feita a partir da concentração da ampola; a linha de conduta repete massa, volume e diluente", r.prep.length === 0 && r.nPrep === 3030, r.nPrep + " contas; " + r.prep.slice(0, 4).join(" || "));
  checa("lote 9: fonte e não verificado dos 8 itens iguais, por inteiro, ao escrito à mão; a noradrenalina declara a ampola de 4 mg de base em 4 mL", r.fonte.length === 0 && r.nFonte === 8 && r.apNor === "Ampola de 4 mL com 4 mg de noradrenalina (norepinefrina) base (1 mg/mL; 8 mg de hemitartarato)" && r.apAdr === "Ampola de 1 mL com 1 mg de adrenalina (epinefrina), 1 mg/mL (1:1.000)", r.fonte.slice(0, 3).join(" || ") + " / " + r.apNor);
  checa("lote 9: nenhum item sem cuidados, fonte ou não verificado; nenhum tem receita e todos são de uso na unidade", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 9: os 8 itens ficam juntos, depois da glicose da hipoglicemia e antes da expansão volêmica", r.ordem === true, String(r.ordem));
  checa("lote 9: a Pediatria passa de 131 para 139 itens, com a classe nova Infusão contínua (14 classes; 152 itens e 15 classes com os lotes 10, que traz Neurologia, e 12); adulto (358) e tópicos (13) não mudam", r.n === "152/13/358" && r.cats === "15: Analgésicos, Antibióticos VO, Antibióticos IV/IM, Anti-histamínicos, Antieméticos, Corticoides, Inalatórios, Respiratório, Sedação e intubação, Emergência, Infusão contínua, Hidratação, Outros, Neurologia, Olhos, ouvidos e pele", r.n + " / " + r.cats);
  checa("lote 9: vzInf usa duas casas abaixo de 1 mL/h e uma acima, e o meio exato sobe (0,145 → 0,15; 1,35 → 1,4)", r.fun === "0,99 ; 1 ; 0,11 ; 0,15 ; 1,3 ; 1,4 ; 18,8 ; 1.234,6" && r.fun2 === "0,14 ; 0,33 ; 1,3 ; 27,4", r.fun + " / " + r.fun2);
  checa("lote 9: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "10"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "2");
  await page.fill("#busca", "hyponor"); await page.waitForTimeout(250);
  let c = await item(page, /^Noradrenalina/);
  let t = await c.innerText();
  checa("noradrenalina na tela (10 kg, 2 anos): achada pela marca, com preparo em veia periférica, vazão inicial e linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Hyponor (confira forma e concentração)." && /1 mg \(1 mL da ampola de 4 mg\/4 mL\) \+ 130 mL de SG 5% = 131 mL/.test(t) && /3,9 a 7,9 mL\/h/.test(t) && (await c.locator(".pslinha").innerText()) === "NORADRENALINA 1 MG (1 ML) + SG 5% 130 ML EV EM BIC A 3,9 ML/H (0,05 MCG/KG/MIN; 10 KG)" && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, t.replace(/\n/g, " | ").slice(0, 500));
  const ops = await c.locator("select.ps option").allInnerTexts();
  checa("noradrenalina: a caixa de escolha da linha de conduta mostra só a vazão e a dose de cada opção, que é o que muda entre elas", ops.join(" | ") === "3,9 ML/H (0,05 MCG/KG/MIN; 10 KG) | 7,9 ML/H (0,1 MCG/KG/MIN; 10 KG)", ops.join(" | "));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  const cond = await page.evaluate(() => document.body.innerText);
  checa("noradrenalina: o botão de conduta leva a linha com preparo e vazão para a conduta", /NORADRENALINA 1 MG \(1 ML\) \+ SG 5% 130 ML EV EM BIC A 3,9 ML\/H \(0,05 MCG\/KG\/MIN; 10 KG\)/.test(cond), cond.slice(0, 200));
  await page.fill("#busca", "insulina regular"); await page.waitForTimeout(250);
  c = await item(page, /^Insulina regular — cetoacidose/);
  t = await c.innerText();
  checa("insulina regular na tela (10 kg): etiquetas de sem bólus e de começar 1 hora depois da hidratação, 0,5 a 1 mL/h da solução de 1 U/mL", /Sem bólus/.test(t) && /Começar 1 hora depois de iniciar a hidratação venosa/.test(t) && /Potássio abaixo de 3,5 mmol\/L: repor antes de ligar a insulina/.test(t) && /0,5 a 1 mL\/h/.test(t) && /50 U \(0,5 mL, medido em seringa de insulina\)/.test(t), t.replace(/\n/g, " | ").slice(0, 400));
  for (const [q, n] of [["norepinefrina", "Noradrenalina"], ["epinefrina", "Adrenalina — infusão contínua"]]) {
    await page.fill("#busca", q); await page.waitForTimeout(250);
    const achou = await page.evaluate(n => [].some.call(document.querySelectorAll("#rol .it .nm"), e => e.innerText.indexOf(n) === 0), n);
    checa("lote 9: a busca por «" + q + "» acha " + n, achou === true, String(achou));
  }
  await page.fill("#busca", ""); await page.fill("#peso", ""); await page.waitForTimeout(250);
  await page.setViewportSize({ width: 1366, height: 768 });
  const larg = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  checa("lote 9: com 14 classes (15 com o lote 10) a página da Pediatria não ganha rolagem horizontal em 1366 px", larg === true, String(larg));
  checa("lote 9 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
/* LOTE9-FIM */
/* LOTE10-INICIO: anticonvulsivantes de manutenção, aciclovir oral e secnidazol na Pediatria. 8 itens: classe nova "Neurologia"
   (fenobarbital, valproato, carbamazepina, levetiracetam e oxcarbazepina, todos em receita de controle especial) e, em "Outros",
   aciclovir na varicela, aciclovir na gengivoestomatite herpética e secnidazol.
   A fotografia usa fotoLote2 e fotoTextosLote3 e confere tests/lote10-esperado.json e tests/lote10-textos.json. */
const LOTE10 = {
  INJ: [], EMERG: [], ALTA: [],
  PED: { "Fenobarbital oral": [[4, 3], [12, 36], [30, 108], [110, 200], [12, null]],
         "Ácido valproico / valproato de sódio": [[8, 12], [20, 72], [35, 120], [60, 180], [12, null]],
         "Carbamazepina": [[3.5, 0.5], [18, 60], [40, 144], [60, 180], [12, null]],
         "Levetiracetam": [[5, 4], [8, 6], [12, 36], [49.5, 150], [50, 150], [80, 200], [12, null]],
         "Oxcarbazepina": [[5, 3], [25, 96], [60, 180], [12, null]],
         "Aciclovir — varicela": [[10, 24], [12, 36], [20, 72], [45, 150], [12, null]],
         "Aciclovir — gengivoestomatite herpética": [[8, 11], [12, 36], [20, 72], [12, null]],
         "Secnidazol": [[12, 36], [30, 108], [70, 200], [12, null]] },
};
/* Escrito à mão a partir das fontes lidas em 21/12/2026: [classe, via, apresentações, nomes comerciais, etiquetas, idade mínima em meses, controle da receita]. */
const LOTE10_PED = {
  "Fenobarbital oral": ["Neurologia", "VO", "Gotas 40 mg/mL (1 gota = 1 mg) | Comprimido 100 mg", "Gardenal, Fenocris", "Receita de controle especial | Não suspender de uma vez", null, "c1"],
  "Ácido valproico / valproato de sódio": ["Neurologia", "VO", "Xarope 50 mg/mL (250 mg/5 mL) | Cápsula 250 mg (ácido valproico)", "Depakene, Epilenil, Lavie", "Receita de controle especial | Bula: contraindicado abaixo de 10 anos | Menor de 2 anos: risco maior de hepatotoxicidade fatal | Evitar em meninas e adolescentes que possam engravidar", null, "c1"],
  "Carbamazepina": ["Neurologia", "VO", "Suspensão oral 20 mg/mL (2%)", "Tegretol, Uni-Carbamaz", "Receita de controle especial | Erupção na pele: suspender e reavaliar | Pode piorar crises de ausência e mioclônicas", 1, "c1"],
  "Levetiracetam": ["Neurologia", "VO", "Solução oral 100 mg/mL", "Keppra, Etira", "Receita de controle especial | A partir de 50 kg: dose de adulto", 1, "c1"],
  "Oxcarbazepina": ["Neurologia", "VO", "Suspensão oral 60 mg/mL", "Trileptal, Oxcarb", "Receita de controle especial | Alergia à carbamazepina: 1 em 4 reage também", 1, "c1"],
  "Aciclovir — varicela": ["Outros", "VO", "Suspensão 40 mg/mL (200 mg/5 mL) | Comprimido 200 mg | Comprimido 400 mg", "HPMix, Zovirax", "Não é rotina na criança saudável: ver indicações | Começar nas primeiras 24 horas do exantema", 24, null],
  "Aciclovir — gengivoestomatite herpética": ["Outros", "VO", "Suspensão 40 mg/mL (200 mg/5 mL) | Comprimido 200 mg", "HPMix, Zovirax", "Começar nas primeiras 72 horas", 12, null],
  "Secnidazol": ["Outros", "VO", "Pó para suspensão oral 30 mg/mL (frascos de 15 e de 30 mL)", "", "Frasco de 15 mL serve até 15 kg; o de 30 mL, até 30 kg", null, null],
};
/* Contas feitas à mão: [item, apresentação, peso, idade em meses, opção de dose da receita, "c" = cartão ou "rx" = receita, esperado]. */
const U10 = " Uso contínuo: não interromper sem orientação médica.";
const LOTE10_CONTAS = [
  ["Fenobarbital oral", 0, 12, 36, 0, "c", "Dose: 36 – 48 mg | Volume: 0,9 – 1,2 mL | Gotas: 36 – 48 gotas | Frequência: 1x/dia, à noite | Total/dia: 36 – 48 mg"],   /* 3 a 4 mg/kg/dia; 40 mg/mL; 1 gota = 1 mg */
  ["Fenobarbital oral", 0, 12, 36, 0, "rx", "Fenobarbital 40 mg/mL, solução oral (gotas) => Dar 36 gotas por via oral 1 vez ao dia, à noite." + U10],
  ["Fenobarbital oral", 0, 110, 200, 0, "rx", "Fenobarbital 40 mg/mL, solução oral (gotas) => Dar 100 gotas por via oral 1 vez ao dia, à noite." + U10],   /* a receita para em 100 mg/dia */
  ["Fenobarbital oral", 0, 30, 108, 0, "rx", "Fenobarbital 40 mg/mL, solução oral (gotas) => Dar 90 gotas por via oral 1 vez ao dia, à noite." + U10],   /* 3 × 30 = 90 mg */
  ["Fenobarbital oral", 1, 60, 180, 0, "c", "Dose: 180 – 240 mg | Unidades: 1 comprimido (100 mg) — dose de início da receita, abaixo desta faixa | Frequência: 1x/dia, à noite | Total/dia: 180 – 240 mg"],   /* faixa da criança; a unidade sai da dose da receita (100 mg) */
  ["Fenobarbital oral", 1, 60, 180, 0, "rx", "Fenobarbital 100 mg, comprimido => Tomar 1 comprimido por via oral 1 vez ao dia, à noite." + U10],
  ["Fenobarbital oral", 1, 25, 96, 0, "rx", "Fenobarbital 100 mg, comprimido => [esta apresentação não se ajusta a 25 kg — escolher forma líquida]"],   /* 75 mg pedidos: 100 mg ficam 33% acima */
  ["Fenobarbital oral", 1, 30, 108, 0, "rx", "Fenobarbital 100 mg, comprimido => Tomar 1 comprimido por via oral 1 vez ao dia, à noite." + U10],   /* 90 a 120 mg */
  ["Fenobarbital oral", 1, 12, 36, 0, "rx", "Fenobarbital 100 mg, comprimido => [esta apresentação não se ajusta a 12 kg — escolher forma líquida]"],
  ["Ácido valproico / valproato de sódio", 0, 20, 72, 0, "c", "Dose: 100 – 600 mg | Volume: 2 – 12 mL | Frequência: 12/12 h | Total/dia: 200 – 1.200 mg"],   /* 10 a 60 mg/kg/dia em 2 tomadas */
  ["Ácido valproico / valproato de sódio", 0, 20, 72, 0, "rx", "Valproato de sódio 50 mg/mL, xarope => Dar 3 mL por via oral de 12 em 12 horas, após as refeições." + U10],   /* 15 × 20 ÷ 2 = 150 mg */
  ["Ácido valproico / valproato de sódio", 0, 20, 72, 1, "rx", "Valproato de sódio 50 mg/mL, xarope => Dar 2 mL por via oral de 12 em 12 horas, após as refeições." + U10],   /* 10 × 20 ÷ 2 = 100 mg */
  ["Ácido valproico / valproato de sódio", 0, 70, 200, 0, "c", "Dose: 350 – 1.500 mg | Volume: 7 – 30 mL | Frequência: 12/12 h | Total/dia: 700 – 3.000 mg"],   /* teto de 3.000 mg/dia */
  ["Ácido valproico / valproato de sódio", 1, 35, 120, 0, "rx", "Ácido valproico 250 mg, cápsula => Tomar 1 cápsula por via oral de 12 em 12 horas, após as refeições." + U10],   /* 262,5 mg pedidos, 250 mg dados */
  ["Ácido valproico / valproato de sódio", 1, 20, 72, 0, "rx", "Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 20 kg — escolher forma líquida]"],   /* 150 mg pedidos: 250 mg seriam 25 mg/kg/dia */
  ["Carbamazepina", null, 18, 60, 0, "c", "Dose: 30 – 120 mg | Volume: 1,5 – 6 mL | Frequência: 8/8 h | Total/dia: 90 – 360 mg"],   /* 5 a 20 mg/kg/dia em 3 tomadas */
  ["Carbamazepina", null, 18, 60, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1,5 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 5 × 18 ÷ 3 = 30 mg */
  ["Carbamazepina", null, 30, 100, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1,6 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 50 mg pedidos; até 11 anos, 100 mg/dia = 33,3 mg (1,67 mL), sem arredondar para cima */
  ["Carbamazepina", null, 30, null, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1,6 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* sem idade: o teto menor */
  ["Carbamazepina", null, 60, 180, 0, "c", "Dose: 100 – 333 mg | Volume: 5 – 16,7 mL | Frequência: 8/8 h | Total/dia: 300 – 1.000 mg"],   /* teto de 1.000 mg/dia */
  ["Carbamazepina", null, 60, 180, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 3 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 12 anos ou mais: 200 mg/dia = 66,7 mg (3,33 mL); meio mL abaixo dá 3 mL */
  /* abaixo de 4 anos a bula inicia com 20 a 60 mg/dia: teto de 20 mg por tomada */
  ["Carbamazepina", null, 15, 47, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 25 mg pedidos, 20 mg dados */
  ["Carbamazepina", null, 15, 48, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1,3 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 4 anos: 25 mg = 1,25 mL */
  ["Carbamazepina", null, 8, 12, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 0,7 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 13,3 mg */
  /* borda dos 12 anos (144 meses): com 30 kg, 5 mg/kg/dia = 50 mg por tomada; até 143 meses o teto é 33,3 mg, a partir de 144 meses é 66,7 mg */
  ["Carbamazepina", null, 30, 143, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 1,6 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 11 anos e 11 meses: ainda 100 mg/dia */
  ["Carbamazepina", null, 30, 144, 0, "rx", "Carbamazepina 20 mg/mL, suspensão oral => Dar 2,5 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10],   /* 12 anos: 50 mg cabem nos 200 mg/dia */
  /* bordas da trava de 25% da forma sólida (a conta é: unidades × mg contra a dose pedida) */
  ["Ácido valproico / valproato de sódio", 1, 40, 144, 1, "rx", "Ácido valproico 250 mg, cápsula => Tomar 1 cápsula por via oral de 12 em 12 horas, após as refeições." + U10],   /* 200 mg pedidos, 250 mg dados: exatamente 25% acima, ainda serve */
  ["Ácido valproico / valproato de sódio", 1, 44, 150, 0, "rx", "Ácido valproico 250 mg, cápsula => Tomar 1 cápsula por via oral de 12 em 12 horas, após as refeições." + U10],   /* 330 mg pedidos, 250 mg dados: 24,2% abaixo */
  ["Ácido valproico / valproato de sódio", 1, 45, 150, 0, "rx", "Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 45 kg — escolher forma líquida]"],   /* 337,5 mg pedidos: 1 cápsula fica 25,9% abaixo */
  ["Ácido valproico / valproato de sódio", 1, 39, 144, 1, "rx", "Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 39 kg — escolher forma líquida]"],   /* 195 mg pedidos: 1 cápsula fica 28,2% acima */
  ["Fenobarbital oral", 1, 27, 100, 0, "rx", "Fenobarbital 100 mg, comprimido => Tomar 1 comprimido por via oral 1 vez ao dia, à noite." + U10],   /* 81 mg pedidos: 23,5% acima */
  ["Fenobarbital oral", 1, 26.5, 100, 0, "rx", "Fenobarbital 100 mg, comprimido => [esta apresentação não se ajusta a 26,5 kg — escolher forma líquida]"],   /* 79,5 mg pedidos: 25,8% acima */
  ["Levetiracetam", null, 5, 4, 0, "c", "Dose: 35 – 105 mg | Volume: 0,35 – 1,1 mL | Frequência: 12/12 h | Total/dia: 70 – 210 mg"],   /* menos de 6 meses: 7 a 21 mg/kg por tomada; 1,05 mL aparece como 1,1 */
  ["Levetiracetam", null, 5, 4, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 0,4 mL por via oral de 12 em 12 horas." + U10],
  /* aviso da receita sem idade: só abaixo de 10 kg e só quando a idade falta */
  ["Levetiracetam", null, 9.5, null, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 1 mL por via oral de 12 em 12 horas." + U10 + "\n   [idade não informada: abaixo de 6 meses a dose inicial é de 7 mg/kg por tomada]"],   /* 95 mg = 0,95 mL */
  ["Levetiracetam", null, 10, null, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 1 mL por via oral de 12 em 12 horas." + U10],   /* 10 kg: sem aviso */
  ["Levetiracetam", null, 9.5, 4, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 0,7 mL por via oral de 12 em 12 horas." + U10],   /* com idade (4 meses): 7 mg/kg = 66,5 mg, sem aviso */
  ["Levetiracetam", null, 12, 36, 0, "c", "Dose: 120 – 360 mg | Volume: 1,2 – 3,6 mL | Frequência: 12/12 h | Total/dia: 240 – 720 mg"],   /* 10 a 30 mg/kg por tomada */
  ["Levetiracetam", null, 12, 36, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 1,2 mL por via oral de 12 em 12 horas." + U10],
  ["Levetiracetam", null, 49.5, 150, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 5 mL por via oral de 12 em 12 horas." + U10],
  ["Levetiracetam", null, 50, 150, 0, "c", "Dose: 500 – 1.500 mg | Volume: 5 – 15 mL | Frequência: 12/12 h | Total/dia: 1.000 – 3.000 mg"],   /* a partir de 50 kg, dose de adulto */
  ["Levetiracetam", null, 80, 200, 0, "c", "Dose: 500 – 1.500 mg | Volume: 5 – 15 mL | Frequência: 12/12 h | Total/dia: 1.000 – 3.000 mg"],
  ["Levetiracetam", null, 80, 200, 0, "rx", "Levetiracetam 100 mg/mL, solução oral => Dar 5 mL por via oral de 12 em 12 horas." + U10],
  ["Oxcarbazepina", null, 25, 96, 0, "c", "Dose: 100 – 575 mg | Volume: 1,7 – 9,6 mL | Frequência: 12/12 h | Total/dia: 200 – 1.150 mg"],   /* 8 a 46 mg/kg/dia em 2 tomadas; 60 mg/mL */
  ["Oxcarbazepina", null, 25, 96, 0, "rx", "Oxcarbazepina 60 mg/mL, suspensão oral => Dar 1,7 mL por via oral de 12 em 12 horas." + U10],
  ["Oxcarbazepina", null, 25, 96, 1, "rx", "Oxcarbazepina 60 mg/mL, suspensão oral => Dar 2 mL por via oral de 12 em 12 horas." + U10],   /* 125 mg = 2,08 mL */
  ["Oxcarbazepina", null, 60, 180, 0, "c", "Dose: 240 – 1.200 mg | Volume: 4 – 20 mL | Frequência: 12/12 h | Total/dia: 480 – 2.400 mg"],   /* teto de 2.400 mg/dia */
  ["Oxcarbazepina", null, 80, 200, 0, "rx", "Oxcarbazepina 60 mg/mL, suspensão oral => Dar 5 mL por via oral de 12 em 12 horas." + U10],   /* 320 mg pedidos; dose inicial do adulto, 300 mg */
  ["Oxcarbazepina", null, 70, 200, 1, "rx", "Oxcarbazepina 60 mg/mL, suspensão oral => Dar 5 mL por via oral de 12 em 12 horas." + U10],   /* 350 mg pedidos */
  ["Aciclovir — varicela", 0, 12, 36, 0, "c", "Dose: 240 mg | Volume: 6 mL | Frequência: 6/6 h por 5 dias | Total/dia: 960 mg"],   /* 20 mg/kg por dose */
  ["Aciclovir — varicela", 0, 12, 36, 0, "rx", "Aciclovir 40 mg/mL, suspensão oral — 120 mL no total => Dar 6 mL por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela", 0, 45, 150, 0, "rx", "Aciclovir 40 mg/mL, suspensão oral — 400 mL no total => Dar 20 mL por via oral de 6 em 6 horas por 5 dias."],   /* teto de 800 mg */
  ["Aciclovir — varicela", 1, 10, 24, 0, "rx", "Aciclovir 200 mg, comprimido — 20 comprimidos => Tomar 1 comprimido por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela", 2, 20, 72, 0, "rx", "Aciclovir 400 mg, comprimido — 20 comprimidos => Tomar 1 comprimido por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela", 2, 45, 150, 0, "rx", "Aciclovir 400 mg, comprimido — 40 comprimidos => Tomar 2 comprimidos por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — gengivoestomatite herpética", 0, 12, 36, 0, "c", "Dose: 180 mg | Volume: 4,5 mL | Frequência: 5x/dia por 7 dias | Total/dia: 900 mg"],   /* 15 mg/kg por dose */
  ["Aciclovir — gengivoestomatite herpética", 0, 12, 36, 0, "rx", "Aciclovir 40 mg/mL, suspensão oral — 158 mL no total => Dar 4,5 mL por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Aciclovir — gengivoestomatite herpética", 0, 20, 72, 0, "rx", "Aciclovir 40 mg/mL, suspensão oral — 175 mL no total => Dar 5 mL por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],   /* teto de 200 mg */
  ["Aciclovir — gengivoestomatite herpética", 1, 20, 72, 0, "rx", "Aciclovir 200 mg, comprimido — 35 comprimidos => Tomar 1 comprimido por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Secnidazol", null, 12, 36, 0, "c", "Dose: 360 mg | Volume: 12 mL | Frequência: dose única | Total/dia: 360 mg"],   /* 30 mg/kg = 1 mL/kg */
  ["Secnidazol", null, 12, 36, 0, "rx", "Secnidazol 30 mg/mL, pó para suspensão oral => Dar 12 mL por via oral em dose única, à noite, após a refeição."],
  ["Secnidazol", null, 70, 200, 0, "rx", "Secnidazol 30 mg/mL, pó para suspensão oral => Dar 66,5 mL por via oral em dose única, à noite, após a refeição."],   /* teto de 2 g = 66,7 mL */
];
/* Para a varredura, escrito à mão: [item, apresentação líquida, mg/mL, tomadas por dia, mg/kg/dia de cada opção da receita, teto por tomada em mg, dose fixa?, dias]. */
/* O teto por tomada pode ser um par [para 24 meses, para 150 meses] (as duas idades da varredura). */
const LOTE10_LIQ = [
  ["Fenobarbital oral", 0, 40, 1, [3], 100, false, null],
  ["Ácido valproico / valproato de sódio", 0, 50, 2, [15, 10], 1500, false, null],
  ["Carbamazepina", null, 20, 3, [5], [60 / 3, 200 / 3], false, null],   /* as idades da varredura são 24 meses (abaixo de 4 anos) e 150 meses */
  ["Oxcarbazepina", null, 60, 2, [8, 10], 300, false, null],
  ["Aciclovir — varicela", 0, 40, 4, [80], 800, true, 5],
  ["Aciclovir — gengivoestomatite herpética", 0, 40, 5, [75], 200, true, 7],
  ["Secnidazol", null, 30, 1, [30], 2000, true, null],
];
const LOTE10_OBS = {
  "Fenobarbital oral": ["crianças 3 a 4 mg/kg/dia", "até 300 mg/dia", "1 gota = 1 mg", "Contraindicado na porfiria", "meninas e mulheres em idade fértil", "A interrupção abrupta pode desencadear crises e estado de mal", "Reduz o efeito do anticoncepcional hormonal", "adultos, 2 a 3 mg/kg/dia", "ajustar a dose só depois de 15 dias", "A receita sai com 3 mg/kg/dia, limitada a 100 mg/dia", "iniciar com 50 mg/dia e subir 50 mg/dia por semana", "vitamina D (1.200 a 2.000 UI/dia)", "contêm álcool", "Stevens-Johnson, necrólise epidérmica tóxica, DRESS", "O comprimido só entra na receita quando fica a até 25% da dose escolhida", "acima de cerca de 33 kg a receita fica abaixo da faixa do cartão", "acima de 50 kg, abaixo também da faixa do adulto da bula"],
  "Ácido valproico / valproato de sódio": ["iniciar com 10 a 15 mg/kg/dia", "aumentar 5 a 10 mg/kg/dia por semana", "máximo de 60 mg/kg/dia", "até 3.000 mg/dia", "Abaixo de 2 anos o risco de hepatotoxicidade fatal é consideravelmente maior", "distúrbios do ciclo da ureia", "Alpers-Huttenlocher", "podem ser pancreatite", "só se não houver alternativa e com especialista", "Não suspender de uma vez", "só entra na receita quando fica a até 25% da dose escolhida", "(15 nas crises de ausência), em pelo menos 2 tomadas", "em 2 tomadas, após a alimentação", "O cartão mostra a faixa inteira (10 a 60 mg/kg/dia)", "na suspeita dela abaixo de 2 anos", "A bula do Depakene contraindica o uso abaixo de 10 anos", "iniciar com 250 mg/dia e subir 250 mg/dia a cada 3 dias", "deficiência primária de carnitina", "Não associar a carbapenêmicos", "trombocitopenia e hiperamonemia"],
  "Carbamazepina": ["10 a 20 mg/kg/dia", "abaixo de 6 anos, iniciar com 5 a 10 mg/kg/dia", "até 35 mg/kg/dia", "de 6 a 12 anos, iniciar com 100 mg/dia", "até 600 a 1.000 mg/dia", "contraindicada antes de 4 semanas de vida", "Reduz o efeito do anticoncepcional hormonal", "hiponatremia", "Não suspender de uma vez", "aumentar 5 a 10 mg/kg/dia por semana", "aumentar 100 mg/dia por semana", "dar em 3 a 4 tomadas", "O cartão mostra de 5 a 20 mg/kg/dia", "em geral não funciona nas crises de ausência e mioclônicas e pode piorá-las", "iniciar com 20 a 60 mg/dia até 4 anos e com 100 mg/dia acima de 4 anos", "máximo de 35 mg/kg/dia até 6 anos e de 1.000 mg/dia de 6 a 15 anos", "adultos, iniciar com 200 mg/dia", "limitada a 60 mg/dia abaixo de 4 anos (teto da bula), a 100 mg/dia de 4 a 11 anos (ou sem idade informada) e a 200 mg/dia a partir de 12 anos", "bloqueio atrioventricular", "depressão da medula óssea ou porfiria hepática", "alergia a antidepressivos tricíclicos e junto com inibidores da MAO", "HLA-B*1502 ou HLA-A*3101", "Agranulocitose e anemia aplástica", "ver o cartão do adulto"],
  "Levetiracetam": ["de 1 a menos de 6 meses, iniciar com 7 mg/kg de 12 em 12 horas", "até 21 mg/kg de 12 em 12 horas", "iniciar com 10 mg/kg de 12 em 12 horas", "até 30 mg/kg de 12 em 12 horas", "a partir de 50 kg, dose de adulto (iniciar com 500 mg de 12 em 12 horas, até 3.000 mg/dia)", "Em monoterapia a bula só indica a partir de 16 anos", "Ajustar a dose na insuficiência renal", "Não suspender de uma vez", "subir no máximo 7 mg/kg por tomada a cada 2 semanas", "de 6 meses a 17 anos com menos de 50 kg", "subir no máximo 10 mg/kg por tomada a cada 2 semanas", "A partir de 50 kg o cartão mostra a faixa do adulto (500 a 1.500 mg de 12 em 12 horas)", "irritabilidade, agressividade", "ideação suicida", "Sem idade informada, o cartão e a receita usam a dose de 6 meses em diante"],
  "Oxcarbazepina": ["iniciar com 8 a 10 mg/kg/dia em 2 tomadas", "manutenção usual de 30 a 46 mg/kg/dia", "máximo de 60 mg/kg/dia", "entre 600 e 2.400 mg/dia", "hiponatremia", "cerca de 25% de chance de reagir também à oxcarbazepina", "Reduz o efeito do anticoncepcional hormonal", "iniciar com metade da dose", "Não suspender de uma vez", "em crianças (acima de 1 mês)", "O cartão mostra de 8 a 46 mg/kg/dia", "limitada a 600 mg/dia (5 mL de 12 em 12 horas)", "ascendência asiática"],
  "Aciclovir — varicela": ["20 mg/kg por dose, 4 vezes ao dia, por 5 dias", "no máximo 800 mg por dose", "acima de 40 kg, dose de adulto: 800 mg 4 vezes ao dia", "não estabelece a segurança abaixo de 2 anos", "não é indicado para quem não tem risco de agravamento", "o que difere do rótulo", "Manter boa hidratação", "«exceto para aquelas com idade inferior a 12 anos, portadoras de doença dermatológica crônica, pessoas com pneumopatias crônicas»", "a frase é ambígua quanto à idade", "O Guia escreve 20 mg/kg por dose 5 vezes ao dia, com máximo de 800 mg/dia", "A bula brasileira do aciclovir oral é para maiores de 6 anos e não traz a varicela entre as indicações", "Abaixo de 2 anos o aciclovir oral não tem segurança estabelecida (rótulo americano). Recém-nascido, imunodeprimido ou caso grave: aciclovir venoso", "reduzir a dose na insuficiência renal", "Suspensão: só HPMix (frascos de 60 e 125 mL); o Zovirax oral é comprimido de 200 mg"],
  "Aciclovir — gengivoestomatite herpética": ["15 mg/kg por dose, 5 vezes ao dia, por 7 dias", "nas primeiras 72 horas", "crianças de 1 a 6 anos", "Imunodeprimido ou caso grave: aciclovir venoso", "O teto de 200 mg por dose vem da bula brasileira", "idade média de 2 anos, com 200 mg 5 vezes ao dia por 5 a 7 dias", "acima de 13 kg a criança recebe menos de 15 mg/kg por dose", "A bula brasileira é para maiores de 6 anos", "reduzir a dose na insuficiência renal", "Suspensão: só HPMix"],
  "Secnidazol": ["30 mg/kg em dose única (1 mL/kg da suspensão), no máximo 2 g", "Amebíase hepática: 30 mg/kg/dia por 5 a 7 dias", "desprezar a sobra", "Acima de 30 kg a dose passa de um frasco", "Contraindicado na alergia a imidazólicos", "Evitar álcool", "agitar por 1 minuto", "comprimido de 1.000 mg (2 g a partir de cerca de 67 kg)", "na suspeita de gravidez, no primeiro trimestre da gestação e na amamentação", "o Secnidal é comprimido de 1.000 mg"],
};
/* Trecho principal da fonte e do "não verificado" de cada item. */
const LOTE10_NV = {
  "Fenobarbital oral": ["Bula Gardenal", "Se há PCDT de Epilepsia posterior ao de 2018/2021", "o teto de 100 mg/dia na receita é escolha deste aplicativo (entre a dose inicial do PCDT e a faixa de adulto da bula)"],
  "Ácido valproico / valproato de sódio": ["Bula Depakene", "Se há PCDT de Epilepsia posterior ao de 2018/2021"],
  "Carbamazepina": ["Bula Tegretol", "cobre só os comprimidos", "o limite de 12 anos para a dose inicial de 200 mg/dia é leitura deste aplicativo do PCDT (que fala em 6 a 12 anos e em adultos)"],
  "Levetiracetam": ["Bula Keppra", "Se há PCDT de Epilepsia posterior ao de 2018/2021"],
  "Oxcarbazepina": ["Bula Trileptal", "versão para o paciente"],
  "Aciclovir — varicela": ["Rótulo americano do aciclovir suspensão oral (DailyMed)", "o Guia foi lido na 6ª edição revisada (2024)"],
  "Aciclovir — gengivoestomatite herpética": ["doi:10.1136/bmj.314.7097.1800", "Texto integral do ensaio (só o resumo); se o ensaio usou teto por dose (o resumo não cita)"],
  "Secnidazol": ["Bula Secnidazol EMS", "Idade mínima (a cópia da bula não traz)"],
};

/* Trechos da fonte de cada item, escritos à mão: laboratório da bula lida, norma e situação na RENAME. */
const LOTE10_FONTE = {
  "Fenobarbital oral": ["Bula Gardenal (cópia em agregador)", "PCDT de Epilepsia (Portaria Conjunta nº 17/2018, com alteração de 2021)", "RENAME 2024 (solução oral de 40 mg/mL e comprimido de 100 mg, componente Básico)"],
  "Ácido valproico / valproato de sódio": ["Bula Depakene (Abbott, cópia em agregador)", "PCDT de Epilepsia (Portaria Conjunta nº 17/2018, com alteração de 2021)", "RENAME 2024 (xarope e solução de 50 mg/mL e cápsula de 250 mg, componente Básico)", "registros e tabela de preços da Anvisa (nomes comerciais)"],
  "Carbamazepina": ["Bula Tegretol (Novartis: cópia em agregador e versão para o profissional de 11/2025, comprimidos)", "PCDT de Epilepsia (Portaria Conjunta nº 17/2018, com alteração de 2021)", "RENAME 2024 (suspensão de 20 mg/mL, componente Básico)"],
  "Levetiracetam": ["Bula Keppra (UCB, cópia em agregador)", "PCDT de Epilepsia (Portaria Conjunta nº 17/2018, com alteração de 2021)", "RENAME 2024 (solução oral de 100 mg/mL, componente Especializado)"],
  "Oxcarbazepina": ["Bula Trileptal (Novartis, cópia em agregador)", "Não consta na RENAME 2024"],
  "Aciclovir — varicela": ["Guia de Vigilância em Saúde (capítulo de varicela e herpes-zóster)", "bula aciclovir comprimidos (Sandoz, profissional)", "tabela de preços da Anvisa (apresentações)", "Na RENAME 2024 consta só o comprimido de 200 mg (componente Básico)"],
  "Aciclovir — gengivoestomatite herpética": ["Amir e cols., BMJ 1997", "bula aciclovir comprimidos (Sandoz, profissional)", "Na RENAME 2024 consta só o comprimido de 200 mg (componente Básico)"],
  "Secnidazol": ["Bula Secnidazol EMS (cópia em agregador)", "tabela de preços da Anvisa (apresentações)", "Não consta na RENAME 2024"],
};

async function testeLote10(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote10-esperado.json", await page.evaluate(fotoLote2, LOTE10), 60, "lote 10: classe, via, apresentações, cartões e receitas dos 8 itens batem com o conteúdo revisado");
  compara("lote10-textos.json", await page.evaluate(fotoTextosLote3, LOTE10), 30, "lote 10: cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, PEDX, CONTAS, LIQ, OBS, NV, FONTE]) => {
    const sai = {}, ped = n => MEDS.filter(x => x.nome === n)[0], PED = Object.keys(L.PED);
    sai.faltam = PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const limpa = () => { [selecionados, alvoSel, apSel, durSel, opSel].forEach(o => Object.keys(o).forEach(k => { delete o[k]; })); };
    const ef = (n, k, a) => { limpa(); if (a) alvoSel[n] = a; const m = efetivo(ped(n), ped(n).aps ? k : null); limpa(); return m; };
    const cartao = (n, k, w, i, a) => calcular(ef(n, k, a), w, i).linhas.map(l => l.join(": ")).join(" | ");
    const rx = (n, k, w, i, a) => { const it = itemReceita(ef(n, k, a), w, i); return it.titulo + " => " + it.texto; };
    const num = t => parseFloat(String(t).replace(/\./g, "").replace(",", "."));
    sai.ped = []; sai.nPed = Object.keys(PEDX).length;
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", "), (m0.tags || []).join(" | "), m0.idadeMin == null ? null : m0.idadeMin, m0.rx.ctrl || null];
      ["classe", "via", "apresentação", "nomes comerciais", "etiquetas", "idade mínima", "controle"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); });
      (m0.aps || [null]).forEach((a, k) => { if ((efetivo(m0, m0.aps ? k : null).rx.ctrl || null) !== e[6]) sai.ped.push(n + " [" + k + "]: controle da apresentação"); }); });
    sai.contas = []; sai.nContas = CONTAS.length;
    CONTAS.forEach(c => { const v = c[5] === "rx" ? rx(c[0], c[1], c[2], c[3], c[4]) : cartao(c[0], c[1], c[2], c[3], c[4]); if (v !== c[6]) sai.contas.push(c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m, opção " + c[4] + " (" + c[5] + "): veio «" + v + "»"); });
    /* Varredura de 3 a 100 kg, de meio em meio quilo: a dose que sai na receita líquida é comparada com a conta feita da tabela escrita à mão
       (mg/kg/dia ÷ tomadas, com o teto), nunca com a fórmula do aplicativo. Tolerância: o passo da seringa (0,1 mL abaixo de 2 mL; 0,5 mL acima).
       Nos itens de dose fixa a receita nunca passa da dose e nunca fica mais de 10% abaixo. */
    sai.var = []; sai.nVar = 0;
    const PESOS = []; for (let w = 3; w <= 100; w += 0.5) PESOS.push(w);
    LIQ.forEach(t => { const n = t[0], k = t[1], conc = t[2], div = t[3];
      t[4].forEach((mgkg, a) => PESOS.forEach(w => [24, 150].forEach(i => { sai.nVar++;
        const teto = typeof t[5] === "number" ? t[5] : t[5][i >= 144 ? 1 : 0];
        const alvo = Math.min(mgkg * w / div, teto), ml = alvo / conc, tx = rx(n, k, w, i, a), onde = n + " " + w + " kg, opção " + a + ": ";
        if (n === "Fenobarbital oral") { const g = /Dar (\d+) gotas por via oral/.exec(tx); if (!g || Math.abs(+g[1] - alvo) > 0.5 + 1e-6) sai.var.push(onde + "«" + tx.slice(-110) + "», esperado " + alvo + " gotas"); return; }
        const m = /Dar ([\d.,]+) mL por via oral/.exec(tx), v = m ? num(m[1]) : NaN;
        /* quando o arredondamento passaria do teto, a receita arredonda para baixo e pode perder até 10% (meio mL abaixo) */
        const ok = t[6] ? v <= ml * 1.0001 && v >= ml * 0.9 - 1e-9 : (Math.abs(v - ml) <= (ml < 2 ? 0.05 : 0.25) + 1e-6 || ((ml >= 2 ? Math.round(ml * 2) / 2 : Math.round(ml * 10) / 10) * conc > teto * 1.0001 && v <= ml && v >= ml * 0.9 - 1e-9)) && v * conc <= teto * 1.0001;
        if (!ok) sai.var.push(onde + "«" + tx.slice(-110) + "», esperado perto de " + ml.toFixed(2) + " mL");
        if (t[7]) { const tot = /— ([\d.]+) mL no total/.exec(tx); if (!tot || num(tot[1]) !== Math.ceil(v * div * t[7] - 1e-9)) sai.var.push(onde + "total «" + tx.slice(0, 70) + "», esperado " + Math.ceil(v * div * t[7] - 1e-9)); }
      })));
    });
    /* Levetiracetam, por conta própria: 7 mg/kg por tomada abaixo de 6 meses, 10 mg/kg de 6 meses em diante e 500 mg a partir de 50 kg; nunca mais que 500 mg */
    PESOS.forEach(w => [[3, 7], [5.9, 7], [6, 10], [150, 10], [null, 10]].forEach(x => { sai.nVar++;
      const mg = w >= 50 ? 500 : x[1] * w, m = /Dar ([\d.,]+) mL por via oral de 12 em 12 horas\./.exec(rx("Levetiracetam", null, w, x[0], 0)), v = m ? num(m[1]) : NaN;
      if (!(Math.abs(v - mg / 100) <= (mg / 100 < 2 ? 0.05 : 0.25) + 1e-6) || v > 5) sai.var.push("Levetiracetam " + w + " kg, " + x[0] + " m: " + v + " mL, esperado " + mg / 100);
      const c = cartao("Levetiracetam", null, w, x[0], 0), f = /^Dose: ([\d.,]+) – ([\d.,]+) mg/.exec(c), ea = w >= 50 ? 500 : (x[1] === 7 ? 7 : 10) * w, eb = Math.min(w >= 50 ? 1500 : (x[1] === 7 ? 21 : 30) * w, 1500);
      if (!f || Math.abs(num(f[1]) - ea) > Math.max(0.5, ea * 0.006) || Math.abs(num(f[2]) - eb) > Math.max(0.5, eb * 0.006)) sai.var.push("Levetiracetam " + w + " kg, " + x[0] + " m: cartão «" + c.slice(0, 40) + "», esperado " + ea + " a " + eb);
    }));
    /* Forma sólida de anticonvulsivante: quando a receita sai em comprimido ou cápsula, a dose dada fica a até 25% da pedida */
    sai.sol = []; sai.nSol = 0; sai.nSolOk = 0;
    /* [item, apresentação, mg da unidade, tomadas, opções em mg/kg/dia, mínimo e máximo da faixa em mg/kg/dia, teto em mg/dia] — escrito à mão.
       A unidade tem de sair se, e só se, a conta da tabela disser que cabe: a 25% da dose pedida e dentro da faixa do cartão (85% do mínimo a 110% do máximo). */
    /* [item, apresentação, mg da unidade, tomadas, opções em mg/kg/dia, mínimo e máximo da faixa em mg/kg/dia, teto em mg/dia, teto da dose da receita em mg/dia] */
    [["Ácido valproico / valproato de sódio", 1, 250, 2, [15, 10], 10, 60, 3000, Infinity], ["Fenobarbital oral", 1, 100, 1, [3], 3, 4, 300, 100]].forEach(t => t[4].forEach((mgkg, a) => PESOS.forEach(w => { sai.nSol++;
      const fa = Math.min(t[5] * w, t[7]) / t[3], fb = Math.min(t[6] * w, t[7]) / t[3], ped2 = Math.min(Math.max(mgkg * w / t[3], fa), fb, t[8] / t[3]), nEsp = Math.round(ped2 / t[2]), dEsp = nEsp * t[2];
      const cabe = nEsp >= 1 && Math.abs(dEsp - ped2) <= ped2 * 0.25 + 1e-6 && dEsp >= Math.min(fa, ped2) * 0.85 && dEsp <= fb * 1.1;
      const pedido = ped2, tx = rx(t[0], t[1], w, 150, a), m = /Tomar (\d+) (?:cápsulas?|comprimidos?) /.exec(tx), c = cartao(t[0], t[1], w, 150, a);
      if (m) { sai.nSolOk++; if (Math.abs(+m[1] * t[2] - pedido) > pedido * 0.25 + 1e-6) sai.sol.push(t[0] + " " + w + " kg, opção " + a + ": " + m[1] + " un para " + pedido.toFixed(0) + " mg"); if (c.indexOf("Unidades: " + m[1] + " ") < 0) sai.sol.push(t[0] + " " + w + " kg: cartão e receita divergem"); }
      else if (!/não se ajusta a .* kg — escolher forma líquida/.test(tx) || !/Unidades: não se ajusta a este peso/.test(c)) sai.sol.push(t[0] + " " + w + " kg, opção " + a + ": «" + tx.slice(-80) + "»");
      if (cabe !== !!m || (m && +m[1] !== nEsp)) sai.sol.push(t[0] + " " + w + " kg, opção " + a + ": pela tabela " + (cabe ? nEsp + " un" : "não cabe") + ", veio «" + tx.slice(0, 40) + "»");
    })));
    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(n => OBS[n].forEach(t => { sai.nObs++; if (ped(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.semObs = PED.filter(n => !OBS[n]);
    sai.nv = []; sai.nNv = Object.keys(NV).length;
    PED.forEach(n => { const m0 = ped(n), e = NV[n] || []; if ((m0.fonte || "").indexOf(e[0]) < 0) sai.nv.push(n + " (fonte)"); e.slice(1).concat(e.length < 2 ? [undefined] : []).forEach(t => { if (t == null || (m0.nv || "").indexOf(t) < 0) sai.nv.push(n + " (não verificado): «" + t + "»"); }); });   /* depois da fonte, um ou mais trechos do não verificado */
    sai.fonte = []; sai.nFonte = 0;
    PED.forEach(n => (FONTE[n] || [""]).forEach(t => { sai.nFonte++; if (!t || (ped(n).fonte || "").indexOf(t) < 0) sai.fonte.push(n + ": falta «" + t + "»"); }));
    sai.vazios = PED.filter(n => { const m0 = ped(n); return !m0.obs || !m0.fonte || !m0.nv || !m0.rx || usoUnidadePed(m0); });
    /* Receita: os anticonvulsivantes saem na parte de controle especial, no máximo 3 substâncias por receita; aciclovir e secnidazol, na comum */
    limpa(); PED.forEach(n => { selecionados[n] = true; });
    sai.partes = partesReceita(20, 72).map(p => p.id + " :: " + p.titulo + " :: " + p.texto);
    limpa(); selecionados["Carbamazepina"] = true; selecionados["A:Carbamazepina|1"] = true; selecionados["Levetiracetam"] = true; selecionados["Oxcarbazepina"] = true;
    sai.mesma = partesReceita(40, 144).map(p => p.id + " :: " + p.titulo + " :: " + (p.texto.match(/\n\d\) [^\n]+/g) || []).join("")).join(" ## ");
    limpa(); selecionados["Levetiracetam"] = true; selecionados["Carbamazepina"] = true;
    sai.idade = partesReceita(4, 0.5).map(p => p.id + " :: " + p.texto).join(" ## ");
    sai.semPeso = partesReceita(null, null).map(p => p.id + " :: " + p.texto).join(" ## ");
    /* O ramo de notificação B da Pediatria ainda não tem item: confere com um item postiço, retirado em seguida */
    limpa(); MEDS.push({ cat: "Neurologia", nome: "Postiço de teste", via: "VO", apres: "Solução 1 mg/mL", modo: "dia", min: 1, max: 1, conc: 1, div: 1, freq: "1x/dia", rx: { nome: "Postiço 1 mg/mL, solução oral", alvo: 1, ctrl: "b1", int: "1 vez ao dia" } });
    selecionados["Postiço de teste"] = true; selecionados["Secnidazol"] = true; selecionados["Oxcarbazepina"] = true;
    sai.b1 = partesReceita(10, 24).map(p => p.id + " :: " + p.titulo + " :: " + (p.texto.match(/\n\d\) [^\n]+/g) || []).join("")).join(" ## ");
    MEDS.pop(); limpa();
    const nomes = MEDS.map(m => m.nome), pos = n => nomes.indexOf(n);
    sai.ordem = [pos("Fenobarbital oral") - pos("Tobramicina colírio"), PED.slice(0, 5).every((n, k) => pos(n) === pos(PED[0]) + k), MEDS[pos(PED[0]) - 1].cat, pos("Ivermectina") - pos("Secnidazol"), PED.slice(5).every((n, k) => pos(n) === pos(PED[5]) + k)].join(" / ");
    const cats = []; MEDS.forEach(m => { if (cats.indexOf(m.cat) < 0) cats.push(m.cat); });
    sai.n = MEDS.length + "/" + TOPICOS.length + "/" + ADULTO.length; sai.cats = cats.length + ": " + cats.join(", ");
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !MEDS.some(m => m.nome === k) && !ADULTO.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    /* Tecnid e Valpakine têm registro inativo na Anvisa: saem também dos cartões do adulto */
    sai.marcasAdu = ADULTO.filter(m => m.nome === "Secnidazol" || m.nome === "Ácido valproico / valproato de sódio").map(m => m.nome + ": " + marcasDe(m).join(", ")).sort().join(" / ");
    sai.inativas = MEDS.concat(ADULTO).filter(m => marcasDe(m).some(x => /^(Tecnid|Valpakine)$/.test(x))).map(m => m.nome).join(", ");
    /* a trava da forma sólida (rx.perto) só existe nos dois itens deste lote: nenhum item antigo muda */
    sai.perto = MEDS.concat(ADULTO).filter(m => (m.rx && m.rx.perto) || (m.aps || []).some(a => a.rx && a.rx.perto)).map(m => m.nome).join(", ");
    sai.maxAlvo = MEDS.concat(ADULTO).filter(m => (m.rx && m.rx.maxAlvo != null) || (m.aps || []).some(a => a.rx && a.rx.maxAlvo != null)).map(m => m.nome).join(", ");
    /* porIdade com peso: só o levetiracetam olha o peso; nos demais a faixa não muda com ele */
    sai.porPeso = MEDS.filter(m => m.porIdade && [0, 3, 24, 150].some(i => JSON.stringify(m.porIdade(i, 10)) !== JSON.stringify(m.porIdade(i, 80)))).map(m => m.nome).join(", ");
    /* a faixa do adulto (1.000 a 3.000 mg/dia) é o próprio teto: w × (3000 ÷ w) não pode acender "Dose máxima atingida" por arredondamento (acendia em 79 e 82,5 kg) */
    sai.levTeto = []; sai.nLevTeto = 0;
    for (let d = 30; d <= 1500; d++) [3, 150, null].forEach(i => { sai.nLevTeto++; if (calcular(ef("Levetiracetam", null, 0), d / 10, i).teto) sai.levTeto.push(d / 10 + " kg/" + i + " m"); });
    return sai;
  }, [LOTE10, LOTE10_PED, LOTE10_CONTAS, LOTE10_LIQ, LOTE10_OBS, LOTE10_NV, LOTE10_FONTE]);
  checa("lote 10: os 8 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 10: classe, via, apresentações, nomes comerciais, etiquetas, idade mínima e tipo de receita iguais ao escrito à mão", r.ped.length === 0 && r.nPed === 8, r.ped.slice(0, 4).join(" || "));
  checa("lote 10: cartões e receitas iguais às contas feitas à mão (62 casos)", r.contas.length === 0 && r.nContas === 62, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 10, de 3 a 100 kg: a dose da receita líquida sai da tabela escrita à mão (mg/kg/dia, tomadas e teto), dentro do passo da seringa; aciclovir e secnidazol nunca passam da dose; o levetiracetam usa 7 mg/kg abaixo de 6 meses, 10 mg/kg depois e 500 mg a partir de 50 kg", r.var.length === 0 && r.nVar === 4485, r.nVar + " contas; " + r.var.slice(0, 4).join(" || "));
  checa("lote 10: cápsula de valproato e comprimido de fenobarbital só entram na receita a até 25% da dose escolhida (no fenobarbital, a dose já limitada a 100 mg/dia); fora disso, cartão e receita mandam usar a forma líquida", r.sol.length === 0 && r.nSol === 585 && r.nSolOk === 355 /* valproato: 27 a 44 e 53,5 a 100 kg (129) com 15 mg/kg/dia, 40 a 58,5 e 80 a 100 kg (79) com 10; fenobarbital: 27 a 100 kg (147), pois 1 comprimido de 100 mg serve de 80 mg pedidos em diante */, r.nSol + " contas, " + r.nSolOk + " com unidade; " + r.sol.slice(0, 4).join(" || "));
  checa("lote 10: doses, contraindicações e avisos de bula seguem nos cuidados dos 8 itens", r.obs.length === 0 && r.nObs === 123 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 10: fonte principal e o que cada item declara como não verificado seguem como escritos à mão", r.nv.length === 0 && r.nNv === 8, r.nv.join(", "));
  checa("lote 10: laboratório da bula, norma e situação na RENAME seguem na fonte dos 8 itens", r.fonte.length === 0 && r.nFonte === 25, r.nFonte + " trechos; " + r.fonte.slice(0, 5).join(" || "));
  checa("lote 10: nenhum item sem cuidados, fonte, não verificado ou receita; nenhum é de uso na unidade", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 10, receita com os 8 itens (20 kg, 6 anos): aciclovir e secnidazol na parte comum; os 5 anticonvulsivantes em duas receitas de controle especial, 3 substâncias na primeira e 2 na segunda", r.partes.length === 3 && r.partes.join("\n####\n") === PARTES10, JSON.stringify(r.partes));
  checa("lote 10: carbamazepina da Pediatria e do adulto contam como uma substância só na receita de controle especial (3 substâncias, 4 itens, uma receita)", r.mesma === "c1 :: Controle especial :: \n1) Carbamazepina 20 mg/mL, suspensão oral\n2) Levetiracetam 100 mg/mL, solução oral\n3) Oxcarbazepina 60 mg/mL, suspensão oral\n4) Carbamazepina 20 mg/mL, suspensão oral", r.mesma);
  checa("lote 10: item da Pediatria marcado como notificação B sairia em parte própria, separado da comum e da de controle especial (ramo conferido com item postiço)", r.b1 === "comum :: Receita :: \n1) Secnidazol 30 mg/mL, pó para suspensão oral ## c1 :: Controle especial :: \n1) Oxcarbazepina 60 mg/mL, suspensão oral ## b1-0 :: Notificação B :: \n1) Postiço 1 mg/mL, solução oral", r.b1);
  checa("lote 10: abaixo de 1 mês a receita avisa a idade mínima nos dois itens; sem peso, pede o peso", (r.idade.match(/\[ATENÇÃO: abaixo da idade mínima \(1 mês\)\]/g) || []).length === 2 && (r.semPeso.match(/\[informe o peso para calcular\]/g) || []).length === 2, r.idade + " //// " + r.semPeso);
  checa("lote 10: os 5 de Neurologia ficam juntos, depois de Outros, e os 5 do lote 12 entram entre eles e a tobramicina (10 posições); os 3 de Outros ficam juntos, antes da ivermectina", r.ordem === "-10 / true / Outros / 1 / true", r.ordem);
  checa("lote 10: a Pediatria passa de 139 para 147 itens (152 com os 5 do lote 12), com a classe nova Neurologia (15 classes); adulto (358) e tópicos (13) não mudam", r.n === "152/13/358" && r.cats === "15: Analgésicos, Antibióticos VO, Antibióticos IV/IM, Anti-histamínicos, Antieméticos, Corticoides, Inalatórios, Respiratório, Sedação e intubação, Emergência, Infusão contínua, Hidratação, Outros, Neurologia, Olhos, ouvidos e pele", r.n + " / " + r.cats);
  checa("lote 10: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 10: Tecnid e Valpakine (registro inativo) não aparecem em nenhum cartão; o secnidazol e o valproato do adulto mantêm Secnidal, Depakene e Depakote", r.inativas === "" && r.marcasAdu === "Secnidazol: Secnidal / Ácido valproico / valproato de sódio: Depakene, Depakote", r.inativas + " / " + r.marcasAdu);
  checa("lote 10: a trava da forma sólida só existe no fenobarbital e no valproato da Pediatria, o teto da dose da receita só na carbamazepina, na oxcarbazepina e no fenobarbital, e só o levetiracetam muda de faixa com o peso (nenhum item antigo foi afetado)", r.perto === "Fenobarbital oral, Ácido valproico / valproato de sódio" && r.maxAlvo === "Fenobarbital oral, Carbamazepina, Oxcarbazepina" && r.porPeso === "Levetiracetam", r.perto + " / " + r.maxAlvo + " / " + r.porPeso);
  checa("lote 10: o levetiracetam não mostra «Dose máxima atingida» em nenhum peso de 3 a 150 kg (de 100 em 100 g): abaixo de 50 kg a faixa não chega a 3.000 mg/dia e, a partir de 50 kg, a faixa do adulto é o próprio teto", r.levTeto.length === 0 && r.nLevTeto === 4413, r.nLevTeto + " contas; " + r.levTeto.slice(0, 8).join(", "));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "depakene"); await page.waitForTimeout(250);
  let c = await item(page, /^Ácido valproico/);
  let t = await c.innerText();
  checa("valproato na tela (20 kg, 6 anos): achado pela marca, com faixa, etiquetas de controle especial e de hepatotoxicidade, opção de dose da receita e botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Depakene, Epilenil, Lavie (confira forma e concentração)." && /100 – 600 mg/.test(t) && /2 – 12 mL/.test(t) && /Receita de controle especial/.test(t) && /Menor de 2 anos: risco maior de hepatotoxicidade fatal/.test(t) && (await c.locator("select option", { hasText: "Receita: 15 mg/kg/dia — dose inicial" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".pslinha").count()) === 0, t.replace(/\n/g, " / ").slice(0, 500));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  await page.fill("#busca", "secnidazol"); await page.waitForTimeout(250);   /* a suspensão não tem nome comercial: só genérico */
  c = await item(page, /^Secnidazol/);
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const tela = await page.evaluate(() => ({ t0: document.getElementById("rxTexto").value, tit0: document.getElementById("rxTit0").textContent, extras: Array.prototype.map.call(document.querySelectorAll("#rxExtras .rxParte"), p => p.querySelector(".rxTit").textContent + " :: " + p.querySelector("textarea").value) }));
  checa("na tela: o secnidazol fica na receita comum e o valproato em parte própria de controle especial, com o seu botão de copiar", tela.tit0 === "Receita" && tela.t0 === "USO ORAL\n\n1) Secnidazol 30 mg/mL, pó para suspensão oral\n   Dar 20 mL por via oral em dose única, à noite, após a refeição." && tela.extras.length === 1 && tela.extras[0] === "Controle especial :: USO ORAL\n\n1) Valproato de sódio 50 mg/mL, xarope\n   Dar 3 mL por via oral de 12 em 12 horas, após as refeições. Uso contínuo: não interromper sem orientação médica.", JSON.stringify(tela));
  for (const [q, n] of [["gardenal", "Fenobarbital oral"], ["keppra", "Levetiracetam"], ["trileptal", "Oxcarbazepina"], ["tegretol", "Carbamazepina"], ["zovirax", "Aciclovir — varicela"], ["zovirax", "Aciclovir — gengivoestomatite herpética"], ["neurologia", "Fenobarbital oral"]]) {
    await page.fill("#busca", q); await page.waitForTimeout(250);
    const achou = await page.evaluate(n => [].some.call(document.querySelectorAll("#rol .it .nm"), e => e.innerText.indexOf(n) === 0), n);
    checa("lote 10: a busca por «" + q + "» acha " + n, achou === true, String(achou));
  }
  await page.fill("#busca", ""); await page.fill("#peso", ""); await page.waitForTimeout(250);
  for (const larg of [1366, 390]) {
    await page.setViewportSize({ width: larg, height: 800 }); await page.waitForTimeout(150);
    const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    checa("lote 10: com 15 classes a página da Pediatria não ganha rolagem horizontal em " + larg + " px", ok === true, String(ok));
  }
  checa("lote 10 sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
const PARTES10 = ["comum :: Receita :: USO ORAL\n\n1) Aciclovir 40 mg/mL, suspensão oral — 200 mL no total\n   Dar 10 mL por via oral de 6 em 6 horas por 5 dias.\n\n2) Aciclovir 40 mg/mL, suspensão oral — 175 mL no total\n   Dar 5 mL por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias.\n\n3) Secnidazol 30 mg/mL, pó para suspensão oral\n   Dar 20 mL por via oral em dose única, à noite, após a refeição.",
  "c1 :: Controle especial (1 de 2) :: USO ORAL\n\n1) Fenobarbital 40 mg/mL, solução oral (gotas)\n   Dar 60 gotas por via oral 1 vez ao dia, à noite." + U10 + "\n\n2) Valproato de sódio 50 mg/mL, xarope\n   Dar 3 mL por via oral de 12 em 12 horas, após as refeições." + U10 + "\n\n3) Carbamazepina 20 mg/mL, suspensão oral\n   Dar 1,6 mL por via oral de 8 em 8 horas, durante ou após as refeições." + U10,
  "c1-1 :: Controle especial (2 de 2) :: USO ORAL\n\n1) Levetiracetam 100 mg/mL, solução oral\n   Dar 2 mL por via oral de 12 em 12 horas." + U10 + "\n\n2) Oxcarbazepina 60 mg/mL, suspensão oral\n   Dar 1,3 mL por via oral de 12 em 12 horas." + U10].join("\n####\n");
/* LOTE10-FIM */
/* LOTE11-INICIO: simeticona da Pediatria por marca, metilprednisolona e adenosina sem marcas inativas, e itens que citavam GINA 2025 e GOLD 2026
   relidos na GINA 2026 (quadros 9-4 e 9-6: doses de β2 e ipratrópio mais baixas na crise) e na GOLD 2027. Valores escritos à mão a partir das fontes lidas em 21/12/2026. */
const LOTE11_SIME = {
  /* idade em meses: [primeira linha do cartão, gotas da receita Luftal | Flagass | Mylicon] — bulas Luftal (25 gotas/mL), Flagass (30 gotas/mL) e Mylicon (6,5 mg/gota) */
  3:   ["Dose: 3–5 gotas (Luftal, 25 gotas/mL) | Flagass: 4–6 gotas (30 gotas/mL) | Mylicon: 2–3 gotas (11 a 12 gotas/mL) | Frequência: 3x/dia", [4, 5, 2]],
  23:  ["Dose: 3–5 gotas (Luftal, 25 gotas/mL) | Flagass: 4–6 gotas (30 gotas/mL) | Mylicon: 2–3 gotas (11 a 12 gotas/mL) | Frequência: 3x/dia", [4, 5, 2]],
  24:  ["Dose: 5–10 gotas (Luftal, 25 gotas/mL) | Flagass: 6–12 gotas (30 gotas/mL) | Mylicon: 3–5 gotas (11 a 12 gotas/mL) | Frequência: 3x/dia", [8, 9, 4]],
  144: ["Dose: 5–10 gotas (Luftal, 25 gotas/mL) | Flagass: 6–12 gotas (30 gotas/mL) | Mylicon: 3–5 gotas (11 a 12 gotas/mL) | Frequência: 3x/dia", [8, 9, 4]],
  145: ["Dose: 13 gotas (Luftal, 25 gotas/mL) | Flagass: 16 gotas (30 gotas/mL) | Mylicon: 7 gotas (11 a 12 gotas/mL) | Frequência: 3x/dia", [13, 16, 7]],
};
/* faixa de bula por marca: [lactente, até 12 anos, acima de 12 anos], em gotas */
const LOTE11_FAIXA = { Luftal: [[3, 5], [5, 10], [13, 13]], Flagass: [[4, 6], [6, 12], [16, 16]], Mylicon: [[2, 3], [3, 5], [7, 7]] };
const LOTE11_ADU = {
  salbSpray: [["Asma leve", "4 jatos; se preciso, repetir 1 vez após 30–60 min"], ["Asma moderada", "4–6 jatos, até 3 vezes, a cada 20–30 min, com ipratrópio"], ["Asma grave", "6–10 jatos, até 3 vezes, a cada 20–30 min, com ipratrópio"], ["DPOC", "1–2 jatos a cada 1 h por 2–3 doses; depois a cada 2–4 h"]],
  salbNeb: [["Asma moderada", "2,5 mg (0,5 mL) em 3–4 mL de SF, até 3 vezes, a cada 20–30 min, com ipratrópio"], ["Asma grave", "5 mg (1 mL) em 3–4 mL de SF, até 3 vezes, a cada 20–30 min, com ipratrópio"], ["DPOC", "2,5 mg (0,5 mL) a cada 1 h por 2–3 doses; depois a cada 2–4 h"], ["Hipercalemia", "10–20 mg (2–4 mL)"]],
  ipra: [["Dose (bula)", "0,5 mg (40 gotas = 2 mL)"], ["Dose (GINA 2026)", "0,25 mg (20 gotas = 1 mL), ou 4 jatos de 20 mcg com espaçador"], ["Frequência", "junto do β2, até 3 vezes, a cada 20–30 min"]],
  ps: {
    "Salbutamol|0": ["Salbutamol spray 100 mcg, 4 jatos com espaçador (crise leve; se preciso, repetir 1 vez após 30–60 min)", "Salbutamol spray 100 mcg, 6 jatos com espaçador, até 3 vezes a cada 20–30 min (crise moderada a grave)", "Salbutamol spray 100 mcg, 10 jatos com espaçador, até 3 vezes a cada 20–30 min (crise grave)"],
    "Salbutamol|1": ["Salbutamol 2,5 mg (0,5 mL) + SF 0,9% 3 mL em nebulização, até 3 vezes a cada 20–30 min (crise moderada)", "Salbutamol 5 mg (1 mL) + SF 0,9% 3 mL em nebulização, até 3 vezes a cada 20–30 min (crise grave)"],
    "Ipratrópio": ["Ipratrópio 0,5 mg (40 gotas) na nebulização, junto do salbutamol (dose da bula)", "Ipratrópio 0,25 mg (20 gotas) na nebulização, junto do salbutamol (dose da GINA 2026)"],
    "Metilprednisolona": ["Metilprednisolona 40 mg (0,64 mL do fr-amp de 125 mg reconstituído em 2 mL) EV"],
  },
};
/* cartão da simeticona sem idade, e trechos de texto que carregam número ou alerta (conferidos à mão; não vêm da fotografia) */
const LOTE11_TXT = {
  simeSemIdade: "Lactentes: 3–5 gotas (Luftal) | Até 12 anos: 5–10 gotas (Luftal) | > 12 anos: 13 gotas (Luftal) | Flagass (30 gotas/mL): 4–6 | 6–12 | 16 gotas (lactente | até 12 anos | > 12 anos) | Mylicon (11 a 12 gotas/mL): 2–3 | 3–5 | 7 gotas (lactente | até 12 anos | > 12 anos) | Frequência: 3x/dia",
  simeTags: ["Gotas por mL variam com a marca: conferir"],
  mpPed: ["os dois dão 62,5 mg/mL", "crianças de até 3 anos (síndrome de gasping)", "reconstituir só com o diluente da embalagem", "9,45 mg por mL do diluente", "cerca de 0,3 mg/kg", "usar logo e desprezar o resto", "Injetar em pelo menos 5 minutos", "Volume menor que 0,2 mL (abaixo de 12,5 mg): diluir antes de aspirar (1 mL do frasco reconstituído + 11,5 mL de SF 0,9% = 5 mg/mL; usar logo e desprezar o resto)"],
  mpAdu: { fx: [["Asma e DPOC sem via oral", "40 mg IV 1x/dia"]], sus: "o frasco de 500 mg consta na RENAME 2024 (Especializado); o de 125 mg não." },
  obs: {
    "adulto|Salbutamol": ["A GINA 2026 baixou as doses de β2", "acidose lática", "nebulizar com ar comprimido, não com oxigênio"],
    "adulto|Ipratrópio": ["0,25 mg por nebulização de 6 anos em diante", "bula do Atrovent dá 0,5 mg", "Sem benefício depois das primeiras 1–2 horas"],
    "adulto|Ipratrópio (alta)": ["Na manutenção (bula), a dose do adulto nas gotas é 40 gotas"],
    "ped|Salbutamol spray — crise": ["crise leve, 4 jatos, repetidos 1 vez após 30–60 min", "moderada, 4–6 jatos", "grave, 6–10 jatos a partir de 6 anos e 4–6 jatos até 5 anos (por isso o teto de 6 jatos até 5 anos)", "acidose lática"],
    "ped|Salbutamol nebulização": ["GINA 2026: 2,5 mg até 5 anos (teto do app nessa idade) e na crise moderada; 5 mg só na grave a partir de 6 anos."],
    "ped|Ipratrópio": ["até 3 vezes, a cada 20–30 min (GINA 2026)", "suspender depois das primeiras 1–2 horas", "40 gotas (0,5 mg) só em > 12 anos", "Spray: 4 jatos de 20 mcg, tanto até 5 anos quanto a partir de 6 anos (GINA 2026)"],
  },
  fonte: { "adulto|Salbutamol": "GINA 2026 (quadros 9-4 e 9-6)", "adulto|Ipratrópio": "GINA 2026 (quadro 9-6)", "adulto|Metilprednisolona": "bula succinato sódico de metilprednisolona (Blau, 07/2025)", "adulto|Adenosina": "marca hoje sem registro ativo", "ped|Metilprednisolona": "bula succinato sódico de metilprednisolona (Blau, 07/2025)", "ped|Simeticona": "bula Flagass gotas" },
};
async function testeLote11(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Nenhuma citação de edição antiga de GINA ou GOLD no aplicativo */
  const html = require("fs").readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const velhas = (html.match(/\b(?:GINA|GOLD)[^\S\n]+(?:de[^\S\n]+)?\d{4}/g) || []).filter(x => +x.slice(-4) < (/^GINA/.test(x) ? 2026 : 2027));   // qualquer edição anterior, também "GINA de 2019" ou com espaço não separável
  checa("lote 11: nenhuma citação de GINA 2025 ou anterior, nem de GOLD 2026 ou anterior", velhas.length === 0, velhas.join(", "));
  const r = await page.evaluate(([SIME, FAIXA, ADU, TXT]) => {
    const sai = { sime: [], faixa: [], adu: [], ped: [], marcas: [] }, ped = n => MEDS.filter(x => x.nome === n)[0], adu = n => ADULTO.filter(x => x.nome === n)[0];
    const limpa = () => { [selecionados, alvoSel, apSel, durSel, opSel].forEach(o => Object.keys(o).forEach(k => { delete o[k]; })); };
    const ef = n => { limpa(); const m = efetivo(ped(n), null); limpa(); return m; };
    const cartao = (n, w, i) => calcular(ef(n), w, i).linhas.map(l => l.join(": ")).join(" | ");
    const rx = (n, w, i) => itemReceita(ef(n), w, i).texto;
    /* 2) Simeticona: cartão e receita por idade, e a receita de cada marca dentro da faixa da bula, de 3 a 100 kg */
    Object.keys(SIME).forEach(i => { i = +i; const e = SIME[i], c = cartao("Simeticona", 10, i), t = rx("Simeticona", 10, i);
      if (c !== e[0]) sai.sime.push(i + " m, cartão: «" + c + "»");
      const g = /Dar (\d+) gotas por via oral 3 vezes ao dia, após as mamadas ou refeições, se gases\. \[doses para 25 gotas\/mL \(Luftal\); Flagass: (\d+) gotas; Mylicon: (\d+) gotas\]$/.exec(t);
      if (!g || [+g[1], +g[2], +g[3]].join() !== e[1].join()) sai.sime.push(i + " m, receita: «" + t + "»"); });
    const tsem = rx("Simeticona", 10, null);
    if (!/^Dar \[4 gotas se lactente \| 8 gotas se até 12 anos \| 13 gotas se > 12 anos\] .*\[doses para 25 gotas\/mL \(Luftal\); Flagass: 5 \| 9 \| 16 gotas; Mylicon: 2 \| 4 \| 7 gotas\]$/.test(tsem)) sai.sime.push("sem idade, receita: «" + tsem + "»");
    for (let w = 3; w <= 100; w += 0.5) [0, 6, 23, 24, 100, 144, 145, 200].forEach(i => { const t = rx("Simeticona", w, i), f = i < 24 ? 0 : i <= 144 ? 1 : 2;
      const g = /Dar (\d+) gotas.*Flagass: (\d+) gotas; Mylicon: (\d+) gotas\]$/.exec(t);
      if (!g) { sai.faixa.push(w + " kg " + i + " m: «" + t + "»"); return; }
      ["Luftal", "Flagass", "Mylicon"].forEach((mc, k) => { const v = +g[k + 1], fx = FAIXA[mc][f]; if (v < fx[0] || v > fx[1]) sai.faixa.push(w + " kg " + i + " m, " + mc + ": " + v + " gotas, bula " + fx.join("–")); }); });
    /* 3) Metilprednisolona da Pediatria: só frascos de 62,5 mg/mL; álcool benzílico do diluente nos cuidados */
    const mp = ped("Metilprednisolona");
    if (mp.aps.map(a => a.rot).join(" | ") !== "Frasco 125 mg reconstituído em 2 mL (62,5 mg/mL) | Frasco 500 mg reconstituído em 8 mL (62,5 mg/mL)") sai.ped.push("metilprednisolona: apresentações «" + mp.aps.map(a => a.rot).join(" | ") + "»");
    if (/40 mg\/mL|Frasco 40 mg/.test(JSON.stringify(mp))) sai.ped.push("metilprednisolona: ainda cita o frasco de 40 mg");
    if (!/álcool benzílico/.test(mp.obs)) sai.ped.push("metilprednisolona: sem o aviso do álcool benzílico");
    /* 4) Inalatórios da Pediatria: frequência da GINA 2026 */
    const fs = ped("Salbutamol spray — crise").fn(20, 100).filter(l => l[0] === "Frequência")[0];
    if (!fs || fs[1] !== "até 3x, a cada 20–30 min") sai.ped.push("salbutamol spray: frequência «" + (fs && fs[1]) + "»");
    if (ped("Salbutamol nebulização").freq !== "até 3x, a cada 20–30 min") sai.ped.push("salbutamol nebulização: frequência");
    if (/água para injetáveis/.test(mp.obs)) sai.ped.push("metilprednisolona: voltou a sugerir reconstituir com água");
    if (mp.nv !== "Teto de 60 mg por dose (não está na GINA, que cita 1 mg/kg de 6/6 h no 1º dia em ≤ 5 anos).") sai.ped.push("metilprednisolona: nv «" + mp.nv + "»");
    if (!/^Spray abaixo de 6 anos e dose de crise: fora de bula/.test(ped("Ipratrópio").nv || "")) sai.ped.push("ipratrópio: sem o aviso de fora de bula");
    if (!ped("Salbutamol spray — crise").tetoIdade || !ped("Salbutamol nebulização").tetoIdade) sai.ped.push("salbutamol: sem aviso de teto por idade");
    /* nebulização: 2,5 mg até 5 anos; de 6 anos em diante, 0,15 mg/kg entre 2,5 e 5 mg */
    [[18, 60, 2.5], [21, 71, 2.5], [21, 72, 3.15], [30, 100, 4.5], [40, 150, 5], [10, 24, 2.5]].forEach(x => { const c = calcular(ef("Salbutamol nebulização"), x[0], x[1]).linhas[0][1];
      if (!new RegExp("^" + fmt(x[2]).replace(".", "\\.") + " mg").test(c)) sai.ped.push("nebulização " + x[0] + " kg " + x[1] + " m: «" + c + "»"); });
    /* GINA 2026: até 5 anos, no máximo 6 jatos de salbutamol; ipratrópio spray, 4 jatos em qualquer idade */
    [[21, 60, 6], [21, 71, 6], [21, 72, 7], [30, 100, 10], [30, null, 10], [9, 12, 4], [60, 200, 10]].forEach(x => { const d = ped("Salbutamol spray — crise").fn(x[0], x[1])[0][1];
      if (d !== x[2] + " jatos (" + fmt(x[2] * 100) + " mcg)") sai.ped.push("salbutamol spray " + x[0] + " kg " + x[1] + " m: «" + d + "»"); });
    [6, 59, 60, 150, null].forEach(i => { const d = efetivo(ped("Ipratrópio"), 1).fn(15, i); if (JSON.stringify(d) !== JSON.stringify([["Dose", "4 jatos"]])) sai.ped.push("ipratrópio spray " + i + " m: " + JSON.stringify(d)); });
    if (ped("Ipratrópio").freq !== "até 3x, a cada 20–30 min, junto do β2") sai.ped.push("ipratrópio: frequência");
    /* 5) Adulto: salbutamol e ipratrópio pelos quadros da GINA 2026; metilprednisolona em frascos de 125 e 500 mg */
    const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const sb = adu("Salbutamol");
    if (!iguais(sb.aps[0].fx, ADU.salbSpray)) sai.adu.push("salbutamol spray: «" + JSON.stringify(sb.aps[0].fx) + "»");
    if (!iguais(sb.aps[1].fx, ADU.salbNeb)) sai.adu.push("salbutamol nebulização: «" + JSON.stringify(sb.aps[1].fx) + "»");
    if (!iguais(adu("Ipratrópio").fx, ADU.ipra)) sai.adu.push("ipratrópio: «" + JSON.stringify(adu("Ipratrópio").fx) + "»");
    Object.keys(ADU.ps).forEach(k => { if (!iguais(PS_ADULTO[k], ADU.ps[k])) sai.adu.push("conduta " + k + ": «" + JSON.stringify(PS_ADULTO[k]) + "»"); });
    const ma = adu("Metilprednisolona");
    if (!/125 mg/.test(ma.apres) || !/500 mg/.test(ma.apres) || !/62,5 mg\/mL/.test(ma.apres) || /40 mg\/mL/.test(ma.apres) || !iguais(ma.tags, ["40 mg = 0,64 mL do frasco reconstituído"])) sai.adu.push("metilprednisolona: «" + ma.apres + "» " + JSON.stringify(ma.tags));
    /* 6) Marcas sem registro ativo na Anvisa fora da lista */
    const todas = JSON.stringify(MARCAS);
    ["Adenocard", "Solu-Medrol", "Tecnid", "Valpakine"].forEach(x => { if (todas.indexOf(x) >= 0) sai.marcas.push(x + " ainda nas marcas"); });
    if (!iguais(MARCAS["Adenosina"], ["Lowe"])) sai.marcas.push("adenosina: " + JSON.stringify(MARCAS["Adenosina"]));
    if (!iguais(MARCAS["Metilprednisolona"], ["Unimedrol", "Solupren"])) sai.marcas.push("metilprednisolona: " + JSON.stringify(MARCAS["Metilprednisolona"]));
    if (!iguais(marcasDe(ped("Simeticona")), ["Luftal", "Flagass", "Mylicon"])) sai.marcas.push("simeticona: " + JSON.stringify(marcasDe(ped("Simeticona"))));
    /* 7) Simeticona: cartão sem idade, tag, e coerência entre apresentação, cuidados, cartão e receita (os quatro textos repetem os números) */
    sai.coer = [];
    const sm = ped("Simeticona"), csem = cartao("Simeticona", 10, null);
    if (csem !== TXT.simeSemIdade) sai.coer.push("cartão sem idade: «" + csem + "»");
    if (!iguais(sm.tags, TXT.simeTags)) sai.coer.push("tags: " + JSON.stringify(sm.tags));
    const gml = {}; sm.apres.replace(/(Luftal|Flagass|Mylicon): ([^;)]+ gotas\/mL)/g, (_, mc, g) => { gml[mc] = g; });
    if (Object.keys(gml).join() !== "Luftal,Flagass,Mylicon") sai.coer.push("apresentação sem as três marcas: «" + sm.apres + "»");
    [3, 24, 145].forEach(i => { const c = cartao("Simeticona", 10, i); Object.keys(gml).forEach(mc => { if (c.indexOf(gml[mc]) < 0) sai.coer.push(i + " m: cartão sem «" + gml[mc] + "» (" + mc + ")"); }); });
    Object.keys(gml).forEach(mc => { if (sm.obs.indexOf(mc + " (" + gml[mc] + ")") < 0) sai.coer.push("cuidados sem «" + mc + " (" + gml[mc] + ")»"); });
    const nr = /Na receita: Luftal (\d+), (\d+) ou (\d+) gotas; Flagass (\d+), (\d+) ou (\d+); Mylicon (\d+), (\d+) ou (\d+)\./.exec(sm.obs);
    if (!nr) sai.coer.push("cuidados sem a frase «Na receita: ...»");
    else [3, 24, 145].forEach((i, f) => { const g = /Dar (\d+) gotas.*Flagass: (\d+) gotas; Mylicon: (\d+) gotas\]$/.exec(rx("Simeticona", 10, i));
      const daObs = [nr[1 + f], nr[4 + f], nr[7 + f]].join(), daRx = g ? [g[1], g[2], g[3]].join() : "?";
      if (daObs !== daRx) sai.coer.push(i + " m: cuidados dizem " + daObs + ", receita dá " + daRx); });
    const fo = [/Luftal \(25 gotas\/mL\), lactentes (\d+) a (\d+), até 12 anos (\d+) a (\d+), acima de 12 anos (\d+) gotas/, /Flagass \(30 gotas\/mL\), (\d+) a (\d+), (\d+) a (\d+) e (\d+) gotas/, /Mylicon \(11 a 12 gotas\/mL\), até 2 anos (\d+) a (\d+), de 2 a 12 anos (\d+) a (\d+) e acima de 12 anos (\d+) gotas/];
    ["Luftal", "Flagass", "Mylicon"].forEach((mc, k) => { const x = fo[k].exec(sm.obs), fx = FAIXA[mc], esp = [fx[0][0], fx[0][1], fx[1][0], fx[1][1], fx[2][0]].join();
      if (!x || x.slice(1).join() !== esp) sai.coer.push(mc + ": faixas nos cuidados «" + (x ? x.slice(1).join() : "?") + "», bula " + esp); });
    /* 8) Metilprednisolona: alertas da Pediatria; adulto com dose, SUS e o volume de 40 mg calculado (não copiado) */
    TXT.mpPed.forEach(t => { if (mp.obs.indexOf(t) < 0) sai.coer.push("metilprednisolona (Pediatria): cuidados sem «" + t + "»"); });
    if (!iguais(ma.fx, TXT.mpAdu.fx) || ma.sus !== TXT.mpAdu.sus) sai.coer.push("metilprednisolona (adulto): fx/sus «" + JSON.stringify([ma.fx, ma.sus]) + "»");
    const v40 = fmt(40 / 62.5) + " mL";
    if (ma.obs.indexOf("40 mg = " + v40) < 0 || ma.tags[0].indexOf("40 mg = " + v40) < 0 || PS_ADULTO["Metilprednisolona"][0].indexOf("(" + v40 + " do fr-amp de 125 mg reconstituído em 2 mL)") < 0) sai.coer.push("metilprednisolona (adulto): 40 mg ≠ " + v40 + " em cuidados, etiqueta ou conduta");
    /* 9) Trechos que carregam número ou alerta, e fontes atualizadas */
    const item = k => { const [l, n] = k.split("|"); return l === "ped" ? ped(n) : adu(n); };
    Object.keys(TXT.obs).forEach(k => TXT.obs[k].forEach(t => { if (item(k).obs.indexOf(t) < 0) sai.coer.push(k + ": cuidados sem «" + t + "»"); }));
    Object.keys(TXT.fonte).forEach(k => { if ((item(k).fonte || "").indexOf(TXT.fonte[k]) < 0) sai.coer.push(k + ": fonte sem «" + TXT.fonte[k] + "»"); });
    return sai;
  }, [LOTE11_SIME, LOTE11_FAIXA, LOTE11_ADU, LOTE11_TXT]);
  checa("lote 11: simeticona coerente entre apresentação, cuidados, cartão e receita; metilprednisolona, β2 e ipratrópio com alertas, volume e fontes revisados", r.coer.length === 0, r.coer.length + ": " + r.coer.slice(0, 4).join(" | "));
  checa("lote 11: simeticona da Pediatria com cartão e receita por idade nas três marcas (Luftal, Flagass, Mylicon)", r.sime.length === 0, r.sime.slice(0, 4).join(" | "));
  checa("lote 11: simeticona, 3 a 100 kg e 8 idades: gotas de cada marca dentro da faixa da bula", r.faixa.length === 0, r.faixa.length + ": " + r.faixa.slice(0, 4).join(" | "));
  checa("lote 11: Pediatria — metilprednisolona só em frascos de 62,5 mg/mL com aviso do álcool benzílico; β2 e ipratrópio na frequência da GINA 2026", r.ped.length === 0, r.ped.join(" | "));
  checa("lote 11: adulto — salbutamol, ipratrópio e metilprednisolona (cartão e conduta) pela GINA 2026 e pelos frascos à venda", r.adu.length === 0, r.adu.join(" | "));
  checa("lote 11: marcas sem registro ativo fora (Adenocard, Solu-Medrol) e marcas novas de adenosina, metilprednisolona e simeticona", r.marcas.length === 0, r.marcas.join(" | "));
  checa("lote 11: sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
/* LOTE11-FIM */
/* LOTE12-INICIO: lamotrigina, topiramato, clobazam, etossuximida e fenitoína oral na Pediatria; linha de crise leve no salbutamol spray; aviso da GINA 2026 no fenoterol.
   Os valores esperados foram calculados à mão a partir das bulas (não pela fórmula do aplicativo). */
const LOTE12_PED = ["Lamotrigina", "Topiramato", "Clobazam", "Etossuximida", "Fenitoína oral"];
const LOTE12_FIXO = {   // idade mínima (meses), receita, marcas
  "Lamotrigina": [24, "c1", ["Lamictal", "Lamitor CD"]], "Topiramato": [24, "c1", ["Topamax", "Amato", "Égide", "Têmpora", "Vidmax"]],
  "Clobazam": [36, "b1", ["Frisium", "Urbanil"]], "Etossuximida": [36, "c1", ["Etoxin"]], "Fenitoína oral": [undefined, "c1", ["Hidantal", "Fenital Oral"]] };
/* Fotografia dos textos (cuidados, fonte, não verificado, marcas) dos 5 itens e dos dois fenoteróis, conferidos nas bulas e na GINA 2026 em 21/12/2026 */
const LOTE12 = { INJ: [], EMERG: [], ALTA: ["Fenoterol"], PED: { "Lamotrigina": 1, "Topiramato": 1, "Clobazam": 1, "Etossuximida": 1, "Fenitoína oral": 1, "Fenoterol nebulização": 1, "Salbutamol spray — crise": 1 } };
/* Lamotrigina, receita das semanas 1 e 2: [peso, idade, opção (0 com valproato, 1 sem valproato nem indutor, 2 com indutor), início esperado do texto] */
const LOTE12_LAMO = [
  [33, 100, 0, "[dose das semanas 1 e 2 (4,95 mg/dia) abaixo de 1 comprimido inteiro de 5 mg: definir o esquema com o neurologista]"],
  [34, 100, 0, "Dar 1 comprimido dispersível de 5 mg (5 mg) por via oral 1 vez ao dia, mastigado ou dissolvido em um pouco de água por 14 dias"],
  [67, 140, 0, "Dar 2 comprimidos dispersíveis de 5 mg (10 mg) por via oral 1 vez ao dia"],
  [16, 72, 1, "[dose das semanas 1 e 2 (4,8 mg/dia) abaixo de 1 comprimido inteiro de 5 mg: definir o esquema com o neurologista]"],
  [17, 72, 1, "Dar 1 comprimido dispersível de 5 mg (5 mg) por via oral 1 vez ao dia"],
  [34, 100, 1, "Dar 2 comprimidos dispersíveis de 5 mg (10 mg) por via oral 1 vez ao dia"],
  [16, 72, 2, "[dose das semanas 1 e 2 (9,6 mg/dia) abaixo de 1 comprimido inteiro de 5 mg por tomada: definir o esquema com o neurologista]"],
  [17, 72, 2, "Dar 1 comprimido dispersível de 5 mg (5 mg) por via oral de 12 em 12 horas"],
  [33.33, 100, 0, "[dose das semanas 1 e 2 (4,99 mg/dia) abaixo de 1 comprimido inteiro de 5 mg: definir"],
  [40, 145, 1, "Dar 2 comprimidos dispersíveis de 5 mg (10 mg) por via oral 1 vez ao dia"],   // de 2 a 12 anos é a Tabela 3; o adulto começa aos 13 anos
  [40, 155.9, 1, "Dar 2 comprimidos dispersíveis de 5 mg (10 mg)"],
  [40, 156, 0, "Dar 1 comprimido dispersível de 25 mg por via oral em dias alternados (um dia sim, um dia não) por 14 dias"],
  [40, 156, 1, "Dar 1 comprimido dispersível de 25 mg por via oral 1 vez ao dia por 14 dias"],
  [40, 200, 2, "Dar 2 comprimidos dispersíveis de 25 mg (50 mg) por via oral 1 vez ao dia por 14 dias"],
  /* teto: semanas 1 e 2 nunca acima do adulto (12,5, 25 e 50 mg/dia) */
  [150, 150, 0, "Dar 2 comprimidos dispersíveis de 5 mg (10 mg) por via oral 1 vez ao dia"],
  [150, 150, 1, "Dar 5 comprimidos dispersíveis de 5 mg (25 mg) por via oral 1 vez ao dia"],
  [150, 150, 2, "Dar 5 comprimidos dispersíveis de 5 mg (25 mg) por via oral de 12 em 12 horas"]];
/* Cartão da lamotrigina, 20 kg e 6 anos, opção sem valproato nem indutor (0,3 → 6 mg = 1 cp; 0,6 → 12 mg = 2 cp; 1–10 mg/kg/dia, máx. 200) */
const LOTE12_LAMO_CARTAO = "semanas 1 e 2: 5 mg/dia (1 cp de 5 mg); semanas 3 e 4: 10 mg/dia (2 cp de 5 mg); manutenção de 1–10 mg/kg/dia (20–200 mg/dia), máx. 200 mg/dia";
/* Topiramato: [peso, opção (0 adjuvante, 1 monoterapia), início esperado] */
const LOTE12_TOPI = [[8.33, 0, "[abaixo de 8,34 kg"], [8.34, 0, "Dar 1 comprimido (25 mg) por via oral à noite por 7 dias"], [24.5, 1, "[abaixo de 25 kg"], [25, 1, "Dar 1 comprimido (25 mg) por via oral à noite"],
  [49.5, 1, "Dar 1 comprimido (25 mg)"], [50, 1, "Dar 2 comprimidos (50 mg) por via oral à noite"], [100, 1, "Dar 2 comprimidos (50 mg)"], [100.5, 1, "[acima de 100 kg, 50 mg ficam abaixo de 0,5 mg/kg"]];
/* Etossuximida: [idade, intervalo esperado] — 3 a 6 anos (até 83 meses) 1 vez ao dia; acima de 6 anos de 12 em 12 horas */
const LOTE12_ETO = [[36, "1 vez ao dia"], [83, "1 vez ao dia"], [84, "de 12 em 12 horas"], [150, "de 12 em 12 horas"], [null, "[1 vez ao dia se 3 a 6 anos | de 12 em 12 horas se acima de 6 anos]"]];
const LOTE12_GINA = "A GINA 2026 não recomenda o fenoterol (mais efeitos adversos, inclusive cardiovasculares, e associação com mortes por asma) e alerta que o excesso de β2 na crise pode causar acidose lática";

async function testeLote12(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, "lote12-textos.json"), "utf8")), "", {}), pf = plano(await page.evaluate(fotoTextosLote3, LOTE12), "", {});
  const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).concat(Object.keys(pf).filter(k => !(k in pe)));
  checa("lote 12: cuidados, fonte, não verificado, marcas e regra de idade dos 5 itens e dos fenoteróis batem com o conteúdo revisado (tests/lote12-textos.json)", dif.length === 0 && Object.keys(pe).length > 60, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  const r = await page.evaluate(([PED, FIXO, LAMO, LCARTAO, TOPI, ETO, GINA]) => {
    const sai = { fixo: [], lamo: [], topi: [], clob: [], eto: [], feni: [], salb: [], feno: [] }, ped = n => MEDS.filter(x => x.nome === n)[0], adu = n => ADULTO.filter(x => x.nome === n)[0];
    const limpa = () => { [selecionados, alvoSel, apSel, durSel, opSel].forEach(o => Object.keys(o).forEach(k => { delete o[k]; })); };
    const ef = (n, a) => { limpa(); if (a != null) alvoSel[n] = a; const m = efetivo(ped(n), null); limpa(); return m; };
    const rx = (n, w, i, a) => itemReceita(ef(n, a), w, i).texto;
    /* 1) Itens, classe, idade mínima, tipo de receita e marcas */
    PED.forEach(n => { const m = ped(n), f = FIXO[n];
      if (!m) { sai.fixo.push(n + " não existe"); return; }
      if (m.cat !== "Neurologia" || m.idadeMin !== f[0] || m.rx.ctrl !== f[1] || JSON.stringify(marcasDe(m)) !== JSON.stringify(f[2])) sai.fixo.push(n + ": " + [m.cat, m.idadeMin, m.rx.ctrl, JSON.stringify(marcasDe(m))].join(" / ")); });
    if (JSON.stringify(MARCAS["Lamotrigina"]) !== JSON.stringify(["Lamictal", "Neural"]) || JSON.stringify(MARCAS).indexOf("\"Lamitor\"") >= 0) sai.fixo.push("lamotrigina do adulto: " + JSON.stringify(MARCAS["Lamotrigina"]));
    /* 2) Lamotrigina: receita por opção e idade; sem idade, o aviso do esquema do adulto; cartão do esquema sem valproato */
    LAMO.forEach(x => { const t = rx("Lamotrigina", x[0], x[1], x[2]); if (t.indexOf(x[3]) !== 0) sai.lamo.push(x.slice(0, 3).join("/") + ": «" + t.slice(0, 160) + "»"); });
    const tsem = rx("Lamotrigina", 34, null, 1);
    if (!/^Dar 2 comprimidos dispersíveis de 5 mg \(10 mg\)[\s\S]*\n   \[idade não informada: a partir de 13 anos o esquema é o do adulto\]$/.test(tsem)) sai.lamo.push("sem idade: «" + tsem + "»");
    if (!/\]\n   \[idade não informada: a partir de 13 anos o esquema é o do adulto\]$/.test(rx("Lamotrigina", 20, null, 0))) sai.lamo.push("sem idade, abaixo de 1 cp, sem o aviso");
    const c40 = calcular(ef("Lamotrigina"), 40, 100).linhas.map(l => l.join(": ")).join(" | ");
    if (c40 !== "Com valproato: semanas 1 e 2: 5 mg/dia (1 cp de 5 mg); semanas 3 e 4: 10 mg/dia (2 cp de 5 mg); manutenção de 1–5 mg/kg/dia (40–200 mg/dia), máx. 200 mg/dia | Sem valproato nem indutor: semanas 1 e 2: 10 mg/dia (2 cp de 5 mg); semanas 3 e 4: 20 mg/dia (4 cp de 5 mg); manutenção de 1–10 mg/kg/dia (40–200 mg/dia), máx. 200 mg/dia | Com indutor, sem valproato: semanas 1 e 2: 20 mg/dia, em 2 tomadas de 10 mg (2 cp de 5 mg cada); semanas 3 e 4: 40 mg/dia, em 2 tomadas de 20 mg (4 cp de 5 mg cada); manutenção de 5–15 mg/kg/dia (200–400 mg/dia), máx. 400 mg/dia") sai.lamo.push("cartão 40 kg: «" + c40 + "»");
    const c150 = calcular(ef("Lamotrigina"), 150, 150).linhas.map(l => l.join(": ")).join(" | ");
    if (c150 !== "Com valproato: semanas 1 e 2: 10 mg/dia (2 cp de 5 mg); semanas 3 e 4: 25 mg/dia (5 cp de 5 mg); manutenção de 1–5 mg/kg/dia (150–200 mg/dia), máx. 200 mg/dia | Sem valproato nem indutor: semanas 1 e 2: 25 mg/dia (5 cp de 5 mg); semanas 3 e 4: 50 mg/dia (10 cp de 5 mg); manutenção de 1–10 mg/kg/dia (150–200 mg/dia), máx. 200 mg/dia | Com indutor, sem valproato: semanas 1 e 2: 50 mg/dia, em 2 tomadas de 25 mg (5 cp de 5 mg cada); semanas 3 e 4: 100 mg/dia, em 2 tomadas de 50 mg (10 cp de 5 mg cada); manutenção de 5–15 mg/kg/dia (400 mg/dia), máx. 400 mg/dia") sai.lamo.push("cartão 150 kg: «" + c150 + "»");
    const cAd = calcular(ef("Lamotrigina"), 40, 156).linhas.map(l => l.join(": ")).join(" | ");
    if (cAd !== "Com valproato: 25 mg em dias alternados nas semanas 1 e 2; 25 mg 1x/dia nas semanas 3 e 4; manutenção de 100–200 mg/dia | Sem valproato nem indutor: 25 mg 1x/dia nas semanas 1 e 2; 50 mg 1x/dia nas semanas 3 e 4; manutenção de 100–200 mg/dia | Com indutor, sem valproato: 50 mg 1x/dia nas semanas 1 e 2; 100 mg/dia, em 2 tomadas, nas semanas 3 e 4; manutenção de 200–400 mg/dia, em 2 tomadas") sai.lamo.push("cartão 13 anos: «" + cAd + "»");
    if (calcular(ef("Lamotrigina"), 40, 155.9).linhas[0][1].indexOf("semanas 1 e 2:") !== 0) sai.lamo.push("cartão de 12 anos e 11 meses não é o infantil");
    if (JSON.stringify(ped("Lamotrigina").rx.alvos) !== JSON.stringify([[1, "com valproato"], [2, "sem valproato nem indutor"], [3, "com indutor (carbamazepina, fenitoína, fenobarbital), sem valproato"]]) || JSON.stringify(ped("Topiramato").rx.alvos) !== JSON.stringify([[1, "adjuvante: 25 mg à noite"], [2, "monoterapia: 0,5–1 mg/kg à noite"]])) sai.lamo.push("opções da receita");
    const c20 = calcular(ef("Lamotrigina"), 20, 72).linhas.filter(l => l[0] === "Sem valproato nem indutor")[0];
    if (!c20 || c20[1] !== LCARTAO) sai.lamo.push("cartão 20 kg: «" + (c20 && c20[1]) + "»");
    const c16 = calcular(ef("Lamotrigina"), 16, 72).linhas.map(l => l[1]).join(" | ");
    if (c16.indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg (2,4 mg/dia)") < 0 || c16.indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg por tomada (9,6 mg/dia)") < 0) sai.lamo.push("cartão 16 kg: «" + c16 + "»");
    if (calcular(ef("Lamotrigina"), 33, 100).linhas[0][1].indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg (4,95 mg/dia)") !== 0) sai.lamo.push("cartão 33 kg: «" + calcular(ef("Lamotrigina"), 33, 100).linhas[0][1] + "»");
    if (!calcular(ef("Lamotrigina"), 20, null).linhas.some(l => l[0] === "A partir de 13 anos")) sai.lamo.push("cartão sem idade não avisa do esquema do adulto");
    if (calcular(ef("Lamotrigina"), 20, 72).linhas.some(l => l[0] === "A partir de 13 anos")) sai.lamo.push("cartão com idade ainda mostra o aviso do adulto");
    /* varredura: a dose das semanas 1 e 2 nunca passa da bula e fica a menos de 1 comprimido (5 mg por tomada) abaixo dela */
    sai.nLamo = 0;
    [[0.15, 1, 12.5], [0.3, 1, 25], [0.6, 2, 50]].forEach((b, a) => { for (let w = 10; w <= 150; w += 0.5) { const t = rx("Lamotrigina", w, 100, a), alvo = Math.min(b[0] * w, b[2]), g = /^Dar (\d+) comprimidos? dispersíve(?:l|is) de 5 mg \((\d+) mg\) por via oral (1 vez ao dia|de 12 em 12 horas)/.exec(t);
      if (!g) { if (alvo / b[1] >= 5 - 1e-9 || t[0] !== "[") sai.lamo.push(w + " kg, opção " + a + ": «" + t.slice(0, 80) + "»"); continue; }
      sai.nLamo++; const dia = +g[2] * b[1];
      if (+g[2] !== +g[1] * 5 || (b[1] === 2) !== (g[3] === "de 12 em 12 horas") || dia > alvo + 1e-9 || dia <= alvo - 5 * b[1] - 1e-9) sai.lamo.push(w + " kg, opção " + a + ": " + dia + " mg/dia para " + alvo); } });
    /* 3) Topiramato: comprimido inteiro, só onde cabe */
    TOPI.forEach(x => { const t = rx("Topiramato", x[0], 100, x[1]); if (t.indexOf(x[2]) !== 0) sai.topi.push(x[0] + " kg, opção " + x[1] + ": «" + t.slice(0, 120) + "»"); });
    for (let w = 25; w <= 150; w += 0.5) { const t = rx("Topiramato", w, 100, 1), g = /^Dar (?:1 comprimido \((25)|2 comprimidos \((50)) mg\)/.exec(t), d = g ? +(g[1] || g[2]) : 0;
      if (w > 100 && t.indexOf("[acima de 100 kg") === 0) continue;
      if (d < 0.5 * w - 1e-9 || d > w + 1e-9) sai.topi.push("monoterapia " + w + " kg: " + d + " mg fora de 0,5–1 mg/kg"); }
    if (calcular(ef("Topiramato"), 20, 100).linhas[0][1] !== "25 mg à noite (ou menos: 1–3 mg/kg/dia = 20–25 mg)" || calcular(ef("Topiramato"), 25, 100).linhas[0][1] !== "25 mg à noite") sai.topi.push("1ª semana do adjuvante: «" + calcular(ef("Topiramato"), 20, 100).linhas[0][1] + "»");
    if (calcular(ef("Topiramato"), 8, 100).linhas[0][1] !== "1–3 mg/kg/dia (8–24 mg) à noite: o comprimido de 25 mg passa de 3 mg/kg e não pode ser partido") sai.topi.push("cartão 8 kg: «" + calcular(ef("Topiramato"), 8, 100).linhas[0][1] + "»");
    if (!/Engolir inteiro, sem partir nem mastigar/.test(rx("Topiramato", 30, 100, 0))) sai.topi.push("receita sem a ordem de não partir");
    /* 4) Clobazam: meio comprimido 1 vez ao dia, notificação B */
    const tc = rx("Clobazam", 20, 72);
    if (tc !== "Dar meio comprimido (5 mg) por via oral 1 vez ao dia, à noite, ao deitar; a dose seguinte será definida no retorno. Uso contínuo: não interromper sem orientação médica.") sai.clob.push("receita: «" + tc + "»");
    if (ped("Clobazam").tags.indexOf("Contraindicado de 6 meses a 3 anos") < 0) sai.clob.push("sem a contraindicação de 6 meses a 3 anos");
    /* 5) Etossuximida: 5 mL, intervalo pela idade (corte em 84 meses) */
    ETO.forEach(x => { const t = rx("Etossuximida", 20, x[0]); if (t !== "Dar 5 mL por via oral " + x[1] + "; a dose seguinte será definida no retorno. Uso contínuo: não interromper sem orientação médica.") sai.eto.push(x[0] + " m: «" + t + "»"); });
    const ce = calcular(ef("Etossuximida"), 20, 60).linhas.map(l => l.join(": ")).join(" | ");
    if (ce !== "Início, 3 a 6 anos: 250 mg (5 mL) 1x/dia, ou 15–40 mg/kg/dia (300–800 mg/dia) | Aumentos: 250 mg/dia a cada 4 a 7 dias, se preciso | Dose ótima usual: 20 mg/kg/dia (400 mg/dia = 8 mL/dia) | Máx.: 1,5 g/dia") sai.eto.push("cartão 20 kg 5 anos: «" + ce + "»");
    if (calcular(ef("Etossuximida"), 20, 83).linhas[0][0] !== "Início, 3 a 6 anos" || calcular(ef("Etossuximida"), 20, 84).linhas[0][0] !== "Início, acima de 6 anos") sai.eto.push("corte de 84 m no cartão");
    if (calcular(ef("Etossuximida"), 50, 60).linhas[0][1] !== "250 mg (5 mL) 1x/dia, ou 15–40 mg/kg/dia (750–1.500 mg/dia)") sai.eto.push("50 kg: «" + calcular(ef("Etossuximida"), 50, 60).linhas[0][1] + "»");
    if (calcular(ef("Etossuximida"), 120, 60).linhas[0][1] !== "250 mg (5 mL) 1x/dia, ou 15–40 mg/kg/dia (1.500 mg/dia)") sai.eto.push("120 kg: «" + calcular(ef("Etossuximida"), 120, 60).linhas[0][1] + "»");
    /* 6) Fenitoína: comprimidos inteiros a até 25% de 5 mg/kg/dia (máx. 300); 32 a 50 kg de 12/12 h, acima de 50 kg de 8/8 h, abaixo de 32 kg sem receita */
    sai.nFeni = { "12": 0, "8": 0, "não": 0 };
    for (let w = 3; w <= 100; w += 0.5) { const t = rx("Fenitoína oral", w, 120), g = /^Dar 1 comprimido por via oral de (12|8) em \1 horas/.exec(t), k = g ? g[1] : "não";
      const esp = w < 32 ? "não" : w <= 50 ? "12" : "8";
      sai.nFeni[k]++; if (k !== esp) sai.feni.push(w + " kg: «" + t.slice(0, 70) + "»");
      if (k === "não" && t !== "[o comprimido inteiro de 100 mg não se ajusta a " + fmt(w) + " kg (5 mg/kg/dia = " + fmt(5 * w) + " mg/dia) e não há forma líquida à venda]") sai.feni.push(w + " kg: «" + t + "»"); }
    const f83 = calcular(ef("Fenitoína oral"), 20, 83).linhas.map(l => l.join(": ")).join(" | ");
    if (f83 !== "Bula: 5 mg/kg/dia (100 mg/dia), em 2 ou 3 tomadas; máx. 300 mg/dia | Manutenção usual: 4–8 mg/kg/dia (80–160 mg/dia)" || !calcular(ef("Fenitoína oral"), 20, 84).linhas.some(l => l[0] === "Acima de 6 anos") || calcular(ef("Fenitoína oral"), 80, 120).linhas[1][1] !== "4–8 mg/kg/dia (300 mg/dia)" || calcular(ef("Fenitoína oral"), 75, 120).linhas[1][1] !== "4–8 mg/kg/dia (300 mg/dia)" || calcular(ef("Fenitoína oral"), 74, 120).linhas[1][1] !== "4–8 mg/kg/dia (296–300 mg/dia)" || calcular(ef("Fenitoína oral"), 70, 120).linhas[0][1].indexOf("(300 mg/dia)") < 0) sai.feni.push("cartão: «" + f83 + "»");
    /* números e avisos que os cuidados repetem (calculados a partir das regras, não copiados) */
    const lo = ped("Lamotrigina").obs, to = ped("Topiramato").obs;
    [[lo, LAMO_PED.map(r => fmt(r[5][0])).join(", ").replace(/, (?=[^,]+$)/, " ou ") + " mg/dia nas semanas 1 e 2", "lamotrigina"], [lo, "abaixo de " + fmtPeso(Math.ceil(5 / 0.15 * 100) / 100) + " kg", "lamotrigina"], [lo, "A partir de 13 anos, esquema do adulto", "lamotrigina"], [lo, "comercialização informada", "lamotrigina"],
     [to, "abaixo de " + fmtPeso(Math.ceil(25 / 3 * 100) / 100) + " kg", "topiramato"], [to, "< 70 mL/min", "topiramato"], [to, "acima de 100 kg", "topiramato"],
     [ped("Clobazam").obs, "Dose única à noite, ao deitar", "clobazam"], [ped("Clobazam").obs, "comercialização informada", "clobazam"], [ped("Etossuximida").nv, "até 6 anos e 11 meses", "etossuximida (nv)"], [ped("Fenitoína oral").nv, "Fenital diz que o comprimido não deve ser partido", "fenitoína (nv)"], [ped("Lamotrigina").nv, "esquema infantil até 12 anos e 11 meses", "lamotrigina (nv)"]]
      .forEach(x => { if (x[0].indexOf(x[1]) < 0) sai.fixo.push(x[2] + ": cuidados sem «" + x[1] + "»"); });
    /* tags dos 5 (a fotografia não cobre as etiquetas) */
    const TAGS = { "Lamotrigina": ["Receita de controle especial", "Erupção na pele: suspender e reavaliar", "Nunca acelerar a titulação", "Dispersível de 5 mg: confirmar disponibilidade"], "Topiramato": ["Receita de controle especial", "Comprimido não pode ser partido", "Acidose metabólica e cálculo renal"], "Clobazam": ["Notificação B (receita azul)", "Contraindicado de 6 meses a 3 anos"], "Etossuximida": ["Receita de controle especial", "Hemograma: leucopenia e plaquetopenia"], "Fenitoína oral": ["Receita de controle especial", "Sem forma líquida à venda", "Dosar nível sérico"] };
    PED.forEach(n => { if (JSON.stringify(ped(n).tags) !== JSON.stringify(TAGS[n])) sai.fixo.push(n + ": etiquetas " + JSON.stringify(ped(n).tags)); });
    /* 7) Salbutamol spray: linha da crise leve só a partir de 6 anos (ou sem idade); fenoterol com o aviso da GINA 2026 */
    [[71, false], [72, true], [150, true], [null, true]].forEach(x => { const tem = ped("Salbutamol spray — crise").fn(20, x[0]).some(l => l[0] === "Crise leve (GINA 2026)" && l[1] === "4 jatos; se preciso, repetir 1 vez após 30–60 min");
      if (tem !== x[1]) sai.salb.push(x[0] + " m: " + (tem ? "tem" : "não tem") + " a linha da crise leve"); });
    if (ped("Fenoterol nebulização").obs.indexOf(GINA) < 0) sai.feno.push("Pediatria sem o aviso");
    if (adu("Fenoterol").obs.indexOf(GINA + ", que acelera a respiração e pode ser tomada por piora da asma.") < 0) sai.feno.push("adulto sem o aviso");
    /* 8) Receita com os 5 (40 kg, 8 anos e 4 meses): 4 substâncias de controle especial em 2 receitas (3 + 1) e o clobazam na notificação B */
    limpa(); PED.forEach(n => { selecionados[n] = true; });
    sai.partes = partesReceita(40, 100).map(p => p.id + " :: " + p.titulo + " :: " + (p.texto.match(/\n\d\) [^\n]+/g) || []).join(""));
    limpa();
    return sai;
  }, [LOTE12_PED, LOTE12_FIXO, LOTE12_LAMO, LOTE12_LAMO_CARTAO, LOTE12_TOPI, LOTE12_ETO, LOTE12_GINA]);
  checa("lote 12: 5 anticonvulsivantes na Neurologia da Pediatria, com idade mínima, tipo de receita e marcas à venda (Lamitor fora do adulto)", r.fixo.length === 0, r.fixo.join(" | "));
  checa("lote 12: lamotrigina — receita das semanas 1 e 2 em comprimidos inteiros de 5 mg, arredondada para baixo, nas 3 opções; teto na dose do adulto; a partir de 13 anos, esquema do adulto; sem idade, aviso", r.lamo.length === 0 && r.nLamo === 768 /* 10 a 150 kg: com valproato de 33,5 kg (234 pesos), sem valproato e com indutor de 17 kg (267 cada) */, r.nLamo + " receitas; " + r.lamo.slice(0, 4).join(" | "));
  checa("lote 12: topiramato — comprimido inteiro só onde cabe (adjuvante de 8,34 kg, monoterapia de 25 a 100 kg), dentro de 0,5–1 mg/kg; acima de 100 kg, mensagem; cartão coerente", r.topi.length === 0, r.topi.slice(0, 4).join(" | "));
  checa("lote 12: clobazam — meio comprimido 1 vez ao dia e contraindicação de 6 meses a 3 anos", r.clob.length === 0, r.clob.join(" | "));
  checa("lote 12: etossuximida — 5 mL 1 vez ao dia até 83 meses e de 12/12 h de 84 meses em diante; cartão de 20 kg", r.eto.length === 0, r.eto.join(" | "));
  checa("lote 12: fenitoína oral, 3 a 100 kg, comprimido inteiro — 12/12 h de 32 a 50 kg (37), 8/8 h acima de 50 kg (100), sem receita abaixo de 32 kg (58)", r.feni.length === 0 && r.nFeni["12"] === 37 && r.nFeni["8"] === 100 && r.nFeni["não"] === 58, JSON.stringify(r.nFeni) + " " + r.feni.slice(0, 4).join(" | "));
  checa("lote 12: salbutamol spray com a crise leve da GINA 2026 a partir de 6 anos; fenoterol (Pediatria e adulto) com o aviso da GINA 2026", r.salb.length === 0 && r.feno.length === 0, r.salb.concat(r.feno).join(" | "));
  checa("lote 12, receita com os 5 (40 kg): controle especial em 2 receitas (lamotrigina, topiramato e etossuximida; depois fenitoína) e clobazam na notificação B", r.partes.join(" ## ") === "c1 :: Controle especial (1 de 2) :: \n1) Lamotrigina, comprimido dispersível\n2) Topiramato 25 mg, comprimido\n3) Etossuximida 50 mg/mL, xarope ## c1-1 :: Controle especial (2 de 2) :: \n1) Fenitoína 100 mg, comprimido ## b1-0 :: Notificação B :: \n1) Clobazam 10 mg, comprimido", JSON.stringify(r.partes));
  checa("lote 12: sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
/* LOTE12-FIM */

/* ---------- Revisão geral de 21/12/2026 ---------- */
/* Escrito à mão a partir das bulas: [item, apresentação, kg, meses, texto da receita, com o intervalo]. */
const REVGERAL_RX = [
  ["Paracetamol", 0, 20, 72, "Dar 20 gotas por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 0, 45, 143, "Dar 35 gotas por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 0, 45, 144, "Dar 45 gotas por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 0, 60, 180, "Dar 55 gotas por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 0, 100, 200, "Dar 55 gotas por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 0, 60, null, "Dar 35 gotas por via oral de 6 em 6 horas, se dor ou febre."],
  ["Ibuprofeno", 0, 20, 72, "Dar 40 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 0, 60, 143, "Dar 40 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 0, 60, 144, "Dar 80 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 0, 60, null, "Dar 40 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."],
  ["Ibuprofeno", 1, 20, 72, "Dar 20 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 1, 60, 143, "Dar 20 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 1, 60, 144, "Dar 40 gotas por via oral de 8 em 8 horas, se dor ou febre, após alimentação."],
  ["Paracetamol", 3, 58, 180, "Tomar 1 comprimido por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 3, 60, 180, "Tomar 2 comprimidos por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 3, 100, 200, "Tomar 2 comprimidos por via oral de 6 em 6 horas, se dor ou febre."],
  ["Paracetamol", 4, 50, 180, "Tomar 1 comprimido por via oral de 6 em 6 horas, se dor ou febre."], ["Paracetamol", 4, 100, 200, "Tomar 1 comprimido por via oral de 6 em 6 horas, se dor ou febre."],
  ["Ibuprofeno", 4, 60, 180, "Tomar 1 comprimido por via oral de 8 em 8 horas, se dor ou febre, após alimentação."], ["Ibuprofeno", 4, 90, 200, "Tomar 1 comprimido por via oral de 8 em 8 horas, se dor ou febre, após alimentação."],
  ["Cefalexina", 2, 40, 150, "Tomar 1 cápsula por via oral de 6 em 6 horas por 7 dias."], ["Cefalexina", 2, 52, 170, "Tomar 1 cápsula por via oral de 6 em 6 horas por 7 dias."],
  ["Azitromicina", 1, 46, 150, "Tomar 1 comprimido por via oral 1 vez ao dia por 3 dias."],
  ["Claritromicina", 2, 40, 150, "Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias."], ["Claritromicina", 2, 60, 180, "Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias."], ["Claritromicina", 3, 45, 150, "[esta apresentação não se ajusta a 45 kg — escolher forma líquida]"], ["Claritromicina", 3, 65, 180, "Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias."],
  ["Metronidazol — giardíase", 1, 40, 150, "Tomar 1 comprimido por via oral de 8 em 8 horas por 5 dias."],
  ["Paracetamol", 3, 45, null, "[só a partir de 12 anos] Tomar 1 comprimido por via oral de 6 em 6 horas, se dor ou febre."], ["Claritromicina", 2, 35, null, "[só a partir de 12 anos] Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias."],
  ["Acetilcisteína", 2, 45, 150, "Tomar 15 mL por via oral 1 vez ao dia, à noite, por 5 dias."], ["Acetilcisteína", 3, 45, 150, "Dissolver 1 envelope em meio copo de água e tomar 1 vez ao dia, à noite, por 5 dias."], ["Acebrofilina", 1, 45, 150, "Tomar 10 mL por via oral de 12 em 12 horas por 5 dias."],
];
/* Problema digitado na Pediatria -> itens que têm de aparecer. */
const REVGERAL_BUSCA = {
  "febre": ["Dipirona oral", "Paracetamol", "Ibuprofeno"], "dor de cabeça": ["Paracetamol"], "otite": ["Amoxicilina — dose alta", "Ciprofloxacino + hidrocortisona otológico"], "dor de garganta": ["Penicilina benzatina", "Amoxicilina — dose padrão"],
  "pneumonia": ["Amoxicilina — dose padrão", "Azitromicina"], "itu": ["Cefalexina", "Sulfametoxazol + trimetoprima"], "asma": ["Salbutamol spray — crise", "Ipratrópio", "Prednisolona / prednisona"], "laringite": ["Dexametasona — crupe"],
  "vômito": ["Ondansetrona oral"], "diarreia": ["Zinco", "Plano C — desidratação grave"], "convulsão": ["Diazepam — crise convulsiva", "Midazolam — crise convulsiva", "Fenitoína — ataque"], "anafilaxia": ["Adrenalina — anafilaxia"], "alergia": ["Loratadina"],
  "epinefrina": ["Adrenalina — anafilaxia", "Adrenalina — PCR"], "sarna": ["Ivermectina", "Permetrina 5% loção"], "piolho": ["Ivermectina", "Permetrina 1% loção"], "prisão de ventre": ["Lactulose", "Macrogol 3350"], "influenza": ["Oseltamivir"], "sapinho": ["Nistatina suspensão oral"], "tosse": ["Ambroxol"], "conjuntivite": ["Tobramicina colírio"],
};
const REVGERAL_BUSCA_ADU = {
  "crise hipertensiva": ["Captopril", "Nitroprussiato de sódio"], "infarto": ["AAS", "Alteplase — IAM com supra"], "parada": ["Adrenalina — PCR"], "convulsão": ["Diazepam — crise convulsiva", "Midazolam IM — crise convulsiva"], "epinefrina": ["Adrenalina — PCR", "Adrenalina — anafilaxia"],
  "labirintite": ["Meclizina"], "pílula do dia seguinte": ["Levonorgestrel"], "dst": ["Ceftriaxona", "Penicilina benzatina"], "coluna": ["Ciclobenzaprina"],
};
/* Busca -> item que abre, em cada aba: o médico em pressa lê o primeiro cartão. */
const REVGERAL_ABRE = { ped: { "anafilaxia": "Adrenalina — anafilaxia", "choque anafilático": "Adrenalina — anafilaxia", "choque": "Expansão volêmica — choque", "choque séptico": "Expansão volêmica — choque", "asma": "Salbutamol spray — crise", "crise de asma": "Salbutamol spray — crise",
    "convulsão": "Diazepam — crise convulsiva", "convulsão febril": "Diazepam — crise convulsiva", "parada cardíaca": "Adrenalina — PCR", "parada": "Adrenalina — PCR", "meningite": "Ceftriaxona — meningite / infecção grave", "febre": "Dipirona oral", "sarna": "Tópicos, nasais e soro para inalação", "cefa": "Cefalexina", "dia": "Diazepam — crise convulsiva", "herpes": "Aciclovir — gengivoestomatite herpética", "coqueluche": "Azitromicina", "astro": "Azitromicina", "varicela": "Aciclovir — varicela", "diarreia": "Soro de reidratação oral — Plano A (domicílio)", "desidratação": "Soro de reidratação oral — Plano B", "giardíase": "Metronidazol — giardíase", "amebíase": "Metronidazol — amebíase", "estado de mal": "Diazepam — crise convulsiva", "opioide": "Naloxona", "reação alérgica": "Dexclorfeniramina" },
  adu: { "parada": "Adrenalina — PCR", "parada cardíaca": "Adrenalina — PCR", "parada cardiorrespiratória": "Adrenalina — PCR", "infarto": "AAS", "infarto agudo do miocárdio": "AAS", "convulsão": "Diazepam — crise convulsiva", "anafilaxia": "Adrenalina — anafilaxia", "choque": "Noradrenalina", "asma": "Salbutamol", "crise asmática": "Salbutamol", "tep": "Enoxaparina", "dramin": "Dimenidrinato injetável (DL)", "iam": "AAS", "sepse": "Noradrenalina", "meningite": "Ceftriaxona", "estado de mal": "Diazepam — crise convulsiva", "cad": "Insulina regular — cetoacidose e estado hiperosmolar", "constructor": null } };
async function testeRevisaoGeral(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(([RX, BP, BA]) => {
    const sai = { adulto: [], rx: [], varre: [], glic: [], textos: [], busca: [], nomes: [], nVarre: 0 }, ped = n => MEDS.filter(x => x.nome === n)[0];
    const card = (m, w, i) => calcular(m, w, i).linhas.map(l => l.join(": ")).join("; ");
    /* 1) Apresentações de adulto do mucolítico: abaixo de 12 anos não há dose, nem no cartão nem na receita */
    [["Acetilcisteína", 2, "15 mL", "xarope pediátrico"], ["Acetilcisteína", 3, "1 envelope", "granulado de 100 mg"], ["Acebrofilina", 1, "10 mL", "xarope pediátrico"]].forEach(([n, k, dose, outra]) => {
      const m = efetivo(ped(n), k);
      if (m.idadeMin !== 144) sai.adulto.push(n + " " + k + ": idade mínima " + m.idadeMin);
      for (let i = 0; i <= 215; i++) { const t = itemReceita(m, 30, i).texto, c = card(m, 30, i), ok = i >= 144;
        if ((t.indexOf(dose) >= 0) !== ok || (c.indexOf(dose) >= 0) !== ok || (!ok && (t.indexOf(outra) < 0 || c.indexOf(outra) < 0 || /\d+ ?(mL|envelope)/.test(t)))) sai.adulto.push(n + " " + k + " " + i + " m: " + t + " // " + c); }
      if (itemReceita(m, 30, null).texto.indexOf("[só a partir de 12 anos] ") !== 0) sai.adulto.push(n + " " + k + " sem idade: " + itemReceita(m, 30, null).texto);
    });
    /* 2) Receitas conferidas à mão */
    RX.forEach(([n, k, w, i, esp]) => { const t = itemReceita(efetivo(ped(n), k), w, i).texto; if (t !== esp) sai.rx.push([n, k, w, i].join(" ") + ": " + t); });
    /* 3) Formas sólidas com dose de adulto: de 12 anos em diante sempre há dose a partir do peso escrito, sem passar do teto do adulto; abaixo de 12 anos a dose de adulto nunca entra */
    const TETO = { "Paracetamol": 1000, "Ibuprofeno": 400, "Cefalexina": 1000, "Claritromicina": 500, "Metronidazol — giardíase": 250 }, com = [];
    MEDS.forEach(m0 => (m0.aps || []).forEach((ap, k) => { if (!ap.adulto) return; com.push(m0.nome + "|" + k + "|" + ap.adulto.join("|"));
      const m = efetivo(m0, k);
      for (let w = 20; w <= 150; w++) [96, 143, 144, 215, null].forEach(i => { sai.nVarre++;
        const f = faixaDose(m, w, i), u = unidadesDose(m, w, f, i), c = card(m, w, i), t = itemReceita(m, w, i).texto, grande = i != null && i >= 144;
        if (grande && w >= ap.adulto[1] && (!u || /não se ajusta/.test(c + t))) sai.varre.push(m0.nome + " " + k + " " + w + " kg " + i + ": " + c);
        if (u && u.n * m.mg > TETO[m0.nome]) sai.varre.push(m0.nome + " " + k + " " + w + " kg " + i + ": acima do teto, " + c);
        if (u && u.adulto !== /dose usual do adulto/.test(c)) sai.varre.push(m0.nome + " " + k + " " + w + " kg " + i + ": rótulo, " + c);
        if (!grande && /dose usual do adulto/.test(c)) sai.varre.push(m0.nome + " " + k + " " + w + " kg " + i + ": dose de adulto em criança"); }); }));
    sai.com = com.join("; ");
    sai.ps = linhasPSped(efetivo(ped("Paracetamol"), 3), 60, 180).join(" | ") + " // " + linhasPSped(efetivo(ped("Ibuprofeno"), 4), 90, 180).join(" | ");
    /* 4) Glicose: 25 g por dose, no máximo, nas duas concentrações */
    for (let w = 3; w <= 150; w++) [[0, 5, 10, 250], [1, 2, 4, 100]].forEach(([k, mn, mx, teto]) => { const f = faixaDose(efetivo(ped("Glicose — hipoglicemia"), k), w, 60);
      if (Math.abs(f.a - Math.min(mn * w, teto)) > 1e-9 || Math.abs(f.b - Math.min(mx * w, teto)) > 1e-9) sai.glic.push(k + " " + w + " kg: " + f.a + "-" + f.b); });
    /* Gotas: cartão, linha de conduta e receita com o mesmo teto; rótulo da dose de adulto escrito à mão */
    sai.gotas = [[80, 143], [80, 180]].map(x => { const m = efetivo(ped("Paracetamol"), 0); return card(m, x[0], x[1]).match(/Gotas: ([^;]+)/)[1] + ", " + linhasPSped(m, x[0], x[1]).map(l => l.match(/\d+ GOTAS/)[0]).join(" e "); }).join(" | ");
    sai.rotulo = [["Paracetamol", 3, 60], ["Cefalexina", 2, 52], ["Claritromicina", 2, 50]].map(x => card(efetivo(ped(x[0]), x[1]), x[2], 180).match(/Unidades: ([^;]+)/)[1]).join(" | ") + " || " + ["Acebrofilina"].map(n => card(efetivo(ped(n), 1), 45, 150));
    sai.claIdade = [2, 3].map(k => efetivo(ped("Claritromicina"), k).idadeMin + " " + /contraindicado em menores de 12 anos/.test(efetivo(ped("Claritromicina"), k).obsAp) + " " + (efetivo(ped("Claritromicina"), k).obsAp.match(/[\d.]+ mg/g) || []).join("/")).join("; ");
    sai.glicTxt = card(efetivo(ped("Glicose — hipoglicemia"), 0), 60, 180);
    /* 5) Textos */
    [["Paracetamol", "freq", "sem passar de 4 g/dia"], ["Glicose — hipoglicemia", "obs", "no máximo 25 g por dose (250 mL de SG 10% ou 100 mL de SG 25%)"], ["Paracetamol", "obs", "limita as gotas a 55 por dose (há bula mais nova que admite 70)"], ["Expansão volêmica — choque", "obs", "não tem teto em mL"], ["Soro de reidratação oral — Plano B", "obs", "não fixa teto de volume"]].forEach(x => { if (ped(x[0])[x[1]].indexOf(x[2]) < 0) sai.textos.push(x[0]); });
    $("peso").value = "50"; $("idade").value = "15"; render(); sai.alerta = $("alertas").textContent;
    /* 6) Busca por problema */
    const acha = (L, q) => L.filter(m => casaBusca(q, m.nome, textoItem(m), marcasDe(m).join(" "))).map(m => m.nome).concat(L === MEDS ? TOPICOS.filter(t => casaBusca(q, t[0], t[1], "")).map(t => t[0]) : []);
    [[MEDS, BP], [ADULTO, BA]].forEach(([L, B]) => Object.keys(B).forEach(q => { const a = acha(L, q); B[q].forEach(n => { if (a.indexOf(n) < 0) sai.busca.push(q + " não acha " + n); }); }));
    PROBLEMAS_PED.forEach(p => p[1].forEach(n => { if (n !== "__topicos" && !ped(n)) sai.nomes.push(n); }));
    sai.adultoLimpo = textoItem(ADULTO.filter(m => m.nome === "Paracetamol")[0]).indexOf("cefaleia enxaqueca") < 0;
    return sai;
  }, [REVGERAL_RX, REVGERAL_BUSCA, REVGERAL_BUSCA_ADU]);
  const abre = await page.evaluate(A => { const sai = [];
    ["ped", "adu"].forEach(modo => { trocarModo(modo); $("peso").value = modo === "ped" ? "18" : "70"; $("idade").value = modo === "ped" ? "5" : "";
      Object.keys(A[modo]).forEach(q => { $("busca").value = q; delete selItem[modo]; render(); const on = document.querySelector("#rol .it.on .nm"), v = on ? on.textContent : null; if (v !== A[modo][q]) sai.push(modo + " " + q + ": abriu " + v); }); });
    const nomes = L => q => L.filter(m => casaBusca(q, m.nome, textoItem(m), marcasDe(m).join(" "))).map(m => m.nome), P = nomes(MEDS), D = nomes(ADULTO);
    if (P("febre").indexOf("Morfina") >= 0 || P("organofosforado").length || D("infarto").indexOf("Adenosina") >= 0 || D("parada cardíaca").indexOf("Amiodarona — PCR") < 0 || P("ist").length || D("dor de garganta").indexOf("Benzidamina") < 0 || D("dor de cabeça").indexOf("Orfenadrina + dipirona + cafeína") < 0) sai.push("lixo ou falta na busca: " + D("infarto").join(", ") + " // " + P("ist").join(", ") + " // " + D("dor de garganta").join(", "));
    $("busca").value = ""; return sai; }, REVGERAL_ABRE);
  checa("revisão geral: a busca por problema abre o item de 1ª escolha (anafilaxia, choque, parada, asma, convulsão, infarto e outros)", abre.length === 0, abre.join(" | "));
  checa("revisão geral: acetilcisteína 40 mg/mL e 600 mg e acebrofilina 10 mg/mL só a partir de 12 anos, no cartão e na receita", r.adulto.length === 0, r.adulto.slice(0, 4).join(" | "));
  checa("revisão geral: " + REVGERAL_RX.length + " receitas de criança e adolescente escritas à mão (gotas e formas sólidas)", r.rx.length === 0, r.rx.join(" | "));
  checa("revisão geral: forma sólida com dose de adulto a partir de 12 anos, sem buraco de peso, sem passar do teto e nunca abaixo de 12 anos", r.varre.length === 0 && r.nVarre === 6 * 131 * 5, r.nVarre + "; " + r.varre.slice(0, 4).join(" | "));
  checa("revisão geral: paracetamol em gotas com o mesmo teto no cartão e na linha (35 até 12 anos; 55 depois)", r.gotas === "35 gotas, 35 GOTAS | 55 gotas, 55 GOTAS", r.gotas);
  checa("revisão geral: rótulo da dose de adulto e frequência da acebrofilina, escritos à mão", r.rotulo === "2 comprimidos (1.000 mg) — dose usual do adulto (12 anos ou mais), fora da faixa por kg | 1 cápsula (500 mg) — dose usual do adulto (12 anos ou mais), fora da faixa por kg | 1 comprimido (250 mg) — dose usual do adulto (12 anos ou mais), fora da faixa por kg || Dose: 100 mg (10 mL); Frequência: 12/12 h", r.rotulo);
  checa("revisão geral: claritromicina em comprimido só a partir de 12 anos, com a dose de bula nos cuidados", r.claIdade === "144 true 250 mg/500 mg; 144 true 250 mg/500 mg", r.claIdade);
  checa("revisão geral: apresentações com dose de adulto e seus pesos mínimos", r.com === "Paracetamol|3|2|50; Paracetamol|4|1|50; Ibuprofeno|4|1|40; Cefalexina|2|1|40; Claritromicina|2|1|39; Metronidazol — giardíase|1|1|40", r.com);
  checa("revisão geral: a linha de conduta usa a mesma dose do cartão", /^PARACETAMOL 1\.000 MG \(2 COMPRIMIDOS\) VO/.test(r.ps) && /IBUPROFENO 300 MG \(1 COMPRIMIDO\) VO/.test(r.ps), r.ps);
  checa("revisão geral: glicose com teto de 25 g por dose, de 3 a 150 kg, nas duas concentrações", r.glic.length === 0 && /250 mL/.test(r.glicTxt), r.glicTxt + " " + r.glic.slice(0, 3).join(" | "));
  checa("revisão geral: avisos de teto diário do paracetamol, de volume em adolescente e de peso ≥ 40 kg", r.textos.length === 0 && /infusões contínuas e os volumes de soro seguem só o peso/.test(r.alerta), r.textos.join(", ") + " " + r.alerta);
  checa("revisão geral: a busca acha por problema clínico na Pediatria e por sinônimo no adulto", r.busca.length === 0 && r.nomes.length === 0 && r.adultoLimpo, r.busca.concat(r.nomes).join(" | "));
  checa("revisão geral: sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* ---------- Nova interface (dez/2026): ordem da busca, celular com abas embaixo, fixados e voltar ---------- */
async function testeInterface(browser) {
  const estado = p => p.evaluate(() => { const t = document.querySelector("#det h3"), on = document.querySelector(".it.on"), d = document.getElementById("det"); return { h3: t ? t.childNodes[0].data : null, on: on ? on.querySelector(".nm").textContent : null, junto: !!(on && d && on.nextSibling === d), atalhos: [].map.call(document.querySelectorAll(".atalho"), e => e.textContent), secoes: [].map.call(document.querySelectorAll("#rol h2"), e => e.textContent), itens: [].map.call(document.querySelectorAll("#rol .nm"), e => e.textContent) }; });
  const busca = async (p, t) => { await p.fill("#busca", t); await p.waitForTimeout(230); return estado(p); };

  /* Computador */
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  let e = await busca(page, "anafilaxia");
  checa("'anafilaxia' abre a adrenalina IM, não a infusão", e.h3 === "Adrenalina — anafilaxia", JSON.stringify(e.itens.slice(0, 3)));
  e = await busca(page, "adrenalina");
  checa("'adrenalina': as três adrenalinas antes da noradrenalina", e.itens.slice(0, 3).every(n => /^Adrenalina/.test(n)) && e.itens.indexOf("Noradrenalina") > 2, e.itens.join(" | "));
  e = await busca(page, "desonida");
  checa("'desonida' vem antes da budesonida", e.itens[0] === "Desonida" && e.itens.some(n => /^Budesonida/.test(n)), e.itens.join(" | "));
  e = await busca(page, "epinefrina");
  checa("'epinefrina' traz primeiro as adrenalinas", e.itens.slice(0, 3).every(n => /^Adrenalina/.test(n)), e.itens.join(" | "));
  for (const t of ["rocephin", "ceftriaxoma", "dipirna"]) {
    e = await busca(page, t);
    checa("erro de digitação '" + t + "': sugere o nome, com aviso e sem abrir o cartão", e.h3 === null && e.itens.some(n => /^(Ceftriaxona|Dipirona)/.test(n)) && /Nada com/.test(await page.locator("#lista .alert").innerText()), JSON.stringify(e));
  }
  await page.locator("#rol .it").first().click();
  checa("tocar no nome parecido abre o cartão dele", (e = await estado(page)).h3 !== null && e.h3 === e.on, JSON.stringify(e));
  e = await busca(page, "glasgow");
  checa("nome de escala no Adulto oferece a aba Escalas", e.atalhos.length === 1 && /Escalas/.test(e.atalhos[0]), e.atalhos.join());
  await page.locator(".atalho").click();
  checa("o atalho abre as Escalas com a mesma busca", (await page.evaluate(() => modoApp)) === "esc" && (await page.locator("#rol .it").count()) >= 1);
  await page.click("#modoPed"); await page.fill("#peso", "14"); await page.fill("#idade", "3");
  e = await busca(page, "hiperglicemia");
  checa("'hiperglicemia' nunca sugere a glicose da hipoglicemia", e.h3 === null && !e.itens.some(n => /hipoglicemia/i.test(n)), JSON.stringify(e));
  e = await busca(page, "cefalotina");
  checa("Pediatria: item que só existe no Adulto é apontado, sem sugerir parecido", e.h3 === null && e.itens.length === 0 && /Só na aba Adulto \(dose de adulto\): Cefalotina/.test(e.atalhos.join()), JSON.stringify(e));
  await busca(page, "dipirona"); await page.click("#modoAdu");
  checa("a busca acompanha a troca entre Pediatria e Adulto", (await page.inputValue("#busca")) === "dipirona" && /^Dipirona/.test((await estado(page)).h3));
  await page.focus("#busca"); await page.keyboard.press("Escape");
  checa("Esc limpa a busca", (await page.inputValue("#busca")) === "" && (await page.locator(".abrecat").count()) > 20);
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("/");
  checa("a tecla / leva à busca sem escrever a barra", await page.evaluate(() => document.activeElement.id === "busca" && document.activeElement.value === ""));
  await busca(page, "dipirona"); await page.locator(".fixa").click(); await busca(page, "");
  checa("a estrela põe o medicamento em Fixados, só pelo nome", (await page.locator(".casa .cel").first().innerText()) === "Dipirona injetável" && (await page.evaluate(() => Object.keys(window.localStorage).sort().join())) === "fixados", await page.locator(".casa").innerText().then(t => t.slice(0, 80)));
  await page.click("#modoFicha");
  checa("computador: a Ficha não ganha barra sobre os botões", !(await page.locator("#barra").isVisible()));
  checa("nova interface no computador sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();

  /* Celular */
  const m = await abrir(browser, 390), p = m.page;
  await p.setViewportSize({ width: 390, height: 700 });
  for (const w of [360, 375, 390, 440]) { await p.setViewportSize({ width: w, height: 700 }); for (const b of ["#modoPed", "#modoAdu"]) { await p.click(b); const h = await p.evaluate(() => [document.querySelector("header").offsetHeight, document.documentElement.scrollWidth - window.innerWidth]); checa("celular " + w + " px " + b + ": topo de até 125 px, sem rolagem lateral", h[0] <= 125 && h[1] <= 0, h.join()); } }
  await p.setViewportSize({ width: 390, height: 700 });
  const pequenos = await p.evaluate(() => [].filter.call(document.querySelectorAll("header button, .cel"), b => b.offsetHeight && b.offsetHeight < 44).map(b => b.textContent.trim() + " " + b.offsetHeight));
  checa("celular: alvos de toque com 44 px ou mais", pequenos.length === 0, pequenos.join(" | "));
  await p.click("#modoPed"); await p.fill("#peso", "14"); await p.fill("#idade", "3");
  e = await busca(p, "ceftriaxona");
  checa("celular: dois itens com o nome digitado, nenhum abre sozinho", e.h3 === null && e.itens.length >= 2, JSON.stringify(e));
  await p.locator("#rol .it").nth(1).click(); e = await estado(p);
  checa("celular: o cartão abre logo abaixo da linha tocada", e.junto && e.h3 === e.on, JSON.stringify(e));
  const zoom = await p.evaluate(() => [].filter.call(document.querySelectorAll("select, input, textarea"), x => parseFloat(getComputedStyle(x).fontSize) < 16).map(x => x.id || x.className));
  checa("celular: nenhum campo com letra menor que 16 px (o iPhone daria zoom)", zoom.length === 0, zoom.join());
  await p.goBack(); await p.waitForTimeout(60); e = await estado(p);
  checa("voltar fecha o cartão e mantém a busca", e.h3 === null && e.itens.length >= 2 && (await p.inputValue("#busca")) === "ceftriaxona", JSON.stringify(e));
  await busca(p, "amoxicilina"); await p.locator("#rol .it").first().click(); await p.locator("#det .btn", { hasText: "+ Receita" }).click();
  checa("celular: a aba Receita conta os itens", (await p.locator("#abaRx b").innerText()) === "1");
  await p.click("#modoEsc"); await p.click("#abaRx");
  checa("abrir a receita a partir das Escalas volta ao modo dos itens (Pediatria)", (await p.evaluate(() => modoApp)) === "ped" && (await p.locator("#rxTexto").isVisible()));
  await p.goBack(); await p.waitForTimeout(60);
  checa("voltar fecha a receita", !(await p.locator("#rxTexto").isVisible()));
  await p.click("#abaRx"); await p.click("#fecharRx"); await p.waitForTimeout(60);
  checa("Fechar fecha a receita", !(await p.locator("#rxTexto").isVisible()));
  p.once("dialog", d => d.accept());
  await p.click("#modoFicha"); await p.click("#novoM");
  checa("'Novo' a partir da Ficha zera o contador da receita", (await p.locator("#abaRx b").count()) === 0 && (await p.inputValue("#peso")) === "");
  await p.click("#modoAdu"); await p.locator(".abrecat", { hasText: /^Drogas vasoativas/ }).click();
  checa("celular: a classe mostra a lista fechada", (await p.locator("#rol .it").count()) === 10 && (await p.locator("#det").count()) === 0);
  await p.goBack(); await p.waitForTimeout(60);
  checa("voltar da classe leva às classes", (await p.locator(".abrecat").count()) > 20 && (await p.evaluate(() => modoApp)) === "adu");
  await p.evaluate(() => { fixados = { "A:Sulfametoxazol + trimetoprima injetável": 1 }; render(); });
  await p.locator(".casa .cel").first().click(); await p.waitForTimeout(60);
  const y = await p.evaluate(() => document.querySelector("#det h3").getBoundingClientRect().top);
  checa("celular: o fixado abre com o cartão à vista", y > 100 && y < 350, String(y));
  checa("nova interface no celular sem erro de JavaScript", m.erros.length === 0, m.erros.join(" | "));
  await p.close();
}

/* O "voltar" e o "fechar" nunca podem mostrar o cartão de outro medicamento nem de outro paciente. */
async function testeVoltar(browser) {
  const m = await abrir(browser, 390), p = m.page; await p.setViewportSize({ width: 390, height: 700 });
  const est = () => p.evaluate(() => { const t = document.querySelector("#det h3"), on = document.querySelector("#rol .it.on .nm"); return { h3: t ? t.childNodes[0].data : null, on: on ? on.textContent : null, modo: modoApp, cat: catAtual, q: $("busca").value, rx: painelAberto(), rot: $("rotModo").textContent, y: window.pageYOffset, casa: !!document.querySelector(".casa") }; });
  const busca = async t => { await p.fill("#busca", t); await p.waitForTimeout(230); return est(); };
  const voltar = async () => { await p.goBack(); await p.waitForTimeout(120); return est(); };
  const it = n => p.locator("#rol .it").filter({ has: p.locator(".nm", { hasText: n }) }).first(), classe = n => p.locator(".abrecat", { hasText: n }).first();
  const ok = (nome, c, e) => checa("voltar: " + nome, c, JSON.stringify(e));
  let e = await est();
  ok("a tela inicial da Pediatria só tem as classes, sem cartão aberto", e.casa && e.h3 === null, e);
  await p.fill("#peso", "14"); await p.fill("#idade", "3");
  await classe(/^Analgésicos/).click(); await it("Dipirona oral").click(); await busca("oseltamivir");
  await p.click("#abaRx"); await p.click("#fecharRx"); await p.waitForTimeout(80); e = await est();
  ok("fechar a receita mantém a busca e o cartão que estavam na tela", e.h3 === "Oseltamivir" && e.q === "oseltamivir" && !e.rx, e);
  e = await voltar(); ok("depois da busca, volta à classe com o cartão que estava aberto nela", e.h3 === "Dipirona oral" && e.q === "" && /^Analg/.test(e.cat), e);
  e = await voltar(); ok("o cartão fecha e a classe fica", e.h3 === null && /^Analg/.test(e.cat), e);
  e = await voltar(); ok("da classe às classes", e.casa && e.cat === "Todos", e);
  await busca("dipirona"); await it("Dipirona oral").click(); await it("Dipirona injetável").click(); await it("Dipirona injetável").click(); e = await est();
  ok("tocar na linha aberta fecha, sem abrir o cartão anterior", e.h3 === null && e.on === null, e);
  e = await voltar(); ok("um só toque depois de fechar já muda a tela", e.q === "" && e.casa, e);
  await busca("dipirona"); await it("Dipirona oral").click(); await it("Dipirona injetável").click(); e = await voltar();
  ok("com um cartão trocado por outro, volta à lista", e.h3 === null && e.q === "dipirona", e);
  await busca("ceftriaxoma"); await p.click("#abaRx"); await p.click("#fecharRx"); e = await est();
  ok("nome parecido continua fechado depois de abrir e fechar a receita", e.h3 === null && !e.rx, e);
  await p.click("#modoAdu"); e = await est(); ok("o rótulo do cabeçalho segue a aba", e.rot === "Adulto", e);
  await busca("ceftriaxona"); await it("Vancomicina").click(); e = await voltar();
  ok("o item que só cita o termo fecha", e.h3 !== "Vancomicina" && e.on !== "Vancomicina", e);
  await busca(""); await classe(/^Intubação/).click(); await it("Fentanil").click(); await it("Etomidato").click(); await p.fill("#peso", "70"); await p.click("#novoM");
  e = await voltar(); ok("depois de 'Novo', nenhum cartão, busca nem peso do paciente anterior", e.h3 === null && e.q === "" && (await p.inputValue("#peso")) === "" && !e.rx, e);
  await p.click("#modoPed"); await busca("cefalotina"); await p.locator(".atalho").first().click(); e = await est(); ok("o atalho leva ao Adulto", e.modo === "adu" && e.rot === "Adulto", e);
  e = await voltar(); ok("do atalho volta à Pediatria com a busca", e.modo === "ped" && e.rot === "Pediatria" && e.q === "cefalotina", e);
  await busca("glasgow"); await p.locator(".atalho").first().click(); e = await voltar(); ok("do atalho das Escalas volta à Pediatria", e.modo === "ped", e);
  await p.click("#modoEsc"); await busca(""); await p.locator("#rol .it").nth(0).click(); await p.locator("#rol .it").nth(1).click(); await p.locator("#rol .it").nth(1).click(); e = await est();
  ok("Escalas: tocar na linha aberta fecha, sem abrir a anterior", e.h3 === null, e);
  await p.click("#modoAdu"); e = await busca("covid"); ok("celular: item único que só cita o termo não abre sozinho", e.h3 === null && (await p.locator("#rol .it").count()) === 1, e);
  /* Um só item com o nome digitado abre sozinho; depois que o médico fecha um cartão, nada abre no lugar */
  const fechado = x => x.h3 === null && x.on === null;
  e = await busca("desonida"); ok("um só item com o nome digitado abre sozinho", e.h3 === "Desonida", e);
  await it("Budesonida").click(); const outro = await est(); await p.locator("#rol .it.on").click(); e = await est();
  ok("fechar o item que só cita o termo não abre o do nome digitado", /^Budesonida/.test(outro.h3) && fechado(e), [outro, e]);
  await p.fill("#peso", "71"); e = await est(); ok("mudar o peso não reabre o cartão fechado", fechado(e), e);
  await it("Budesonida").click(); e = await voltar(); ok("voltar do item que só cita o termo leva à lista fechada", fechado(e) && e.q === "desonida", e);
  await p.click("#abaRx"); await voltar(); await p.goForward(); await p.waitForTimeout(120); await p.click("#fecharRx"); e = await est();
  ok("avançar até a receita e fechá-la não reabre cartão fechado", fechado(e) && !e.rx, e);
  e = await busca("desonid"); ok("uma busca nova volta a abrir o item do nome", e.h3 === "Desonida", e);
  await p.locator("#rol .it.on").click(); e = await est(); ok("o cartão que abriu sozinho fecha ao toque", fechado(e), e);
  await p.locator("#rol .it").first().click(); e = await est(); ok("e abre de novo ao toque", e.h3 === "Desonida", e);
  await p.click("#modoEsc"); e = await busca("killip"); const so = await est(); await p.locator("#rol .it").first().click(); e = await est();
  ok("Escalas: a escala única abre sozinha e fecha ao toque", so.on !== null && fechado(e), [so, e]);
  await busca(""); await p.click("#modoAdu");
  await busca("gripe"); checa("Adulto: 'gripe' traz o oseltamivir em primeiro", (await p.locator("#rol .it .nm").first().innerText()) === "Oseltamivir");
  await busca("influenza"); checa("Adulto: 'influenza' traz o oseltamivir antes da rifampicina", (await p.locator("#rol .it .nm").first().innerText()) === "Oseltamivir");
  await busca("ampicilina"); checa("Adulto: o nome idêntico ao digitado vem primeiro", (await p.locator("#rol .it .nm").first().innerText()) === "Ampicilina");
  e = await busca("meningite"); checa("Adulto no celular: 'meningite' põe a ceftriaxona em primeiro, sem abrir sozinha", e.h3 === null && (await p.locator("#rol .it .nm").first().innerText()) === "Ceftriaxona", JSON.stringify(e));
  /* Cartão aberto numa aba, busca trocada na outra: voltar não abre outro item */
  await p.click("#modoPed"); await busca("dipirona"); await it("Dipirona oral").click(); await p.click("#modoAdu"); await busca("ceftriaxona"); e = await voltar();
  ok("cartão que saiu da lista não vira o cartão de outro item", e.modo === "ped" && e.h3 === null && e.q === "ceftriaxona", e);
  /* Cartão aberto antes de 'Novo', em outra aba */
  await busca(""); await p.click("#modoAdu"); await classe(/^Intubação/).click(); await it("Fentanil").click(); await p.click("#modoEsc"); await p.click("#novoM"); e = await voltar();
  ok("cartão aberto do paciente anterior não reabre depois de 'Novo'", e.modo === "adu" && e.h3 === null, e);
  /* Computador: clicar na aba já ativa não cria passo vazio */
  { const d = await abrir(browser, 1366), q = d.page; await q.click("#modoAdu"); await q.fill("#busca", "oseltamivir"); await q.waitForTimeout(230); await q.locator("#rol .it").first().click(); await q.click("#modoAdu"); await q.goBack(); await q.waitForTimeout(120);
    checa("computador: o primeiro voltar já muda a tela", (await q.inputValue("#busca")) === "" && (await q.locator(".abrecat").count()) > 20 && d.erros.length === 0); await q.close(); }
  /* Receita de adulto a partir das Escalas */
  await p.click("#modoAdu"); await busca("ciclobenzaprina"); if ((await est()).h3 === null) await it("Ciclobenzaprina").click(); await p.locator("#det .btn", { hasText: "+ Receita" }).first().click();
  await p.click("#modoPed"); await p.click("#modoEsc"); await p.click("#abaRx"); e = await est();
  ok("receita com item de adulto abre na aba Adulto", e.modo === "adu" && e.rx && e.rot === "Adulto", e);
  e = await voltar(); ok("da receita volta às Escalas", e.modo === "esc" && !e.rx, e);
  await p.goForward(); await p.waitForTimeout(120); e = await est(); ok("avançar reabre a receita", e.rx && e.modo === "adu", e);
  await p.click("#painel", { position: { x: 5, y: 5 } }); ok("tocar no fundo fecha a receita", !(await est()).rx, await est());
  /* Rolagem */
  await busca(""); await p.click("#modoAdu"); await p.evaluate(() => window.scrollTo(0, 500)); const y0 = (await est()).y; await classe(/^Analg/).evaluate(b => b.click()); e = await voltar();
  ok("a rolagem da tela anterior volta", y0 > 300 && Math.abs(e.y - y0) < 40, [y0, e]);
  /* Fixados: sobrevivem a recarregar; conteúdo estranho no navegador não quebra */
  await busca("captopril"); if ((await est()).h3 === null) await it("Captopril").click(); await p.locator(".fixa").first().click(); await p.reload(); await p.click("#modoAdu");
  checa("fixados voltam depois de recarregar", (await p.locator(".casa .cel").first().innerText()) === "Captopril", await p.locator(".casa .cel").first().innerText());
  for (const v of ["5", "[]", '"x"', "{quebrado", "null"]) { await p.evaluate(v => window.localStorage.setItem("fixados", v), v); await p.reload(); await p.click("#modoAdu"); await busca("captopril"); if ((await est()).h3 === null) await it("Captopril").click(); await p.locator(".fixa").first().click(); checa("fixados com conteúdo inválido (" + v + "): a estrela funciona", (await p.evaluate(() => window.localStorage.getItem("fixados"))) === '{"A:Captopril":1}'); }
  const calc = await p.evaluate(() => { trocarModo("adu"); abrirItem(ADULTO.filter(x => x.nome === "Captopril")[0]); return !!document.querySelector("#det .dose-cx"); });
  checa("a dose do cartão fica no quadro de destaque", calc);
  checa("voltar: sem erro de JavaScript", m.erros.length === 0, m.erros.join(" | "));
  await p.close();
}

/* ---------- Identidade visual "Rótulo" (22/12/2026): só aparência; nenhum texto de cartão pode mudar ---------- */
async function testeIdentidade(browser) {
  /* Letras embutidas, sem pedir nada à rede */
  const pedidos = [];
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, colorScheme: "light" }); page.setDefaultTimeout(8000);
  const erros = []; page.on("pageerror", e => erros.push(e.message)); page.on("console", m => { if (m.type() === "error") erros.push(m.text()); });
  page.on("request", r => { if (!/^(file|data|about):/.test(r.url())) pedidos.push(r.url()); });
  await page.goto("file://" + path.resolve(__dirname, "..", "index.html"));
  const f = await page.evaluate(async () => { await document.fonts.ready; await Promise.all(['400 16px Barlow', '500 16px Barlow', '600 16px Barlow', '700 16px Barlow', '600 16px "Barlow SC"', '700 16px "Barlow SC"'].map(x => document.fonts.load(x, "Dose 7,4 mL ≥ ≤ ≈")));
    const faces = []; document.fonts.forEach(x => faces.push(x.family.replace(/["']/g, "") + " " + x.weight + " " + x.status));
    return { faces: faces.sort(), corpo: getComputedStyle(document.body).fontFamily, h1: getComputedStyle(document.querySelector("header h1")).fontFamily, receita: getComputedStyle(document.getElementById("rxTexto")).fontFamily }; });
  checa("identidade: seis letras embutidas e carregadas (Barlow 400 a 700, Barlow SC 600 e 700)", f.faces.join("|") === "Barlow 400 loaded|Barlow 500 loaded|Barlow 600 loaded|Barlow 700 loaded|Barlow SC 600 loaded|Barlow SC 700 loaded", f.faces.join("|"));
  checa("identidade: o texto usa Barlow e os títulos Barlow SC, com a letra do sistema de reserva", /^"?Barlow"?,.*sans-serif$/.test(f.corpo) && /^"?Barlow SC"?,/.test(f.h1), f.corpo + " // " + f.h1);
  checa("identidade: o texto da receita continua em letra de largura fixa", /mono/i.test(f.receita), f.receita);
  const semGlifo = await page.evaluate(() => { const usados = {}; const junta = t => { for (const c of String(t)) usados[c] = 1; };
    MEDS.concat(ADULTO).forEach(m => junta(JSON.stringify(m))); const c = document.createElement("canvas").getContext("2d");
    /* um caractere que a Barlow não tem precisa cair na letra do sistema com largura maior que zero (sem sumir) */
    return Object.keys(usados).filter(ch => ch.charCodeAt(0) > 32 && !/[\u0300-\u036f]/.test(ch)).filter(ch => { c.font = '16px Barlow, sans-serif'; return !(c.measureText(ch).width > 0); }); });
  checa("identidade: nenhum caractere dos medicamentos fica sem desenho", semGlifo.length === 0, semGlifo.join(" "));

  /* Contraste nos dois temas */
  const contraste = () => page.evaluate(() => {
    const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const razao = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const cor = v => { const e = document.createElement("i"); e.style.color = "var(" + v + ")"; document.body.appendChild(e); const r = getComputedStyle(e).color; e.remove(); return r; };
    const pares = [["--text", "--card"], ["--text", "--bg"], ["--muted", "--card"], ["--muted", "--bg"], ["--cuid", "--card"], ["--accent", "--card"], ["--on-accent", "--accent"], ["--on-ink", "--ink"], ["--warn-text", "--warn-bg"], ["--danger-text", "--card"], ["--vo", "--vo-bg"], ["--im", "--im-bg"], ["--iv", "--iv-bg"], ["--text", "--accent-soft"], ["--text", "--card-2"], ["--ph", "--card"]];
    const r = {}; pares.forEach(p => { r[p[0] + " sobre " + p[1]] = Math.round(razao(cor(p[0]), cor(p[1])) * 100) / 100; });
    r["branco sobre --perigo"] = Math.round(razao("rgb(255,255,255)", cor("--perigo")) * 100) / 100;
    r["faixa da via IV sobre o fundo"] = Math.round(razao(cor("--iv-bg"), cor("--bg")) * 100) / 100; r["faixa da via VO sobre o fundo"] = Math.round(razao(cor("--vo-bg"), cor("--bg")) * 100) / 100; r["faixa da via IM sobre o fundo"] = Math.round(razao(cor("--im-bg"), cor("--bg")) * 100) / 100;
    return r; });
  const fracos = r => Object.keys(r).filter(k => r[k] < (/faixa/.test(k) ? 3 : 4.5)).map(k => k + " " + r[k]);
  for (const modo of ["#modoPed", "#modoAdu"]) { await page.click(modo); const r = await contraste(); checa("identidade: contraste no tema claro, " + modo, fracos(r).length === 0, fracos(r).join("; ")); }
  await page.click("#tema");
  for (const modo of ["#modoPed", "#modoAdu"]) { await page.click(modo); const r = await contraste(); checa("identidade: contraste no tema escuro, " + modo, fracos(r).length === 0, fracos(r).join("; ")); }
  checa("identidade: no tema escuro a barra do navegador acompanha o cartão", (await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content)) === "#141618");
  await page.click("#tema");

  /* A dose: número grande, unidade menor, texto igual */
  await page.click("#modoPed"); await page.fill("#peso", "14"); await page.fill("#idade", "3"); await page.fill("#busca", "ceftriaxona"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  let d = await page.evaluate(() => { const v = document.querySelector("#det .dose-cx.calc .line.big .v"), n = v.querySelector(".num"), u = v.querySelector(".un"), c = document.querySelector("#det .card.med");
    const freq = [].filter.call(document.querySelectorAll("#det .dose-cx .line .v"), x => x.textContent === "1x/dia")[0];
    return { texto: v.textContent, num: n && n.textContent, un: u && u.textContent, filhos: v.childNodes.length, px: n ? parseFloat(getComputedStyle(n).fontSize) : 0, pxUn: u ? parseFloat(getComputedStyle(u).fontSize) : 0, cor: getComputedStyle(v).color, tinta: getComputedStyle(c).color, classe: c.className, faixa: getComputedStyle(c).borderLeftWidth + " " + getComputedStyle(c).borderLeftColor, freq: freq ? freq.children.length : -1,
      unVis: u ? getComputedStyle(u).display + " " + getComputedStyle(u).visibility + " " + (u.getBoundingClientRect().width > 8) : "", aDireita: !!u && u.getBoundingClientRect().left >= n.getBoundingClientRect().right - 1 && u.getBoundingClientRect().bottom <= v.getBoundingClientRect().bottom + 1 && u.getBoundingClientRect().top >= n.getBoundingClientRect().top - 1 }; });
  checa("identidade: a dose calculada continua com o mesmo texto, partida em número e unidade", d.texto === "7 – 10,5 mL" && d.num === "7 – 10,5" && d.un === " mL" && d.filhos === 2, JSON.stringify(d));
  checa("identidade: no computador a dose tem 60 px ou mais, na cor do texto, e a unidade é menor", d.px >= 60 && d.cor === d.tinta && d.pxUn < d.px * 0.6 && d.pxUn >= d.px * 0.4 && d.pxUn >= 24, JSON.stringify(d));
  checa("identidade: a unidade da dose aparece na mesma linha, logo à direita do número", d.unVis === "inline visible true" && d.aDireita, JSON.stringify(d));
  checa("identidade: valor que não é número + unidade (1x/dia) fica inteiro", d.freq === 0, String(d.freq));
  checa("identidade: cartão de remédio IV tem a faixa lateral de 8 px na cor da via", /\br-iv\b/.test(d.classe) && /^8px rgb\(111, 47, 150\)$/.test(d.faixa), d.classe + " / " + d.faixa);
  const vias = await page.evaluate(() => { const r = {}; MEDS.concat(ADULTO).forEach(m => { const c = cartao(m, 20, 6, true), v = c.querySelector("h3 .via"); const k = (/\bvia (\w+)/.exec(v.className) || [, "nenhuma"])[1]; const tem = (/\br-(\w+)/.exec(c.className) || [, "nenhuma"])[1]; if (k !== tem) r[m.nome] = k + "≠" + tem; }); return Object.keys(r).map(n => n + " " + r[n]); });
  checa("identidade: em todos os cartões a faixa lateral é a da via do título", vias.length === 0, vias.slice(0, 5).join("; "));

  /* Nenhum texto muda: o mesmo cartão, com e sem a divisão do valor, para todos os itens e vários pesos */
  const dif = await page.evaluate(() => { const fora = [], pesos = [[4, 0.3], [14, 3], [32, 9], [70, 40]], original = window.partirValor, rotulo = window.rotuloCaixa; let partidos = 0, vistos = 0;
    ["ped", "adu"].forEach(modo => { trocarModo(modo); (modo === "ped" ? MEDS : ADULTO).forEach(m => pesos.forEach(pw => {
      const a = cartao(m, pw[0], pw[1], true); window.partirValor = window.rotuloCaixa = () => {}; const b = cartao(m, pw[0], pw[1], true); window.partirValor = original; window.rotuloCaixa = rotulo; vistos++;
      partidos += a.querySelectorAll(".v .num").length;
      [].forEach.call(a.querySelectorAll(".v"), v => { const n = v.querySelector(".num"), u = v.querySelector(".un");
        /* todo algarismo do valor fica na parte grande: nem a unidade nem o parêntese pequeno levam número; e "número + unidade curta" é sempre partido */
        if (!n) { if (/^\d[\d.,]*\s+[^\d\s(]{1,8}$/.test(v.textContent) && !v.parentNode.querySelector("input")) fora.push(m.nome + ": valor simples sem partir (" + v.textContent + ")"); return; }
        /* a parte grande é um número ou uma faixa inteira; a parte pequena é só a unidade, sem nenhum algarismo (senão "2,6 a 5,1 mL/h" mostraria o 2,6 grande e o 5,1 pequeno) */
        const o = v.children[2];   // um parêntese sem número no fim ("5 gotas (dose máxima)") pode vir num terceiro elemento, do tamanho da unidade
        if (v.children.length > 3 || v.children[0] !== n || v.children[1] !== u || !/^\s[^\d(]+$/.test(u.textContent) || u.textContent.length > 15 || !/^\d(?:[\d.,]*\d)?(?:(?:\s*[–-]\s*|\s+a\s+)\d(?:[\d.,]*\d)?)?$/.test(n.textContent) || (o && (o.className !== "ob" || !/^\s+\([^()\d]*\)$/.test(o.textContent)))) fora.push(m.nome + ": valor mal partido (" + v.textContent + ")"); });
      if (a.textContent !== b.textContent || b.querySelector(".num") || b.querySelector(".kq")) fora.push(m.nome + " " + pw[0] + " kg"); })); });
    trocarModo("ped"); return { fora: fora, partidos: partidos, vistos: vistos }; });
  checa("identidade: o texto de todos os cartões é igual com e sem a divisão do valor e do rótulo (" + dif.vistos + " cartões, " + dif.partidos + " valores partidos)", dif.fora.length === 0 && dif.vistos > 1500 && dif.partidos > 1000, dif.fora.slice(0, 5).join("; ") + " " + dif.vistos + "/" + dif.partidos);

  /* Maiúsculas por CSS só em texto da interface. Dose, unidade e sigla (mcg, mL, mEq, qSOFA, ClCr, fator Xa) ficam como foram escritas:
     o rótulo sobe a caixa só quando é feito de palavras comuns, e só até o parêntese. */
  const cx = await page.evaluate(() => {
    const UN = /(^|[^A-Za-zÀ-ÿ])(mcg|mg|µg|kg|mL|ml|dL|mEq|mmol|mOsm|mmHg)(?![A-Za-zÀ-ÿ])|\d\s*(g|h|L|min)(?![A-Za-zÀ-ÿ])/;
    const MISTA = /[a-zà-ÿ₀-₉][A-Z]|(^|\s)[b-df-np-z](?![A-Za-zÀ-ÿ])|[A-Za-zÀ-ÿ]\s+[A-Z][a-z]{1,2}(?![A-Za-zÀ-ÿ])/, fora = {}, grande = {}; let vistos = 0, kq = 0, sobe = 0;
    const varre = (raiz, onde) => { const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.nodeValue, e = n.parentElement; if (!t.trim() || /^(SCRIPT|STYLE)$/.test(e.tagName)) continue; const tt = getComputedStyle(e).textTransform; if (tt === "none") continue; sobe++;
        if (tt !== "uppercase" || UN.test(t) || MISTA.test(t) || (e.closest(".card") && /\d/.test(t.replace(/\d{1,2}[ªº]/g, "")) && !e.closest("button"))) fora[t.trim().slice(0, 50)] = onde; } };   // ordinal ("1ª dose") não é quantidade
    /* a linha principal só é gigante quando é número + unidade; texto vai menor, e texto longo menor ainda */
    const mede = (c, nome) => [].forEach.call(c.querySelectorAll(".dose-cx .line.big .v"), v => { const px = parseFloat(getComputedStyle(v).fontSize), n = v.textContent.length, num = v.querySelector(".num"), resto = v.querySelector(".ob") || v.querySelector(".un");
      /* partido: na dose calculada o número tem 60 px ou mais, e a unidade e o parêntese ficam entre 24 e 36 px; inteiro: tamanho único, menor quanto mais longo */
      if (num ? (v.closest(".dose-cx.calc") && (parseFloat(getComputedStyle(num).fontSize) < 60 || parseFloat(getComputedStyle(resto).fontSize) < 24 || parseFloat(getComputedStyle(resto).fontSize) > 36)) : px > (n > 60 ? 24 : n > 24 ? 32 : 46)) grande[nome + ": " + px + " px para " + n + " caracteres"] = 1; });
    /* linhas secundárias: texto longo também encolhe (a linha principal não pode ficar mais leve que as de baixo); unidade e parêntese nunca abaixo de 14 px; caixa de dose vazia não aparece */
    const mede2 = (c, nome) => { [].forEach.call(c.querySelectorAll(".dose-cx .line:not(.big) .v"), v => { const px = parseFloat(getComputedStyle(v).fontSize), n = v.textContent.length; if (!v.querySelector(".num") && !v.parentNode.querySelector("input") && n > 60 && px > 18) grande[nome + ": linha secundária de " + n + " caracteres a " + px + " px"] = 1; });
      [].forEach.call(c.querySelectorAll(".dose-cx .v .un, .dose-cx .v .ob"), u => { const px = parseFloat(getComputedStyle(u).fontSize); if (px < 14) grande[nome + ": unidade a " + px + " px"] = 1; });
      [].forEach.call(c.querySelectorAll(".dose-cx"), d => { if (!d.textContent.trim() && d.offsetHeight > 0) grande[nome + ": caixa de dose vazia com " + d.offsetHeight + " px"] = 1; }); };
    const host = document.createElement("div"); host.id = "det"; document.body.appendChild(host);   // fora da lista, que é refeita a cada troca de modo
    [["ped", MEDS], ["adu", ADULTO]].forEach(x => { trocarModo(x[0]); varre(document.body, "tela " + x[0]);
      x[1].forEach(m => [[14, 3, true], [70, 40, true], [3, 0.1, true], [0, 0, false]].forEach(pw => { const c = cartao(m, pw[0], pw[1], pw[2]); host.appendChild(c); varre(c, m.nome); mede(c, m.nome); mede2(c, m.nome); kq += c.querySelectorAll(".k .kq").length; vistos++; host.removeChild(c); })); });
    ESCALAS.forEach(e => { const c = cartaoEscala(e); host.appendChild(c); varre(c, e.nome); host.removeChild(c); });
    host.remove(); trocarModo("ficha"); varre(document.body, "ficha"); trocarModo("esc"); varre(document.body, "escalas"); trocarModo("ped");
    /* a lista de regras de CSS que mexem na caixa é fechada: uma regra nova precisa entrar aqui de propósito */
    const regras = {}; const anda = rs => [].forEach.call(rs, r => { if (r.style && r.style.textTransform) r.selectorText.split(/\s*,\s*/).forEach(q => { regras[q + " = " + r.style.textTransform] = 1; }); if (r.cssRules) anda(r.cssRules); });
    [].forEach.call(document.styleSheets, f => { if (!f.ownerNode || f.ownerNode.id !== "__caixa") anda(f.cssRules); });
    return { fora: Object.keys(fora).map(k => k + " [" + fora[k] + "]"), vistos: vistos, kq: kq, sobe: sobe, grande: Object.keys(grande), regras: Object.keys(regras).filter(r => !/= none$/.test(r)).sort() }; });
  checa("identidade: nenhuma dose, unidade ou sigla de caixa mista aparece em maiúsculas, em nenhum cartão, escala ou tela (" + cx.vistos + " cartões)", cx.fora.length === 0 && cx.vistos > 1900 && cx.kq > 100 && cx.sobe > 5000, cx.fora.length + " textos: " + cx.fora.slice(0, 8).join("; "));
  checa("identidade: a linha principal só é gigante quando é número + unidade; texto longo vai em letra menor, em qualquer linha; nenhuma caixa de dose vazia", cx.grande.length === 0, cx.grande.length + ": " + cx.grande.slice(0, 5).join("; "));
  const CAIXA = ["h1", "h2", ".field label", "#rotModo", ".modo .btn", ".modo .btn:first-child", ".modo .btn:last-child", "#novoPac", "#novoM", "#temaM", "#grupos .btn", ".capa .nome", ".casa h2", ".via", ".it .mk",
    ".line.fx .k", ".dose-cx .line .k", ".dose-cx .line.fx .k", ".bloco .rot", ".cuid .rot", ".card .btn.acao", "#painel h2", "#painel .acoes .btn", "#abrirRx", "#rxExtras .btn", ".rxTit", ".escNivel", ".escAcoes .btn", ".ftopo .btn", ".prompt .btn", ".migalha .btn"];
  checa("identidade: a lista de regras de CSS que põem texto em maiúsculas é a combinada", JSON.stringify(cx.regras) === JSON.stringify(CAIXA.map(x => x + " = uppercase").sort()), JSON.stringify(cx.regras.filter(x => CAIXA.indexOf(x.replace(" = uppercase", "")) < 0)) + " // faltam " + JSON.stringify(CAIXA.filter(x => cx.regras.indexOf(x + " = uppercase") < 0)));
  /* As duas regras, postas à prova com textos que o app pode vir a ter: o que é quantidade, unidade ou sigla nunca sobe a caixa nem fica na parte pequena */
  const regra = await page.evaluate(() => { const k = t => { const e = document.createElement("div"); e.className = "k"; e.textContent = t; rotuloCaixa(e); return e.classList.contains("kq") ? "=" : [].map.call(e.childNodes, n => n.nodeType === 3 ? n.nodeValue.toUpperCase() : "[" + n.textContent + "]").join(""); };
    const v = t => { const l = document.createElement("div"), e = document.createElement("span"); e.className = "v"; l.appendChild(e); e.textContent = t; partirValor(e); return e.children.length ? [].map.call(e.children, n => n.className + ":" + n.textContent).join("|") : e.className.replace("v ", ""); };
    return { k: ["Dose em mg", "Mg sérico", "Na gestante", "Hb alvo", "Inibidor do fator Xa", "Hib tipo b", "Bólus (10%) em 1 min", "Dose por min", "Se 4/4 h", "Máx. por dia", "Adjuvante, 1ª semana", "Com indutor (carbamazepina), sem valproato", "Faixa (0,05–1 mcg/kg/min)", "Dose desejada (mcg/kg/min)"].map(k),
      v: ["2.500 UI", "9 mg (2,2 mg/kg)", "5 gotas (dose máxima)", "0,5–1 mg/kg à noite (7–14 mg)", "2,6 a 5,1 mL/h", "8 UI (sensível: 4); afastar cetoacidose", "1.000.000 – 2.500.000 UI", "22,5 mg, a 45 mL/h", "6/6 h"].map(v) }; });
  checa("identidade: rótulo com unidade, símbolo químico, sigla ou quantidade fica como foi escrito; o resto sobe só fora do parêntese",
    JSON.stringify(regra.k) === JSON.stringify(["=", "=", "=", "=", "=", "=", "=", "=", "=", "MÁX. POR DIA", "ADJUVANTE, 1ª SEMANA", "COM INDUTOR [(carbamazepina)], SEM VALPROATO", "FAIXA [(0,05–1 mcg/kg/min)]", "DOSE DESEJADA [(mcg/kg/min)]"]), JSON.stringify(regra.k));
  checa("identidade: o valor só é partido quando é número (ou faixa) + unidade curta; com outro número no meio ou no parêntese, vai inteiro",
    JSON.stringify(regra.v) === JSON.stringify(["num:2.500|un: UI", "t1", "num:5|un: gotas|ob: (dose máxima)", "t2", "num:2,6 a 5,1|un: mL/h", "t2", "num:1.000.000 – 2.500.000|un: UI", "t1", "t1"]), JSON.stringify(regra.v));
  /* Faixa escrita com "a": o limite de cima não pode ficar na parte pequena */
  await page.click("#modoPed"); await page.fill("#peso", "14"); await page.fill("#idade", "3");
  const faixaA = await page.evaluate(() => { const m = MEDS.filter(x => /^Adrenalina — infusão/.test(x.nome))[0], c = cartao(m, 14, 3, true), v = [].filter.call(c.querySelectorAll(".v"), x => /^[\d,]+ a [\d,]+ mL\/h$/.test(x.textContent))[0];
    return v ? [v.textContent, (v.querySelector(".num") || {}).textContent, (v.querySelector(".un") || {}).textContent] : null; });
  checa("identidade: faixa escrita com 'a' (2,6 a 5,1 mL/h) fica inteira na parte grande", !!faixaA && faixaA[1] === faixaA[0].replace(/ mL\/h$/, "") && faixaA[2] === " mL/h", JSON.stringify(faixaA));
  await page.click("#modoAdu"); await page.fill("#peso", "70"); await page.fill("#busca", "noradrenalina"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  const rk = await page.evaluate(() => { const ks = [].slice.call(document.querySelectorAll("#det .dose-cx .line .k")), tt = e => e ? getComputedStyle(e).textTransform : "?";
    const k = ks.filter(x => /^Faixa \(/.test(x.textContent))[0], lb = document.querySelector("#det .dose-cx .line label.k"), lp = document.querySelector('label[for="peso"]');
    const q = e => e && e.querySelector(".kq");
    return { k: k && [k.textContent, k.firstChild.nodeValue, q(k) && q(k).textContent, tt(k), tt(q(k))], lb: lb && [lb.textContent, q(lb) && q(lb).textContent, tt(lb), tt(q(lb)), !!document.getElementById(lb.htmlFor)],
      lp: [lp.textContent, q(lp) && q(lp).textContent, tt(lp), tt(q(lp))] }; });
  checa("identidade: rótulo com dose: maiúsculas só no nome, a dose e a unidade como foram escritas", JSON.stringify(rk.k) === JSON.stringify(["Faixa (0,05–1 mcg/kg/min)", "Faixa ", "(0,05–1 mcg/kg/min)", "uppercase", "none"]), JSON.stringify(rk.k));
  checa("identidade: o rótulo do campo da dose desejada segue ligado ao campo, com a unidade como foi escrita", JSON.stringify(rk.lb) === JSON.stringify(["Dose desejada (mcg/kg/min)", "(mcg/kg/min)", "uppercase", "none", true]), JSON.stringify(rk.lb));
  checa("identidade: no cabeçalho, 'Peso (kg)' mantém o kg em minúsculas", JSON.stringify(rk.lp) === JSON.stringify(["Peso (kg)", "(kg)", "uppercase", "none"]), JSON.stringify(rk.lp));

  /* Infusão: a dose digitada reescreve a saída, que fica inteira */
  await page.click("#modoAdu"); await page.fill("#peso", "70"); await page.fill("#busca", "noradrenalina"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  const saida = () => page.evaluate(() => { const v = document.querySelector("#det .dose-cx.inf input.dose").closest(".line").querySelector(".v"); return { t: v.textContent, filhos: v.children.length }; });
  await page.fill("#det .dose-cx.inf input.dose", "0,3"); const s1 = await saida(); await page.fill("#det .dose-cx.inf input.dose", "0,5"); const s2 = await saida();
  checa("identidade: na infusão a vazão da dose digitada aparece inteira e muda com a dose", s1.t === "19,7 mL/h" && s2.t === "32,8 mL/h" && s1.filhos === 0 && s2.filhos === 0, JSON.stringify([s1, s2]));
  const faixa = await page.evaluate(() => { const v = document.querySelector("#det .dose-cx.inf .line.big .v"); return { t: v.textContent, num: (v.querySelector(".num") || {}).textContent, px: parseFloat(getComputedStyle(v).fontSize) }; });
  checa("identidade: a faixa de vazão da infusão tem 36 px ou mais", faixa.t === "3,3 – 65,6 mL/h" && faixa.num === "3,3 – 65,6" && faixa.px >= 36, JSON.stringify(faixa));

  /* Aviso clínico sólido */
  await page.click("#modoPed"); await page.fill("#peso", "14"); await page.fill("#idade", "3"); await page.fill("#busca", "ceftriaxona"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  const av = await page.evaluate(() => { const t = document.querySelector("#det .tag.warn"); const e = getComputedStyle(t); return { txt: t.textContent, fundo: e.backgroundColor, cor: e.color, px: parseFloat(e.fontSize), peso: e.fontWeight }; });
  checa("identidade: o aviso do cartão é uma etiqueta amarela sólida com texto escuro", /nunca vai na veia/.test(av.txt) && av.fundo === "rgb(255, 214, 10)" && av.cor === "rgb(22, 18, 0)" && av.px >= 13 && +av.peso >= 600, JSON.stringify(av));

  /* Contraste do que está de fato na tela (cor calculada de cada texto contra o fundo que ele tem), nos dois temas */
  const fracosTela = () => page.evaluate(() => {
    const num = c => (c.match(/[\d.]+/g) || []).map(Number), lum = v => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
    const sobre = (c, a, b) => [0, 1, 2].map(i => c[i] * a + b[i] * (1 - a));
    const fundo = e => { const camadas = []; let base = [255, 255, 255]; for (let x = e; x; x = x.parentElement) { const b = num(getComputedStyle(x).backgroundColor), a = b.length > 3 ? b[3] : 1; if (a >= 0.99) { base = b; break; } if (a > 0) camadas.push([b, a]); }
      return camadas.reverse().reduce((f, c) => sobre(c[0], c[1], f), base); };
    const fora = {}; let vistos = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const e = n.parentElement, t = n.nodeValue.trim(); if (!t || /^(SCRIPT|STYLE|OPTION|TEXTAREA)$/.test(e.tagName) || !e.getClientRects().length || e.closest("[disabled],[aria-disabled=true]")) continue;
      const cs = getComputedStyle(e); if (cs.visibility === "hidden") continue; let op = 1; for (let x = e; x; x = x.parentElement) op *= parseFloat(getComputedStyle(x).opacity);
      const f = fundo(e), c0 = num(cs.color), c = sobre(c0, (c0.length > 3 ? c0[3] : 1) * op, f), a = lum(c), b = lum(f), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), px = parseFloat(cs.fontSize); vistos++;
      if (r < (px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700) ? 3 : 4.5)) fora[e.tagName.toLowerCase() + "." + String(e.className).split(" ").join(".") + " “" + t.slice(0, 24) + "” " + r.toFixed(2)] = 1; }
    return { fora: Object.keys(fora), vistos: vistos }; });
  const cenas = [["dipirona injetável, 8 kg e 5 meses (etiqueta vermelha)", async () => { await page.click("#modoPed"); await page.fill("#peso", "8"); await page.fill("#idade", "5"); await page.selectOption("#idadeUn", "m"); await page.fill("#busca", "dipirona injetável"); }],
    ["noradrenalina, 70 kg", async () => { await page.click("#modoAdu"); await page.fill("#peso", "70"); await page.fill("#busca", "noradrenalina"); }], ["escala de Glasgow", async () => { await page.click("#modoEsc"); await page.fill("#busca", "glasgow"); }], ["ficha", async () => { await page.click("#modoFicha"); }]];
  for (const tema of ["claro", "escuro"]) { for (const cena of cenas) { await cena[1](); await page.waitForTimeout(230); if (cena[0] !== "ficha" && !(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
      const r = await fracosTela(); checa("identidade: todo texto visível com contraste suficiente no tema " + tema + ", " + cena[0], r.fora.length === 0 && r.vistos > 40, r.fora.slice(0, 5).join("; ") + " (" + r.vistos + " textos)"); }
    await page.click("#tema"); }
  await page.click("#modoPed"); await page.selectOption("#idadeUn", "a");

  /* No papel a etiqueta de aviso e a da via não podem sumir: imprimem com a cor de fundo */
  await page.fill("#peso", "8"); await page.fill("#idade", "5"); await page.selectOption("#idadeUn", "m"); await page.fill("#busca", "dipirona injetável"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  await page.emulateMedia({ media: "print" });
  const papel = await page.evaluate(() => ["#det .tag.danger", "#det .tag.warn", "#det h3 .via"].map(q => { const e = document.querySelector(q); if (!e) return q + " ausente"; const cs = getComputedStyle(e); return cs.printColorAdjust || cs.webkitPrintColorAdjust; }));
  await page.emulateMedia({ media: "screen" });
  checa("identidade: na impressão, as etiquetas de perigo, de aviso e da via saem com a cor de fundo", papel.join() === "exact,exact,exact", papel.join());
  await page.selectOption("#idadeUn", "a");

  /* Capa só no celular; sem estouro lateral em nenhuma largura */
  checa("identidade: no computador a tela inicial não repete a marca", await page.evaluate(() => { trocarModo("adu"); document.getElementById("busca").value = ""; document.getElementById("busca").dispatchEvent(new Event("input", { bubbles: true })); return true; }) && (await page.waitForTimeout(230), await page.evaluate(() => { const c = document.querySelector(".casa .capa"); return !!c && getComputedStyle(c).display === "none"; })));
  await page.close();
  for (const larg of [320, 360, 390, 1024, 1366]) {
    const q = await browser.newPage({ viewport: { width: larg, height: 800 }, colorScheme: "light" }); q.setDefaultTimeout(8000);
    await q.goto("file://" + path.resolve(__dirname, "..", "index.html")); await q.evaluate(() => document.fonts.ready);
    await q.click("#modoAdu"); await q.waitForTimeout(120);
    const cels = async () => q.evaluate(() => [].filter.call(document.querySelectorAll(".casa .cel"), c => { const n = c.querySelector("span"), t = c.firstChild, r = document.createRange(); if (!t || t.nodeType !== 3) return false; r.selectNodeContents(t);
      const rn = document.createRange(); if (n) rn.selectNodeContents(n);   // a contagem é uma caixa: só o texto de dentro mostra se ela quebrou
      return (n && rn.getClientRects().length > 1) || r.getClientRects().length > t.nodeValue.trim().split(/\s+|-(?=.)/).length; }).map(c => c.textContent));   // quebrar depois do hífen ("Anti-/histamínicos") é quebra normal
    const quebradas = await cels();
    const ini = await q.evaluate(() => { const c = document.querySelector(".casa .capa"); return { sw: document.documentElement.scrollWidth, capa: c ? getComputedStyle(c).display : "sem", txt: c ? c.textContent : "", logo: c && c.querySelector("svg.logo") ? c.querySelector("svg.logo").getBoundingClientRect().width : 0, primeiro: c && c === document.querySelector(".casa").firstElementChild }; });
    checa("identidade: tela inicial sem estouro lateral em " + larg + " px", ini.sw <= larg, String(ini.sw));
    await q.click("#modoPed"); await q.waitForTimeout(120); const quebradasPed = await cels(); await q.click("#modoAdu"); await q.waitForTimeout(120);
    checa("identidade: nas classes da tela inicial (" + larg + " px) a contagem fica numa linha só e nenhuma palavra é partida ao meio", quebradas.length === 0 && quebradasPed.length === 0, quebradas.concat(quebradasPed).slice(0, 6).join("; "));
    if (larg < 980) checa("identidade: no celular (" + larg + " px) a tela inicial abre com a marca, o nome e a data da revisão", ini.capa !== "none" && ini.primeiro && /^Dose e Condutarevisadas em \d\d\/\d\d\/\d{4}$/.test(ini.txt) && ini.logo >= 30, JSON.stringify(ini));
    await q.evaluate(() => { trocarModo("ped"); document.getElementById("peso").value = "14"; document.getElementById("peso").dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("idade").value = "3"; document.getElementById("idade").dispatchEvent(new Event("input", { bubbles: true })); abrirItem(MEDS.filter(x => /^Sulfametoxazol/.test(x.nome))[0]); });
    await q.waitForTimeout(200);
    const cart = await q.evaluate(() => { const v = document.querySelector("#det .dose-cx.calc .line.big .v"), h = document.querySelector("#det h3"), c = document.querySelector("#det .card.med").getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, h3: h ? h.childNodes[0].data : null, px: v && v.querySelector(".num") ? parseFloat(getComputedStyle(v.querySelector(".num")).fontSize) : 0, dentro: v ? v.getBoundingClientRect().right <= c.right + 0.5 : false }; });
    checa("identidade: cartão de nome longo sem estouro lateral em " + larg + " px, com a dose dentro do cartão", cart.sw <= larg && /^Sulfametoxazol/.test(cart.h3 || "") && cart.dentro, JSON.stringify(cart));
    if (larg < 980) checa("identidade: no celular (" + larg + " px) a dose tem 52 px ou mais", cart.px >= 52, String(cart.px));
    /* valor principal que é um texto longo: cabe no cartão, em poucas linhas, sem empurrar os avisos para fora da tela */
    await q.evaluate(() => abrirItem(MEDS.filter(x => /^Lamotrigina/.test(x.nome))[0])); await q.waitForTimeout(200);
    const longo = await q.evaluate(() => { const c = document.querySelector("#det .card.med").getBoundingClientRect(); let pior = null;
      [].forEach.call(document.querySelectorAll("#det .dose-cx .line.big .v"), v => { const r = v.getBoundingClientRect(), cs = getComputedStyle(v), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, tx = document.createRange(); tx.selectNodeContents(v);   // o texto em si, para pegar o que vazar ou for cortado
        const x = { n: v.textContent.length, px: parseFloat(cs.fontSize), linhas: Math.round(r.height / lh), dentro: r.right <= c.right + 0.5 && tx.getBoundingClientRect().right <= c.right + 0.5 }; if (!pior || x.n > pior.n) pior = x; });
      return { sw: document.documentElement.scrollWidth, pior: pior }; });
    checa("identidade: valor principal longo (lamotrigina) em " + larg + " px: letra de até 24 px, até " + (larg < 980 ? 9 : larg < 1280 ? 8 : 5) + " linhas, dentro do cartão", !!longo.pior && longo.pior.n > 100 && longo.pior.px <= 24 && longo.pior.linhas <= (larg < 980 ? 9 : larg < 1280 ? 8 : 5) && longo.pior.dentro && longo.sw <= larg, JSON.stringify(longo));
    /* A marca "✓ na receita" da lista aparece inteira: dentro da coluna do nome e sem ficar atrás da etiqueta da via (Clonazepam tem a etiqueta mais larga) */
    if (larg === 320 || larg === 1366) {
      await q.evaluate(() => { limparPaciente(); trocarModo("adu"); }); await q.waitForTimeout(120); await q.fill("#peso", "70"); await q.evaluate(() => abrirItem(ADULTO.filter(x => /^Clonazepam/.test(x.nome))[0])); await q.waitForTimeout(230);
      await q.evaluate(() => [].forEach.call(document.querySelectorAll("#det .bloco .btn"), b => { if (/Receita/.test(b.textContent)) b.click(); })); await q.waitForTimeout(230);
      const mk = await q.evaluate(() => { const it = document.querySelector("#rol .it.on"), m = it && it.querySelector(".mk"), v = it && it.querySelector(".via"); if (!m || !v) return null; const a = m.getBoundingClientRect(), b = v.getBoundingClientRect(), p = m.parentElement.getBoundingClientRect();
        return { nome: it.textContent.slice(0, 10), txt: m.textContent, sobre: a.right > b.left + 0.5 && a.left < b.right - 0.5 && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5, dentro: a.right <= p.right + 0.5 && a.left >= p.left - 0.5, linhas: m.getClientRects().length }; });
      checa("identidade: na lista (" + larg + " px), a marca '✓ na receita' aparece inteira, sem ficar atrás da etiqueta da via", !!mk && mk.nome === "Clonazepam" && mk.txt === "✓ na receita" && !mk.sobre && mk.dentro && mk.linhas === 1, JSON.stringify(mk));
      await q.evaluate(() => { trocarModo("adu"); }); await q.fill("#peso", "");
    }
    /* se a letra embutida não carregar, a de reserva declarada no app (Arial e parecidas, mais largas que a Barlow) não pode estourar a tela */
    await q.addStyleTag({ content: ':root{--f:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif!important;--fc:"Arial Narrow",Arial,sans-serif!important}' });
    const reserva = [], saiu = [];
    for (const modo of ["adu", "ped"]) { await q.evaluate(m => { trocarModo(m); document.getElementById("busca").value = ""; document.getElementById("busca").dispatchEvent(new Event("input", { bubbles: true })); }, modo); await q.waitForTimeout(200); reserva.push(await q.evaluate(() => document.documentElement.scrollWidth));
      saiu.push.apply(saiu, await q.evaluate(() => [].filter.call(document.querySelectorAll(".casa .cel"), c => { const n = c.querySelector("span"), cs = getComputedStyle(c); return n && n.getBoundingClientRect().right > c.getBoundingClientRect().right - parseFloat(cs.paddingRight) + 0.5; }).map(c => c.textContent))); }
    checa("identidade: com a letra de reserva a tela inicial não estoura em " + larg + " px, e a contagem não sai do quadro da classe", reserva.every(x => x <= larg) && saiu.length === 0, reserva.join() + " // " + saiu.slice(0, 5).join("; "));
    await q.close();
  }
  checa("identidade: nada é pedido à rede, nem ao abrir nem depois (as letras vão dentro do arquivo)", pedidos.length === 0, pedidos.join(" "));
  checa("identidade sem erro de JavaScript", erros.length === 0, erros.join(" | "));
}

/* Preparo para os colegas (22/12/2026): Ficha com um só campo de subjetivo, sinônimos da busca, siglas de escala sem espaço e rodapé. */
async function testeColegas(browser) {
  const m = await abrir(browser, 390), p = m.page;
  const busca = async t => { await p.fill("#busca", t); await p.waitForTimeout(230); return p.evaluate(() => Array.prototype.map.call(document.querySelectorAll("#rol .it .nm"), e => e.textContent)); };
  /* Ficha */
  await p.click("#modoFicha");
  const campos = await p.evaluate(() => ({ subj: !!document.getElementById("f-subj"), qd: !!document.getElementById("f-qd"), hma: !!document.getElementById("f-hma"), tag: (document.getElementById("f-subj") || {}).tagName, rot: document.querySelector("main").innerText }));
  checa("colegas: a Ficha tem um só campo de subjetivo, de várias linhas, no lugar de QD e HMA", campos.subj && !campos.qd && !campos.hma && campos.tag === "TEXTAREA" && /Subjetivo/.test(campos.rot) && !/História da moléstia atual|Queixa e duração\n/.test(campos.rot), JSON.stringify([campos.subj, campos.qd, campos.hma, campos.tag]));
  await p.fill("#f-subj", "dor abdominal há 2 dias\ncom náuseas"); await p.fill("#f-ant", "has");
  const txt = await p.evaluate(() => textoFicha ? textoFicha() : "");
  checa("colegas: o texto da ficha sai com S: e sem QD nem HMA", /^S:\nDOR ABDOMINAL HÁ 2 DIAS\nCOM NÁUSEAS\nANTECEDENTES: HAS/.test(txt) && !/QD:|HMA:/.test(txt), txt);
  checa("colegas: o prompt da Ficha pede o subjetivo em um item só", await p.evaluate(() => /\nS: subjetivo/.test(PROMPT_FICHA) && !/QD|HMA/.test(PROMPT_FICHA)));
  p.once("dialog", d => d.accept()); await p.click("#abrirRx"); await p.click("#limparRx"); await p.waitForTimeout(80);
  checa("colegas: Limpar apaga o subjetivo", await p.evaluate(() => !ficha.subj && !ficha.ant && document.getElementById("f-subj").value === ""));
  await p.click("#fecharRx").catch(() => {});
  /* Exame físico por extenso */
  for (const b of await p.locator(".fcampo button", { hasText: /^Normal$/ }).all()) await b.click();
  for (const par of [["pa", "120x80"], ["fc", "80"], ["fr", "16"], ["sat", "98"], ["tax", "36,5"], ["hgt", "100"]]) await p.fill("#f-" + par[0], par[1]);
  await p.locator("button", { hasText: "ORIENTO SOBRE SINAIS DE ALARME" }).click();
  const ex = await p.evaluate(() => textoFicha());
  checa("colegas: exame físico normal sai por extenso, sem abreviações", /^AO EXAME: BOM ESTADO GERAL, CORADO, HIDRATADO, ACIANÓTICO, ANICTÉRICO, EUPNEICO\. SINAIS VITAIS: PRESSÃO ARTERIAL 120x80 mmHg, FREQUÊNCIA CARDÍACA 80 bpm, FREQUÊNCIA RESPIRATÓRIA 16 irpm, SATURAÇÃO DE OXIGÊNIO 98%, TEMPERATURA AXILAR 36,5 °C, GLICEMIA CAPILAR 100 mg\/dL\. APARELHO CARDIOVASCULAR: BULHAS RÍTMICAS E NORMOFONÉTICAS EM 2 TEMPOS, SEM SOPROS\. APARELHO RESPIRATÓRIO: MURMÚRIO VESICULAR PRESENTE BILATERALMENTE, SEM RUÍDOS ADVENTÍCIOS\. ABDOME: FLÁCIDO, RUÍDOS HIDROAÉREOS PRESENTES, SEM VISCEROMEGALIAS, INDOLOR À PALPAÇÃO SUPERFICIAL E PROFUNDA, DESCOMPRESSÃO BRUSCA NEGATIVA, SINAL DE MURPHY NEGATIVO, SINAL DE GIORDANO NEGATIVO\. MEMBROS INFERIORES: SIMÉTRICOS, SEM EDEMA, PULSOS PRESENTES E CHEIOS BILATERALMENTE, TEMPO DE ENCHIMENTO CAPILAR MENOR QUE 3 SEGUNDOS\. NEUROLÓGICO: ESCALA DE COMA DE GLASGOW 15, PUPILAS ISOCÓRICAS E FOTORREAGENTES, SEM SINAIS MENÍNGEOS, SEM SINAIS LOCALIZATÓRIOS\. OROSCOPIA: MUCOSA ORAL ÚMIDA E SEM LESÕES, OROFARINGE SEM HIPEREMIA E SEM EXSUDATO, TONSILAS PALATINAS EUTRÓFICAS, ÚVULA CENTRADA\. OTOSCOPIA: CONDUTOS AUDITIVOS EXTERNOS PÉRVIOS, SEM HIPEREMIA, EDEMA OU SECREÇÃO; MEMBRANAS TIMPÂNICAS ÍNTEGRAS, TRANSLÚCIDAS E BRILHANTES, COM TRIÂNGULO LUMINOSO PRESENTE, SEM ABAULAMENTO OU RETRAÇÃO, BILATERALMENTE\.\n/.test(ex), ex);
  checa("colegas: nenhuma abreviação antiga no texto nem no prompt, e “se necessário” por extenso", [ex, await p.evaluate(() => PROMPT_FICHA)].every(t => !/S\/N|S\/ |S\/RA|S\/S|S\/VCM|BEG|CHAAA|BRNF|MV\+|RHA\+|PIFR|\bTEC\b|\bDB\b|\bMT\b|\bCAE\b|SSVV|MMII|\bACV\b|\bAP:|ECG 15/.test(t)) && /ORIENTO SOBRE SINAIS DE ALARME E RETORNO SE NECESSÁRIO/.test(ex) && /OTOSCOPIA: CONDUTOS AUDITIVOS EXTERNOS PÉRVIOS/.test(await p.evaluate(() => PROMPT_FICHA)), ex.slice(-200));
  p.once("dialog", d => d.accept()); await p.click("#abrirRx"); await p.click("#limparRx"); await p.waitForTimeout(80); await p.click("#fecharRx").catch(() => {});
  /* Busca, Adulto */
  await p.click("#modoAdu");
  const tem = async (q, n) => { const l = await busca(q); checa("colegas: “" + q + "” no Adulto traz " + n, l.indexOf(n) >= 0, l.slice(0, 8).join(" | ")); return l; };
  await tem("dor torácica", "AAS"); await tem("dor no peito", "AAS"); await tem("hda", "Omeprazol injetável"); await tem("hemorragia digestiva alta", "Terlipressina");
  await tem("gastrite", "Omeprazol oral"); await tem("corrimento", "Metronidazol"); await tem("fibrilação atrial", "Amiodarona — taquiarritmia com pulso"); await tem("fibrilação atrial", "Varfarina"); await tem("fibrilação atrial", "Digoxina"); await tem("fibrilação", "Varfarina");
  await tem("dor precordial", "AAS"); await tem("corrimento vaginal", "Metronidazol"); await tem("corrimento vaginal", "Secnidazol");
  const fv = await busca("fibrilação ventricular"); checa("colegas: “fibrilação ventricular” não traz verapamil", fv.indexOf("Verapamil injetável") < 0, fv.join(" | "));
  for (const q of ["ator", "dopa", "aden", "atro", "imip", "prev", "preve"]) { await busca(q); checa("colegas: “" + q + "” não oferece atalho de escala", !/Ver em Escalas/.test(await p.evaluate(() => document.querySelector("#lista").innerText))); }
  const gas = await p.evaluate(() => document.querySelector("#lista").innerText); await busca("gastrite");
  checa("colegas: “gastrite” não cai mais em nomes parecidos", !/Nomes parecidos/i.test(await p.evaluate(() => document.querySelector("#lista").innerText)), gas.slice(0, 80));
  /* Não trazer lixo: os sinônimos novos não mudam buscas vizinhas */
  const dor = await busca("dor"); checa("colegas: “dor” sozinho não vira busca de infarto", dor.indexOf("Alteplase — IAM com supra") < 0 && dor.indexOf("Dipirona injetável") >= 0, dor.slice(0, 6).join(" | "));
  /* Escalas */
  await p.click("#modoEsc");
  for (const par of [["curb65", "CURB-65"], ["hasbled", "HAS-BLED"], ["ckdepi", "TFG estimada — CKD-EPI 2021 (creatinina, sem raça)"], ["has-bled", "HAS-BLED"], ["curb", "CURB-65"]]) {
    const l = await busca(par[0]); checa("colegas: escala por “" + par[0] + "”", l.length >= 1 && l.length <= 2 && l.indexOf(par[1]) >= 0, l.join(" | ")); }
  for (const par of [["ECG-P", 1], ["CHA2DS2-VA", 1], ["abcd", 1], ["heart", 1], ["chadsvasc", 1], ["wellstep", 1]]) { const l = await busca(par[0]); checa("colegas: “" + par[0] + "” em Escalas traz " + par[1], l.length === par[1], l.join(" | ")); }
  const nada = await busca("xyzw"); checa("colegas: sigla inexistente continua sem achar escala", nada.length === 0, nada.join(" | "));
  await p.click("#modoAdu"); await busca("curb65");
  checa("colegas: “curb65” no Adulto oferece o atalho para Escalas", /Ver em Escalas: CURB-65/.test(await p.evaluate(() => document.querySelector("#lista").innerText)));
  /* Rodapé */
  const rod = await p.evaluate(() => { const f = document.querySelector("footer"), a = f.querySelector("a"); return { t: f.innerText, href: a && a.getAttribute("href"), alvo: a && a.target, vis: f.getBoundingClientRect().height > 0, cab: (document.querySelector("h1 small") || {}).textContent }; });
  checa("colegas: o rodapé mostra o nome, a data da revisão (a mesma do cabeçalho) e o link do registro", rod.vis && /Dose e Conduta/.test(rod.t) && rod.href === "https://github.com/DRGFERRARI/urgencia_emergencia/blob/main/REVISAO.md" && rod.alvo === "_blank" && /revisadas em (\d\d\/\d\d\/\d{4})/.test(rod.t) && rod.t.match(/revisadas em (\d\d\/\d\d\/\d{4})/)[1] === (rod.cab.match(/(\d\d\/\d\d\/\d{4})/) || [])[1], JSON.stringify(rod).slice(0, 300));
  const ct = await p.evaluate(() => { const a = document.getElementById("contato"), u = a && new URL(a.href); return a ? { prot: u.protocol, para: decodeURIComponent(u.pathname), as: u.searchParams.get("subject"), txt: a.textContent, rod: !!a.closest("footer"), alt: a.getBoundingClientRect().height, larg: document.documentElement.scrollWidth <= window.innerWidth } : null; });
  checa("colegas: o rodapé traz o contato para relatar erro, com o mesmo endereço no texto e no link", ct && ct.prot === "mailto:" && ct.para === ct.txt && /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(ct.txt) && ct.as === "Dose e Conduta: erro ou sugestão" && ct.rod && ct.alt > 0 && ct.larg && /Achou um erro/.test(rod.t), JSON.stringify(ct));
  checa("colegas: sem erro de JavaScript", m.erros.length === 0, m.erros.join(" | "));
  await p.close();
}

const testes = [testeBase, testePS, testeConduta, testeMarcar, testeReceitaAdulto, testeDesempenho, testeFase2Dados, testeFase2Tela, testeFase2Emergencia, testeRevisaoFinal, testeDengue, testeRedesenho, testeRevisaoRedesenho, testeGruposAdulto, testeTema, testeReceitaPartes, testeNovoPaciente, testePendencias, testeMarcas, testeRevisaoE1, testeEscalas, testeMedsE2, testeRevisaoE2, testeNomeIcone, testeCriticos, testeEntradas, testeInfusoesTeto, testeEscalasCoerencia, testeDosesMedias, testeReceitaEditada, testeRevisao2, testeLote1, testeLote2, testeLote3, testeLote4, testeLote5, testeLote6, testeLote7, testeLote8, testeLote9, testeLote10, testeLote11, testeLote12, testeRevisaoGeral, testeInterface, testeVoltar, testeColegas, testeIdentidade]
  .filter(t => !process.env.SO || process.env.SO.split(",").indexOf(t.name) >= 0);   // SO=testeX,testeY roda só esses

/* Os testes conferem o que está escrito, não a caixa que o CSS aplica: rótulos e botões em maiúsculas são só aparência
   (text-transform), e innerText devolveria "DOSE" onde o texto é "Dose", o que faria uma checagem de ausência passar sem conferir nada.
   Aqui a leitura de innerText desliga a caixa do elemento lido, só durante a leitura; a aparência (rótulo em maiúsculas,
   unidade que nunca muda de caixa) é conferida à parte, em testeIdentidade, pelo estilo calculado. */
function lerComoEscrito() {
  const nativo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText");
  Object.defineProperty(HTMLElement.prototype, "innerText", { configurable: true, enumerable: true, set: nativo.set, get: function () {
    if (!document.getElementById("__caixa")) { const s = document.createElement("style"); s.id = "__caixa"; s.textContent = "[data-caixa],[data-caixa] *{text-transform:none!important}"; document.documentElement.appendChild(s); }
    this.setAttribute("data-caixa", ""); try { return nativo.get.call(this); } finally { this.removeAttribute("data-caixa"); } } });
}

(async () => {
  const browser = await chromium.launch();
  const novoContexto = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await novoContexto(o); await c.addInitScript(lerComoEscrito); return c; };   // newPage também passa por aqui
  /* locator.innerText() roda num mundo isolado do Playwright, onde a troca acima não vale: passa a ler na própria página. */
  { const pg = await browser.newPage(), L = Object.getPrototypeOf(pg.locator("html")); await pg.close();
    L.innerText = function () { return this.evaluate(e => e.innerText); };
    L.allInnerTexts = function () { return this.evaluateAll(es => es.map(e => e.innerText)); }; }
  for (const t of testes) {
    try { await t(browser); } catch (e) { falhas.push(t.name + ": exceção — " + e.message.split("\n")[0] + (process.env.PILHA ? " @ " + (e.stack.match(/app\.test\.js:\d+/g) || []).join(" ") : "")); total++; }
  }
  await browser.close();
  if (falhas.length) { console.log("FALHOU " + falhas.length + " de " + total + ":\n- " + falhas.join("\n- ")); process.exit(1); }
  console.log("OK " + total + " verificações");
})();

