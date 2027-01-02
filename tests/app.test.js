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
  checa("ondansetrona: menor dose primeiro e tempo do cartão", r.onda[0] === "ONDANSETRONA 4 MG (2 ML) EM 50 ML DE SF 0,9% EV EM 20 MIN, DOSE ÚNICA" && r.onda[1] === "ONDANSETRONA 8 MG (4 ML) EM 50 ML DE SF 0,9% EV EM 20 MIN, DOSE ÚNICA", JSON.stringify(r.onda));
  checa("diazepam segue o peso (40 kg = 8 mg) com teto de 10 mg", /^DIAZEPAM 8 MG \(1,6 ML DE 5 MG\/ML, 0,2 MG\/KG\) EV SEM DILUIR EM PELO MENOS 2 MIN/.test(r.dzp40[0] || "") && /^DIAZEPAM 10 MG \(2 ML DE 5 MG\/ML, TETO DE 10 MG\) EV SEM DILUIR EM PELO MENOS 2 MIN/.test(r.dzp80[0] || "") && r.dzpSem.length === 0, JSON.stringify([r.dzp40, r.dzp80, r.dzpSem]));
  checa("naloxona sem diluição fora do cartão", r.nalo.length === 1 && r.nalo[0] === "NALOXONA 0,4 MG (1 ML DE 0,4 MG/ML) EV EM 30 S, REAVALIAR VENTILAÇÃO EM 2–3 MIN. REVER DOSE INICIAL SE DEPENDÊNCIA DE OPIOIDE", JSON.stringify(r.nalo));
  checa("omeprazol cita o diluente próprio", r.ome.every(t => /DILUENTE/.test(t)), JSON.stringify(r.ome));
  checa("infusão fora da faixa do cartão fica fora da conduta", r.noraFora.length===0, JSON.stringify(r.noraFora));
  checa("toda linha em maiúsculas e sem lixo", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("dexametasona para meningite com indicação, momento e limite", r.dexaTem&&r.dexa.length===2&&/10 MG EV EM PELO MENOS 1 MIN, DE 6.6 H NA MENINGITE/.test(r.dexa[0])&&/ANTES OU COM O PRIMEIRO ANTIBIÓTICO.*4 DIAS/.test(r.dexa[0]),JSON.stringify(r.dexa));
  checa("infusão por kg sem peso é omitida", r.noraSemPeso.length === 0, JSON.stringify(r.noraSemPeso));
  checa("infusão com dose usa a vazão calculada", r.nora.length === 1 && r.nora[0] === "NORADRENALINA 16 MG DE BASE (4 AMP = 16 ML) + SG 5% 234 ML, VIA CENTRAL (64 MCG/ML) EV EM BIC A 13,13 ML/H (0,2 MCG/KG/MIN) · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA", JSON.stringify(r.nora));
  checa("infusão sem dose fica fora da conduta", r.noraSemDose.length === 0, JSON.stringify(r.noraSemDose));
  checa("infusão que não depende do peso ainda exige a dose", r.vaso.length === 0, JSON.stringify(r.vaso));
  checa("pelo menos 40 itens de emergência com linha", r.comPS >= 40, String(r.comPS));
  await page.close();
}

/* ---------- Conduta da ficha em lista numerada ---------- */
async function testeConduta(browser) {
  const { page, erros } = await abrir(browser);
  await page.click("#modoFicha");
  const ini = await page.evaluate(() => ({ cd: ficha.cd, texto: textoFicha() }));
  checa("conduta começa vazia", ini.cd === "", JSON.stringify(ini.cd));
  checa("ficha intocada não gera texto", ini.texto === "", JSON.stringify(ini.texto));
  await page.evaluate(() => addConduta("RAIO X DE TÓRAX"));
  await page.fill("#f-conc", "alta");
  const t1 = await page.inputValue("#rxTexto");
  checa("formato da conduta numerada", t1 === "CONDUTA PLANEJADA:\n1. RAIO X DE TÓRAX\nCONCLUSÃO: ALTA", JSON.stringify(t1));
  checa("campo da conduta mostra o item acrescentado", (await page.inputValue("#f-cd")) === "RAIO X DE TÓRAX");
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
  checa("Limpar devolve a conduta vazia", fim.cd === "" && fim.conc === "" && fim.texto === "" && fim.campo === "", JSON.stringify(fim));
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
  checa("clique no resultado acrescenta a linha", cd1 === "ONDANSETRONA 4 MG (2 ML) EM 50 ML DE SF 0,9% EV EM 20 MIN, DOSE ÚNICA", JSON.stringify(cd1));
  await page.fill("#f-busca-med", "noradrenalina");
  checa("na ficha, item por kg sem peso pede o peso", /informe o peso/i.test(await page.locator("#f-res").innerText()));
  await page.fill("#peso", "70");
  checa("com o peso, a Ficha pede a dose antes de incluir", /Informe uma dose válida/.test(await page.locator("#f-res").innerText()));

  await page.click("#modoAdu");
  await page.fill("#busca", "tramadol"); await page.waitForTimeout(300);
  const card = (await item(page, /^Tramadol(?! oral)/));
  checa("cartão tem seletor de linha e botão", (await card.locator(".opcoesPS input[type=radio]").count()) === 2 && (await card.locator(".btn", { hasText: "+ Conduta" }).count()) === 1);
  await card.locator(".opcoesPS input").nth(1).check();
  await card.locator(".btn", { hasText: "+ Conduta" }).click();
  const cd2 = await page.evaluate(() => ({ cd: ficha.cd, classe: document.body.className, aba: document.getElementById("modoFicha").textContent }));
  checa("botão do cartão acrescenta a linha escolhida", /\nTRAMADOL 100 MG \(2 ML DE 50 MG\/ML\) EM SF 0,9% ATÉ 100 ML FINAIS EV EM 30 MIN$/.test(cd2.cd), JSON.stringify(cd2.cd));
  checa("marcar no modo Adulto não troca de aba", cd2.classe.indexOf("fichamodo") < 0, cd2.classe);
  checa("aba Ficha mostra quantos itens foram marcados", cd2.aba === "Ficha (2)", cd2.aba);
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
  checa("receita pediátrica conserva o volume exato de 4,6 × 3 × 7", ped === "USO ORAL\n\n1) Amoxicilina 250 mg/5 mL, suspensão oral — 96,6 mL no total\n   Dar 4,6 mL por via oral de 8 em 8 horas por 7 dias.", JSON.stringify(ped));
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
  checa("dois esquemas completos de prednisona impedem copiar doses em dobro", /1\) Prednisona 20 mg/.test(r2b) && /2\) Prednisona 5 mg/.test(r2b) && !/Tomar/.test(r2b) && (r2b.match(/duplicidade de dose/g)||[]).length===2 && await page.isDisabled("#copiarRx"),JSON.stringify(r2b));
  await card.locator(".btn", { hasText: "✓ Na receita" }).click();
  checa("retirar a apresentação alternativa libera a dose original", (await page.inputValue("#rxTexto"))===r1 && !(await page.isDisabled("#copiarRx")));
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
      if (!temPS(m0) && !m0.rx && !m0.nvDose && !(m0.nome==="Colírio anestésico (uso na unidade)"&&m0.somenteReferencia&&m0.nv&&m0.ps?.length===0) && !(m0.nome==="Soro glicosado 5%"&&/Individualizar volume e velocidade/.test(m0.obs)) && !(["Lidocaína gel","Tobramicina + dexametasona colírio"].includes(m0.nome) && m0.fx?.length >= 3))
        ruins.push(m0.nome + ": sem linha de conduta, receita nem justificativa para consultar a referência");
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
  checa("cabeçalhos de receituário na tela", r.rot.atm === "Receita com antimicrobiano" && r.rot.c1 === "Controle especial" && /^Notificação B/.test(r.rot.b1), JSON.stringify(r.rot));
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
  checa("linha de conduta de item novo", (await page.evaluate(() => ficha.cd)) === "DIPIRONA 1 G (2 CP DE 500 MG) VO", JSON.stringify(await page.evaluate(() => ficha.cd)));

  /* Receita com opções. */
  const ibu = (await item(page, /^Ibuprofeno/));
  await ibu.locator(".btn", { hasText: "+ Receita" }).click();
  const r1 = await page.inputValue("#rxTexto");
  checa("receita de item novo usa a primeira opção", r1 === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.", JSON.stringify(r1));
  await ibu.locator('.opcoesRx input[value="1"]').check();
  const r2 = await page.inputValue("#rxTexto");
  checa("trocar a opção muda o texto da receita", /após as refeições, se dor\.$/.test(r2), JSON.stringify(r2));
  await ibu.locator("select").first().selectOption("2");
  const r3 = await page.inputValue("#rxTexto");
  checa("a receita guarda a apresentação e a opção marcadas", r3 === r2 && (await ibu.locator(".opcoesRx input, .conferirRx").count()) === 0, JSON.stringify(r3));

  /* Receituários próprios, na ordem: comum, antimicrobiano, controle especial, notificação B. */
  const r4 = await page.evaluate(() => { ["Amoxicilina|0", "Tramadol oral|0", "Diazepam oral"].forEach(n => { selecionados["A:" + n] = true; }); return gerarReceita(null, null); });
  checa("partes da receita na ordem: comum com antibiótico, controle especial, benzodiazepínico", /^USO ORAL\n\n1\) Ibuprofeno[\s\S]*\n\n2\) Amoxicilina[\s\S]*\n\n\nUSO ORAL\n\n1\) Cloridrato de tramadol[\s\S]*\n\n\nUSO ORAL\n\n1\) Diazepam/.test(r4), JSON.stringify(r4));

  checa("o texto da receita não traz aviso de receituário", !/ANTIMICROBIANO|RECEITA DE CONTROLE|NOTIFICAÇÃO|2 VIAS|VÁLIDA POR/i.test(r4), JSON.stringify(r4));
  const r5 = await page.evaluate(() => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); Object.keys(opSel).forEach(k => { delete opSel[k]; }); opSel["A:Mupirocina"]=0; ["Amoxicilina|0", "Mupirocina", "Ibuprofeno|0"].forEach(n => { selecionados["A:" + n] = true; }); render(); return { t: document.getElementById("rxTexto").value, info: document.getElementById("rxInfo").textContent }; });
  checa("antibiótico tópico na mesma receita, com a via de uso", r5.t === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.\n\n2) Amoxicilina 500 mg, cápsula\n   Tomar 1 cápsula por via oral de 8 em 8 horas por 7 dias.\n\n\nUSO TÓPICO\n\n3) Mupirocina 20 mg/g, pomada\n   Aplicar camada fina nas lesões de impetigo, após limpeza, 3 vezes ao dia por 5 dias. Lavar as mãos após aplicar. Retornar se piora ou se não melhorar.", JSON.stringify(r5.t));
  checa("a linha de informação não fala mais em bloco separado", !/bloco separado/i.test(r5.info), r5.info);
  await page.evaluate(() => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); render(); });

  /* Linha por peso em item novo e na busca da Ficha. */
  await page.evaluate(()=>editarPerfil()); await page.fill("#anosCaso","42");
  const b = await page.evaluate(() => ({ sem: buscarPS("clorpromazina", null).map(x => x.linha), com: buscarPS("clorpromazina", 70).map(x => x.linha), dip: buscarPS("dipirona oral", null).map(x => x.linha) }));
  checa("linha por peso aparece só com o peso", b.sem.some(x=>/^CLORPROMAZINA 25 MG .5 ML. IM PROFUNDA PARA AGITAÇÃO/.test(x)) && b.sem.every(l => !/^CLORPROMAZINA 7 MG/.test(l || "")) && b.com.some(x=>/^CLORPROMAZINA 7 MG .1,4 ML DE 5 MG\/ML, 0,1 MG\/KG. IM PROFUNDA PARA ENXAQUECA/.test(x)), JSON.stringify(b));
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
      eto: ls("Etomidato", 70), feno120: ls("Fenobarbital", 120), feno70: ls("Fenobarbital", 70), feno180: ls("Fenobarbital", 180),
      feni70: rascunhosPS(item("Fenitoína"), 70), feni45: rascunhosPS(item("Fenitoína"), 45), enox: ls("Enoxaparina", 64),
      altIam: ls("Alteplase — IAM com supra", 65), altCard: calcular(item("Alteplase — IAM com supra"), 65, null).linhas.map(l => l[1]).join(" | "),
      mg: ls("Sulfato de magnésio", 70, 0), kcl: ls("Cloreto de potássio", 70, 0), dip: ls("Dipirona injetável", 70),
      sux0: ls("Succinilcolina (suxametônio)", 70, 0), dex: ls("Cetamina", 95, 0), nacl: ls("Cloreto de sódio hipertônico 3%", 70),
      semPeso: ls("Etomidato", null),
    };
  });
  checa("sem linha para doses variáveis ou dependentes de confirmação e produto", r.semLinha.sort().join("|") === ["Azul de metileno","Bicarbonato de sódio 8,4%","Estreptoquinase — IAM com supra","Fenoterol","Manitol 20%","Poliestirenossulfonato de cálcio","Pralidoxima","Protamina"].join("|"), r.semLinha.join(", "));
  checa("etomidato: dose exata e tempo da bula", r.eto[0] === "ETOMIDATO 21 MG (10,5 ML DE 2 MG/ML, 0,3 MG/KG) EV EM 30–60 S PARA INDUÇÃO" && r.eto.length === 2, JSON.stringify(r.eto));
  checa("linha por kg não aparece sem peso", r.semPeso.length === 0, JSON.stringify(r.semPeso));
  checa("fenobarbital 15 mg/kg em linha única, até 2.500 mg e 50 mg/min", [[r.feno70,"1\\.050","10,5","105","21"],[r.feno120,"1\\.800","18","180","36"],[r.feno180,"2\\.500","25","250","50"]].every(([a,mg,ml,fim,min])=>a.length===1&&new RegExp("^FENOBARBITAL "+mg+" MG \\("+ml+" ML DA SOLUÇÃO DE 100 MG/ML\\).* "+fim+" ML FINAIS \\(10 MG/ML\\).* "+min+" MIN OU MAIS").test(a[0])),JSON.stringify([r.feno70,r.feno120,r.feno180]));
  checa("fenitoína IV com ataque pendente de revisão fica fora até dos rascunhos", r.feni70.length===0 && r.feni45.length===0, JSON.stringify([r.feni70,r.feni45]));
  checa("sem indicação, idade e função renal a enoxaparina não gera linha", r.enox.length===0, JSON.stringify(r.enox));
  checa("alteplase no IAM: dose cheia a partir de 65 kg, na linha e no cartão", r.altIam[1] === "ALTEPLASE 50 MG (50 ML A 1 MG/ML) EV EM BIC A 100 ML/H POR 30 MIN APÓS BÓLUS, IAM ATÉ 6 H" && r.altIam[2] === "ALTEPLASE 35 MG (35 ML A 1 MG/ML) EV EM BIC A 35 ML/H POR 60 MIN APÓS A ETAPA DE 30 MIN, IAM ATÉ 6 H" && /50 mg, a 100 mL\/h/.test(r.altCard) && /35 mg, a 35 mL\/h/.test(r.altCard), JSON.stringify([r.altIam, r.altCard]));
  checa("sulfato de magnésio: toda linha diz a indicação", r.mg.length === 4 && r.mg.every(l => /\((ASMA GRAVE|ECLÂMPSIA[^)]*|TORSADES[^)]*)\)$/.test(l)) && /ASMA GRAVE/.test(r.mg[0]), JSON.stringify(r.mg));
  checa("potássio periférico com volume final, limite e dupla conferência", r.kcl.length===1 && r.kcl[0]==="KCL 19,1% (2,56 MEQ/ML) 15,6 ML (≈ 40 MEQ), COMPLETAR COM SF 0,9% ATÉ 1.000 ML FINAIS, EV PERIFÉRICO EM BIC. LIMITE 250 ML/H (≈ 10 MEQ/H). NUNCA EM BÓLUS. DUPLA CONFERÊNCIA",JSON.stringify(r.kcl));
  checa("dipirona injetável: diluente e tempo da bula", r.dip[0] === "DIPIRONA 1 G (1 AMP) + SF 0,9% 18 ML EV LENTO, EM 5 MIN" && r.dip.length === 3, JSON.stringify(r.dip));
  checa("succinilcolina sem arredondar a dose ao frasco", /^SUCCINILCOLINA 105 MG \(10,5 ML DE 10 MG\/ML, 1,5 MG\/KG\) EV EM BÓLUS APÓS INDUÇÃO.*2 FRASCOS DE 100 MG.*10 ML.*POR FRASCO.*SÓ O VOLUME/.test(r.sux0[0])&&/70 MG \(7 ML .*1 FRASCO DE 100 MG/.test(r.sux0[1]), JSON.stringify(r.sux0));
  checa("dextrocetamina: menor dose primeiro, mg e mL coerentes", r.dex[0] === "ESCETAMINA S+ (DEXTROCETAMINA) 47,5 MG (0,95 ML DE 50 MG/ML, 0,5 MG/KG) EV EM 2 MIN PARA INDUÇÃO" && r.dex[1] === "ESCETAMINA S+ (DEXTROCETAMINA) 95 MG (1,9 ML DE 50 MG/ML, 1 MG/KG) EV EM 2 MIN PARA INDUÇÃO", JSON.stringify(r.dex));
  checa("salina a 3% diferencia o preparo da alíquota de 150 mL", /NACL 3% .*445 ML DE SF 0,9% \+ 55 ML DE NACL 20%.*SOMENTE 150 ML EV EM 20 MIN \(BIC A 450 ML\/H\).*REAVALIAR SÓDIO/.test(r.nacl[0]),JSON.stringify(r.nacl));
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
  checa("rivaroxabana exige confirmar a fase antes de prescrever",await riva.locator(".btn",{hasText:"+ Receita"}).isDisabled());
  await riva.locator('input.conferirRx').check();
  await riva.locator(".btn", { hasText: "+ Receita" }).click();
  await riva.locator("select").first().selectOption("1");
  const a1 = await page.inputValue("#rxTexto");
  checa("rivaroxabana: trocar para 20 mg não tira os 21 dias de 15 mg da receita", /Rivaroxabana 15 mg/.test(a1) && !/Rivaroxabana 20 mg/.test(a1), JSON.stringify(a1));
  checa("rivaroxabana exige confirmar a fase antes de prescrever",await riva.locator(".btn",{hasText:"+ Receita"}).isDisabled());
  await riva.locator('input.conferirRx').check();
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
  checa("receita oral permanece ao escolher a ampola para a conduta", /Cetoprofeno 100 mg, comprimido entérico/.test(b1) && /CETOPROFENO 100 MG \(2 ML DA AMPOLA IM DE 50 MG\/ML\), IM LENTA E PROFUNDA/.test(b2) && /Na receita: Comprimido entérico 100 mg/.test(await ceto.innerText()), JSON.stringify([b1, b2]));
  await page.click("#limparRx");

  /* 5. A linha escolhida aparece por extenso no cartão. */
  await page.fill("#busca", "sulfato de magnésio"); await page.waitForTimeout(300);
  const mg = await cartao(/^Sulfato de magnésio/);
  const p0 = await mg.locator(".pslinha").innerText();
  await mg.locator(".maisPS summary").click();
  await mg.locator(".opcoesPS input").nth(3).check();
  await mg.locator(".maisPS summary").click();
  const p3 = await mg.locator(".pslinha").innerText();
  checa("prévia da linha de conduta acompanha o seletor", /\(ASMA GRAVE\)$/.test(p0.trim()) && /\(TORSADES RECORRENTE COM PULSO E QT LONGO, ERC\)$/.test(p3.trim()), JSON.stringify([p0, p3]));
  await page.fill("#busca", "deslanosídeo"); await page.waitForTimeout(300);
  checa("item de linha única também mostra a prévia", (await (await cartao(/^Deslanosídeo/)).locator(".pslinha").innerText()).trim() === "DESLANOSÍDEO 0,4 MG (2 ML) EV EM 5 MIN, COM MONITORIZAÇÃO. CONTAR NA CARGA DE 24 H");

  /* 6. Rótulo longo não espreme o valor. */
  await page.fill("#peso", "70"); await page.fill("#busca", "anestesia local"); await page.waitForTimeout(300);
  const larg = await (await cartao(/^Lidocaína — anestesia local/)).locator(".res .line .v").first().evaluate(e => e.getBoundingClientRect().width);
  await page.fill("#busca", "alteplase — iam"); await page.waitForTimeout(300);
  const larg2 = await (await cartao(/^Alteplase — IAM/)).locator(".res .line .v").nth(1).evaluate(e => e.getBoundingClientRect().width);
  checa("valores legíveis com rótulo longo em 1366 px", larg >= 110 && larg2 >= 110, larg + " / " + larg2);

  /* 3. Peso fora da faixa não gera linha por kg, nem no cartão nem na Ficha. */
  await page.fill("#peso", "400"); await page.fill("#busca", "clorpromazina"); await page.waitForTimeout(300);
  const clor = await cartao(/^Clorpromazina injetável/);
  const visto = await clor.locator(".pslinha:visible").count();
  checa("peso incompatível oculta a prévia e bloqueia até a linha de dose fixa", !visto && /peso fora da faixa/i.test(await clor.innerText()) && await clor.locator(".btn", { hasText: "+ Conduta" }).isDisabled());
  await page.click("#modoFicha");
  const res = async (peso, busca) => { await page.fill("#peso", peso); await page.fill("#f-busca-med", busca); await page.waitForTimeout(100); return (await page.locator("#f-res").innerText()); };
  const f700 = await res("700", "rocuronio"), f12 = await res("12", "enoxaparina"), f1200 = await res("1.200", "rocuronio"), f70 = await res("70", "rocuronio");
  checa("Ficha: peso fora de 30–300 kg não calcula linha por kg", !/ROCURÔNIO \d/.test(f700) && !/1 MG\/KG/.test(f12) && !/ROCURÔNIO \d/.test(f1200) && /30 a 300 kg/.test(f700), JSON.stringify([f700, f12, f1200]));
  checa("Ficha: mostra o peso usado no cálculo", /ROCURÔNIO 84 MG/.test(f70) && /calculad[ao]s? para 70 kg/i.test(f70), JSON.stringify(f70));

  /* 4. Busca da Ficha agrupada por item. */
  const fa = await res("70", "alteplase");
  const grupos = await page.locator("#f-res .fgrupo").allTextContents();
  checa("Ficha: cada grupo de linhas traz o nome do item", grupos.join("|") === "Alteplase — IAM com supra|Alteplase — TEP|Alteplase — AVC isquêmico", grupos.join("|"));
  const faltaIdade=await res("70","clorpromazina");
  checa("Ficha pede a idade uma vez para várias apresentações quando o peso já é conhecido",
    /informe a idade/i.test(faltaIdade)&&!/informe o peso/i.test(faltaIdade)&&/Clorpromazina injetável/.test(faltaIdade)&&/Clorpromazina oral/.test(faltaIdade)&&
    await page.locator('#f-res [aria-controls="idade"]').count()===1&&!await page.locator('#f-res [aria-controls="peso"]').count(),faltaIdade);
  await page.evaluate(()=>editarPerfil());await page.fill("#anosCaso","45");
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
  checa("xarope de potássio a 6% só em conduta, sem receita", d.kPs.length===1&&/0,8 MEQ\/ML\), 15 ML \(12 MEQ\) VO, DILUÍDO EM ÁGUA APÓS REFEIÇÃO/.test(d.kPs[0])&&!d.kRx, JSON.stringify(d));
  checa("preparo de Unasyn e cefepima com reconstituição própria e tempo", d.amp.length===1&&/UNASYN 1 FR COM 6,4 ML DE ÁGUA PARA INJETÁVEIS.*100 ML EV EM 30 MIN/.test(d.amp[0])&&d.cef.length===2&&d.cef.every((t,k)=>t.includes("1 FR DE "+(1+k)+" G COM 10 ML DE ÁGUA PARA INJETÁVEIS")&&/100 ML EV EM 30 MIN.*RENAL/.test(t)), JSON.stringify([d.amp,d.cef]));
  const ox = await page.evaluate(() => linhasPS(efetivo(ADULTO.filter(x => x.nome === "Oxacilina")[0]), 70));
  checa("oxacilina IV direta: cerca de 10 min por grama", /^OXACILINA 1 G .* EV LENTO EM 10 MIN$/.test(ox[0]) && /^OXACILINA 2 G .* EV LENTO EM 20 MIN$/.test(ox[1]), JSON.stringify(ox));
  checa("dose sem geração automática condicionada ao serviço", d.nv === "Manitol 20%|Polimixina B|Sulfametoxazol + trimetoprima injetável", d.nv);
  const mb = await page.evaluate(() => {
    const ad = nome => ADULTO.find(x=>x.nome===nome), man=ad("Manitol 20%"),bic=ad("Bicarbonato de sódio 8,4%");
    return {freq:man.freq,man:calcular(efetivo(man),70,480).linhas, sem:[40,50,70].every(w=>!linhasPS(bic,w).length&&!linhasPS(man,w).length),bic:bic.fx.flat().join(" ")};
  });
  checa("manitol apenas para consulta, sem intervalo automático", /Não programar/.test(mb.freq)&&mb.sem,JSON.stringify(mb));
  checa("manitol requer escolher um regime antes de mostrar volumes", /Selecione o esquema/.test(mb.man[0][1])&&mb.man.length===1, JSON.stringify(mb.man));
  checa("bicarbonato em intoxicação por tricíclico, sem bolus automático",mb.sem&&/tricíclico.*50–150 mEq.*pH 7,55.*155 mEq\/L/.test(mb.bic),mb.bic);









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
  checa("dengue criança 14 kg: 100 mL/kg/dia, 1/3 em soro oral", /^1\.400 mL/.test(r.p14) && /467 mL/.test(r.p14) && /933 mL/.test(r.p14), r.p14);
  checa("dengue criança: faixas do manual (10 kg = 130; 11 kg = 100; 25 kg = 80 mL/kg)", /^1\.300 mL/.test(r.p10) && /^1\.100 mL/.test(r.p11) && /^2\.000 mL/.test(r.p25), [r.p10, r.p11, r.p25].join(" || "));
  checa("dengue: 13 anos ou mais usa a regra do adulto (60 mL/kg)", /^3\.000 mL/.test(r.p50adol), r.p50adol);
  checa("dengue exige idade para escolher a fórmula", /informe a idade/i.test(r.pSemIdade) && !/\d+ mL/.test(r.pSemIdade),r.pSemIdade);
  checa("dengue adulto 70 kg: 4,2 L por dia, 1,4 L de soro oral", /^4\.200 mL/.test(r.a70) && /1\.400 mL/.test(r.a70) && /2\.800 mL/.test(r.a70), r.a70);
  checa("dengue adulto: linha de conduta com o volume das primeiras horas", r.psA.indexOf("HIDRATAÇÃO ORAL COM SRO 1.400 ML NAS PRIMEIRAS 4 A 6 H, JÁ INCLUÍDOS NOS 4.200 ML DO DIA. AJUSTAR SE RISCO DE SOBRECARGA") >= 0 && r.psSem.length === 1 && !/\d{3}/.test(r.psSem[0]), JSON.stringify([r.psA, r.psSem]));
  checa("dengue: receita traz volumes, duração e o que evitar", /4\.200 mL/.test(r.rxA) && /1\.400 mL de soro/.test(r.rxA) && /2\.800 mL/.test(r.rxA) && /24 a 48 horas/.test(r.rxA) && /anti-inflamat/.test(r.rxA) && /1\.400 mL/.test(r.rxPed) && /467 mL de soro/.test(r.rxPed), JSON.stringify([r.rxA, r.rxPed]));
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
  checa("Pediatria: o item mostra a dose em mg, sem volume (que depende do frasco)", /140\s*–\s*224 mg/.test(dipPed) && !/mL/.test(dipPed), JSON.stringify(dipPed));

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
  checa("cetoprofeno IM mantém conduta e cuidados sem bloco de receita indisponível", /NA UNIDADE/i.test(tx) && /Cuidados/i.test(tx) && !/PARA CASA|não tem receita|\+ RECEITA/i.test(tx) && await ceto.locator(".acoes2 button:enabled",{hasText:"+ Conduta"}).count()===1, JSON.stringify(tx.slice(0,400)));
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
  await page.evaluate(()=>limparPaciente());
  await page.click("#modoAdu"); await page.fill("#peso", "");
  await page.locator(".abrecat", { hasText: /^Intubação e sedação/ }).click();
  const semPeso = await page.locator("#rol").innerText();
  await page.fill("#peso", "20");
  const pesoRuim = await page.locator("#rol").innerText();
  await page.fill("#peso", "70");
  const pesoBom = await page.locator("#rol").innerText();
  checa("Adulto com menos de 30 kg: a lista não mostra dose calculada", /Peso abaixo de 30 kg/i.test(pesoRuim) && !/\d\s*(mg|mcg|mL|microgramas)/i.test(pesoRuim) && pesoBom !== semPeso && /\d\s*(mg|mcg)/i.test(pesoBom), JSON.stringify(pesoRuim.slice(0, 160)));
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
  await page.evaluate(()=>editarPerfil()); await page.fill("#anosCaso","40"); await page.fill("#peso","70");
  checa("não há mais botão de imprimir", (await page.locator("#imprimirRx").count()) === 0 && (await page.locator("#copiarRx").count()) === 1);
  const marca = chaves => page.evaluate(ch => { Object.keys(selecionados).forEach(k => { delete selecionados[k]; }); Object.keys(opSel).forEach(k => { delete opSel[k]; }); ch.forEach(n => { selecionados["A:" + n] = true; opSel["A:"+n]=0; }); render();
    return { t0: document.getElementById("rxTexto").value, tit0: document.getElementById("rxTit0").textContent,
      extras: Array.prototype.map.call(document.querySelectorAll("#rxExtras .rxParte"), p => ({ tit: p.querySelector(".rxTit").textContent, txt: p.querySelector("textarea").value, bt: p.querySelector(".btn").textContent })),
      tudo: gerarReceita(null, null), info: document.getElementById("rxInfo").textContent }; }, chaves);
  const r1 = await marca(["Ibuprofeno|0", "Amoxicilina|0", "Mupirocina"]);
  checa("comuns e antibióticos na mesma parte, com numeração contínua", r1.t0 === "USO ORAL\n\n1) Ibuprofeno 600 mg, comprimido\n   Tomar 1 comprimido por via oral de 8 em 8 horas, após as refeições, por 5 dias.\n\n2) Amoxicilina 500 mg, cápsula\n   Tomar 1 cápsula por via oral de 8 em 8 horas por 7 dias.\n\n\nUSO TÓPICO\n\n3) Mupirocina 20 mg/g, pomada\n   Aplicar camada fina nas lesões de impetigo, após limpeza, 3 vezes ao dia por 5 dias. Lavar as mãos após aplicar. Retornar se piora ou se não melhorar." && r1.extras.length === 0, JSON.stringify(r1));
  const r2 = await marca(["Ibuprofeno|0", "Amoxicilina|0", "Tramadol oral|0", "Diazepam oral", "Clonazepam|0"]);
  checa("controle especial em parte própria, sem aviso no texto", r2.extras.length === 3 && r2.extras[0].tit === "Controle especial · 2 vias em papel" && /^USO ORAL\n\n1\) Cloridrato de tramadol 50 mg, cápsula\n/.test(r2.extras[0].txt) && !/RECEITA DE|NOTIFICAÇÃO|2 VIAS|VÁLIDA/i.test(r2.tudo) && !/tramadol/i.test(r2.t0), JSON.stringify(r2.extras));
  checa("cada benzodiazepínico em parte própria", /^Notificação B/.test(r2.extras[1].tit) && /Diazepam/.test(r2.extras[1].txt) && !/Clonazepam/.test(r2.extras[1].txt) && /Clonazepam/.test(r2.extras[2].txt) && /^USO ORAL\n\n1\) Clonazepam/.test(r2.extras[2].txt), JSON.stringify(r2.extras.slice(1)));
  checa("cada parte tem o seu botão de copiar e a tela diz o que é cada uma", r2.extras.every(x => /^Copiar/.test(x.bt)) && r2.tit0 === "Receita com antimicrobiano · 2 vias em papel", JSON.stringify([r2.tit0, r2.extras.map(x => x.bt)]));
  checa("o risco de depressão respiratória bloqueia todas as partes", r2.extras.every(e=>/depressão respiratória/.test(e.txt) && !/Tomar/.test(e.txt)) && !await page.locator("#copiarRx:enabled,#rxExtras button:enabled").count(),JSON.stringify(r2));
  const compativel = await marca(["Amoxicilina|0","Tramadol oral|0"]);
  await page.locator("#rxExtras .rxParte").first().locator(".btn").click(); await page.waitForTimeout(200);
  const colado = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  checa("copiar a parte copia só o texto dela", colado === compativel.extras[0].txt && /Copiado/.test(await page.locator("#rxExtras .rxParte").first().locator(".btn").innerText()), JSON.stringify(colado));
  const r3 = await marca(["Tramadol oral|0"]);
  checa("só controlado: a primeira parte é a de controle especial", r3.tit0 === "Controle especial · 2 vias em papel" && /tramadol/i.test(r3.t0) && r3.extras.length === 0, JSON.stringify(r3));
  checa("receita em partes sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

async function testeNovoPaciente(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#novoPac");
  checa("nada para limpar: só escolhe o perfil", !/apaga/.test(await page.innerText("#novoAtendimento")) && await page.isVisible("#novoPed"));
  await page.click("#novoAdu");
  await page.click("#modoAdu"); await page.fill("#peso", "70");
  await page.locator(".abrecat", { hasText: /^Dor e febre/ }).click();
  const ibu = await item(page, /^Ibuprofeno/);
  await ibu.locator("select").first().selectOption("2");
  await ibu.locator(".btn", { hasText: "+ Receita" }).click();
  await ibu.locator(".btn", { hasText: "+ Conduta" }).click();
  await page.click("#tema");
  await page.click("#novoPac");
  const confirmou = /apaga.*peso.*conduta.*receita/is.test(await page.innerText("#novoAtendimento")) && await page.inputValue("#peso")==="70";
  await page.click("#novoAdu");
  const d = await page.evaluate(() => ({ peso: document.getElementById("peso").value, sel: Object.keys(selecionados).length, ap: Object.keys(apSel).filter(k => apSel[k]).length, cd: ficha.cd, modo: modoApp, cat: catAtual, tema: document.documentElement.getAttribute("data-tema"), rx: document.getElementById("rxTexto").value }));
  checa("novo paciente limpa peso, receita, conduta e escolhas, com confirmação", confirmou && d.peso === "" && d.sel === 0 && d.ap === 0 && d.cd === "" && d.rx === "", JSON.stringify(d));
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
  await page.evaluate(()=>editarPerfil()); await page.fill("#anosCaso","38");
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
  checa("textos coerentes: enema, alteplase e salina a 3%", d.enema[0] === "PHOSFOENEMA (FRASCO DE 130 ML), ADMINISTRAR SOMENTE 100 ML POR VIA RETAL EM DOSE ÚNICA. NÃO REPETIR EM 24 H" && /65 kg/.test(d.alt) && !/133,5/.test(d.nacl), JSON.stringify([d.enema, d.alt, d.nacl]));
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
  checa("sinusite acha a mometasona nasal (rinossinusite)", /Mometasona nasal/.test(b.sinus), b.sinus.slice(0, 200));
  checa("'dor' não traz esmolol nem midazolam", b.dor.length > 0 && !b.dor.some(x => /Esmolol|Midazolam/.test(x)), b.dor.join(", "));
  checa("abreviações: 'itu' acha nitrofurantoína e 'sf' acha o soro fisiológico", /Nitrofuranto/.test(b.itu) && /Soro fisiológico 0,9%/.test(b.sf), b.itu.length + " || " + b.sf.length);
  checa("'im' busca a via, não pedaços de nome", /Cetoprofeno/.test(b.im) && !/Nimesulida|Simeticona/.test(b.im), b.im.slice(0, 200));
  checa("'alergia' traz a classe Alergia", /Loratadina/.test(b.alergia) && /Dexclorfeniramina/.test(b.alergia), b.alergia.slice(0, 200));

  /* M4: "Novo paciente" zera o rótulo da aba Ficha. */
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await page.locator("#det button", { hasText: /Conduta/ }).first().click();
  const antes = await page.locator("#modoFicha").innerText();
  await page.click("#novoPac"); await page.click("#novoAdu");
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
  checa("etomidato no teto diz 'teto de 60 mg' em vez do mg/kg", /TETO DE 60 MG/.test(t.eto[0]) && !/0,3 MG\/KG/.test(t.eto[0]), t.eto.join(" | "));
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
  await op("Resposta motora", "Localiza"); await page.click("#escFicha"); await page.click("#corrigirMedida");
  const f1 = await page.evaluate(() => ficha.esc);
  checa("corrigir troca a linha da mesma escala na Ficha", /^ECG 14 /.test(f1) && f1.split("\n").length === 1, f1);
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
  await page.click("#novoPac"); await page.click("#novoPed");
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
  checa("dados das escalas íntegros (campos, níveis e interpretação para todo total possível)", d.ruins.length === 0 && d.n === 35, d.n + " escalas; " + d.ruins.slice(0, 6).join(" | "));
  checa("escalas sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}

/* Entrega 2: medicamentos que faltavam, conferidos em bula. */
async function testeMedsE2(browser) {
  const { page, erros } = await abrir(browser, 1366);
  await page.click("#modoAdu");
  const semIdade=await page.evaluate(()=>linhasPS(ADULTO.find(m=>m.avaliarIdade),72));
  checa("tenecteplase sem idade não tem linha",semIdade.length===0,JSON.stringify(semIdade));
  await page.evaluate(()=>editarPerfil()); await page.fill("#anosCaso","75");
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
      fen: linhasPS(it("Fenitoína — manutenção"), 70), fenCtrl: it("Fenitoína — manutenção").rx.ctrl, panto: rascunhosPS(it("Pantoprazol injetável"), 70), partes: partes };
  });
  checa("os 11 medicamentos novos existem, com fonte e situação no SUS", d.faltam.length === 0 && d.semFonte.length === 0, JSON.stringify([d.faltam, d.semFonte]));
  if (d.faltam.length) { await page.close(); return; }
  checa("salbutamol na alta: classe de alta, 2 jatos, no máximo 4 vezes ao dia", d.salbCat === "Respiratório (alta)" && /2 jatos/.test(d.salb) && /4 vezes ao dia/.test(d.salb), d.salb);
  checa("ipratrópio na alta: spray 2 jatos 4 vezes ao dia; gotas 40 gotas", /2 jatos 4 vezes ao dia/.test(d.ipraS) && /40 gotas/.test(d.ipraG) && !/20 gotas/.test(d.ipraG), d.ipraS + " ## " + d.ipraG);
  checa("gentamicina colírio 2 gotas; tetraciclina a 5 mg/g", /2 gotas/.test(d.genta) && /5 mg\/g/.test(d.tetra), d.genta + " ## " + d.tetra);
  checa("colírio anestésico: sem receita ou linha de conduta e com aviso de não levar para casa", d.anest && d.anestPs.length === 0 && /não prescrever/i.test(d.anestObs), JSON.stringify([d.anest, d.anestPs, d.anestObs]));
  checa("gota otológica: contraindicada na perfuração do tímpano", /perfuração/i.test(d.oto), d.oto);
  checa("profilaxia exige confirmação do contexto clínico e renal", d.enox.length===0, d.enox.join(" | "));
  checa("tenecteplase: segunda linha com meia dose por faixa de peso", d.tnk72.length === 2 && /40 MG \(8 ML\)/.test(d.tnk72[0]) && /20 MG \(4 ML\)/.test(d.tnk72[1]) && /MEIA DOSE/.test(d.tnk72[1]) && /22,5 MG \(4,5 ML\)/.test(d.tnk85[1]) && /15 MG \(3 ML\)/.test(d.tnk59[1]), JSON.stringify([d.tnk72, d.tnk85, d.tnk59]));
  checa("fenitoína de manutenção: 100 mg de 8/8 h, receita de controle especial", /100 MG/.test(d.fen[0]) && /8\/8 H/.test(d.fen[0]) && d.fenCtrl === "c1", JSON.stringify([d.fen, d.fenCtrl]));
  checa("pantoprazol no catálogo: bólus de 80 mg e infusão de 8 mg/h a 10 mL/h", /80 MG/.test(d.panto[0]) && d.panto.some(l => /10 ML\/H \(8 MG\/H\)/.test(l)), d.panto.join(" | "));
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
  await page.click("#escFicha"); await op("Abertura ocular", "Espontânea"); await page.click("#escFicha"); await page.click("#corrigirMedida");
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
  const m = await page.evaluate(() => { const it = n => ADULTO.filter(x => x.nome === n)[0]; return { fen: it("Fenitoína — manutenção").obs, ipra: it("Ipratrópio (alta)").obs, panto: rascunhosPS(it("Pantoprazol injetável"), 70).join(" | "), salb: it("Salbutamol spray (alta)").rx.opc.map(o => o[0]).join(" | ") }; });
  checa("fenitoína de manutenção traz as contraindicações da via IV", /Adams-Stokes/.test(m.fen) && /bradicardia sinusal/i.test(m.fen) && /necrose/i.test(m.fen), m.fen);
  checa("ipratrópio: hipersensibilidade à atropina; pantoprazol: duração nas linhas; salbutamol sem esquema de horário para alta", /atropina/i.test(m.ipra) && /APÓS 72 H/.test(m.panto) && /POR 72 H/.test(m.panto) && m.salb==="2 jatos se necessário", JSON.stringify(m));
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
  checa("infusão sem dose digitada: sem linha copiável", !(await linhaInf()), await linhaInf());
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
  checa("infusão: apagar a dose retira a linha", !(await linhaInf()), await linhaInf());
  /* Todas as infusões: linha e visor iguais logo depois de digitar a dose mínima */
  const dif = await page.evaluate(() => {
    const ruins = []; let n = 0;
    $("busca").value = ""; catAtual = "Todos";
    ADULTO.forEach(m0 => { for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      apSel[chave(m0)] = k; delete infSel[chaveInf(m0)];
      const m = efetivo(m0); if (!(m.inf && m.inf.ps)) continue;
      n++;
      const card = cartao(m0, 70, null, true), campo = card.querySelector("input.dose"), pv = card.querySelector(".pslinha"), sel = card.querySelectorAll(".opcoesPS label span");
      campo.value = fmt3(m.inf.min); campo.dispatchEvent(new Event("input"));
      const esperado = linhasPS(m, 70), ult = esperado[esperado.length - 1];
      const mostrado = sel.length ? sel[sel.length - 1].textContent : pv.textContent;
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
  await page.click("#casoAtual"); await page.selectOption("#perfil","ped"); await page.click("#aplicarPerfil");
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
  await page.fill("#corrigirPeso", "70"); await page.click("#aplicarPerfil");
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
  await page.selectOption("#det #dias-P069","3");
  await page.check("#det .medidaOral input");
  await page.locator("#det .acoes2 button", { hasText: "+ Receita" }).click();
  const rx0 = await page.inputValue("#rxTexto");
  await page.locator("#det select").first().selectOption("1");
  r = await page.evaluate(() => ({ ap: apSel["Acebrofilina"] || 0, rx: $("rxTexto").value, sel: document.querySelector("#det select").value }));
  checa("item na receita: trocar a apresentação pergunta e, ao cancelar, nada muda", perg4.length === 1 && /já está na receita/.test(perg4[0]) && /a partir de 12 anos/i.test(perg4[0]) && r.ap === 0 && r.rx === rx0 && r.sel === "0" && /2,4 mL/.test(rx0), JSON.stringify(r) + perg4.join("|"));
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
      await p.fill("#peso", "100,5"); await p.fill("#idade", modo === "ped" ? "11,5" : "105"); if (modo === "ped") await p.selectOption("#idadeUn", "m");
      await p.evaluate(() => { addConduta("X"); addConduta("Y"); });   // a aba passa a "Ficha (3)", o rótulo mais largo
      const d = await p.evaluate(() => { const pe = $("peso"), id = $("idade"), vis = e => e.getBoundingClientRect().width > 0;
        return { peso: [pe.clientWidth, pe.scrollWidth], idade: vis(id) ? [id.clientWidth, id.scrollWidth] : null, un: vis($("idadeUn")) ? [$("idadeUn").clientWidth, $("idadeUn").scrollWidth] : null,
          busca: Math.round($("busca").getBoundingClientRect().width), topo: Math.round(document.querySelector(".topo").getBoundingClientRect().height), larg: document.documentElement.scrollWidth }; });
      const cabe = x => !x || (x[0] > 0 && x[1] <= x[0]);
      checa(larg + " px, " + modo + ": peso e idade cabem inteiros, busca utilizável, uma linha só, sem rolagem lateral",
        cabe(d.peso) && cabe(d.idade) && cabe(d.un) && d.idade && d.un && d.busca >= 150 && d.topo < 50 && d.larg <= larg, JSON.stringify(d));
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
  await page.click("#novoPac"); await page.click("#novoPed"); await page.click("#modoEsc");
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
  r = await fora("3");
  checa("dipirona oral a 3 kg permanece abaixo do limite específico", !/Volume/.test(r.card) && /peso mínimo/i.test(r.card) && await page.isDisabled("#copiarRx"));
  // Para testar a faixa geral da calculadora, usar uma apresentação sem o mínimo específico de 5 kg.
  await page.fill("#busca", "cefazolina"); await page.waitForTimeout(250);
  await item(page, /^Cefazolina/);
  const lim = [];
  for (const [w, ok] of [["3", true], ["2,99", false], ["150", true], ["150,01", false]]) { const x = await fora(w); if (/Aspirar/.test(x.card) !== ok) lim.push(w); }
  checa("limites da Pediatria: 3 e 150 kg calculam; 2,99 e 150,01 não", lim.length === 0, lim.join(" "));
  await page.fill("#busca", "dipirona"); await page.waitForTimeout(250);
  await item(page, /^Dipirona oral/);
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
  checa("dipirona injetável de 5 a 8 kg: no máximo 100 mg (0,2 mL), como na bula; 9 kg segue o limite de 16 mg/kg", inj[0][1] === 100 && inj[0][2] === 0.2 && inj[1][1] === 100 && inj[2][1] === 144 && inj[3][1] === 80 && inj[3][2]===0.16, JSON.stringify(inj));
  /* adulto fora da faixa */
  await page.click("#modoAdu");
  await page.evaluate(()=>limparPaciente()); await page.fill("#peso", "5");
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
  checa("heparina na SCA com 100 kg: a linha diz o teto e a dose efetiva, não 12 unidades/kg/h", /A 10 ML\/H/.test(r.l100) && /TETO DE 1\.000 UNIDADES\/H/.test(r.l100) && /10 UNIDADES\/KG\/H/.test(r.l100) && !/\(12 UNIDADES\/KG\/H\)/.test(r.l100), r.l100);
  checa("heparina na SCA com 70 kg: abaixo do teto, a linha segue com 12 unidades/kg/h", /A 8,4 ML\/H \(12 UNIDADES\/KG\/H\)/.test(r.l70) && !/TETO/.test(r.l70), r.l70);
  checa("heparina na SCA com 83,3 kg (999,6 unidades/h): ainda sem teto", /A 9,996 ML\/H \(12 UNIDADES\/KG\/H\)/.test(r.l83) && !/TETO/.test(r.l83), r.l83);
  const fixa = await page.evaluate(() => { const m0 = ADULTO.filter(x => x.nome === "Heparina não fracionada")[0]; apSel[chave(m0)] = 0; const m = efetivo(m0); delete infSel[chaveInf(m)]; const a = linhasPS(m, 70); infSel[chaveInf(m)] = ""; const b = linhasPS(m, 70); delete infSel[chaveInf(m)];
    const n0 = ADULTO.filter(x => x.nome === "Noradrenalina")[0], n = efetivo(n0); delete infSel[chaveInf(n)]; return [a[a.length - 1], b[b.length - 1], linhasPS(n, 70).pop()]; });
  checa("infusão de dose única (heparina) já vem com a dose; apagada, sai da conduta; noradrenalina continua exigindo a dose", /8,4 ML\/H \(12 UNIDADES\/KG\/H\)/.test(fixa[0]) && !/ML\/H/.test(fixa[1]) && fixa[2]===undefined, JSON.stringify(fixa));
  await page.fill("#peso", "70"); await page.fill("#busca", "adrenalina"); await page.waitForTimeout(250);
  await item(page, /Adrenalina — infusão/);
  await page.locator("#det select").first().selectOption("1");
  await page.locator("#det input.dose").fill("5");
  const l1 = await page.locator("#det .pslinha").innerText();
  await page.locator("#det select").first().selectOption("0");
  const d = { campo: await page.locator("#det input.dose").inputValue(), linha: await page.locator("#det .pslinha").innerText(), visor: await page.locator("#det .res.inf .line").last().locator(".v").innerText() };
  checa("adrenalina em infusão: trocar o preparo não carrega a dose digitada no outro", /5 MCG\/MIN/.test(l1) && d.campo === "" && !d.linha && !/350/.test(d.visor), JSON.stringify(d) + l1);
  await page.locator("#det input.dose").fill("0,1");
  await page.locator("#det select").first().selectOption("1");
  checa("ao voltar ao preparo anterior, a dose dele continua lá e a do outro não veio junto", await page.locator("#det input.dose").inputValue() === "5" && /5 MCG\/MIN/.test(await page.locator("#det .pslinha").innerText()));
  const lixo = [];
  for (const t of ["5,", "0,5mcg", "1e1", "2 0", "3,,5"]) { await page.locator("#det input.dose").fill(t); const v = (await page.locator("#det .res.inf .line").last().locator(".v").innerText()).trim(); if (v !== "—" || (await page.locator("#det .pslinha").innerText())) lixo.push(t + "→" + v); }
  await page.locator("#det input.dose").fill(",5"); const meia = (await page.locator("#det .res.inf .line").last().locator(".v").innerText()).trim();
  checa("dose de infusão mal digitada não vira número; “,5” vale 0,5", lixo.length === 0 && /^3,75 mL\/h/.test(meia), lixo.join(" | ") + " " + meia);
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
    return { oxa: alt("Oxacilina", 20), cli: alt("Clindamicina", 20), pen: alt("Penicilina cristalina", 20), oxaTeto: ls("Oxacilina", 80,60),oxa39:alt("Oxacilina",39), penTeto: alt("Penicilina cristalina", 150), diaRot: ls("Oxacilina", 20, 60).filter(x => /^Total/.test(x[0]))[0][0] };
  });
  checa("oxacilina 20 kg: 6/6 h com 500–1.000 mg e, se 4/4 h, 333,3333–666,6667 mg por dose", r.oxa.freq === "6/6 h" && /^500 – 1\.000 mg/.test(r.oxa.dose) && r.oxa.rot === "Se 4/4 h" && /^333,3333 – 666,6667 mg/.test(r.oxa.alt), JSON.stringify(r.oxa));
  checa("clindamicina 20 kg: 8/8 h e, se 6/6 h, 100–200 mg por dose", r.cli.freq === "8/8 h" && r.cli.rot === "Se 6/6 h" && /^100 – 200 mg/.test(r.cli.alt), JSON.stringify(r.cli));
  checa("penicilina cristalina a cada 6 h em 20 kg, sem sugerir outra frequência", r.pen.freq==="6/6 h"&&r.pen.dose==="500.000 – 1.250.000 unidades internacionais"&&r.pen.dia==="2.000.000 – 5.000.000 unidades internacionais"&&!r.pen.alt,JSON.stringify(r.pen));
  checa("oxacilina a 39 kg em 4/4 h e individualizada acima da transição para adulto",/^650 – 1\.300 mg por dose/.test(r.oxa39.alt)&&r.oxaTeto.length===1&&/posologia de adulto/.test(r.oxaTeto[0][1]),JSON.stringify(r.oxaTeto));
  checa("penicilina cristalina em 150 kg limita cada dose a 4 milhões", r.penTeto.dose==="3.750.000 – 4.000.000 unidades internacionais"&&r.penTeto.dia==="15.000.000 – 16.000.000 unidades internacionais"&&!r.penTeto.alt,JSON.stringify(r.penTeto));
  checa("com intervalo alternativo, o total diário diz a que intervalo se refere", r.diaRot === "Total/dia (6/6 h)", r.diaRot);
  r = await page.evaluate(() => { const m0 = MEDS.filter(x => x.nome === "Hidroxizina")[0]; apSel["Hidroxizina"] = 1; alvoSel[m0.nome]=0; const m = efetivo(m0);
    const out = { k35: itemReceita(m, 35, 120).texto, k38: itemReceita(m, 37.5, 120).texto, c35: calcular(m, 35, 120).linhas.filter(l => l[0] === "Apresentação")[0][1] }; apSel["Hidroxizina"] = 0; return out; });
  checa("hidroxizina 35 kg: o comprimido de 25 mg de 8/8 h passaria de 2 mg/kg/dia e não é oferecido", /fora da faixa/i.test(r.k35) && /fora da faixa/i.test(r.c35) && /Tomar 1 comprimido/.test(r.k38), JSON.stringify(r));
  r = await page.evaluate(() => { const m0 = MEDS.filter(x => x.nome === "Hidroxizina")[0]; apSel["Hidroxizina"] = 1; const m = efetivo(m0), ruins = [];
    for (let w = 12; w <= 60; w += 0.5) { const t = itemReceita(m, w, 120).texto, x = /Tomar (meio|\d+) comprimido/.exec(t); if (!x) {if(w>=37.5)ruins.push("ausente "+w); continue;}
      const dia = (x[1] === "meio" ? 0.5 : +x[1]) * 25 * 3; if (dia > Math.min(2 * w, 100) * 1.0001) ruins.push(w + " kg: " + dia + " mg/dia"); }
    apSel["Hidroxizina"] = 0; delete alvoSel.Hidroxizina; return ruins; });
  checa("hidroxizina em comprimido: de 12 a 60 kg a receita nunca passa de 2 mg/kg/dia nem de 100 mg/dia", r.length === 0, r.slice(0, 5).join(" | "));
  r = await page.evaluate(() => ({ ped: MEDS.filter(x => x.nome === "Fenobarbital — ataque")[0].freq + " " + MEDS.find(x=>x.nome==="Fenobarbital — ataque").obs }));
  checa("fenobarbital: o texto não promete 10–15 min junto com 1 mg/kg/min", !/Infundir em 10–15 min, a no máximo 1 mg\/kg\/min/.test(r.ped) && /30 min/.test(r.ped) && /30 mg\/min/.test(r.ped), r.ped);
  r = await page.evaluate(() => { const m = ADULTO.filter(x => x.nome === "Vancomicina")[0], ruins = []; let l40 = "";
    for (let w = 30; w <= 300; w += 0.5) { m.ps.forEach((f, k) => { const t = f(w), x = /Vancomicina ([\d.,]+) mg \((?:ataque, peso real, )?([\d,]+) mg\/kg([^)]*)\)/.exec(t), tm = /EV em (\d+) min/.exec(t);
      if (!x) { ruins.push(w + ": " + t); return; }
      const d = +x[1].replace(/\./g, "").replace(",","."), pk = +x[2].replace(",", ".");
      const a = k ? 15 : 25, b = k ? 20 : 25, max = k ? 2000 : 3000;
      if (Math.abs(pk - d / w) > 0.11 || d > max || !k&&d!==Math.min(25*w,3000) || k && d%250 && d!==15*w) ruins.push(w + " kg: " + t);
      if (d / w > b + 0.01) ruins.push(w + " kg acima da faixa: " + t);
      if ((d / w < a - 1e-9) !== /teto de|abaixo de/.test(x[3])) ruins.push(w + " kg sem explicar: " + t);
      if (d / w < a - 1e-9 && (d >= max) !== /teto de/.test(x[3])) ruins.push(w + " kg motivo trocado: " + t);
      if (!tm || +tm[1] < Math.max(60,d/10)-0.01) ruins.push(w + " kg infusão rápida: " + t);
      if (!k && Math.ceil(a * w / 250) * 250 <= b * w && d < Math.min(Math.ceil(a * w / 250) * 250, max)) ruins.push(w + " kg ataque arredondado para baixo: " + t);
      if (k && d / w < 15 - 0.01 && d < 2000 && Math.ceil(15 * w / 250) * 250 <= 20 * w) ruins.push(w + " kg abaixo de 15: " + t);
      if (k && w === 40) l40 = t; }); }
    return { ruins: ruins, l40: l40 }; });
  checa("vancomicina: a linha mostra os mg/kg da dose realmente escrita (40 kg: 750 mg = 18,8 mg/kg)", r.ruins.length === 0 && /750 mg \(18,8 mg\/kg\)/.test(r.l40), r.ruins.slice(0, 4).join(" || ") + " " + r.l40);
  r = await page.evaluate(() => { const m = ADULTO.filter(x => x.nome === "Vancomicina")[0]; return [m.ps[1](35), m.ps[1](150), m.ps[0](130), m.ps[0](32)]; });
  checa("vancomicina respeita os limites quando não cabe múltiplo de 250 mg", /525 mg \(15 mg\/kg\)/.test(r[0])&&/2\.000 mg \(13,3 mg\/kg: teto de 2\.000 mg por dose\)/.test(r[1])&&/3\.000 mg \(ataque, peso real, 23 mg\/kg: teto de 3\.000 mg por dose\)/.test(r[2])&&/800 mg \(ataque, peso real, 25 mg\/kg/.test(r[3]), JSON.stringify(r));
  r = await page.evaluate(() => MEDS.filter(x => x.nome === "Ceftriaxona — dose padrão")[0].aps.map(a => a.rot.slice(0, 3) + a.vias.join()).join(" "));
  checa("ceftriaxona IV/IM: cada frasco diz a via a que serve (o volume IV e o IM não se confundem)", r === "IV:IV IV:IV IM:IM IM:IM", r);
  await page.fill("#peso", "12");
  const sro = async (v, un) => { await page.fill("#idade", v); await page.selectOption("#idadeUn", un); await page.fill("#busca", "plano a"); await page.waitForTimeout(250); return (await page.locator("#rol .it .rs").first().innerText()); };
  const s2 = await sro("2", "a"), s6 = await sro("6", "m"), s11 = await sro("11", "a"), s105 = await sro("10,5", "a"), s1 = await sro("12", "m"), s11m = await sro("11", "m");
  checa("SRO Plano A: o resumo da lista segue a idade digitada", /100–200 mL/.test(s2) && !/< 1 ano/.test(s2) && /50–100 mL/.test(s6) && /quanto aceitar/.test(s11), [s2, s6, s11].join(" | "));
  checa("SRO Plano A nos limites: 11 meses 50–100; 12 meses e 10 anos e meio 100–200", /50–100 mL/.test(s11m) && /100–200 mL/.test(s1) && /100–200 mL/.test(s105), [s11m, s1, s105].join(" | "));
  await page.fill("#idade", ""); const s0 = await sro("", "a");
  checa("SRO Plano A sem idade: pede a idade e evita sugerir uma faixa", /Informe a idade/.test(s0)&&!/mL/.test(s0), s0);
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
  checa("marcar outro item conserva a edição e bloqueia cópia até revisão", /RETORNO EM 48 H/.test(t) && await page.isDisabled("#copiarRx"),t);
  await page.click("#aceitarGerado");
  t=await page.inputValue("#rxTexto");
  checa("atualizar integra o novo item", /Ibuprofeno/.test(t) && !/RETORNO EM 48 H/.test(t),t);
  await page.fill("#rxTexto", t + "\nXYZ"); await page.fill("#peso", "11");
  checa("mudar o peso exige revisar a receita", /XYZ/.test(await page.inputValue("#rxTexto")) && await page.isDisabled("#copiarRx"));
  /* texto fixo: mudar o peso ou a idade também refaz, mesmo sem mudar o texto gerado */
  await page.click("#novoPac"); await page.click("#novoPed");
  await page.fill("#peso", "10"); await page.fill("#idade", "2");
  await page.locator("#chips .chip", { hasText: "Tópicos" }).click();
  await page.locator("#det li[data-topico^=Dexpantenol] button", { hasText: "+ Receita" }).first().click();
  const fixo = await page.inputValue("#rxTexto");
  await page.fill("#rxTexto", fixo + "\n2) AMOXICILINA 4 ML 8/8 H"); await page.fill("#peso", "25");
  await page.click("#aceitarGerado");
  checa("receita de texto fixo: atualizar após mudar o peso retira a linha manual", (await page.inputValue("#rxTexto")) === fixo, await page.inputValue("#rxTexto"));
  await page.fill("#rxTexto", fixo + "\nLINHA B"); await page.fill("#idade", "8");
  await page.click("#aceitarGerado");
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
  await page.fill("#rxTexto", "TEXTO SOLTO"); await page.click("#novoPac"); await page.click("#novoPed");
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
  checa("“Limpar” da Ficha com receita marcada pergunta antes e limpa tudo do paciente (receita, peso, doses digitadas)", pergs.length === antes + 1 && /receita/.test(pergs[antes]) && await page.evaluate(() => contaSel() === 0 && $("peso").value === "" && !Object.keys(infSel).length && !Object.keys(apSel).length && itensConduta().length === 0));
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
  await page.click("#novoPac"); await page.click("#novoAdu");
  /* Heparina na SCA: visor e linha dizem a mesma coisa */
  await page.click("#modoAdu");
  r = await page.evaluate(() => { const m0 = ADULTO.filter(x => x.nome === "Heparina não fracionada")[0]; apSel[chave(m0)] = 0; const m = efetivo(m0), sai = [];
    [[83.34, null], [83.5, null], [100, "15"]].forEach(x => { if (x[1] == null) delete infSel[chaveInf(m)]; else infSel[chaveInf(m)] = x[1];
      const b = blocoInfusao(m, x[0], true); sai.push({ visor: b.querySelector(".v:last-child, span.v") ? [].map.call(b.querySelectorAll("span.v"), s => s.textContent).join(" ; ") : "", linha: linhasPS(m, x[0]).join(" ") }); });
    delete infSel[chaveInf(m)]; delete apSel[chave(m0)]; return sai; });
  checa("heparina SCA com 83,34 kg: visor e linha com limite de 1.000 unidades/h", /teto/i.test(r[0].visor) && /TETO DE 1\.000 UNIDADES\/H = 11,999 UNIDADES\/KG\/H/.test(r[0].linha), JSON.stringify(r[0]));
  checa("heparina SCA com 83,5 kg: visor e linha com “teto”", /teto/i.test(r[1].visor) && /TETO/.test(r[1].linha), JSON.stringify(r[1]));
  checa("heparina SCA com 15 unidades/kg/h digitado: visor diz fora da faixa, como a linha em branco", /fora da faixa/.test(r[2].visor) && !/\(teto\)/.test(r[2].visor) && !/ML\/H/.test(r[2].linha), JSON.stringify(r[2]));
  checa("segunda revisão sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}


/* ---------- Lote de 20/12: conduta e receita injetável na Pediatria; itens novos ---------- */
async function testeLote1(browser) {
  const { page, erros } = await abrir(browser);
  /* Pediatria: antimicrobiano injetável com botão de conduta e de receita */
  let c = await item(page, /^Ceftriaxona — dose padrão/);
  checa("ceftriaxona pediátrica sem peso: botão de conduta existe e fica desligado, com aviso", await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled() && /Informe a idade/.test(await c.innerText()));
  await page.fill("#peso", "14"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "3");
  c = await item(page, /^Ceftriaxona — dose padrão/);
  await c.locator("select").first().selectOption({ index: 0 });
  c = page.locator("#det .card.med");
  const fimIV = " FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, SEM CÁLCIO. USAR TABELA IV DE ROCEFIN POR PESO, SEM LIDOCAÍNA";
  const L1 = "CEFTRIAXONA 700 MG (7 ML DA SOLUÇÃO DE 100 MG/ML) IV, 1X/DIA — COMPLETAR COM SF 0,9% ATÉ 35 ML"+fimIV;
  const L2 = "CEFTRIAXONA 1.050 MG (10,5 ML DA SOLUÇÃO DE 100 MG/ML) IV, 1X/DIA — PREPARO COM 2 FRASCOS DE 1.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 52,5 ML"+fimIV;
  checa("ceftriaxona IV 14 kg: linha de conduta com dose, volume e concentração do frasco IV", (await c.locator(".pslinha").innerText()) === L1, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("ceftriaxona IV: a linha entra na conduta da Ficha", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L1, await page.evaluate(() => ficha.cd));
  await c.locator(".maisPS summary").click();
  await c.locator(".opcoesPS input").nth(1).check();
  checa("escolher a segunda linha muda o visor (dois frascos para a segunda dose IV)", (await c.locator(".pslinha").innerText()) === L2, await c.locator(".pslinha").innerText());
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  await page.click("#atualizarPlano");
  checa("o botão atualiza para a linha escolhida, não a primeira", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L2, await page.evaluate(() => ficha.cd));
  await page.fill("#peso", "9");
  checa("mudar o peso invalida a escolha anterior sem aceitar outra dose", await page.locator("#det .opcoesPS input:checked").count()===0&&await page.locator("#det .bloco button",{hasText:"+ Conduta"}).isDisabled());
  await page.locator("#det .opcoesPS input").first().check();
  checa("a primeira linha é recalculada e pode ser selecionada", (await page.locator("#det .card.med .pslinha").innerText()) === "CEFTRIAXONA 450 MG (4,5 ML DA SOLUÇÃO DE 100 MG/ML) IV, 1X/DIA — COMPLETAR COM SF 0,9% ATÉ 22,5 ML"+fimIV, await page.locator("#det .card.med .pslinha").innerText());
  await page.fill("#peso", "14");
  c = page.locator("#det .card.med");
  await c.locator("select").first().selectOption({index:2});
  checa("ceftriaxona IM exige conferência de sítio e preparo antes da conduta e da receita",
    await c.locator(".bloco button", {hasText:"+ Conduta"}).isDisabled() && await c.locator(".bloco button", {hasText:"+ Receita"}).isDisabled());
  await c.locator(".confirmarIM input").check();
  const unica=await c.locator(".pslinha").innerText();
  checa("ceftriaxona IM por otite em 14 kg usa 700 mg do frasco de 1 g e não oferece a dose venosa de 75 mg/kg",
    /^CEFTRIAXONA 700 MG \(≈ 2,46 ML A 285 MG\/ML NA TABELA DE DOSES PARCIAIS\) IM,/.test(unica)&&/NUNCA IV/.test(unica)&&!(await c.locator("select.ps,.opcoesPS").count()),unica);
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("ceftriaxona IM na receita: uso injetável, 50 mg/kg por 3 dias", rx === "USO INJETÁVEL\n\n1) Ceftriaxona 1 g, pó para solução injetável intramuscular (com diluente de lidocaína 1%)\n   Aplicar 700 mg (≈ 2,46 mL a 285 mg/mL, referência Rocefin 1 g em 2,9 mL de lidocaína 1%, nunca IV) por via intramuscular profunda, 1 vez ao dia, por 3 dias (3 frascos). Aplicar em serviço de saúde, conferindo o volume por local.", JSON.stringify(rx));
  await page.locator("#det .opcoesDuracao input").nth(1).check();
  rx = await page.inputValue("#rxTexto");
  checa("duração “dose única” muda o texto da receita", /intramuscular profunda, em dose única\. Aplicar em serviço de saúde, conferindo o volume por local\.$/.test(rx) && !/3 dias/.test(rx), JSON.stringify(rx));
  let aviso = "";
  page.once("dialog", d => { aviso = d.message(); d.accept(); });
  await page.locator("#det .card.med select").first().selectOption({ index: 0 });
  rx = await page.inputValue("#rxTexto");
  checa("trocar para o frasco IV avisa que ele não tem receita", /não tem receita/.test(aviso) && /retirar o item da receita/.test(aviso), aviso);
  checa("trocar para o frasco IV tira a ceftriaxona da receita e não deixa item sem nome", !/undefined/.test(rx) && !/Ceftriaxona/.test(rx) && !(await page.evaluate(() => !!selecionados["Ceftriaxona — dose padrão"])), JSON.stringify(rx));
  c = page.locator("#det .card.med");
  checa("voltar ao frasco IV requer escolher de novo a linha venosa", await c.locator(".opcoesPS input:checked").count()===0&&await c.locator(".bloco button",{hasText:"+ Conduta"}).isDisabled());
  await c.locator(".opcoesPS input").first().check();
  checa("frasco IV: linha de conduta venosa, sem bloco de receita ou duração", (await c.locator(".pslinha").innerText()) === L1 && (await c.locator(".opcoesDuracao,.receitaPed,[aria-label='Duração na receita']").count()) === 0 && /não tem receita/.test(await c.innerText()), await c.locator(".pslinha").innerText());
  /* Ampola de uso adulto, sem linha de prescrição em crianças. */
  await page.fill("#idade", "");
  c = await item(page, /^Prometazina/);
  checa("prometazina sem dose automática pediátrica", !(await c.locator(".bloco button:enabled", { hasText: "+ Conduta" }).count()) && /uso adulto/.test(await c.innerText()), (await c.innerText()).slice(-300));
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
        if (/ ML/.test(l) && m.conc && !m.gotas && !/ ML (?:DA |DE OXACILIL A |A (?:250|285) MG\/ML|DO FRASCO DE ARICILINA DE 5 MILHÕES DE UNIDADES INTERNACIONAIS RECONSTITUÍDO ATÉ 12 ML|DO TAZOCIN 4,5 G RECONSTITUÍDO COM 20 ML, CERCA DE 23 ML)|FRASCO IM INTEIRO, RECONSTITUIR COM (?:2|3,5) ML DE LIDOCAÍNA 1%/.test(l)) sai.semConc.push(l);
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
    sai.pred = lin("Prednisolona / prednisona", 2, 20, 72).concat(lin("Prednisolona / prednisona", 0, 14, 36));
    sai.ipra = lin("Ipratrópio", 1, 14, 36);
    sai.ipra6 = lin("Ipratrópio", 1, 20, 72);
    sai.mg14 = lin("Sulfato de magnésio — asma grave", 0, 14, 36); sai.mg50 = lin("Sulfato de magnésio — asma grave", 1, 50, 120);
    sai.benz = lin("Penicilina benzatina", 0, 25, 96);
    sai.fora = lin("Ampicilina", 0, 200, 96).length + lin("Ampicilina", 0, 2, 1).length;
    function comLocal(n,w,i) {
      const im=confirmarIM(efetivo(ped(n)),w,i);
      if(im)medidasConfirmadas[n]=im.id;
      const t=gerarReceita(w,i);
      delete medidasConfirmadas[n];
      return t;
    }
    selecionados["Penicilina benzatina"] = true; sai.rxBenz = [27, 27.1].map(w => comLocal("Penicilina benzatina",w,36)); delete selecionados["Penicilina benzatina"];
    const rxCef = (k, w, d) => { apSel["Ceftriaxona — dose padrão"] = k; durSel["Ceftriaxona — dose padrão"] = d; selecionados["Ceftriaxona — dose padrão"] = true; const t = comLocal("Ceftriaxona — dose padrão",w,96);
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
    limparPaciente(); trocarModo("adu"); selecionarPerfil("adu");
    opSel["A:Zolpidem|0"]=0; opSel["A:Sertralina"]=0;
    selecionados["A:Ceftriaxona"] = true; selecionados["A:Zolpidem|0"] = true; selecionados["A:Sertralina"] = true;
    sai.partes = partesReceita(70, 480).map(p => p.titulo + " :: " + p.texto);
    ["A:Ceftriaxona", "A:Zolpidem|0", "A:Sertralina"].forEach(k => delete selecionados[k]);
    return sai;
  });
  checa("as opções de referência, estimativa, confirmação de K ou com volume IM excessivo ficam sem linha líquida aos 6 anos e 20 kg", r.vazios.join() === "Morfina ap0,Morfina ap1,Prometazina ap0,Metoclopramida injetável ap0,Dexametasona — crise de asma ap1,Fenoterol nebulização ap0,Insulina regular — cetoacidose ap0,Manutenção — Holliday-Segar ap0", r.vazios.join(", "));
  checa("varredura das linhas pediátricas (" + r.n + " linhas) sem texto quebrado", r.n > 2000 && r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("toda linha com volume diz de que solução é o volume", r.semConc.length === 0, r.semConc.slice(0, 3).join(" | "));
  checa("ceftriaxona IM: nenhuma linha passa de 1 g nem do conteúdo do frasco", r.ceftIM.length === 0, r.ceftIM.slice(0, 3).join(" | "));
  checa("comprimido só gera linha por via oral", r.dexaCp.length > 0 && r.dexaCp.every(l => / VO,/.test(l)), r.dexaCp.join(" | "));
  checa("dipirona injetável com 7 kg e 5 meses: só linhas IM, com o teto de 100 mg", r.dipi7.length === 2 && r.dipi7.every(l => / IM,/.test(l)) && /100 MG \(0,2 ML DA SOLUÇÃO DE 500 MG\/ML\)/.test(r.dipi7[1]), r.dipi7.join(" | "));
  checa("abaixo da idade mínima (peso normal) não há linha", r.soIdade.length === 0, r.soIdade.join(" | "));
  checa("abaixo do peso mínimo (idade normal) não há linha", r.soPeso.length === 0, r.soPeso.join(" | "));
  checa("sem idade: itens com idade mínima, via só IM, tabela por idade ou ampicilina ficam sem linha. Adrenalina de resgate disponível", r.semIdade.slice(0, 5).every(x => x === 0) && r.semIdade[5] > 0, JSON.stringify(r.semIdade));
  checa("Dimorf em crianças sem automação em ambas as concentrações", !r.morf.length && !r.morf1.length, JSON.stringify([r.morf,r.morf1]));
  checa("midazolam a 5 mg/mL permite IM e IN a 0,2 mg/kg e IV a 0,1 mg/kg. A 1 mg/mL apenas IV", r.mida.filter(l => / I[MN],/.test(l)).length === 2 && r.mida.filter(l => / I[MN],/.test(l)).every(l => /^MIDAZOLAM 4 MG \(0,8 ML/.test(l)) && r.mida.length===3&&r.mida.some(l=>/^MIDAZOLAM 2 MG \(0,4 ML .* IV,/.test(l))&&r.mida1.length===1&&/^MIDAZOLAM 2 MG \(2 ML .* IV,/.test(r.mida1[0]), r.mida.join(" | "));
  checa("paracetamol usa o gotejador do produto, sem equivalência fixa de 15 gotas/mL", r.gotas.length === 1 && /^PARACETAMOL 4 GOTAS DA SOLUÇÃO DE 200 MG\/ML COM 14–16 GOTAS\/ML/.test(r.gotas[0]) && 4/14*200<=r.gotasMax, r.gotas.join(" | "));
  checa("prednisona em comprimido e prednisolona em solução saem com o nome certo", /^PREDNISONA 20 MG \(1 COMPRIMIDO\) VO/.test(r.pred[0]) && /^PREDNISOLONA 14,1 MG \(4,7 ML DA SOLUÇÃO DE 3 MG\/ML\) VO/.test(r.pred[1]), r.pred.join(" | "));
  checa("ipratrópio spray aos 6 anos, com espaçador e intervalo. Sem spray aos 3 anos", !r.ipra.length && /^IPRATRÓPIO 4 JATOS DE 20 MCG COM ESPAÇADOR, UM POR VEZ INALATÓRIA, ATÉ 3X, A CADA 20–30 MIN, JUNTO DO Β2$/.test(r.ipra6[0]), r.ipra6.join(" | "));
  checa("peso fora da faixa pediátrica não gera linha", r.fora === 0);
  checa("sulfato de magnésio 14 kg: 700 mg = 7 mL a 10%", r.mg14.length === 1 && r.mg14[0] === "SULFATO DE MAGNÉSIO 700 MG (7 ML DA SOLUÇÃO DE 100 MG/ML) IV, DOSE ÚNICA IV EM 20 MIN, COM CONTROLE DA PRESSÃO ARTERIAL — ANTES DA INFUSÃO COMPLETAR COM SF 0,9% ATÉ 17,5 ML FINAIS", r.mg14.join(" | "));
  checa("sulfato de magnésio em 50 kg usa 2 g em 50 mL finais", r.mg50[0] === "SULFATO DE MAGNÉSIO 2.000 MG (4 ML DA SOLUÇÃO DE 500 MG/ML) IV, DOSE ÚNICA IV EM 20 MIN, COM CONTROLE DA PRESSÃO ARTERIAL — ANTES DA INFUSÃO COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS", r.mg50.join(" | "));
  checa("penicilina benzatina 25 kg para faringite, 600.000 UNIDADES INTERNACIONAIS em 2 mL", /^PENICILINA BENZATINA 600\.000 UNIDADES INTERNACIONAIS \(2 ML\) IM, DOSE ÚNICA .*NUNCA IV/.test(r.benz[0]),r.benz[0]);
  checa("benzatina na receita de faringite usa 600.000 unidades internacionais até 27 kg inclusive e 1.200.000 unidades internacionais acima disso", /^USO INJETÁVEL\n\n1\) Benzilpenicilina benzatina[^\n]*\n   Aplicar 600\.000 unidades internacionais \(2 mL/.test(r.rxBenz[0]) && /Aplicar 1\.200\.000 unidades internacionais \(4 mL/.test(r.rxBenz[1]),JSON.stringify(r.rxBenz));
  checa("receita de ceftriaxona IM: dose que não cabe no frasco de 500 mg manda usar o de 1 g", /dose de 700 mg: usar o frasco de 1 g/.test(r.rxCef[0]), r.rxCef[0]);
  checa("receita de ceftriaxona IM: teto de 1 g (30 kg)", /Aplicar 1\.000 mg \(frasco IM inteiro, adicionar 3,5 mL de lidocaína 1%/.test(r.rxCef[1]), r.rxCef[1]);
  checa("receita de ceftriaxona IM no frasco de 500 mg, dose única (9 kg)", /Aplicar 450 mg \(≈ 1,8 mL a 250 mg\/mL, referência Rocefin 500 mg em 1,7 mL de lidocaína 1%, nunca IV\) por via intramuscular profunda, em dose única/.test(r.rxCef[2]), r.rxCef[2]);
  checa("os 27 itens novos de adulto existem", r.faltam.length === 0, r.faltam.join(", "));
  checa("itens novos com nome comercial", r.semMarca.length === 0, r.semMarca.join(", "));
  checa("itens novos com receita em todas as apresentações", r.semRx.length === 0, r.semRx.join(", "));
  checa("itens novos nas classes do pronto-socorro geral", r.grupos.join() === "Alergia,Cefaleia e enxaqueca,Psiquiatria,Neurologia", r.grupos.join());
  checa("receituário: zolpidem e alprazolam em Notificação B; sertralina e fenobarbital em controle especial; naratriptana comum", r.ctrl.zolp === "b1,b1" && r.ctrl.alpra === "b1" && r.ctrl.sert === "c1" && r.ctrl.feno === "c1,c1" && !r.ctrl.nara, JSON.stringify(r.ctrl));
  checa("carbamazepina comum: a receita não manda partir o comprimido", !/meio comprimido/.test(r.cbz) && /1 comprimido de 200 mg/.test(r.cbz), r.cbz);
  checa("lamotrigina: receita com e sem valproato", r.lamo.length === 3 && /sem valproato/i.test(r.lamo[0]) && /dias alternados/.test(r.lamo[1]) && /indutor e sem valproato/.test(r.lamo[2]), r.lamo.join(" | "));
  checa("receita de adulto: ceftriaxona IM na parte comum como uso injetável; sertralina no controle especial; zolpidem na Notificação B",
    r.partes.length === 3 && /^Receita :: USO INJETÁVEL\n\n1\) Ceftriaxona 1 g/.test(r.partes[0]) && /^Controle especial :: USO ORAL\n\n1\) Cloridrato de sertralina/.test(r.partes[1]) && /^Notificação B :: USO ORAL\n\n1\) Hemitartarato de zolpidem/.test(r.partes[2]), JSON.stringify(r.partes));
  /* Adulto na tela: item novo abre, tem receita e marca */
  await page.click("#novoPac"); await page.click("#novoAdu");
  await page.click("#modoAdu");
  await page.evaluate(()=>{selecionarPerfil("adu");editarPerfil();}); await page.fill("#anosCaso","38");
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
      return { ...(m0.aps?.[k]?.fx?{faixas:m.fx}:{}), ...(m.escolhaRx?{conferir:m.escolhaRx}:{}), linhas: rascunhosPS(m, 70), rx: r ? { nome: r.nome, ctrl: r.ctrl || "", uso: r.uso || "", opc: r.opc.map(o => o[0] + " => " + txt(o[1])) } : null };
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
        conferidos na revisão de 23/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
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
    const la = (n, w, k) => { const m0 = adu(n); if (k != null) apSel[chave(m0)] = k; const l = rascunhosPS(efetivo(m0), w); delete apSel[chave(m0)]; return l; };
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
    // Verifica a dose de cada esquema, concentração de origem, volume final e número de frascos.
    sai.acima = [];
    const num = t => +t.replace(/\./g, "").replace(",", ".");
    const mg = l => num(/ ([\d.,]+) MG \(/.exec(l)[1]);
    for(let w=30;w<=300;w+=.5){
      for(const [nome,coef,limite,conc] of [
        ["Gentamicina",[5,1].filter(c=>w*c<=200),200,40],["Amicacina",[15],1500,250],
        ["Sugamadex",[16,4,2],Infinity,100],["Levetiracetam injetável — estado de mal",[60],4500,100],
        ["Aciclovir injetável",[10,5],Infinity,25]
      ]) {
        const ls=la(nome,w);
        if(ls.length!==coef.length)sai.acima.push([nome,w,ls.length,coef.length]);
        ls.forEach((l,j)=>{
          const d=Math.min(coef[j]*w,limite), asp=l.match(/\(([\d.,]+) ML /);
          const final=l.match(/ATÉ ([\d.,]+) ML FINAIS/), unidades=l.match(/COM (\d+) FRASCO/);
          if(Math.abs(mg(l)-d)>1e-6||!asp||Math.abs(num(asp[1])*conc-d)>1e-6||
             nome==="Aciclovir injetável"&&(!final||num(final[1])*5<d||!unidades||+unidades[1]!==Math.ceil(d/250)||!/EM 60 MIN/.test(l))||
             nome==="Amicacina"&&(!final||num(final[1])*5<d||!/EM 60 MIN/.test(l))||
             nome==="Gentamicina"&&(!/\+ 200 ML DE SF 0,9% EV EM 60 MIN/.test(l)||d>200)||
             nome.startsWith("Levetiracetam")&&(!final||num(final[1])*15<d||!/IV EM 15 MIN/.test(l)))sai.acima.push([nome,w,l]);
        });
      }
    }















    /* Pediatria: uso na unidade */
    sai.pedUnid = PED.filter(n => usoUnidadePed(ped(n)));
    // Referência independente das apresentações líquidas e dos limites do modelo.
    sai.pedAcima = [];
    const mlRx = t => { const m = /Dar ([\d.,]+) mL/.exec(t); return m ? num(m[1]) : null; };
    for(let w=3;w<=150;w+=.5) {
      for(const [n,k,c,coef,max] of [["Cefuroxima",0,50,15,250],["Cefadroxila",0,50,15,1000],["Cefadroxila",1,100,15,1000],["Nitazoxanida",0,20,7.5,500]]){
        const t=rx(n,k,w,150),v=mlRx(t),d=Math.min(coef*w,max);
        const x=n==="Cefadroxila"?Math.min(Math.round(d/c*10+1e-9)/10,Math.floor(Math.min(w*25,max)/c*10+1e-9)/10):Math.floor(d/c*10+1e-9)/10;
        const impossivel=Math.abs(x*c-d)>d*.05+1e-8;
        if(impossivel?(v!==null||!/arredondado/.test(t)):(v!==x||v*c>max+1e-8))sai.pedAcima.push([n,k,w,x,t]);
      }
      const ll=lp("Levetiracetam — estado de mal",0,w,150),d=Math.min(w*60,4500);
      if(ll.length!==1||mg(ll[0])!==d||!/100 MG\/ML.*EM 15 MIN/.test(ll[0]))sai.pedAcima.push(["Levetiracetam",w,ll]);
      for (const i of [143,144,150]) {
        const v=mlRx(rx("Domperidona",0,w,i));
        if(v!==(w>=35&&i>=144?10:null))sai.pedAcima.push(["Domperidona",w,i,v]);
      }
    }
    sai.desacordo=[];
    for(let i=1;i<216;i++){
      for(const [n,inicio,cp] of [["Desloratadina",6,144],["Cetirizina",24,156]]){
        const c=dose(n,0,20,i),t=rx(n,0,20,i),v=mlRx(t);
        if(i<inicio?v!==null:!v||!c.startsWith(String(v).replace(".",",")+" mL"))sai.desacordo.push([n,i,c,t]);
        const d=dose(n,1,35,i)||"",r=rx(n,1,35,i);
        if(i<cp?/Tomar 1 comprimido/.test(r):!/^1 comprimido/.test(d)||!/Tomar 1 comprimido/.test(r))sai.desacordo.push([n,i,d,r]);
      }
      for(const n of ["Escopolamina gotas","Simeticona"]){
        alvoSel[n]=0;
        if(n==="Escopolamina gotas")escolherDias(efetivo(ped(n)),20,i,2);
        const c=dose(n,0,20,i)||"",t=rx(n,0,20,i),mt=t.match(/dar (\d+) gotas/i);
        if(n==="Escopolamina gotas"&&i<12?mt:!mt||!c.startsWith(mt[1]+" gotas"))sai.desacordo.push([n,i,c,t]);
        delete alvoSel[n];
      }
      for (const [n,ini] of [["Nitazoxanida",144],["Cefuroxima",72]]){
        if((i>=ini)!==/Tomar 1 comprimido/.test(rx(n,1,50,i)))sai.desacordo.push([n,i]);
      }
    }
    sai.race=[];
    alvoSel["Racecadotrila"]=0;
    for(let w=3;w<=60;w+=.25)for(const i of [2,3,30,35,36,100,180,null]){
      const nome="Racecadotrila",t=rx(nome,0,w,i), m=efetivo(ped(nome)),c=calcular(m,w,i).linhas.flat().join(" ");
      const certo=i===null||i<3||i>=180?null:w>=5&&w<9?"1 sachê de 10 mg":w>=10&&w<=13?"2 sachês de 10 mg":i>=36&&w>=15&&w<=27?"1 sachê de 30 mg":i>=36&&w>=30?"2 sachês de 30 mg":null;
      if(!t.includes("[sem receita")||m.rx?.nome||linhasPSped(m,w,i).length||(certo?!c.includes(certo):/sachê.*por tomada/.test(c)))sai.race.push([w,i,c,t]);
    }
    delete alvoSel["Racecadotrila"];














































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
    limparPaciente(); trocarModo("adu"); selecionarPerfil("adu");
    const SEL = ["A:Cefadroxila", "A:Duloxetina", "A:Policresuleno + cinchocaína|0", "A:Paroxetina|1", "A:Itraconazol"];
    SEL.forEach(k => { selecionados[k] = true; opSel[k]=0; });
    sai.partes = partesReceita(70, 456).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE2);
  checa("lote 2: os 33 itens de adulto e os 12 de Pediatria existem", r.faltam.length === 0, r.faltam.join(", "));
  checa("lote 2: todo item novo tem nome comercial (exceto a amicacina)", r.semMarca.join(", ") === "Amicacina", r.semMarca.join(", "));
  checa("lote 2: injetáveis e itens de emergência têm linha de conduta e não têm receita", r.semLinha.length === 0 && r.injComRx.length === 0, r.semLinha.concat(r.injComRx).join(", "));
  checa("lote 2: itens de alta têm receita em todas as apresentações", r.semRx.length === 0, r.semRx.join(", "));
  checa("lote 2: itens de emergência nas classes de emergência e os demais fora delas", r.emergFora.length === 0, r.emergFora.join(", "));
  checa("lote 2 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 2: receituário (cefadroxila em 2 vias; antiparasitários e antifúngico comuns; psicotrópicos em controle especial)",
    r.ctrl === "Cefadroxila=atm; Nitazoxanida=; Tinidazol=; Itraconazol=; Domperidona=; Flunarizina=; Cetirizina=; Diosmina + hesperidina=,; Policresuleno + cinchocaína=,,; Racecadotrila=; Saccharomyces boulardii=; Trimebutina=; Paroxetina=c1,c1; Duloxetina=c1; Mirtazapina=c1; Bupropiona=c1,c1; Aripiprazol=c1", r.ctrl);
  checa("amicacina aos 120 kg atinge o teto de 1,5 g", /^AMICACINA 1\.500 MG \(6 ML DE 250 MG\/ML, TETO DE 1\.500 MG\).*300 ML FINAIS/.test(r.amica120),r.amica120);
  checa("levetiracetam no adulto de 90 kg usa 4.500 mg em 300 mL finais", /^LEVETIRACETAM 4\.500 MG \(45 ML DA SOLUÇÃO DE 100 MG\/ML\).*300 ML FINAIS.*15 MIN/.test(r.leve90),r.leve90);
  checa("levetiracetam de adulto 70 kg: o cartão mostra a mesma dose da linha (4.200 mg em 42 mL)", /4\.200 mg/.test(r.leveCartao) && /42 mL/.test(r.leveCartao), r.leveCartao);
  checa("sugamadex com 16, 4 ou 2 mg/kg sem arredondar para múltiplos de frasco", r.suga[0] === "638,4/6,384 159,6/1,596 79,8/0,798" && r.suga[1] === "1.118,4/11,184 279,6/2,796 139,8/1,398", JSON.stringify(r.suga));
  checa("lote 2: linha por kg não aparece sem peso e o item pede o peso", r.semPeso.length === 0 && r.semKg.length === 0, r.semPeso.concat(r.semKg).join(", "));
  checa("lote 2, 30 a 300 kg: nenhuma linha passa da regra por kg nem do teto (nem fica um passo de arredondamento abaixo); aciclovir a no máximo 5 mg/mL e com os frascos certos", r.acima.length === 0, r.acima.length + ": " + r.acima.slice(0, 3).join(" | "));
  checa("lote 2, Pediatria: só a budesonida e o levetiracetam são de uso na unidade", r.pedUnid.join() === "Budesonida nebulização — crupe,Levetiracetam — estado de mal", r.pedUnid.join());
  checa("lote 2, Pediatria, 3 a 150 kg: receita e conduta dentro da dose por kg e do teto; domperidona exige 12 anos e 35 kg", r.pedAcima.length === 0, r.pedAcima.length + ": " + r.pedAcima.slice(0, 4).join(" | "));
  checa("lote 2, Pediatria: cartão e receita dizem a mesma dose em todas as idades (desloratadina, cetirizina, escopolamina, simeticona, comprimido de nitazoxanida; comprimido de cefuroxima só a partir de 6 anos)", r.desacordo.length === 0, r.desacordo.length + ": " + r.desacordo.slice(0, 6).join(" | "));
  checa("racecadotrila sem receita, conferência respeita a idade e o teto de 6 mg/kg/dia", !r.race.length,JSON.stringify(r.race.slice(0,2)));
  checa("nitazoxanida em comprimido exige idade no cartão e na receita", /informe a idade/i.test(foto.ped["Nitazoxanida"].aps[1]["50 kg, sem idade"].cartao) && /informe a idade/i.test(foto.ped["Nitazoxanida"].aps[1]["50 kg, sem idade"].receita));
  checa("lote 2, Pediatria: cartão e receita sem campo vazio, com e sem idade", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("lote 2, receita de adulto: antibiótico e antifúngico na parte comum, pomada como uso retal, psicotrópicos no controle especial",
    r.partes.length === 2 && /^Receita :: USO ORAL\n\n1\) Cefadroxila 500 mg, cápsula[\s\S]*2\) Itraconazol 100 mg, cápsula[\s\S]*USO RETAL\n\n3\) Policresuleno/.test(r.partes[0]) && /^Controle especial :: USO ORAL\n\n1\) Cloridrato de paroxetina 10 mg[\s\S]*2\) Cloridrato de duloxetina 30 mg/.test(r.partes[1]), JSON.stringify(r.partes));
  /* Na tela: adulto */
  await page.click("#modoAdu");
  await page.evaluate(()=>{selecionarPerfil("adu");editarPerfil();}); await page.fill("#anosCaso","38");
  await page.fill("#peso", "70");
  await page.fill("#busca", "gentamicina"); await page.waitForTimeout(250);
  let c = await item(page, /^Gentamicina/);
  checa("gentamicina a 70 kg só libera o preparo convencional com 200 mL", /Garamicina/.test(await c.innerText())&&/farmácia/.test(await c.innerText()) && /GENTAMICINA 70 MG \(1,75 ML DE 40 MG\/ML, 1 MG\/KG\) \+ 200 ML DE SF/.test(await c.locator(".pslinha").innerText()) && !(await c.locator("select.ps,.opcoesPS").count()),(await c.innerText()).slice(-260));
  await c.locator(".bloco button", {hasText:"+ Conduta"}).click();
  checa("gentamicina convencional na conduta inclui monitorização", /GENTAMICINA 70 MG.*8 H.*MONITORAR NÍVEIS/.test(await page.evaluate(()=>ficha.cd)));
  await page.fill("#busca", "glucagon"); await page.waitForTimeout(250);
  c = await item(page, /^Glucagon/);
  checa("glucagon na tela: item de emergência com linha de conduta", /GlucaGen/.test(await c.innerText()) && /GLUCAGON 1 MG \(1 FR \+ DILUENTE\) IM/.test(await c.locator(".pslinha").innerText()), (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "duloxetina"); await page.waitForTimeout(250);
  c = await item(page, /^Duloxetina/);
  await c.locator('.opcoesRx input[value="0"]').check();
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("duloxetina: botão de receita gera o texto", /Cloridrato de duloxetina 30 mg[^\n]*\n   Tomar 1 cápsula \(30 mg\)/.test(rx), JSON.stringify(rx));
  /* Na tela: Pediatria */
  await page.click("#novoPac"); await page.click("#novoPed");
  await page.click("#modoPed");
  await page.fill("#peso", "14"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "3");
  await page.fill("#busca", "budesonida neb"); await page.waitForTimeout(250);
  c = await item(page, /^Budesonida nebulização — crupe/);
  checa("budesonida no crupe na tela: linha e botão de conduta, sem receita", /BUDESONIDA NEBULIZAÇÃO 2 MG \(4 ML/.test(await c.locator(".pslinha").innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "domperidona"); await page.waitForTimeout(250);
  c = await item(page, /^Domperidona/);
  checa("domperidona sem emissão aos 3 anos e 14 kg", /12 anos/.test(await c.innerText())&&/35 kg/.test(await c.innerText())&&!await c.locator(".bloco button:enabled",{hasText:"+ Receita"}).count(),(await c.innerText()).slice(0,300));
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
  // A conta refeita compara o cálculo interno. O arredondamento da exibição tem teste próprio (testeQuatroAjustes).
  await page.evaluate(()=>{window.enxugarOriginal=enxugarNumeros;enxugarNumeros=t=>t;});
  const r = await page.evaluate(L => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0];
    const la = (n, w) => rascunhosPS(efetivo(adu(n)), w);
    const lp = (n, k, w, i) => { const m0 = ped(n); apSel[n] = k; const m=efetivo(m0), c=conferirLactente(m,w,i);
      if(c){ if(linhasPSped(m,w,i).length)throw new Error("liberou sem confirmação");medidasConfirmadas[c.chave]=c.id; }
      const l=linhasPSped(m,w,i);
      if(c)delete medidasConfirmadas[c.chave]; apSel[n] = 0; return l; };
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
    const PORKG = ["Tiopental","Neostigmina","Complexo protrombínico"];
    sai.semPeso = PORKG.filter(n => la(n,null).length).concat(PORKG.filter(n => !precisaPeso(adu(n))));
    const num = t => +t.replace(/\./g, "").replace(",", ".");
    const dose = l => num(/ ([\d.,]+) (?:MG|MCG|MEQ|G|UNIDADES INTERNACIONAIS)\b/.exec(l)?.[1]||"x");
    const vol = l => { const m = /\(([\d.,]+) ML DA (?:SOLUÇÃO (?:DE |DILUÍDA A )|AMPOLA DE )([\d.,]+) /.exec(l); return m ? [num(m[1]), num(m[2])] : null; };
    limparPaciente();trocarModo("adu");selecionarPerfil("adu");$("idadeUn").value="a";
    sai.tioSemIdade=!la("Tiopental",70).length;
    sai.acima=[];
    for(let w=30;w<=300;w+=0.5){
      $("peso").value=String(w);
      for(const [n,c,k,max,idade] of [["Tiopental",25,3,1000,59],["Tiopental",25,2,1000,60],["Neostigmina",.5,.04,5,50]]){
        $("idade").value=String(idade);
        const ls=la(n,w),d=Math.min(k*w,max),v=ls[0]?.match(/\(([\d.,]+) ML /);
        if(ls.length!==1||!v||dose(ls[0])!==+d.toFixed(4)||Math.abs(num(v[1])*c-d)>1e-6)sai.acima.push([n,w,d,ls]);
      }
      for(const n of ["Pralidoxima","Azul de metileno"])if(la(n,w).length)sai.acima.push([n,w]);
      const cp="Complexo protrombínico";
      delete ccpOp.faixa;
      if(la(cp,w).length)sai.acima.push([cp,w,"sem INR"]);
      for(const k of [25,35,50]){
        ccpOp.faixa=String(k);ccpOp.paciente=idPacienteRenal();
        const ls=la(cp,w),d=k*Math.min(100,w),v=d/25,r=Math.min(210,3*w);
        const t=ls[0]?.match(/APROXIMADAMENTE ([\d.,]+) ML SE 25 UNIDADES INTERNACIONAIS\/ML.*PELO MENOS (\d+) MIN, ATÉ ([\d.,]+) UNIDADES INTERNACIONAIS\/MIN E 8 ML\/MIN/);
        if(ls.length!==1||!t||dose(ls[0])!==d||Math.abs(num(t[1])-v)>1e-6||+t[2]!==Math.ceil(Math.max(d/r,v/8))||num(t[3])!==r)sai.acima.push([cp,k,w,ls]);
      }
    }
    // Conferência de dose e volume por via para cada extremo de faixa.
    limparPaciente();trocarModo("ped");selecionarPerfil("ped");
    const REGRA = {
      "Fentanil":i=>[.5,2,50,0,[10]],
      "Midazolam — sedação":(i,w)=>i<72?[.05,.1,6,0,[1,5]]:i<156?[.025,.05,10,0,[1,5]]:[2/w,2.5/w,2.5,0,[1,5]],
      "Etomidato":i=>[.3,.3,Infinity,0,[2]],
      "Rocurônio":i=>[1,1.2,Infinity,0,[10]],
      "Atropina":i=>[.02,.02,.5,.1,[.25,.5]],
      "Amiodarona — PCR":i=>[5,5,300,0,[50]],
      "Naloxona":i=>[.1,.1,2,0,[.4]],
      "Flumazenil":i=>[.01,.01,.2,0,[.1]],
      "Gluconato de cálcio 10%":i=>[68,68,3000,0,[100]],
      "Bicarbonato de sódio 8,4%":i=>[1,1,100,0,[1]],
      "Furosemida":i=>[1,1,20,0,[10]],
      "Carvão ativado":i=>[1,1,50,0,[null]],
      "Metilprednisolona":i=>[1,1,60,0,[10,10]],
      "Succinilcolina":i=>[i<12?2:1,i<12?2:1,Infinity,0,[10,50]]
    };
    const idadeMin={"Fentanil":6,"Midazolam — sedação":6,"Flumazenil":13};
    sai.pedAcima=[];
    const erro=(n,k,w,i,t)=>{if(sai.pedAcima.length<60)sai.pedAcima.push(n+" ap"+k+" "+w+" kg "+i+" m "+t)};
    const validar=(n,k,w,i,l,d,c)=>{
      const v=vol(l);
      if(!(Math.abs(dose(l)-d)<1e-6))erro(n,k,w,i,"esperado "+d+" "+l);
      if(c!==null&&(!v||v[1]!==c||Math.abs(v[0]-d/c)>.000051))erro(n,k,w,i,"volume "+l);
    };
    for(let w=3;w<=150;w+=.5)for (const i of [1,2,3,5,6,11,12,13,23,24,35,36,71,72,143,144,150,155,156,200]){
      for(const [n,fn] of Object.entries(REGRA)){
        const [a,b,max,min,conc]=fn(i,w);
        conc.forEach((c,k)=>{
          const ls=lp(n,k,w,i),vias=ped(n).via.split(" / ").length;
          if(i<idadeMin[n]||n==="Midazolam — sedação"&&k===1&&w<15){
            if(ls.length)erro(n,k,w,i,"abaixo do limite");return;
          }
          const ds=[...new Set([a,b].map(x=>+Math.max(min,Math.min(w*x,max)).toFixed(6)))];
          if(ls.length!==vias*ds.length)erro(n,k,w,i,ls.length+" em vez de "+vias*ds.length);
          ls.forEach((l,j)=>{
            validar(n,k,w,i,l,ds[j%ds.length],c);
            if(n==="Amiodarona — PCR"&&num(l.match(/REPETIÇÕES DE ([\d.,]+) MG/)?.[1]||"x")!==Math.min(150,5*w))erro(n,k,w,i,"repetição");
            if(n==="Bicarbonato de sódio 8,4%"&&((i<24)!==/ADICIONAR .* ÁGUA .*4,2%/.test(l)||!/TRICÍCLICO/.test(l)))erro(n,k,w,i,"bicarbonato");
          });
        });
      }
      const limiteIM=i<36?1:i<144?1.5:2;
      for(const k of [0,1]) {
        const c=lp("Cetamina",k,w,i);
        const ds=i<3?[]:[...(k?[1,1.5]:[.5,1]),...(k?[4]:[2,2.5]).filter(x=>w*x<=limiteIM*50)];
        if(c.length!==ds.length)erro("Cetamina",k,w,i,"vias");
        c.forEach((l,j)=>{
          validar("Cetamina",k,w,i,l,w*ds[j],j<2?10:50);
          if(!(j<2?/ IV,/:/ IM,/).test(l))erro("Cetamina",k,w,i,l);
        });
        const a=lp("Adenosina",k,w,i),d=Math.min(k?12:6,w*(k?.2:.1));
        if(a.length!==2)erro("Adenosina",k,w,i,"vias");
        a.forEach(l=>{validar("Adenosina",k,w,i,l,d,d<.6?1:3);if(!/FLUSH IMEDIATO/.test(l))erro("Adenosina",k,w,i,l);});
      }
      const dex="Dexametasona — crise de asma",cp=lp(dex,0,w,i),im=lp(dex,1,w,i),hi=Math.min(.6*w,12),lo=Math.min(.3*w,12);
      if(cp.length>1||cp.some(l=>!/ VO,/.test(l)||dose(l)%4||dose(l)>hi+1e-8||dose(l)<lo-1e-8))erro(dex,0,w,i,cp);
      if(im.length!==(hi<=4*limiteIM?1:0))erro(dex,1,w,i,im);
      im.forEach(l=>validar(dex,1,w,i,l,hi,4));
    }
    sai.midTeto=[[150,150],[70,60],[60,60],[70,170]].map(([w,i])=>lp("Midazolam — sedação",0,w,i).map(dose));
















































































    /* Sem peso não há linha; sem idade, só os itens cuja dose não depende dela */
    sai.semPesoPed = PED.filter(n => lp(n, 0, null, 48).length);
    sai.semIdade = PED.filter(n => !lp(n, 0, 15, null).length).join(", ");
    /* Linha da via IM/IO não pode trazer instrução de outra via */
    sai.viaTrocada = [];
    PED.forEach(n => { const m0 = ped(n); for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) lp(n, k, 15, 48).forEach(l => { if (/ (IM|IO|VO|SNG), .*\bIV\b/.test(l.replace("SOMENTE SE IV NÃO FOR POSSÍVEL","")) || / IV, IV\b/.test(l)) sai.viaTrocada.push(l); }); });
    /* Cartões sem campo vazio, com e sem idade */
    sai.ruins = [];
    PED.forEach(n => { const m0 = ped(n); for (let k = 0; k < (m0.aps ? m0.aps.length : 1); k++) {
      [3, 4, 8.5, 14, 22, 35, 60, 150].forEach(w => [null, 1, 2, 8, 30, 100, 160].forEach(i => {
        apSel[n] = k; const c = JSON.stringify(calcular(efetivo(m0), w, i).linhas) + JSON.stringify(linhasPSped(efetivo(m0), w, i));
        if (/null|undefined|NaN|Infinity/.test(c)) sai.ruins.push(n + " ap" + k + " " + w + " kg " + i + " m: " + c);
      })); apSel[n] = 0; } });
    /* Receita de adulto: os cardiovasculares orais saem na receita comum */
    limparPaciente();trocarModo("adu");selecionarPerfil("adu");
    const SEL = ["A:Atenolol", "A:Varfarina", "A:Atorvastatina"];
    SEL.forEach(k => { selecionados[k] = true;opSel[k]=0; });
    sai.partes = partesReceita(70, 504).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE3);
  await page.evaluate(()=>{enxugarNumeros=window.enxugarOriginal;});
  checa("lote 3: os 25 itens de adulto e os 17 de Pediatria existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 3: sem nome comercial só os vendidos como genérico ou solução hospitalar e os dois sem produto registrado (nimodipino, pralidoxima)", r.semMarca === "Nimodipino; Pralidoxima; Azul de metileno; Digoxina; ped: Gluconato de cálcio 10%; ped: Bicarbonato de sódio 8,4%; ped: Carvão ativado", r.semMarca);
  checa("lote 3: sem receita domiciliar para injetáveis. Os dois antídotos permanecem como referência", r.semLinha.slice().sort().join()==="Azul de metileno,Pralidoxima" && r.injComRx.length === 0, r.semLinha.concat(r.injComRx).join(", "));
  checa("lote 3: cardiovasculares orais têm receita em todas as apresentações, nenhuma de controle especial", r.semRx.length === 0 && r.ctrl.length === 0, r.semRx.concat(r.ctrl).join(", "));
  checa("lote 3: itens de emergência nas classes de emergência e os demais fora delas (Cardiovascular oral)", r.emergFora.length === 0 && r.catsAlta === "Cardiovascular oral", r.emergFora.join(", ") + " / " + r.catsAlta);
  checa("lote 3 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 3, Pediatria: classe nova de sedação e intubação, antes da Emergência (a de infusão contínua veio no lote 9 e a de neurologia no lote 10)", r.catsPed === "Analgésicos | Antibióticos VO | Antibióticos IV/IM | Anti-histamínicos | Antieméticos | Corticoides | Inalatórios | Respiratório | Sedação e intubação | Emergência | Infusão contínua | Hidratação | Outros | Neurologia | Olhos, ouvidos e pele" && r.iot === "Fentanil, Cetamina, Midazolam — sedação, Etomidato, Rocurônio, Succinilcolina", r.catsPed + " / " + r.iot);
  checa("lote 3, Pediatria: os 17 itens são de uso na unidade e não têm receita", r.pedSemUnid.length === 0, r.pedSemUnid.join(", "));
  checa("tiopental só gera linha após conhecer a idade",r.tioSemIdade);
  checa("lote 3, adulto: linha por kg não aparece sem peso e o item pede o peso", r.semPeso.length === 0, r.semPeso.join(", "));
  checa("lote 3, adulto de 30 a 300 kg, tiopental por idade, neostigmina, bloqueios dos antídotos e complexo por INR, dose, volume e tempo mínimo", !r.acima.length,JSON.stringify(r.acima.slice(0,3)));
  checa("lote 3, Pediatria, 3 a 150 kg: linhas de conduta dentro da dose por kg, do teto e da idade mínima, com o volume da concentração escolhida", r.pedAcima.length === 0, r.pedAcima.length + ": " + r.pedAcima.slice(0, 4).join(" | "));
  checa("midazolam para sedação, faixa pediátrica limitada a 6 mg antes dos 6 anos e dose inicial fixa do adolescente",JSON.stringify(r.midTeto)==="[[3.75,7.5],[3.5,6],[3,6],[2,2.5]]",JSON.stringify(r.midTeto));
  checa("lote 3, Pediatria: sem peso não há linha; sem idade só fica sem linha o que depende dela ou exige confirmação", r.semPesoPed.length === 0 && r.semIdade === "Fentanil, Cetamina, Midazolam — sedação, Succinilcolina, Flumazenil, Bicarbonato de sódio 8,4%, Metilprednisolona", r.semPesoPed.join(", ") + " / " + r.semIdade);
  checa("lote 3, Pediatria: linha de via IM, IO ou oral não traz instrução de via IV", r.viaTrocada.length === 0, r.viaTrocada.slice(0, 3).join(" | "));
  checa("lote 3, Pediatria: cartão e conduta sem campo vazio, com e sem idade", r.ruins.length === 0, r.ruins.slice(0, 3).join(" | "));
  checa("lote 3, receita de adulto: cardiovasculares orais em uma parte só, de uso oral", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Atenolol[\s\S]*2\) Atorvastatina[\s\S]*3\) Varfarina/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela: Pediatria */
  await page.evaluate(()=>limparPaciente());
  await page.click("#modoPed");
  await page.fill("#peso", "15"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "4");
  await page.fill("#busca", "fentanil"); await page.waitForTimeout(250);
  let c = await item(page, /^Fentanil/);
  checa("fentanil pediátrico na tela: nome comercial, linha em mcg, botão de conduta e nenhuma receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Fentanest (confira forma e concentração)." && /FENTANIL 7,5 MCG \(0,75 ML DA SOLUÇÃO DILUÍDA A 10 MCG\/ML.* IV/.test(await c.locator(".pslinha").first().innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1 && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("fentanil pediátrico: a linha entra na conduta da Ficha", /FENTANIL 7,5 MCG \(0,75 ML DA SOLUÇÃO DILUÍDA A 10 MCG\/ML.* IV/.test(await page.evaluate(() => ficha.cd)), await page.evaluate(() => ficha.cd));
  await page.fill("#busca", ""); await page.waitForTimeout(150);
  await page.locator("#chips .chip", { hasText: "Sedação e intubação" }).click(); await page.waitForTimeout(250);
  const nomes = await page.locator("#rol .it .nm").allInnerTexts();
  checa("classe Sedação e intubação na tela da Pediatria: os seis itens na lista", nomes.join(", ") === "Fentanil, Cetamina, Midazolam — sedação, Etomidato, Rocurônio, Succinilcolina", nomes.join(" | "));
  /* Na tela: adulto */
  await page.click("#novoPac"); await page.click("#novoAdu");
  await page.click("#modoAdu");
  await page.evaluate(()=>{selecionarPerfil("adu");editarPerfil();}); await page.fill("#anosCaso","38");
  await page.fill("#peso", "70");
  await page.fill("#busca", "metaraminol"); await page.waitForTimeout(250);
  c = await item(page, /^Metaraminol/);
  checa("metaraminol na tela: nome comercial, linha com a diluição e botão de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Aramin (confira forma e concentração)." && /METARAMINOL 0,5 MG \(1 ML DA SOLUÇÃO DE 0,5 MG\/ML/.test(await c.locator(".pslinha").first().innerText()) && (await c.locator(".bloco button", { hasText: "+ Conduta" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await page.fill("#busca", "atenolol"); await page.waitForTimeout(250);
  c = await item(page, /^Atenolol/);
  checa("atenolol na tela: nome comercial e botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Angipress (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await c.locator('.opcoesRx input[value="0"]').check();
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
    sai.atm = L.ALTA.map(n => rxs(n).map((x, k) => x?.ctrl ? n + (rxs(n).length > 1 ? "|" + k : "") + "=" + x.ctrl : "").filter(Boolean).join(";")).filter(Boolean).join("; ");
    /* Via de uso de cada receita, por classe */
    const USO = { "Respiratório (alta)": "INALATÓRIO", "Olhos": "OFTÁLMICO", "Urinário e ginecológico": "VAGINAL", "Pele e tópicos": "TÓPICO", "Procedimentos e profilaxias": "TÓPICO" };
    sai.usoErrado = L.ALTA.filter(n => { const m0 = adu(n), esp = n === "Triancinolona em orabase" ? "TÓPICO" : m0.cat === "Nariz e garganta" ? "NASAL" : USO[m0.cat]; return !rxs(n).filter(Boolean).every((x, k) => (x.uso || "ORAL") === (n === "Benzidamina" ? (k === 0 ? "ORAL" : "TÓPICO") : esp)); });
    sai.emergFora = L.ALTA.filter(n => ehEmerg(adu(n).cat));
    sai.cats = L.ALTA.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.nCats = ADULTO.map(m => m.cat).filter((c, k, a) => a.indexOf(c) === k).length;
    /* Nenhum item do lote depende do peso; só o creme anestésico tem linha de conduta além do fenoterol */
    sai.pedePeso = todos.filter(n => precisaPeso(adu(n)));
    sai.comLinha = L.ALTA.filter(n => temPS(adu(n))).join(", ");
    sai.vazios = todos.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && (m0.fx?.length||m0.aps?.every(a=>a.fx?.length))); });
    /* Texto de receita não pode contradizer a faixa de dose do próprio item. Vale mesmo quando a fotografia é regravada junto com o erro:
       - as vezes por dia da receita estão entre as que a faixa admite ("12/12 h", "2 a 3 vezes ao dia", "a cada 4–6 h", "à noite");
       - a quantidade por vez (jatos, inalações, acionamentos, gotas, pastilhas, aplicadores) está entre as que a faixa cita;
       - a duração da receita não passa da maior duração que a faixa cita;
       - o rótulo da opção anuncia a mesma frequência e a mesma duração do texto. */
    const norm = t => t.replace(/(\d+)–(\d+)(?:×\/dia| aplicações ao dia)/g,"$1 a $2 vezes ao dia").replace(/(\d+)×\/dia/g,"$1 vezes ao dia").replace(/1 inalação ao dia/g,"1 inalação 1 vez ao dia").replace(/máximo (\d+) /gi,"máx. $1 ").replace(/(\d+) em \1 horas/g, "$1/$1 h"), dias = (q, u) => q * (/semana/.test(u) ? 7 : 1);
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
    L.ALTA.forEach(n => rxs(n).forEach((x,k) => {
      if(!x)return;
      const fx = norm(efetivo(adu(n),k).fx.map(v=>v.join(": ")).join(" ; ")), adm = admite(fx), mxF = maxDias(fx), qF = qtds(fx);
      x.opc.forEach(o => { sai.nOpc++; const t = norm(o[1]), fr = porDia(t), d = /por (?:até )?(\d+) (dias|semanas?)/.exec(t), q = qtd1(t);
        const rot = o[0].replace(/(\d+)[x×]\/dia/g, "$1 vezes ao dia").replace(/1 vezes/, "1 vez"), frR = /(\d+)\/\1 h|vez(?:es)? ao dia/.test(rot) ? porDia(rot) : null, dR = /(\d+) (dias|semanas?)/.exec(o[0]);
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
      }); }));
    /* Toda concentração do nome da receita (o que vem antes do travessão) aparece na apresentação que o cartão mostra; "1%" vale por "10 mg/g". */
    const nums = t => { const s = {}; let m; const re = /(\d+(?:\.\d{3})*(?:,\d+)?)(%?)/g; while ((m = re.exec(t))) { s[m[1]] = 1; if (m[2]) s[String(Math.round(parseFloat(m[1].replace(",", ".")) * 10000) / 1000).replace(".", ",")] = 1; } return s; };
    sai.concFora = [];
    L.ALTA.forEach(n => { const m0 = adu(n); (m0.aps || [m0]).forEach(a => { const ap = m0.aps ? a.rot : m0.apres, na = nums(ap);
      if (a.rx) Object.keys(nums(a.rx.nome.split(" — ")[0])).forEach(v => { if (!na[v]) sai.concFora.push(n + ": «" + v + "» de «" + a.rx.nome.slice(0, 60) + "» não está em «" + ap.slice(0, 60) + "»"); }); }); });
    /* A fotografia lê campos fixos do item. Um campo a mais (idade ou peso mínimos, que viram aviso no cartão) ou posto dentro de uma
       apresentação (faixa, cuidados, via ou aviso próprios, que no cartão substituem os do item) passaria sem ser visto. */
    const OK_ITEM = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "tags", "obs", "aps", "rx", "ps", "chave", "escolhaRx"], OK_AP = ["rot", "rx", "obsAp", "fx"], OK_RX = ["nome", "uso", "ctrl", "opc"];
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
    SEL.forEach(k => { selecionados[k] = true; opSel[k]=0; });
    sai.partes = partesReceita(70, 480).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, LOTE4);
  checa("lote 4: os 28 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 4: todos os itens têm nome comercial", r.semMarca === "", r.semMarca);
  checa("lote 4, fenoterol na emergência somente para referência",r.fenoterol===" // rx: false // emerg: true",r.fenoterol);
  checa("lote 4: entre os 27 itens de alta, corticoide com antibiótico ocular fica sem receita", r.semRx.join()==="Tobramicina + dexametasona colírio", r.semRx.join(", "));
  checa("lote 4: receita de antimicrobiano só nos quatro que têm antibiótico (gentamicina, cloranfenicol, ácido fusídico, moxifloxacino)", r.atm === "Betametasona + gentamicina + tolnaftato + clioquinol=atm; Colagenase|2=atm; Ácido fusídico + betametasona=atm; Moxifloxacino colírio=atm", r.atm);
  checa("lote 4: cada receita sai na via de uso da sua classe (inalatório, nasal, oftálmico, vaginal, tópico; benzidamina: pastilha oral, colutório e spray tópicos)", r.usoErrado.length === 0, r.usoErrado.join(", "));
  checa("lote 4: itens de alta fora das classes de emergência, nas seis classes previstas", r.emergFora.length === 0 && r.cats === "Respiratório (alta) | Nariz e garganta | Pele e tópicos | Procedimentos e profilaxias | Urinário e ginecológico | Olhos", r.emergFora.join(", ") + " / " + r.cats);
  checa("lote 4 não cria classe nova no adulto (seguem 28)", r.nCats === 28, String(r.nCats));
  checa("lote 4: nenhum item pede peso; só o creme anestésico tem linha de conduta", r.pedePeso.length === 0 && r.comLinha === "Lidocaína + prilocaína", r.pedePeso.join(", ") + " / " + r.comLinha);
  checa("lote 4: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 4: frequência, quantidade por vez e duração de cada opção de receita cabem na faixa de dose do item, e o rótulo da opção diz o mesmo que o texto", r.incoerentes.length === 0 && r.nOpc === 59 && r.nQtd === 29, r.nOpc + " opções, " + r.nQtd + " com quantidade; " + r.incoerentes.join(" || "));
  checa("lote 4: as concentrações do nome de cada receita são as da apresentação mostrada no cartão", r.concFora.length === 0, r.concFora.join(" || "));
  checa("lote 4: nenhum campo fora dos que a fotografia confere, nem campo do item posto dentro de uma apresentação", r.camposFora.length === 0, r.camposFora.join("; "));
  checa("lote 4: os itens de alta ficam juntos e na ordem revisada, e o adulto tem 359 itens (340 até o lote 6, mais 14 do lote 7, 4 do lote 8 e a clomipramina; item novo entra na lista do seu lote e na fotografia)", r.foraDeOrdem.length === 0 && r.nAdulto === 359, r.foraDeOrdem.join(", ") + " / " + r.nAdulto + " itens");
  checa("lote 4: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 4: nome comercial de duas palavras digitado inteiro na busca acha o item, e só ele", r.buscaMarca === "neo mistatin = Nistatina vaginal | verutex b = Ácido fusídico + betametasona | omcilon-a orabase = Triancinolona em orabase | relvar ellipta = Fluticasona + vilanterol", r.buscaMarca);
  checa("lote 4: a frase de marca só casa no início de palavra da marca, com 4 letras ou mais, e não no texto do item", r.buscaNao === "erutex b =  | n o =  | pomada 0 =  | b acha Fenoterol: false", r.buscaNao);
  checa("lote 4, receita: uma parte só, com oral, inalatório, nasal, oftálmico, tópico e vaginal nessa ordem e numeração seguida", r.partes.length === 1 && /^Receita :: USO ORAL\n\n1\) Cloridrato de benzidamina 3 mg, pastilha[\s\S]*\n\n\nUSO INALATÓRIO\n\n2\) Brometo de tiotrópio[\s\S]*\n\n\nUSO NASAL\n\n3\) Furoato de fluticasona 27,5 mcg[\s\S]*\n\n\nUSO OFTÁLMICO\n\n4\) Cloridrato de moxifloxacino[\s\S]*\n\n\nUSO TÓPICO\n\n5\) Colagenase 0,6 unidade\/g \+ cloranfenicol[\s\S]*\n\n\nUSO VAGINAL\n\n6\) Nitrato de fenticonazol 600 mg, óvulo vaginal[^\n]*\n   Introduzir 1 óvulo por via vaginal à noite, ao deitar, em dose única\.$/.test(r.partes[0]), JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "seretide"); await page.waitForTimeout(250);
  let c = await item(page, /^Salmeterol \+ fluticasona/);
  checa("salmeterol + fluticasona na tela: achado pela marca, com nome comercial e botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Seretide, Combiwave (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1, (await c.innerText()).slice(0, 400));
  await c.locator('input.conferirRx').check();
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  let rx = await page.inputValue("#rxTexto");
  checa("salmeterol + fluticasona: a receita sai como uso inalatório, com a primeira apresentação (25 + 125 mcg)", /^USO INALATÓRIO\n\n1\) Salmeterol \(como xinafoato\) 25 mcg \+ propionato de fluticasona 125 mcg por dose[^\n]*\n   Aplicar 2 jatos, de preferência com espaçador, de 12 em 12 horas/.test(rx), JSON.stringify(rx));
  await page.fill("#busca", "fenoterol"); await page.waitForTimeout(250);
  c = await item(page, /^Fenoterol/);
  checa("Berotec sem conduta ou receita automática de asma",/Berotec/.test(await c.innerText()) && /GINA não recomenda/.test(await c.innerText()) && !await c.locator(".bloco button:enabled").count());
  await page.fill("#busca", "tobradex"); await page.waitForTimeout(250);
  c = await item(page, /^Tobramicina \+ dexametasona colírio/);
  checa("tobramicina + dexametasona na tela: aviso de corticoide ocular e nomes comerciais", /Não iniciar em olho vermelho sem diagnóstico/.test(await c.innerText()) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Tobradex, Tobracort (confira forma e concentração).", (await c.innerText()).slice(0, 400));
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
/* 107 casos de regressão. Conferência independente dos critérios de dose e faixa abaixo. */
const LOTE5_EXATO = [
  ["Cetoprofeno gotas",0,7.4,24,"Dose: 7 gotas (7 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 7 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,10.5,24,"Dose: 10 gotas (10 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 10 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,18,60,"Dose: 18 gotas (18 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 18 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,30,83,"Dose: 30 gotas (30 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 30 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,22,84,"Dose: 25 gotas (25 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 25 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,40,143,"Dose: 25 gotas (25 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 25 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Cetoprofeno gotas",0,40,144,"Indicação: De 12 a 17 anos, as bulas das gotas não especificam a dose. Individualize com o protocolo do serviço, sem aplicar a dose adulta automaticamente.","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","[De 12 a 17 anos, as bulas das gotas não especificam a dose. Individualize com o protocolo do serviço, sem aplicar a dose adulta automaticamente]"],
  ["Cetoprofeno gotas",0,45,150,"Indicação: De 12 a 17 anos, as bulas das gotas não especificam a dose. Individualize com o protocolo do serviço, sem aplicar a dose adulta automaticamente.","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","[De 12 a 17 anos, as bulas das gotas não especificam a dose. Individualize com o protocolo do serviço, sem aplicar a dose adulta automaticamente]"],
  ["Cetoprofeno gotas",0,18,null,"Idade: Informe a idade para calcular.","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","[informe a idade para conferir o esquema]"],
  ["Cetoprofeno gotas",0,14,36,"Dose: 14 gotas (14 mg) da solução de 20 mg/mL, diluídas em água | Frequência: 6/6 a 8/8 h. No modelo, 8/8 h se necessário","Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota","Dar 14 gotas diluídas em um pouco de água filtrada por via oral de 8 em 8 horas se necessário, no máximo 3 tomadas em 24 horas. Não associar outro anti-inflamatório. Reavaliar se os sintomas persistirem ou piorarem."],
  ["Mometasona spray nasal",0,40,143.9,"Dose: 1 jato de 50 mcg em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fexofenadina",0,11,23.9,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Para urticária, dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,9,6,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Para urticária, dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,11,23,"Dose (nesta idade, só urticária): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Para urticária, dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,11,24,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10,30,"Dose (até 10,5 kg, somente urticária e rever idade/peso): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Para urticária, dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10.5,30,"Dose (até 10,5 kg, somente urticária e rever idade/peso): 15 mg (2,5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Para urticária, dar 2,5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,10.6,30,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,30,143,"Dose: 30 mg (5 mL) | Frequência: 12/12 h","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Dar 5 mL por via oral de 12 em 12 horas por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio. Agitar o frasco antes de usar."],
  ["Fexofenadina",0,30,144,"Indicação: Fora da idade deste esquema. Conferir a alternativa em Observações.","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fexofenadina",0,20,null,"Idade: Informe a idade para calcular.","Cloridrato de fexofenadina 6 mg/mL, suspensão oral","[informe a idade para conferir o esquema]"],
  ["Fexofenadina",1,40,144,"Dose: 1 comprimido (120 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 120 mg, comprimido","Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio."],
  ["Fexofenadina",1,20,null,"Idade: Informe a idade para calcular.","Cloridrato de fexofenadina 120 mg, comprimido","[informe a idade para conferir o esquema]"],
  ["Fexofenadina",2,40,144,"Dose: 1 comprimido (180 mg) | Frequência: 1x/dia","Cloridrato de fexofenadina 180 mg, comprimido","Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias. Usar com água, sem suco de frutas. Separar por 2 horas de antiácidos com alumínio ou magnésio."],
  ["Fexofenadina",2,20,null,"Idade: Informe a idade para calcular.","Cloridrato de fexofenadina 180 mg, comprimido","[informe a idade para conferir o esquema]"],
  ["Beclometasona spray — manutenção",0,20,72,"Dose: 2 jatos de 50 mcg com espaçador (100 mcg) | Frequência: 12/12 h, manutenção | Total diário: 200 mcg | Bula pediátrica: Dose inicial de 2 jatos de 12/12 h. Até 8 jatos ao dia (400 mcg), divididos em 2–4 tomadas","Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos (100 mcg) do spray de 50 mcg por jato, um de cada vez, com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não serve para alívio da crise. Uso contínuo até a reavaliação."],
  ["Beclometasona spray — manutenção",0,20,null,"Idade: Informe a idade para calcular.","Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Fluticasona spray — manutenção",0,10,12,"Dose: 2 jatos de 50 mcg (100 mcg) com espaçador e máscara | Frequência: 12/12 h, manutenção | Total diário: 200 mcg","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, um de cada vez com espaçador e máscara de 12 em 12 horas, todos os dias. Enxaguar a boca após usar. Não usar para alívio da crise. Manter até a reavaliação."],
  ["Fluticasona spray — manutenção",0,15,47,"Dose: 2 jatos de 50 mcg (100 mcg) com espaçador e máscara | Frequência: 12/12 h, manutenção | Total diário: 200 mcg","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, um de cada vez com espaçador e máscara de 12 em 12 horas, todos os dias. Enxaguar a boca após usar. Não usar para alívio da crise. Manter até a reavaliação."],
  ["Fluticasona spray — manutenção",0,15,48,"Dose: 2 jatos de 50 mcg (100 mcg) com espaçador e máscara | Frequência: 12/12 h, manutenção | Total diário: 200 mcg","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, um de cada vez com espaçador e máscara de 12 em 12 horas, todos os dias. Enxaguar a boca após usar. Não usar para alívio da crise. Manter até a reavaliação."],
  ["Fluticasona spray — manutenção",0,60,203,"Dose: 1 jato de 50 mcg com espaçador | Frequência: 12/12 h, manutenção | Total diário: 100 mcg","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 1 jato com espaçador de 12 em 12 horas, todos os dias. Enxaguar a boca após usar. Não usar para alívio da crise. Manter até a reavaliação."],
  ["Fluticasona spray — manutenção",0,60,204,"Dose: 2 jatos de 50 mcg (100 mcg) com espaçador | Frequência: 12/12 h, manutenção | Total diário: 200 mcg","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","Aplicar 2 jatos, um de cada vez com espaçador de 12 em 12 horas, todos os dias. Enxaguar a boca após usar. Não usar para alívio da crise. Manter até a reavaliação."],
  ["Fluticasona spray — manutenção",0,20,null,"Idade: Informe a idade para calcular.","Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Salmeterol + fluticasona",0,15,48,"Dose: 2 jatos do spray de 25 + 50 mcg com espaçador (total de 50 + 100 mcg) | Frequência: 12/12 h","Salmeterol (como xinafoato) 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","Aplicar 2 jatos, um de cada vez com espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",0,20,null,"Idade: Informe a idade para calcular.","Salmeterol (como xinafoato) 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Salmeterol + fluticasona",1,15,48,"Dose: 1 inalação do Diskus 50 + 100 mcg, sem espaçador | Frequência: 12/12 h","Salmeterol (como xinafoato) 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador","Fazer 1 inalação pelo Diskus, sem espaçador, de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não usar para alívio da crise. Uso contínuo até a reavaliação."],
  ["Salmeterol + fluticasona",1,20,null,"Idade: Informe a idade para calcular.","Salmeterol (como xinafoato) 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador","[informe a idade para conferir o esquema]"],
  ["Formoterol + budesonida 6 + 100 mcg",0,15,48,"Apresentação: Aos 4 anos completos, confirmar com especialista o enquadramento na bula e a técnica antes de prescrever.","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador multidose Turbuhaler","[Aos 4 anos completos, confirmar com especialista o enquadramento na bula e a técnica antes de prescrever.]"],
  ["Formoterol + budesonida 6 + 100 mcg",0,40,143,"Dose: 1 inalação de 6 + 100 mcg pelo Turbuhaler | Frequência: 12/12 h em dose fixa, com plano de resgate separado | Dose fixa de bula: 1–2 inalações de 12/12 h. Máximo de 4 ao dia | Outro esquema · só com plano específico: Manutenção e alívio de bula, 1 inalação ao dia e 1 se sintomas. Se persistirem após alguns minutos, mais 1. Não passar de 4 na mesma ocasião. Mais de 4 no dia requer revisão. Teto temporário de 8 em 24 h somando tudo | GINA 2026 · 6–11 anos: Etapa 3, 1 vez/dia mais alívio. Etapa 4, 1 de 12/12 h mais alívio. A GINA também descreve uso só sob demanda nas etapas 1–2, diferente da bula local. Sem automatizar esses esquemas","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador multidose Turbuhaler","Fazer 1 inalação pelo Turbuhaler 6/100 de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não fazer doses extras neste esquema. Usar o medicamento de alívio do plano escrito. Se houver piora ou resposta insuficiente, procurar urgência. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,40,144,"Dose: 1 inalação de 6 + 100 mcg pelo Turbuhaler | Frequência: 12/12 h em dose fixa, com plano de resgate separado | Dose fixa de bula: 1–2 inalações 1 ou 2 vezes ao dia | A partir de 12 anos: Para alívio com formoterol e budesonida, a GINA e o PCDT usam 6/200, não o 6/100 deste cartão. A bula local descreve também manutenção e resgate com 6/100. Não transferir o plano entre concentrações","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador multidose Turbuhaler","Fazer 1 inalação pelo Turbuhaler 6/100 de 12 em 12 horas, todos os dias, mesmo sem sintomas. Enxaguar a boca após o uso. Não fazer doses extras neste esquema. Usar o medicamento de alívio do plano escrito. Se houver piora ou resposta insuficiente, procurar urgência. Uso contínuo até a reavaliação."],
  ["Formoterol + budesonida 6 + 100 mcg",0,20,null,"Idade: Informe a idade para calcular.","Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador multidose Turbuhaler","[informe a idade para conferir o esquema]"],
  ["Montelucaste",0,7,5,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 4 mg, granulado (sachê)","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",0,8,6,"Dose: 1 sachê (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, granulado (sachê)","Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite, direto na boca ou misturado a uma colher de alimento pastoso frio ou em temperatura ambiente. Dar em até 15 minutos após abrir o sachê. Descartar sobras. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",0,20,71,"Dose: 1 sachê (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, granulado (sachê)","Dar o conteúdo de 1 sachê por via oral 1 vez ao dia, à noite, direto na boca ou misturado a uma colher de alimento pastoso frio ou em temperatura ambiente. Dar em até 15 minutos após abrir o sachê. Descartar sobras. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",0,20,72,"Indicação: Fora da idade deste esquema. Conferir a alternativa em Observações.","Montelucaste de sódio 4 mg, granulado (sachê)","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",0,20,null,"Idade: Informe a idade para calcular.","Montelucaste de sódio 4 mg, granulado (sachê)","[informe a idade para conferir o esquema]"],
  ["Montelucaste",1,7,5,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",1,8,6,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",1,11,23,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",1,12,24,"Dose: 1 comprimido mastigável (4 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 4 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",1,20,72,"Indicação: Fora da idade deste esquema. Conferir a alternativa em Observações.","Montelucaste de sódio 4 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",1,20,null,"Idade: Informe a idade para calcular.","Montelucaste de sódio 4 mg, comprimido mastigável","[informe a idade para conferir o esquema]"],
  ["Montelucaste",2,11,23,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",2,12,24,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",2,20,71,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",2,20,72,"Dose: 1 comprimido mastigável (5 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 5 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",2,50,179,"Dose: 1 comprimido mastigável (5 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 5 mg, comprimido mastigável","Dar 1 comprimido para mastigar, por via oral, 1 vez ao dia, à noite. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",2,50,180,"Indicação: Fora da idade deste esquema. Conferir a alternativa em Observações.","Montelucaste de sódio 5 mg, comprimido mastigável","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",2,20,null,"Idade: Informe a idade para calcular.","Montelucaste de sódio 5 mg, comprimido mastigável","[informe a idade para conferir o esquema]"],
  ["Montelucaste",3,50,179,"Apresentação: Fora da faixa deste esquema.","Montelucaste de sódio 10 mg, comprimido revestido","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Montelucaste",3,50,180,"Dose: 1 comprimido (10 mg) | Frequência: 1x/dia, à noite","Montelucaste de sódio 10 mg, comprimido revestido","Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."],
  ["Montelucaste",3,20,null,"Idade: Informe a idade para calcular.","Montelucaste de sódio 10 mg, comprimido revestido","[informe a idade para conferir o esquema]"],
  ["Ambroxol",0,5,6,"Apresentação: Antes de 2 anos, a bula exige prescrição médica e há diferença entre dose por idade e por peso. Ver observações. Sem cálculo automático.","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","[Antes de 2 anos, a bula exige prescrição médica e há diferença entre dose por idade e por peso. Ver observações. Sem cálculo automático.]"],
  ["Ambroxol",0,10,23,"Apresentação: Antes de 2 anos, a bula exige prescrição médica e há diferença entre dose por idade e por peso. Ver observações. Sem cálculo automático.","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","[Antes de 2 anos, a bula exige prescrição médica e há diferença entre dose por idade e por peso. Ver observações. Sem cálculo automático.]"],
  ["Ambroxol",0,10,24,"Dose: 7,5 mg (2,5 mL do xarope de 3 mg/mL) | Frequência: 8/8 h","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL do xarope de 3 mg/mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,20,71,"Dose: 7,5 mg (2,5 mL do xarope de 3 mg/mL) | Frequência: 8/8 h","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 2,5 mL do xarope de 3 mg/mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,20,72,"Dose: 15 mg (5 mL do xarope de 3 mg/mL) | Frequência: 8/8 h","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 5 mL do xarope de 3 mg/mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,45,155,"Dose: 15 mg (5 mL do xarope de 3 mg/mL) | Frequência: 8/8 h","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Dar 5 mL do xarope de 3 mg/mL por via oral de 8 em 8 horas por 5 dias."],
  ["Ambroxol",0,45,156,"Indicação: Fora da idade deste esquema. Conferir a alternativa em Observações.","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ambroxol",0,20,null,"Idade: Informe a idade para calcular.","Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","[informe a idade para conferir o esquema]"],
  ["Ambroxol",1,45,155,"Apresentação: Fora da faixa deste esquema.","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ambroxol",1,45,156,"Dose: 30 mg (5 mL do xarope de 6 mg/mL) | Frequência: 3x/dia","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","Tomar 5 mL do xarope de 6 mg/mL por via oral 3 vezes ao dia por 5 dias."],
  ["Ambroxol",1,20,null,"Idade: Informe a idade para calcular.","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto","[informe a idade para conferir o esquema]"],
  ["Mometasona spray nasal",0,12,24,"Dose: 1 jato de 50 mcg em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,40,143,"Dose: 1 jato de 50 mcg em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,40,144,"Dose: 2 jatos de 50 mcg em cada narina | Frequência: 1x/dia","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Mometasona spray nasal",0,20,null,"Idade: Informe a idade para calcular.","Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Fluticasona spray nasal",0,12,24,"Dose: 1 jato de furoato 27,5 mcg em cada narina | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,40,143,"Dose: 1 jato de furoato 27,5 mcg em cada narina | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,40,144,"Dose: 2 jatos de furoato 27,5 mcg em cada narina | Frequência: 1x/dia","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",0,20,null,"Idade: Informe a idade para calcular.","Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Fluticasona spray nasal",1,15,48,"Dose: 1 jato de propionato 50 mcg em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 2 jatos em cada narina por dia","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,40,143,"Dose: 1 jato de propionato 50 mcg em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 2 jatos em cada narina por dia","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 1 jato em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,40,144,"Dose: 2 jatos de propionato 50 mcg em cada narina | Frequência: 1x/dia, pela manhã | Máx.: 4 jatos em cada narina por dia | Aos 12 anos: Diretriz brasileira para maiores de 11 anos. Conferir o propionato e a redação da bula do frasco","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","Aplicar 2 jatos em cada narina 1 vez ao dia, pela manhã. Uso diário, mesmo sem sintomas, até a reavaliação."],
  ["Fluticasona spray nasal",1,20,null,"Idade: Informe a idade para calcular.","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Tobramicina colírio",0,5,2,"Apresentação: Fora da faixa deste esquema.","Tobramicina 3 mg/mL, solução oftálmica — 1 frasco","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Tobramicina colírio",0,20,null,"Idade: Informe a idade para calcular.","Tobramicina 3 mg/mL, solução oftálmica — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Cetotifeno colírio",0,14,36,"Apresentação: Fora da faixa deste esquema.","Fumarato de cetotifeno 0,345 mg/mL (equivale a 0,25 mg/mL de cetotifeno), solução oftálmica — 1 frasco","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Cetotifeno colírio",0,20,null,"Idade: Informe a idade para calcular.","Fumarato de cetotifeno 0,345 mg/mL (equivale a 0,25 mg/mL de cetotifeno), solução oftálmica — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Ciprofloxacino + hidrocortisona otológico",0,9,12,"Apresentação: Fora da faixa deste esquema.","Cloridrato de ciprofloxacino 2,33 mg/mL (equivale a 2 mg/mL de ciprofloxacino) + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ciprofloxacino + hidrocortisona otológico",0,20,null,"Idade: Informe a idade para calcular.","Cloridrato de ciprofloxacino 2,33 mg/mL (equivale a 2 mg/mL de ciprofloxacino) + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco","[informe a idade para conferir o esquema]"],
  ["Lidocaína + prilocaína",0,4,0,"Dose máxima: até 1 g em 10 cm²; não passar de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 1 g em até 10 cm² e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,4,2,"Dose máxima: até 1 g em 10 cm²; não passar de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 1 g em até 10 cm² e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,5,3,"Dose máxima: até 2 g em 20 cm²; cerca de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 2 g em até 20 cm² e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,9,11,"Dose máxima: até 2 g em 20 cm²; cerca de 1 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar no máximo 2 g em até 20 cm² e retirar depois de 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,9,12,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 10 g e 100 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,60,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 10 g e 100 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,71,"Dose máxima: até 10 g em 100 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 10 g e 100 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,72,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 20 g e 200 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,30,100,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 20 g e 200 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,40,143,"Dose máxima: até 20 g em 200 cm²; de 1 a 5 h | Como aplicar: camada espessa, cerca de 1 g por 10 cm², sob curativo oclusivo, 1 h antes","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme (cerca de 1 g por 10 cm²) sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Não exceder 20 g e 200 cm². Retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,40,144,"Dose (≥ 12 anos): pequeno procedimento em pele íntegra, cerca de 2 g sob oclusão por 1–5 h","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","Aplicar camada espessa do creme sobre a pele do local indicado, sem espalhar, e cobrir com o curativo oclusivo 1 hora antes do procedimento. Usar 2 g para pequeno procedimento e retirar após 1 hora. Não aplicar em pele ferida."],
  ["Lidocaína + prilocaína",0,20,null,"Idade: Informe a idade para calcular.","Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g","[informe a idade para conferir o esquema]"],
  ["Desonida creme",0,5,3,"Apresentação: Fora da faixa deste esquema.","Desonida 0,5 mg/g, gel-creme","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Desonida creme",0,20,null,"Idade: Informe a idade para calcular.","Desonida 0,5 mg/g, gel-creme","[informe a idade para conferir o esquema]"],
  ["Mometasona creme",0,12,24,"Apresentação: Fora da faixa deste esquema.","Furoato de mometasona 1 mg/g, creme","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Mometasona creme",0,20,null,"Idade: Informe a idade para calcular.","Furoato de mometasona 1 mg/g, creme","[informe a idade para conferir o esquema]"]
];
const LOTE5_FIXO = {
  "Cetoprofeno gotas": {"ap":["Solução oral 20 mg/mL (20 gotas/mL; 1 gota = 1 mg)"],"rx":["Cetoprofeno 20 mg/mL, solução oral de 1 mg por gota"],"tags":["Não usar na suspeita de dengue"],"marcas":["Profenid","Cetofenid"]},
  "Fexofenadina": {"ap":["Suspensão oral 6 mg/mL","Comprimido 120 mg (rinite, ≥ 12 anos)","Comprimido 180 mg (rinite ou urticária, ≥ 12 anos)"],"rx":["Cloridrato de fexofenadina 6 mg/mL, suspensão oral","Cloridrato de fexofenadina 120 mg, comprimido","Cloridrato de fexofenadina 180 mg, comprimido"],"tags":[],"marcas":["Allegra","Altiva","Allexofedrin"]},
  "Beclometasona spray — manutenção": {"ap":["Aerossol de 50 mcg por jato (200 doses), com espaçador"],"rx":["Dipropionato de beclometasona 50 mcg/dose, aerossol oral — 1 frasco"],"tags":[],"marcas":["Clenil HFA"]},
  "Fluticasona spray — manutenção": {"ap":["Aerossol de 50 mcg por jato (120 doses), com espaçador"],"rx":["Propionato de fluticasona 50 mcg/dose, aerossol oral — 1 frasco"],"tags":[],"marcas":["Flixotide"]},
  "Salmeterol + fluticasona": {"ap":["Spray 25 + 50 mcg/jato, com espaçador","Pó (Diskus) 50 + 100 mcg/dose"],"rx":["Salmeterol (como xinafoato) 25 mcg + propionato de fluticasona 50 mcg por dose, aerossol oral — 1 frasco","Salmeterol (como xinafoato) 50 mcg + propionato de fluticasona 100 mcg por dose, pó para inalação — 1 inalador"],"tags":[],"marcas":["Seretide","Combiwave"]},
  "Formoterol + budesonida 6 + 100 mcg": {"ap":["Turbuhaler multidose, 6 + 100 mcg nominais (4,5 + 80 mcg liberados)"],"rx":["Fumarato de formoterol 6 mcg + budesonida 100 mcg por dose, pó para inalação — 1 inalador multidose Turbuhaler"],"tags":[],"marcas":["Symbicort Turbuhaler"]},
  "Montelucaste": {"ap":["Sachê de granulado 4 mg (6 meses a 5 anos)","Comprimido mastigável 4 mg (2 a 5 anos)","Comprimido mastigável 5 mg (6 a 14 anos)","Comprimido 10 mg (a partir de 15 anos)"],"rx":["Montelucaste de sódio 4 mg, granulado (sachê)","Montelucaste de sódio 4 mg, comprimido mastigável","Montelucaste de sódio 5 mg, comprimido mastigável","Montelucaste de sódio 10 mg, comprimido revestido"],"tags":[],"marcas":["Singulair","Montelair","Piemonte"]},
  "Ambroxol": {"ap":["Xarope pediátrico 15 mg/5 mL (3 mg/mL)","Xarope adulto 30 mg/5 mL (a partir de 13 anos)"],"rx":["Cloridrato de ambroxol 15 mg/5 mL, xarope pediátrico","Cloridrato de ambroxol 30 mg/5 mL, xarope adulto"],"tags":[],"marcas":["Mucosolvan"]},
  "Mometasona spray nasal": {"ap":["Suspensão nasal de 50 mcg por jato (60 ou 120 doses)"],"rx":["Furoato de mometasona 50 mcg/dose, suspensão nasal — 1 frasco"],"tags":[],"marcas":["Nasonex"]},
  "Fluticasona spray nasal": {"ap":["Furoato 27,5 mcg/jato (≥ 2 anos)","Propionato 50 mcg/jato (≥ 4 anos)"],"rx":["Furoato de fluticasona 27,5 mcg/dose, suspensão nasal — 1 frasco","Propionato de fluticasona 50 mcg/dose, suspensão nasal — 1 frasco"],"tags":[],"marcas":["Avamys","Flixonase","Plurair"]},
  "Tobramicina colírio": {"ap":["Solução oftálmica 0,3% (3 mg/mL)"],"rx":["Tobramicina 3 mg/mL, solução oftálmica — 1 frasco"],"tags":[],"marcas":["Tobrex"]},
  "Cetotifeno colírio": {"ap":["Cetotifeno 0,25 mg/mL (fumarato de cetotifeno 0,345 mg/mL), solução oftálmica"],"rx":["Fumarato de cetotifeno 0,345 mg/mL (equivale a 0,25 mg/mL de cetotifeno), solução oftálmica — 1 frasco"],"tags":[],"marcas":["Octifen"]},
  "Ciprofloxacino + hidrocortisona otológico": {"ap":["Suspensão otológica · cloridrato de ciprofloxacino 2,33 mg/mL (2 mg/mL de ciprofloxacino) + hidrocortisona 10 mg/mL"],"rx":["Cloridrato de ciprofloxacino 2,33 mg/mL (equivale a 2 mg/mL de ciprofloxacino) + hidrocortisona 10 mg/mL, suspensão otológica — 1 frasco"],"tags":[],"marcas":["Otociriax"]},
  "Lidocaína + prilocaína": {"ap":["Creme de 25 mg/g + 25 mg/g (bisnaga de 5 g, com curativos oclusivos)"],"rx":["Lidocaína 25 mg/g + prilocaína 25 mg/g, creme — 1 bisnaga de 5 g"],"tags":["Prematuros (< 37 semanas): não usar"],"marcas":["Emla","Medicaína"]},
  "Desonida creme": {"ap":["Adinos gel-creme 0,05% (0,5 mg/g)"],"rx":["Desonida 0,5 mg/g, gel-creme"],"tags":[],"marcas":["Adinos"]},
  "Mometasona creme": {"ap":["Furoato de mometasona 0,1% (1 mg/g), creme ou pomada"],"rx":["Furoato de mometasona 1 mg/g, creme"],"tags":[],"marcas":["Topison"]}
};
const LOTE5_TOPICOS = [
  ["Óxido de zinco + vitaminas A e D pomada","Proteção da pele na área das fraldas. Hipoglós tradicional contém 150 mg/g de óxido de zinco, 5.000 unidades internacionais/g de palmitato de retinol e 900 unidades internacionais/g de colecalciferol. Contém lanolina e óleo de amendoim. Não trata infecção.","TÓPICO","A cada troca de fralda, aplicar uma camada generosa sobre a pele limpa, cobrindo toda a região das fraldas.",["Hipoglós"]],
  ["Dexpantenol 5% pomada","Prevenção e tratamento da dermatite de fraldas. Dexprotenol 50 mg/g sem limite de idade na bula. Contém lanolina e óleo de amêndoas. Confira os componentes da apresentação.","TÓPICO","Limpar a pele e aplicar uma camada da pomada na região das fraldas a cada troca.",["Bepantriz","Cicatenol","Depantex"]],
  ["Mupirocina 2% pomada","Impetigo leve, localizado e não bolhoso. Guia do HC-FMUSP, 3×/dia por 5 dias. A bula limita a 10 dias. Não usar dentro do nariz, nos olhos ou em ferida extensa. Se lesões numerosas ou sintomas sistêmicos, reavaliar a indicação de tratamento oral.","TÓPICO","Aplicar camada fina nas lesões de impetigo, após limpeza, 3 vezes ao dia por 5 dias. Lavar as mãos após aplicar. Retornar se piora ou se não melhorar.",["Bactroban","Bacrocin"]]
];







































































































































const LOTE5_OBS = {
  "Cetoprofeno gotas": ["1 gota/kg","25 gotas","dengue","50 gotas"],
  "Fexofenadina": ["10,5 kg","15 mg","2,5 mL","30 mg","urticária"],
  "Beclometasona spray — manutenção": ["50 mcg/jato","espaçador","200 e 250 mcg"],
  "Fluticasona spray — manutenção": ["50 mcg/jato","100 mcg","Não usar para resgate"],
  "Salmeterol + fluticasona": ["a partir de 4 anos","corticoide inalatório"],
  "Formoterol + budesonida 6 + 100 mcg": ["Turbuhaler","6/100","cápsulas","proteína do leite"],
  "Montelucaste": ["na asma, à noite","6 meses","rinite alérgica"],
  "Ambroxol": ["2,5 mL","0,5 mg/kg","não são equivalentes"],
  "Mometasona spray nasal": ["a partir de 2 anos","12 anos"],
  "Fluticasona spray nasal": ["furoato","2 anos","propionato","4 anos"],
  "Tobramicina colírio": ["2 meses","7 dias"],
  "Cetotifeno colírio": ["3 anos","lentes"],
  "Ciprofloxacino + hidrocortisona otológico": ["1 ano","otite média"],
  "Lidocaína + prilocaína": ["meta-hemoglobinemia","G6PD","prematuros"],
  "Desonida creme": ["3 meses","gel-creme"],
  "Mometasona creme": ["acima de 2 anos","PCDT"]
};
















/* Limites de uso do modelo em meses, incluindo divergências documentadas no cartão. */
const LOTE5_IDADE = {
  "Cetoprofeno gotas": [12],
  "Fexofenadina": [6,144,144],
  "Beclometasona spray — manutenção": [60],
  "Fluticasona spray — manutenção": [12],
  "Salmeterol + fluticasona": [48,48],
  "Formoterol + budesonida 6 + 100 mcg": [48],
  "Montelucaste": [6,24,72,180],
  "Ambroxol": [null,156],
  "Mometasona spray nasal": [24],
  "Fluticasona spray nasal": [24,48],
  "Tobramicina colírio": [3],
  "Cetotifeno colírio": [37],
  "Ciprofloxacino + hidrocortisona otológico": [13],
  "Lidocaína + prilocaína": [null],
  "Desonida creme": [4],
  "Mometasona creme": [25]
};




/* Classe, via do cartão e via de uso da receita de cada apresentação, escritas à mão. */
const LOTE5_VIA = {"Cetoprofeno gotas":["Analgésicos","VO","ORAL"],"Fexofenadina":["Anti-histamínicos","VO","ORAL","ORAL","ORAL"],"Beclometasona spray — manutenção":["Respiratório","Inalatória","INALATÓRIO"],"Fluticasona spray — manutenção":["Respiratório","Inalatória","INALATÓRIO"],"Salmeterol + fluticasona":["Respiratório","Inalatória","INALATÓRIO","INALATÓRIO"],"Formoterol + budesonida 6 + 100 mcg":["Respiratório","Inalatória","INALATÓRIO"],"Montelucaste":["Respiratório","VO","ORAL","ORAL","ORAL","ORAL"],"Ambroxol":["Respiratório","VO","ORAL","ORAL"],"Mometasona spray nasal":["Respiratório","Nasal","NASAL"],"Fluticasona spray nasal":["Respiratório","Nasal","NASAL","NASAL"],"Tobramicina colírio":["Olhos, ouvidos e pele","Oftálmica","OFTÁLMICO"],"Cetotifeno colírio":["Olhos, ouvidos e pele","Oftálmica","OFTÁLMICO"],"Ciprofloxacino + hidrocortisona otológico":["Olhos, ouvidos e pele","Otológica","OTOLÓGICO"],"Lidocaína + prilocaína":["Olhos, ouvidos e pele","Tópica","TÓPICO"],"Desonida creme":["Olhos, ouvidos e pele","Tópica","TÓPICO"],"Mometasona creme":["Olhos, ouvidos e pele","Tópica","TÓPICO"]};
/* Degraus: idades (meses inteiros, de 0 a 215, com 20 e 40 kg) em que o cartão ou a receita de cada apresentação mudam. Fora delas, nada muda. */
const LOTE5_DEGRAUS = {
  "Cetoprofeno gotas": [[12,84,144]],
  "Fexofenadina": [[6,24,144],[144],[144]],
  "Beclometasona spray — manutenção": [[60,72]],
  "Fluticasona spray — manutenção": [[12,60,204]],
  "Salmeterol + fluticasona": [[48],[48]],
  "Formoterol + budesonida 6 + 100 mcg": [[48,60,72,144]],
  "Montelucaste": [[6,72],[24,72],[72,180],[180]],
  "Ambroxol": [[24,72,156],[156]],
  "Mometasona spray nasal": [[24,144]],
  "Fluticasona spray nasal": [[24,144],[48,144,156]],
  "Tobramicina colírio": [[3]],
  "Cetotifeno colírio": [[37]],
  "Ciprofloxacino + hidrocortisona otológico": [[13]],
  "Lidocaína + prilocaína": [[3,12,72,144]],
  "Desonida creme": [[4]],
  "Mometasona creme": [[25]]
};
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
  /* 1) Fotografia do conteúdo revisado em 23/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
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
    // Conjunto de regressão com seleção explícita da primeira opção, quando necessária.
    sai.bula = [];
    const rxPrazo=(m,w,i)=>{
      if(m.prazoPed)escolherDias(m,w,i,m.nome==="Fexofenadina"?7:5);
      return itemReceita(m,w,i);
    };
    arg.EXATO.forEach(x => { alvoSel[x[0]]=0;apSel[x[0]]=x[1];const m = efetivo(ped(x[0]), x[1]), it = rxPrazo(m, x[2], x[3]), onde = x[0] + " [" + x[1] + "] " + x[2] + " kg, " + x[3] + " m: ";
      [[cartao(m, x[2], x[3]), x[4], "cartão"], [it.titulo, x[5], "título"], [it.texto, x[6], "receita"]].forEach(q => { if (q[0] !== q[1]) sai.bula.push(onde + q[2] + " «" + q[0] + "»"); });delete alvoSel[x[0]];delete apSel[x[0]]; });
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
        const antes = apSel[n]; apSel[n] = k; selecionados[n] = true; alvoSel[n]=0;
        const aviso = i => /\[ATENÇÃO: abaixo da idade mínima \(/.test(gerarReceita(20, i));
        if (esp[k] != null) { sai.nAviso++; if (!aviso(esp[k] - 1) || aviso(esp[k])) sai.idade.push(n + " [" + k + "]: aviso de idade mínima errado em torno de " + esp[k] + " meses"); }
        else if (aviso(0)) sai.idade.push(n + " [" + k + "]: aviso de idade sem idade mínima");
        delete selecionados[n];delete alvoSel[n]; if (antes == null) delete apSel[n]; else apSel[n] = antes; }); });
    /* b2) classe, via e via de uso, pela lista escrita à mão */
    sai.via = nomes.filter(n => { const m0 = ped(n), ks = m0.aps ? m0.aps.map((a, k) => k) : [0]; return JSON.stringify([m0.cat, m0.via].concat(ks.map(k => efetivo(m0, k).rx.uso || "ORAL"))) !== JSON.stringify(arg.VIA[n]); });
    /* b3) degraus de idade */
    sai.degraus = [];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { apSel[n]=k;alvoSel[n]=0;const m = efetivo(m0, k), d = []; let ant = null;
      for (let i = 0; i < 216; i++) { const s = [20, 40].map(w => cartao(m, w, i) + "§" + rxPrazo(m, w, i).texto).join("§§"); if (ant != null && s !== ant) d.push(i); ant = s; }
      delete alvoSel[n]; delete apSel[n];
      if (JSON.stringify(d) !== JSON.stringify((arg.DEGRAUS[n] || [])[k])) sai.degraus.push(n + " [" + k + "]: muda em " + d.join(", ")); }); });
    /* b4) as contas que dependem do peso, refeitas aqui de 3 a 60 kg (de 0,1 em 0,1) */
    sai.peso = [];
    for (let p=30;p<=600;p++) {
      const w=p/10,g=Math.floor(w),ce=efetivo(ped("Cetoprofeno gotas"),0),fe=efetivo(ped("Fexofenadina"),0),am=efetivo(ped("Ambroxol"),0);
      const msg=(t)=>{if(sai.peso.length<6)sai.peso.push([w,t]);};
      const t=rxPrazo(ce,w,36).texto;
      if(w>50?(!/^\[A conta por peso/.test(t)||linhasPSped(ce,w,36).length):
        (!cartao(ce,w,36).startsWith("Dose: "+g+" gotas ("+g+" mg)")||!t.startsWith("Dar "+g+" gotas diluídas")))msg("cetoprofeno pelo peso");
      if(!cartao(ce,w,100).startsWith("Dose: 25 gotas (25 mg)")||!rxPrazo(ce,w,100).texto.startsWith("Dar 25 gotas")||
         (w<25)!==!!conferirSeringa(ce,w,100)||!rxPrazo(ce,w,144).texto.startsWith("["))msg("cetoprofeno por idade");
      for(const i of [10,30,143]) {
        const texto=rxPrazo(fe,w,i).texto, baixa=w<=10.5||i<24;
        if(!cartao(fe,w,i).includes(baixa?"15 mg (2,5 mL)":"30 mg (5 mL)")||!texto.includes(baixa?"Para urticária, dar 2,5 mL":"Dar 5 mL")||!/12 em 12 horas/.test(texto))msg(texto);
      }
      for(const i of [12,23,24,71,72,155,156]) {
        const t=rxPrazo(am,w,i).texto;
        if(i<24||i>=156?!t.startsWith("["):!t.startsWith(i<72?"Dar 2,5 mL":"Dar 5 mL"))msg([i,t]);
      }
    }






    /* c) varredura de idade (0 a 215 meses) e peso: receita e cartão sem lixo, e a quantidade e a frequência da receita estão no cartão da mesma idade */
    sai.varre = []; sai.nVarre = 0; sai.nQtd = 0; sai.nFreq = 0;
    const pesos = [3, 7.4, 10.5, 18, 24.6, 33, 52, 80];
    const FREQ = [[/de 12 em 12 horas/,/12\/12 h|2x\/dia|2 vezes ao dia|2×\/dia/],[/de 8 em 8 horas/,/3x\/dia|a cada 6–8 h|8\/8 h/],[/de 4 em 4 horas/,/a cada 4 h|4\/4 h/],[/1 vez ao dia/,/1x\/dia|1 vez ao dia|1×\/dia|1 vez\/dia/],[/2 vezes ao dia/,/2 vezes ao dia|2x\/dia|2×\/dia|12\/12 h/],[/3 vezes ao dia/,/3x\/dia|8\/8 h|3 vezes ao dia/]];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { apSel[n]=k;alvoSel[n]=0;const m = efetivo(m0, k);
      for (let i = -1; i < 216; i++) pesos.forEach(w => { const id = i < 0 ? null : i, c = cartao(m, w, id), t = rxPrazo(m, w, id).texto, onde = n + " [" + k + "] " + w + " kg, " + id + " m";
        sai.nVarre++;
        if (!c || !t || /undefined|NaN|null|Infinity|\s{2}|^\s|\s$/.test(c + "§" + t)) { sai.varre.push(onde + ": texto estranho «" + c + " § " + t + "»"); return; }
        if (id == null || t.charAt(0) === "[") return;
        const q = /(\d+(?:,\d+)?) (jato|gota|mL|inalaç|sachê|comprimido|g\b)/.exec(t.replace(/\[[^\]]*\]/g, ""));
        if (q) { sai.nQtd++; if (!new RegExp("(^|[^\\d,])" + q[1] + "([–-]\\d+| a \\d+)? " + q[2]).test(c)) sai.varre.push(onde + ": receita com " + q[0] + ", cartão «" + c + "»"); }
        FREQ.forEach(f => { if (f[0].test(t)) { sai.nFreq++; if (!f[1].test(c)) sai.varre.push(onde + ": receita «" + f[0].source + "», cartão «" + c + "»"); } });
      }); delete apSel[n];delete alvoSel[n]; }); });
    /* d) estrutura: via de uso da receita, nome comercial, campos preenchidos, classes */
    sai.uso = []; sai.semMarca = []; sai.vazios = []; sai.semRx = [];
    nomes.forEach(n => { const m0 = ped(n); (m0.aps ? m0.aps.map((a, k) => k) : [0]).forEach(k => { const m = efetivo(m0, k);
      if (!m.rx || !m.rx.nome || !m.rx.txt) { sai.semRx.push(n + " [" + k + "]"); return; }
      const uso = m.rx.uso || "ORAL"; if (USOS.indexOf(uso) < 0 || VIA_USO[m.via] !== uso) sai.uso.push(n + " [" + k + "]: via " + m.via + ", uso " + uso); });
      if (!marcasDe(m0).length) sai.semMarca.push(n);
      if (!m0.obs || !m0.fonte || !REVISAO_DA_DOSE[n]?.[2]?.length) sai.vazios.push(n); });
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
    // A mesma concentração de simeticona não torna os gotejadores intercambiáveis.
    const sim=ADULTO.find(x=>x.nome==="Simeticona");
    sai.sim=sim.aps.map((a,k)=>{
      const m=efetivo(sim,k),linha=linhasPS(m,70,k)[0]||"",t=m.rx.opc[0][1];
      return [linha,t].map(v=>(v.match(/(\d+) (?:gotas|cápsula)(?!\/)/i)||[])[1]).join("/");
    });



    /* g) receita real: um item de cada via, na ordem das vias */
    const SEL = ["Montelucaste", "Beclometasona spray — manutenção", "Mometasona spray nasal", "Tobramicina colírio", "Ciprofloxacino + hidrocortisona otológico", "Desonida creme", "Mupirocina 2% pomada"];
    SEL.forEach(k => { selecionados[k] = true;alvoSel[k]=0; });
    const cl=efetivo(ped("Beclometasona spray — manutenção"));
    medidasConfirmadas[cl.nome]=medidaFracionada(cl,20,60).id;
    sai.partes = partesReceita(20, 60).map(p => p.titulo + " :: " + p.texto);
    delete medidasConfirmadas[cl.nome];
    SEL.forEach(k => { delete selecionados[k];delete alvoSel[k]; });
    return sai;
  }, { L: LOTE5, EXATO: LOTE5_EXATO, FIXO: LOTE5_FIXO, OBS: LOTE5_OBS, TOPF: LOTE5_TOPICOS, IDADE: LOTE5_IDADE, VIA: LOTE5_VIA, DEGRAUS: LOTE5_DEGRAUS });
  checa("lote 5: " + LOTE5_EXATO.length + " cenários de regressão (cartão, título e texto da receita; limites de idade e casos sem idade)", r.bula.length === 0 && r.nBula === 107, r.nBula + " linhas; " + r.bula.slice(0, 4).join(" || "));
  checa("lote 5: apresentação, título da receita, avisos, nomes comerciais, frases dos cuidados e tópicos iguais aos dados da revisão; a concentração do título está na apresentação", r.fixo.length === 0, r.fixo.slice(0, 6).join(" || "));
  checa("lote 5: os itens ficam na ordem revisada (bloco antes da sedação, classe nova no fim) e os tópicos depois dos seus vizinhos", r.ordem === " / true / true / Permetrina 5% loção; Permetrina 1% loção; Nistatina + óxido de zinco pomada (100.000 unidades internacionais/g + 200 mg/g); Óxido de zinco + vitaminas A e D pomada; Dexpantenol 5% pomada; Miconazol creme 2%; Neomicina + bacitracina pomada; Mupirocina 2% pomada; Sulfadiazina de prata 1% creme; Hidrocortisona 1% creme; Dexametasona 0,1% creme; Cloreto de sódio 0,9% — lavagem nasal; Cloreto de sódio 0,9% — inalação", r.ordem);
  checa("lote 5: idade mínima do modelo em cada item e apresentação, com aviso na receita abaixo dela e só abaixo dela", r.idade.length === 0 && r.nAviso === 22, r.nAviso + " avisos; " + r.idade.slice(0, 4).join(" || "));
  checa("lote 5: classe, via e via de uso da receita iguais à lista escrita à mão", r.via.length === 0, r.via.join(", "));
  checa("lote 5: o cartão e a receita só mudam nas idades da lista de degraus", r.degraus.length === 0, r.degraus.slice(0, 6).join(" || "));
  checa("lote 5: gotas do cetoprofeno, dose da fexofenadina e regra do ambroxol conferem com a conta refeita no teste, de 3 a 60 kg", r.peso.length === 0, r.peso.length + ": " + r.peso.slice(0, 6).join(" || "));
  checa("lote 5: de 0 a 17 anos e em 8 pesos, cartão e receita sem texto quebrado, e a quantidade e a frequência da receita estão no cartão da mesma idade", r.varre.length === 0 && r.nVarre === 24 * 217 * 8 && r.nQtd === 24392 + 12*8 && r.nFreq === 25888 + 12*8, r.nVarre + " casos, " + r.nQtd + " quantidades, " + r.nFreq + " frequências; " + [...new Set(r.varre.map(s=>s.replace(/\d+(?:\.\d+)? kg, \d+ m/, "caso")))].slice(0,12).join(" || "));
  checa("lote 5: toda apresentação tem receita, na via de uso do item (oral, inalatório, nasal, oftálmico, otológico, tópico)", r.semRx.length === 0 && r.uso.length === 0, r.semRx.concat(r.uso).join(", "));
  checa("lote 5: todos os itens têm nome comercial, cuidados, fontes e nota de revisão", r.semMarca.length === 0 && r.vazios.length === 0, r.semMarca.concat(r.vazios).join(", "));
  checa("lote 5: os itens ficam em Analgésicos, Anti-histamínicos, Respiratório e na classe nova, que é a última e entra depois de Outros (a Neurologia do lote 10 fica entre as duas)", r.cats === "Analgésicos | Anti-histamínicos | Respiratório | Olhos, ouvidos e pele" && /\| Outros \| Neurologia \| Olhos, ouvidos e pele$/.test(r.catsMed), r.cats + " / " + r.catsMed);
  checa("lote 5: a classe nova tem os 6 itens revisados, na ordem", r.novaClasse === "Tobramicina colírio; Cetotifeno colírio; Ciprofloxacino + hidrocortisona otológico; Lidocaína + prilocaína; Desonida creme; Mometasona creme", r.novaClasse);
  checa("lote 5: a Pediatria tem 152 itens (111 até o lote 5, mais os 15 do lote 6, os 5 do lote 8, os 8 do lote 9, os 8 do lote 10 e os 5 do lote 12) e 13 tópicos, e o adulto tem 359 (340 até o lote 6, mais 14 do lote 7, 4 do lote 8 e a clomipramina)", r.nMeds === 152 && r.nTop === 13 && r.nAdulto === 359, r.nMeds + " / " + r.nTop + " / " + r.nAdulto);
  checa("lote 5: todos os itens aparecem em Uso domiciliar", r.domi.length === 0, r.domi.join(", "));
  checa("lote 5: os 3 tópicos têm descrição, grupo TÓPICO, texto de receita e nome comercial", r.top === "true,true,true", r.top);
  checa("lote 5: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 5: a busca na Pediatria acha cada item pelo nome comercial", r.busca === "clenil = Beclometasona spray — manutenção | flixotide = Fluticasona spray — manutenção | singulair = Montelucaste | montelair = Montelucaste | profenid = Cetoprofeno gotas | allegra = Fexofenadina | avamys = Fluticasona spray nasal | nasonex = Mometasona spray nasal | otociriax = Ciprofloxacino + hidrocortisona otológico | tobrex = Tobramicina colírio | octifen = Cetotifeno colírio | emla = Lidocaína + prilocaína | adinos = Desonida creme | topison = Mometasona creme | hipoglos = Óxido de zinco + vitaminas A e D pomada | bepantriz = Dexpantenol 5% pomada | bactroban = Mupirocina 2% pomada | symbicort = Formoterol + budesonida 6 + 100 mcg | seretide = Salmeterol + fluticasona | mucosolvan = Ambroxol", r.busca);
  checa("simeticona no adulto em conduta e receita, Luftal 13 gotas, cápsula única, Flagass 16 e Mylicon 7",r.sim.join()==="13/13,1/1,16/16,7/7",JSON.stringify(r.sim));
  checa("lote 5, vias da receita na ordem e com numeração consecutiva",r.partes.length===1&&
    /^Receita :: USO ORAL\n\n1\) Montelucaste de sódio 4 mg, granulado \(sachê\)[\s\S]*?Dar o conteúdo de 1 sachê[\s\S]*?USO INALATÓRIO\n\n2\) Dipropionato de beclometasona 50 mcg\/dose[\s\S]*?Aplicar 1 jato \(50 mcg\) do spray de 50 mcg por jato, com espaçador[\s\S]*?USO NASAL\n\n3\) Furoato de mometasona 50 mcg\/dose[\s\S]*?Aplicar 1 jato em cada narina[\s\S]*?USO OFTÁLMICO\n\n4\) Tobramicina 3 mg\/mL[\s\S]*?USO OTOLÓGICO\n\n5\) Cloridrato de ciprofloxacino 2,33 mg\/mL \(equivale a 2 mg\/mL de ciprofloxacino\) \+ hidrocortisona 10 mg\/mL[\s\S]*?USO TÓPICO\n\n6\) Desonida 0,5 mg\/g, gel-creme\n   Aplicar camada fina somente na região indicada 1 vez ao dia por até 7 dias\.[^\n]*\n\n7\) Mupirocina 2% pomada\n   Aplicar camada fina nas lesões de impetigo, após limpeza, 3 vezes ao dia por 5 dias\./.test(r.partes[0])&&!r.partes[0].includes("[ATENÇÃO"),JSON.stringify(r.partes));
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
  await c.locator(".conferirRx").check();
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
  checa("óxido de zinco e vitaminas A e D com a marca, os teores e a advertência dos excipientes", /Óxido de zinco \+ vitaminas A e D pomada.*Proteção da pele na área das fraldas.*150 mg\/g.*5\.000 unidades internacionais\/g.*900 unidades internacionais\/g.*lanolina e óleo de amendoim/.test(top)&&/Nomes comerciais: Hipoglós/.test(top),top.slice(-390));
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
/* Tabela independente. Por dose em mg/kg, teto por tomada, concentrações de origem e final em mg/mL,
   tempo mínimo em minutos (vancomicina conferida pela taxa), intervalo inicial em horas e idade mínima em meses. */
const LOTE6_TAB = [
  [25/3,100/3,2000,[94],15,30,8,1],   // cefazolina
  [50,50,2000,[90,160],20,30,12,2],    // cefepima
  [100/3,50,2000,[90],20,30,8,3],      // ceftazidima
  [25,50,2000,[216],20,20,6,1],        // cefotaxima
  [10,15,750,[50],5,60,6,1],           // vancomicina
  [10,20,1000,[50],10,30,8,3],         // meropenem
  [40,40,2000,[50],10,30,8,3],         // meningite
  [100,100,4000,[4000/23],40,30,8,24], // piperacilina
  [37.5,75,3000,[375],30,30,6,1],      // ampicilina + sulbactam (soma)
  [7.5,7.5,750,[250,50],5,60,12,1],    // amicacina
  [7.5,7.5,500,[5],5,30,8,4],          // metronidazol pronto
  [10,15,1000,[25],5,60,8,3]           // aciclovir
];
const LOTE6_DEGRAUS = {
  "Cefaclor": [[1],[1]],
  "Doxiciclina — febre maculosa": [[]],
  "Rifampicina — contato de meningite": [[1],[1]],
  "Cefazolina": [[1]],
  "Cefepima": [[2],[2]],
  "Ceftazidima": [[3]],
  "Cefotaxima": [[1,156]],
  "Vancomicina": [[1,3,156]],
  "Meropenem": [[3,156]],
  "Meropenem — meningite": [[3,156]],
  "Piperacilina + tazobactam": [[24,156]],
  "Ampicilina + sulbactam": [[1,12]],
  "Amicacina": [[1,36],[1]],
  "Metronidazol injetável": [[4]],
  "Aciclovir injetável": [[3,144]]
};
const LOTE6_OBS = {
  "Cefaclor": ["20 mg/kg/dia","40 mg/kg/dia"],
  "Doxiciclina — febre maculosa": ["febre maculosa","imediatamente","8 anos","50 mL"],
  "Rifampicina — contato de meningite": ["24 h","meningococo"],
  "Cefazolina": ["25–50 mg/kg/dia","100 mg/kg/dia","6 g/dia"],
  "Cefepima": ["40 kg","50 mg/kg","2 g"],
  "Ceftazidima": ["100 mg/kg/dia","150 mg/kg/dia","6 g/dia"],
  "Cefotaxima": ["200 mg/kg/dia","2 g/dose"],
  "Vancomicina": ["10 mg/kg","MRSA","750 mg/dose"],
  "Meropenem": ["10 a 40 mg/kg","neutropenia febril"],
  "Meropenem — meningite": ["40 mg/kg","2 g"],
  "Piperacilina + tazobactam": ["100 mg/kg","12,5 mg/kg","40 kg"],
  "Ampicilina + sulbactam": ["150 mg/kg/dia","300 mg/kg/dia","40 kg"],
  "Amicacina": ["15 mg/kg/dia","1,5 g/dia","60 minutos"],
  "Metronidazol injetável": ["7,5 mg/kg","5 mL/min"],
  "Aciclovir injetável": ["15 mg/kg","10 mg/kg","14–21 dias"]
};








































const LOTE6_MARCAS_ADULTO = { "Cefepima": ["Clocef", "Unifepim"], "Ampicilina + sulbactam": ["Ampctan", "Ulctam"], "Amicacina": [], "Meropenem": ["Meronem"], "Vancomicina": ["Vancocina CP", "Vancoson", "Novamicin"], "Metronidazol injetável": ["Metronack", "Hidazol", "Endonidazol"], "Aciclovir injetável": ["Uni-Vir"] };
const LOTE6_EXATO = [
  ["Cefaclor",0,3,0,"Apresentação: Fora da faixa deste esquema.","","Cefaclor 250 mg/5 mL, suspensão oral","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Cefaclor",0,3,1,"Dose: 20 – 40 mg | Volume: 0,4 – 0,8 mL | Frequência: 8/8 h | Total/dia: 60 – 120 mg","CEFACLOR 20 MG (0,4 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 40 MG (0,8 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total","Dar 0,8 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Cefaclor",0,12,24,"Dose: 80 – 160 mg | Volume: 1,6 – 3,2 mL | Frequência: 8/8 h | Total/dia: 240 – 480 mg","CEFACLOR 80 MG (1,6 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 160 MG (3,2 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 96 mL no total","Dar 3,2 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Cefaclor",0,25,96,"Dose: 166,6667 – 333,3333 mg | Volume: 3,4 – 6,6 mL | Frequência: 8/8 h | Total/dia: 500 – 1.000 mg","CEFACLOR 170 MG (3,4 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H || CEFACLOR 330 MG (6,6 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 198 mL no total","Dar 6,6 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Cefaclor",0,60,180,"Dose: 333,3333 mg | Volume: 6,6 mL | Frequência: 8/8 h | Total/dia: 1.000 mg","CEFACLOR 330 MG (6,6 ML DA SOLUÇÃO DE 50 MG/ML) VO, 8/8 H","Cefaclor 250 mg/5 mL, suspensão oral — 198 mL no total","Dar 6,6 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Cefaclor",0,12,null,"Idade: Informe a idade para calcular.","","Cefaclor 250 mg/5 mL, suspensão oral","[informe a idade para conferir o esquema]"],
  ["Cefaclor",1,12,24,"Dose: 120 – 240 mg | Volume: 1,6 – 3,2 mL | Frequência: 12/12 h | Total/dia: 240 – 480 mg","CEFACLOR 120 MG (1,6 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H || CEFACLOR 240 MG (3,2 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H","Cefaclor 375 mg/5 mL, suspensão oral — 64 mL no total","Dar 3,2 mL por via oral de 12 em 12 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Cefaclor",1,60,180,"Dose: 500 mg | Volume: 6,6 mL | Frequência: 12/12 h | Total/dia: 1.000 mg","CEFACLOR 495 MG (6,6 ML DA SOLUÇÃO DE 75 MG/ML) VO, 12/12 H","Cefaclor 375 mg/5 mL, suspensão oral — 132 mL no total","Dar 6,6 mL por via oral de 12 em 12 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias."],
  ["Doxiciclina — febre maculosa",0,10,24,"Dose: 22 mg (2,2 mg/kg) | Frequência: 12/12 h | Preparo · POP Campinas: Somente comprimido solúvel de 100 mg em 10 mL de água, concentração de 10 mg/mL. Uso fora da bula. Não usar esse volume com outra diluição. | Volume calculado: 2,2 mL. Conferir graduação da seringa antes de administrar. | Duração: Em geral 7 dias. Manter até pelo menos 3 dias após o fim da febre, com melhora clínica.","DOXICICLINA 22 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Usar apenas comprimido SOLÚVEL. Para cada tomada, dissolver 1 comprimido solúvel de 100 mg em 10 mL de água filtrada (10 mg/mL, preparo de Campinas). Misturar bem e dar imediatamente 2,2 mL (22 mg) com seringa oral por via oral, a cada 12 horas, em geral por 7 dias. Manter por pelo menos 3 dias após o fim da febre e reavaliar com o médico. Descartar o restante. Preparar novamente a cada dose."],
  ["Doxiciclina — febre maculosa",0,44.9,130,"Dose: 98,78 mg (2,2 mg/kg) | Frequência: 12/12 h | Preparo · POP Campinas: Somente comprimido solúvel de 100 mg em 10 mL de água, concentração de 10 mg/mL. Uso fora da bula. Não usar esse volume com outra diluição. | Volume calculado: 9,878 mL. Conferir graduação da seringa antes de administrar. | Duração: Em geral 7 dias. Manter até pelo menos 3 dias após o fim da febre, com melhora clínica.","DOXICICLINA 98,78 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Usar apenas comprimido SOLÚVEL. Para cada tomada, dissolver 1 comprimido solúvel de 100 mg em 10 mL de água filtrada (10 mg/mL, preparo de Campinas). Misturar bem e dar imediatamente 9,9 mL (99 mg) com seringa oral por via oral, a cada 12 horas, em geral por 7 dias. Manter por pelo menos 3 dias após o fim da febre e reavaliar com o médico. Descartar o restante. Preparar novamente a cada dose."],
  ["Doxiciclina — febre maculosa",0,45,130,"Dose: 100 mg (1 comprimido, peso ≥ 45 kg) | Frequência: 12/12 h | Duração: Em geral 7 dias. Manter até pelo menos 3 dias após o fim da febre, com melhora clínica.","DOXICICLINA 100 MG (1 COMPRIMIDO, PESO ≥ 45 KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Tomar 1 comprimido (100 mg) por via oral, a cada 12 horas, em geral por 7 dias. Manter por pelo menos 3 dias após o fim da febre e reavaliar com o médico."],
  ["Doxiciclina — febre maculosa",0,20,null,"Dose: 44 mg (2,2 mg/kg) | Frequência: 12/12 h | Preparo · POP Campinas: Somente comprimido solúvel de 100 mg em 10 mL de água, concentração de 10 mg/mL. Uso fora da bula. Não usar esse volume com outra diluição. | Volume calculado: 4,4 mL. Conferir graduação da seringa antes de administrar. | Duração: Em geral 7 dias. Manter até pelo menos 3 dias após o fim da febre, com melhora clínica.","DOXICICLINA 44 MG (2,2 MG/KG) VO, 12/12 H","Doxiciclina 100 mg, comprimido solúvel","Usar apenas comprimido SOLÚVEL. Para cada tomada, dissolver 1 comprimido solúvel de 100 mg em 10 mL de água filtrada (10 mg/mL, preparo de Campinas). Misturar bem e dar imediatamente 4,4 mL (44 mg) com seringa oral por via oral, a cada 12 horas, em geral por 7 dias. Manter por pelo menos 3 dias após o fim da febre e reavaliar com o médico. Descartar o restante. Preparar novamente a cada dose."],
  ["Rifampicina — contato de meningite",0,3,0,"Apresentação: Fora da faixa deste esquema.","","Rifampicina 20 mg/mL, suspensão oral","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Rifampicina — contato de meningite",0,3,0.5,"Apresentação: Fora da faixa deste esquema.","","Rifampicina 20 mg/mL, suspensão oral","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Rifampicina — contato de meningite",0,3,1,"Alvo: 30 mg (10 mg/kg, máximo de 600 mg) | Volume: 1,5 mL (30 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 30 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 1,5 ML (30 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 1,5 mL (30 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,4.5,1,"Alvo: 45 mg (10 mg/kg, máximo de 600 mg) | Volume: 2,3 mL (46 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 45 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 2,3 ML (46 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 2,3 mL (46 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,10.5,12,"Alvo: 105 mg (10 mg/kg, máximo de 600 mg) | Volume: 5,3 mL (106 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 105 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 5,3 ML (106 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 5,3 mL (106 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,20,72,"Alvo: 200 mg (10 mg/kg, máximo de 600 mg) | Volume: 10 mL (200 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 200 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 10 ML (200 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 10 mL (200 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,30,100,"Alvo: 300 mg (10 mg/kg, máximo de 600 mg) | Volume: 15 mL (300 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 300 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 15 ML (300 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 15 mL (300 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,61,150,"Alvo: 600 mg (10 mg/kg, máximo de 600 mg) | Volume: 30 mL (600 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: de 12 em 12 horas por 2 dias (4 doses)","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 600 MG (10 MG/KG, MÁXIMO DE 600 MG); VOLUME 30 ML (600 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA DE 12 EM 12 HORAS POR 2 DIAS (4 DOSES) VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 30 mL (600 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."],
  ["Rifampicina — contato de meningite",0,20,null,"Idade: Informe a idade para calcular.","","Rifampicina 20 mg/mL, suspensão oral","[informe a idade para conferir o esquema]"],
  ["Rifampicina — contato de meningite",1,3,0.5,"Apresentação: Fora da faixa deste esquema.","","Rifampicina 20 mg/mL, suspensão oral","[apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Rifampicina — contato de meningite",1,3,1,"Alvo: 60 mg (20 mg/kg, máximo de 600 mg) | Volume: 3 mL (60 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: 1 vez ao dia por 4 dias","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 60 MG (20 MG/KG, MÁXIMO DE 600 MG); VOLUME 3 ML (60 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA 1 VEZ AO DIA POR 4 DIAS VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 3 mL (60 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,20,72,"Alvo: 400 mg (20 mg/kg, máximo de 600 mg) | Volume: 20 mL (400 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: 1 vez ao dia por 4 dias","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 400 MG (20 MG/KG, MÁXIMO DE 600 MG); VOLUME 20 ML (400 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA 1 VEZ AO DIA POR 4 DIAS VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 20 mL (400 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,15,40,"Alvo: 300 mg (20 mg/kg, máximo de 600 mg) | Volume: 15 mL (300 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: 1 vez ao dia por 4 dias","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 300 MG (20 MG/KG, MÁXIMO DE 600 MG); VOLUME 15 ML (300 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA 1 VEZ AO DIA POR 4 DIAS VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 15 mL (300 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,31,100,"Alvo: 600 mg (20 mg/kg, máximo de 600 mg) | Volume: 30 mL (600 mg) da suspensão de 20 mg/mL, com seringa oral graduada | Frequência: 1 vez ao dia por 4 dias","RIFAMPICINA — CONTATO DE MENINGITE: ALVO 600 MG (20 MG/KG, MÁXIMO DE 600 MG); VOLUME 30 ML (600 MG) DA SUSPENSÃO DE 20 MG/ML, COM SERINGA ORAL GRADUADA; FREQUÊNCIA 1 VEZ AO DIA POR 4 DIAS VO","Rifampicina 20 mg/mL, suspensão oral","Agitar bem. Dar 30 mL (600 mg) da suspensão de 20 mg/mL com seringa oral graduada por via oral, em jejum, 1 vez ao dia por 4 dias."],
  ["Rifampicina — contato de meningite",1,20,null,"Idade: Informe a idade para calcular.","","Rifampicina 20 mg/mL, suspensão oral","[informe a idade para conferir o esquema]"],
  ["Cefazolina",0,3,0,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Cefazolina",0,3,1,"Dose: 25 – 100 mg | Aspirar: 0,266 – 1,0638 mL | IV · menor dose: 25 mg, completar com SF 0,9% até 1,6667 mL finais (15 mg/mL), infundir em pelo menos 30 min | IV · maior dose: 100 mg, completar com SF 0,9% até 6,6667 mL finais (15 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Se 6/6 h: 18,75 – 75 mg por dose (0,1995 – 0,7979 mL), se IV completar com SF 0,9% até 1,25 – 5 mL finais, infundir em 30 min | Total/dia (8/8 h): 75 – 300 mg","CEFAZOLINA 25 MG (0,266 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 1,6667 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFAZOLINA 100 MG (1,0638 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 6,6667 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefazolina",0,20,72,"Dose: 166,6667 – 666,6667 mg | Aspirar: 1,773 – 7,0922 mL | IV · menor dose: 166,6667 mg, completar com SF 0,9% até 11,1111 mL finais (15 mg/mL), infundir em pelo menos 30 min | IV · maior dose: 666,6667 mg, completar com SF 0,9% até 44,4444 mL finais (15 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Se 6/6 h: 125 – 500 mg por dose (1,3298 – 5,3191 mL), se IV completar com SF 0,9% até 8,3333 – 33,3333 mL finais, infundir em 30 min | Total/dia (8/8 h): 500 – 2.000 mg","CEFAZOLINA 166,6667 MG (1,773 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 11,1111 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFAZOLINA 666,6667 MG (7,0922 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 44,4444 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefazolina",0,70,180,"Dose: 583,3333 – 2.000 mg | Aspirar: 6,2057 – 21,2766 mL | IV · menor dose: 583,3333 mg, completar com SF 0,9% até 38,8889 mL finais (15 mg/mL), infundir em pelo menos 30 min | IV · maior dose: 2.000 mg, Preparo com 2 frascos de 1.000 mg. Aspirar só o volume calculado. completar com SF 0,9% até 133,3333 mL finais (15 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Se 6/6 h: 437,5 – 1.500 mg por dose (4,6543 – 15,9574 mL), se IV completar com SF 0,9% até 29,1667 – 100 mL finais, infundir em 30 min | Total/dia (8/8 h): 1.750 – 6.000 mg","CEFAZOLINA 583,3333 MG (6,2057 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 38,8889 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFAZOLINA 2.000 MG (21,2766 ML DA SOLUÇÃO DE 94 MG/ML) IV, 8/8 H — PREPARO COM 2 FRASCOS DE 1.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 133,3333 ML FINAIS (15 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefazolina",0,20,null,"Dose: 166,6667 – 666,6667 mg | Aspirar: 1,773 – 7,0922 mL | IV · menor dose: 166,6667 mg, completar com SF 0,9% até 11,1111 mL finais (15 mg/mL), infundir em pelo menos 30 min | IV · maior dose: 666,6667 mg, completar com SF 0,9% até 44,4444 mL finais (15 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Se 6/6 h: 125 – 500 mg por dose (1,3298 – 5,3191 mL), se IV completar com SF 0,9% até 8,3333 – 33,3333 mL finais, infundir em 30 min | Total/dia (8/8 h): 500 – 2.000 mg","","",""],
  ["Cefepima",0,4,1,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Cefepima",0,4,2,"Dose: 200 mg | Aspirar: 2,2222 mL | Preparo IV: 200 mg, completar com SF 0,9% até 10 mL finais (20 mg/mL), infundir em pelo menos 30 min | Frequência: 12/12 h na infecção usual ou 8/8 h em septicemia, meningite ou neutropenia febril","CEFEPIMA 200 MG (2,2222 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H NA INFECÇÃO USUAL — COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFEPIMA 200 MG (2,2222 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H NA SEPTICEMIA, MENINGITE OU NEUTROPENIA FEBRIL — COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefepima",0,20,72,"Dose: 1.000 mg | Aspirar: 11,1111 mL | Preparo IV: 1.000 mg, completar com SF 0,9% até 50 mL finais (20 mg/mL), infundir em pelo menos 30 min | Frequência: 12/12 h na infecção usual ou 8/8 h em septicemia, meningite ou neutropenia febril","CEFEPIMA 1.000 MG (11,1111 ML DA SOLUÇÃO DE 90 MG/ML) IV, 12/12 H NA INFECÇÃO USUAL — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFEPIMA 1.000 MG (11,1111 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H NA SEPTICEMIA, MENINGITE OU NEUTROPENIA FEBRIL — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefepima",0,41,150,"Apresentação: Mais de 40 kg. A posologia de adulto muda conforme foco, gravidade e função renal. Não extrapolar 50 mg/kg. Manter o perfil pediátrico e individualizar.","","",""],
  ["Cefepima",0,150,200,"Apresentação: Mais de 40 kg. A posologia de adulto muda conforme foco, gravidade e função renal. Não extrapolar 50 mg/kg. Manter o perfil pediátrico e individualizar.","","",""],
  ["Cefepima",1,20,72,"Dose: 1.000 mg | Aspirar: 6,25 mL | Preparo IV: 1.000 mg, completar com SF 0,9% até 50 mL finais (20 mg/mL), infundir em pelo menos 30 min | Frequência: 12/12 h na infecção usual ou 8/8 h em septicemia, meningite ou neutropenia febril","CEFEPIMA 1.000 MG (6,25 ML DA SOLUÇÃO DE 160 MG/ML) IV, 12/12 H NA INFECÇÃO USUAL — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN || CEFEPIMA 1.000 MG (6,25 ML DA SOLUÇÃO DE 160 MG/ML) IV, 8/8 H NA SEPTICEMIA, MENINGITE OU NEUTROPENIA FEBRIL — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ceftazidima",0,4,2,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Ceftazidima",0,20,72,"Dose: 666,6667 – 1.000 mg | Aspirar: 7,4074 – 11,1111 mL | IV · menor dose: 666,6667 mg, completar com SF 0,9% até 33,3333 mL finais (20 mg/mL), infundir em pelo menos 30 min | IV · maior dose: 1.000 mg, completar com SF 0,9% até 50 mL finais (20 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Total/dia: 2.000 – 3.000 mg","CEFTAZIDIMA 666,6667 MG (7,4074 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 33,3333 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFTAZIDIMA 1.000 MG (11,1111 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Ceftazidima",0,60,180,"Dose: 2.000 mg | Aspirar: 22,2222 mL | Preparo IV: 2.000 mg, Preparo com 2 frascos de 1.000 mg. Aspirar só o volume calculado. completar com SF 0,9% até 100 mL finais (20 mg/mL), infundir em pelo menos 30 min | Frequência: 8/8 h | Total/dia: 6.000 mg","CEFTAZIDIMA 2.000 MG (22,2222 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H — PREPARO COM 2 FRASCOS DE 1.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 100 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefotaxima",0,3,1,"Dose: 75 – 150 mg | Aspirar: 0,3472 – 0,6944 mL | IV · menor dose: 75 mg, completar com SF 0,9% até 3,75 mL finais (20 mg/mL), infundir em pelo menos 20 min | IV · maior dose: 150 mg, completar com SF 0,9% até 7,5 mL finais (20 mg/mL), infundir em pelo menos 20 min | Frequência: 6/6 h | Total/dia: 300 – 600 mg","CEFOTAXIMA 75 MG (0,3472 ML DA SOLUÇÃO DE 216 MG/ML) IV, 6/6 H — COMPLETAR COM SF 0,9% ATÉ 3,75 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 20 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFOTAXIMA 150 MG (0,6944 ML DA SOLUÇÃO DE 216 MG/ML) IV, 6/6 H — COMPLETAR COM SF 0,9% ATÉ 7,5 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 20 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefotaxima",0,20,72,"Dose: 500 – 1.000 mg | Aspirar: 2,3148 – 4,6296 mL | IV · menor dose: 500 mg, completar com SF 0,9% até 25 mL finais (20 mg/mL), infundir em pelo menos 20 min | IV · maior dose: 1.000 mg, completar com SF 0,9% até 50 mL finais (20 mg/mL), infundir em pelo menos 20 min | Frequência: 6/6 h | Total/dia: 2.000 – 4.000 mg","CEFOTAXIMA 500 MG (2,3148 ML DA SOLUÇÃO DE 216 MG/ML) IV, 6/6 H — COMPLETAR COM SF 0,9% ATÉ 25 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 20 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA || CEFOTAXIMA 1.000 MG (4,6296 ML DA SOLUÇÃO DE 216 MG/ML) IV, 6/6 H — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 20 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Cefotaxima",0,70,180,"Apresentação: Cetazima a partir de 50 kg ou dos 13 anos. Conferir a posologia de adulto conforme foco e gravidade. Manter o perfil pediátrico e individualizar.","","",""],
  ["Vancomicina",0,3,1,"Dose: 30 mg | Aspirar: 0,6 mL | Esquema usual: 30 mg, completar com SF 0,9% até 6 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 30 MG (0,6 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, COMPLETAR COM SF 0,9% ATÉ 6 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,5,2.9,"Dose: 50 mg | Aspirar: 1 mL | Esquema usual: 50 mg, completar com SF 0,9% até 10 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,5,3,"Dose: 50 – 75 mg | Aspirar: 1 – 1,5 mL | Esquema usual: 50 mg, completar com SF 0,9% até 10 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | MRSA invasivo a partir de 3 meses: 75 mg, completar com SF 0,9% até 15 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL || VANCOMICINA 75 MG (1,5 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — MRSA INVASIVO A PARTIR DE 3 MESES, COMPLETAR COM SF 0,9% ATÉ 15 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,40,null,"Dose: 400 – 600 mg | Aspirar: 8 – 12 mL | Esquema usual: 400 mg, completar com SF 0,9% até 80 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | MRSA invasivo a partir de 3 meses: 600 mg, Preparo com 2 frascos de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 120 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","","",""],
  ["Vancomicina",0,20,72,"Dose: 200 – 300 mg | Aspirar: 4 – 6 mL | Esquema usual: 200 mg, completar com SF 0,9% até 40 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | MRSA invasivo a partir de 3 meses: 300 mg, completar com SF 0,9% até 60 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, COMPLETAR COM SF 0,9% ATÉ 40 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL || VANCOMICINA 300 MG (6 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — MRSA INVASIVO A PARTIR DE 3 MESES, COMPLETAR COM SF 0,9% ATÉ 60 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,50,144,"Dose: 500 – 750 mg | Aspirar: 10 – 15 mL | Esquema usual: 500 mg, completar com SF 0,9% até 100 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | MRSA invasivo a partir de 3 meses: 750 mg, Preparo com 2 frascos de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 150 mL finais (5 mg/mL), infundir em pelo menos 75 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 500 MG (10 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, COMPLETAR COM SF 0,9% ATÉ 100 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL || VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — MRSA INVASIVO A PARTIR DE 3 MESES, PREPARO COM 2 FRASCOS DE 500 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 150 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 75 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,51,150,"Dose: 510 – 750 mg | Aspirar: 10,2 – 15 mL | Esquema usual: 510 mg, Preparo com 2 frascos de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 102 mL finais (5 mg/mL), infundir em pelo menos 60 min, máximo de 10 mg/min, acompanhar AUC e função renal | MRSA invasivo a partir de 3 meses: 750 mg, Preparo com 2 frascos de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 150 mL finais (5 mg/mL), infundir em pelo menos 75 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 510 MG (10,2 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — ESQUEMA USUAL, PREPARO COM 2 FRASCOS DE 500 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 102 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL || VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — MRSA INVASIVO A PARTIR DE 3 MESES, PREPARO COM 2 FRASCOS DE 500 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 150 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 75 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Vancomicina",0,150,200,"Dose: 750 mg | Aspirar: 15 mL | MRSA invasivo a partir de 3 meses: 750 mg, Preparo com 2 frascos de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 150 mL finais (5 mg/mL), infundir em pelo menos 75 min, máximo de 10 mg/min, acompanhar AUC e função renal | Frequência: 6/6 h","VANCOMICINA 750 MG (15 ML DA SOLUÇÃO DE 50 MG/ML) IV, 6/6 H — MRSA INVASIVO A PARTIR DE 3 MESES, PREPARO COM 2 FRASCOS DE 500 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 150 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 75 MIN, MÁXIMO DE 10 MG/MIN, ACOMPANHAR AUC E FUNÇÃO RENAL","",""],
  ["Meropenem",0,5,2,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Meropenem",0,5,3,"Dose: 50 – 100 mg | Aspirar: 1 – 2 mL | IV · menor dose: 50 mg, completar com SF 0,9% até 5 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | IV · maior dose: 100 mg, completar com SF 0,9% até 10 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | Frequência: 8/8 h","MEROPENEM 50 MG (1 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 5 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO || MEROPENEM 100 MG (2 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO","",""],
  ["Meropenem",0,20,72,"Dose: 200 – 400 mg | Aspirar: 4 – 8 mL | IV · menor dose: 200 mg, completar com SF 0,9% até 20 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | IV · maior dose: 400 mg, completar com SF 0,9% até 40 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | Frequência: 8/8 h","MEROPENEM 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 20 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO || MEROPENEM 400 MG (8 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 40 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO","",""],
  ["Meropenem",0,51,150,"Apresentação: Meronem acima de 50 kg ou a partir dos 13 anos. Conferir a posologia de adulto para a indicação e função renal. Manter o perfil pediátrico e individualizar.","","",""],
  ["Meropenem — meningite",0,5,3,"Dose: 200 mg | Aspirar: 4 mL | Preparo IV: 200 mg, completar com SF 0,9% até 20 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | Frequência: 8/8 h","MEROPENEM 200 MG (4 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 20 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO","",""],
  ["Meropenem — meningite",0,20,72,"Dose: 800 mg | Aspirar: 16 mL | Preparo IV: 800 mg, Preparo com 2 frascos de 500 mg ou 1 frasco de 1.000 mg. Aspirar só o volume calculado. completar com SF 0,9% até 80 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | Frequência: 8/8 h","MEROPENEM 800 MG (16 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — PREPARO COM 2 FRASCOS DE 500 MG OU 1 FRASCO DE 1.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 80 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO","",""],
  ["Meropenem — meningite",0,51,150,"Dose: 2.000 mg | Aspirar: 40 mL | Preparo IV: 2.000 mg, Preparo com 4 frascos de 500 mg ou 2 frascos de 1.000 mg. Aspirar só o volume calculado. completar com SF 0,9% até 200 mL finais (10 mg/mL), infundir em pelo menos 30 min, ver função renal e uso de valproato | Frequência: 8/8 h","MEROPENEM 2.000 MG (40 ML DA SOLUÇÃO DE 50 MG/ML) IV, 8/8 H — PREPARO COM 4 FRASCOS DE 500 MG OU 2 FRASCOS DE 1.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 200 ML FINAIS (10 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, VER FUNÇÃO RENAL E USO DE VALPROATO","",""],
  ["Piperacilina + tazobactam",0,11,23,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Piperacilina + tazobactam",0,11,24,"Dose: 1.100 mg | Aspirar: 6,325 mL | Preparo IV: 1.100 mg, completar com SF 0,9% até 27,5 mL finais (40 mg/mL), infundir em pelo menos 30 min, dose e concentração em piperacilina, esquema abdominal | Frequência: 8/8 h","PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA) 1.100 MG (6,325 ML DO TAZOCIN 4,5 G RECONSTITUÍDO COM 20 ML, CERCA DE 23 ML FINAIS) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 27,5 ML FINAIS (40 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, DOSE E CONCENTRAÇÃO EM PIPERACILINA, ESQUEMA ABDOMINAL · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA","",""],
  ["Piperacilina + tazobactam",0,20,72,"Dose: 2.000 mg | Aspirar: 11,5 mL | Preparo IV: 2.000 mg, completar com SF 0,9% até 50 mL finais (40 mg/mL), infundir em pelo menos 30 min, dose e concentração em piperacilina, esquema abdominal | Frequência: 8/8 h","PIPERACILINA + TAZOBACTAM (DOSE EM PIPERACILINA) 2.000 MG (11,5 ML DO TAZOCIN 4,5 G RECONSTITUÍDO COM 20 ML, CERCA DE 23 ML FINAIS) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (40 MG/ML), INFUNDIR EM PELO MENOS 30 MIN, DOSE E CONCENTRAÇÃO EM PIPERACILINA, ESQUEMA ABDOMINAL","",""],
  ["Piperacilina + tazobactam",0,41,150,"Apresentação: Tazocin acima de 40 kg ou a partir dos 13 anos. Confirmar a posologia de adulto, o intervalo e a função renal. Manter o perfil pediátrico e individualizar.","","",""],
  ["Ampicilina + sulbactam",0,3,0,"Apresentação: Fora da faixa deste esquema.","","",""],
  ["Ampicilina + sulbactam",0,3,1,"Dose: 112,5 mg | Aspirar: 0,3 mL | Bula brasileira · soma: 112,5 mg, completar com SF 0,9% até 3,75 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 450 mg","AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 112,5 MG (0,3 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA BRASILEIRA · SOMA, COMPLETAR COM SF 0,9% ATÉ 3,75 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ampicilina + sulbactam",0,8,11.9,"Dose: 300 mg | Aspirar: 0,8 mL | Bula brasileira · soma: 300 mg, completar com SF 0,9% até 10 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 1.200 mg","AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 300 MG (0,8 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA BRASILEIRA · SOMA, COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ampicilina + sulbactam",0,8,12,"Dose: 300 – 600 mg | Aspirar: 0,8 – 1,6 mL | Bula brasileira · soma: 300 mg, completar com SF 0,9% até 10 mL finais (30 mg/mL), infundir em pelo menos 30 min | Bula americana · soma, idade ≥ 1 ano e peso < 40 kg: 600 mg, completar com SF 0,9% até 20 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 1.200 – 2.400 mg","AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 300 MG (0,8 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA BRASILEIRA · SOMA, COMPLETAR COM SF 0,9% ATÉ 10 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN || AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 600 MG (1,6 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA AMERICANA · SOMA, IDADE ≥ 1 ANO E PESO < 40 KG, COMPLETAR COM SF 0,9% ATÉ 20 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ampicilina + sulbactam",0,20,72,"Dose: 750 – 1.500 mg | Aspirar: 2 – 4 mL | Bula brasileira · soma: 750 mg, completar com SF 0,9% até 25 mL finais (30 mg/mL), infundir em pelo menos 30 min | Bula americana · soma, idade ≥ 1 ano e peso < 40 kg: 1.500 mg, completar com SF 0,9% até 50 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 3.000 – 6.000 mg","AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 750 MG (2 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA BRASILEIRA · SOMA, COMPLETAR COM SF 0,9% ATÉ 25 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN || AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 1.500 MG (4 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA AMERICANA · SOMA, IDADE ≥ 1 ANO E PESO < 40 KG, COMPLETAR COM SF 0,9% ATÉ 50 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ampicilina + sulbactam",0,70,180,"Dose: 2.625 mg | Aspirar: 7 mL | Bula brasileira · soma: 2.625 mg, Preparo com 2 frascos de 1.500 mg ou 1 frasco de 3.000 mg. Aspirar só o volume calculado. completar com SF 0,9% até 87,5 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 10.500 mg","AMPICILINA + SULBACTAM (DOSE TOTAL DA ASSOCIAÇÃO) 2.625 MG (7 ML DA SOLUÇÃO DE 375 MG/ML) IV, 6/6 H — BULA BRASILEIRA · SOMA, PREPARO COM 2 FRASCOS DE 1.500 MG OU 1 FRASCO DE 3.000 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 87,5 ML FINAIS (30 MG/ML), INFUNDIR EM PELO MENOS 30 MIN","",""],
  ["Ampicilina + sulbactam",0,20,null,"Dose: 750 – 1.500 mg | Aspirar: 2 – 4 mL | Bula brasileira · soma: 750 mg, completar com SF 0,9% até 25 mL finais (30 mg/mL), infundir em pelo menos 30 min | Bula americana · soma, idade ≥ 1 ano e peso < 40 kg: 1.500 mg, completar com SF 0,9% até 50 mL finais (30 mg/mL), infundir em pelo menos 30 min | Frequência: 6/6 h | Total/dia: 3.000 – 6.000 mg","","",""],
  ["Amicacina",0,12,12,"Dose: 90 mg | Aspirar: 0,36 mL | IM · 90 mg: sem diluição, conferir volume máximo por sítio | Preparo IV: 90 mg, completar com SF 0,9% até 18 mL finais (5 mg/mL), infundir em pelo menos 60 min, confirmar função renal e nível sérico | Frequência: 12/12 h | Se 8/8 h: 60 mg por dose (0,24 mL), se IV completar com SF 0,9% até 12 mL finais, infundir em 60 min | Total/dia (12/12 h): 180 mg","AMICACINA 90 MG (0,36 ML DA SOLUÇÃO DE 250 MG/ML) IV, 12/12 H — COMPLETAR COM SF 0,9% ATÉ 18 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, CONFIRMAR FUNÇÃO RENAL E NÍVEL SÉRICO || AMICACINA 90 MG (0,36 ML DA SOLUÇÃO DE 250 MG/ML) IM, 12/12 H — SEM DILUIÇÃO, CONFERIR VOLUME MÁXIMO POR SÍTIO","",""],
  ["Amicacina",0,101,200,"Dose: 750 mg | Aspirar: 3 mL | Preparo IV: 750 mg, Preparo com 2 ampolas de 500 mg. Aspirar só o volume calculado. completar com SF 0,9% até 150 mL finais (5 mg/mL), infundir em pelo menos 60 min, confirmar função renal e nível sérico | Frequência: 12/12 h | Se 8/8 h: 500 mg por dose (2 mL), se IV completar com SF 0,9% até 100 mL finais, infundir em 60 min | Total/dia (12/12 h): 1.500 mg","AMICACINA 750 MG (3 ML DA SOLUÇÃO DE 250 MG/ML) IV, 12/12 H — PREPARO COM 2 AMPOLAS DE 500 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 150 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, CONFIRMAR FUNÇÃO RENAL E NÍVEL SÉRICO","",""],
  ["Amicacina",1,20,72,"Dose: 150 mg | Aspirar: 3 mL | Preparo IV: 150 mg, Preparo com 2 ampolas de 100 mg. Aspirar só o volume calculado. completar com SF 0,9% até 30 mL finais (5 mg/mL), infundir em pelo menos 60 min, confirmar função renal e nível sérico | Frequência: 12/12 h | Se 8/8 h: 100 mg por dose (2 mL), se IV completar com SF 0,9% até 20 mL finais, infundir em 60 min | Total/dia (12/12 h): 300 mg","AMICACINA 150 MG (3 ML DA SOLUÇÃO DE 50 MG/ML) IV, 12/12 H — PREPARO COM 2 AMPOLAS DE 100 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 30 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, CONFIRMAR FUNÇÃO RENAL E NÍVEL SÉRICO","",""],
  ["Metronidazol injetável",0,12,12,"Dose: 90 mg | Volume: 18 mL | Frequência: 8/8 h","METRONIDAZOL 90 MG (18 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — BOLSA DE 5 MG/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML/MIN. DESCARTAR A SOBRA","",""],
  ["Metronidazol injetável",0,40,143.9,"Dose: 300 mg | Volume: 60 mL | Frequência: 8/8 h","METRONIDAZOL 300 MG (60 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — BOLSA DE 5 MG/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML/MIN. DESCARTAR A SOBRA","",""],
  ["Metronidazol injetável",0,40,144,"Dose: 300 mg | Volume: 60 mL | Frequência: 8/8 h","METRONIDAZOL 300 MG (60 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — BOLSA DE 5 MG/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML/MIN. DESCARTAR A SOBRA","",""],
  ["Metronidazol injetável",0,67,100,"Dose: 500 mg | Volume: 100 mL | Frequência: 8/8 h","METRONIDAZOL 500 MG (100 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — BOLSA DE 5 MG/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML/MIN. DESCARTAR A SOBRA","",""],
  ["Metronidazol injetável",0,150,200,"Dose: 500 mg | Volume: 100 mL | Frequência: 8/8 h","METRONIDAZOL 500 MG (100 ML DA SOLUÇÃO DE 5 MG/ML) IV, 8/8 H — BOLSA DE 5 MG/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML/MIN. DESCARTAR A SOBRA","",""],
  ["Metronidazol injetável",0,20,null,"Dose: 150 mg | Volume: 30 mL | Frequência: 8/8 h","","",""],
  ["Aciclovir injetável",0,20,72,"Dose: 200 – 300 mg | Aspirar: 8 – 12 mL | HSV mucocutâneo em imunossuprimido: 200 mg, completar com SF 0,9% até 40 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Encefalite por HSV: 300 mg, Preparo com 2 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 60 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Frequência: 8/8 h","ACICLOVIR 200 MG (8 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — HSV MUCOCUTÂNEO EM IMUNOSSUPRIMIDO, COMPLETAR COM SF 0,9% ATÉ 40 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL || ACICLOVIR 300 MG (12 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — ENCEFALITE POR HSV, PREPARO COM 2 FRASCOS DE 250 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 60 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL","",""],
  ["Aciclovir injetável",0,40,143.9,"Dose: 400 – 600 mg | Aspirar: 16 – 24 mL | HSV mucocutâneo em imunossuprimido: 400 mg, Preparo com 2 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 80 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Encefalite por HSV: 600 mg, Preparo com 3 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 120 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Frequência: 8/8 h","ACICLOVIR 400 MG (16 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — HSV MUCOCUTÂNEO EM IMUNOSSUPRIMIDO, PREPARO COM 2 FRASCOS DE 250 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 80 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL || ACICLOVIR 600 MG (24 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — ENCEFALITE POR HSV, PREPARO COM 3 FRASCOS DE 250 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 120 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL","",""],
  ["Aciclovir injetável",0,40,144,"Dose: 200 – 400 mg | Aspirar: 8 – 16 mL | HSV mucocutâneo em imunossuprimido: 200 mg, completar com SF 0,9% até 40 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Encefalite por HSV: 400 mg, Preparo com 2 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 80 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Frequência: 8/8 h","ACICLOVIR 200 MG (8 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — HSV MUCOCUTÂNEO EM IMUNOSSUPRIMIDO, COMPLETAR COM SF 0,9% ATÉ 40 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL || ACICLOVIR 400 MG (16 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — ENCEFALITE POR HSV, PREPARO COM 2 FRASCOS DE 250 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 80 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL","",""],
  ["Aciclovir injetável",0,150,100,"Dose: 1.000 mg | Aspirar: 40 mL | HSV mucocutâneo em imunossuprimido ou Encefalite por HSV · teto atingido, conferir: 1.000 mg, Preparo com 4 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 200 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Frequência: 8/8 h","ACICLOVIR 1.000 MG (40 ML DA SOLUÇÃO DE 25 MG/ML) IV, 8/8 H — HSV MUCOCUTÂNEO EM IMUNOSSUPRIMIDO OU ENCEFALITE POR HSV · TETO ATINGIDO, CONFERIR, PREPARO COM 4 FRASCOS DE 250 MG. ASPIRAR SÓ O VOLUME CALCULADO. COMPLETAR COM SF 0,9% ATÉ 200 ML FINAIS (5 MG/ML), INFUNDIR EM PELO MENOS 60 MIN, HIDRATAR E CONFIRMAR FUNÇÃO RENAL","",""],
  ["Aciclovir injetável",0,20,null,"Dose: 200 – 300 mg | Aspirar: 8 – 12 mL | HSV mucocutâneo em imunossuprimido: 200 mg, completar com SF 0,9% até 40 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Encefalite por HSV: 300 mg, Preparo com 2 frascos de 250 mg. Aspirar só o volume calculado. completar com SF 0,9% até 60 mL finais (5 mg/mL), infundir em pelo menos 60 min, hidratar e confirmar função renal | Frequência: 8/8 h","","",""]
];
const LOTE6_FIXO = {
  "Cefaclor": {"cat":"Antibióticos VO","via":"VO","ap":["Suspensão 250 mg/5 mL (50 mg/mL)","Suspensão 375 mg/5 mL (75 mg/mL)"],"rx":["Cefaclor 250 mg/5 mL, suspensão oral","Cefaclor 375 mg/5 mL, suspensão oral"],"tags":[],"marcas":["Ceclor"],"idade":[1,1]},
  "Doxiciclina — febre maculosa": {"cat":"Antibióticos VO","via":"VO","ap":["Comprimido solúvel de 100 mg"],"rx":["Doxiciclina 100 mg, comprimido solúvel"],"tags":["Suspeita de febre maculosa: começar já, em qualquer idade, sem esperar exame"],"marcas":["Vibramicina"],"idade":[null]},
  "Rifampicina — contato de meningite": {"cat":"Antibióticos VO","via":"VO","ap":["Contato de doença meningocócica (2 dias)","Contato de doença invasiva por H. influenzae b (4 dias)"],"rx":["Rifampicina 20 mg/mL, suspensão oral","Rifampicina 20 mg/mL, suspensão oral"],"tags":[],"marcas":["Rifaldin"],"idade":[1,1]},
  "Cefazolina": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Kefazol IV 1 g com 10 mL de água para injetáveis, cerca de 94 mg/mL antes da diluição"],"rx":[""],"tags":[],"marcas":["Kefazol","Fazolon"],"idade":[1]},
  "Cefepima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1 g + 10 mL de AD (≈ 90 mg/mL)","Frasco 2 g + 10 mL de AD (≈ 160 mg/mL)"],"rx":["",""],"tags":["Neutropenia febril: a mesma dose a cada 8 horas"],"marcas":["Clocef","Unifepim"],"idade":[2,2]},
  "Ceftazidima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Fortaz 1 g com 10 mL de água para injetáveis, cerca de 90 mg/mL. Conferir a marca antes de aspirar"],"rx":[""],"tags":[],"marcas":["Kefadim","Ceftazidon","Cefazima"],"idade":[3]},
  "Cefotaxima": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Cetazima 1 g com 4 mL de água para injetáveis, volume final de 4,63 mL (216 mg/mL). Conferir a marca"],"rx":[""],"tags":["Volume calculado para 1 g reconstituído com 10 mL: com os 4 mL do diluente que vem na caixa a solução fica bem mais concentrada"],"marcas":["Clafordil","Cetazima"],"idade":[1]},
  "Vancomicina": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Novamicin 500 mg com 10 mL de água para injetáveis. Concentração nominal de 50 mg/mL, conferir volume final da marca e diluir antes de infundir"],"rx":[""],"tags":["Máximo de 10 mg/min e de 5 mg/mL. Mínimo de 60 min por dose, 75 min para 750 mg. Nunca em bólus","Abaixo de 3 meses: só 10 mg/kg (informe a idade)"],"marcas":["Vancocina CP","Vancoson","Novamicin"],"idade":[1]},
  "Meropenem": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)"],"rx":[""],"tags":[],"marcas":["Meronem"],"idade":[3]},
  "Meropenem — meningite": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 500 mg + 10 mL ou 1 g + 20 mL de AD (≈ 50 mg/mL)"],"rx":[""],"tags":[],"marcas":["Meronem"],"idade":[3]},
  "Piperacilina + tazobactam": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 4,5 g (4 g de piperacilina + 0,5 g de tazobactam) + 20 mL (volume final ≈ 23 mL; ≈ 174 mg/mL de piperacilina)"],"rx":[""],"tags":["Dose escrita em piperacilina: 100 mg/kg = 112,5 mg/kg da associação"],"marcas":["Tazocin"],"idade":[24]},
  "Ampicilina + sulbactam": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 1,5 g + 3,2 mL ou 3 g + 6,4 mL de AD (≈ 375 mg/mL da soma)"],"rx":[""],"tags":["Dose da soma de ampicilina e sulbactam. Não calcular só pela ampicilina","150 mg/kg/dia na bula brasileira. A opção de 300 mg/kg/dia segue a americana, idade ≥ 1 ano e peso < 40 kg"],"marcas":["Ampctan","Ulctam"],"idade":[1]},
  "Amicacina": {"cat":"Antibióticos IV/IM","via":"IV / IM","ap":["Ampola 250 mg/mL (500 mg/2 mL)","Ampola 50 mg/mL (100 mg/2 mL)"],"rx":["",""],"tags":["Confira a ampola (50 ou 250 mg/mL); abaixo de 10 kg, usar a de 50 mg/mL"],"marcas":[],"idade":[1,1]},
  "Metronidazol injetável": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Bolsa 500 mg/100 mL (5 mg/mL)"],"rx":[""],"tags":["A partir de 12 anos a bula dá 500 mg (1 bolsa) de 8/8 h sem falar em peso; o cartão mantém 7,5 mg/kg até o teto de 500 mg","Menores de 4 meses: esquema próprio, com dose de ataque (ver observação)"],"marcas":["Metronack","Hidazol","Endonidazol"],"idade":[4]},
  "Aciclovir injetável": {"cat":"Antibióticos IV/IM","via":"IV","ap":["Frasco 250 mg + 10 mL de AD ou SF (25 mg/mL)"],"rx":[""],"tags":["Antes dos 3 meses, seguir o protocolo específico de herpes neonatal","Doses por peso distintas da bula brasileira, confirmar protocolo e peso de dosagem em obesidade","Infusão de pelo menos 1 h a no máximo 5 mg/mL. Hidratar e ajustar pela função renal"],"marcas":["Uni-Vir"],"idade":[3]}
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
  /* 1) Fotografia do conteúdo revisado em 23/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  compara("lote6-esperado.json", await page.evaluate(fotoLote2, LOTE6), 300, "lote 6: classe, via, idade mínima, apresentações, doses, linhas de conduta e receitas dos 15 itens batem com o conteúdo revisado");
  compara("lote6-textos.json", await page.evaluate(fotoTextosLote3, LOTE6), 120, "lote 6: cuidados, fonte, não verificado, nomes comerciais e regra de dose batem com o conteúdo revisado");

  // A conta refeita compara o cálculo interno. O arredondamento da exibição tem teste próprio (testeQuatroAjustes).
  await page.evaluate(()=>{window.enxugarOriginal=enxugarNumeros;enxugarNumeros=t=>t;});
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
    arg.EXATO.forEach(x => { alvoSel[x[0]]=0;apSel[x[0]]=x[1];const m = efetivo(ped(x[0]), x[1]), it = m.rx ? itemReceita(m, x[2], x[3]) : { titulo: "", texto: "" }, onde = x[0] + " [" + x[1] + "] " + x[2] + " kg, " + x[3] + " m: ";
      [[cartao(m, x[2], x[3]), x[4], "cartão"], [linhasPSped(m, x[2], x[3]).join(" || "), x[5], "conduta"], [it.titulo, x[6], "título"], [it.texto, x[7], "receita"]].forEach(q => { if (q[0] !== q[1]) sai.exato.push(onde + q[2] + " «" + q[0] + "»"); });delete alvoSel[x[0]];delete apSel[x[0]]; });
    sai.nExato = arg.EXATO.length;
    // Dados de catálogo e trechos essenciais do preparo.
    sai.fixo = [];
    nomes.forEach(n => { const m0 = ped(n), F = arg.FIXO[n] || {}, ks = aps(m0);
      const tem = {cat:m0.cat,via:m0.via,ap:m0.aps?m0.aps.map(a=>a.rot):[m0.apres],rx:ks.map(k=>efetivo(m0,k).rx?.nome||""),tags:m0.tags||[],marcas:marcasDe(m0),idade:ks.map(k=>efetivo(m0,k).idadeMin??null)};
      if (Object.keys(F).sort().join() !== Object.keys(tem).sort().join()) sai.fixo.push(n + ": campos da lista " + Object.keys(F).join());
      Object.keys(tem).forEach(c => { if (JSON.stringify(tem[c]) !== JSON.stringify(F[c])) sai.fixo.push(n + ": " + c + " " + JSON.stringify(tem[c])); });
      const fr = arg.OBS[n]; if (!fr || !fr.length) sai.fixo.push(n + ": sem frases de cuidados na lista"); else fr.forEach(f => { if (m0.obs.indexOf(f) < 0) sai.fixo.push(n + ": cuidados sem «" + f + "»"); });
      if(!REVISAO_DA_DOSE[n]?.[2]?.length||!m0.fonte)sai.fixo.push(n+" sem referência");

      [m0.obs, m0.fonte, m0.nv == null ? "x" : m0.nv, m0.apres || "x"].concat(m0.tags || [], (m0.aps || []).map(a => a.rot)).forEach(s => { if (!s || /\s{2}|^\s|\s$/.test(s)) sai.fixo.push(n + ": texto vazio ou com espaço sobrando «" + String(s).slice(0, 30) + "»"); }); });
    Object.keys(arg.MADU).forEach(n => { const a = ADULTO.filter(x => x.nome === n); if (a.length !== 1 || JSON.stringify(marcasDe(a[0])) !== JSON.stringify(arg.MADU[n])) sai.fixo.push("adulto " + n + ": marcas " + JSON.stringify(a.map(marcasDe))); });
    /* c) as contas refeitas aqui com a tabela escrita à mão, de 3 a 150 kg (de 0,5 em 0,5), nas idades dos degraus: dose, volume, total do dia, intervalo alternativo, regra escrita e linha da conduta */
    sai.conta=[];sai.nConta=0;
    const fora=(a,w,i)=>a===1&&w>40||a===3&&(w>=50||i>=156)||a===5&&(w>50||i>=156)||
      a===6&&w<50&&i>=156||a===7&&(w>40||i>=156);
    const par=(t="")=>{const m=(t||"").match(/^([\d.,]+)(?: – ([\d.,]+))? /);return m?[num(m[1]),num(m[2]||m[1])]:[];};
    const perto=(x,y)=>Math.abs(x-y)<.000051;
    const certo=(r,a,b)=>perto(r[0],a)&&perto(r[1],b);
    const erro=(...it)=>{if(sai.conta.length<60)sai.conta.push(it.join(" "));};
    INJ.forEach((n,j)=>{
      const [min,max,teto,conc,cf,tempo,h,idade]=arg.TAB[j];
      conc.forEach((c,k)=>{
        const m=efetivo(ped(n),k);
        if(m.idadeMin!==idade||Math.abs(m.conc-c)>1e-9||m.concFinal!==cf&&j!==10)erro(n,k,"campos");
        for(const i of [0,.5,1,2,2.9,3,4,11.9,12,23.9,24,36,60,143.9,144,155.9,156,215])for(let w=3;w<=150;w+=.5){
          sai.nConta++;
          const ls=linhasPSped(m,w,i),rot=[n,k,i,w];
          if(i<idade||j===9&&k===0&&w<10||fora(j,w,i)){
            if(ls.length)erro(...rot,"opção fora da faixa");
            continue;
          }
          let a=min,b=max;
          if(j===4){if(i<3)b=10; if(i>=156)a=15;}
          if(j===8&&(i<12||w>=40))b=37.5;
          if(j===11&&i>=144){a=5;b=10;}
          a=Math.min(w*a,teto);b=Math.min(w*b,teto);
          const cart=calcular(m,w,i).linhas,campos=Object.fromEntries(cart);
          if(!certo(par(campos.Dose),a,b)||!certo(par(campos.Aspirar||campos.Volume),a/c,b/c))erro(...rot,"dose ou volume",campos.Dose,campos.Aspirar);
          if(!campos["Frequência"]?.includes(h+"/"+h+" h"))erro(...rot,"intervalo",campos["Frequência"]);
          const total=cart.find(x=>x[0].startsWith("Total/dia"))?.[1];
          if([0,2,3,8,9].includes(j)&&!certo(par(total),a*24/h,b*24/h))erro(...rot,"total",total);
          if(j===0||j===9) {
            const freq=j===0?6:8,alt=campos["Se "+freq+"/"+freq+" h"]||"";
            const x=a*freq/h,y=b*freq/h;
            if(!certo(par(alt),x,y)||!certo(par(alt.split("(")[1]),x/c,y/c)||!certo(par(alt.split("até ")[1]),x/cf,y/cf))erro(...rot,"alternativa",alt);
          }
          const doses=a===b?[a]:[a,b],iv=ls.filter(l=>/ IV,/.test(l));
          if(iv.length!==(j===1?2:doses.length))erro(...rot,"linhas IV",iv.length,doses.length);
          iv.forEach((l,e)=>{
            const d=doses[j===1?0:e],q=l.match(/ ([\d.,]+) MG \(([\d.,]+) ML /),f=l.match(/ATÉ ([\d.,]+) ML FINAIS \(([\d.,]+) MG\/ML\), INFUNDIR EM PELO MENOS (\d+) MIN/);
            const tt=j===4?Math.max(60,Math.ceil(d/10)):tempo,hh=j===1&&e===1?8:h;
            if(!q||!perto(num(q[1]),d)||!perto(num(q[2]),d/c)||!l.includes(" IV, "+hh+"/"+hh+" H"))erro(...rot,"linha",l);
            if(j===10?!/BOLSA DE 5 MG\/ML PRONTA, INFUNDIR EM 30 MIN, SEM EXCEDER 5 ML\/MIN/.test(l):
              !f||!perto(num(f[1]),d/cf)||num(f[2])!==cf||+f[3]!==tt)erro(...rot,"infusão",l);
            if(j===11&&a!==b&&!(e===0?/HSV MUCOCUTÂNEO/:/ENCEFALITE/).test(l))erro(...rot,"indicação",l);
          });
        }
      });
    });
    const dx=efetivo(ped(ORAIS[1]),0);
    for(let p=30;p<=1500;p++){
      const w=p/10,d=w>=45?100:w*2.2, m=itemReceita(dx,w,60).texto;
      const q=m.match(/imediatamente ([\d,]+) mL \(([\d,]+) mg\)/);
      sai.nConta++;
      if(!perto(num(linha(dx,w,60,"Dose").split(" ")[0]),d))erro("doxi",w,"dose");
      if(w>=45?!m.startsWith("Tomar 1 comprimido (100 mg)"):q?(
         !perto(num(q[1])*10,num(q[2]))||Math.abs(num(q[2])-d)>d*.05+1e-7||!/100 mg em 10 mL/.test(m)||!/Descartar o restante/.test(m)):
         (!/^\[conferir volume/.test(m)||Math.abs(Math.round(d)-d)<=d*.05+1e-8))erro("doxi",w,m);
      for(const k of [0,1]){
        sai.nConta++;
        const alvo=Math.min((k?20:10)*w,600),v=Math.round(alvo/2+1e-9)/10;
        const t=itemReceita(efetivo(ped(ORAIS[2]),k),w,60).texto,m=t.match(/Dar ([\d,]+) mL \(([\d,]+) mg\)/);
        if(!m||num(m[1])!==v||!perto(num(m[2]),v*20)||!(k?/1 vez ao dia por 4 dias/:/12 em 12 horas por 2 dias \(4 doses\)/).test(t))erro("rifampicina",w,k,t);
      }
    }
    const cf=ped("Cefaclor");sai.cefaclor=[];sai.nCef=0;
    for(const k of [0,1])for(const al of [0,1])for(const du of [0,1]){
      alvoSel[cf.nome]=al;durSel[cf.nome]=du;
      const n=k?2:3,cc=k?75:50,dias=du?7:10;
      for(let p=30;p<=800;p++){
        sai.nCef++;
        const w=p/10,alvo=Math.min((al?20:40)*w,1000),it=itemReceita(efetivo(cf,k),w,24);
        const q=it.texto.match(/^Dar ([\d,]+) mL por via oral de (8 em 8|12 em 12) horas, 1 hora antes ou 2 horas depois das refeições, por (10|7) dias\.$/);
        const tit=it.titulo.match(/^Cefaclor (250|375) mg\/5 mL, suspensão oral — ([\d.,]+) mL no total$/);
        const viavel=Array.from({length:69},(_,j)=>(j+1)*15).some(v=>v<=40*w+1e-7&&v<=1000&&v>=Math.min(20*w,990)-1e-7&&Math.abs(v-alvo)<=alvo*.05+1e-7);
        if(!q&&it.texto.startsWith("[o volume arredondado")&&!viavel)continue;
        const v=q&&num(q[1]),dia=v*n*cc;
        if(!q||!tit||Math.abs(dia-alvo)>alvo*.05+1e-6||dia>Math.min(40*w,1000)+1e-6||+q[3]!==dias||(q[2]==="8 em 8")!==(k===0)||(tit[1]==="250")!==(k===0)||!perto(num(tit[2]),v*n*dias))sai.cefaclor.push([k,al,du,w,it.texto]);
      }
    }
    delete alvoSel[cf.nome];delete durSel[cf.nome];
    sai.cefaclorOpc=JSON.stringify([cf.rx.alvos,cf.rx.durs]);
    const t3=itemReceita(efetivo(cf,0),3,1);sai.cefaclor3=t3.titulo+" :: "+t3.texto;


























































    /* d) varredura de idade (sem idade e de 0 a 215 meses) em 8 pesos: textos sem lixo; injetável sem receita e com linha de conduta a partir da idade mínima; oral com receita e sem conduta */
    sai.varre = []; sai.nVarre = 0; sai.nLinhas = 0;
    const pesos = [3, 7.4, 10.5, 18, 24.6, 33, 52, 80, 120, 150], idades = [null, 0.5, 143.9], lixo = /undefined|NaN|null|Infinity|\s{2}|^\s|\s$/;
    for (let i = 0; i < 216; i++) idades.push(i);
    nomes.forEach(n => { const m0 = ped(n), oral = ORAIS.indexOf(n) >= 0; aps(m0).forEach(k => { const im = arg.FIXO[n].idade[k], m = efetivo(m0, k), pedeIdade = im != null || n === "Aciclovir injetável";
      idades.forEach(id => pesos.forEach(w => { const c = cartao(m, w, id), ps = linhasPSped(m, w, id), onde = n + " [" + k + "] " + w + " kg, " + id + " m";
        sai.nVarre++;
        if (!c || lixo.test(c) || ps.some(l => !l || lixo.test(l) || l !== l.toUpperCase())) { sai.varre.push(onde + ": texto estranho «" + c + " § " + ps.join(" || ") + "»"); return; }
        if (oral) { const t = itemReceita(m, w, id); if (!t.titulo || !t.texto || lixo.test(t.titulo + "§" + t.texto)) sai.varre.push(onde + ": receita estranha «" + t.titulo + " :: " + t.texto + "»"); return; }
        const semLinha = (id == null && pedeIdade) || (id != null && (id < 1 || (im != null && id < im))) || INJ.indexOf(n)===9&&k===0&&w<10 || fora(INJ.indexOf(n),w,id);
        if (semLinha !== (ps.length === 0)) sai.varre.push(onde + ": " + ps.length + " linha(s) de conduta");
        sai.nLinhas += ps.length; })); }); });
    /* e) degraus de idade */
    sai.degraus = [];
    nomes.forEach(n => { const m0 = ped(n); aps(m0).forEach(k => { alvoSel[n]=0;const m = efetivo(m0, k), d = []; let ant = null; apSel[n] = k; selecionados[n] = true;
      for (let i = 0; i < 216; i++) { const s = [20, 40].map(w => cartao(m, w, i) + "§" + linhasCatalogoPed(m, w, i).join("|") + "§" + (m.rx ? itemReceita(m,w,i).texto : "")).join("§§"); if (ant != null && s !== ant) d.push(i); ant = s; }
      delete selecionados[n]; delete apSel[n]; delete alvoSel[n];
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
    const doxi=ped("Doxiciclina — febre maculosa");
    medidasConfirmadas[doxi.nome]=medidaFracionada(doxi,20,72).id;
    sai.partes = partesReceita(20, 72).map(p => p.titulo + " :: " + p.texto);
    delete medidasConfirmadas[doxi.nome];
    ORAIS.forEach(k => delete selecionados[k]);
    return sai;
  }, { L: LOTE6, EXATO: LOTE6_EXATO, FIXO: LOTE6_FIXO, OBS: LOTE6_OBS, TAB: LOTE6_TAB, DEGRAUS: LOTE6_DEGRAUS, MADU: LOTE6_MARCAS_ADULTO });
  await page.evaluate(()=>{enxugarNumeros=window.enxugarOriginal;});
  checa("lote 6: " + LOTE6_EXATO.length + " cenários de regressão (cartão, linha da conduta, título e texto da receita; idade mínima, tetos e casos sem idade)", r.exato.length === 0 && r.nExato === 84, r.nExato + " linhas; " + r.exato.slice(0, 4).join(" || "));
  checa("lote 6: classe, via, apresentação, avisos, nomes comerciais, idade mínima, título da receita, frases dos cuidados e fonte iguais às listas escritas à mão; marcas do adulto sem registro inativo", r.fixo.length === 0, r.fixo.slice(0, 6).join(" || "));
  checa("lote 6: dose, volume, frequência, linha da conduta, total do dia, volume final, velocidade e intervalo alternativo conferem com a conta refeita no teste pela tabela escrita à mão, de 3 a 150 kg e nas idades dos degraus (doxiciclina e rifampicina incluídas)", r.conta.length === 0 && r.nConta === 78753, r.nConta + " contas, " + r.conta.length + " erradas: " + r.conta.slice(0, 5).join(" || "));
  checa("lote 6: sem idade e de 0 a 17 anos (com 15 dias e 143,9 meses), em 10 pesos de 3 a 150 kg, textos sem lixo; injetável só ganha linha dentro dos limites do modelo; oral tem receita", r.varre.length === 0 && r.nVarre === 19 * 219 * 10 && r.nLinhas === 37463, r.nVarre + " casos, " + r.nLinhas + " linhas de conduta; " + r.varre.slice(0, 4).join(" || "));
  checa("lote 6: cefaclor com as duas doses (40 e 20 mg/kg/dia) e as duas durações (10 e 7 dias) na receita, de 3 a 80 kg, dentro da margem do modelo e respeitando o teto, e total em mL sem erro de arredondamento (0,8 mL x 3 x 10 = 24 mL)", r.cefaclor.length === 0 && r.nCef === 8 * 771 && r.cefaclorOpc === JSON.stringify([[[40, "40 mg/kg/dia — otite e casos graves"], [20, "20 mg/kg/dia — demais infecções"]], [[10, "10 dias"], [7, "7 dias"]]]) && r.cefaclor3 === "Cefaclor 250 mg/5 mL, suspensão oral — 24 mL no total :: Dar 0,8 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 10 dias.", r.cefaclor.length + " de " + r.nCef + ": " + r.cefaclor.slice(0, 4).join(" || ") + " / " + r.cefaclorOpc + " / " + r.cefaclor3);
  checa("lote 6: cartão, conduta e receita só mudam nas idades da lista de degraus", r.degraus.length === 0, r.degraus.slice(0, 6).join(" || "));
  checa("lote 6: os 12 injetáveis não têm receita e ganham botão de conduta; os 3 orais têm receita de uso oral e não ganham botão de conduta", r.estr.length === 0, r.estr.join(", "));
  checa("lote 6: os 3 orais ficam juntos depois da cefadroxila e os 12 injetáveis depois da penicilina cristalina, antes dos anti-histamínicos", r.ordem === "true,true,true,true,true,true,true,true,true,true,true,true,true,true,true / Cefadroxila; Penicilina benzatina; Penicilina cristalina; Dexclorfeniramina", r.ordem);
  checa("lote 6: nenhuma classe nova na Pediatria (a de infusão contínua veio no lote 9 e a de neurologia no lote 10)", r.cats === "Antibióticos VO | Antibióticos IV/IM // Analgésicos | Antibióticos VO | Antibióticos IV/IM | Anti-histamínicos | Antieméticos | Corticoides | Inalatórios | Respiratório | Sedação e intubação | Emergência | Infusão contínua | Hidratação | Outros | Neurologia | Olhos, ouvidos e pele", r.cats);
  checa("lote 6: a Pediatria passa a 126 itens (152 com os 5 do lote 8, os 8 do lote 9, os 8 do lote 10 e os 5 do lote 12); tópicos (13) não mudam e o adulto tem 359 (340 até o lote 6, mais 14 do lote 7, 4 do lote 8 e a clomipramina; item novo entra na lista do seu lote e na fotografia)", r.n === "152/13/359", r.n);
  checa("lote 6: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 6: a receita do cefaclor avisa a idade mínima abaixo de 1 mês, e só abaixo", r.aviso === "true,false", r.aviso);
  checa("lote 6: a busca na Pediatria acha cada item pelo nome comercial com registro ativo (e não acha mais por Flagyl, Zovirax e Amicilon nos injetáveis: Zovirax só acha o aciclovir oral do lote 10)", r.busca === "ceclor = Cefaclor | vibramicina = Doxiciclina — febre maculosa | rifaldin = Rifampicina — contato de meningite | kefazol = Cefazolina | clocef = Cefepima | kefadim = Ceftazidima | clafordil = Cefotaxima | vancoson = Vancomicina | meronem = Meropenem; Meropenem — meningite | tazocin = Piperacilina + tazobactam | ampctan = Ampicilina + sulbactam | metronack = Metronidazol injetável | uni-vir = Aciclovir injetável | flagyl = Metronidazol — giardíase; Metronidazol — amebíase | zovirax = Aciclovir — varicela; Aciclovir — gengivoestomatite herpética | amicilon = ", r.busca);
  checa("lote 6, os três antibióticos orais saem numa só parte com volume, concentração e duração",r.partes.length===1&&/^Receita :: USO ORAL\n\n1\) Cefaclor 250 mg\/5 mL.*159 mL no total\n   Dar 5,3 mL .*10 dias\.\n\n2\) Doxiciclina 100 mg, comprimido solúvel\n   Usar apenas.*4,4 mL \(44 mg\).*Descartar o restante.*\n\n3\) Rifampicina 20 mg\/mL.*\n   Agitar bem. Dar 10 mL \(200 mg\).*4 doses/.test(r.partes[0]),JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "kefadim"); await page.waitForTimeout(250);
  let c = await item(page, /^Ceftazidima/);
  const L1 = "CEFTAZIDIMA 666 MG (7,4 ML DA SOLUÇÃO DE 90 MG/ML) IV, 8/8 H — COMPLETAR COM SF 0,9% ATÉ 33,34 ML FINAIS (20 MG/ML), INFUNDIR EM PELO MENOS 30 MIN · VOLUME TEÓRICO. CONFERIR GRADUAÇÃO DO DISPOSITIVO E DOSE EFETIVA";
  checa("ceftazidima na tela (20 kg, 6 anos): achada pela marca, com dose, nomes comerciais, botão de conduta e sem botão de receita", /667 – 1\.000 mg/.test(await c.innerText()) && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Kefadim, Ceftazidon, Cefazima (confira forma e concentração)." && (await c.locator(".pslinha").innerText()) === L1 && (await c.locator(".bloco button", { hasText: "+ Conduta" }).isEnabled()) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, (await c.innerText()).slice(0, 600));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  checa("ceftazidima: a linha entra na conduta da Ficha", (await page.evaluate(() => ficha.cd)).split("\n").pop() === L1, await page.evaluate(() => ficha.cd));
  await page.fill("#idade", ""); await page.fill("#busca", "uni-vir"); await page.waitForTimeout(250);
  c = await item(page, /^Aciclovir injetável/);
  checa("aciclovir injetável exige idade",await c.locator(".bloco button",{hasText:"+ Conduta"}).isDisabled()&&/Informe a idade/.test(await c.innerText())&&/12 anos/.test(await c.innerText()));
  await page.fill("#idade", "13"); await page.waitForTimeout(250);
  c = page.locator("#det .card.med");
  checa("aciclovir IV em 13 anos e 20 kg usa 100 mg para HSV mucocutâneo e 200 mg na encefalite",/^ACICLOVIR 100 MG \(4 ML .*HSV MUCOCUTÂNEO.*20 ML FINAIS.*60 MIN/.test(await c.locator(".pslinha").innerText())&&/200 MG \(8 ML .*ENCEFALITE.*40 ML FINAIS.*60 MIN/.test((await c.locator(".opcoesPS label").allTextContents()).join()),await c.innerText());
  await page.fill("#idade", "1"); await page.fill("#busca", "tazocin"); await page.waitForTimeout(250);
  c = await item(page, /^Piperacilina \+ tazobactam/);
  checa("piperacilina + tazobactam na tela com 1 ano: etiqueta vermelha de idade mínima de 2 anos e botão de conduta desligado", (await c.locator(".tag.danger").allInnerTexts()).join(" | ").includes("ABAIXO da idade mínima: 2 anos") && (await c.locator(".bloco button", { hasText: "+ Conduta" }).isDisabled()), (await c.locator(".tag").allInnerTexts()).join(" | "));
  await page.fill("#idade", "6"); await page.fill("#busca", "vibramicina"); await page.waitForTimeout(250);
  c = await item(page, /^Doxiciclina — febre maculosa/);
  checa("doxiciclina em 20 kg com preparo para dose fracionada, 44 mg em 4,4 mL",/44 mg \(2,2 mg\/kg\)/.test(await c.innerText())&&/4,4 mL/.test(await c.innerText())&&/começar já/.test(await c.innerText())&&!await c.locator("button",{hasText:"+ Conduta"}).count());
  await c.locator(".medidaOral input").check();
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("doxiciclina na receita com o volume de Campinas, descarte e reavaliação",/^USO ORAL\n\n1\) Doxiciclina 100 mg, comprimido solúvel\n   Usar apenas.*100 mg em 10 mL.*4,4 mL \(44 mg\).*12 horas.*3 dias após o fim da febre.*Descartar o restante/.test(rx),rx);
  await page.fill("#busca", "ceclor"); await page.waitForTimeout(250);
  c = await item(page, /^Cefaclor/);
  const selDose=c.locator(".opcoesRx label"),selDur=c.locator(".opcoesDuracao label");
  checa("cefaclor na tela: dose e duração disponíveis por toque", (await selDose.allTextContents()).join(" | ") === "40 mg/kg/dia — otite e casos graves | 20 mg/kg/dia — demais infecções" &&
    (await selDur.allTextContents()).join(" | ")==="10 dias | 7 dias", (await selDose.allInnerTexts()).join(" | "));
  await selDose.nth(1).click();
  await selDur.nth(1).click();
  await page.locator("#det .card.med .bloco button", { hasText: "+ Receita" }).click();
  const rx2 = await page.inputValue("#rxTexto");
  checa("cefaclor (20 kg): escolher 20 mg/kg/dia e 7 dias muda a receita para 2,7 mL de 8/8 h, 56,7 mL no total", /^USO ORAL\n\n1\) Cefaclor 250 mg\/5 mL, suspensão oral — 56,7 mL no total\n   Dar 2,7 mL por via oral de 8 em 8 horas, 1 hora antes ou 2 horas depois das refeições, por 7 dias\./.test(rx2), JSON.stringify(rx2));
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
/* Regressão de via, apresentação, faixas, conduta e nomes comerciais. Checagens independentes adiante. */
const LOTE7_EXATO = {
  "Ceftazidima": ["IV / IM","Frasco-ampola 1 g (pó)","Dose usual: 1 g a cada 8 h ou 2 g a cada 12 h | Infecção grave, imunossuprimido ou neutropênico: 2 g a cada 8 h (ou a cada 12 h), máximo usual de 6 g/dia | Infecção urinária e infecções menos graves: 500 mg–1 g a cada 12 h","CEFTAZIDIMA 1 G (1 FR + AD 10 ML) + SF 0,9% 100 ML EV EM 30 MIN | CEFTAZIDIMA 2 G (2 FR DE 1 G, CADA UM + AD 10 ML) + SF 0,9% 100 ML EV EM 30 MIN","Kefadim, Ceftazidon, Cefazima"],
  "Cefotaxima": ["IV / IM","Cetazima 1 g ou 500 mg, pó e diluente","Infecção não complicada: 1 g a cada 12 h | Vários patógenos de sensibilidade alta a moderada · bula: 1–2 g a cada 12 h | Risco de vida · bula: 2–3 g a cada 6–8 h, máximo de 12 g/dia","CEFOTAXIMA 1 G (CETAZIMA, 1 FR COM 4 ML DE ÁGUA PARA INJETÁVEIS) EV EM 3–5 MIN | CEFOTAXIMA 2 G (CETAZIMA, 2 FR DE 1 G) EM SF 0,9% 40 ML EV EM 20 MIN","Clafordil, Cetazima"],
  "Cefuroxima injetável": ["IV / IM","Frasco-ampola 750 mg (pó)","Dose usual: 750 mg a cada 8 h | Infecção grave: 1,5 g a cada 8 h (a cada 6 h se houver risco de vida) | Profilaxia cirúrgica: 1,5 g IV na indução da anestesia","CEFUROXIMA 750 MG (1 FR) + AD 8 ML EV LENTO EM 3–5 MIN | CEFUROXIMA 1,5 G (2 FR DE 750 MG, CADA UM + AD 8 ML) EV LENTO EM 3–5 MIN","Keroxime, Monocef"],
  "Amoxicilina + clavulanato injetável": ["IV","Frasco-ampola 1 g + 200 mg (pó); também 500 mg + 100 mg","Dose: 1,2 g (1 g + 200 mg) a cada 8 h; a cada 6 h nas infecções mais graves | Profilaxia cirúrgica: 1,2 g na indução da anestesia; até 4 doses em 24 h nas cirurgias longas","AMOXICILINA + CLAVULANATO 1,2 G (CLAVULIN IV 1 FR COM 20 ML DE ÁGUA PARA INJETÁVEIS) EV LENTO EM 3–4 MIN | AMOXICILINA + CLAVULANATO 1,2 G (CLAVULIN IV 1 FR COM 20 ML DE ÁGUA PARA INJETÁVEIS) + SF 0,9% 100 ML EV EM 30–40 MIN","Doclaxin"],
  "Ertapenem": ["IV / IM","Frasco-ampola 1 g (pó)","Dose: 1 g 1 vez ao dia | Depuração de creatinina ≤ 30 mL/min: 500 mg 1 vez ao dia | Profilaxia em cirurgia colorretal: 1 g IV em dose única, 1 hora antes da incisão","ERTAPENEM 1 G (HALLER, 1 FR COM 10 ML DE ÁGUA PARA INJETÁVEIS), RETIRAR 10 ML DA BOLSA DE SF 0,9% DE 50 ML E TRANSFERIR O MEDICAMENTO PARA A BOLSA, EV EM PELO MENOS 30 MIN A CADA 24 H SE DEPURAÇÃO > 30 ML/MIN | ERTAPENEM 1 G (1 FR COM 3,2 ML DE LIDOCAÍNA 1% SEM VASOCONSTRITOR) IM PROFUNDA, NUNCA IV, A CADA 24 H SE DEPURAÇÃO > 30 ML/MIN E SEM CONTRAINDICAÇÃO À LIDOCAÍNA","Invanz"],
  "Imipenem + cilastatina": ["IV","Frasco-ampola 500 mg + 500 mg (pó)","Infecção grave por germe sensível: 500 mg a cada 6 h | Risco de vida ou menor sensibilidade: 1 g a cada 8 h. A cada 6 h somente se peso ≥ 80 kg e função renal preservada, com avaliação da infectologia | Máximo: O menor entre 50 mg/kg/dia e 4 g/dia. Abaixo de 70 kg ou disfunção renal, individualizar antes de prescrever","IMIPENEM + CILASTATINA 500 MG + 500 MG (1 FR EM 100 ML DE SF 0,9%) EV EM 30 MIN A CADA 6 H, SÓ COM FUNÇÃO RENAL NORMAL | IMIPENEM + CILASTATINA 1 G + 1 G (2 FR, 100 ML DE SF 0,9% POR FRASCO, 200 ML NO TOTAL) EV EM 40–60 MIN A CADA 8 H, PARA MENOR SENSIBILIDADE E FUNÇÃO RENAL NORMAL","Tiepem, Imicil, Penexil"],
  "Teicoplanina": ["IV / IM","Targocid 200 mg ou 400 mg. Usar toda a ampola de 3 mL de água para injetáveis do produto","Ataque: 400 mg IV a cada 12 h, por 3 doses | Manutenção: 400 mg IV ou IM 1 vez ao dia | Infecção grave (sepse, osso e articulação, endocardite, pneumonia grave): o ataque de 400 mg a cada 12 h pode ir até 4 dias (8 doses) | Acima de 85 kg: 6 mg/kg por dose, em vez de 400 mg | Queimado grave infectado ou endocardite por S. aureus: manutenção de até 12 mg/kg IV | Osso, articulação e endocardite (texto europeu): 12 mg/kg a cada 12 h por 3 a 5 doses e depois 12 mg/kg 1 vez ao dia; acompanhar a creatinina (dados de segurança limitados)","TEICOPLANINA 400 MG (TARGOCID 400 MG, PREPARAR 1 FR COM O DILUENTE PRÓPRIO DE 3 ML POR FRASCO E ASPIRAR 3 ML NO TOTAL), COMPLETAR COM SF 0,9% ATÉ 100 ML FINAIS (4 MG/ML) EV EM 30 MIN, A CADA 12 H POR 3 DOSES DE ATAQUE. REVER NÍVEL SÉRICO E PROTOCOLO DO FOCO | TEICOPLANINA 400 MG (TARGOCID 400 MG, PREPARAR 1 FR COM O DILUENTE PRÓPRIO DE 3 ML POR FRASCO E ASPIRAR 3 ML NO TOTAL), COMPLETAR COM SF 0,9% ATÉ 100 ML FINAIS (4 MG/ML) EV EM 30 MIN, MANUTENÇÃO A CADA 24 H APÓS ATAQUE, SE FUNÇÃO RENAL PRESERVADA. REVER NÍVEL SÉRICO E PROTOCOLO DO FOCO","Targocid, Bactomax, Teicoston, Koplan, Teiplan"],
  "Linezolida injetável": ["IV","Bolsa ou frasco 600 mg/300 mL (2 mg/mL)","Dose: 600 mg a cada 12 h | Duração: 10–14 dias; enterococo resistente à vancomicina: 14–28 dias","LINEZOLIDA 600 MG (300 ML) EV EM 30–120 MIN, DE 12/12 H","Zyvox, Lynoz, Lizbi"],
  "Polimixina B": ["IV","Frasco-ampola 500.000 unidades internacionais (pó)","SBI · grave · fora de bula: Ataque de 20.000 unidades internacionais/kg. Manutenção de 12.500–15.000 unidades internacionais/kg a cada 12 h. Não ultrapassar 2.000.000 unidades internacionais (200 mg) em dose única, inclusive no ataque | Bula ABL: 15.000–25.000 unidades internacionais/kg no total por dia, máximo de 25.000 unidades internacionais/kg/dia. Não combinar esquemas | Insuficiência renal: Bula orienta reduzir. Consenso internacional desaconselha redução sistemática. Decidir com infectologia e farmácia clínica","","Polixil B, Poly B, Polycid, Spox"],
  "Sulfametoxazol + trimetoprima injetável": ["IV","Ampola de 5 mL com 400 mg + 80 mg (80 mg/mL + 16 mg/mL)","Pneumocistose moderada a grave no HIV · PCDT: 15–20 mg/kg/dia de trimetoprima IV em doses a cada 6–8 h, total de 21 dias. Bula brasileira traz até 20 mg/kg/dia de 6/6 h por 14 dias | Bula nacional · outras infecções sensíveis sem via oral: Padrão de 10 mL a cada 12 h (160 mg de TMP por dose). Casos particularmente graves, 15 mL a cada 12 h (240 mg de TMP por dose). Não usar esse esquema para pneumocistose | Limite do rótulo americano: 60 mL/dia (960 mg de TMP). O PCDT não especifica esse teto no esquema de pneumocistose. Se ultrapassado, discutir antes de administrar","","Bac-Sulfitrin"],
  "Moxifloxacino injetável": ["IV","Bolsa ou frasco 400 mg/250 mL (1,6 mg/mL)","Dose: 400 mg 1 vez ao dia","MOXIFLOXACINO 400 MG (1 BOLSA DE 250 ML) EV EM 60 MIN, 1X/DIA","Moxicris"],
  "Linezolida": ["VO","Comprimido 600 mg","Dose: 600 mg a cada 12 h | Duração: 10–14 dias; enterococo resistente à vancomicina: 14–28 dias","","Adiloz"],
  "Moxifloxacino": ["VO","Comprimido 400 mg","Dose: 400 mg 1 vez ao dia | Duração (bula): exacerbação de bronquite crônica: 5 dias; sinusite: 7 dias; pele não complicada: 7 dias; pneumonia: 10 dias","","Avalox, Praiva, Neumosin, Madun"],
  "Rifampicina — contato de meningite": ["VO","Cápsula 300 mg ou suspensão oral 20 mg/mL","Doença meningocócica: 10 mg/kg por dose, até 600 mg, a cada 12 h por 2 dias (4 doses) | Haemophilus influenzae b: A partir de 18 anos, 600 mg uma vez ao dia por 4 dias | Alternativas · meningococo: Ceftriaxona 250 mg IM em dose única, preferida na gestação. Ciprofloxacino 500 mg VO em dose única a partir de 18 anos se protocolo e sensibilidade permitirem, evitar na gestação | Hib · contraindicação à rifampicina: Ceftriaxona 1 g IM ou IV a cada 24 h por 2 dias","","Rifaldin"]
};



























































/* Trechos dos cuidados que não podem sumir nem mudar de número: preparo, tempo de infusão, ajuste renal e contraindicações. */
const LOTE7_OBS = {
  "Ceftazidima": ["1 g com 10 mL","IV direta em 3 a 5 min","pelo menos 50 mL por 1 g","15 a 30 min","31–50 mL/min","Fortaz IM","1 g com 3 mL","5 mL/min"],
  "Cefotaxima": ["Cetazima","1 g com 4 mL","500 mg com 2 mL","3–5 min","2 g em 40 mL por 20 min","até 4 mL por local","bicarbonato","2 g a cada 8 h"],
  "Cefuroxima injetável": ["750 mg","pelo menos 6 mL","3 a 5 min","1,5 g com 15 mL","50–100 mL","10–20 mL/min","6 g/dia","750 mg com 3 mL","750 mg por local"],
  "Amoxicilina + clavulanato injetável": ["nunca IM","1,2 g com 20 mL","20,9 mL finais","até 20 min","3 a 4 min","diluir em 100 mL","10–30 mL/min","600 mg a cada 12 h","600 mg a cada 24 h"],
  "Ertapenem": ["1 g com 10 mL","Retirar 10 mL","50 mL de SF","pelo menos 30 min","3,2 mL de lidocaína 1%","nunca IV","14 dias IV ou 7 dias IM","valproato","Pseudomonas"],
  "Imipenem + cilastatina": ["≥ 70 kg","> 70 mL/min","10 mL por vez","100 mL","Não infundir a suspensão","500 mg em 20–30 min","40–60 min","valproato","meningite"],
  "Teicoplanina": ["3 a 5 min","30 min","4º dia","5º","40–60 mL/min","metade","um terço","400 mg","Monitorar níveis"],
  "Linezolida injetável": ["30 a 120 min","aditivos","ceftriaxona","MAO","2 semanas","hemograma semanal","Não duplicar as vias"],
  "Polimixina B": ["colistimetato","500.000 unidades internacionais com 2 mL","300–500 mL","por frasco","60 min","bloqueio neuromuscular","nefrotoxicidade"],
  "Sulfametoxazol + trimetoprima injetável": ["5 mL em 125 mL","10 mL em 250 mL","15 mL em 500 mL","30–60 min","90 min","até 6 h","5 mL em 75 mL","até 2 h","15–30 mL/min","15 mL/min","potássio"],
  "Moxifloxacino injetável": ["60 min","nunca em bólus","QT","hipocalemia","hipomagnesemia","Evitar quinolona"],
  "Linezolida": ["inibidor da MAO","2 semanas","hemograma semanal","Não duplicar as vias"],
  "Moxifloxacino": ["2 horas antes","4 horas depois","antiácidos","QT","hipocalemia","Evitar quinolona"],
  "Rifampicina — contato de meningite": ["24 h","0,1 mL","ceftriaxona","gestação","menores de 2 anos","60 kg","20 mg/mL","30 min antes","2 h após","1 h antes"]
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
  "Linezolida": "Linezolida 600 mg, comprimido [atm] 600 mg 12/12 h por 10 dias => Tomar 1 comprimido de 600 mg por via oral de 12 em 12 horas por 10 dias. Fazer controle de sangue semanal conforme orientação. | 600 mg 12/12 h por 14 dias => Tomar 1 comprimido de 600 mg por via oral de 12 em 12 horas por 14 dias. Fazer controle de sangue semanal conforme orientação.",
  "Moxifloxacino": "Cloridrato de moxifloxacino 400 mg, comprimido [atm] 400 mg 1x/dia por 7 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias. Tomar pelo menos 2 horas antes ou 4 horas depois de antiácidos, ferro ou zinco. | 400 mg 1x/dia por 10 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 10 dias. Tomar pelo menos 2 horas antes ou 4 horas depois de antiácidos, ferro ou zinco. | 400 mg 1x/dia por 5 dias => Tomar 1 comprimido por via oral 1 vez ao dia por 5 dias. Tomar pelo menos 2 horas antes ou 4 horas depois de antiácidos, ferro ou zinco.",
  "Rifampicina — contato de meningite": "Rifampicina 300 mg, cápsula [atm] Meningococo · 10 mg/kg, até 600 mg, 12/12 h por 2 dias => Tomar 2 cápsulas de 300 mg (600 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses). | Hib · 600 mg ao dia por 4 dias => Tomar 2 cápsulas de 300 mg (600 mg) por via oral, em jejum, 1 vez ao dia por 4 dias (8 cápsulas)."
};



































/* LOTE7-FIM */

async function testeLote7(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 23/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote7-esperado.json", await page.evaluate(fotoLote2, LOTE7), 130, "lote 7: classe, via, RENAME, apresentações, doses, linhas de conduta e receitas dos 14 itens batem com o conteúdo revisado");
  compara("lote7-textos.json", await page.evaluate(fotoTextosLote3, LOTE7), 100, "lote 7: indicação, cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, EXATO, OBS, RX, IND, SUSX]) => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0];
    const todos = L.INJ.concat(L.ALTA);
    sai.faltam = todos.filter(n => ADULTO.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const la = (n, w) => rascunhosPS(efetivo(adu(n)), w);
    /* 2) Regressão do conteúdo */
    sai.exato = [];
    todos.forEach(n => { const m0 = adu(n), e = EXATO[n], v = [m0.via, m0.apres, m0.fx.map(x => x.join(": ")).join(" | "), la(n, 70).join(" | "), marcasDe(m0).join(", ")];
      if (!e) { sai.exato.push(n + ": sem registro"); return; }
      ["via", "apresentação", "faixa de dose", "linhas de conduta", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.exato.push(n + " (" + c + "): veio «" + v[k].slice(0, 160) + "»"); }); });
    sai.nExato = Object.keys(EXATO).length;
    sai.obs = []; sai.nObs = 0;
    todos.forEach(n => (OBS[n] || [n + ": sem trechos"]).forEach(t => { sai.nObs++; if (adu(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.rx = L.ALTA.filter(n => { const x = adu(n).rx; return !x || x.nome + " [" + (x.ctrl || "") + "] " + x.opc.map(o => o[0] + " => " + (typeof o[1]==="function"?o[1](70):o[1])).join(" | ") !== RX[n] || (x.uso || "ORAL") !== "ORAL"; });
    sai.ind = []; sai.nInd = 0;
    Object.keys(IND).forEach(n => IND[n].forEach(t => { sai.nInd++; if ((adu(n).ind || "").indexOf(t) < 0) sai.ind.push(n + ": falta «" + t + "»"); }));
    sai.susExato = Object.keys(SUSX).filter(n => adu(n).sus !== SUSX[n]).map(n => n + ": «" + adu(n).sus + "»");
    sai.susFixo = todos.filter(n => !(n in SUSX) && ["não consta na RENAME 2024; compra hospitalar.", "o injetável não consta na RENAME 2024; compra hospitalar."].indexOf(adu(n).sus) < 0);
    const emConsulta=["Polimixina B","Sulfametoxazol + trimetoprima injetável"];
    /* 3) Estrutura */
    sai.cats = L.INJ.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ") + " // " + L.ALTA.map(n => adu(n).cat).filter((c, k, a) => a.indexOf(c) === k).join(" | ");
    sai.injComRx = L.INJ.filter(n => adu(n).rx || adu(n).aps);
    sai.semLinha = L.INJ.filter(n => temPS(adu(n)) === emConsulta.includes(n)).concat(L.ALTA.filter(n => temPS(adu(n))).map(n => n + " (oral com linha)"));
    sai.pedePeso = todos.filter(n => adu(n).exigirPeso).join(" | ");
    sai.kg = todos.filter(n => adu(n).kg).join(" | ");
    sai.semPeso = la("Polimixina B", null).length + "/" + la("Sulfametoxazol + trimetoprima injetável", null).length;
    sai.emerg = todos.filter(n => ehEmerg(adu(n).cat));
    sai.vazios = todos.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && m0.fx && m0.fx.length); });
    sai.sus = todos.map(n => { const s = adu(n).sus; return /^não consta na RENAME 2024; compra hospitalar\.$/.test(s) ? "H" : /^o injetável não consta na RENAME 2024; compra hospitalar\.$/.test(s) ? "I" : /Estratégico/.test(s) && /Básico/.test(s) ? "BE" : /componente Estratégico/.test(s) ? "E" : /componente Básico/.test(s) ? "B" : "?"; }).join("");
    sai.tags = todos.filter(n => (adu(n).tags || []).length).map(n => n + "=" + adu(n).tags.join(";")).join(" | ");
    /* A presença de alerta sobre o preparo não autoriza texto com espaços em branco na conduta. */
    sai.nv = todos.filter(n => adu(n).nv).join(" | ");
    sai.colchete = todos.filter(n => la(n, 70).some(l => /\[/.test(l))).join(" | ");
    const OK_ITEM = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "tags", "obs", "rx", "ps", "kg", "chave", "pesoMin", "exigirPeso", "nvDose", "escolhaRx", "conferenciaAtb"], OK_RX = ["nome", "ctrl", "opc", "tituloPorPeso"];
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
    sai.nv2=emConsulta.filter(n=>!adu(n).nvDose||!adu(n).nv).join("; ");
    sai.fontes=/Haller.+SES-DF.+DailyMed/.test(adu("Ertapenem").fonte) &&
      /Imicil/.test(adu("Imipenem + cilastatina").fonte+" "+adu("Imipenem + cilastatina").obs);

    sai.busca = ["invanz", "targocid", "zyvox", "adiloz", "polixil b", "bac-sulfitrin", "avalox", "doclaxin", "keroxime", "tiepem", "kefadim", "clafordil", "moxicris", "teiplan"].map(q => q + " = " + acha(q)).join(" | ");
    /* 4) Recalcular a teicoplanina. Interditar a extrapolação de esquemas unitários fixos
       de imipenem, polimixina e SMX/TMP. Peso em kg e depuração a confirmar pelo prescritor. */
    const num = s => Number(s.replace(/\./g, "").replace(",", "."));
    const teico="Teicoplanina", imip="Imipenem + cilastatina";
    sai.fora=[]; sai.nPesos=0; sai.teico=[];sai.imi=[];sai.rifa=[];sai.nRifa=0;
    const pesos = [null,69.99,70.01,84.99,85.01,133.33,133.34,199.99,200.01];
    for(let w=30;w<=300;w+=0.5)pesos.push(w);
    for(const w of pesos){
      sai.nPesos++;
      for(const n of emConsulta){
        const m=efetivo(adu(n));
        if(temPS(m)||m.rx||la(n,w).length||linhasPS(m,w).length)sai.fora.push([n,w]);
      }
      const t = la(teico,w), u = la(imip,w);
      if(t.length!==(w?2:0)||!w&&!restricaoPaciente(adu(teico),false,w,336))sai.teico.push([w,t]);
      if(u.length!==(w>=70?2:0)||w<70&&!restricaoPaciente(adu(imip),false,w,336))sai.imi.push([w,u]);
      if(w>=70&&(!/500 MG \+ 500 MG .*100 ML.*30 MIN A CADA 6 H/.test(u[0])||
        !/1 G \+ 1 G .*200 ML NO TOTAL.*40–60 MIN A CADA 8 H/.test(u[1])||
        Math.max(500*4,1000*3)>Math.min(4000,w*50)))sai.imi.push([w,u]);
      const d=w>85?6*w:400;
      t.forEach((s,k)=>{
        const r=s.match(/^TEICOPLANINA ([\d.,]+) MG .*PREPARAR (\d+) FR .*ASPIRAR ([\d.,]+) ML NO TOTAL.*ATÉ ([\d.,]+) ML FINAIS \(4 MG\/ML\) EV EM 30 MIN/);
        if(!r||Math.abs(num(r[1])-d)>1e-6||Number(r[2])!==Math.ceil(d/400)||
           Math.abs(num(r[3])-d*3/400)>.000051||Math.abs(num(r[4])-d/4)>.000051||
           !(k?/MANUTENÇÃO A CADA 24 H/:/A CADA 12 H POR 3 DOSES/).test(s))sai.teico.push([w,s]);
      });
    }
    const rif="A:Rifampicina — contato de meningite";
    selecionados[rif]=true;
    for(let op=0;op<2;op++){
      opSel[rif]=op;
      for(const w of [...pesos,59.99,60.01,33.25]){
        const t=partesReceita(w,null)[0]?.texto||"";
        sai.nRifa++;
        if(op===1) {if(!/2 cápsulas de 300 mg \(600 mg\).+1 vez ao dia por 4 dias/.test(t))sai.rifa.push([w,t]);continue;}
        if(w==null){if(!/informe o peso/.test(t)||/Tomar|Dar/.test(t))sai.rifa.push([w,t]);continue;}
        if(!/12 em 12 horas por 2 dias \(4 doses\)/.test(t))sai.rifa.push([w,t]);
        if(w>=60){if(!/2 cápsulas de 300 mg \(600 mg\)/.test(t))sai.rifa.push([w,t]);continue;}
        const g=t.match(/Dar ([\d,]+) mL \((\d+) mg\)/);
        if(!g||!t.includes("20 mg/mL, suspensão")||Math.abs(num(g[1])*20-Number(g[2]))>1e-6||
           Math.abs(Number(g[2])-10*w)>1.00001||+g[2]>600)sai.rifa.push([w,t]);
      }
    }
    opSel[rif]=0;





































    /* 5) Receita real com os três orais */
    const SEL = ["A:Linezolida", "A:Moxifloxacino", "A:Rifampicina — contato de meningite"];
    SEL.forEach(k => { selecionados[k] = true; });
    sai.partes = partesReceita(70, null).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);delete opSel[rif];
    return sai;
  }, [LOTE7, LOTE7_EXATO, LOTE7_OBS, LOTE7_RX, LOTE7_IND, LOTE7_SUS]);
  checa("lote 7: os 14 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 7: via, apresentação, faixas de dose, linhas de conduta a 70 kg e nomes comerciais conferem com a regressão revisada", r.exato.length === 0 && r.nExato === 14, r.exato.slice(0, 4).join(" || "));
  checa("lote 7: preparo, tempo de infusão, ajuste renal e contraindicações seguem nos cuidados", r.obs.length === 0 && r.nObs === 112, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || "));
  checa("lote 7: a quem cada fármaco se destina segue na indicação", r.ind.length === 0 && r.nInd === 6, r.nInd + " trechos; " + r.ind.join(" || "));
  checa("lote 7: texto da RENAME igual ao escrito à mão nos 6 itens que não usam a frase padrão, e frase padrão nos outros 8", r.susExato.length === 0 && r.susFixo.length === 0, r.susExato.concat(r.susFixo).join(" || "));
  checa("lote 7: receitas dos três orais (nome, antimicrobiano, opções e uso oral) revisadas", r.rx.length === 0, r.rx.join(", "));
  checa("lote 7, rifampicina: 10 mg/kg até 600 mg para meningococo e esquema separado para Hib",r.rifa.length===0&&r.nRifa===1106, JSON.stringify([r.nRifa,r.rifa.slice(0,2)]));
  checa("lote 7: os 11 injetáveis ficam em Antibióticos injetáveis e os 3 orais em Anti-infecciosos orais, fora das classes de emergência", r.cats === "Antibióticos injetáveis // Anti-infecciosos orais" && r.emerg.length === 0, r.cats + " / " + r.emerg.join(", "));
  checa("lote 7: injetável só tem linha quando elegível e não tem receita nem apresentações; oral tem receita e não tem linha", r.injComRx.length === 0 && r.semLinha.length === 0, r.injComRx.join(", ") + " / " + r.semLinha.join(", "));
  checa("lote 7, peso obrigatório nas linhas de imipenem e teicoplanina, demais restrições nas próprias opções",r.pedePeso==="Imipenem + cilastatina | Teicoplanina"&&r.kg==="Imipenem + cilastatina | Polimixina B | Sulfametoxazol + trimetoprima injetável"&&r.semPeso==="0/0",[r.pedePeso,r.kg,r.semPeso].join("/"));
  checa("lote 7: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 7: situação na RENAME 2024 de cada item (cefotaxima e sulfametoxazol + trimetoprima no Básico; linezolida e moxifloxacino oral no Estratégico; rifampicina nos dois; moxifloxacino e amoxicilina + clavulanato só o injetável fora; os demais fora)", r.sus === "HBHIHHHEHBIEEBE", r.sus);
  checa("lote 7: avisos em destaque: o que ertapenem, linezolida e moxifloxacino oral não cobrem e a unidade da dose em imipenem, polimixina B e sulfametoxazol + trimetoprima", r.tags === "Ertapenem=Não cobre Pseudomonas, Acinetobacter, enterococo nem estafilococo resistente à meticilina | Imipenem + cilastatina=Dose escrita em imipenem | Linezolida injetável=Não age contra Gram-negativos | Polimixina B=10.000 unidades internacionais = 1 mg de polimixina B; 1 frasco = 500.000 unidades internacionais | Sulfametoxazol + trimetoprima injetável=Dose em mg de trimetoprima: 1 ampola de 5 mL = 80 mg | Linezolida=Não age contra Gram-negativos | Moxifloxacino=Não usar em infecção urinária" && r.fichaNeg === "" && r.listaNeg === "" && r.indNeg === "", r.tags + " / " + r.fichaNeg + " / " + r.listaNeg + " / " + r.indNeg);
  checa("lote 7, identificar produto e fontes, declarar preparos dependentes de revisão", r.nv2 === ""&&r.fontes, r.nv2);
  checa("lote 7, nenhum volume incerto vira linha",!r.colchete&&r.nv==="Polimixina B | Sulfametoxazol + trimetoprima injetável",r.colchete+" / "+r.nv);
  checa("lote 7: nenhum campo fora dos que a fotografia e as listas conferem", r.camposFora.length === 0, r.camposFora.join("; "));
  checa("lote 7: os injetáveis entram juntos depois da azitromicina injetável e os orais depois do itraconazol, na ordem revisada", r.ordem === "Azitromicina injetável >  // Itraconazol > ", r.ordem);
  checa("lote 7: o adulto passa de 340 para 354 itens (359 com os 4 do lote 8 e a clomipramina), sem classe nova (28); Pediatria (152 com os lotes 8, 9, 10 e 12) e tópicos (13) não mudam (item novo entra na lista LOTE7 e na fotografia)", r.n === "152/13/359" && r.nCats === 28, r.n + " / " + r.nCats);
  checa("lote 7: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 7: a busca pelo nome comercial acha o item certo (Avalox só no comprimido; Zyvox só na bolsa; Adiloz só no comprimido)", r.busca === "invanz = Ertapenem | targocid = Teicoplanina | zyvox = Linezolida injetável | adiloz = Linezolida | polixil b = Polimixina B | bac-sulfitrin = Sulfametoxazol + trimetoprima injetável | avalox = Moxifloxacino | doclaxin = Amoxicilina + clavulanato injetável | keroxime = Cefuroxima injetável | tiepem = Imipenem + cilastatina | kefadim = Ceftazidima | clafordil = Cefotaxima | moxicris = Moxifloxacino injetável | teiplan = Teicoplanina", r.busca);
  checa("lote 7, polimixina B e sulfametoxazol com trimetoprima permanecem para consulta em todos os pesos", r.nPesos===550&&r.fora.length===0,JSON.stringify([r.nPesos,r.fora.slice(0,2)]));
  checa("lote 7, teicoplanina acima de 85 kg, 6 mg/kg em Targocid 400 mg/3 mL, 4 mg/mL em 30 min",r.teico.length===0,JSON.stringify(r.teico.slice(0,2)));
  checa("lote 7, imipenem e cilastatina, 70 kg e limites diários",r.imi.length===0,JSON.stringify(r.imi.slice(0,2)));
  checa("lote 7, receita dos três orais, com escolha explícita de profilaxia", JSON.stringify(r.partes)===JSON.stringify(["Receita :: USO ORAL\n\n1) Linezolida 600 mg, comprimido\n   Tomar 1 comprimido de 600 mg por via oral de 12 em 12 horas por 10 dias. Fazer controle de sangue semanal conforme orientação.\n\n2) Cloridrato de moxifloxacino 400 mg, comprimido\n   Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias. Tomar pelo menos 2 horas antes ou 4 horas depois de antiácidos, ferro ou zinco.\n\n3) Rifampicina 300 mg, cápsula\n   Tomar 2 cápsulas de 300 mg (600 mg) por via oral, em jejum, de 12 em 12 horas por 2 dias (4 doses)."]),JSON.stringify(r.partes));


  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "polixil b"); await page.waitForTimeout(250);
  let c = await item(page, /^Polimixina B/);
  let t = await c.innerText();
  checa("polimixina B na tela, sem peso: nomes comerciais, somente consulta e aviso da unidade, sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Polixil B, Poly B, Polycid, Spox (confira forma e concentração)." && /Somente consulta/.test(t) && /2\.000\.000 unidades internacionais/.test(t) && /10\.000 unidades internacionais = 1 mg de polimixina B/.test(t) && (await c.locator(".pslinha").count()) === 0, t.slice(0, 500));
  await page.fill("#peso", "70"); await page.waitForTimeout(250);
  c = await item(page, /^Polimixina B/);
  checa("polimixina B, 70 kg, sem conduta automática", /Somente consulta/.test(await c.innerText()) && (await c.locator(".bloco button",{hasText:"+ Conduta"}).count())===0);
  await page.fill("#busca", "bac-sulfitrin"); await page.waitForTimeout(250);
  c = await item(page, /^Sulfametoxazol \+ trimetoprima injetável/);
  t = await c.innerText();
  checa("sulfametoxazol + trimetoprima injetável, conferir preparo e tempo", /Dose em mg de trimetoprima/.test(t) && /Somente consulta/.test(t) && (await c.locator(".bloco button",{hasText:"+ Conduta"}).count())===0,t.slice(0,300));
  checa("sulfametoxazol + trimetoprima: o tempo incerto impede gerar linha", !/SULFAMETOXAZOL/.test(await page.evaluate(()=>ficha.cd)));
  await page.fill("#busca", "invanz"); await page.waitForTimeout(250);
  c = await item(page, /^Ertapenem/);
  await c.locator(".maisPS summary").click(); // Conferir a alternativa IM e a linha IV na lista completa.
  t = await c.innerText();
  checa("ertapenem na tela: achado pela marca, com as duas linhas (IV e IM), ajuste renal e sem botão de receita", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Invanz (confira forma e concentração)." && /ERTAPENEM 1 G \(HALLER, 1 FR COM 10 ML.+RETIRAR 10 ML.+50 ML.+EV EM PELO MENOS 30 MIN A CADA 24 H/.test(t) && /3,2 ML DE LIDOCAÍNA 1% SEM VASOCONSTRITOR\) IM PROFUNDA, NUNCA IV/.test(t) && /500 mg 1 vez ao dia/.test(t) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 0, t.slice(0, 700));
  await page.fill("#busca", "moxifloxacino"); await page.waitForTimeout(250);
  const nomes = (await page.locator("#rol .it .nm").allInnerTexts()).join(" | ");
  c = await item(page, /^Moxifloxacino injetável/);
  checa("moxifloxacino na busca: comprimido, injetável e colírio; o injetável aparece só com a marca da bolsa (Moxicris), sem as marcas do comprimido", nomes === "Moxifloxacino | Moxifloxacino injetável | Moxifloxacino colírio" && (await c.locator(".marcas").innerText()) === "Nomes comerciais: Moxicris (confira forma e concentração)." && /MOXIFLOXACINO 400 MG \(1 BOLSA DE 250 ML\) EV EM 60 MIN, 1X\/DIA/.test(await c.innerText()), nomes + " / " + (await c.innerText()).slice(0, 300));
  await page.fill("#busca", "adiloz"); await page.waitForTimeout(250);
  c = await item(page, /^Linezolida/);
  checa("linezolida oral na tela: achada pela marca Adiloz, com botão de receita e sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Adiloz (confira forma e concentração)." && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".pslinha").count()) === 0, (await c.innerText()).slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("linezolida oral: a receita sai como uso oral, 1 comprimido de 12 em 12 horas por 10 dias", rx === "USO ORAL\n\n1) Linezolida 600 mg, comprimido\n   Tomar 1 comprimido de 600 mg por via oral de 12 em 12 horas por 10 dias. Fazer controle de sangue semanal conforme orientação.", JSON.stringify(rx));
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
/* Estrutura, indicação, conteúdo e 55 exemplos para regressão. Não usar a foto para calcular os limites. */
const LOTE8_AD = {
  "Sulfato ferroso": ["Urinário e ginecológico","VO","Comprimido de 40 mg de ferro elementar. FURP solução oral de 25 mg/mL de ferro, 1 mg por gota.","Adulto · tratamento pelo PCDT: 120 mg de ferro/dia VO (3 comprimidos de 40 mg/dia) | Alternativa · BSG: 50–100 mg de ferro em dose única diária. Com comprimidos de 40 mg, 2 juntos = 80 mg. Considerar dias alternados se intolerância | Idoso: O PCDT descreve 15 mg/dia. Individualizar e selecionar forma que permita a dose. Não fracionar o comprimido revestido | Gestação · anemia confirmada: PCDT 60–200 mg/dia de ferro com 400 mcg/dia de ácido fólico. A bula do comprimido FURP prevê 80–120 mg/dia na gestação. Individualizar com pré-natal | Gestação e pós-parto · profilaxia: 40 mg/dia da confirmação ao fim da gravidez, e até o 3º mês após parto ou aborto, conforme PNSF","FURP-Sulfato Ferroso","consta na RENAME 2024 (componente Básico).","Sulfato ferroso, comprimido revestido com 40 mg de ferro elementar :: Tratamento · PCDT, 120 mg/dia => Tomar 1 comprimido por via oral a cada 8 horas. Engolir inteiro com água, de preferência em jejum. Separar de outros medicamentos por pelo menos 2 horas e da levotiroxina por pelo menos 4 horas. Repetir hemograma em até 4 semanas e retornar para ajuste. Guardar fora do alcance das crianças. | Tratamento · dose única de 80 mg/dia => Tomar 2 comprimidos juntos por via oral 1 vez ao dia. Engolir inteiro com água, de preferência em jejum. Separar de outros medicamentos por pelo menos 2 horas e da levotiroxina por pelo menos 4 horas. Repetir hemograma em até 4 semanas e retornar para ajuste. Guardar fora do alcance das crianças. | Intolerância · 80 mg em dias alternados => Tomar 2 comprimidos juntos por via oral em dias alternados (um dia sim, um dia não). Engolir inteiro com água, de preferência em jejum. Separar de outros medicamentos por pelo menos 2 horas e da levotiroxina por pelo menos 4 horas. Repetir hemograma em até 4 semanas e retornar para ajuste. Guardar fora do alcance das crianças. | Prevenção · gestante, pós-parto ou pós-aborto => Tomar 1 comprimido inteiro por via oral 1 vez ao dia, da confirmação da gravidez até o terceiro mês após o parto ou aborto. Separar de levotiroxina por pelo menos 4 horas. Guardar fora do alcance das crianças."],
  "Ácido fólico": ["Urinário e ginecológico","VO","Comprimido 5 mg | Solução oral 0,2 mg/mL","Risco habitual · PNSF: 0,4 mg (400 mcg) ao dia VO = 2 mL da solução 0,2 mg/mL. Iniciar pelo menos 30 dias antes da concepção e manter até a 12ª semana | Alto risco de defeito do tubo neural: 4–5 mg/dia no mesmo período. Modelo de 5 mg. Embora a bula de Endofolin descreva 5 mg na prevenção, o PNSF indica 0,4 mg no risco habitual | Diálise · Endofolin: 5 mg/dia por 8–12 semanas, conforme nefrologia | Metotrexato semanal em reumatologia: 5 mg de ácido fólico 1 vez por semana, em dia diferente do metotrexato | Deficiência de folato · SES-SP: Até 1 mg/dia na anemia megaloblástica por deficiência de folato. Confirmar diagnóstico, apresentação e protocolo antes de prescrever | Limite de bula de Endofolin: 15 mg/dia. Não é a dose de rotina","Endofolin, Folin, Afolic, Neo Fólico","consta na RENAME 2024 (componente Básico).","Ácido fólico 5 mg, comprimido :: Alto risco de defeito do tubo neural · 5 mg/dia => Tomar 1 comprimido inteiro por via oral 1 vez ao dia a partir de pelo menos 30 dias antes da concepção até a 12ª semana de gestação. | Diálise · 5 mg/dia, reavaliar após 8 semanas => Tomar 1 comprimido inteiro por via oral 1 vez ao dia por 8 semanas e reavaliar com a nefrologia. | Metotrexato semanal · 5 mg uma vez por semana => Tomar 1 comprimido inteiro por via oral apenas 1 vez por semana, em dia diferente do metotrexato, durante o tratamento. // Ácido fólico 0,2 mg/mL, solução oral :: Risco habitual · 0,4 mg/dia => Medir 2 mL (0,4 mg) com seringa oral. Tomar por via oral 1 vez ao dia, desde pelo menos 30 dias antes da concepção até a 12ª semana de gestação."],
  "Macrogol 3350": ["Gastrointestinal","VO","Pó para solução oral com eletrólitos: envelope de 14 g (13,125 g de macrogol 3350)","Constipação: Iniciar com 1 ou 2 envelopes de 14 g por dia. Cada envelope contém 13,125 g de macrogol e deve ser dissolvido em 125 mL de água para uso imediato. Efeito em 1–2 dias | Preparo intestinal em adulto · sob supervisão: 8 envelopes de 14 g em cada litro de água. Tomar 250 mL a cada 10–15 min até o efluente ficar claro, sem sólidos, ou até 4 litros no total. Seguir orientação do serviço","Muvinlax","não consta na RENAME 2024.","Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g :: 1 envelope 1x/dia => Dissolver todo o conteúdo de 1 envelope de 14 g em 125 mL de água. Mexer bem e tomar por via oral 1 vez ao dia, logo após o preparo. Não tomar junto com outros medicamentos. Ajustar a dose conforme orientação médica até obter fezes pastosas. | 1 envelope 12/12 h => Dissolver todo o conteúdo de 1 envelope de 14 g em 125 mL de água. Mexer bem e tomar por via oral de 12 em 12 horas, logo após o preparo. Não tomar junto com outros medicamentos. Ajustar a dose conforme orientação médica até obter fezes pastosas."],
  "Montelucaste": ["Respiratório (alta)","VO","Comprimido revestido 10 mg","Dose: 10 mg 1 vez ao dia (na asma, à noite)","Singulair, Montelair, Piemonte","não consta na RENAME 2024.","Montelucaste de sódio 10 mg, comprimido revestido :: 1 comp à noite => Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Não usar para alívio da crise. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente."]
};
const LOTE8_PED = {
  "Eritromicina": ["Antibióticos VO","VO",1,"Suspensão 250 mg/5 mL (50 mg/mL)","Rubromicin"],
  "Penicilina V": ["Antibióticos VO","VO",60,"Solução 400.000 unidades internacionais/5 mL (80.000 unidades internacionais/mL) | Comprimido 500.000 unidades internacionais (≥ 12 anos)","Pen-Ve-Oral"],
  "Saccharomyces boulardii": ["Hidratação","VO",null,"Sachê de pó oral de 200 mg (também de 250 mg); cápsulas de 100, 200 e 250 mg","Floratil, Repoflor"],
  "Sulfato ferroso gotas": ["Outros","VO",null,"Tratamento · anemia ferropriva confirmada | Prevenção · a termo, peso adequado | Prevenção · prematuridade ou baixo peso ao nascer","FURP-Sulfato Ferroso"],
  "Macrogol 3350": ["Outros","VO",84,"Muvinlax com eletrólitos, envelope de 14 g contendo 13,125 g de macrogol 3350","Muvinlax"]
};
const LOTE8_CONTAS = [
  ["Eritromicina",0,12,24,"cartao","Dose: 120 mg | Volume: 2,4 mL | Frequência: 6/6 h · coqueluche, 3ª opção | Total/dia: 480 mg"],
  ["Eritromicina",0,12,24,"receita","1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 134,4 mL no total //    Dar 2,4 mL (120 mg) com seringa oral por via oral de 6 em 6 horas por 14 dias."],
  ["Eritromicina",0,5,2,"receita","1) Estolato de eritromicina 250 mg/5 mL, suspensão oral — 56 mL no total //    Dar 1 mL (50 mg) com seringa oral por via oral de 6 em 6 horas por 14 dias."],
  ["Eritromicina",0,60,null,"cartao","Idade: Informe a idade para calcular."],
  ["Eritromicina",0,4,0,"receita","1) Estolato de eritromicina 250 mg/5 mL, suspensão oral //    [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Penicilina V",0,20,72,"cartao","Dose: 166.666,6667 – 500.000 unidades internacionais | Volume: 2,0833 – 6,25 mL | Frequência: 8/8 h | Total/dia: 500.000 – 1.500.000 unidades internacionais"],
  ["Penicilina V",0,20,72,"receita","1) Fenoximetilpenicilina potássica 80.000 unidades internacionais/mL, pó para solução oral — 126 mL no total //    Dar 4,2 mL (336.000 unidades internacionais) com seringa oral por via oral de 8 em 8 horas por 10 dias. Preparar um frasco por vez. Conferir na bula o prazo após preparo e como conservar. Descartar sobras ao vencer."],
  ["Penicilina V",0,14,36,"receita","1) Fenoximetilpenicilina potássica 80.000 unidades internacionais/mL, pó para solução oral //    [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Penicilina V",1,45,150,"receita","1) Fenoximetilpenicilina potássica 500.000 unidades internacionais, comprimido — 30 comprimidos //    Tomar 1 comprimido por via oral de 8 em 8 horas por 10 dias."],
  ["Penicilina V",1,27,96,"receita","1) Fenoximetilpenicilina potássica 500.000 unidades internacionais, comprimido //    [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Saccharomyces boulardii",0,8,8,"cartao","Dose: 200 mg (1 sachê) | Frequência: 12/12 h por 5 dias"],
  ["Saccharomyces boulardii",0,8,8,"receita","1) Saccharomyces boulardii 200 mg, pó oral (sachê) //    Se indicado, dar o conteúdo de 1 sachê por via oral de 12 em 12 horas por 5 dias, direto na boca ou misturado a pouco líquido ou alimento em temperatura ambiente, meia hora antes da refeição."],
  ["Sulfato ferroso gotas",0,8,7,"cartao","Ferro elementar por dia: 24 a 30 mg (1 gota por mg). VO 1×/dia ou fracionado | Início do modelo: 24 gotas = 24 mg/dia (0,96 mL). Teto de 60 mg/dia | Controle: Hemograma em 30–45 dias. Espera-se aumento de Hb ≥1 g/dL. Rever se resposta insuficiente. Em geral 3–6 meses, até corrigir Hb e estoques"],
  ["Sulfato ferroso gotas",0,8,7,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    Com o frasco na vertical, dar 24 gotas (24 mg de ferro) diluídas em água por via oral 1 vez ao dia, de preferência em jejum. Reavaliar com hemograma em 30 a 45 dias para ajustar e definir a duração. Não somar ao ferro da prevenção. Manter fora do alcance de crianças."],
  ["Sulfato ferroso gotas",0,14,30,"cartao","Apresentação: A faixa por kg, a idade e a tabela FURP não definem uma dose comum segura. Rever individualmente."],
  ["Sulfato ferroso gotas",0,25,96,"cartao","Apresentação: O teto pediátrico de 60 mg/dia fica abaixo de 3 mg/kg/dia neste peso. Individualizar a reposição."],
  ["Sulfato ferroso gotas",0,25,96,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [O teto pediátrico de 60 mg/dia fica abaixo de 3 mg/kg/dia neste peso. Individualizar a reposição.]"],
  ["Sulfato ferroso gotas",1,8,7,"cartao","PNSF e SBP: 10–12,5 mg de ferro por dia. Com 1 mg/gota, 10–12 gotas inteiras 1×/dia | Ciclos: 2 ciclos de 3 meses com 3 meses de intervalo. Inícios preferenciais aos 6 e 12 meses. Conferir o ciclo anterior antes de prescrever."],
  ["Sulfato ferroso gotas",1,8,7,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    Dar 10 gotas (10 mg de ferro) por via oral 1 vez ao dia, diluídas em água, por 3 meses. Manter o frasco na vertical. Não repetir o ciclo sem reavaliação. Guardar fora do alcance das crianças."],
  ["Sulfato ferroso gotas",1,10,14,"cartao","PNSF e SBP: 10–12,5 mg de ferro por dia. Com 1 mg/gota, 10–12 gotas inteiras 1×/dia | Ciclos: 2 ciclos de 3 meses com 3 meses de intervalo. Inícios preferenciais aos 6 e 12 meses. Conferir o ciclo anterior antes de prescrever."],
  ["Sulfato ferroso gotas",1,5,3,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,5,3,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período.]"],
  ["Sulfato ferroso gotas",1,3,0,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,14,30,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,14,30,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período.]"],
  ["Sulfato ferroso gotas",1,8,null,"cartao","Idade: Informe a idade para calcular."],
  ["Macrogol 3350",0,22,90,"cartao","Dose: 1 envelope de 14 g (13,125 g de PEG) dissolvido em 125 mL de água | Frequência: 1x/dia · manutenção | Total diário: 13,125 g de PEG (0,6 g/kg/dia)"],
  ["Macrogol 3350",0,22,90,"receita","1) Macrogol 3350 com eletrólitos, envelope de 14 g (13,125 g de macrogol) //    Dissolver todo o conteúdo de 1 envelope de 14 g em 125 mL de água. Mexer e tomar em seguida por via oral 1 vez ao dia. Não tomar junto de outros medicamentos. Manter até reavaliação. Não trocar pelo envelope de 7 g nem usar este esquema para preparo de exame."],
  ["Macrogol 3350",0,35,120,"cartao","Dose: 1 envelope de 14 g (13,125 g de PEG) dissolvido em 125 mL de água | Frequência: 12/12 h · manutenção | Total diário: 26,25 g de PEG (0,75 g/kg/dia)"],
  ["Macrogol 3350",0,90,200,"cartao","Apresentação: Nenhum esquema inicial de 1–2 envelopes inteiros de 14 g cabe na faixa de manutenção adotada neste peso. Individualizar a formulação."],
  ["Macrogol 3350",0,18,60,"receita","1) Macrogol 3350 com eletrólitos, envelope de 14 g (13,125 g de macrogol) //    [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Penicilina V",0,10,72,"cartao","Dose: 83.333,3333 – 300.000 unidades internacionais | Volume: 1,0417 – 3,75 mL | Frequência: 8/8 h | Total/dia: 250.000 – 900.000 unidades internacionais"],
  ["Sulfato ferroso gotas",0,7.4,7,"cartao","Ferro elementar por dia: 23 a 30 mg (1 gota por mg). VO 1×/dia ou fracionado | Início do modelo: 23 gotas = 23 mg/dia (0,92 mL). Teto de 60 mg/dia | Controle: Hemograma em 30–45 dias. Espera-se aumento de Hb ≥1 g/dL. Rever se resposta insuficiente. Em geral 3–6 meses, até corrigir Hb e estoques"],
  ["Sulfato ferroso gotas",0,7.4,7,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    Com o frasco na vertical, dar 23 gotas (23 mg de ferro) diluídas em água por via oral 1 vez ao dia, de preferência em jejum. Reavaliar com hemograma em 30 a 45 dias para ajustar e definir a duração. Não somar ao ferro da prevenção. Manter fora do alcance de crianças."],
  ["Sulfato ferroso gotas",1,5,1,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,6,5,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,6,5,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período.]"],
  ["Sulfato ferroso gotas",1,7,6,"cartao","PNSF e SBP: 10–12,5 mg de ferro por dia. Com 1 mg/gota, 10–12 gotas inteiras 1×/dia | Ciclos: 2 ciclos de 3 meses com 3 meses de intervalo. Inícios preferenciais aos 6 e 12 meses. Conferir o ciclo anterior antes de prescrever."],
  ["Sulfato ferroso gotas",1,7,6,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    Dar 10 gotas (10 mg de ferro) por via oral 1 vez ao dia, diluídas em água, por 3 meses. Manter o frasco na vertical. Não repetir o ciclo sem reavaliação. Guardar fora do alcance das crianças."],
  ["Sulfato ferroso gotas",1,9,11,"cartao","PNSF e SBP: 10–12,5 mg de ferro por dia. Com 1 mg/gota, 10–12 gotas inteiras 1×/dia | Ciclos: 2 ciclos de 3 meses com 3 meses de intervalo. Inícios preferenciais aos 6 e 12 meses. Conferir o ciclo anterior antes de prescrever."],
  ["Sulfato ferroso gotas",1,9,12,"cartao","PNSF e SBP: 10–12,5 mg de ferro por dia. Com 1 mg/gota, 10–12 gotas inteiras 1×/dia | Ciclos: 2 ciclos de 3 meses com 3 meses de intervalo. Inícios preferenciais aos 6 e 12 meses. Conferir o ciclo anterior antes de prescrever."],
  ["Sulfato ferroso gotas",1,12,23,"cartao","Apresentação: Restam menos de 3 meses antes de completar 24 meses. Conferir o histórico dos ciclos e individualizar."],
  ["Sulfato ferroso gotas",1,12,23,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [Restam menos de 3 meses antes de completar 24 meses. Conferir o histórico dos ciclos e individualizar.]"],
  ["Sulfato ferroso gotas",1,12,24,"cartao","Apresentação: PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período."],
  ["Sulfato ferroso gotas",1,12,24,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [PNSF de rotina dos 6 aos 23 meses. Individualizar fora desse período.]"],
  ["Macrogol 3350",0,90,null,"cartao","Idade: Informe a idade para calcular."],
  ["Macrogol 3350",0,60,143,"cartao","Dose: 1 envelope de 14 g (13,125 g de PEG) dissolvido em 125 mL de água | Frequência: 12/12 h · manutenção | Total diário: 26,25 g de PEG (0,44 g/kg/dia)"],
  ["Macrogol 3350",0,60,144,"cartao","Dose: 1 envelope de 14 g (13,125 g de PEG) dissolvido em 125 mL de água | Frequência: 12/12 h · manutenção | Total diário: 26,25 g de PEG (0,44 g/kg/dia)"],
  ["Sulfato ferroso gotas",0,45,144,"cartao","Apresentação: Individualizar o esquema no recém-nascido ou adolescente. Sem extrapolar a receita infantil."],
  ["Sulfato ferroso gotas",0,45,144,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [Individualizar o esquema no recém-nascido ou adolescente. Sem extrapolar a receita infantil.]"],
  ["Sulfato ferroso gotas",0,45,143,"cartao","Apresentação: O teto pediátrico de 60 mg/dia fica abaixo de 3 mg/kg/dia neste peso. Individualizar a reposição."],
  ["Sulfato ferroso gotas",0,45,143,"receita","1) Sulfato ferroso, solução oral 25 mg/mL de ferro elementar (1 mg/gota) //    [O teto pediátrico de 60 mg/dia fica abaixo de 3 mg/kg/dia neste peso. Individualizar a reposição.]"],
  ["Sulfato ferroso gotas",1,20,null,"cartao","Idade: Informe a idade para calcular."],
  ["Penicilina V",1,16,156,"cartao","Dose: 500.000 unidades internacionais | Unidades: 1 comprimido (500.000 unidades internacionais) | Frequência: 8/8 h | Total/dia: 1.500.000 unidades internacionais"],
  ["Penicilina V",1,16,156,"receita","1) Fenoximetilpenicilina potássica 500.000 unidades internacionais, comprimido — 30 comprimidos //    Tomar 1 comprimido por via oral de 8 em 8 horas por 10 dias."]
];
const LOTE8_IND = {
  "Sulfato ferroso": "Anemia ferropriva e deficiência de ferro; profilaxia na gestação e no pós-parto.",
  "Ácido fólico": "Prevenção de defeitos do tubo neural (antes da concepção e no início da gestação); suplementação na diálise e no uso de metotrexato.",
  "Macrogol 3350": "Constipação intestinal funcional; preparo intestinal para exames e cirurgias.",
  "Montelucaste": "Asma (manutenção, como alternativa ou complemento ao corticoide inalatório) e rinite alérgica, a partir de 15 anos."
};
const LOTE8_OBS = {
  "Sulfato ferroso": ["Sempre em ferro elementar. Investigar causa. Contraindicado na sobrecarga de ferro e na anemia sem deficiência de ferro. Engolir inteiro, de preferência em jejum. Se intolerância, individualizar. Separar de outros fármacos por pelo menos 2 h e conferir intervalos maiores. Separar ≥4 h da levotiroxina. Usar Cipro 1–2 h antes ou ≥4 h após o ferro. Fezes escuras são esperadas. Hb em até 4 semanas. Após normalizar, a BSG orienta cerca de mais 3 meses e o PCDT, 6 meses. Acompanhar estoques. Intoxicação por ferro pode ser fatal na criança."],
  "Ácido fólico": ["Alto risco inclui defeito do tubo neural prévio ou na família, uso de certos anticonvulsivantes e má absorção. Revisar a medicação antes de engravidar. Excluir deficiência de B12 antes de tratar macrocitose. Endofolin é contraindicado na anemia perniciosa e em hepatopatia grave com coagulopatia. Não substituir ácido folínico em protocolos de resgate. Para 0,2 mg/mL medir em mL com seringa oral. Folacin e Afolic Infantil têm gotejadores diferentes."],
  "Macrogol 3350": ["O preparo indicado vale apenas para o envelope de 14 g desta formulação. O registro do Muvinlax de 7 g foi cancelado. Cada envelope de 14 g contém 194 mg de sódio e 24 mg de potássio. Evitar a tomada simultânea de outros medicamentos. Contraindicado em obstrução ou perfuração digestiva, doença inflamatória intestinal grave em atividade, colite tóxica ou dor abdominal sem causa definida. Doses excessivas podem causar diarreia. As receitas são para constipação. O preparo de exame exige avaliação do risco de aspiração e de distúrbios eletrolíticos, supervisão e orientação do serviço quanto a jejum, hidratação e horário."],
  "Montelucaste": ["Antileucotrieno. Na asma é menos eficaz que o corticoide inalatório diário, sobretudo para prevenir exacerbações, e não serve para a crise (GINA 2026). Associado a efeitos neuropsiquiátricos graves: agitação, agressividade, pesadelos, insônia, depressão, ideias e atos suicidas; orientar a suspender e procurar o médico. Pode ser tomado com ou sem alimento. De 6 a 14 anos a dose é de 5 mg (comprimido mastigável): ver Pediatria. Na rinite, reservar para quem não responde ou não tolera alternativas. Se asma e rinite coexistirem, usar só uma dose por dia. Não substituir corticoide inalatório abruptamente."],
  "P:Eritromicina": ["Estolato de eritromicina. Bula: 30–50 mg/kg/dia em doses divididas; na faringoamigdalite estreptocócica, 20–50 mg/kg/dia por no mínimo 10 dias (alternativa no alérgico a penicilina), com tabela de dose diária por peso: até 10 kg, 250 mg; 11–18 kg, 375 mg; 19–25 kg, 500 mg; 26–36 kg, 750 mg; acima de 36 kg, 1.000 mg. Coqueluche: é a 3ª escolha, depois de azitromicina e claritromicina, com 40 mg/kg/dia em 4 tomadas, por 14 dias de 1 a 5 meses e por 7 a 14 dias a partir de 6 meses, máx. 2 g/dia (Ministério da Saúde, 2025). Evitar em menores de 1 mês (risco de estenose hipertrófica do piloro; a bula pede cuidado nos 3 primeiros meses); a nota do Ministério ainda a lista como 3ª escolha nessa idade (40 mg/kg/dia por 14 dias). Contraindicada na doença hepática (hepatite colestática com o estolato). Prolonga o intervalo QT e eleva os níveis de teofilina, carbamazepina, ciclosporina, sinvastatina e digoxina; aumenta o efeito dos anticoagulantes orais; não associar a ergotamina. Agitar antes de usar; pode ser dada com ou sem alimento. Cálculo e receita exclusivos para coqueluche. A partir de 12 anos ou 45 kg, o Ministério da Saúde usa 2 g/dia em 4 tomadas por 14 dias. Para faringite, consultar a tabela acima e não reutilizar a receita de coqueluche. Na coqueluche, a bula cita estudos de 40–50 mg/kg/dia. O atalho segue o MS. Se o esquema do adolescente superar 50 mg/kg/dia, individualizar. Medir o volume exato com seringa oral adequada."],
  "P:Penicilina V": ["Fenoximetilpenicilina potássica. Bula, em menores de 12 anos: 25.000–90.000 unidades internacionais/kg/dia em 3 a 6 tomadas; nas infecções respiratórias leves a moderadas, 40.000 unidades internacionais/kg/dia em 2 tomadas por 10 dias. A partir de 12 anos: 200.000–500.000 unidades internacionais a cada 6 ou 8 horas, por 10 dias na faringoamigdalite, na escarlatina e na erisipela. Prevenção de recorrência da febre reumática: 200.000–500.000 unidades internacionais de 12/12 h, sem interrupção. A bula contraindica a solução em menores de 5 anos e o comprimido em menores de 12 anos. Contraindicada na alergia a penicilinas; a bula também veta o uso na alergia a cefalosporinas. Interage com anticoncepcional oral, metotrexato e probenecida. Absorve melhor com o estômago vazio. A solução pronta dura 7 dias em temperatura ambiente e o frasco tem 60 mL: para 10 dias, preparar um frasco de cada vez e desprezar a sobra após 7 dias. Não serve para infecção grave. Para infecção estreptocócica leve a moderada, o atalho de 8/8 h usa até 500.000 unidades internacionais por dose. Dos 5 aos 11 anos, alvo de 50.000 unidades internacionais/kg/dia dentro da faixa de bula. A partir de 12 anos, 5 mL da solução ou 1 comprimido por tomada. Confirmar o teor em unidades internacionais e preparar um frasco por vez. Se o teto de 500.000 unidades internacionais em três tomadas ficar abaixo de 25.000 unidades internacionais/kg/dia na faixa infantil, individualizar. Para 6,25 mL, confirmar seringa compatível."],
  "P:Saccharomyces boulardii": ["Uso opcional, não de rotina. A OMS 2024 sugere não usar probióticos na diarreia aquosa aguda em crianças até 10 anos. Adjuvante segundo a ESPGHAN, não substitui a reidratação nem o zinco. ESPGHAN 2023: 250–750 mg/dia por 5 a 7 dias, com recomendação fraca e evidência de baixa certeza. Bula: 1 sachê de 200 mg 2 vezes ao dia; em geral 2 a 3 dias bastam. Não usar em criança com cateter venoso central, imunocomprometida ou gravemente doente (fungemia). Dar em jejum ou meia hora antes da refeição, direto na boca ou em pouco líquido ou alimento pastoso; não misturar a líquido quente (acima de 60 °C) nem gelado. Antifúngicos tomados junto reduzem o efeito. Não extrapolar para o prematuro. Este cartão considera o sachê de 200 mg."],
  "P:Sulfato ferroso gotas": ["FURP solução com 124,45 mg/mL de sulfato ferroso heptaidratado, equivalentes a 25 mg/mL de ferro elementar. Usar apenas gotejador de 1 mg de ferro por gota. Outros produtos podem diferir. Não somar tratamento e prevenção. Para tratar, 3–6 mg/kg/dia, até 60 mg/dia pelo PCDT. O cálculo respeita também a faixa terapêutica por idade da bula. Aos 12 meses completos usa a interseção das linhas de 7–12 meses e de 1–3 anos, de 20 a 30 mg/dia, ainda sujeita ao peso e ao teto. Para prevenir, adotam-se SBP e PNSF 2026, que diferem da tabela profilática do fabricante. Não duplicar com NutriSUS. Considerar a oferta da fórmula infantil. Em uso de leite de vaca, avaliar antecipação aos 4 meses conforme MS. Diluir em água. Fezes escuras são esperadas. A intoxicação pode ser fatal. Manter fora do alcance das crianças."],
  "P:Macrogol 3350": ["Constipação funcional. A indicação da bula começa aos 7 anos. Dissolver cada envelope de 14 g em 125 mL de água e beber logo após misturar. O efeito pode demorar 1–2 dias. Evitar uso simultâneo com outros medicamentos. Cada envelope contém 194 mg de sódio e 24 mg de potássio. Conferir restrições e risco de aspiração. Não usar em obstrução ou perfuração digestiva, doença inflamatória intestinal ativa grave, colite tóxica ou dor abdominal sem causa definida. Em manutenção a SBP cita 0,2–0,8 g/kg/dia e a diretriz internacional de 2026, 0,4–0,8 g/kg/dia. O modelo exige que 1 ou 2 envelopes inteiros por dia atendam a ambas. No limite entre 1 e 2 envelopes, a dose diária dobra. Ajustar com pediatria conforme a resposta, sem aumentar só por mudança no peso. Para desimpactação, a SBP cita 1–1,5 g/kg/dia de PEG por 3 dias ou até esvaziar. A referência internacional limita a 6 dias. Confirmar fecaloma e supervisionar, sem converter automaticamente em envelopes. Não usar preparo de cólon de adulto."]
};
const LOTE8_NV = {
  "Sulfato ferroso": [null,"PCDT MS 2014. PNSF 2026. FURP. BSG, manejo da anemia ferropriva em adultos. Bulas Synthroid e Cipro."],
  "Ácido fólico": [null,"PNSF 2026 e Guia do Pré-natal RS. Endofolin, Folacin e Afolic Infantil. SES-SP. NHS SPS, ácido fólico no uso de metotrexato."],
  "Macrogol 3350": [null,"Libbs, Muvinlax 14 g, bula profissional MLAX V.10-25. Anvisa, RE 3.416 e 3.421/2026."],
  "Montelucaste": [null,"Singulair, bula profissional. GINA 2026. FDA, montelucaste."],
  "P:Eritromicina": [null,"Eritrex, bula profissional. MS, Nota Técnica Conjunta 165/2025."],
  "P:Penicilina V": [null,"Bula Pen-Ve-Oral (Eurofarma, cópia em agregador); RENAME 2024 (pó para solução oral de 80.000 unidades internacionais/mL, componente Estratégico)."],
  "P:Saccharomyces boulardii": [null,"Bula Floratil (PDF em rede de farmácias e cópia em agregador); ESPGHAN 2023, citado em Pediatr Gastroenterol Hepatol Nutr 2024 (doi:10.5223/pghn.2024.27.1.1). Não consta na RENAME 2024."],
  "P:Sulfato ferroso gotas": [null,"FURP-Sulfato Ferroso. MS, PCDT de anemia por deficiência de ferro e PNSF 2026. SBP 2026."],
  "P:Macrogol 3350": ["Muvinlax de 7 g teve o registro cancelado. Use apenas o envelope de 14 g desta formulação. Não substitua nem fracione.","Libbs, Muvinlax MLAX V.10-25. Anvisa, RE 3.416 e 3.421/2026. SBP e ESPGHAN/NASPGHAN 2026."]
};





















































































































































async function testeLote8(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Fotografia do conteúdo revisado em 23/12/2026. Mudou de propósito? Conferir em fonte e corrigir o arquivo esperado à mão. */
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const compara = (arq, foto, minimo, nome) => {
    const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, arq), "utf8")), "", {}), pf = plano(foto, "", {});
    const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).map(k => k + ": esperado «" + pe[k].slice(0, 90) + "», veio «" + String(pf[k]).slice(0, 90) + "»").concat(Object.keys(pf).filter(k => !(k in pe)).map(k => k + ": a mais «" + pf[k].slice(0, 60) + "»"));
    checa(nome + " (tests/" + arq + ")", dif.length === 0 && Object.keys(pe).length > minimo, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  };
  compara("lote8-esperado.json", await page.evaluate(fotoLote2, LOTE8), 140, "lote 8: classe, via, RENAME, apresentações, doses, cartões e receitas dos 9 itens batem com o conteúdo revisado");
  compara("lote8-textos.json", await page.evaluate(fotoTextosLote3, LOTE8), 70, "lote 8: indicação, cuidados, fonte, não verificado e nomes comerciais batem com o conteúdo revisado");
  const r = await page.evaluate(([L, AD, PEDX, CONTAS, OBS, NV, IND]) => {
    const sai = {};
    const adu = n => ADULTO.filter(x => x.nome === n)[0], ped = n => MEDS.filter(x => x.nome === n)[0], PED = Object.keys(L.PED);
    sai.faltam = L.ALTA.filter(n => ADULTO.filter(x => x.nome === n).length !== 1).concat(PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1).map(n => "ped: " + n));
    if (sai.faltam.length) return sai;
    const item = k => k.indexOf("P:") === 0 ? ped(k.slice(2)) : adu(k);
    /* 2) Conferência de conteúdo */
    const rxAd = m0 => (m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]).map(x => x ? x.nome + " :: " + x.opc.map(o => o[0] + " => " + o[1]).join(" | ") : "sem receita").join(" // ");
    sai.ad = [];
    L.ALTA.forEach(n => { const m0 = adu(n), e = AD[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, m0.fx.map(x => x.join(": ")).join(" | "), marcasDe(m0).join(", "), m0.sus, rxAd(m0)];
      ["classe", "via", "apresentação", "faixa de dose", "nomes comerciais", "RENAME", "receita"].forEach((c, k) => { if (v[k] !== e[k]) sai.ad.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nAd = Object.keys(AD).length;
    sai.ped = [];
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.idadeMin == null ? null : m0.idadeMin, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", ")];
      ["classe", "via", "idade mínima", "apresentação", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nPed = Object.keys(PEDX).length;
    const cartao = (n, k, w, i) => { apSel[n] = k; alvoSel[n]=0; const t = calcular(efetivo(ped(n)), w, i).linhas.map(l => l.join(": ")).join(" | "); apSel[n] = 0; return t; };
    const receita = (n,k,w,i) => {
      apSel[n]=k;alvoSel[n]=0;
      const it=itemReceita(efetivo(ped(n),k),w,i);
      apSel[n]=0;
      return "1) "+it.titulo+" //    "+it.texto;
    };
    sai.contas = CONTAS.filter(c => (c[4] === "cartao" ? cartao : receita)(c[0], c[1], c[2], c[3]) !== c[5]).map(c => c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m (" + c[4] + "): veio «" + (c[4] === "cartao" ? cartao : receita)(c[0], c[1], c[2], c[3]) + "»");
    sai.nContas = CONTAS.length;
    sai.ind = Object.keys(IND).filter(n => adu(n).ind !== IND[n]);
    sai.fun=[3,16.4,16.40625,32.8125,32.82,65.625,65.626,150].map(w=>macrogolEnv(w)).join("");
    const er=ped("Eritromicina"),fe=ped("Sulfato ferroso gotas"),peg=ped("Macrogol 3350");
    sai.durs=er.rx.durs.map(([d])=>d).join("/");
    sai.mais=/25 mg\/mL de ferro elementar.+25 gotas\/mL.+1 mg/.test(fe.apres)&&/FURP/.test(fe.apres)&&
      /14 g.+13,125 g/.test(peg.apres)&&/não usar probióticos/.test(ped("Saccharomyces boulardii").obs);





    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(k => OBS[k].forEach(t => { sai.nObs++; if ((item(k).obs || "").indexOf(t) < 0) sai.obs.push(k + ": falta «" + t + "»"); }));
    sai.semObs = L.ALTA.concat(PED.map(n => "P:" + n)).filter(k => !OBS[k]);
    sai.nv = Object.keys(NV).filter(k => { const m0 = item(k); return (NV[k][0] ? (m0.nv || "").indexOf(NV[k][0]) < 0 : !!m0.nv) || (m0.fonte || "").indexOf(NV[k][1]) < 0; });
    sai.nNv = Object.keys(NV).length;
    /* Não chamar as funções de dose do site para calcular as respostas esperadas. */
    const num=s=>Number(s.replace(/\./g,"").replace(",","."));
    sai.ferro=[];sai.nFerro=0;sai.nValidos=0;
    const meses=[null,0,0.99,1,5,5.99,6,6.99,7,11.99,12,12.5,12.99,13,14,21,21.1,22,23,24,47.99,48,83.99,84,131.99,132,143,144,215];
    for(const i of meses)for(let z=20;z<=600;z++){
      const w=z/10;
      const anos=Math.floor(i/12);
      const t=i==null||i<1||anos>=11?null:
        i<7?[3,15]:i<12?[10,30]:Math.floor(i)===12?[20,30]:anos<4?[20,40]:anos<7?[30,60]:[40,80];
      const lo=t?Math.max(t[0],Math.ceil(3*z/10)):Infinity,hi=t?Math.min(t[1],60,Math.floor(6*z/10)):0;
      for(const k of [0,1,2]){
        sai.nFerro++;
        apSel[fe.nome]=k;alvoSel[fe.nome]=0;
        const m=efetivo(fe,k),it=itemReceita(m,w,i),f=it.texto;
        const esperado=k===2?null:k===1?(i>=6&&i<=21?10:null):lo<=hi?lo:null;
        if(!esperado){
          if(!f.startsWith("[")||(/Dar \d/).test(f))sai.ferro.push([i,w,k,f]);
          continue;
        }
        sai.nValidos++;
        const r=f.match(/dar (\d+) gotas \((\d+) mg de ferro\)/i);
        if(!r||+r[1]!==esperado||+r[2]!==esperado||!/25 mg\/mL.+1 mg\/gota/.test(it.titulo)||
           !(k===0?/30 a 45 dias/:/por 3 meses/).test(f))sai.ferro.push([i,w,k,f]);
        if(k===0){
          const ls=calcular(m,w,i).linhas, q=ls[0][1].match(/^(\d+)(?: a (\d+))? mg/), v=ls[1][1].match(/\(([\d,]+) mL\)/);
          if(!q||!v||+q[1]!==lo||Number(q[2]||q[1])!==hi||num(v[1])!==lo/25)sai.ferro.push([i,w,k,ls]);
        }
      }
    }
    sai.macro=[];sai.nMacro=0;
    for(const i of [null,83.99,84,120,156])for(let z=30;z<=1500;z++){
      const w=z/10;
      sai.nMacro++;
      const n=i<84?0:w<16.40625?0:w<=32.8125?1:w<=65.625?2:0;
      const c=cartao(peg.nome,0,w,i),f=receita(peg.nome,0,w,i);
      if(n===0){
        if(!/\/\/    \[/.test(f)||c.includes("Total diário"))sai.macro.push([i,w,f,c]);continue;
      }
      const a=c.match(/Total diário: ([\d,]+) g de PEG/);
      if(!a||num(a[1])!==13.125*n||num(a[1])<.4*w-1e-8||num(a[1])>.8*w+1e-8||
         !f.includes("1 envelope de 14 g em 125 mL")||!(n===1?/1 vez ao dia/:/12 em 12 horas/).test(f))sai.macro.push([i,w,f,c]);
    }
    sai.atb=[];sai.nAtb=0;
    for(const i of [null,0,1,59.99,60,143.99,144,215])for(let z=30;z<=800;z++){
      const w=z/10;
      for(const [n,k] of [["Eritromicina",0],["Penicilina V",0],["Penicilina V",1]]){
        const erit=n==="Eritromicina", h=erit?6:8,dias=erit?14:10;
        const f=receita(n,k,w,i);
        sai.nAtb++;
        const alvo=w*50000/3;
        const semMedida=!k&&i<144&&alvo<500000&&Math.abs(Math.min(62,Math.round(alvo/8000))*8000-alvo)>.05*alvo+1e-6;
        if(erit?i<1||i>=144&&w<40:i<(k?144:60)||i<144&&w>60||semMedida){
          if(!/\/\/    \[/.test(f))sai.atb.push([n,k,i,w,f]);
          continue;
        }
        if(!f.includes("de "+h+" em "+h+" horas por "+dias+" dias."))sai.atb.push([n,k,i,w,"freq",f]);
        if(k){
          if(!f.includes("30 comprimidos")||!f.includes("Tomar 1 comprimido")||!f.includes("500.000 unidades internacionais"))sai.atb.push([n,k,i,w,f]);
          continue;
        }
        const m=f.match(/([\d.,]+) mL no total .*Dar ([\d.,]+) mL \(([\d.,]+) (mg|unidades internacionais)\)/);
        if(!m){sai.atb.push([n,k,i,w,"medida",f]);continue;}
        const v=num(m[2]),d=num(m[3]),dia=d*24/h;
        if(Math.abs(num(m[1])-v*dias*24/h)>1e-6||Math.abs(v*(erit?50:80000)-d)>1e-6||m[4]!== (erit?"mg":"unidades internacionais"))sai.atb.push([n,k,i,w,"conversão",f]);
        if(erit){
          if(d!== (i>=144||w>=45?500:z)||dia>2000)sai.atb.push([n,k,i,w,"coqueluche",f]);
        }else if(i>=144?d!==400000:
                 d>500000||dia<25000*w-1e-6||dia>90000*w+1e-6||Math.abs(d-Math.min(50000*w/3,500000))>Math.min(8000,50000*w/3*.05)+1e-6){
          sai.atb.push([n,k,i,w,"penicilina",f]);
        }
      }
    }















































    /* 4) Estrutura */
    sai.emerg = L.ALTA.filter(n => ehEmerg(adu(n).cat));
    sai.comLinha = L.ALTA.filter(n => temPS(adu(n)));
    sai.semRx = L.ALTA.filter(n => { const m0 = adu(n); return !(m0.aps ? m0.aps.every(a => a.rx && a.rx.nome && a.rx.opc.length) : m0.rx && m0.rx.nome && m0.rx.opc.length); })
      .concat(PED.filter(n => { const m0 = ped(n); return !(m0.aps ? m0.aps.every((a, k) => efetivo(m0, k).rx && efetivo(m0, k).rx.nome) : m0.rx && m0.rx.nome); }).map(n => "ped: " + n));
    sai.usoFora = L.ALTA.filter(n => { const m0 = adu(n); return (m0.aps ? m0.aps.map(a => a.rx) : [m0.rx]).some(x => (x.uso || "ORAL") !== "ORAL" || x.ctrl); });
    sai.vazios = L.ALTA.filter(n => { const m0 = adu(n); return !(m0.ind && m0.obs && m0.fonte && m0.sus && m0.fx && m0.fx.length); }).concat(PED.filter(n => !(ped(n).obs && ped(n).fonte)).map(n => "ped: " + n));
    sai.pedePeso = L.ALTA.filter(n => precisaPeso(adu(n)) || adu(n).kg);
    const OK_AD = ["cat", "nome", "via", "apres", "sus", "fonte", "nv", "ind", "fx", "obs", "rx", "aps", "chave", "escolhaRx", "idosoManual", "checarIdade"], OK_RX = ["nome", "opc"];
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
    SEL.forEach(k => { selecionados[k] = true;opSel[k]=0; });
    sai.partes = partesReceita(70, 360).map(p => p.titulo + " :: " + p.texto);
    SEL.forEach(k => delete selecionados[k]);
    return sai;
  }, [LOTE8, LOTE8_AD, LOTE8_PED, LOTE8_CONTAS, LOTE8_OBS, LOTE8_NV, LOTE8_IND]);
  checa("lote 8: os 9 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 8, adulto: classe, via, apresentação, faixas de dose, nomes comerciais, RENAME e receitas iguais ao que foi escrito à mão a partir das fontes", r.ad.length === 0 && r.nAd === 4, r.ad.slice(0, 4).join(" || "));
  checa("lote 8, Pediatria: classe, via, idade mínima, apresentações e nomes comerciais revisadas", r.ped.length === 0 && r.nPed === 5, r.ped.slice(0, 4).join(" || "));
  checa("lote 8, Pediatria: cartões e receitas de regressão (55 casos)", r.contas.length === 0 && r.nContas === 55, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 8: doses de bula e de diretriz, contraindicações e modo de usar seguem nos cuidados dos 9 itens", r.obs.length === 0 && r.nObs === 9 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 8, eritromicina restrita ao atalho de coqueluche por 14 dias", r.durs==="14",r.durs);
  checa("lote 8, indicação completa do adulto", !r.ind.length,r.ind.join(", "));
  checa("lote 8, apresentações de ferro e macrogol, recomendação da OMS sobre o probiótico",r.mais);
  checa("lote 8, limites exatos do envelope de 13,125 g de PEG",r.fun==="00112200",r.fun);



  checa("lote 8: o que cada item declara como não verificado e a fonte principal seguem como escritos à mão", r.nv.length === 0 && r.nNv === 9, r.nv.join(", "));
  checa("lote 8, ferro, idade e 3–6 mg/kg/dia até 60 mg/dia, 1 mg/gota, prevenção separada e prematuridade sem atalho",r.nFerro===50547&&r.nValidos>2500&&!r.ferro.length,JSON.stringify([r.nFerro,r.nValidos,r.ferro.slice(0,2)]));
  checa("lote 8, macrogol, conteúdo e diluição de 1 ou 2 envelopes inteiros e faixa de 0,4–0,8 g/kg/dia",r.nMacro===7355&&!r.macro.length,JSON.stringify([r.nMacro,r.macro.slice(0,2)]));
  checa("lote 8, eritromicina e penicilina V, idade, volume, concentração, teto e dose total de tratamento",r.nAtb===18504&&!r.atb.length,JSON.stringify([r.nAtb,r.atb.length,r.atb.slice(0,2)]));


  checa("lote 8: os 4 itens de adulto ficam fora das classes de emergência, têm receita de uso oral sem controle especial, não têm linha de conduta nem dependem do peso", r.emerg.length === 0 && r.comLinha.length === 0 && r.semRx.length === 0 && r.usoFora.length === 0 && r.pedePeso.length === 0, [r.emerg, r.comLinha, r.semRx, r.usoFora, r.pedePeso].map(x => x.join(", ")).join(" / "));
  checa("lote 8: nenhum item sem indicação, cuidados, fonte, RENAME ou faixa de dose, e nenhum campo fora dos que as listas conferem", r.vazios.length === 0 && r.camposFora.length === 0, r.vazios.join(", ") + " / " + r.camposFora.join("; "));
  checa("lote 8: posição na lista (ferro e ácido fólico depois do levonorgestrel; macrogol depois da lactulose; montelucaste depois da levodropropizina; na Pediatria, eritromicina e penicilina V depois da azitromicina, S. boulardii depois do zinco, ferro e macrogol depois da lactulose)", r.ordem === "Levonorgestrel | Ácido fólico | Lactulose | Bisacodil | Levodropropizina | Azitromicina | Penicilina V | Zinco | Lactulose | Macrogol 3350", r.ordem);
  checa("lote 8: o adulto passa de 354 para 358 itens (359 com a clomipramina) e a Pediatria de 126 para 131, sem classe nova (28 e 13; 152 itens e 15 classes na Pediatria com os lotes 9, 10 e 12); tópicos (13) não mudam (item novo entra na lista LOTE8 e na fotografia)", r.n === "152/13/359" && r.nCats === "28/15", r.n + " / " + r.nCats);
  checa("lote 8: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 8: a busca do adulto acha pelo nome comercial e pela indicação", r.busca === "muvinlax = Macrogol 3350 | endofolin = Ácido fólico | furp-sulfato ferroso = Sulfato ferroso | singulair = Montelucaste | anemia ferropriva = Sulfato ferroso | constipação = Lactulose; Macrogol 3350; Bisacodil; Óleo mineral; Enema de fosfato de sódio; Supositório de glicerina", r.busca);
  checa("lote 8, prescrição de adulto em quatro itens incluindo solução de ácido fólico de 0,2 mg/mL",JSON.stringify(r.partes)===JSON.stringify(["Receita :: USO ORAL\n\n1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g\n   Dissolver todo o conteúdo de 1 envelope de 14 g em 125 mL de água. Mexer bem e tomar por via oral 1 vez ao dia, logo após o preparo. Não tomar junto com outros medicamentos. Ajustar a dose conforme orientação médica até obter fezes pastosas.\n\n2) Montelucaste de sódio 10 mg, comprimido revestido\n   Tomar 1 comprimido por via oral 1 vez ao dia, à noite. Não usar para alívio da crise. Uso contínuo até a reavaliação. Se surgirem mudanças no sono, no humor ou no comportamento, suspender e procurar atendimento imediatamente.\n\n3) Sulfato ferroso, comprimido revestido com 40 mg de ferro elementar\n   Tomar 1 comprimido por via oral a cada 8 horas. Engolir inteiro com água, de preferência em jejum. Separar de outros medicamentos por pelo menos 2 horas e da levotiroxina por pelo menos 4 horas. Repetir hemograma em até 4 semanas e retornar para ajuste. Guardar fora do alcance das crianças.\n\n4) Ácido fólico 0,2 mg/mL, solução oral\n   Medir 2 mL (0,4 mg) com seringa oral. Tomar por via oral 1 vez ao dia, desde pelo menos 30 dias antes da concepção até a 12ª semana de gestação."]),JSON.stringify(r.partes));
  /* Na tela */
  await page.click("#modoAdu");
  await page.fill("#busca", "muvinlax"); await page.waitForTimeout(250);
  let c = await item(page, /^Macrogol 3350/);
  let t = await c.innerText();
  checa("macrogol do adulto na tela: achado pela marca, com dose de constipação e de preparo, botão de receita e sem linha de conduta", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Muvinlax (confira forma e concentração)." && /1 ou 2 envelopes de 14 g por dia/.test(t) && /8 envelopes de 14 g em cada litro de água/.test(t) && (await c.locator(".bloco button", { hasText: "+ Receita" }).count()) === 1 && (await c.locator(".pslinha").count()) === 0, t.slice(0, 400));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const rx = await page.inputValue("#rxTexto");
  checa("macrogol do adulto: a receita sai como uso oral, 1 envelope de 14 g em 125 mL de água 1 vez ao dia", rx === "USO ORAL\n\n1) Macrogol 3350 com eletrólitos, pó para solução oral — envelope de 14 g\n   Dissolver todo o conteúdo de 1 envelope de 14 g em 125 mL de água. Mexer bem e tomar por via oral 1 vez ao dia, logo após o preparo. Não tomar junto com outros medicamentos. Ajustar a dose conforme orientação médica até obter fezes pastosas.", JSON.stringify(rx));
  // Novo caso de teste. A receita do adulto mantém seu perfil ao trocar de biblioteca.
  await page.evaluate(()=>limparPaciente());
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "pen-ve-oral"); await page.waitForTimeout(250);
  c = await item(page, /^Penicilina V/);
  t = await c.innerText();
  checa("penicilina V na tela (20 kg, 6 anos): achada pela marca, com dose em unidades internacionais, volume e aviso de bula sobre a idade", (await c.locator(".marcas").innerText()) === "Nomes comerciais: Pen-Ve-Oral (confira forma e concentração)." && /166\.667 – 500\.000 unidades internacionais/.test(t) && /2,09 – 6,25 mL/.test(t) && /contraindica a solução em menores de 5 anos/.test(t), t.slice(0, 500));
  await page.fill("#busca", "furp"); await page.waitForTimeout(250);
  c = await item(page, /^Sulfato ferroso gotas/);
  t = await c.innerText();
  checa("ferro em gotas, 20 kg e 6 anos, 60 mg de ferro em 60 gotas e prevenção em separado", /60 gotas = 60 mg\/dia \(2,4 mL\)/.test(t)&&/Tratamento · anemia/.test(t)&&/Prevenção · a termo/.test(t)&&/Prevenção · prematuridade/.test(t),t.slice(0,500));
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
  "Adrenalina — infusão contínua": ["Infusão contínua","IV contínuo","Veia periférica: 2 mg em 122 mL (16,4 mcg/mL) | Seringa de 50 mL por faixa de peso (acesso central)","Adren, Efrinalin"],
  "Noradrenalina": ["Infusão contínua","IV contínuo","Veia periférica: 1 mg em 131 mL (7,6 mcg/mL) | Seringa de 50 mL por faixa de peso (acesso central)","Hyponor"],
  "Dopamina": ["Infusão contínua","IV contínuo","Ampola de 50 mg/10 mL (5 mg/mL)","Dopacris"],
  "Dobutamina": ["Infusão contínua","IV contínuo","Ampola de 250 mg/20 mL (12,5 mg/mL)","Dobtan"],
  "Milrinona": ["Infusão contínua","IV contínuo","Ampola de 10 mL (1 mg/mL)","Primacor"],
  "Midazolam — infusão contínua": ["Infusão contínua","IV contínuo","Ampola de 5 mg/mL (3 mL = 15 mg; 10 mL = 50 mg) ou de 1 mg/mL (5 mL = 5 mg)","Dormonid, Dormire, Dormium"],
  "Fentanil — infusão contínua": ["Infusão contínua","IV contínuo","Ampola de 2 ou 5 mL e frasco-ampola de 10 mL (50 mcg/mL)","Fentanest"],
  "Insulina regular — cetoacidose": ["Infusão contínua","IV contínuo","Frasco de 100 unidades/mL","Humulin R, Novolin R"]
};









/* Tabela escrita à mão, independente do aplicativo: para cada item e preparo, a massa posta na solução, o volume final, a unidade,
   a dose inicial e a faixa. A vazão esperada sai daqui: dose × peso × (60, se por minuto) ÷ (massa ÷ volume).
   mcg: massa em microgramas (ou em mg no midazolam, em U na insulina); banda: [peso máximo inclusive, massa]. */
const LOTE9_TAB = [
  ["Adrenalina — infusão contínua", 0, "min", [[150, 2000]], 122, [0.05, 0.1], null],          /* HC-UFMG 2025: 2 mL + 120 mL */
  ["Adrenalina — infusão contínua", 1, "min", [[4.99, 1000], [20, 4000], [150, 8000]], 50, [0.05, 0.1], [0.05, 0.5]],   /* Birmingham 2023: 1, 4 e 8 mg em 50 mL; PALS 2025: 0,1 a 1 */
  ["Noradrenalina", 0, "min", [[150, 1000]], 131, [0.05, 0.1], null],                           /* HC-UFMG 2025: 1 mL + 130 mL */
  ["Noradrenalina", 1, "min", [[4.99, 1000], [20, 4000], [150, 8000]], 50, [0.05, 0.1], [0.05, 0.5]], /* Birmingham */
  ["Dopamina", 0, "min", [[150, 160000]], 50, [5, 5], [5, 20]],                                 /* Birmingham 2023: 160 mg em 50 mL; 5 a 20 */
  ["Dobutamina", 0, "min", [[150, 250000]], 50, [5, 5], [5, 20]],                               /* Birmingham 2023: 250 mg em 50 mL; bula: 5 a 20 */
  ["Milrinona", 0, "min", [[150, 10000]], 50, [0.25, 0.25], [0.25, 0.75]],                      /* Birmingham 2023: 10 mg em 50 mL; bula: 0,25 a 0,75 */
  ["Midazolam — infusão contínua", 0, "h", [[150, 50]], 50, [0.06, 0.12], null],                /* bula Dormire: 0,06 a 0,12 mg/kg/h acima de 6 meses */
  ["Fentanil — infusão contínua", 0, "h", [[10, 500], [150, 2500]], 50, [0.5, 1], [0.5, 5]],    /* Birmingham 2023: 500 mcg/50 mL até 10 kg; puro acima */
  ["Insulina regular — cetoacidose", 0, "h", [[4.99, 10], [150, 50]], 50, [0.05, 0.1], null],
];
/* 36 casos de regressão de cartão e texto da Ficha. */
const LOTE9_CONTAS = [
  ["Adrenalina — infusão contínua",0,10,24,"cartao","Preparo: 2 mg (2 mL = 2 ampolas de 1 mg/mL) + 120 mL de SG 5% ou SF 0,9% = 122 mL (16,4 mcg/mL; o protocolo arredonda para 16) | Dose inicial (0,05–0,1 mcg/kg/min): 1,83 a 3,66 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0273 mcg/kg/min"],
  ["Adrenalina — infusão contínua",0,10,24,"ps","ADRENALINA 2 MG (2 ML) + SG 5% 120 ML (16,39 MCG/ML) EV EM BIC A 1,83 ML/H (0,05 MCG/KG/MIN; 10 KG) — PERIFÉRICO TEMPORÁRIO EM VEIA CALIBROSA, VIGIAR EXTRAVASAMENTO // ADRENALINA 2 MG (2 ML) + SG 5% 120 ML (16,39 MCG/ML) EV EM BIC A 3,66 ML/H (0,1 MCG/KG/MIN; 10 KG) — PERIFÉRICO TEMPORÁRIO EM VEIA CALIBROSA, VIGIAR EXTRAVASAMENTO"],
  ["Adrenalina — infusão contínua",1,4.5,4,"cartao","Preparo: 1 mg (1 mL da ampola de 1 mg/mL) + 49 mL de SG 5% = 50 mL (20 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,675 a 1,35 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,675 a 6,75 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0741 mcg/kg/min"],
  ["Adrenalina — infusão contínua",1,5,8,"cartao","Preparo: 4 mg (4 mL da ampola de 1 mg/mL) + 46 mL de SG 5% = 50 mL (80 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,1875 a 0,375 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,1875 a 1,875 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,267 mcg/kg/min"],
  ["Adrenalina — infusão contínua",1,20,72,"cartao","Preparo: 4 mg (4 mL da ampola de 1 mg/mL) + 46 mL de SG 5% = 50 mL (80 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,75 a 1,5 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,75 a 7,5 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0667 mcg/kg/min"],
  ["Adrenalina — infusão contínua",1,20.5,80,"cartao","Preparo: 8 mg (8 mL da ampola de 1 mg/mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,3844 a 0,769 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,3844 a 3,84 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,13 mcg/kg/min"],
  ["Adrenalina — infusão contínua",1,20.5,80,"ps","ADRENALINA 8 MG (8 ML) + SG 5% 42 ML (160 MCG/ML) EV EM BIC A 0,3844 ML/H (0,05 MCG/KG/MIN; 20,5 KG) — EM ACESSO CENTRAL · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA // ADRENALINA 8 MG (8 ML) + SG 5% 42 ML (160 MCG/ML) EV EM BIC A 0,769 ML/H (0,1 MCG/KG/MIN; 20,5 KG) — EM ACESSO CENTRAL · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA"],
  ["Noradrenalina",0,20,72,"cartao","Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 130 mL de SG 5% = 131 mL (7,6 mcg/mL; o protocolo arredonda para 8) | Dose inicial (0,05–0,1 mcg/kg/min): 7,86 a 15,72 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,00636 mcg/kg/min"],
  ["Noradrenalina",0,20,72,"ps","NORADRENALINA BASE 1 MG (1 ML) + SG 5% 130 ML (7,63 MCG/ML) EV EM BIC A 7,86 ML/H (0,05 MCG/KG/MIN; 20 KG) — PERIFÉRICO TEMPORÁRIO EM VEIA CALIBROSA, VIGIAR EXTRAVASAMENTO // NORADRENALINA BASE 1 MG (1 ML) + SG 5% 130 ML (7,63 MCG/ML) EV EM BIC A 15,72 ML/H (0,1 MCG/KG/MIN; 20 KG) — PERIFÉRICO TEMPORÁRIO EM VEIA CALIBROSA, VIGIAR EXTRAVASAMENTO"],
  ["Noradrenalina",1,25,96,"cartao","Preparo: 8 mg (8 mL da ampola de 4 mg/4 mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,469 a 0,938 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,469 a 4,6875 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,107 mcg/kg/min"],
  ["Noradrenalina",1,25,96,"ps","NORADRENALINA BASE 8 MG (8 ML) + SG 5% 42 ML (160 MCG/ML) EV EM BIC A 0,469 ML/H (0,05 MCG/KG/MIN; 25 KG) — EM ACESSO CENTRAL · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA // NORADRENALINA BASE 8 MG (8 ML) + SG 5% 42 ML (160 MCG/ML) EV EM BIC A 0,938 ML/H (0,1 MCG/KG/MIN; 25 KG) — EM ACESSO CENTRAL · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA"],
  ["Dopamina",0,12,36,"cartao","Preparo: 160 mg (32 mL) + 18 mL de SG 5% = 50 mL (3,2 mg/mL) | Dose inicial (5 mcg/kg/min): 1,125 mL/h | Faixa (5–20 mcg/kg/min): 1,125 a 4,5 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 4,44 mcg/kg/min"],
  ["Dopamina",0,12,36,"ps","DOPAMINA 160 MG (32 ML) + SG 5% 18 ML (3,2 MG/ML) EV EM BIC A 1,125 ML/H (5 MCG/KG/MIN; 12 KG) — PREFERIR ACESSO CENTRAL, PERIFÉRICO APENAS COMO PONTE · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA"],
  ["Dobutamina",0,8,12,"cartao","Preparo: 250 mg (20 mL = 1 ampola) + 30 mL de SG 5% = 50 mL (5 mg/mL) | Dose inicial (5 mcg/kg/min): 0,48 mL/h | Faixa (5–20 mcg/kg/min): 0,48 a 1,92 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 10,4 mcg/kg/min"],
  ["Dobutamina",0,8,12,"ps","DOBUTAMINA 250 MG (20 ML) + SG 5% 30 ML (5 MG/ML) EV EM BIC A 0,48 ML/H (5 MCG/KG/MIN; 8 KG)"],
  ["Milrinona",0,15,48,"cartao","Preparo: 10 mg (10 mL = 1 ampola) + 40 mL de SG 5% ou SF 0,9% = 50 mL (200 mcg/mL) | Ataque · reavaliar se hipotensão: 50 mcg/kg = 0,75 mg = 3,75 mL da solução de 200 mcg/mL, em 30 a 60 min, de seringa à parte | Dose inicial (0,25 mcg/kg/min): 1,125 mL/h | Faixa (0,25–0,75 mcg/kg/min): 1,125 a 3,375 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,222 mcg/kg/min"],
  ["Milrinona",0,15,48,"ps","MILRINONA 10 MG (10 ML) + SG 5% 40 ML (200 MCG/ML) EV EM BIC A 1,125 ML/H (0,25 MCG/KG/MIN; 15 KG) · VAZÃO CALCULADA, CONFERIR PASSO E DOSE EFETIVA NA BOMBA"],
  ["Midazolam — infusão contínua",0,12,24,"cartao","Preparo: 50 mg (10 mL da ampola de 5 mg/mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (1 mg/mL) | Dose inicial (0,06–0,12 mg/kg/h): 0,72 a 1,44 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0833 mg/kg/h"],
  ["Midazolam — infusão contínua",0,12,24,"ps","MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML (1 MG/ML) EV EM BIC A 0,72 ML/H (0,06 MG/KG/H; 12 KG) // MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML (1 MG/ML) EV EM BIC A 1,44 ML/H (0,12 MG/KG/H; 12 KG)"],
  ["Midazolam — infusão contínua",0,4,3,"cartao","Preparo: 50 mg (10 mL da ampola de 5 mg/mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (1 mg/mL) | Dose inicial (0,06 mg/kg/h): 0,24 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,25 mg/kg/h"],
  ["Midazolam — infusão contínua",0,4,3,"ps","MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML (1 MG/ML) EV EM BIC A 0,24 ML/H (0,06 MG/KG/H; 4 KG)"],
  ["Midazolam — infusão contínua",0,12,null,"cartao","Idade: Informe a idade para calcular."],
  ["Midazolam — infusão contínua",0,12,null,"ps",""],
  ["Fentanil — infusão contínua",0,8,12,"cartao","Preparo: 500 mcg (10 mL) + 40 mL de SG 5% ou SF 0,9% = 50 mL (10 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,4 a 0,8 mL/h | Faixa (0,5–5 mcg/kg/h): 0,4 a 4 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 1,25 mcg/kg/h"],
  ["Fentanil — infusão contínua",0,10,24,"ps","FENTANIL 500 MCG (10 ML) + SF 0,9% 40 ML (10 MCG/ML) EV EM BIC A 0,5 ML/H (0,5 MCG/KG/H; 10 KG) // FENTANIL 500 MCG (10 ML) + SF 0,9% 40 ML (10 MCG/ML) EV EM BIC A 1 ML/H (1 MCG/KG/H; 10 KG)"],
  ["Fentanil — infusão contínua",0,30,108,"cartao","Preparo: puro, sem diluir: 2.500 mcg em 50 mL (50 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,3 a 0,6 mL/h | Faixa (0,5–5 mcg/kg/h): 0,3 a 3 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 1,67 mcg/kg/h"],
  ["Fentanil — infusão contínua",0,30,108,"ps","FENTANIL 2.500 MCG (50 ML, PURO) (50 MCG/ML) EV EM BIC A 0,3 ML/H (0,5 MCG/KG/H; 30 KG) // FENTANIL 2.500 MCG (50 ML, PURO) (50 MCG/ML) EV EM BIC A 0,6 ML/H (1 MCG/KG/H; 30 KG)"],
  ["Insulina regular — cetoacidose",0,20,72,"cartao","Preparo: 50 unidades (0,5 mL, medido em seringa de insulina), completar com cloreto de sódio 0,9% até 50 mL (1 unidade/mL) | Dose inicial (0,05–0,1 unidade/kg/h): 1 a 2 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,05 unidade/kg/h"],
  ["Insulina regular — cetoacidose",0,20,72,"ps","INSULINA REGULAR 50 UNIDADES (0,5 ML DO FRASCO DE 100 UNIDADES/ML), COMPLETAR COM CLORETO DE SÓDIO 0,9% ATÉ 50 ML (1 UNIDADE/ML) EV EM BIC A 1 ML/H (0,05 UNIDADE/KG/H; 20 KG) — SEM BÓLUS. PREENCHER O EQUIPO COM A SOLUÇÃO ANTES DE CONECTAR. MONITORAR GLICEMIA E POTÁSSIO // INSULINA REGULAR 50 UNIDADES (0,5 ML DO FRASCO DE 100 UNIDADES/ML), COMPLETAR COM CLORETO DE SÓDIO 0,9% ATÉ 50 ML (1 UNIDADE/ML) EV EM BIC A 2 ML/H (0,1 UNIDADE/KG/H; 20 KG) — SEM BÓLUS. PREENCHER O EQUIPO COM A SOLUÇÃO ANTES DE CONECTAR. MONITORAR GLICEMIA E POTÁSSIO"],
  ["Insulina regular — cetoacidose",0,4,3,"cartao","Preparo: 10 unidades (0,1 mL, medido em seringa de insulina), completar com cloreto de sódio 0,9% até 50 mL (0,2 unidade/mL) | Dose inicial (0,05–0,1 unidade/kg/h): 1 a 2 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,05 unidade/kg/h"],
  ["Insulina regular — cetoacidose",0,5,8,"ps","INSULINA REGULAR 50 UNIDADES (0,5 ML DO FRASCO DE 100 UNIDADES/ML), COMPLETAR COM CLORETO DE SÓDIO 0,9% ATÉ 50 ML (1 UNIDADE/ML) EV EM BIC A 0,25 ML/H (0,05 UNIDADE/KG/H; 5 KG) — SEM BÓLUS. PREENCHER O EQUIPO COM A SOLUÇÃO ANTES DE CONECTAR. MONITORAR GLICEMIA E POTÁSSIO // INSULINA REGULAR 50 UNIDADES (0,5 ML DO FRASCO DE 100 UNIDADES/ML), COMPLETAR COM CLORETO DE SÓDIO 0,9% ATÉ 50 ML (1 UNIDADE/ML) EV EM BIC A 0,5 ML/H (0,1 UNIDADE/KG/H; 5 KG) — SEM BÓLUS. PREENCHER O EQUIPO COM A SOLUÇÃO ANTES DE CONECTAR. MONITORAR GLICEMIA E POTÁSSIO"],
  ["Adrenalina — infusão contínua",1,100,150,"cartao","Preparo: 8 mg (8 mL da ampola de 1 mg/mL) + 42 mL de SG 5% = 50 mL (160 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 1,875 a 3,75 mL/h | Faixa (0,05–0,5 mcg/kg/min): 1,875 a 18,75 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0267 mcg/kg/min"],
  ["Noradrenalina",1,4.5,4,"cartao","Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 49 mL de SG 5% = 50 mL (20 mcg/mL) | Dose inicial (0,05–0,1 mcg/kg/min): 0,675 a 1,35 mL/h | Faixa (0,05–0,5 mcg/kg/min): 0,675 a 6,75 mL/h | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,0741 mcg/kg/min"],
  ["Noradrenalina",0,100,150,"cartao","Preparo: 1 mg (1 mL da ampola de 4 mg/4 mL) + 130 mL de SG 5% = 131 mL (7,6 mcg/mL; o protocolo arredonda para 8) | Dose inicial (0,05–0,1 mcg/kg/min): 39,3 a 78,6 mL/h | Acima de 0,1 mcg/kg/min: passar para acesso central e para a solução em seringa | Vazão alta: no teto da dose (78,6 mL/h) os 131 mL preparados duram menos de 2 horas: rever a concentração com o protocolo do serviço | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 0,00127 mcg/kg/min"],
  ["Fentanil — infusão contínua",0,45,150,"cartao","Preparo: puro, sem diluir: 2.500 mcg em 50 mL (50 mcg/mL) | Dose inicial (0,5–1 mcg/kg/h): 0,45 a 0,9 mL/h | Faixa (0,5–5 mcg/kg/h): 0,45 a 4,5 mL/h | Acima de 40 kg: a referência usa a dose de adulto (50 a 150 mcg/h); a conta por kg pode passar disso: conferir | Bomba: Vazão calculada para o alvo. Conferir a resolução da bomba e recalcular a dose efetiva antes de programar. Não estimar entre os passos. | Conversão: 1 mL/h = 1,11 mcg/kg/h"],
  ["Midazolam — infusão contínua",0,22.5,24,"ps","MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML (1 MG/ML) EV EM BIC A 1,35 ML/H (0,06 MG/KG/H; 22,5 KG) // MIDAZOLAM 50 MG (10 ML) + SF 0,9% 40 ML (1 MG/ML) EV EM BIC A 2,7 ML/H (0,12 MG/KG/H; 22,5 KG)"]
];
const LOTE9_OBS = {
  "Adrenalina — infusão contínua": ["Somente a ampola de 1 mg/mL. Não usar a de 0,1 mg/mL para estes preparos. Choque séptico pediátrico. A SSC 2026 não estabelece preferência entre adrenalina e noradrenalina. Se necessário, começar por via periférica calibrosa com solução diluída enquanto se providencia acesso central. Vigiar extravasamento. As seringas centrais de 50 mL seguem Birmingham, com mudança de concentração aos 5 kg e acima de 20 kg. A faixa de 0,05–0,5 mcg/kg/min é a usada aqui, não um teto universal. Confirmar o padrão da unidade. Monitorar PA, FC e perfusão. Não misturar com bicarbonato. Em acesso periférico, preferir veia proximal e evitar mãos e articulações. Em extravasamento, parar a infusão naquele acesso, não lavar, garantir outra via para o suporte e acionar o protocolo local imediatamente."],
  "Noradrenalina": ["Usar norepinefrina base. 2 mg de hemitartarato equivalem a 1 mg de base por mL. Uso pediátrico fora da bula consultada. Usar SG 5%, proteger da luz e retirar gradualmente. Choque séptico pediátrico. A SSC 2026 não estabelece preferência entre adrenalina e noradrenalina. Se necessário, começar por via periférica calibrosa com solução diluída enquanto se providencia acesso central. Vigiar extravasamento. As seringas centrais de 50 mL seguem Birmingham, com mudança de concentração aos 5 kg e acima de 20 kg. A faixa de 0,05–0,5 mcg/kg/min é a usada aqui, não um teto universal. Confirmar o padrão da unidade. Monitorar PA, FC e perfusão. Não misturar com bicarbonato. Em acesso periférico, preferir veia proximal e evitar mãos e articulações. Em extravasamento, parar a infusão naquele acesso, não lavar, garantir outra via para o suporte e acionar o protocolo local imediatamente."],
  "Dopamina": ["Alternativa quando não se dispõe de adrenalina nem noradrenalina no choque séptico. Início de 5 mcg/kg/min dentro da faixa de Birmingham, titular sob ECG e PA. A solução de 3,2 mg/mL pode correr em veia periférica na emergência até obter acesso central. Risco de arritmia e necrose por extravasamento. Não misturar com bicarbonato ou outras soluções alcalinas. Uso pediátrico fora da bula consultada."],
  "Dobutamina": ["Baixo débito cardíaco (a bula diz insuficiência cardíaca aguda). Bula: em crianças, geralmente 5 a 20 mcg/kg/min, conforme a resposta. Pode causar taquicardia, arritmia e queda da pressão por vasodilatação; corrigir a hipovolemia antes. A solução de 5 mg/mL é para acesso central; em veia periférica só enquanto não houver acesso central. Não misturar com bicarbonato nem com outras soluções alcalinas."],
  "Milrinona": ["Disfunção do miocárdio com má perfusão que persiste apesar das outras drogas vasoativas (PALS 2025; a diretriz de sepse de 2026 não faz recomendação sobre inodilatadores). Manutenção de 0,25 a 0,75 mcg/kg/min. Ataque de 50 mcg/kg em 30 a 60 minutos, no limite inferior da bula pediátrica (50 a 75 mcg/kg). Em hipotensão, reavaliar com intensivista antes do ataque. Bula: uso pediátrico por até 35 horas; não recomendada na criança com insuficiência renal; o risco de plaquetopenia cresce com o tempo de infusão; cautela no recém-nascido com risco de hemorragia intraventricular; pode retardar o fechamento do canal arterial. Diluir em SG 5% ou SF 0,9%; não diluir em bicarbonato e não correr furosemida nem bumetanida na mesma via (precipita). Acesso central de preferência."],
  "Midazolam — infusão contínua": ["Sedação contínua do paciente intubado e ventilado (bula). Acima de 6 meses: ataque de 0,05 a 0,2 mg/kg em pelo menos 2 a 3 minutos e manutenção de 0,06 a 0,12 mg/kg/h (1 a 2 mcg/kg/min), ajustada em passos de 25%. Até 6 meses, iniciar com 0,06 mg/kg/h. Recém-nascidos fora do escopo. No paciente instável, titular em pequenos incrementos: causa hipotensão. Abaixo de 15 kg a bula não recomenda solução acima de 1 mg/mL (a do app tem 1 mg/mL; com a ampola de 1 mg/mL, usar 50 mL sem diluir). Reavaliar a dose com frequência, sobretudo depois de 24 horas, para evitar acúmulo. Não misturar com bicarbonato nem com outras soluções alcalinas (precipita). Não tem efeito analgésico."],
  "Fentanil — infusão contínua": ["Analgesia e sedação contínuas, em geral no paciente intubado. Dose de 0,5 a 5 mcg/kg/h (padrão do Birmingham; outra referência usa 1 a 5), titulada pelo efeito. Até 10 kg, diluir para 10 mcg/mL; acima de 10 kg, usar puro (50 mcg/mL); o padrão admite usar a solução de 10 mcg/mL em qualquer peso, o que facilita o ajuste na criança de 10 a 20 kg (o app não calcula essa opção). Depressão respiratória, rigidez torácica com bólus rápido e tolerância com o uso prolongado; ter naloxona à mão. A bula brasileira indica uso a partir de 2 anos e não traz dose de infusão contínua em crianças."],
  "Insulina regular — cetoacidose": ["Na cetoacidose pediátrica, iniciar insulina regular IV sem bólus, 1–2 h após começar os fluidos e com K ≥ 3,5 mmol/L. Padrão de 0,1 unidade/kg/h. Considerar 0,05 na acidose leve a moderada ou em criança pequena sensível à insulina, especialmente antes dos 5 anos. Reavaliar se a acidose não melhorar. Preferir linha exclusiva. Preencher o equipo com a solução de insulina antes de conectar. Usual de 1 unidade/mL. Abaixo de 5 kg, o modelo usa 0,2 unidade/mL para evitar vazões muito pequenas. Conferir a concentração e a precisão da bomba. Monitorar glicemia, balanço e estado neurológico pelo menos de hora em hora, além de ECG, eletrólitos, cetonas e acidose. Associar glicose a 5% ao atingir cerca de 300 mg/dL ou antes se a queda superar 90 mg/dL/h. Ajustar o aporte de glicose até resolver a cetoacidose. Não suspender só porque a glicemia normalizou. Se K cair abaixo de 3,0 mmol/L durante o tratamento, pausar e corrigir com monitorização."]
};
const LOTE9_NV = {
  "Adrenalina — infusão contínua": ["SSC pediátrica 2026, HC-UFMG, Birmingham Children’s Hospital 2023 e Efrinalin.","","Usar a ampola de 1 mg/mL: não serve a Adren Ped 0,1 mg/mL | Bomba de infusão; conferir preparo e vazão com outra pessoa | Extravasamento causa necrose: vigiar o acesso"],
  "Noradrenalina": ["SSC pediátrica 2026, HC-UFMG, Birmingham Children’s Hospital 2023 e norepinefrina Hipolabor.","","Bomba de infusão; conferir preparo e vazão com outra pessoa | Extravasamento causa necrose: vigiar o acesso"],
  "Dopamina": ["Dopacris, SES-DF 2025 e Birmingham Children’s Hospital 2023.","","Só se não houver adrenalina nem noradrenalina | Extravasamento causa necrose: vigiar o acesso"],
  "Dobutamina": ["Dobutamina ABL, SES-DF 2025 e Birmingham Children’s Hospital 2023.","","Inotrópico: pode baixar a pressão"],
  "Milrinona": ["Primacor IV, SSC pediátrica 2026 e Birmingham Children’s Hospital 2023.","","Vasodilata: pode baixar a pressão | Bula: não usar na criança com insuficiência renal"],
  "Midazolam — infusão contínua": ["Dormire · uso em UTI e Birmingham Children’s Hospital.","","Só em paciente intubado e ventilado"],
  "Fentanil — infusão contínua": ["Birmingham Children’s Hospital e Fentanest. Regime de UTI pediátrica fora da bula.","","Só com via aérea segura e monitorização contínua"],
  "Insulina regular — cetoacidose": ["ISPAD 2026, cetoacidose pediátrica. CPS, bula de Novolin R e SES-DF.","","Sem bólus | Iniciar 1–2 h após o início dos fluidos | K ≥ 3,5 mmol/L para iniciar | Durante a infusão, pausar se K < 3,0 mmol/L"]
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
const LOTE9_FONTE = {
  "Adrenalina — infusão contínua": ["SSC pediátrica 2026, HC-UFMG, Birmingham Children’s Hospital 2023 e Efrinalin.",null],
  "Noradrenalina": ["SSC pediátrica 2026, HC-UFMG, Birmingham Children’s Hospital 2023 e norepinefrina Hipolabor.",null],
  "Dopamina": ["Dopacris, SES-DF 2025 e Birmingham Children’s Hospital 2023.",null],
  "Dobutamina": ["Dobutamina ABL, SES-DF 2025 e Birmingham Children’s Hospital 2023.",null],
  "Milrinona": ["Primacor IV, SSC pediátrica 2026 e Birmingham Children’s Hospital 2023.",null],
  "Midazolam — infusão contínua": ["Dormire · uso em UTI e Birmingham Children’s Hospital.",null],
  "Fentanil — infusão contínua": ["Birmingham Children’s Hospital e Fentanest. Regime de UTI pediátrica fora da bula.",null],
  "Insulina regular — cetoacidose": ["ISPAD 2026, cetoacidose pediátrica. CPS, bula de Novolin R e SES-DF.",null]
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
  const r = await page.evaluate(([L, PEDX, TAB, CONTAS, OBS, NV, PREP, PESOS, FONTE]) => {
    const sai = {}, ped = n => MEDS.filter(x => x.nome === n)[0], PED = Object.keys(L.PED);
    sai.faltam = PED.filter(n => MEDS.filter(x => x.nome === n).length !== 1);
    if (sai.faltam.length) return sai;
    const ef = (n, k) => efetivo(ped(n), ped(n).aps ? k : null);
    const cartao = (n, k, w, i) => calcular(ef(n, k), w, i).linhas.map(l => l.join(": ")).join(" | ");
    const ps = (n,k,w,i) => { const m=ef(n,k); return (m.cadInfantil?linhasCatalogoPed(m,w,i):linhasPSped(m,w,i)).join(" // "); };
    sai.ped = [];
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", ")];
      ["classe", "via", "apresentação", "nomes comerciais"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); }); });
    sai.nPed = Object.keys(PEDX).length;
    sai.contas = []; sai.nContas = CONTAS.length;
    CONTAS.forEach(c => { const v = c[4] === "ps" ? ps(c[0], c[1], c[2], c[3]) : cartao(c[0], c[1], c[2], c[3]); if (v !== c[5]) sai.contas.push(c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m (" + c[4] + "): veio «" + v + "»"); });
    /* Varredura de 3 a 150 kg: a vazão do cartão e da linha de conduta sai da tabela escrita à mão, não da fórmula do aplicativo. */
    const num = t => Number(String(t).replace(/\./g, "").replace(",", "."));
    sai.var = []; sai.nVar = 0;
    const ADU={"Midazolam — infusão contínua":"1 a 10 mg/h","Fentanil — infusão contínua":"50 a 150 mcg/h"};
    TAB.forEach(t => { const n = t[0], k = t[1], porMin = t[2] === "min" ? 60 : 1;
      PESOS.forEach(w => [3, 6, 6.1, 8, 150].forEach(i => { sai.nVar++;
        const massa = t[3].filter(b => w <= b[0])[0][1], conc = massa / t[4];
        const ini = n === "Midazolam — infusão contínua" && i <= 6 ? [0.06, 0.06] : t[5];
        const c = cartao(n, k, w, i), p = ps(n, k, w, i), onde = n + " [" + k + "] " + w + " kg, " + i + " m: ";
        const [piso,limite]=t[6]||ini;
        const valida=(volume,alvo)=>{
          const real=num(volume)*conc/(w*porMin);
          return real>=piso-1e-9&&real<=limite+1e-9&&Math.abs(real-alvo)<=alvo*.001+1e-9;
        };
        const mi = /Dose inicial \([^)]*\): ([\d.,]+)(?: a ([\d.,]+))? mL\/h/.exec(c), mf = /Faixa \([^)]*\): ([\d.,]+) a ([\d.,]+) mL\/h/.exec(c);
        if(!mi||!valida(mi[1],ini[0])||(ini[0]===ini[1]?mi[2]!=null:!valida(mi[2],ini[1])))sai.var.push(onde+"início "+mi);
        if(t[6]?!mf||!valida(mf[1],piso)||!valida(mf[2],limite):!!mf)sai.var.push(onde+"faixa "+mf);
        const lp=p.split(" // "),doses=ini[0]===ini[1]?[ini[0]]:ini;
        if(lp.length!==doses.length)sai.var.push(onde+"número de linhas");
        doses.forEach((d,q)=>{
          const ml=/ EV EM BIC A ([\d.,]+) ML\/H \(([\d.,]+) ([^;]+); ([\d.,]+) KG\)/.exec(lp[q]||"");
          const un=(n.startsWith("Insulina")?"UNIDADE":n.startsWith("Midazolam")?"MG":"MCG")+"/KG/"+(porMin===60?"MIN":"H");
          if(!ml||!valida(ml[1],d)||ml[1]!==mi?.[1+q]||num(ml[2])!==d||ml[3]!==un||num(ml[4])!==w)sai.var.push(onde+"conduta "+lp[q]);
          const v=d*w*porMin/conc;
          if(Math.abs(v*100-Math.round(v*100))>1e-8&&!lp[q]?.includes("CONFERIR PASSO"))sai.var.push(onde+"resolução não sinalizada");
        });







        /* aviso de vazão alta: no teto da dose, o volume preparado dura menos de 2 horas; linha de adulto só acima de 40 kg, com a dose escrita à mão */
        const teto = (t[6] || ini)[1] * w * porMin / conc, ma = /Vazão alta: no teto da dose \(([\d.,]+) mL\/h\) os (\d+) mL preparados duram menos de 2 horas/.exec(c);
        if ((t[4] / teto < 2) !== !!ma || (ma && (!valida(ma[1], limite) || +ma[2] !== t[4]))) sai.var.push(onde + "vazão alta «" + (ma ? ma[0] : "sem aviso") + "» com teto de " + teto.toFixed(2) + " mL/h em " + t[4] + " mL");
        const fa = "Acima de 40 kg: a referência usa a dose de adulto (" + ADU[n] + "); a conta por kg pode passar disso: conferir";
        if ((c.indexOf(fa) >= 0) !== (!!ADU[n] && w > 40) || (!ADU[n] && /Acima de 40 kg/.test(c))) sai.var.push(onde + "linha de adulto");
        if(!c.includes("Conferir a resolução da bomba"))sai.var.push(onde+"aviso de resolução");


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
      const insulina=n.startsWith("Insulina");
      const mm=/^Preparo: (puro, sem diluir: )?([\d.,]+) (mg|mcg|unidades)\b/.exec(pr);
      if(!mm||num(mm[2])!==massa||mm[3]!== (insulina?"unidades":un)||!!mm[1] !== (dil===0))erro("massa");
      if(dil===0){
        const mp=/ em ([\d,]+) mL \(/.exec(pr);
        if(!mp||num(mp[1])!==fim||Math.abs(vol-fim)>1e-9)erro("puro");
      }else{
        const mv=/^Preparo: [\d.,]+ (?:mg|mcg|unidades) \(([\d,]+) mL[^)]*\)/.exec(pr);
        if(!mv||Math.abs(num(mv[1])-vol)>1e-9)erro("volume de origem");
        if(insulina){
          if(!/seringa de insulina\), completar com cloreto de sódio 0,9% até 50 mL/.test(pr))erro("insulina");
        }else{
          const md=/\) \+ ([\d,]+) mL de (SF 0,9%|SG 5%|SG 5% ou SF 0,9%) = ([\d,]+) mL \(/.exec(pr);
          if(!md||num(md[1])!==dil||md[2]!==bd[4]||num(md[3])!==fim)erro("diluente");
        }
      }
      const mc=/\(([\d,]+) (mcg|mg|unidade)\/mL(?:; o protocolo arredonda para \d+)?\)$/.exec(pr),real=massa/fim;
      const conv=(x,u)=>u==="unidade"&&insulina||u===un?x:u==="mcg"&&un==="mg"?x/1000:NaN;
      if(!mc||!perto(conv(num(mc[1]),mc[2]),real,.005))erro("concentração");
      const cv=/Conversão: 1 mL\/h = ([\d.,]+) (\S+)$/.exec(c);
      if(!cv||!perto(num(cv[1])*w*porMin,real*fat,.006))erro("conversão");
      ps(n,k,w,24).split(" // ").forEach(l=>{
        const cc=/\(([\d.,]+) (MCG|MG|UNIDADE)\/ML\) EV EM BIC A /.exec(l);
        if(!cc||!perto(conv(num(cc[1]),cc[2].toLowerCase()),real,.001))erro("concentração da linha "+l);
        if(insulina){
          const r=/^INSULINA REGULAR (\d+) UNIDADES \(([\d,]+) ML DO FRASCO DE 100 UNIDADES\/ML\), COMPLETAR COM CLORETO DE SÓDIO 0,9% ATÉ 50 ML/.exec(l);
          if(!r||+r[1]!==massa||num(r[2])!==vol||!/SEM BÓLUS.+PREENCHER O EQUIPO.+POTÁSSIO/.test(l))erro("unidades, potássio ou equipo na referência");
          return;
        }
        const ml=/^.+? ([\d.,]+) (MG|MCG) \(([\d,]+) ML(, PURO)?\)(?: \+ (SG 5%|SF 0,9%) ([\d,]+) ML)? \(/.exec(l);
        if(!ml||num(ml[1])!==massa||ml[2]!==un.toUpperCase()||num(ml[3])!==vol||
            (dil===0?!ml[4]||ml[5]!=null:!!ml[4]||ml[5]!==bd[5]||num(ml[6])!==dil))erro("conduta "+l);
      });














      });
    });
    sai.apNor = ped("Noradrenalina").apres; sai.apAdr = ped("Adrenalina — infusão contínua").apres;   /* a apresentação do item com dois preparos só estava na fotografia */
    sai.fonte = []; sai.nFonte = Object.keys(FONTE).length;
    PED.forEach(n => { const m0 = ped(n), e = FONTE[n] || []; if (m0.fonte !== e[0]) sai.fonte.push(n + " (fonte): «" + m0.fonte + "»"); if ((m0.nv??null) !== e[1]) sai.fonte.push(n + " (não verificado): «" + m0.nv + "»"); });
    /* Limites: sem linha de conduta fora de 3 a 150 kg; adrenalina e noradrenalina em veia periférica nunca mostram dose acima de 0,1 */
    sai.lim = [];
    PED.forEach(n => (ped(n).aps || [null]).forEach((a, k) => { [2.9, 150.5].forEach(w => { if (ps(n, k, w, 24)) sai.lim.push(n + " [" + k + "] tem conduta com " + w + " kg"); }); }));
    ["Adrenalina — infusão contínua", "Noradrenalina"].forEach(n => { [3, 10, 40, 100].forEach(w => { const c = cartao(n, 0, w, 24); if (/Faixa/.test(c) || !/Acima de 0,1 mcg\/kg\/min: passar para acesso central e para a solução em seringa/.test(c)) sai.lim.push(n + " periférica " + w + " kg: «" + c + "»"); }); });
    /* Midazolam exige idade. Testar os dois lados dos seis meses. */
    [[5, 5.9, 1], [5, 6, 1], [5, 6.1, 2], [5, null, 0], [30, 150, 2]].forEach(x => { const q = ps("Midazolam — infusão contínua", 0, x[0], x[1]).split(" // ").filter(Boolean).length; if (q !== x[2]) sai.lim.push("midazolam " + x[0] + " kg, " + x[1] + " m: " + q + " linha(s)"); });
    /* milrinona: ataque de 50 mcg/kg em mg e em mL da solução preparada, de 200 mcg/mL (0,25 mL/kg) */
    PESOS.forEach(w => { const m = /50 mcg\/kg = ([\d.,]+) mg = ([\d.,]+) mL da solução de 200 mcg\/mL, em 30 a 60 min, de seringa à parte/.exec(cartao("Milrinona", 0, w, 24)); if (!m || Math.abs(num(m[1]) - 0.05 * w) > 0.00005 + 1e-9 || Math.abs(num(m[2]) - 0.25 * w) > 0.00005 + 1e-9) sai.lim.push("milrinona " + w + " kg: ataque «" + (m ? m[0] : "") + "»"); });
    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(n => OBS[n].forEach(t => { sai.nObs++; if (ped(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.semObs = PED.filter(n => !OBS[n]);
    sai.nv = []; sai.nNv = Object.keys(NV).length;
    PED.forEach(n => { const m0 = ped(n), e = NV[n] || [];
      if ((m0.fonte || "").indexOf(e[0]) < 0) sai.nv.push(n + " (fonte)"); if ((m0.nv || "")!==e[1]) sai.nv.push(n + " (não verificado)"); if ((m0.tags || []).join(" | ") !== e[2]) sai.nv.push(n + " (etiquetas): «" + (m0.tags || []).join(" | ") + "»"); });
    sai.vazios = PED.filter(n => { const m0 = ped(n); return !m0.obs || !m0.fonte || m0.rx || !usoUnidadePed(m0); });
    const nomes = MEDS.map(m => m.nome), pos = n => nomes.indexOf(n);
    sai.ordem = pos("Glicose — hipoglicemia") + 1 === pos(PED[0]) && PED.every((n, k) => pos(n) === pos(PED[0]) + k) && pos(PED[7]) + 1 === pos("Expansão volêmica — choque");
    const cats = []; MEDS.forEach(m => { if (cats.indexOf(m.cat) < 0) cats.push(m.cat); });
    sai.n = MEDS.length + "/" + TOPICOS.length + "/" + ADULTO.length; sai.cats = cats.length + ": " + cats.join(", ");
    sai.fun=[0.994,0.995,0.105,0.145,1.25,1.35,18.75,1234.56].map(v=>vzInf(v)).join(" ; ");
    sai.fun2=[vzInf(1.235,0,1.235),vzInf(.101,.1,.2),vzInf(9.996,9.996,9.996),vzInf(0)].join(" ; ");
    Object.entries(ADU).map(([n,d])=>[n,0,d]).forEach(x=>{




      [[40, false], [40.01, true], [40.1, true]].forEach(y => { if ((cartao(x[0], x[1], y[0], 150).indexOf("Acima de 40 kg: a referência usa a dose de adulto (" + x[2] + "); a conta por kg pode passar disso: conferir") >= 0) !== y[1]) sai.lim.push(x[0] + " [" + x[1] + "] " + y[0] + " kg: linha de adulto"); }); });
    sai.marcasOrfas = Object.keys(MARCAS).filter(k => !MEDS.some(m => m.nome === k) && !ADULTO.some(m => m.nome === k) && !TOPICOS.some(t => t[0] === k));
    return sai;
  }, [LOTE9, LOTE9_PED, LOTE9_TAB, LOTE9_CONTAS, LOTE9_OBS, LOTE9_NV, LOTE9_PREP, LOTE9_PESOS, LOTE9_FONTE]);
  checa("lote 9: os 8 itens existem, uma vez cada", r.faltam.length === 0, r.faltam.join(", "));
  if (r.faltam.length) { await page.close(); return; }
  checa("lote 9: classe, via, apresentações e nomes comerciais iguais ao escrito à mão", r.ped.length === 0 && r.nPed === 8, r.ped.slice(0, 4).join(" || "));
  checa("lote 9: cartões e linhas de conduta de regressão (36 casos)", r.contas.length === 0 && r.nContas === 36, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 9, de 3 a 150 kg: a vazão do cartão e a da linha de conduta saem da massa, do volume e da dose escritos à mão para cada preparo, com as trocas de solução por peso (5 e 20 kg nas catecolaminas; 10 kg no fentanil; 5 kg na insulina), e nunca fogem mais de 0,1% da dose calculada, sempre dentro da faixa", r.var.length === 0 && r.nVar === 15150, r.nVar + " contas; " + r.var.slice(0, 4).join(" || "));
  checa("lote 9: sem linha de conduta fora de 3 a 150 kg; veia periférica só até 0,1 mcg/kg/min; midazolam com 0,12 mg/kg/h só acima de 6 meses; ataque da milrinona de 50 mcg/kg", r.lim.length === 0, r.lim.slice(0, 4).join(" || "));
  checa("lote 9: doses, indicação, acesso e avisos de bula seguem nos cuidados dos 8 itens", r.obs.length === 0 && r.nObs === 8 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 9: fonte principal, o que cada item declara como não verificado e as etiquetas seguem como escritos à mão", r.nv.length === 0 && r.nNv === 8, r.nv.join(", "));
  checa("lote 9, de 3 a 150 kg: em cada preparo, o volume tirado da ampola, o diluente, o volume final, a concentração escrita e a linha de conversão batem com a conta feita a partir da concentração da ampola; a linha de conduta repete massa, volume e diluente", r.prep.length === 0 && r.nPrep === 3030, r.nPrep + " contas; " + r.prep.slice(0, 4).join(" || "));
  checa("lote 9: fonte e não verificado dos 8 itens iguais, por inteiro, à versão revisada; a noradrenalina declara a ampola de 4 mg de base em 4 mL", r.fonte.length === 0 && r.nFonte === 8 && r.apNor === "Ampola de 4 mL com 4 mg de noradrenalina (norepinefrina) base (1 mg/mL; 8 mg de hemitartarato)" && r.apAdr === "Ampola de 1 mL com 1 mg de adrenalina (epinefrina), 1 mg/mL (1:1.000)", r.fonte.slice(0, 3).join(" || ") + " / " + r.apNor);
  checa("lote 9: nenhum item sem cuidados ou fonte; nenhum tem receita e todos são de uso na unidade", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 9: os 8 itens ficam juntos, depois da glicose da hipoglicemia e antes da expansão volêmica", r.ordem === true, String(r.ordem));
  checa("lote 9: a Pediatria passa de 131 para 139 itens, com a classe nova Infusão contínua (14 classes; 152 itens e 15 classes com os lotes 10, que traz Neurologia, e 12); adulto (359) e tópicos (13) não mudam", r.n === "152/13/359" && r.cats === "15: Analgésicos, Antibióticos VO, Antibióticos IV/IM, Anti-histamínicos, Antieméticos, Corticoides, Inalatórios, Respiratório, Sedação e intubação, Emergência, Infusão contínua, Hidratação, Outros, Neurologia, Olhos, ouvidos e pele", r.n + " / " + r.cats);
  checa("precisão da vazão no texto, teto, taxa fixa e zero",r.fun==="0,994 ; 0,995 ; 0,105 ; 0,145 ; 1,25 ; 1,35 ; 18,75 ; 1234,56"&&r.fun2==="1,235 ; 0,101 ; 9,996 ; —",r.fun+" / "+r.fun2);
  checa("lote 9: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "10"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "2");
  await page.fill("#busca", "hyponor"); await page.waitForTimeout(250);
  let c = await item(page, /^Noradrenalina/);
  let t = await c.innerText();
  checa("noradrenalina, 10 kg, por veia periférica, concentração em base e vigilância", (await c.locator(".marcas").innerText())==="Nomes comerciais: Hyponor (confira forma e concentração)."&&/1 mg \(1 mL da ampola de 4 mg\/4 mL\) \+ 130 mL de SG 5% = 131 mL/.test(t)&&/3,93 a 7,86 mL\/h/.test(t)&&(await c.locator(".pslinha").innerText())==="NORADRENALINA BASE 1 MG (1 ML) + SG 5% 130 ML (7,63 MCG/ML) EV EM BIC A 3,93 ML/H (0,05 MCG/KG/MIN; 10 KG) — PERIFÉRICO TEMPORÁRIO EM VEIA CALIBROSA, VIGIAR EXTRAVASAMENTO"&&!await c.locator(".bloco button",{hasText:"+ Receita"}).count(),t.slice(0,500));
  const ops = await c.locator(".opcoesPS label").allTextContents();
  checa("noradrenalina, via e dose em cada escolha",ops.length===2&&/3,93 ML\/H \(0,05 MCG\/KG\/MIN; 10 KG\)/.test(ops[0])&&/7,86 ML\/H \(0,1 MCG\/KG\/MIN; 10 KG\)/.test(ops[1]),ops.join(" | "));
  await c.locator(".bloco button", { hasText: "+ Conduta" }).click();
  const cond=await page.evaluate(()=>ficha.cd);
  checa("noradrenalina: o botão de conduta leva a linha com preparo e vazão para a conduta", /NORADRENALINA BASE 1 MG \(1 ML\) \+ SG 5% 130 ML \(7,63 MCG\/ML\) EV EM BIC A 3,93 ML\/H \(0,05 MCG\/KG\/MIN; 10 KG\)/.test(cond), cond.slice(0, 200));
  await page.fill("#busca", "insulina regular"); await page.waitForTimeout(250);
  c = await item(page, /^Insulina regular — cetoacidose/);
  t = await c.innerText();
  checa("insulina regular a 10 kg, condições de início e limiares distintos sem vazões prévias", /Sem bólus/.test(t) && /Iniciar 1–2 h após o início dos fluidos/.test(t) && /K ≥ 3,5 mmol\/L para iniciar/.test(t) && /pausar se K < 3,0 mmol\/L/.test(t) && !/0,5 a 1 mL\/h/.test(t) && /Quadro clínico confirmado/.test(t), t.replace(/\n/g, " | ").slice(0,400));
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
/* Metadados e casos de regressão. As fórmulas de referência são independentes, logo abaixo. */
const LOTE10_PED = {
  "Aciclovir — varicela": ["Outros","VO","Suspensão 40 mg/mL (200 mg/5 mL) | Comprimido 200 mg | Comprimido 400 mg","HPMix, Zovirax","Não é rotina na criança saudável: ver indicações | Começar nas primeiras 24 horas do exantema",24,null],
  "Aciclovir — gengivoestomatite herpética": ["Outros","VO","Suspensão 40 mg/mL (200 mg/5 mL) | Comprimido 200 mg","HPMix, Zovirax","Começar nas primeiras 72 horas",12,null],
  "Secnidazol": ["Outros","VO","Pó para suspensão oral 30 mg/mL (frascos de 15 e de 30 mL)","","Frasco de 15 mL serve até 15 kg; o de 30 mL, até 30 kg",24,null],
  "Fenobarbital oral": ["Neurologia","VO","Gotas 40 mg/mL (1 gota = 1 mg) | Comprimido 100 mg","Gardenal, Fenocris","Receita de controle especial | Não suspender de uma vez",1,"c1"],
  "Ácido valproico / valproato de sódio": ["Neurologia","VO","Xarope 50 mg/mL em ácido valproico (250 mg/5 mL) | Cápsula 250 mg (ácido valproico)","Depakene, Epilenil, Lavie","Receita de controle especial | Bula: contraindicado abaixo de 10 anos | Menor de 2 anos: risco maior de hepatotoxicidade fatal | Evitar em meninas e adolescentes que possam engravidar",120,"c1"],
  "Carbamazepina": ["Neurologia","VO","Suspensão oral 20 mg/mL (2%)","Tegretol, Uni-Carbamaz","",1,"c1"],
  "Levetiracetam": ["Neurologia","VO","Solução oral 100 mg/mL","Keppra, Etira","Receita de controle especial | A partir de 50 kg: dose de adulto",1,"c1"],
  "Oxcarbazepina": ["Neurologia","VO","Suspensão oral 60 mg/mL","Trileptal, Oxcarb","Receita de controle especial | Alergia à carbamazepina: 1 em 4 reage também",1,"c1"]
};
const LOTE10_CONTAS = [
  ["Fenobarbital oral",0,12,36,0,"c","Dose: 36 – 48 mg | Volume: 0,9 – 1,2 mL | Gotas: 36 – 48 gotas | Frequência: 1x/dia, à noite | Total/dia: 36 – 48 mg"],
  ["Fenobarbital oral",0,12,36,0,"rx","Fenobarbital 40 mg/mL, solução oral (gotas) => Dar 36 gotas (36 mg, dose total em gotas) por via oral 1 vez ao dia à noite, diluídas em água, conforme manutenção já acompanhada. Não interromper sem orientação médica."],
  ["Fenobarbital oral",0,110,200,0,"rx","Fenobarbital 40 mg/mL, solução oral (gotas) => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fenobarbital oral",0,30,108,0,"rx","Fenobarbital 40 mg/mL, solução oral (gotas) => Dar 90 gotas (90 mg, dose total em gotas) por via oral 1 vez ao dia à noite, diluídas em água, conforme manutenção já acompanhada. Não interromper sem orientação médica."],
  ["Fenobarbital oral",1,60,180,0,"c","Referência: Os comprimidos de Gardenal e Fenocris consultados são de uso adulto. Usar a apresentação pediátrica apropriada."],
  ["Fenobarbital oral",1,60,180,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fenobarbital oral",1,25,96,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fenobarbital oral",1,30,108,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fenobarbital oral",1,12,36,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ácido valproico / valproato de sódio",0,20,72,0,"c","Apresentação: Fora da faixa deste esquema."],
  ["Ácido valproico / valproato de sódio",0,20,72,0,"rx","Valproato de sódio equivalente a 50 mg de ácido valproico/mL, xarope => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ácido valproico / valproato de sódio",0,20,72,1,"rx","Valproato de sódio equivalente a 50 mg de ácido valproico/mL, xarope => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Ácido valproico / valproato de sódio",0,70,200,0,"c","Alvo teórico: 525 mg | Volume para início: 10,5 mL (525 mg) por tomada com seringa oral. Total de 1.050 mg/dia | Frequência: 12/12 h · início pela bula"],
  ["Ácido valproico / valproato de sódio",1,35,120,0,"rx","Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 35 kg — escolher forma líquida]"],
  ["Ácido valproico / valproato de sódio",1,20,72,0,"rx","Ácido valproico 250 mg, cápsula => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Carbamazepina",null,18,60,0,"c","Início: 100 mg/dia em 4 tomadas | Dose: 1,25 mL (25 mg) | Frequência: 6/6 h | Manutenção usual: 180 – 360 mg/dia, apenas após titular | Teto da bula por dia: 630 mg"],
  ["Carbamazepina",null,18,60,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 1,25 mL (25 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,30,100,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 1,25 mL (25 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,30,null,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => [informe a idade para conferir o esquema]"],
  ["Carbamazepina",null,60,180,0,"c","Início: 100 mg/dia em 4 tomadas | Dose: 1,25 mL (25 mg) | Frequência: 6/6 h | Manutenção usual: 600 – 1.000 mg/dia, apenas após titular | Teto da bula por dia: 1.000 mg"],
  ["Carbamazepina",null,60,180,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 1,25 mL (25 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,15,47,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 0,75 mL (15 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,15,48,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 0,75 mL (15 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,8,12,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 0,5 mL (10 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,30,143,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 1,25 mL (25 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Carbamazepina",null,30,144,0,"rx","Carbamazepina 20 mg/mL, suspensão oral => Agitar o frasco. Dar 1,25 mL (25 mg) por via oral de 6 em 6 horas durante ou após as refeições, com seringa oral. Reavaliar antes de ajustar. Não interromper sem orientação médica."],
  ["Ácido valproico / valproato de sódio",1,40,144,1,"rx","Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 40 kg — escolher forma líquida]"],
  ["Ácido valproico / valproato de sódio",1,44,150,0,"rx","Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 44 kg — escolher forma líquida]"],
  ["Ácido valproico / valproato de sódio",1,45,150,0,"rx","Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 45 kg — escolher forma líquida]"],
  ["Ácido valproico / valproato de sódio",1,39,144,1,"rx","Ácido valproico 250 mg, cápsula => [esta apresentação não se ajusta a 39 kg — escolher forma líquida]"],
  ["Fenobarbital oral",1,27,100,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Fenobarbital oral",1,26.5,100,0,"rx","Fenobarbital 100 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Levetiracetam",null,5,4,0,"c","Dose: 35 – 105 mg | Volume teórico: 0,35 – 1,05 mL | Início por tomada: 0,35 mL (35 mg). Confirmar a graduação da seringa oral. | Frequência: 12/12 h | Total/dia: 70 – 210 mg"],
  ["Levetiracetam",null,5,4,0,"rx","Levetiracetam 100 mg/mL, solução oral => Dar 0,35 mL (35 mg) da solução de 100 mg/mL por via oral de 12 em 12 horas, com seringa oral graduada. Confirmar a medida com a farmácia se a seringa não tiver a graduação indicada. Não suspender sem orientação médica."],
  ["Levetiracetam",null,9.5,null,0,"rx","Levetiracetam 100 mg/mL, solução oral => [informe a idade para conferir o esquema]"],
  ["Levetiracetam",null,10,null,0,"rx","Levetiracetam 100 mg/mL, solução oral => [informe a idade para conferir o esquema]"],
  ["Levetiracetam",null,9.5,4,0,"rx","Levetiracetam 100 mg/mL, solução oral => Dar 0,67 mL (67 mg) da solução de 100 mg/mL por via oral de 12 em 12 horas, com seringa oral graduada. Confirmar a medida com a farmácia se a seringa não tiver a graduação indicada. Não suspender sem orientação médica."],
  ["Levetiracetam",null,12,36,0,"c","Dose: 120 – 360 mg | Volume teórico: 1,2 – 3,6 mL | Início por tomada: 1,2 mL (120 mg). Confirmar a graduação da seringa oral. | Frequência: 12/12 h | Total/dia: 240 – 720 mg"],
  ["Levetiracetam",null,12,36,0,"rx","Levetiracetam 100 mg/mL, solução oral => Dar 1,2 mL (120 mg) da solução de 100 mg/mL por via oral de 12 em 12 horas, com seringa oral graduada. Confirmar a medida com a farmácia se a seringa não tiver a graduação indicada. Não suspender sem orientação médica."],
  ["Levetiracetam",null,49.5,150,0,"rx","Levetiracetam 100 mg/mL, solução oral => Dar 4,95 mL (495 mg) da solução de 100 mg/mL por via oral de 12 em 12 horas, com seringa oral graduada. Confirmar a medida com a farmácia se a seringa não tiver a graduação indicada. Não suspender sem orientação médica."],
  ["Levetiracetam",null,50,150,0,"c","Dose: 500 – 1.500 mg | Volume teórico: 5 – 15 mL | Início por tomada: 5 mL (500 mg). Confirmar a graduação da seringa oral. | Frequência: 12/12 h | Total/dia: 1.000 – 3.000 mg"],
  ["Levetiracetam",null,80,200,0,"c","Dose: 500 – 1.500 mg | Volume teórico: 5 – 15 mL | Início por tomada: 5 mL (500 mg). Confirmar a graduação da seringa oral. | Frequência: 12/12 h | Total/dia: 1.000 – 3.000 mg"],
  ["Levetiracetam",null,80,200,0,"rx","Levetiracetam 100 mg/mL, solução oral => Dar 5 mL (500 mg) da solução de 100 mg/mL por via oral de 12 em 12 horas, com seringa oral graduada. Confirmar a medida com a farmácia se a seringa não tiver a graduação indicada. Não suspender sem orientação médica."],
  ["Oxcarbazepina",null,25,96,0,"c","Alvo teórico: 100 mg | Volume para início: 1,7 mL (102 mg) por tomada com seringa oral. Total de 204 mg/dia | Frequência: 12/12 h · dose inicial"],
  ["Oxcarbazepina",null,25,96,0,"rx","Oxcarbazepina 60 mg/mL, suspensão oral => Agitar bem. Dar 1,7 mL (102 mg) com seringa oral por via oral de 12 em 12 horas. Uso contínuo: não interromper sem orientação médica."],
  ["Oxcarbazepina",null,25,96,1,"rx","Oxcarbazepina 60 mg/mL, suspensão oral => Agitar bem. Dar 2 mL (120 mg) com seringa oral por via oral de 12 em 12 horas. Uso contínuo: não interromper sem orientação médica."],
  ["Oxcarbazepina",null,60,180,0,"c","Alvo teórico: 240 mg | Volume para início: 4 mL (240 mg) por tomada com seringa oral. Total de 480 mg/dia | Frequência: 12/12 h · dose inicial"],
  ["Oxcarbazepina",null,80,200,0,"rx","Oxcarbazepina 60 mg/mL, suspensão oral => Agitar bem. Dar 5 mL (300 mg) com seringa oral por via oral de 12 em 12 horas. Uso contínuo: não interromper sem orientação médica."],
  ["Oxcarbazepina",null,70,200,1,"rx","Oxcarbazepina 60 mg/mL, suspensão oral => Agitar bem. Dar 5 mL (300 mg) com seringa oral por via oral de 12 em 12 horas. Uso contínuo: não interromper sem orientação médica."],
  ["Aciclovir — varicela",0,12,36,0,"c","Dose: 240 mg | Volume: 6 mL | Frequência: 6/6 h por 5 dias | Total/dia: 960 mg"],
  ["Aciclovir — varicela",0,12,36,0,"rx","Aciclovir 40 mg/mL, suspensão oral — 120 mL no total => Dar 6 mL (240 mg) com seringa oral por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela",0,45,150,0,"rx","Aciclovir 40 mg/mL, suspensão oral — 400 mL no total => Dar 20 mL (800 mg) com seringa oral por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela",1,10,24,0,"rx","Aciclovir 200 mg, comprimido => [apresentação fora da faixa deste esquema ou somente para referência]"],
  ["Aciclovir — varicela",2,20,72,0,"rx","Aciclovir 400 mg, comprimido — 20 comprimidos => Tomar 1 comprimido por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — varicela",2,45,150,0,"rx","Aciclovir 400 mg, comprimido — 40 comprimidos => Tomar 2 comprimidos por via oral de 6 em 6 horas por 5 dias."],
  ["Aciclovir — gengivoestomatite herpética",0,12,36,0,"c","Dose: 180 mg | Volume: 4,5 mL | Frequência: 5x/dia por 7 dias | Total/dia: 900 mg"],
  ["Aciclovir — gengivoestomatite herpética",0,12,36,0,"rx","Aciclovir 40 mg/mL, suspensão oral — 157,5 mL no total => Dar 4,5 mL (180 mg) com seringa oral por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Aciclovir — gengivoestomatite herpética",0,8.5,14,0,"rx","Aciclovir 40 mg/mL, suspensão oral — 108,5 mL no total => Dar 3,1 mL (124 mg) com seringa oral por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Aciclovir — gengivoestomatite herpética",0,20,72,0,"rx","Aciclovir 40 mg/mL, suspensão oral — 175 mL no total => Dar 5 mL (200 mg) com seringa oral por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Aciclovir — gengivoestomatite herpética",1,20,72,0,"rx","Aciclovir 200 mg, comprimido — 35 comprimidos => Tomar 1 comprimido por via oral 5 vezes ao dia (a cada 4 horas, sem a dose da madrugada), por 7 dias."],
  ["Secnidazol",null,12,36,0,"c","Dose: 360 mg | Volume: 12 mL | Frequência: dose única | Total/dia: 360 mg"],
  ["Secnidazol",null,12,36,0,"rx","Secnidazol 30 mg/mL, pó para suspensão oral — 12 mL no total => Preparar a suspensão até a marca de cada frasco e agitar por 1 minuto. Dar 12 mL (360 mg) ao todo, com o copo do produto, logo após o preparo por via oral em dose única, à noite, após a refeição. Descartar a sobra."],
  ["Secnidazol",null,70,200,0,"rx","Secnidazol 30 mg/mL, pó para suspensão oral — 66,6 mL no total => Preparar a suspensão até a marca de cada frasco e agitar por 1 minuto. Dar 66,6 mL (1.998 mg) ao todo, com o copo do produto, logo após o preparo por via oral em dose única, à noite, após a refeição. Descartar a sobra."]
];
















































































/* Para a varredura, escrito à mão: [item, apresentação líquida, mg/mL, tomadas por dia, mg/kg/dia de cada opção da receita, teto por tomada em mg, dose fixa?, dias]. */
/* Carbamazepina tem faixas etárias próprias. */
const LOTE10_LIQ = [
  ["Fenobarbital oral", 0, 40, 1, [3], 300, false, null],
  ["Ácido valproico / valproato de sódio", 0, 50, 2, [15, 10], 1500, false, null],
  ["Carbamazepina", null, 20, 4, [5], 25, false, null],
  ["Oxcarbazepina", null, 60, 2, [8, 10], 300, false, null],
  ["Aciclovir — varicela", 0, 40, 4, [80], 800, true, 5],
  ["Aciclovir — gengivoestomatite herpética", 0, 40, 5, [75], 200, true, 7],
  ["Secnidazol", null, 30, 1, [30], 2000, true, 1],
];
const LOTE10_OBS = {
  "Aciclovir — varicela": ["Não usar de rotina na criança saudável com varicela típica. Segundo o CDC, considerar via oral em pessoas com maior risco, como maiores de 12 anos ou com doença cutânea ou pulmonar crônica, nas primeiras 24 h do exantema. O cálculo segue a bula dos EUA a partir de 2 anos, 20 mg/kg por tomada a cada 6 h, máximo de 800 mg por tomada e 3.200 mg/dia, por 5 dias. O guia do MS descreve 5 tomadas e teto de 800 mg ao dia. Não associar as instruções. A varicela não consta das indicações das bulas brasileiras consultadas, que descrevem uso acima de 6 anos. Com imunossupressão, doença grave ou via oral inviável, avaliação hospitalar urgente para terapia IV. Manter hidratação e rever função renal. Agitar a suspensão antes de medir."],
  "Aciclovir — gengivoestomatite herpética": ["Priorizar analgesia e hidratação. Na primoinfecção em imunocompetente, considerar nas primeiras 72 h se houver dor intensa ou desidratação e a via oral for viável. Dose de 15 mg/kg por tomada até 200 mg, 5 vezes ao dia, do protocolo do Einstein de 2025, que admite início em até 96 h. Os 7 dias são do ensaio controlado de 1997, também com 15 mg/kg. Máximo de 1.000 mg/dia neste esquema. O volume é ajustado para baixo, à marca da seringa. Perth (ChAMP, 2026) usa 10 mg/kg com o mesmo teto. Melbourne usa 10 mg/kg e admite 400 mg por dose. Não combinar os protocolos. Agitar a suspensão. Reavaliar ingestão e função renal. Sem automatismo para ajuste renal. Se imunossupressão, desidratação grave, incapacidade de ingerir ou complicações oculares ou neurológicas, encaminhar com urgência para avaliação hospitalar."],
  "Secnidazol": ["Giardíase ou amebíase intestinal leve a moderada. Este cartão adota o esquema da suspensão EMS, 30 mg/kg em uma única tomada, máximo de 2 g. Não repetir na noite seguinte. A SBP descreve dois dias na giardíase. São esquemas distintos. Utilizar somente a suspensão de 30 mg/mL. Reconstituir cada frasco até a marca, agitar por 1 minuto e administrar em seguida após refeição. Descartar sobras. Se o volume exceder um frasco, conferir a quantidade total necessária. Não substituir por comprimidos de uso adulto. A dose única não trata a forma hepática. Na amebíase invasiva, avaliar complemento luminal. Evitar álcool durante e por 4 dias após, inclusive em medicamentos. A bula da suspensão contraindica em alergia a imidazólicos, no primeiro trimestre, na suspeita de gravidez e na amamentação. Não usar na gestação sem avaliação especializada, as restrições variam por produto. Usar o copo-medida fornecido, conforme a bula consultada. Sem marca compatível, individualizar com a farmácia. A formulação consultada contém aspartamo (fonte de fenilalanina) e sacarose. Confirmar o frasco e a disponibilidade."],
  "Fenobarbital oral": ["Manutenção pediátrica da epilepsia. Gardenal gotas, 3–4 mg/kg/dia em uma ou mais tomadas. O modelo à noite usa a extremidade inferior da faixa em gotas inteiras, limitado a 300 mg/dia pelo PCDT. O esquema de início do PCDT é diferente, 50 mg/dia com aumento semanal de 50 mg. A bula orienta reavaliar ajuste apenas após 15 dias. Não iniciar nem escalar pelo modelo de manutenção. Confirmar 40 gotas/mL e 1 mg por gota. Diluir em água. Sedação e depressão respiratória, sobretudo com outros depressores. Não retirar abruptamente. Contraindicado ainda em porfiria, alergia a barbitúricos, lactação e insuficiência respiratória, hepática ou renal graves. Rever interações, inclusive com contraceptivos. No uso prolongado, a bula orienta profilaxia do raquitismo. Avaliar vitamina D com a pediatria. Acima de 100 kg, o teto de 300 mg por dia fica abaixo de 3 mg/kg/dia. Individualizar."],
  "Ácido valproico / valproato de sódio": ["Epilepsia. O cálculo segue a bula Depakene em equivalentes de ácido valproico, início de 10 a 15 mg/kg/dia, 15 mg/kg/dia em ausência. Aumentos semanais de 5–10 mg/kg/dia se indicado. Máximo de 60 mg/kg/dia, limitado ainda a 3 g/dia pelo PCDT. O PCDT parte de 250 mg/dia em 2 tomadas e aumenta 250 mg/dia a cada 3 dias. A receita usa o alvo por peso da bula, sem fazer a escalada. A bula de Depakene contraindica abaixo de 10 anos. Em menores de 2 anos o risco hepático é maior. Evitar em meninas e adolescentes com potencial de engravidar salvo ausência de opção eficaz, com avaliação especializada e prevenção de gravidez. Contraindicações incluem hepatopatia, distúrbios do ciclo da ureia e porfiria, doença mitocondrial por POLG ou suspeita dela antes de 2 anos e deficiência primária sistêmica de carnitina com hipocarnitinemia não corrigida. Rever hemograma e fígado. Riscos de pancreatite e hiperamonemia. Evitar carbapenêmicos. Lamotrigina exige esquema próprio. Não suspender abruptamente. No xarope, o modelo de início usa a medida de 0,1 mL mais próxima dentro da faixa inicial. Confirmar a graduação disponível. Para pacientes do sexo masculino com potencial reprodutivo, a bula orienta discutir contracepção do casal e não doar esperma durante o uso e por 3 meses após a suspensão."],
  "Carbamazepina": ["Início na epilepsia focal. A bula usa 20–60 mg ao dia até 4 anos e 100 mg/dia acima de 4 anos. O PCDT indica 5–10 mg/kg/dia em menores de 6 anos e 100 mg/dia de 6 a 12 anos. Até 4 anos o atalho usa 5 mg/kg/dia dentro da faixa de bula. A partir de 5 anos, 100 mg/dia. Suspensão convencional em 4 tomadas, uma das frequências do PCDT. Conferir graduação da seringa. Manutenção usual de 10–20 mg/kg/dia, sem escalada automática. Pode agravar ausências e mioclonias. Monitorar sódio, hemograma e função hepática. Erupção exige avaliação imediata. Interage com contraceptivos e outros anticonvulsivantes. Contraindicada em bloqueio atrioventricular, história de depressão medular ou porfiria hepática e em associação com IMAO."],
  "Levetiracetam": ["Terapia adjuvante em crises focais. De 1 a menos de 6 meses, 7–21 mg/kg por dose. A partir de 6 meses e abaixo de 50 kg, 10–30 mg/kg por dose. A partir de 50 kg, 500–1.500 mg por dose conforme bula. Sempre de 12/12 h. A receita usa a dose inicial. A referência em mg/kg é exata, a medida em mL requer conferência. A tabela brasileira exemplifica 0,35 mL aos 5 kg em lactentes abaixo de 6 meses. Há seringas orais específicas de 1 mL graduadas a cada 0,05 mL na referência europeia. Conferir a apresentação disponível. Não estimar entre marcas. Titular conforme tolerância, em geral a cada 2 semanas. Para outros tipos de crise conferir idade e indicação. Ajustar na insuficiência renal e monitorar alterações de comportamento."],
  "Oxcarbazepina": ["Trileptal suspensão. Iniciar 8–10 mg/kg/dia em duas tomadas. Manutenção alvo usual de 30–46 mg/kg/dia, com aumentos de até 10 mg/kg/dia por semana. Teto pediátrico de bula 60 mg/kg/dia. Neste cartão, limite conservador de 600 mg/dia no início e 2.400 mg/dia na manutenção. O campo de volume é para início. O modelo ajusta a medida a 0,1 mL dentro de 8–10 mg/kg/dia, respeitando o teto e a graduação. Sem aproximação adequada, individualizar. Vigiar hiponatremia. Se a depuração de creatinina for menor que 30 mL/min, iniciar com metade da dose usual e titular lentamente, sem usar o volume automático. Confirmar seringa, agitar bem e usar a graduação em mL. Atenção a reações cutâneas e hipersensibilidade cruzada com carbamazepina."]
};
const LOTE10_NV = {
  "Aciclovir — varicela": ["DailyMed, suspensão oral. Zovirax Suspension, Reino Unido. CDC. Guia de Vigilância do MS. HPMix, Zovirax Brasil e aciclovir 400 mg.","Uso fora das bulas brasileiras consultadas. Confirmar indicação, janela, função renal e opção pelo esquema de quatro tomadas. O teto desta conta é por tomada."],
  "Aciclovir — gengivoestomatite herpética": ["Einstein, gengivoestomatite herpética, 2025. Amir, BMJ 1997. ChAMP, 2026. Royal Children’s Hospital, 2025. HPMix e Zovirax, bulas profissionais.","A conta adota exclusivamente 15 mg/kg por tomada, até 200 mg, para primoinfecção. As bulas brasileiras consultadas descrevem uso acima de 6 anos e não especificam esse esquema pediátrico por peso."],
  "Secnidazol": ["EMS, secnidazol 30 mg/mL, 1.0235.0670, cópia sem data de revisão confirmada. MS, SES-SP e SBP.","A cópia de bula da suspensão EMS não define idade mínima. O site começa em 2 anos por precaução. Não localizei a versão dessa apresentação no Bulário. Confirmar a bula do produto dispensado."],
  "Fenobarbital oral": ["Bula Gardenal. Cristália, Fenocris comprimido. PCDT de epilepsia.",""],
  "Ácido valproico / valproato de sódio": ["Abbott, Depakene. MS, PCDT de epilepsia.",""],
  "Carbamazepina": ["Carbamazepina Hipolabor, suspensão oral. MS, PCDT de epilepsia.",""],
  "Levetiracetam": ["Keppra solução oral. PCDT de epilepsia.",""],
  "Oxcarbazepina": ["Trileptal, bula profissional.",""]
};
const LOTE10_FONTE = {
  "Aciclovir — varicela": ["DailyMed, suspensão oral. Zovirax Suspension, Reino Unido. CDC. Guia de Vigilância do MS. HPMix, Zovirax Brasil e aciclovir 400 mg."],
  "Aciclovir — gengivoestomatite herpética": ["Einstein, gengivoestomatite herpética, 2025. Amir, BMJ 1997. ChAMP, 2026. Royal Children’s Hospital, 2025. HPMix e Zovirax, bulas profissionais."],
  "Secnidazol": ["EMS, secnidazol 30 mg/mL, 1.0235.0670, cópia sem data de revisão confirmada. MS, SES-SP e SBP."],
  "Fenobarbital oral": ["Bula Gardenal. Cristália, Fenocris comprimido. PCDT de epilepsia."],
  "Ácido valproico / valproato de sódio": ["Abbott, Depakene. MS, PCDT de epilepsia."],
  "Carbamazepina": ["Carbamazepina Hipolabor, suspensão oral. MS, PCDT de epilepsia."],
  "Levetiracetam": ["Keppra solução oral. PCDT de epilepsia."],
  "Oxcarbazepina": ["Trileptal, bula profissional."]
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
    const ef = (n,k,a) => { limpa(); apSel[n]=k??0; alvoSel[n]=a??0; return efetivo(ped(n),k); };
    const cartao = (n, k, w, i, a) => calcular(ef(n, k, a), w, i).linhas.map(l => l.join(": ")).join(" | ");
    const rx = (n, k, w, i, a) => { const it = itemReceita(ef(n, k, a), w, i); return it.titulo + " => " + it.texto; };
    const num = t => parseFloat(String(t).replace(/\./g, "").replace(",", "."));
    sai.ped = []; sai.nPed = Object.keys(PEDX).length;
    PED.forEach(n => { const m0 = ped(n), e = PEDX[n] || [], v = [m0.cat, m0.via, m0.aps ? m0.aps.map(a => a.rot).join(" | ") : m0.apres, marcasDe(m0).join(", "), (m0.tags || []).join(" | "), m0.idadeMin == null ? null : m0.idadeMin, m0.rx.ctrl || null];
      ["classe", "via", "apresentação", "nomes comerciais", "etiquetas", "idade mínima", "controle"].forEach((c, k) => { if (v[k] !== e[k]) sai.ped.push(n + " (" + c + "): veio «" + String(v[k]).slice(0, 160) + "»"); });
      (m0.aps || [null]).forEach((a, k) => { if ((efetivo(m0, m0.aps ? k : null).rx.ctrl || null) !== e[6]) sai.ped.push(n + " [" + k + "]: controle da apresentação"); }); });
    sai.contas = []; sai.nContas = CONTAS.length;
    CONTAS.forEach(c => { const v = c[5] === "rx" ? rx(c[0], c[1], c[2], c[3], c[4]) : cartao(c[0], c[1], c[2], c[3], c[4]); if (v !== c[6]) sai.contas.push(c[0] + " [" + c[1] + "] " + c[2] + " kg, " + c[3] + " m, opção " + c[4] + " (" + c[5] + "): veio «" + v + "»"); });
    // Cálculo independente por idade, apresentação, duração, alvo e dose máxima.
    const PESOS = Array.from({length:195},(_,k)=>3+k/2);
    sai.var=[];sai.nVar=0;
    for(const [n,k,conc,div,alvos,teto,fixa,dias] of LIQ)for(const [a,mgkg] of alvos.entries())for(const w of PESOS)for(const i of [24,150]){
      sai.nVar++;
      const t=rx(n,k,w,i,a),ch=[n,w,i,a].join(" / "),cheio=Math.min(w*mgkg/div,teto);
      // Gengivoestomatite: marca de 0,1 mL abaixo do alvo, ou 0,05 mL se faltar mais de 5%.
      const marca=Math.floor(cheio/4+1e-9)*4,alvo=!n.includes("gengivoestomatite")?cheio:marca>=cheio*.95?marca:Math.floor(cheio/2+1e-9)*2;
      let esp=alvo/conc,ok=false;
      if(n==="Fenobarbital oral"){
        const g=t.match(/Dar (\d+) gotas \((\d+) mg, dose total em gotas\) por via oral/);
        ok=g&&+g[1]===Math.ceil(alvo)&&+g[1]===+g[2]&&+g[1]<=Math.min(300,4*w);
      } else {
        const l=t.match(/Dar ([\d.,]+) mL/),v=l?num(l[1]):NaN;
        if(n==="Carbamazepina"){
          esp=i<60?Math.max(20,Math.min(5*w,60))/80:1.25;
          ok=Math.abs(v-esp)<=.005001&&/por via oral de 6 em 6 horas/.test(t);
        } else if(n.startsWith("Aciclovir —")){
          const tot=t.match(/— ([\d,]+) mL no total/);
          ok=Math.abs(esp*100-Math.round(esp*100))>1e-7?!l&&/mais de duas casas decimais/.test(t):
            Math.abs(v-esp)<1e-7&&t.includes("("+alvo+" mg)")&&tot&&Math.abs(num(tot[1])-v*div*dias)<1e-7;
        } else if(fixa){
          const entrega=Math.floor(10*esp+1e-8)/10;
          const tot=t.match(/— ([\d,]+) mL no total/);
          ok=entrega<esp*.95-1e-9?!l&&/\[o volume arredondado/.test(t):
            v===entrega&&/por via oral/.test(t)&&tot&&Math.abs(num(tot[1])-v*div*dias)<1e-7;
        } else {
          const ox=n==="Oxcarbazepina",piso=Math.min(w*(ox?8:10)/2,teto),max=Math.min(w*(ox?10:15)/2,teto);
          const unidadesMin=Math.ceil(Math.max(piso,alvo*.95)*10/conc-1e-8);
          const unidadesMax=Math.floor(Math.min(max,alvo*1.05)*10/conc+1e-8);
          ok=!ox&&i<120||unidadesMin>unidadesMax?!l&&/=> \[/.test(t):Number.isInteger(v*10)&&v*10>=unidadesMin&&v*10<=unidadesMax&&/por via oral de 12 em 12 horas/.test(t);
        }
      }
      if(!ok)sai.var.push(ch+" "+t.slice(-155));
    }
    for(const w of PESOS)for(const i of [3,5.9,6,150,null]){
      sai.nVar++;
      const nome="Levetiracetam",t=rx(nome,null,w,i,0),c=cartao(nome,null,w,i,0);
      const v=t.match(/Dar ([\d,]+) mL \(([\d.,]+) mg\).*por via oral de 12 em 12 horas/);
      if(i==null){ if(v||!/informe a idade/.test(t))sai.var.push(t);continue; }
      const mg=w>=50?500:(i<6?7:10)*w,f=c.match(/^Dose: ([\d.,]+) – ([\d.,]+) mg/);
      if(!v||Math.abs(num(v[1])*100-Math.round(mg))>1e-7||num(v[2])!==Math.round(mg)||!f||num(f[1])!==mg||num(f[2])!==3*mg)sai.var.push([w,i,t,c].join(" "));
    }
    // O comprimido de fenobarbital consultado é de uso adulto. Cápsulas só no alvo exato.
    sai.sol=[];sai.nSol=0;sai.nSolOk=0;
    for(const [n,alvos] of [["Ácido valproico / valproato de sódio",[15,10]],["Fenobarbital oral",[3]]])for(const [a,mg] of alvos.entries())for(const w of PESOS){
      sai.nSol++;
      const t=rx(n,1,w,150,a),c=cartao(n,1,w,150,a),u=t.match(/Tomar (\d+) (?:cápsulas?|comprimidos?)/);
      const quant=w*mg/500,liberada=n!=="Fenobarbital oral"&&Number.isInteger(quant);
      if(u)sai.nSolOk++;
      if((!!u!==liberada)||u&&(+u[1]!==quant||!c.includes("Unidades: "+u[1]+" "))||!u&&!/=> \[/.test(t))sai.sol.push([w,n,t,c].join(" "));
    }




































    sai.obs = []; sai.nObs = 0;
    Object.keys(OBS).forEach(n => OBS[n].forEach(t => { sai.nObs++; if (ped(n).obs.indexOf(t) < 0) sai.obs.push(n + ": falta «" + t + "»"); }));
    sai.semObs = PED.filter(n => !OBS[n]);
    sai.nv = []; sai.nNv = Object.keys(NV).length;
    PED.forEach(n=>{const m=ped(n);if(JSON.stringify([m.fonte,m.nv||""])!==JSON.stringify(NV[n]))sai.nv.push(n);});
    sai.fonte = []; sai.nFonte = 0;
    PED.forEach(n => (FONTE[n] || [""]).forEach(t => { sai.nFonte++; if (!t || (ped(n).fonte || "").indexOf(t) < 0) sai.fonte.push(n + ": falta «" + t + "»"); }));
    sai.vazios = PED.filter(n => { const m0 = ped(n); return !m0.obs || !m0.fonte || !m0.rx || usoUnidadePed(m0); });
    // Dados sintéticos para verificar paginação, sem juntar duas indicações de aciclovir.
    limpa();
    for(const n of PED.filter(n=>!n.includes("gengivoestomatite"))){
      alvoSel[n]=0;selecionados[n]=true;
      const med=medidaFracionada(efetivo(ped(n),0),20,144);
      if(med)medidasConfirmadas[n]=med.id;
    }
    sai.partes=partesReceita(20,144).map(p=>[p.id,p.titulo,(p.texto.match(/^\d\) /gm)||[]).length,p.texto]);


    limpa(); selecionados["Carbamazepina"] = true; selecionados["A:Carbamazepina|1"] = true; selecionados["Levetiracetam"] = true; selecionados["Oxcarbazepina"] = true;
    sai.mesma = partesReceita(40, 144).map(p => p.id + " :: " + p.titulo + " :: " + (p.texto.match(/\n\d\) [^\n]+/g) || []).join("")).join(" ## ");
    limpa(); selecionados["Levetiracetam"] = true; selecionados["Carbamazepina"] = true;
    sai.idade = partesReceita(4, 0.5).map(p => p.id + " :: " + p.texto).join(" ## ");
    sai.semPeso = partesReceita(null, null).map(p => p.id + " :: " + p.texto).join(" ## ");
    /* Isolar a regra da notificação B com um item sintético. */
    limpa(); MEDS.push({ cat: "Neurologia", nome: "Postiço de teste", via: "VO", apres: "Solução 1 mg/mL", modo: "dia", min: 1, max: 1, conc: 1, div: 1, freq: "1x/dia", rx: { nome: "Postiço 1 mg/mL, solução oral", alvo: 1, ctrl: "b1", int: "1 vez ao dia" } });
    selecionados["Postiço de teste"] = true; selecionados["Secnidazol"] = true; selecionados["Oxcarbazepina"] = true;
    alvoSel["Oxcarbazepina"]=0;medidasConfirmadas["Secnidazol"]=medidaFracionada(ped("Secnidazol"),10,24).id;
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
    // Declarações de equivalência de unidade e de teto de início.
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
  checa("lote 10: cartões e receitas iguais aos casos de regressão (63 casos)", r.contas.length === 0 && r.nContas === 63, r.nContas + " casos; " + r.contas.slice(0, 3).join(" || "));
  checa("lote 10: conferência independente de líquidos, bloqueios, faixas, intervalos e volumes totais de 3 a 100 kg",r.var.length===0&&r.nVar===4485,r.nVar+" contas "+r.var.slice(0,5).join(" || "));
  checa("lote 10: comprimido adulto bloqueado e valproato em cápsulas inteiras só quando atende ao alvo de início",r.sol.length===0&&r.nSol===585&&r.nSolOk===3, r.nSolOk+" "+r.sol.slice(0,3).join(" || "));
  checa("lote 10: doses, contraindicações e avisos de bula seguem nos cuidados dos 8 itens", r.obs.length === 0 && r.nObs === 8 && r.semObs.length === 0, r.nObs + " trechos; " + r.obs.slice(0, 5).join(" || ") + " / " + r.semObs.join(", "));
  checa("lote 10: fonte principal e ressalvas dos oito itens", r.nv.length === 0 && r.nNv === 8, r.nv.join(", "));
  checa("lote 10: fonte principal dos 8 itens", r.fonte.length === 0 && r.nFonte === 8, r.nFonte + " trechos; " + r.fonte.slice(0, 5).join(" || "));
  checa("lote 10: nenhum item sem cuidados, fonte ou receita; nenhum é de uso na unidade", r.vazios.length === 0, r.vazios.join(", "));
  checa("lote 10: comuns na primeira folha e até três controlados em cada uma", JSON.stringify(r.partes.map(a=>a.slice(0,3)))===JSON.stringify([["c1","Controle especial (1 de 2)",5],["c1-1","Controle especial (2 de 2)",2]])&&/Aciclovir.*Secnidazol.*Fenobarbital.*Valproato.*Carbamazepina/s.test(r.partes[0][3])&&/Levetiracetam.*Oxcarbazepina/s.test(r.partes[1][3])&&!r.partes.some(p=>p[3].includes("[")),JSON.stringify(r.partes));
  checa("lote 10: carbamazepina da Pediatria e do adulto contam como uma substância só na receita de controle especial (3 substâncias, 4 itens, uma receita)", r.mesma === "c1 :: Controle especial :: \n1) Carbamazepina 20 mg/mL, suspensão oral\n2) Levetiracetam 100 mg/mL, solução oral\n3) Oxcarbazepina 60 mg/mL, suspensão oral\n4) Carbamazepina 20 mg/mL, suspensão oral", r.mesma);
  checa("lote 10: notificação B isolada da receita com os dois outros itens", r.b1 === "c1 :: Controle especial :: \n1) Secnidazol 30 mg/mL, pó para suspensão oral — 10 mL no total\n2) Oxcarbazepina 60 mg/mL, suspensão oral ## b1-0 :: Notificação B :: \n1) Postiço 1 mg/mL, solução oral", r.b1);
  checa("lote 10: abaixo de 1 mês a receita avisa a idade mínima nos dois itens; sem peso, pede o peso", (r.idade.match(/\[ATENÇÃO: abaixo da idade mínima \(1 mês\)\]/g) || []).length === 2 && (r.semPeso.match(/\[informe o peso para calcular\]/g) || []).length === 2, r.idade + " //// " + r.semPeso);
  checa("lote 10: os 5 de Neurologia ficam juntos, depois de Outros, e os 5 do lote 12 entram entre eles e a tobramicina (10 posições); os 3 de Outros ficam juntos, antes da ivermectina", r.ordem === "-10 / true / Outros / 1 / true", r.ordem);
  checa("lote 10: a Pediatria passa de 139 para 147 itens (152 com os 5 do lote 12), com a classe nova Neurologia (15 classes); adulto (359) e tópicos (13) não mudam", r.n === "152/13/359" && r.cats === "15: Analgésicos, Antibióticos VO, Antibióticos IV/IM, Anti-histamínicos, Antieméticos, Corticoides, Inalatórios, Respiratório, Sedação e intubação, Emergência, Infusão contínua, Hidratação, Outros, Neurologia, Olhos, ouvidos e pele", r.n + " / " + r.cats);
  checa("lote 10: nenhuma chave de nome comercial sem item correspondente", r.marcasOrfas.length === 0, r.marcasOrfas.join(", "));
  checa("lote 10: Tecnid e Valpakine (registro inativo) não aparecem em nenhum cartão; o secnidazol e o valproato do adulto mantêm Secnidal, Depakene e Depakote", r.inativas === "" && r.marcasAdu === "Secnidazol: Secnidal / Ácido valproico / valproato de sódio: Depakene, Depakote", r.inativas + " / " + r.marcasAdu);
  checa("lote 10: declarações de equivalência sólida, teto de início e faixa por peso",r.perto==="Fenobarbital oral, Ácido valproico / valproato de sódio"&&r.maxAlvo==="Oxcarbazepina"&&r.porPeso==="Ampicilina + sulbactam, Levetiracetam",r.perto+" / "+r.maxAlvo+" / "+r.porPeso);
  checa("lote 10: o levetiracetam não mostra «Dose máxima atingida» em nenhum peso de 3 a 150 kg (de 100 em 100 g): abaixo de 50 kg a faixa não chega a 3.000 mg/dia e, a partir de 50 kg, a faixa do adulto é o próprio teto", r.levTeto.length === 0 && r.nLevTeto === 4413, r.nLevTeto + " contas; " + r.levTeto.slice(0, 8).join(", "));
  /* Na tela */
  await page.click("#modoPed"); await page.fill("#peso", "20"); await page.selectOption("#idadeUn", "a"); await page.fill("#idade", "6");
  await page.fill("#busca", "depakene"); await page.waitForTimeout(250);
  let c = await item(page, /^Ácido valproico/);
  let t = await c.innerText();
  checa("valproato aos 6 anos: localizado pela marca e sem receita pediátrica de Depakene",/Depakene/.test(t)&&/10 anos/.test(t)&&!await c.locator(".bloco button:enabled",{hasText:"+ Receita"}).count(),t.slice(0,255));
  await page.evaluate(()=>editarPerfil());await page.fill("#idade","12");
  c=await item(page,/^Ácido valproico/);
  checa("valproato sem escolha automática da dose",await c.locator(".bloco button",{hasText:"+ Receita"}).isDisabled());
  await c.locator(".opcoesRx input").first().check();
  t=await c.innerText();
  checa("valproato, início aos 12 anos: 150 mg por tomada, 300 mg por dia e alerta de controle especial", /controle especial/i.test(t)&&/3 mL \(150 mg\)/.test(t)&&/300 mg\/dia/.test(t),t.slice(0,380));
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  await page.fill("#busca", "secnidazol"); await page.waitForTimeout(250);   /* a suspensão não tem nome comercial: só genérico */
  c = await item(page, /^Secnidazol/);
  await c.locator(".medidaOral input").check();
  await c.locator(".bloco button", { hasText: "+ Receita" }).click();
  const tela = await page.evaluate(() => ({ t0: document.getElementById("rxTexto").value, tit0: document.getElementById("rxTit0").textContent, extras: Array.prototype.map.call(document.querySelectorAll("#rxExtras .rxParte"), p => p.querySelector(".rxTit").textContent + " :: " + p.querySelector("textarea").value) }));
  checa("na mesma receita, volume total e equivalente em ácido valproico",tela.tit0==="Controle especial · 2 vias em papel"&&/^USO ORAL\n\n1\) Secnidazol 30 mg\/mL.*20 mL no total.*Dar 20 mL \(600 mg\).*via oral em dose única.*\n2\) Valproato de sódio equivalente a 50 mg de ácido valproico\/mL.*3 mL \(150 mg\).*por via oral de 12 em 12 horas/s.test(tela.t0)&&tela.extras.length===0,JSON.stringify(tela));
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



/* LOTE10-FIM */
/* LOTE11-INICIO. Gotejadores por produto e doses de crise por idade e gravidade.
   Cada linha define marca, fator, gotas nas faixas <2, 2, 3–12 e ≥13 anos, faixa de bula, intervalo e índice adulto. */
const LOTE11_SIME=[
  ["Luftal","25 gotas/mL",[4,5,8,13],[[1,5],[5,5],[5,10],[13,41]],"de 6 em 6 horas",0],
  ["Flagass","30 gotas/mL",[5,9,9,16],[[4,6],[6,12],[6,12],[16,16]],"3 vezes ao dia",2],
  ["Mylicon","11 a 12 gotas/mL",[2,3,4,7],[[2,3],[3,3],[3,5],[7,7]],"3 vezes ao dia",3]
];






































async function testeLote11(browser) {
  const { page, erros } = await abrir(browser);
  /* 1) Nenhuma citação de edição antiga de GINA ou GOLD no aplicativo */
  const html = require("fs").readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const velhas = (html.match(/\b(?:GINA|GOLD)[^\S\n]+(?:de[^\S\n]+)?\d{4}/g) || []).filter(x => +x.slice(-4) < (/^GINA/.test(x) ? 2026 : 2027));   // qualquer edição anterior, também "GINA de 2019" ou com espaço não separável
  checa("lote 11: nenhuma citação de GINA 2025 ou anterior, nem de GOLD 2026 ou anterior", velhas.length === 0, velhas.join(", "));
  const r = await page.evaluate(SIME => {
    const sai = { sime: [], faixa: [], adu: [], ped: [], marcas: [] }, ped = n => MEDS.filter(x => x.nome === n)[0], adu = n => ADULTO.filter(x => x.nome === n)[0];
    const iguais=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const sm=ped("Simeticona"),sma=adu("Simeticona");
    for(const [k,[marca,fator,gotas,faixas,intervalo,kAdulto]] of SIME.entries()){
      definirAp(sm.nome,k);
      delete alvoSel[sm.nome];
      const m=efetivo(sm,k);
      if(!itemReceita(m,10,25).texto.startsWith("["))sai.sime.push("sem confirmar gotejador");
      alvoSel[sm.nome]=0;
      if(!itemReceita(m,10,null).texto.startsWith("[")||!itemReceita(m,10,0).texto.startsWith("["))sai.sime.push("sem idade ou neonato");
      for(const i of [1,6,23.99,24,35.9,36,100,144,145,155.9,156,200]){
        const f=i<24?0:i<36?1:i<156?2:3,g=gotas[f];
        const c=calcular(m,10,i).linhas,t=itemReceita(m,10,i);
        if(c[0]?.[1]!==g+" gotas ("+marca+" 75 mg/mL · "+fator+")"||!t.titulo.includes(marca+", "+fator)||!t.texto.includes("dar "+g+" gotas por via oral "+intervalo)||!t.texto.includes("Não trocar a marca"))sai.sime.push([i,k,t,c]);
        for(let w=3;w<=100;w+=.5){
          const rx=itemReceita(m,w,i).texto;
          const v=+rx.match(/dar (\d+) gotas/)?.[1];
          if(!v||v<faixas[f][0]||v>faixas[f][1]||v!==g)sai.faixa.push([marca,w,i,v]);
        }
      }
      const a=efetivo(sma,kAdulto),ps=linhasPS(a,70,kAdulto),t=a.rx.opc[0][1];
      if(!a.rx.nome.includes(marca+", "+fator)||!t.includes(gotas[3]+" gotas por via oral "+intervalo)||!ps[0]?.includes(gotas[3]+" GOTAS VO")||!ps[0].includes(marca.toUpperCase()))sai.adu.push([marca,t,ps]);
    }
    if(!/44 semanas/.test(sm.obs)||!/cólica do lactente/.test(sm.obs)||!/164 gotas/.test(sma.fx[0][1])||!/4 cápsulas/.test(sma.aps[1].rx.opc[0][1]))sai.adu.push("advertências e máximos da simeticona");
    const mp=ped("Metilprednisolona"),ma=adu("Metilprednisolona");
    if(!iguais(mp.aps.map(a=>a.rot),["Frasco 125 mg reconstituído em 2 mL (62,5 mg/mL)","Frasco 500 mg reconstituído em 8 mL (62,5 mg/mL)"])||!/álcool benzílico/.test(mp.obs)||!/álcool benzílico/.test(ma.obs)||!/diluente próprio/.test(mp.obs)||!/prematuros/.test(mp.obs))sai.ped.push("diluentes e frascos");
    for(const k of [0,1])for(const w of [3,7.5,15,59.9,60,61,100]){
      const m=efetivo(mp,k),d=Math.min(w,60),l=linhasPSped(m,w,72)[0]||"",f=calcular(m,w,72).linhas;
      if(!l.includes(d.toLocaleString("pt-BR")+" MG ("+(d/10).toLocaleString("pt-BR")+" ML DA SOLUÇÃO DILUÍDA A 10 MG/ML)")||!/5 MIN/.test(l)||!f.some(x=>/125 mg.*12,5 mL finais/.test(x[1])))sai.ped.push(l);
    }
    const ps=linhasPS(ma,70,0);
    if(!ma.apres.includes("62,5 mg/mL")||!ma.sus.includes("500 mg")||!/40 MG \(0,64 ML.*5 MIN.*ASMA/.test(ps[0])||!/32 MG \(0,51 ML.*5 MIN.*DPOC/.test(ps[1])||!/32 mg IV \(0,512 mL/.test(ma.fx[1][1]))sai.adu.push("metilprednisolona, preparo e equivalência de doses");
    const spray=ped("Salbutamol spray — crise"),neb=ped("Salbutamol nebulização"),ipra=ped("Ipratrópio");
    for(const m of [spray,neb,mp,ipra,ped("Prednisolona / prednisona")]){
      const a=efetivo(m,0);
      if(!m.obs.includes("bronquiolite")||linhasPSped(a,10,null).length||linhasPSped(a,10,8).length)sai.ped.push(m.nome+" idade ou indicação");
    }
    for(const [i,jatos,mg] of [[12,[4,4,6],[2.5,2.5,2.5]],[71.9,[4,4,6],[2.5,2.5,2.5]],[72,[4,6,10],[2.5,5]],[144,[4,6,10],[2.5,5]],[215,[4,6,10],[2.5,5]]]){
      for(const w of [9,20,40,60]){
        const a=linhasPSped(spray,w,i),b=linhasPSped(neb,w,i);
        if(!iguais(a.map(x=>+x.match(/(\d+) JATOS DE 100 MCG/)?.[1]),jatos)||!/30–60 MIN/.test(a[0])||!/20–30 MIN/.test(a[1])||!a[2].includes(i<72?"20 MIN":"20–30 MIN"))sai.ped.push(a);
        if(b.length!==mg.length||!b.every((x,k)=>x.includes(mg[k].toLocaleString("pt-BR")+" MG ("+(mg[k]/5).toLocaleString("pt-BR")+" ML DE 5 MG/ML)")&&x.includes("2,5 ML FINAIS")))sai.ped.push(b);
        const sol=linhasPSped(efetivo(ipra,0),w,i),aer=linhasPSped(efetivo(ipra,1),w,i);
        if(!/0,25 MG \(20 GOTAS = 1 ML\).*3–4 ML.*20–30 MIN/.test(sol[0])||(i<72?aer.length:!/4 JATOS DE 20 MCG/.test(aer[0])))sai.ped.push([i,sol,aer]);
      }
    }
    const sb=adu("Salbutamol"),ip=adu("Ipratrópio"),ad=linhasPS(efetivo(sb,0),70,0),bn=linhasPS(efetivo(sb,1),70,1),ipd=linhasPS(ip,70,0);
    if(!iguais(ad.map(x=>+x.match(/(\d+) JATOS/)?.[1]),[4,6,10])||!/2,5 MG \(0,5 ML/.test(bn[0])||!/5 MG \(1 ML/.test(bn[1])||bn.length!==2||!/10–20 mg \(2–4 mL\)/.test(sb.aps[1].fx[3][1]))sai.adu.push("salbutamol por gravidade e indicação");
    if(!/0,5 MG \(40 GOTAS = 2 ML\)/.test(ipd[0])||!/0,25 MG \(20 GOTAS = 1 ML\)/.test(ipd[1])||!/GINA/.test(ip.fx[1][0]))sai.adu.push(ipd);












































    /* 6) Marcas sem registro ativo na Anvisa fora da lista */
    const todas = JSON.stringify(MARCAS);
    ["Adenocard", "Solu-Medrol", "Tecnid", "Valpakine"].forEach(x => { if (todas.indexOf(x) >= 0) sai.marcas.push(x + " ainda nas marcas"); });
    if (!iguais(MARCAS["Adenosina"], ["Lowe"])) sai.marcas.push("adenosina: " + JSON.stringify(MARCAS["Adenosina"]));
    if (!iguais(MARCAS["Metilprednisolona"], ["Unimedrol", "Solupren"])) sai.marcas.push("metilprednisolona: " + JSON.stringify(MARCAS["Metilprednisolona"]));
    if (!iguais(marcasDe(ped("Simeticona")), ["Luftal", "Flagass", "Mylicon"])) sai.marcas.push("simeticona: " + JSON.stringify(marcasDe(ped("Simeticona"))));
    sai.coer=[];
    for(const m of [mp,spray,neb,ipra,sm,ma,sb,ip,sma]){
      const chave=(MEDS.includes(m)?"":"A:")+m.nome;
      const links=REVISAO_DA_DOSE[chave][2].map(k=>FONTES_CLINICAS[k]?.[1]);
      if(!m.fonte||!m.obs||!links.length||links.some(l=>!l?.startsWith("https://"))||!((m===sm||m===sma)?links.some(x=>x.includes("luftal.com.br")):links.some(x=>x.includes("ginasthma.org"))))sai.coer.push(chave);
    }

























    return sai;
  }, LOTE11_SIME);
  checa("lote 11: simeticona coerente entre apresentação, cuidados, cartão e receita; metilprednisolona, β2 e ipratrópio com alertas, volume e fontes revisados", r.coer.length === 0, r.coer.length + ": " + r.coer.slice(0, 4).join(" | "));
  checa("lote 11: simeticona da Pediatria com cartão e receita por idade nas três marcas (Luftal, Flagass, Mylicon)", r.sime.length === 0, r.sime.slice(0, 4).join(" | "));
  checa("lote 11: simeticona, 3 a 100 kg e 12 idades: gotas de cada marca dentro da faixa da bula", r.faixa.length === 0, r.faixa.length + ": " + r.faixa.slice(0, 4).join(" | "));
  checa("lote 11: Pediatria — metilprednisolona só em frascos de 62,5 mg/mL com aviso do álcool benzílico; β2 e ipratrópio na frequência da GINA 2026", r.ped.length === 0, r.ped.join(" | "));
  checa("lote 11: adulto — salbutamol, ipratrópio e metilprednisolona (cartão e conduta) pela GINA 2026 e por apresentação", r.adu.length === 0, r.adu.join(" | "));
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
  "Clobazam": [36, "b1", ["Frisium", "Urbanil"]], "Etossuximida": [36, "c1", ["Etoxin"]], "Fenitoína oral": [1, "c1", ["Hidantal", "Fenital Oral"]] };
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
  [33.33, 100, 0, "[dose das semanas 1 e 2 (4,9995 mg/dia) abaixo de 1 comprimido inteiro de 5 mg: definir"],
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
const LOTE12_LAMO_CARTAO = "semanas 1 e 2: 5 mg/dia (1 cp de 5 mg) · 6 mg/dia pelo peso; semanas 3 e 4: 10 mg/dia (2 cp de 5 mg) · 12 mg/dia pelo peso; manutenção de 1–10 mg/kg/dia (20–200 mg/dia), máx. 200 mg/dia";
/* Topiramato: [peso, opção (0 adjuvante, 1 monoterapia), início esperado] */
const LOTE12_TOPI = [[8.33, 0, "[abaixo de 8,34 kg"], [8.34, 0, "Dar 1 comprimido (25 mg) por via oral à noite por 7 dias"], [24.5, 1, "[abaixo de 25 kg"], [25, 1, "Dar 1 comprimido (25 mg) por via oral à noite"],
  [49.5, 1, "Dar 1 comprimido (25 mg)"], [50, 1, "Dar 2 comprimidos (50 mg) por via oral à noite"], [100, 1, "Dar 2 comprimidos (50 mg)"], [100.5, 1, "[acima de 100 kg, 50 mg ficam abaixo de 0,5 mg/kg"]];
/* Etossuximida: [idade, intervalo esperado] — 3 a 6 anos (até 83 meses) 1 vez ao dia; acima de 6 anos de 12 em 12 horas */
const LOTE12_ETO = [[36, "1 vez ao dia"], [83, "1 vez ao dia"], [84, "de 12 em 12 horas"], [150, "de 12 em 12 horas"]];
const LOTE12_GINA = "mortalidade";

async function testeLote12(browser) {
  const { page, erros } = await abrir(browser);
  const plano = (o, p, sai) => { if (o !== null && typeof o === "object") Object.keys(o).forEach(k => plano(o[k], p + "/" + k, sai)); else sai[p] = String(o); return sai; };
  const pe = plano(JSON.parse(require("fs").readFileSync(path.join(__dirname, "lote12-textos.json"), "utf8")), "", {}), pf = plano(await page.evaluate(fotoTextosLote3, LOTE12), "", {});
  const dif = Object.keys(pe).filter(k => pe[k] !== pf[k]).concat(Object.keys(pf).filter(k => !(k in pe)));
  checa("lote 12: cuidados, fonte, não verificado, marcas e regra de idade dos 5 itens e dos fenoteróis batem com o conteúdo revisado (tests/lote12-textos.json)", dif.length === 0 && Object.keys(pe).length > 60, dif.length + " diferença(s) em " + Object.keys(pe).length + ": " + dif.slice(0, 4).join(" || "));
  const r = await page.evaluate(([PED, FIXO, LAMO, LCARTAO, TOPI, ETO, GINA]) => {
    const sai = { fixo: [], lamo: [], topi: [], clob: [], eto: [], feni: [], salb: [], feno: [] }, ped = n => MEDS.filter(x => x.nome === n)[0], adu = n => ADULTO.filter(x => x.nome === n)[0];
    const limpa = () => { [selecionados, alvoSel, apSel, durSel, opSel].forEach(o => Object.keys(o).forEach(k => { delete o[k]; })); };
    const ef = (n, a) => { limpa();if(a!=null)alvoSel[n]=a;return efetivo(ped(n),0); };
    const rx = (n, w, i, a) => itemReceita(ef(n, a), w, i).texto;
    /* 1) Itens, classe, idade mínima, tipo de receita e marcas */
    PED.forEach(n => { const m = ped(n), f = FIXO[n];
      if (!m) { sai.fixo.push(n + " não existe"); return; }
      if (m.cat !== "Neurologia" || m.idadeMin !== f[0] || m.rx.ctrl !== f[1] || JSON.stringify(marcasDe(m)) !== JSON.stringify(f[2])) sai.fixo.push(n + ": " + [m.cat, m.idadeMin, m.rx.ctrl, JSON.stringify(marcasDe(m))].join(" / ")); });
    if (JSON.stringify(MARCAS["Lamotrigina"]) !== JSON.stringify(["Lamictal", "Neural"]) || JSON.stringify(MARCAS).indexOf("\"Lamitor\"") >= 0) sai.fixo.push("lamotrigina do adulto: " + JSON.stringify(MARCAS["Lamotrigina"]));
    /* 2) Lamotrigina: receita por opção e idade; sem idade, o aviso do esquema do adulto; cartão do esquema sem valproato */
    LAMO.forEach(x => { const t = rx("Lamotrigina", x[0], x[1], x[2]); if (t.indexOf(x[3]) !== 0) sai.lamo.push(x.slice(0, 3).join("/") + ": «" + t.slice(0, 160) + "»"); });
    for(const k of [0,1,2])if(!rx("Lamotrigina",34,null,k).startsWith("[informe a idade"))sai.lamo.push("liberou sem idade");
    if(!rx("Lamotrigina",40,100).startsWith("[Selecione"))sai.lamo.push("não exigiu posição dos indutores e valproato");


    const c40 = calcular(ef("Lamotrigina"), 40, 100).linhas.map(l => l.join(": ")).join(" | ");
    if (c40 !== "Com valproato: semanas 1 e 2: 5 mg/dia (1 cp de 5 mg) · 6 mg/dia pelo peso; semanas 3 e 4: 10 mg/dia (2 cp de 5 mg) · 12 mg/dia pelo peso; manutenção de 1–5 mg/kg/dia (40–200 mg/dia), máx. 200 mg/dia | Sem valproato nem indutor: semanas 1 e 2: 10 mg/dia (2 cp de 5 mg) · 12 mg/dia pelo peso; semanas 3 e 4: 24 mg/dia pelo peso · a unidade mais próxima excede o limite, individualizar; manutenção de 1–10 mg/kg/dia (40–200 mg/dia), máx. 200 mg/dia | Com indutor, sem valproato: semanas 1 e 2: 20 mg/dia, em 2 tomadas de 10 mg (2 cp de 5 mg cada) · 24 mg/dia pelo peso; semanas 3 e 4: 48 mg/dia pelo peso · a unidade mais próxima excede o limite, individualizar; manutenção de 5–15 mg/kg/dia (200–400 mg/dia), máx. 400 mg/dia") sai.lamo.push("cartão 40 kg: «" + c40 + "»");
    const c150 = calcular(ef("Lamotrigina"), 150, 150).linhas.map(l => l.join(": ")).join(" | ");
    if (c150 !== "Com valproato: semanas 1 e 2: 10 mg/dia (2 cp de 5 mg) · 22,5 mg/dia pelo peso · limite do modelo 12,5 mg/dia; semanas 3 e 4: 25 mg/dia (5 cp de 5 mg) · 45 mg/dia pelo peso · limite do modelo 25 mg/dia; manutenção de 1–5 mg/kg/dia (150–200 mg/dia), máx. 200 mg/dia | Sem valproato nem indutor: semanas 1 e 2: 25 mg/dia (5 cp de 5 mg) · 45 mg/dia pelo peso · limite do modelo 25 mg/dia; semanas 3 e 4: 50 mg/dia (10 cp de 5 mg) · 90 mg/dia pelo peso · limite do modelo 50 mg/dia; manutenção de 1–10 mg/kg/dia (150–200 mg/dia), máx. 200 mg/dia | Com indutor, sem valproato: semanas 1 e 2: 50 mg/dia, em 2 tomadas de 25 mg (5 cp de 5 mg cada) · 90 mg/dia pelo peso · limite do modelo 50 mg/dia; semanas 3 e 4: 100 mg/dia, em 2 tomadas de 50 mg (10 cp de 5 mg cada) · 180 mg/dia pelo peso · limite do modelo 100 mg/dia; manutenção de 5–15 mg/kg/dia (400 mg/dia), máx. 400 mg/dia") sai.lamo.push("cartão 150 kg: «" + c150 + "»");
    const cAd = calcular(ef("Lamotrigina"), 40, 156).linhas.map(l => l.join(": ")).join(" | ");
    if (cAd !== "Com valproato: 25 mg em dias alternados nas semanas 1 e 2; 25 mg 1x/dia nas semanas 3 e 4; manutenção de 100–200 mg/dia | Sem valproato nem indutor: 25 mg 1x/dia nas semanas 1 e 2; 50 mg 1x/dia nas semanas 3 e 4; manutenção de 100–200 mg/dia | Com indutor, sem valproato: 50 mg 1x/dia nas semanas 1 e 2; 100 mg/dia, em 2 tomadas, nas semanas 3 e 4; manutenção de 200–400 mg/dia, em 2 tomadas") sai.lamo.push("cartão 13 anos: «" + cAd + "»");
    if (calcular(ef("Lamotrigina"), 40, 155.9).linhas[0][1].indexOf("semanas 1 e 2:") !== 0) sai.lamo.push("cartão de 12 anos e 11 meses não é o infantil");
    if (JSON.stringify(ped("Lamotrigina").rx.alvos) !== JSON.stringify([[1, "com valproato"], [2, "sem valproato nem indutor"], [3, "com indutor (carbamazepina, fenitoína, fenobarbital), sem valproato"]]) || JSON.stringify(ped("Topiramato").rx.alvos) !== JSON.stringify([[1, "adjuvante: 25 mg à noite"], [2, "monoterapia: 0,5–1 mg/kg à noite"]])) sai.lamo.push("opções da receita");
    const c20 = calcular(ef("Lamotrigina"), 20, 72).linhas.filter(l => l[0] === "Sem valproato nem indutor")[0];
    if (!c20 || c20[1] !== LCARTAO) sai.lamo.push("cartão 20 kg: «" + (c20 && c20[1]) + "»");
    const c16 = calcular(ef("Lamotrigina"), 16, 72).linhas.map(l => l[1]).join(" | ");
    if (c16.indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg (2,4 mg/dia)") < 0 || c16.indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg por tomada (9,6 mg/dia)") < 0) sai.lamo.push("cartão 16 kg: «" + c16 + "»");
    if (calcular(ef("Lamotrigina"), 33, 100).linhas[0][1].indexOf("semanas 1 e 2: abaixo de 1 cp de 5 mg (4,95 mg/dia)") !== 0) sai.lamo.push("cartão 33 kg: «" + calcular(ef("Lamotrigina"), 33, 100).linhas[0][1] + "»");
    if(calcular(ef("Lamotrigina"),20,null).linhas[0]?.[0]!=="Idade")sai.lamo.push("conta sem idade");
    if (calcular(ef("Lamotrigina"), 20, 72).linhas.some(l => l[0] === "A partir de 13 anos")) sai.lamo.push("cartão com idade ainda mostra o aviso do adulto");
    /* varredura: a dose das semanas 1 e 2 nunca passa da bula e fica a menos de 1 comprimido (5 mg por tomada) abaixo dela */
    sai.nLamo = 0;
    [[0.15, 1, 12.5], [0.3, 1, 25], [0.6, 2, 50]].forEach((b, a) => { for (let w = 10; w <= 150; w += 0.5) { const t = rx("Lamotrigina", w, 100, a), alvo = Math.min(b[0] * w, b[2]), g = /^Dar (\d+) comprimidos? dispersíve(?:l|is) de 5 mg \((\d+) mg\) por via oral (1 vez ao dia|de 12 em 12 horas)/.exec(t);
      if (!g) { if ((alvo/b[1] >= 5 - 1e-9 && alvo/b[1] % 5 <= 2.5+1e-9) || t[0] !== "[") sai.lamo.push(w + " kg, opção " + a + ": «" + t.slice(0, 80) + "»"); continue; }
      sai.nLamo++; const dia = +g[2] * b[1];
      if (+g[2] !== +g[1] * 5 || (b[1] === 2) !== (g[3] === "de 12 em 12 horas") || dia > alvo + 1e-9 || dia < alvo - 2.5 * b[1] - 1e-9) sai.lamo.push(w + " kg, opção " + a + ": " + dia + " mg/dia para " + alvo); } });
    /* 3) Topiramato: comprimido inteiro, só onde cabe */
    TOPI.forEach(x => { const t = rx("Topiramato", x[0], 120, x[1]); if (t.indexOf(x[2]) !== 0) sai.topi.push(x[0] + " kg, opção " + x[1] + ": «" + t.slice(0, 120) + "»"); });
    for (let w = 25; w <= 150; w += 0.5) { const t = rx("Topiramato", w, 120, 1), g = /^Dar (?:1 comprimido \((25)|2 comprimidos \((50)) mg\)/.exec(t), d = g ? +(g[1] || g[2]) : 0;
      if (w > 100 && t.indexOf("[acima de 100 kg") === 0) continue;
      if (d < 0.5 * w - 1e-9 || d > w + 1e-9) sai.topi.push("monoterapia " + w + " kg: " + d + " mg fora de 0,5–1 mg/kg"); }
    if (calcular(ef("Topiramato"), 20, 100).linhas[0][1] !== "25 mg à noite (ou menos: 1–3 mg/kg/dia = 20–25 mg)" || calcular(ef("Topiramato"), 25, 100).linhas[0][1] !== "25 mg à noite") sai.topi.push("1ª semana do adjuvante: «" + calcular(ef("Topiramato"), 20, 100).linhas[0][1] + "»");
    if (calcular(ef("Topiramato"), 8, 100).linhas[0][1] !== "1–3 mg/kg/dia (8–24 mg) à noite: o comprimido de 25 mg passa de 3 mg/kg e não pode ser partido") sai.topi.push("cartão 8 kg: «" + calcular(ef("Topiramato"), 8, 100).linhas[0][1] + "»");
    if (!/Engolir inteiro, sem partir nem mastigar/.test(rx("Topiramato", 30, 100, 0))) sai.topi.push("receita sem a ordem de não partir");
    if(!rx("Topiramato",30,119.9,1).startsWith("[monoterapia")||!rx("Topiramato",30,120,1).startsWith("Dar 1 comprimido")||
       !/PCDT/.test(calcular(ef("Topiramato"),30,119.9).linhas[2][1]))sai.topi.push("PCDT, corte de monoterapia");
    if(!rx("Topiramato",40,144).startsWith("[Selecione"))sai.topi.push("sem escolha");
    // O sulco não autoriza partir o comprimido para gerar uma tomada de 5 mg.
    for(const i of [1,35,36,80,191,192]){
      const t=rx("Clobazam",20,i);
      if(!t.startsWith("[")||i>=36&&i<192&&!t.includes("não deve ser partido"))sai.clob.push([i,t]);
    }
    if(!ped("Clobazam").obs.includes("6 meses a 3 anos"))sai.clob.push("limite etário");
    if(!calcular(ef("Clobazam"),60,144).linhas[1][1].includes("40 mg/dia"))sai.clob.push("teto de 40 mg");



    /* 5) Etossuximida: 5 mL, intervalo pela idade (corte em 84 meses) */
    ETO.forEach(x => { const t = rx("Etossuximida", 20, x[0]); if (t !== "Dar 5 mL por via oral " + x[1] + "; a dose seguinte será definida no retorno. Uso contínuo: não interromper sem orientação médica.") sai.eto.push(x[0] + " m: «" + t + "»"); });
    for(const kg of [10,20,50,75,120])for(const idade of [36,60,83.9,84,150]){
      const l=calcular(ef("Etossuximida"),kg,idade).linhas;
      if(l[0][1]!=="250 mg (5 mL)"||l[1][1]!== (idade<84?"1 vez ao dia":"12/12 h")||l[2][1]!== (idade<84?"250 mg/dia":"500 mg/dia")||
         !l[3][1].startsWith(Math.min(kg*20,1500).toLocaleString("pt-BR")+" mg/dia"))sai.eto.push([kg,idade,l]);
    }
    if(!rx("Etossuximida",20,35.9).startsWith("[")||!rx("Etossuximida",20,null).startsWith("["))sai.eto.push("idade");
    // Dose inicial oral, duas ou três tomadas iguais. Não adaptar a dose ao comprimido.
    sai.nFeni={"12":0,"8":0,"não":0};
    for(let w=3;w<=100;w+=.5){
      const t=rx("Fenitoína oral",w,120),m=t.match(/^Dar 1 comprimido de 100 mg por via oral de (8|12) em \1 horas/),k=m?m[1]:"não";
      sai.nFeni[k]++;
      const d=Math.min(5*w,300),esp=d===200?"12":d===300?"8":"não",l=calcular(ef("Fenitoína oral"),w,120).linhas;
      if(k!==esp||!l[0][1].startsWith(d.toLocaleString("pt-BR")+" mg/dia")||!m&&!t.startsWith("[não arredondar"))sai.feni.push([w,t,l]);
    }
    for(const [n,avisos] of [
      ["Lamotrigina",["valproato","indutor","Erupção","Não dividir"]],
      ["Topiramato",["< 70 mL/min","Não partir","400 mg/dia"]],
      ["Clobazam",["5 mg","opioides","40 mg/dia"]],
      ["Etossuximida",["hemograma","discrasia","1.500 mg/dia"]],
      ["Fenitoína oral",["não linear","100 mg","300 mg/dia"]]
    ])for(const aviso of avisos)if(!ped(n).obs.includes(aviso))sai.fixo.push([n,aviso]);
    if(!ped("Lamotrigina").tags.some(x=>x.includes("titulação"))||!ped("Topiramato").tags.some(x=>x.includes("Acidose")))sai.fixo.push("alertas");
    for(const i of [71,72,150,null]){
      const s=linhasPSped(ped("Salbutamol spray — crise"),20,i);
      if(i==null?s.length:s.length!==3||!s[0].includes("LEVE, 4 JATOS"))sai.salb.push([i,s]);
    }
    const p=ped("Fenoterol nebulização"),a=adu("Fenoterol");
    if(linhasPSped(p,15,72).length||linhasPS(a,70,0).length||!p.obs.includes(GINA)||!a.obs.includes(GINA))sai.feno.push("fenoterol");
    // Em receita simulada, reavaliar o esquema se houver valproato ou indutor.
    for(const [nome,op,conflito] of [["Ácido valproico / valproato de sódio",1,true],["Ácido valproico / valproato de sódio",0,false],["Fenobarbital oral",1,true],["Fenitoína oral",1,true],["Carbamazepina",2,false]]){
      const m=ef("Lamotrigina",op);selecionados[nome]=true;
      if(!!conferirTitulacao(m,true,m.nome)!==conflito)sai.lamo.push([nome,op]);
    }
    limpa();for(const n of PED){selecionados[n]=true;alvoSel[n]=n==="Lamotrigina"?2:0;}
    medidasConfirmadas["Lamotrigina"]=medidaFracionada(efetivo(ped("Lamotrigina")),40,100).id;
    sai.partes=partesReceita(40,100).map(p=>[p.id,p.titulo,(p.texto.match(/^\d\) /gm)||[]).length,p.texto]);
    limpa();






























    return sai;
  }, [LOTE12_PED, LOTE12_FIXO, LOTE12_LAMO, LOTE12_LAMO_CARTAO, LOTE12_TOPI, LOTE12_ETO, LOTE12_GINA]);
  checa("lote 12: 5 anticonvulsivantes na Neurologia da Pediatria, com idade mínima, tipo de receita e marcas à venda (Lamitor fora do adulto)", r.fixo.length === 0, r.fixo.join(" | "));
  checa("lote 12: lamotrigina — receita das semanas 1 e 2 em comprimidos inteiros de 5 mg, com a unidade mais próxima sem exceder o alvo, nas 3 opções; teto na dose do adulto; a partir de 13 anos, esquema do adulto; sem idade, bloqueio", r.lamo.length === 0 && r.nLamo === 605 /* 201 com valproato, 202 em cada um dos demais esquemas */, r.nLamo + " receitas; " + r.lamo.slice(0, 4).join(" | "));
  checa("lote 12: topiramato — comprimido inteiro só onde cabe (adjuvante de 8,34 kg, monoterapia a partir de 10 anos, de 25 a 100 kg), dentro de 0,5–1 mg/kg; acima de 100 kg, mensagem; cartão coerente", r.topi.length === 0, r.topi.slice(0, 4).join(" | "));
  checa("lote 12: clobazam — sem fracionamento automático e contraindicação de 6 meses a 3 anos", r.clob.length === 0, r.clob.join(" | "));
  checa("lote 12: etossuximida — 5 mL 1 vez ao dia até 83 meses e de 12/12 h de 84 meses em diante; cartão de 20 kg", r.eto.length === 0, r.eto.join(" | "));
  checa("lote 12: fenitoína oral em comprimido inteiro, 5 mg/kg/dia até o limite de 300 mg, sem tolerância de 25%",r.feni.length===0&&r.nFeni["12"]===1&&r.nFeni["8"]===81&&r.nFeni["não"]===113,JSON.stringify([r.nFeni,r.feni.slice(0,2)]));
  checa("lote 12: salbutamol spray com a crise leve da GINA 2026 nas duas faixas etárias; fenoterol (Pediatria e adulto) sem prescrição automática e com o aviso da GINA 2026", r.salb.length === 0 && r.feno.length === 0, r.salb.concat(r.feno).join(" | "));
  checa("lote 12: paginação 3 + 1 e notificação B com clobazam bloqueado",JSON.stringify(r.partes.map(a=>a.slice(0,3)))===JSON.stringify([["c1","Controle especial (1 de 2)",3],["c1-1","Controle especial (2 de 2)",1],["b1-0","Notificação B",1]])&&/Lamotrigina.*Topiramato.*Etossuximida/s.test(r.partes[0][3])&&/Fenitoína/.test(r.partes[1][3])&&/Clobazam.*não deve ser partido/s.test(r.partes[2][3]),JSON.stringify(r.partes));
  checa("lote 12: sem erro de JavaScript", erros.length === 0, erros.join(" | "));
  await page.close();
}
/* LOTE12-FIM */

/* Regressão longitudinal. Cada alvo ou bloqueio foi conferido para a formulação atual. */
const semIdadeRX="[informe a idade para conferir o esquema]";
const semFormaRX="[apresentação fora da faixa deste esquema ou somente para referência]";
const semUnidadeRX=w=>"[esta apresentação não se ajusta a "+w+" kg — escolher forma líquida]";
const paraGotasRX=g=>"Dar "+g+" gotas por via oral de 6 em 6 horas se dor ou febre, até 4 doses em 24 horas. Só usar o frasco de 14 a 16 gotas por mL. Pingar em uma colher, nunca diretamente na boca. Não combinar com outro produto com paracetamol.";
const ibuGotasRX=g=>"Dar "+g+" gotas por via oral de 8 em 8 horas se dor ou febre, após alimentação. Agitar o frasco antes de usar. Máximo de 3 doses em 24 horas. Não combinar com outro anti-inflamatório.";
const paraComprimidoRX=q=>"Tomar "+q+" por via oral de 6 em 6 horas, se dor ou febre, no máximo 4 doses em 24 horas. Não associar outro produto com paracetamol.";
const REVGERAL_RX = [
  ["Paracetamol",0,20,72,paraGotasRX(20)],["Paracetamol",0,45,143,paraGotasRX(35)],["Paracetamol",0,45,144,paraGotasRX(45)],["Paracetamol",0,60,180,paraGotasRX(60)],["Paracetamol",0,100,200,paraGotasRX(70)],["Paracetamol",0,60,null,semIdadeRX],
  ["Ibuprofeno",0,20,72,ibuGotasRX(40)],["Ibuprofeno",0,60,143,ibuGotasRX(40)],["Ibuprofeno",0,60,144,ibuGotasRX(40)],["Ibuprofeno",0,60,null,semIdadeRX],
  ["Ibuprofeno",1,20,72,ibuGotasRX(20)],["Ibuprofeno",1,60,143,ibuGotasRX(20)],["Ibuprofeno",1,60,144,ibuGotasRX(20)],
  ["Paracetamol",3,58,180,semUnidadeRX(58)],["Paracetamol",3,60,180,semUnidadeRX(60)],["Paracetamol",3,100,200,paraComprimidoRX("2 comprimidos")],
  ["Paracetamol",4,50,180,paraComprimidoRX("1 comprimido")],["Paracetamol",4,100,200,semUnidadeRX(100)],
  ["Ibuprofeno",4,60,180,semFormaRX],["Ibuprofeno",4,90,200,semFormaRX],
  ["Cefalexina",2,40,150,semFormaRX],["Cefalexina",2,52,170,semFormaRX],
  ["Azitromicina",1,46,150,"Tomar 1 comprimido por via oral 1 vez ao dia por 3 dias."],
  ["Claritromicina",2,40,150,semFormaRX],["Claritromicina",2,60,180,semFormaRX],["Claritromicina",3,45,150,semFormaRX],["Claritromicina",3,65,180,semFormaRX],
  ["Metronidazol — giardíase",1,40,150,semUnidadeRX(40)],
  ["Paracetamol",3,45,null,semIdadeRX],["Claritromicina",2,35,null,semFormaRX],
  ["Acetilcisteína",2,45,150,semFormaRX],["Acetilcisteína",3,45,150,semFormaRX],["Acebrofilina",1,45,150,"[defina a duração para este atendimento]"],
];















/* Problema digitado na Pediatria -> itens que têm de aparecer. */
const REVGERAL_BUSCA = {
  "febre": ["Dipirona oral", "Paracetamol", "Ibuprofeno"], "dor de cabeça": ["Paracetamol"], "otite": ["Amoxicilina — dose alta", "Ciprofloxacino + hidrocortisona otológico"], "dor de garganta": ["Penicilina benzatina", "Amoxicilina — dose padrão"],
  "pneumonia": ["Amoxicilina — dose padrão", "Azitromicina"], "itu": ["Cefalexina", "Sulfametoxazol + trimetoprima"], "asma": ["Salbutamol spray — crise", "Ipratrópio", "Prednisolona / prednisona"], "laringite": ["Dexametasona — crupe"],
  "vômito": ["Ondansetrona oral"], "diarreia": ["Zinco", "Plano C — desidratação grave"], "convulsão": ["Diazepam — crise convulsiva", "Midazolam — crise convulsiva", "Fenitoína — ataque"], "anafilaxia": ["Adrenalina — anafilaxia"], "alergia": ["Loratadina"],
  "epinefrina": ["Adrenalina — anafilaxia", "Adrenalina — PCR"], "sarna": ["Ivermectina", "Permetrina 5% loção"], "piolho": ["Ivermectina", "Permetrina 1% loção"], "prisão de ventre": ["Lactulose", "Macrogol 3350"], "influenza": ["Oseltamivir"], "sapinho": ["Nistatina suspensão oral"], "tosse": ["Ambroxol"], "conjuntivite": ["Tobramicina colírio"],
};
const REVGERAL_BUSCA_ADU = {
  "crise hipertensiva": ["Hidralazina injetável", "Nitroprussiato de sódio"], "infarto": ["AAS", "Alteplase — IAM com supra"], "parada": ["Adrenalina — PCR"], "convulsão": ["Diazepam — crise convulsiva", "Midazolam IM — crise convulsiva"], "epinefrina": ["Adrenalina — PCR", "Adrenalina — anafilaxia"],
  "labirintite": ["Meclizina"], "pílula do dia seguinte": ["Levonorgestrel"], "dst": ["Ceftriaxona", "Penicilina benzatina"], "coluna": ["Ciclobenzaprina"],
};
/* Busca -> item que abre, em cada aba: o médico em pressa lê o primeiro cartão. */
const REVGERAL_ABRE = { ped: { "anafilaxia": "Adrenalina — anafilaxia", "choque anafilático": "Adrenalina — anafilaxia", "choque": null, "choque séptico": "Expansão volêmica — choque", "asma": "Salbutamol spray — crise", "crise de asma": "Salbutamol spray — crise",
    "convulsão": "Diazepam — crise convulsiva", "convulsão febril": "Diazepam — crise convulsiva", "parada cardíaca": "Adrenalina — PCR", "parada": "Adrenalina — PCR", "meningite": "Ceftriaxona — meningite / infecção grave", "febre": "Dipirona oral", "sarna": "Tópicos, nasais e soro para inalação", "cefa": "Cefalexina", "dia": "Diazepam — crise convulsiva", "herpes": "Aciclovir — gengivoestomatite herpética", "coqueluche": "Azitromicina", "astro": "Azitromicina", "varicela": "Aciclovir — varicela", "diarreia": "Soro de reidratação oral — Plano A (domicílio)", "desidratação": "Soro de reidratação oral — Plano B", "giardíase": "Metronidazol — giardíase", "amebíase": "Metronidazol — amebíase", "estado de mal": "Diazepam — crise convulsiva", "opioide": "Naloxona", "reação alérgica": "Dexclorfeniramina" },
  adu: { "parada": "Adrenalina — PCR", "parada cardíaca": "Adrenalina — PCR", "parada cardiorrespiratória": "Adrenalina — PCR", "infarto": "AAS", "infarto agudo do miocárdio": "AAS", "convulsão": "Diazepam — crise convulsiva", "anafilaxia": "Adrenalina — anafilaxia", "choque": null, "asma": "Salbutamol", "crise asmática": "Salbutamol", "tep": "Enoxaparina", "dramin": "Dimenidrinato injetável (DL)", "iam": "AAS", "sepse": "Noradrenalina", "meningite": "Ceftriaxona", "estado de mal": "Diazepam — crise convulsiva", "cad": "Insulina regular — cetoacidose e estado hiperosmolar", "constructor": null } };
async function testeRevisaoGeral(browser) {
  const { page, erros } = await abrir(browser);
  const r = await page.evaluate(([RX, BP, BA]) => {
    const sai = { adulto: [], rx: [], varre: [], glic: [], textos: [], busca: [], nomes: [], nVarre: 0 }, ped = n => MEDS.filter(x => x.nome === n)[0];
    const card = (m, w, i) => calcular(m, w, i).linhas.map(l => l.join(": ")).join("; ");
    // A acetilcisteína adulta não foi extrapolada a adolescentes. A acebrofilina segue sua própria bula.
    for(const [n,k] of [["Acetilcisteína",2],["Acetilcisteína",3],["Acebrofilina",1]]) {
      const m=efetivo(ped(n),k);
      for(const i of [null,...Array.from({length:216},(_,i)=>i)]) {
        if(m.prazoPed)escolherDias(m,30,i,5);
        const t=itemReceita(m,30,i).texto,c=card(m,30,i),ok=n==="Acebrofilina"&&i>=144;
        if(ok? !/10 mL.*12 em 12 horas/.test(t)||!/100 mg \(10 mL/.test(c) : !t.startsWith("[")||linhasPSped(m,30,i).length||/Dose:/.test(c))
          sai.adulto.push([n,k,i,t,c].join(" "));
      }
    }







    /* 2) Receitas conferidas à mão */
    RX.forEach(([n, k, w, i, esp]) => { const t = itemReceita(efetivo(ped(n), k), w, i).texto; if (t !== esp) sai.rx.push([n, k, w, i].join(" ") + ": " + t); });
    // Antes de liberar uma unidade inteira, conferir dose por kg e tetos da apresentação.
    for(const [n,k,un,lim] of [["Paracetamol",3,500,1000],["Paracetamol",4,750,1000],["Ibuprofeno",4,300,0],["Cefalexina",2,500,0],["Claritromicina",2,250,0],["Claritromicina",3,500,0],["Metronidazol — giardíase",1,250,250]]) {
      const m=efetivo(ped(n),k);
      for(let w=20;w<=150;w++) for (const i of [96,143,144,215,null]) {
        const t=itemReceita(m,w,i).texto, c=card(m,w,i), x=t.match(/Tomar (\d+) (comprimido|cápsula)/);
        sai.nVarre++;
        const mg=x?Number(x[1])*un:0;
        if(mg>lim||mg&&i<m.idadeMin||mg&&i==null||!lim&&(mg||linhasPSped(m,w,i).length)||
           n==="Paracetamol"&&mg&&(mg>15*w||mg<10*w&&mg!==1000)||
           mg&&!c.includes(x[1]+" "+x[2]))
          sai.varre.push([n,k,w,i,t,c].join(" "));
      }
    }
    sai.com=MEDS.flatMap(m=>(m.aps||[]).map((a,k)=>a.adulto?[m.nome,k,...a.adulto].join("|"):"").filter(Boolean)).join("; ");
    sai.ps=[["Paracetamol",3,60],["Paracetamol",3,100],["Ibuprofeno",4,90]].map(([n,k,w])=>linhasPSped(efetivo(ped(n),k),w,180).join(" | "));
    // 0,2 g/kg, máximo 25 g. Administrar a 10% mesmo ao partir de SG 25%.
    for(let w=3;w<=150;w++)for(const k of [0,1]) {
      const m=efetivo(ped("Glicose — hipoglicemia"),k),g=Math.min(0.2*w,25),s=calcular(m,w,60).linhas,pt=x=>Number(x.toFixed(3)).toString().replace(".",",");
      if(s[0][1]!==pt(g)+" g"||s[2][1]!==pt(10*g)+" mL de glicose 10%"||
        (k===1?s[1][1]!=="Misturar "+pt(4*g)+" mL de SG 25% com "+pt(6*g)+" mL de água para injetáveis":!s[1][1].includes("pronta a 10%")))
        sai.glic.push([k,w,s]);
    }
    sai.gotas = [[80,143],[80,180]].map(([w,i])=>{const m=efetivo(ped("Paracetamol"),0);return [card(m,w,i),linhasPSped(m,w,i).join(" "),itemReceita(m,w,i).texto];});
    sai.rotulo=[["Paracetamol",3,60],["Cefalexina",2,52],["Acebrofilina",1,45]].map(([n,k,w])=>card(efetivo(ped(n),k),w,180));
    sai.claIdade=[2,3].map(k=>{const m=efetivo(ped("Claritromicina"),k);return [m.idadeMin,m.somenteReferencia,m.rot]});


















    sai.glicTxt = card(efetivo(ped("Glicose — hipoglicemia"), 0), 150, 180);
    /* 5) Textos */
    [["Paracetamol", "obs", "75 mg/kg ou 4 g em 24 h"], ["Glicose — hipoglicemia", "obs", "máximo de 25 g"], ["Paracetamol", "obs", "até 280 gotas/dia"], ["Expansão volêmica — choque", "obs", "Sem teto universal por alíquota"], ["Soro de reidratação oral — Plano B", "obs", "não fixa teto de volume"]].forEach(x => { if (ped(x[0])[x[1]].indexOf(x[2]) < 0) sai.textos.push(x[0]); });
    $("peso").value = "50"; $("idade").value = "15"; render(); sai.alerta = $("alertas").textContent;
    /* 6) Busca por problema */
    const acha = (L, q) => L.filter(m => casaBusca(q, m.nome, textoItem(m), marcasDe(m).join(" "))).map(m => m.nome).concat(L === MEDS ? TOPICOS.filter(t => casaBusca(q, t[0], t[1], "")).map(t => t[0]) : []);
    [[MEDS, BP], [ADULTO, BA]].forEach(([L, B]) => Object.keys(B).forEach(q => { const a = acha(L, q); B[q].forEach(n => { if (a.indexOf(n) < 0) sai.busca.push(q + " não acha " + n); }); }));
    PROBLEMAS_PED.forEach(p => p[1].forEach(n => { if (n !== "__topicos" && !ped(n)) sai.nomes.push(n); }));
    sai.adultoLimpo = textoItem(ADULTO.filter(m => m.nome === "Paracetamol")[0]).indexOf("cefaleia enxaqueca") < 0;
    return sai;
  }, [REVGERAL_RX, REVGERAL_BUSCA, REVGERAL_BUSCA_ADU]);
  const abre = await page.evaluate(A => { const sai = [];
    ["ped", "adu"].forEach(modo => { trocarModo(modo); perfilAtivo = modo; $("peso").value = modo === "ped" ? "18" : "70"; $("idade").value = modo === "ped" ? "5" : "";
      Object.keys(A[modo]).forEach(q => { $("busca").value = q; delete selItem[modo]; render(); const on = document.querySelector("#rol .it.on .nm"), v = on ? on.textContent : null; if (v !== A[modo][q]) sai.push(modo + " " + q + ": abriu " + v); }); });
    const nomes = L => q => L.filter(m => casaBusca(q, m.nome, textoItem(m), marcasDe(m).join(" "))).map(m => m.nome), P = nomes(MEDS), D = nomes(ADULTO);
    if (P("febre").indexOf("Morfina") >= 0 || P("organofosforado").length || D("infarto").indexOf("Adenosina") >= 0 || D("parada cardíaca").indexOf("Amiodarona — PCR") < 0 || P("ist").length || D("dor de garganta").indexOf("Benzidamina") < 0 || D("dor de cabeça").indexOf("Orfenadrina + dipirona + cafeína") < 0) sai.push("lixo ou falta na busca: " + D("infarto").join(", ") + " // " + P("ist").join(", ") + " // " + D("dor de garganta").join(", "));
    $("busca").value = ""; return sai; }, REVGERAL_ABRE);
  checa("revisão geral: a busca mantém atalhos específicos e pede contexto para choque", abre.length === 0, abre.join(" | "));
  checa("revisão geral: acetilcisteína adulta fora da receita pediátrica e acebrofilina 10 mg/mL só a partir de 12 anos, no cartão e na receita", r.adulto.length === 0, r.adulto.slice(0, 4).join(" | "));
  checa("revisão geral: " + REVGERAL_RX.length + " receitas de criança e adolescente escritas à mão (gotas e formas sólidas)", r.rx.length === 0, r.rx.join(" | "));
  checa("revisão geral: 7 apresentações com teto de dose, coerência e bloqueios",r.varre.length===0&&r.nVarre===7*131*5,r.nVarre+" "+r.varre.slice(0,3).join(" | "));
  checa("paracetamol mostra as mesmas gotas na tela, conduta e receita, com teto de 1 g",r.gotas.every((v,j)=>v.every(t=>t.toLowerCase().includes((j?70:35)+" gotas")))&&r.gotas[1][0].includes("875 – 1.000 mg"),JSON.stringify(r.gotas));
  checa("formas sólidas e frequência da acebrofilina",/não se ajusta/.test(r.rotulo[0])&&/cápsulas de cefalexina.*uso adulto/.test(r.rotulo[1])&&/100 mg .*10 mL.*12\/12 h/.test(r.rotulo[2]),JSON.stringify(r.rotulo));
  checa("claritromicina 250 mg e 500 mg para conferência individual",r.claIdade.every(([i,ref,rot],k)=>i===144&&/bula específica/.test(ref)&&rot.includes((k?500:250)+" mg")),JSON.stringify(r.claIdade));
  checa("não há mais substituição pelo esquema adulto em uma apresentação incompatível",r.com==="",r.com);
  checa("conduta sem linha indevida para os comprimidos de 500 mg ou de 300 mg", !r.ps[0]&&/^PARACETAMOL 1\.000 MG \(2 COMPRIMIDOS\) VO/.test(r.ps[1])&&!r.ps[2], JSON.stringify(r.ps));





  checa("revisão geral: glicose com teto de 25 g por dose, de 3 a 150 kg, nas duas concentrações", r.glic.length === 0 && /250 mL/.test(r.glicTxt), r.glicTxt + " " + r.glic.slice(0, 3).join(" | "));
  checa("revisão geral: avisos de teto diário do paracetamol, de volume em adolescente e de peso ≥ 40 kg", r.textos.length === 0 && /concentração das infusões contínuas e a tolerância ao volume total de soro/.test(r.alerta), r.textos.join(", ") + " " + r.alerta);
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
  checa("nome de escala no Adulto oferece a aba Calculadoras", e.atalhos.length === 1 && /Calculadoras/.test(e.atalhos[0]), e.atalhos.join());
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
  const preferenciasIniciais = await page.evaluate(() => ({...window.localStorage}));
  checa("a estrela salva só o nome em Fixados, além do indicador de boas-vindas", (await page.locator(".casa .cel").first().innerText()) === "Dipirona injetável" &&
    Object.keys(preferenciasIniciais).sort().join() === "dose.boasVindas.v1,fixados" && preferenciasIniciais["dose.boasVindas.v1"] === "1" &&
    preferenciasIniciais.fixados === JSON.stringify({"A:Dipirona injetável":1}), JSON.stringify(preferenciasIniciais));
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
  await p.click("#modoFicha"); await p.click("#novoM"); await p.click("#novoAdu");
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
  const est = () => p.evaluate(() => { const t = document.querySelector("#det h3"), on = document.querySelector("#rol .it.on .nm"); return { h3: t ? t.childNodes[0].data : null, on: on ? on.textContent : null, modo: modoApp, cat: catAtual, q: $("busca").value, rx: painelAberto(), rot: document.querySelector(".modo [aria-pressed=true] span").textContent, perfil: $("nomeAtivo").textContent, y: window.pageYOffset, casa: !!document.querySelector(".casa") }; });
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
  await p.click("#modoAdu"); e = await est(); ok("o rótulo do cabeçalho conserva o perfil ao mudar de aba", e.rot === "Adulto" && e.perfil === "Pediatria", e);
  await busca("ceftriaxona"); await it("Vancomicina").click(); e = await voltar();
  ok("o item que só cita o termo fecha", e.h3 !== "Vancomicina" && e.on !== "Vancomicina", e);
  await busca(""); await classe(/^Intubação/).click(); await it("Fentanil").click(); await it("Etomidato").click(); await p.fill("#peso", "70"); await p.click("#novoM"); await p.click("#novoAdu");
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
  await busca(""); await p.click("#modoAdu"); await classe(/^Intubação/).click(); await it("Fentanil").click(); await p.click("#modoEsc"); await p.click("#novoM"); await p.click("#novoAdu"); e = await voltar();
  ok("cartão aberto do paciente anterior não reabre depois de 'Novo'", e.modo === "adu" && e.h3 === null, e);
  /* Computador: clicar na aba já ativa não cria passo vazio */
  { const d = await abrir(browser, 1366), q = d.page; await q.click("#modoAdu"); await q.fill("#busca", "oseltamivir"); await q.waitForTimeout(230); await q.locator("#rol .it").first().click(); await q.click("#modoAdu"); await q.goBack(); await q.waitForTimeout(120);
    checa("computador: o primeiro voltar já muda a tela", (await q.inputValue("#busca")) === "" && (await q.locator(".abrecat").count()) > 20 && d.erros.length === 0); await q.close(); }
  /* Receita de adulto a partir das Escalas */
  await p.click("#modoAdu"); await busca("ciclobenzaprina"); if ((await est()).h3 === null) await it("Ciclobenzaprina").click(); await p.locator('#det [aria-controls="idade"]').click(); await p.fill("#idade","38"); await p.locator("#det .btn", { hasText: "+ Receita" }).first().click();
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
  checa("identidade: a dose calculada continua com o mesmo texto, partida em número e unidade", d.texto === "700 – 1.050 mg" && d.num === "700 – 1.050" && d.un === " mg" && d.filhos === 2, JSON.stringify(d));
  checa("identidade: no computador a dose tem 60 px ou mais, na cor do texto, e a unidade é menor", d.px >= 60 && d.cor === d.tinta && d.pxUn < d.px * 0.6 && d.pxUn >= d.px * 0.4 && d.pxUn >= 24, JSON.stringify(d));
  checa("identidade: a unidade da dose aparece na mesma linha, logo à direita do número", d.unVis === "inline visible true" && d.aDireita, JSON.stringify(d));
  checa("identidade: valor que não é número + unidade (1x/dia) fica inteiro", d.freq === 0, String(d.freq));
  checa("identidade: cartão de remédio IV tem a faixa lateral de 8 px na cor da via", /\br-iv\b/.test(d.classe) && /^8px rgb\(111, 47, 150\)$/.test(d.faixa), d.classe + " / " + d.faixa);
  const vias = await page.evaluate(() => { const r = {}; MEDS.concat(ADULTO).forEach(m => { const c = cartao(m, 20, 6, true), v = c.querySelector("h3 .via"); const k = (/\bvia (\w+)/.exec(v.className) || [, "nenhuma"])[1]; const tem = (/\br-(\w+)/.exec(c.className) || [, "nenhuma"])[1]; if (k !== tem) r[m.nome] = k + "≠" + tem; }); return Object.keys(r).map(n => n + " " + r[n]); });
  checa("identidade: em todos os cartões a faixa lateral é a da via do título", vias.length === 0, vias.slice(0, 5).join("; "));

  /* Nenhum texto muda: o mesmo cartão, com e sem a divisão do valor, para todos os itens e vários pesos */
  const dif = await page.evaluate(() => { const fora = [], pesos = [[4, 0.3], [14, 3], [32, 9], [70, 40]], original = window.partirValor, rotulo = window.rotuloCaixa; let partidos = 0, vistos = 0;
    // Conservar os casos cruzados e acrescentar idades em meses coerentes com cada biblioteca.
    ["ped", "adu"].forEach(modo => { limparPaciente(); trocarModo(modo); selecionarPerfil(modo);
      const amostras=pesos.concat(modo==="ped"?[[4,3],[14,36],[32,108],[70,192]]:[[30,216],[60,432],[70,480],[100,960]]);
      (modo === "ped" ? MEDS : ADULTO).forEach(m => amostras.forEach(pw => {
      const a = cartao(m, pw[0], pw[1], true); window.partirValor = window.rotuloCaixa = () => {}; const b = cartao(m, pw[0], pw[1], true); window.partirValor = original; window.rotuloCaixa = rotulo; vistos++;
      partidos += a.querySelectorAll(".v .num").length;
      [].forEach.call(a.querySelectorAll(".v"), v => { const n = v.querySelector(".num"), u = v.querySelector(".un");
        /* todo algarismo do valor fica na parte grande: nem a unidade nem o parêntese pequeno levam número; e "número + unidade curta" é sempre partido */
        if (!n) { if (/^\d[\d.,]*\s+[^\d\s(]{1,8}$/.test(v.textContent) && !v.parentNode.querySelector("input")) fora.push(m.nome + ": valor simples sem partir (" + v.textContent + ")"); return; }
        /* a parte grande é um número ou uma faixa inteira; a parte pequena é só a unidade, sem nenhum algarismo (senão "2,6 a 5,1 mL/h" mostraria o 2,6 grande e o 5,1 pequeno) */
        const o = v.children[2];   // um parêntese sem número no fim ("5 gotas (dose máxima)") pode vir num terceiro elemento, do tamanho da unidade
        if (v.children.length > 3 || v.children[0] !== n || v.children[1] !== u || !/^\s[^\d(]+$/.test(u.textContent) || u.textContent.length > 15 || !/^\d(?:[\d.,]*\d)?(?:(?:\s*[–-]\s*|\s+a\s+)\d(?:[\d.,]*\d)?)?$/.test(n.textContent) || (o && (o.className !== "ob" || !/^\s+\([^()\d]*\)$/.test(o.textContent)))) fora.push(m.nome + ": valor mal partido (" + v.textContent + ")"); });
      if (a.textContent !== b.textContent || b.querySelector(".num") || b.querySelector(".kq")) fora.push(m.nome + " " + pw[0] + " kg"); })); });
    limparPaciente(); trocarModo("ped"); return { fora: fora, partidos: partidos, vistos: vistos }; });
  checa("identidade: o texto de todos os cartões é igual com e sem a divisão do valor e do rótulo (" + dif.vistos + " cartões, " + dif.partidos + " valores partidos)", dif.fora.length === 0 && dif.vistos === 511 * 8 && dif.partidos > 1000, dif.fora.slice(0, 5).join("; ") + " " + dif.vistos + "/" + dif.partidos);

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
    [["ped", MEDS], ["adu", ADULTO]].forEach(x => { limparPaciente(); trocarModo(x[0]); selecionarPerfil(x[0]); varre(document.body, "tela " + x[0]);
      x[1].forEach(m => [[14, 3, true], [70, 40, true], [3, 0.1, true], [0, 0, false], x[0]==="adu"?[70,480,true]:[14,36,true]].forEach(pw => { const c = cartao(m, pw[0], pw[1], pw[2]); host.appendChild(c); varre(c, m.nome); mede(c, m.nome); mede2(c, m.nome); kq += c.querySelectorAll(".k .kq").length; vistos++; host.removeChild(c); })); });
    ESCALAS.forEach(e => { const c = cartaoEscala(e); host.appendChild(c); varre(c, e.nome); host.removeChild(c); });
    host.remove(); limparPaciente(); trocarModo("ficha"); varre(document.body, "ficha"); trocarModo("esc"); varre(document.body, "escalas"); trocarModo("ped");
    /* a lista de regras de CSS que mexem na caixa é fechada: uma regra nova precisa entrar aqui de propósito */
    const regras = {}; const anda = rs => [].forEach.call(rs, r => { if (r.style && r.style.textTransform) r.selectorText.split(/\s*,\s*/).forEach(q => { regras[q + " = " + r.style.textTransform] = 1; }); if (r.cssRules) anda(r.cssRules); });
    [].forEach.call(document.styleSheets, f => { if (!f.ownerNode || f.ownerNode.id !== "__caixa") anda(f.cssRules); });
    return { fora: Object.keys(fora).map(k => k + " [" + fora[k] + "]"), vistos: vistos, kq: kq, sobe: sobe, grande: Object.keys(grande), regras: Object.keys(regras).filter(r => !/= none$/.test(r)).sort() }; });
  checa("identidade: nenhuma dose, unidade ou sigla de caixa mista aparece em maiúsculas, em nenhum cartão, escala ou tela (" + cx.vistos + " cartões)", cx.fora.length === 0 && cx.vistos === 511 * 5 && cx.kq > 100 && cx.sobe > 5000, cx.fora.length + " textos: " + cx.fora.slice(0, 8).join("; "));
  checa("identidade: a linha principal só é gigante quando é número + unidade; texto longo vai em letra menor, em qualquer linha; nenhuma caixa de dose vazia", cx.grande.length === 0, cx.grande.length + ": " + cx.grande.slice(0, 5).join("; "));
  const CAIXA = ["h1", "h2", ".field label", "#rotModo", ".modo .btn", ".modo .btn:first-child", ".modo .btn:last-child", "#novoPac", "#novoM", "#temaM", "#grupos .btn", ".capa .nome", ".casa h2", ".via", ".it .mk",
    ".line.fx .k", ".dose-cx .line .k", ".dose-cx .line.fx .k", ".bloco .rot", ".cuid .rot", ".card .btn.acao", "#painel h2", "#painel .acoes .btn", "#abrirRx", "#rxExtras .btn", ".rxTit", ".escNivel", ".escAcoes .btn", ".ftopo .btn", ".migalha .btn",
    // Só rótulos da interface auxiliar. Valores, unidades e textos do caso ficam fora das regras novas.
    "#central .marcaCentral", "#central .campoExemplo", "#central .progressoTutorial", "#central .rotuloExemplo"];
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
  await page.evaluate(()=>limparPaciente()); // Próximo paciente, com perfil adulto.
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
  checa("identidade: na infusão a vazão da dose digitada aparece inteira e muda com a dose", s1.t === "19,69 mL/h" && s2.t === "32,81 mL/h" && s1.filhos === 0 && s2.filhos === 0, JSON.stringify([s1, s2]));
  const faixa = await page.evaluate(() => { const v = document.querySelector("#det .dose-cx.inf .line.big .v"); return { t: v.textContent, num: (v.querySelector(".num") || {}).textContent, px: parseFloat(getComputedStyle(v).fontSize) }; });
  const escolhido=await page.locator("#det .dose-cx.inf .ent .v").evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
  checa("identidade: a vazão individual supera a faixa, que segue legível", faixa.t === "3,2813 – 65,625 mL/h" && faixa.num === "3,2813 – 65,625" && faixa.px >= 20 && escolhido >= 40 && escolhido > faixa.px, JSON.stringify({faixa,escolhido}));

  /* Aviso clínico sólido */
  await page.evaluate(()=>limparPaciente());
  await page.click("#modoPed"); await page.fill("#peso", "14"); await page.fill("#idade", "3"); await page.fill("#busca", "ceftriaxona"); await page.waitForTimeout(230);
  if (!(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
  const av = await page.evaluate(() => { const t = [...document.querySelectorAll("#det .tag.warn")].find(x=>x.textContent.includes("nunca vai na veia")); const e = getComputedStyle(t); return { txt: t.textContent, fundo: e.backgroundColor, cor: e.color, px: parseFloat(e.fontSize), peso: e.fontWeight }; });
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
  for (const tema of ["claro", "escuro"]) { for (const cena of cenas) { await page.evaluate(()=>limparPaciente()); await cena[1](); await page.waitForTimeout(230); if (cena[0] !== "ficha" && !(await page.locator("#det h3").count())) await page.locator("#rol .it").first().click();
      const r = await fracosTela(); checa("identidade: todo texto visível com contraste suficiente no tema " + tema + ", " + cena[0], r.fora.length === 0 && r.vistos > 40, r.fora.slice(0, 5).join("; ") + " (" + r.vistos + " textos)"); }
    await page.click("#tema"); }
  await page.click("#modoPed"); await page.selectOption("#idadeUn", "a");

  await page.evaluate(()=>limparPaciente());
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
    if (larg < 980) checa("identidade: no celular (" + larg + " px) a tela inicial abre com a marca, o nome e a data da revisão", ini.capa !== "none" && ini.primeiro && /^Dose e CondutaCatálogo · \d\d\/\d\d\/\d{4}$/.test(ini.txt) && ini.logo >= 30, JSON.stringify(ini));
    await q.evaluate(() => { trocarModo("ped"); document.getElementById("peso").value = "14"; document.getElementById("peso").dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("idade").value = "3"; document.getElementById("idade").dispatchEvent(new Event("input", { bubbles: true })); abrirItem(MEDS.filter(x => /^Sulfametoxazol/.test(x.nome))[0]); });
    await q.waitForTimeout(200);
    const cart = await q.evaluate(() => { const v = document.querySelector("#det .dose-cx.calc .line.big .v"), h = document.querySelector("#det h3"), c = document.querySelector("#det .card.med").getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, h3: h ? h.childNodes[0].data : null, px: v && v.querySelector(".num") ? parseFloat(getComputedStyle(v.querySelector(".num")).fontSize) : 0, dentro: v ? v.getBoundingClientRect().right <= c.right + 0.5 : false }; });
    checa("identidade: cartão de nome longo sem estouro lateral em " + larg + " px, com a dose dentro do cartão", cart.sw <= larg && /^Sulfametoxazol/.test(cart.h3 || "") && cart.dentro, JSON.stringify(cart));
    if (larg < 980) checa("identidade: no celular (" + larg + " px) a dose tem 52 px ou mais", cart.px >= 52, String(cart.px));
    /* Os três esquemas longos precisam caber no cartão sem destacar uma escolha ainda não feita. */
    await q.evaluate(() => abrirItem(MEDS.filter(x => /^Lamotrigina/.test(x.nome))[0])); await q.waitForTimeout(200);
    const longo = await q.evaluate(() => { const c = document.querySelector("#det .card.med").getBoundingClientRect(), linhas = [];
      document.querySelectorAll("#det .dose-cx.calc .line .v").forEach(v => { const r = v.getBoundingClientRect(), cs = getComputedStyle(v), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, tx = document.createRange(); tx.selectNodeContents(v);   // o texto em si, para pegar o que vazar ou for cortado
        const x = { n: v.textContent.length, px: parseFloat(cs.fontSize), linhas: Math.round(r.height / lh), dentro: r.right <= c.right + 0.5 && tx.getBoundingClientRect().right <= c.right + 0.5 }; linhas.push(x); });
      return { sw: document.documentElement.scrollWidth, linhas, destaque: !!document.querySelector("#det .dose-cx.calc .line.big") }; });
    checa("identidade: três esquemas longos (lamotrigina) em " + larg + " px: letra de até 24 px, até " + (larg < 980 ? 9 : larg < 1280 ? 8 : 5) + " linhas, dentro do cartão", !longo.destaque && longo.linhas.length === 3 && longo.linhas.every(x => x.n > 100 && x.px <= 24 && x.linhas <= (larg < 980 ? 9 : larg < 1280 ? 8 : 5) && x.dentro) && longo.sw <= larg, JSON.stringify(longo));
    /* A marca "✓ na receita" da lista aparece inteira: dentro da coluna do nome e sem ficar atrás da etiqueta da via (Clonazepam tem a etiqueta mais larga) */
    if (larg === 320 || larg === 1366) {
      await q.evaluate(() => { limparPaciente(); trocarModo("adu"); }); await q.waitForTimeout(120); await q.fill("#peso", "70"); await q.evaluate(() => abrirItem(ADULTO.filter(x => /^Clonazepam/.test(x.nome))[0])); await q.waitForTimeout(230);
      await q.evaluate(()=>editarPerfil()); await q.fill("#anosCaso","40"); await q.locator('#det input.conferirRx').check();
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
  checa("colegas: Ficha sem convite externo nem texto oculto para copiar", await p.evaluate(() => typeof PROMPT_FICHA === "undefined" && !document.querySelector("#lista .prompt") && !/ChatGPT|Claude|Copiar prompt/i.test(document.querySelector("main").textContent)));
  p.once("dialog", d => d.accept()); await p.click("#abrirRx"); await p.click("#limparRx"); await p.waitForTimeout(80);
  checa("colegas: Limpar apaga o subjetivo", await p.evaluate(() => !ficha.subj && !ficha.ant && document.getElementById("f-subj").value === ""));
  await p.click("#fecharRx").catch(() => {});
  /* Exame físico por extenso */
  for (const b of await p.locator(".fcampo button", { hasText: /^Normal$/ }).all()) {p.once("dialog",d=>d.accept());await b.click();}
  for (const par of [["pa", "120x80"], ["fc", "80"], ["fr", "16"], ["sat", "98"], ["tax", "36,5"], ["hgt", "100"]]) await p.fill("#f-" + par[0], par[1]);
  await p.locator("button", { hasText: "ORIENTO SOBRE SINAIS DE ALARME" }).click();
  const ex = await p.evaluate(() => textoFicha());
  checa("colegas: exame físico normal sai por extenso, sem abreviações", /^AO EXAME: BOM ESTADO GERAL, CORADO, HIDRATADO, ACIANÓTICO, ANICTÉRICO, EUPNEICO\. SINAIS VITAIS: PRESSÃO ARTERIAL 120x80 mmHg, FREQUÊNCIA CARDÍACA 80 bpm, FREQUÊNCIA RESPIRATÓRIA 16 irpm, SATURAÇÃO DE OXIGÊNIO 98%, TEMPERATURA AXILAR 36,5 °C, GLICEMIA CAPILAR 100 mg\/dL\. APARELHO CARDIOVASCULAR: BULHAS RÍTMICAS E NORMOFONÉTICAS EM 2 TEMPOS, SEM SOPROS\. APARELHO RESPIRATÓRIO: MURMÚRIO VESICULAR PRESENTE BILATERALMENTE, SEM RUÍDOS ADVENTÍCIOS\. ABDOME: FLÁCIDO, RUÍDOS HIDROAÉREOS PRESENTES, SEM VISCEROMEGALIAS, INDOLOR À PALPAÇÃO SUPERFICIAL E PROFUNDA, DESCOMPRESSÃO BRUSCA NEGATIVA, SINAL DE MURPHY NEGATIVO, SINAL DE GIORDANO NEGATIVO\. MEMBROS INFERIORES: SIMÉTRICOS, SEM EDEMA, PULSOS PRESENTES E CHEIOS BILATERALMENTE, TEMPO DE ENCHIMENTO CAPILAR MENOR QUE 3 SEGUNDOS\. NEUROLÓGICO: ESCALA DE COMA DE GLASGOW 15, PUPILAS ISOCÓRICAS E FOTORREAGENTES, SEM SINAIS MENÍNGEOS, SEM SINAIS LOCALIZATÓRIOS\. OROSCOPIA: MUCOSA ORAL ÚMIDA E SEM LESÕES, OROFARINGE SEM HIPEREMIA E SEM EXSUDATO, TONSILAS PALATINAS EUTRÓFICAS, ÚVULA CENTRADA\. OTOSCOPIA: CONDUTOS AUDITIVOS EXTERNOS PÉRVIOS, SEM HIPEREMIA, EDEMA OU SECREÇÃO; MEMBRANAS TIMPÂNICAS ÍNTEGRAS, TRANSLÚCIDAS E BRILHANTES, COM TRIÂNGULO LUMINOSO PRESENTE, SEM ABAULAMENTO OU RETRAÇÃO, BILATERALMENTE\.\n/.test(ex), ex);
  checa("colegas: nenhuma abreviação antiga na ficha, e “se necessário” por extenso", !/S\/N|S\/ |S\/RA|S\/S|S\/VCM|BEG|CHAAA|BRNF|MV\+|RHA\+|PIFR|\bTEC\b|\bDB\b|\bMT\b|\bCAE\b|SSVV|MMII|\bACV\b|\bAP:|ECG 15/.test(ex) && /ORIENTO SOBRE SINAIS DE ALARME E RETORNO SE NECESSÁRIO/.test(ex), ex.slice(-200));
  p.once("dialog", d => d.accept()); await p.click("#abrirRx"); await p.click("#limparRx"); await p.waitForTimeout(80); await p.click("#fecharRx").catch(() => {});
  /* Busca, Adulto */
  await p.click("#modoAdu");
  const tem = async (q, n) => { const l = await busca(q); checa("colegas: “" + q + "” no Adulto traz " + n, l.indexOf(n) >= 0, l.slice(0, 8).join(" | ")); return l; };
  await tem("dor torácica", "AAS"); await tem("dor no peito", "AAS"); await tem("hda", "Omeprazol injetável"); await tem("hemorragia digestiva alta", "Terlipressina");
  await tem("refluxo", "Omeprazol oral"); await tem("gastrite","Hidróxido de alumínio + hidróxido de magnésio"); await tem("corrimento", "Metronidazol"); await tem("taquiarritmia", "Amiodarona — taquiarritmia com pulso"); await tem("fibrilação atrial", "Varfarina"); await tem("fibrilação atrial", "Digoxina"); await tem("fibrilação", "Varfarina");
  await tem("dor precordial", "AAS"); await tem("corrimento vaginal", "Metronidazol"); await tem("corrimento vaginal", "Secnidazol");
  const fv = await busca("fibrilação ventricular"); checa("colegas: “fibrilação ventricular” não traz verapamil", fv.indexOf("Verapamil injetável") < 0, fv.join(" | "));
  for (const q of ["ator", "dopa", "aden", "atro", "imip", "prev", "preve"]) { await busca(q); checa("colegas: “" + q + "” não oferece atalho de escala", !/Ver em Calculadoras/.test(await p.evaluate(() => document.querySelector("#lista").innerText))); }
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
  checa("colegas: “curb65” no Adulto oferece o atalho para Escalas", /Ver em Calculadoras · CURB-65/.test(await p.evaluate(() => document.querySelector("#lista").innerText)));
  /* Rodapé */
  const rod = await p.evaluate(() => { const f = document.querySelector("footer"), a = f.querySelector("a"); return { t: f.innerText, href: a && a.getAttribute("href"), alvo: a && a.target, vis: f.getBoundingClientRect().height > 0, cab: (document.querySelector("h1 small") || {}).textContent }; });
  checa("colegas: o rodapé mostra o nome, a data da revisão (a mesma do cabeçalho) e o link do registro", rod.vis && /Dose e Conduta/.test(rod.t) && rod.href === "https://github.com/DRGFERRARI/urgencia_emergencia/blob/main/REVISAO.md" && rod.alvo === "_blank" && /Catálogo de medicamentos · (\d\d\/\d\d\/\d{4})/.test(rod.t) && rod.t.match(/Catálogo de medicamentos · (\d\d\/\d\d\/\d{4})/)[1] === (rod.cab.match(/(\d\d\/\d\d\/\d{4})/) || [])[1], JSON.stringify(rod).slice(0, 300));
  const ct = await p.evaluate(() => { const a = document.getElementById("contato"), u = a && new URL(a.href); return a ? { prot: u.protocol, para: decodeURIComponent(u.pathname), as: u.searchParams.get("subject"), txt: a.textContent, rod: !!a.closest("footer"), alt: a.getBoundingClientRect().height, larg: document.documentElement.scrollWidth <= window.innerWidth } : null; });
  checa("colegas: o rodapé traz o contato para relatar erro, com o mesmo endereço no texto e no link", ct && ct.prot === "mailto:" && ct.para === ct.txt && /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(ct.txt) && ct.as === "Dose e Conduta: erro ou sugestão" && ct.rod && ct.alt > 0 && ct.larg && /Achou um erro/.test(rod.t), JSON.stringify(ct));
  checa("colegas: sem erro de JavaScript", m.erros.length === 0, m.erros.join(" | "));
  await p.close();
}

/* ---------- 25/12/2026 (r4): ondansetrona IV/IM na gastroenterite, números que se medem, aviso ao sair e buscas do adulto ---------- */
async function testeQuatroAjustes(browser) {
  const { page: p, erros } = await abrir(browser, 1366);
  const pular = async () => { if (await p.locator("#irDireto").isVisible()) await p.click("#irDireto"); };
  await pular();
  const r = await p.evaluate(() => {
    const s = { onda: [], casas: [], muda: [], dose: [], receita: [], n: 0, nr: 0, no: 0 };
    const num = x => Number(x.replace(/\./g, "").replace(",", "."));
    modoApp = "ped";
    /* 1) Ondansetrona: conta refeita aqui, 0,15 mg/kg até 8 mg, a 2 mg/mL */
    const o = MEDS.find(m => m.nome === "Ondansetrona injetável");
    for (const [w, i] of [[5, 5], [8, 6], [9, 11], [10, 12], [13.3, 30], [13.4, 30], [14, 36], [20, 72], [20.1, 72], [26, 143], [26, 144], [26, 155], [26, 156], [53, 180], [54, 180], [80, 200], [14, null]]) {
      const l = linhasPSped(o, w, i), d = Math.min(w * 0.15, 8), iv = l.filter(x => / IV,/.test(x)), im = l.filter(x => / IM,/.test(x));
      const lim = i <= 35 ? 1 : i <= 143 ? 1.5 : 2, querIV = i != null && i >= 6 ? 1 : 0, querIM = querIV && i >= 12 && i < 156 && d / 2 <= lim + 1e-9 ? 1 : 0;
      if (iv.length !== querIV || im.length !== querIM || l.length !== querIV + querIM) s.onda.push(["linhas", w, i, l]);
      for (const x of l) {
        const q = x.match(/^ONDANSETRONA ([\d,]+) MG \(([\d,]+) ML DA AMPOLA|^ONDANSETRONA ([\d,]+) MG \(([\d,]+) ML DA SOLUÇÃO/), mg = q && num(q[1] || q[3]), ml = q && num(q[2] || q[4]);
        if (!q || mg > 8 || mg > d + 1e-9 || mg < d * 0.98 || ml > d / 2 + 1e-9 || ml < d / 2 * 0.98 || !/DOSE ÚNICA/.test(x)) s.onda.push(["conta", w, i, x]);
      }
      if (iv.some(x => !/DILUIR EM 25 ML DE SF 0,9% E INFUNDIR EM 20 MIN/.test(x)) || im.some(x => !/IM PROFUNDA, SEM DILUIR/.test(x) || /25 ML/.test(x))) s.onda.push(["preparo", w, i, l]);
    }
    s.tags = o.tags.join(); s.obs = o.obs;
    /* 2) Exibição da Pediatria inteira: ninguém mede quatro casas, e o número mostrado não se afasta do calculado */
    const N = /\d+(?:\.\d{3})*(?:,\d+)?/g;
    const olha = (nome, w, i, antes) => {
      const depois = enxugarNumeros(antes); s.n++;
      if (/(?<![\d.,])(?!0,0)\d+(?:\.\d{3})*,\d{4,}\s*(?:mL|mg|mcg)(?![\wÀ-ú])(?!\s*\/)/i.test(depois)) s.casas.push([nome, w, i, depois]);
      const a = (antes.match(N) || []).map(num), b = (depois.match(N) || []).map(num);
      if (a.length === b.length) a.forEach((x, k) => { if (Math.abs(x - b[k]) > x * 0.0101 + 1e-9) s.muda.push([nome, w, i, antes, depois]); });
      else if (a.length < b.length) s.muda.push([nome, w, i, antes, depois]);
    };
    for (const m0 of MEDS) for (let j = 0; j < (m0.aps?.length || 1); j++) {
      const m = efetivo(m0, j);
      for (const [w, i] of [[3.5, 1], [7.3, 7], [10.1, 18], [14, 36], [17.3, 55], [23.3, 84], [41.9, 145], [70, 200]]) {
        const ls = calcular(m, w, i).linhas; ls.forEach(l => olha(m.nome, w, i, String(l[1])));
        if (usoUnidadePed(m0) && !m.cadInfantil) linhasCatalogoPed(m, w, i).forEach(l => olha(m.nome, w, i, l));
        /* Oral líquido: o volume do cartão cabe na faixa calculada, e a receita cabe no volume do cartão */
        if (!liquidoOral(m) || m.idadeMin && i < m.idadeMin) continue;
        const v = ls.find(l => l[0] === "Volume"), f = faixaDose(m, w, i); if (!v || !f) continue;
        const [a, b = a] = v[1].match(N).slice(0, / – /.test(v[1]) ? 2 : 1).map(num); s.no++;
        if (b > f.b / m.conc + 1e-9 || b < f.b / m.conc * 0.95 - 1e-9 || a > b || f.a !== f.b && a < b && a < f.a / m.conc - 1e-9) s.dose.push([m.nome, w, i, v[1], f.a / m.conc, f.b / m.conc]);
        if (m.rx?.nome) { const x = itemReceita(m, w, i).texto.match(/^Dar ([\d,]+) mL/); if (x) { s.nr++; const y = num(x[1]); if (y > b + 1e-9 || y < a - 1e-9) s.receita.push([m.nome, w, i, v[1], x[1]]); } }
      }
    }
    s.txt = [["233,3333 mg", "233 mg"], ["4,6667 mL", "4,66 mL"], ["166,6667 – 333,3333 mg", "167 – 333 mg"], ["33,3333 mL finais", "33,34 mL finais"], ["1,0667 – 2,1333 mL", "1,07 – 2,13 mL"],
      ["0,0375 mL", "0,0375 mL"], ["4,6667 mL/h", "4,6667 mL/h"], ["0,1234 mg/kg", "0,1234 mg/kg"], ["1.234,5678 mg", "1.234 mg"], ["1.050 mg", "1.050 mg"], ["12,5 mg", "12,5 mg"], ["0,2333 mL", "0,233 mL"], ["0,5025 mL", "0,5 mL"]].filter(x => enxugarNumeros(x[0]) !== x[1]).map(x => x[0] + " → " + enxugarNumeros(x[0]));
    return s;
  });
  checa("r4: ondansetrona injetável com linha IV a partir de 6 meses e IM de 1 a 12 anos, 0,15 mg/kg até 8 mg", !r.onda.length, JSON.stringify(r.onda.slice(0, 3)));
  checa("r4: ondansetrona injetável avisa que o uso é fora de bula e que a via oral vem primeiro", /fora de bula/.test(r.tags) && /primeira escolha se a criança aceitar/.test(r.obs), r.tags);
  checa("r4: enxugarNumeros nos casos escritos à mão", !r.txt.length, r.txt.join(" | "));
  checa("r4: Pediatria sem quatro casas decimais em mg, mcg ou mL (" + r.n + " textos)", r.n > 5000 && !r.casas.length, r.casas.length + " " + JSON.stringify(r.casas.slice(0, 3)));
  checa("r4: o número mostrado fica a até 1% do calculado", !r.muda.length, r.muda.length + " " + JSON.stringify(r.muda.slice(0, 3)));
  checa("r4: volume oral dentro da faixa calculada, sem passar do máximo", r.no > 150 && !r.dose.length, r.no + " " + JSON.stringify(r.dose.slice(0, 3)));
  checa("r4: volume da receita dentro do que o cartão mostra", r.nr > 100 && !r.receita.length, r.nr + " " + JSON.stringify(r.receita.slice(0, 3)));
  /* Na tela */
  const busca = async t => { await p.fill("#busca", t); await p.waitForTimeout(350); return p.locator("#det").innerText(); };
  await p.click("#modoPed"); await p.fill("#peso", "14"); await p.fill("#idade", "3");
  let t = await busca("vomito");
  checa("r4: “vomito” na Pediatria abre a ondansetrona com as linhas IV e IM", /ONDANSETRONA 2,1 MG \(1,05 ML[^\n]*IV, DOSE ÚNICA/.test(t) && /ONDANSETRONA 2,1 MG \(1,05 ML[^\n]*IM, DOSE ÚNICA/.test(t) && !/PRÉ-QUIMIOTERAPIA/.test(t), t.slice(0, 500));
  await busca("ondansetrona oral");
  checa("r4: ondansetrona oral vai para a conduta e para a receita", await p.locator("#det button", { hasText: "+ Conduta" }).count() > 0 && await p.locator("#det button", { hasText: "+ Receita" }).count() > 0);
  await busca("dipirona oral");
  const g = await p.locator("#det .res .line.big").allInnerTexts();
  checa("r4: em frasco de gotas o destaque são as gotas", g.length === 1 && /^Gotas\s+6 – 8 gotas/.test(g[0]), JSON.stringify(g));
  /* Aviso ao sair */
  const perde = () => p.evaluate(() => perdeAoSair());
  await p.click("#novoPac"); await p.click("#novoPed"); checa("r4: sem atendimento aberto, sai sem aviso", !(await perde()));
  await p.click("#modoFicha"); await p.fill("#f-subj", "ENSAIO FICTÍCIO"); await p.waitForTimeout(150);
  const tipos = []; p.on("dialog", d => { tipos.push(d.type()); (d.type() === "confirm" ? d.accept() : d.dismiss()).catch(() => {}); });
  await p.evaluate(() => { setTimeout(() => location.reload(), 0); }); await p.waitForTimeout(600);
  checa("r4: atualizar com a Ficha preenchida pede confirmação e, se a pessoa fica, nada se perde", tipos.join() === "beforeunload" && await p.inputValue("#f-subj") === "ENSAIO FICTÍCIO", tipos.join());
  checa("r4: o aviso não grava o atendimento no navegador", !(await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)) + document.cookie)).includes("FICTÍCIO"));
  await p.click("#copiarRx"); await p.waitForTimeout(300);
  checa("r4: Ficha copiada como está, sai sem aviso", !(await perde()), await p.innerText("#copiarRx"));
  await p.fill("#f-subj", "ENSAIO FICTÍCIO 2"); await p.waitForTimeout(150);
  checa("r4: Ficha mudou depois da cópia, volta a avisar", await perde());
  const antesEmail = tipos.length; await p.click("#contato"); await p.waitForTimeout(400);
  checa("r4: abrir o e-mail de contato com a Ficha preenchida não pede para sair", tipos.length === antesEmail && await perde(), tipos.join());
  await p.click("#novoPac"); await p.click("#novoPed"); checa("r4: Novo paciente zera o aviso", !(await perde()));
  /* Linha retida na Ficha depois de mudar o peso; receita que muda depois da cópia; mesmo caso num paciente novo */
  const pac = async (w, i) => { await p.click("#modoPed"); await p.fill("#peso", w); await p.fill("#idade", i); };
  await pac("14", "3"); await busca("vomito"); await p.locator("#det button", { hasText: "+ Conduta" }).first().click();
  await p.fill("#peso", "25"); await p.waitForTimeout(200);
  checa("r4: linha de conduta retida por mudança de peso continua avisando ao sair", await perde() && /ONDANSETRONA/.test(await p.evaluate(() => ficha.cd)));
  await p.click("#novoPac"); await p.click("#novoPed");
  const copiaRx = async () => { await pac("14", "3"); await busca("amoxicilina"); await p.locator("#det button", { hasText: "+ Receita" }).first().click(); await p.waitForTimeout(150); const antes = await perde(); await p.click("#copiarRx"); await p.waitForTimeout(300); return [antes, await perde()]; };
  const c1 = await copiaRx(); checa("r4: receita avisa antes da cópia e não depois", c1[0] && !c1[1], JSON.stringify(c1));
  await p.locator("#det select").first().selectOption({ index: 2 }); await p.waitForTimeout(200);
  checa("r4: trocar a apresentação depois da cópia volta a avisar", await perde(), await p.inputValue("#rxTexto"));
  await p.click("#novoPac"); await p.click("#novoPed"); const c2 = await copiaRx();
  checa("r4: o mesmo caso num paciente novo avisa de novo até ser copiado", c2[0] && !c2[1], JSON.stringify(c2));
  await p.click("#novoPac"); await p.click("#novoPed");
  /* Mensagens da via IM */
  await pac("25", "8"); t = await busca("ondansetrona injetavel");
  checa("r4: com volume acima do limite, o cartão não anuncia preparo IM e explica", !/Sem diluição/.test(t) && /Via IM · 1,87 mL no total/.test(t), t.slice(0, 700));
  await p.fill("#peso", "60"); await p.fill("#idade", "15"); t = await busca("ondansetrona injetavel");
  checa("r4: fora de 1 a 12 anos não culpa o volume pela falta da via IM", !/Via IM ·/.test(t) && !/Sem diluição/.test(t), t.slice(0, 700));
  await p.fill("#peso", "14"); await p.fill("#idade", "3"); t = await busca("gastroenterite");
  const gl = await p.locator("#lista").innerText();
  checa("r4: “gastroenterite” lista a ondansetrona sem tirar a reidratação do primeiro lugar", /Ondansetrona injetável/.test(gl) && /Soro de reidratação oral|Plano/.test(t.slice(0, 80)), t.slice(0, 80));
  await p.click("#novoPac"); await p.click("#novoAdu");
  /* Buscas do adulto */
  await p.click("#modoAdu"); await p.fill("#peso", "70"); await p.fill("#idade", "40");
  for (const [q, re] of [["erisipela", /^Cefalexina/], ["faringite", /^Amoxicilina/], ["tpsv", /^Adenosina/], ["tsv", /^Adenosina/], ["toradol", /^Cetorolaco/]]) {
    t = await busca(q); checa("r4: “" + q + "” no Adulto abre o item certo", re.test(t.trim()), t.slice(0, 60));
  }
  checa("r4: sem erro de JavaScript", !erros.length, erros.join(" | "));
  await p.close({ runBeforeUnload: false });
}

const testes = [testeBase, testePS, testeConduta, testeMarcar, testeReceitaAdulto, testeDesempenho, testeFase2Dados, testeFase2Tela, testeFase2Emergencia, testeRevisaoFinal, testeDengue, testeRedesenho, testeRevisaoRedesenho, testeGruposAdulto, testeTema, testeReceitaPartes, testeNovoPaciente, testePendencias, testeMarcas, testeRevisaoE1, testeEscalas, testeMedsE2, testeRevisaoE2, testeNomeIcone, testeCriticos, testeEntradas, testeInfusoesTeto, testeEscalasCoerencia, testeDosesMedias, testeReceitaEditada, testeRevisao2, testeLote1, testeLote2, testeLote3, testeLote4, testeLote5, testeLote6, testeLote7, testeLote8, testeLote9, testeLote10, testeLote11, testeLote12, testeRevisaoGeral, testeInterface, testeVoltar, testeColegas, testeIdentidade, testeQuatroAjustes]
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
