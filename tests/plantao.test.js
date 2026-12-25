/* Casos fictícios e contratos de segurança. node tests/plantao.test.js [grupo] */
const { chromium, webkit } = require("playwright");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
const casos = [];
function caso(grupo, nome, teste, width=1366) { casos.push({grupo,nome,teste,width}); }
async function escolherLinha(p,k){
  const resumo=p.locator("#det .maisPS:not([open]) summary");
  if(await resumo.count())await resumo.click();
  await p.locator("#det .opcoesPS input").nth(k).check();
}
async function rodar() {
  const motor = process.env.WEBKIT ? webkit : chromium;
  let b = await motor.launch(), abertas = 0;
  let n = 0, ruins = 0;
  try {
    for (const t of casos.filter(t => !process.argv[2] || t.grupo === process.argv[2])) {
      // Cada cenário usa um contexto novo. Reinicie o WebKit entre lotes da suíte longa.
      if (process.env.WEBKIT && abertas && abertas % 24 === 0) {
        await b.close();
        b = await motor.launch();
      }
      abertas++;
      const p = await b.newPage({viewport:{width:t.width,height:900}}), erros=[];
      p.on("pageerror", e => erros.push(e.message)); p.setDefaultTimeout(2600);
      try {
        await p.goto(url,{timeout:12000}); await p.waitForFunction(()=>typeof render==="function");
        const ok=(c,m)=>{n++; if(!c)throw Error(m||"asserção");};
        const ficha=async()=>p.click("#modoFicha");
        const abrir=async(nome,modo="ped",kg,meses,k=0)=>p.evaluate(([nome,modo,kg,i,k])=>{
          trocarModo(modo);
          const m=listaAtual().find(m=>m.nome===nome);
          if(!m) throw Error("Cartão não encontrado "+nome);
          if(kg!=null) { $("peso").value=String(kg); $("peso").dispatchEvent(new Event("input")); }
          if(i!=null) { $("idadeUn").value="m"; $("idade").value=String(i); $("idade").dispatchEvent(new Event("input")); }
          apSel[chave(m)]=k; abrirItem(m); render();
        },[nome,modo,kg,meses,k]);
        const botao=t=>p.locator("#det .acoes2 button").filter({hasText:t}).first();
        await t.teste({p,ok,ficha,abrir,botao});
        ok(!erros.length,erros.join(" | "));
      } catch(e){ ruins++; console.error(t.grupo+" / "+t.nome+" — "+String(e.stack).split("\n").slice(0,4).join(" ")); }
      finally {await p.close();}
    }
  } finally {await b.close();}
  if(ruins||!n){console.log("FALHOU",ruins,"cenários,",n,"verificações");process.exitCode=1;}
  else console.log("OK",n,"verificações de plantão");
}
setImmediate(()=>rodar().catch(e=>{console.error(e);process.exitCode=1;}));

caso("perfil","a mesma criança nas três telas",async({p,ok,abrir,ficha,botao})=>{
  await abrir("Adrenalina — PCR","ped",32,96);
  ok(/0,32 MG/.test(await p.locator("#det .pslinha").textContent()),"dose de referência");
  await ficha(); await p.fill("#f-busca-med","adrenalina pcr");await p.waitForTimeout(220);
  ok(!await p.locator("#f-res button:enabled").filter({hasText:/1 MG/}).count(),"Ficha ofereceu dose adulta");
  for (const kg of [29.9,30,32,70]) {
    await abrir("Adrenalina — PCR","adu",kg);
    ok(await botao("+ Conduta").isDisabled(),"adulto liberado para "+kg);
    ok(/Pediatria/.test(await p.locator("#casoAtual").textContent()),"perfil perdido");
  }
});
caso("perfil","mínimos e receita já selecionada",async({p,ok,abrir,botao})=>{
  await abrir("Dipirona oral","ped",5,4);
  await botao("+ Receita").click(); await p.fill("#peso","4,5");
  ok(!/\d+ gotas/.test(await p.inputValue("#rxTexto")),"receita conservou gotas abaixo do peso");
  ok(await p.isDisabled("#copiarRx"),"cópia liberada");
  await p.fill("#peso","6");ok(!await p.isDisabled("#copiarRx"),"correção de peso não liberou");
  await p.fill("#idade","2");ok(await p.isDisabled("#copiarRx"),"idade abaixo do limite");
});
caso("perfil","restrições em todas as apresentações",async({p,ok})=>{
  const res=await p.evaluate(()=>{
    let n=0;const erros=[];
    $("idadeUn").value="m";
    for (const m0 of MEDS.filter(x=>x.rx)) for(let k=0;k<(m0.aps?.length||1);k++){
      apSel[chave(m0)]=k;const m=efetivo(m0);
      if(!m.idadeMin||!m.rx?.nome)continue;
      const i=m.idadeMin-1, w=i<6?5:i<12?9:i<60?14:40;
      $("idade").value=String(i);$("peso").value=String(w);n++;
      const b=[...cartao(m0,w,i,true).querySelectorAll("button")].find(x=>x.textContent==="+ Receita");
      if(m.somenteReferencia?!!b:!b?.disabled)erros.push(m.nome);
      selecionados[m0.nome]=true;
      if(/(?:dar |tomar |aplicar |pingar |inalar )\d/i.test(gerarReceita(w,i)))erros.push("texto "+m.nome);
      delete selecionados[m0.nome];
    }
    return {n,erros};
  });ok(res.n>=95&&!res.erros.length,JSON.stringify([res.n,res.erros.slice(0,5)]));
});
caso("perfil","idade necessária e neonato",async({p,ok,abrir,botao})=>{
  await abrir("Ceftriaxona — dose padrão","ped",4,0);
  ok(await botao("+ Conduta").isDisabled(),"neonato com conduta");
  await p.fill("#idade","");await abrir("Oseltamivir","ped",8);
  ok(await botao("+ Receita").isDisabled(),"oseltamivir sem idade");
  await p.fill("#idade","8");ok(!await botao("+ Receita").isDisabled(),"idade válida");
});
caso("perfil","comparar adrenalina com volume",async({p,ok,abrir})=>{
  for (const [w,i,m,v] of [[3.5,1,"0,035","0,35"],[4.5,2,"0,045","0,45"],[32,96,"0,32","3,2"]]){
    await abrir("Adrenalina — PCR","ped",w,i);
    const a=await p.locator("#det .pslinha").textContent();
    ok(a.includes(m+" MG ("+v+" ML"),a);ok((await p.locator("#det .dose-cx").allTextContents()).join(" ").includes(m+" mg"),"cartão "+w);
  }
});

caso("perfil","perfil persistente e explícito, idade incompatível e Novo",async({p,ok,abrir,ficha,botao})=>{
  await ficha(); await p.fill("#f-busca-med","ondans");
  ok(!await p.locator("#f-res button:enabled").count(),"perfil desconhecido");
  await p.click("#casoAtual"); await p.selectOption("#perfil","adu");
  ok(await p.locator("#f-res button:enabled").count()>0,"adulto explícito");
  ok(await p.locator("#perfil option").first().evaluate(x=>x.disabled),"perfil removível");
  await p.fill("#anosCaso","17");ok(!await p.locator("#f-res button:enabled").count(),"menor de idade");
  await p.fill("#anosCaso","18");ok(await p.locator("#f-res button:enabled").count()>0,"limite de idade");
  await abrir("Dipirona oral","ped",32,100);
  ok(await botao("+ Receita").isDisabled(),"mudou o perfil ao navegar");
  await p.evaluate(()=>limparPaciente());
  ok(await p.inputValue("#perfil")==="" && !await p.inputValue("#anosCaso"),"Novo manteve dados");
});
caso("perfil","todas as partes inclusive receituários de controle",async({p,ok,abrir,botao})=>{
  await abrir("Dipirona oral","ped",20,72);await botao("+ Receita").click();
  await abrir("Carbamazepina","ped");
  ok(await botao("+ Receita").isDisabled()&&/0,75 mL|1,25 mL/.test(await p.textContent("#det .medidaOral")),"confirmar graduação antes de prescrever");
  await p.locator("#det .medidaOral input").check();await botao("+ Receita").click();
  ok(!await p.locator("#rxExtras button").count()&&/Controle especial/.test(await p.textContent("#rxTit0")),"receita única de controle especial");
  await abrir("Tobramicina colírio","ped");await botao("+ Receita").click();
  ok(await p.locator("#rxExtras button").count()===1&&await p.isEnabled("#copiarConjunto"),"faltou controle separado do antimicrobiano");
  for(const v of ["0","1 4","","216"]){
    await p.fill("#idade",v);
    ok(!await p.locator("#copiarRx:enabled,#rxExtras button:enabled,#copiarConjunto:enabled").count(),"cópia com idade "+v);
  }
});

caso("clinica","HEART, qSOFA e critérios em aberto",async({p,ok})=>{
  const d=await p.evaluate(()=>{
    const esc=(id,r,conf=false)=>{escSel[id]=r;escNada[id]=conf;return escResultado(ESCALAS.find(e=>e.id===id));};
    const h=(e,t)=>esc("heart",[1,e,0,0,t]);
    return {st:h(2,0),amb:h(0,0),t:h(0,1),q:esc("qsofa",{0:true}),qC:esc("qsofa",{0:true},true),q2:esc("qsofa",{0:true,1:true}),
      w:esc("wells_tvp",{0:true,1:true}),d:esc("dengue_grupos",{4:true})};
  });
  ok(d.st.tot===3 && /ST/.test(d.st.linha) && !/baixo risco|apoia/i.test(d.st.linha+d.st.txt),JSON.stringify(d.st));
  ok(/isolado|sozinho/i.test(d.amb.linha)&&/troponina/i.test(d.t.linha),"condições de interpretação");
  ok(!d.q.ok && d.q.parcial && !/negativo/i.test(d.q.linha||""),"falso negativo");
  ok(d.qC.ok && /sepse/i.test(d.qC.linha),"ressalva no envio");
  ok(d.q2.ok && /positivo/i.test(d.q2.linha) && /parcial/i.test(d.q2.linha),"risco já identificado");
  ok(!d.w.ok && !d.d.ok,"diferenciar critério negativo e classe superior desconhecida");
});
caso("clinica","entradas e janela de reposição",async({p,ok})=>{
  const r=await p.evaluate(()=>{
    const f=(id,r)=>{escSel[id]=r;return escResultado(ESCALAS.find(e=>e.id===id));};
    return {c:["1 4","1.400","1,40","1,44"," 1.4 ","1,4.", "1e3"].map(c=>f("cockcroft_gault",["66","69",c,0])),
      a:["2","8","24","26",""].map(h=>f("parkland",["70","30",h,"1800",1]))};});
  ok(r.c.map(x=>x.ok?x.tot:"x").join("/")=== "x/x/50.7/49.2/50.7/x/x",JSON.stringify(r.c));
  ok(/50 mL\/h nas 6 h/.test(r.a[0].linha),r.a[0].linha);
  for(const [i,h] of [[1,8],[2,24],[3,26]])ok(!/mL\/h/.test(r.a[i].linha+r.a[i].txt) && r.a[i].linha.includes(h+" h"),r.a[i].linha);
  ok(!/mL\/h/.test(r.a[4].linha),"sem tempo com volume infundido");
});
caso("clinica","tempos, via e veículos",async({p,ok,abrir})=>{
  const a=await p.evaluate(()=>{
    const lin=(n,k,w,i)=>linhasPSped(efetivo(MEDS.find(m=>m.nome===n),k),w,i);
    return {iv:lin("Ceftriaxona — dose padrão",0,15,36), im:lin("Ceftriaxona — dose padrão",2,15,36),
      v:lin("Vancomicina",0,55,144),mg:[0,1].flatMap(k=>linhasPS(efetivo(ADULTO.find(x=>x.nome==="Sulfato de magnésio"),k),70))};
  });
  ok(a.iv.every(v=>/30 MIN/.test(v))&&a.iv.length===2,a.iv.join());
  ok(a.im.length && a.im.every(v=>/LIDOCAÍNA.*NUNCA IV/.test(v)),a.im.join());
  ok(a.v.some(v=>/750 MG.*75 MIN/.test(v)),a.v.join());
  ok(a.mg.filter(v=>/TORSADES.*QT LONGO/.test(v)).length===2 && a.mg.every(v=>!/OU PCR/.test(v)),a.mg.join().slice(-160));
  await abrir("Manutenção — Holliday-Segar","ped",15,36);
  const t=await p.locator("#det").textContent();ok(/1.250 mL/.test(t)&&/isotônic/i.test(t)&&/diarreia/.test(t),t.slice(-250));
  ok(!await p.locator("#det .pslinha").count()&&await p.evaluate(()=>!linhasPSped(MEDS.find(x=>x.nome==="Manutenção — Holliday-Segar"),15,36).length),"estimativa transformada em prescrição automática");
});
caso("clinica","enoxaparina por indicação, idade, fase e função renal",async({p,ok,abrir,botao})=>{
  await abrir("Enoxaparina","adu",120,960);
  const trava=()=>botao("+ Conduta").isDisabled(), linha=()=>p.locator("#det .pslinha").textContent();
  ok(await trava(),"linha genérica");
  await p.selectOption("#enoxIndicacao","iam"); await p.selectOption("#enoxFase","inicio");
  ok(await trava(),"sem ClCr");
  await p.selectOption("#enoxRim","ok");
  const a=await linha();ok(/75 MG SC/.test(a)&&/SEM BÓLUS/.test(a)&&!/120 MG|90 MG/.test(a),a);
  await p.selectOption("#enoxFase","depois");ok(/90 MG/.test(await linha()),"dose posterior");
  await p.selectOption("#enoxRim","rever");ok(await trava(),"revisão individual");
  await p.selectOption("#enoxRim","ok");await p.selectOption("#enoxIndicacao","tev");ok(/120 MG SC/.test(await linha()),"TEV");
  await p.selectOption("#enoxIndicacao","iam");ok(await trava(),"fase não pode reaparecer");
  await abrir("Enoxaparina","adu",120,888);await p.selectOption("#enoxFase","inicio");
  ok(await trava(),"mudou idade sem reconfirmar função renal");await p.selectOption("#enoxRim","ok");
  ok(/30 MG IV/.test(await linha()) && /100 MG SC/.test(await linha()),"primeiras doses antes dos 75");
  await p.evaluate(()=>limparPaciente());await abrir("Enoxaparina","adu",120,960);ok(await trava(),"Novo reaproveitou ramo anterior");
});

caso("clinica","confirmar os restantes, desfazer e enviar a ressalva",async({p,ok})=>{
  await p.click("#modoEsc");await p.fill("#busca","qsofa");
  const qsofa=p.locator('#rol .it[data-id="qsofa"]');
  ok(await p.locator("#rol .it").count()===1 && await p.locator("#det label.ck").first().isVisible(),"resultado único deve abrir a escala");
  await qsofa.click();
  ok(!await p.locator("#det label.ck").first().isVisible(),"toque na escala aberta deve recolhê-la");
  await qsofa.click();
  await p.locator("#det label.ck").first().click();
  ok(await p.isDisabled("#escFicha") && await p.isDisabled("#escCopiar"),"qSOFA parcial exportável");
  await p.click("#escRestantes"); await p.click("#escFicha");
  ok(/Não afasta sepse/.test(await p.evaluate(()=>ficha.esc)),"ressalva perdida");
  await p.locator("#det label.ck").nth(1).click();
  ok(await p.getAttribute("#escRestantes","aria-pressed")==="false","confirmação antiga");
  await p.locator("#det label.ck").nth(1).click();ok(await p.isDisabled("#escFicha"),"desmarcação");
},390);
caso("clinica","esquemas de enoxaparina em fronteiras de idade e rim",async({p,ok,abrir})=>{
  await abrir("Enoxaparina","adu",120,900);
  const rr=await p.evaluate(()=>{
    const calc=(enox,indicacao,rim,fase)=>{const m=ADULTO.find(x=>x.enox===enox);Object.assign(opcoesEnox(m),{indicacao,rim,fase});return linhasPS(m,120).join(" ")};
    return [calc("tratamento","iam","ok","inicio"),calc("tratamento","iam","ir","inicio"),calc("tratamento","iam","ir","segunda"),calc("tratamento","sca","ok"),calc("profilaxia","prof","ir"),calc("profilaxia","prof","ok")];
  });
  for(const [i,r] of [/SEM BÓLUS.*75 MG SC/,/SEM BÓLUS.*100 MG SC 1 VEZ/,/120 MG SC 1 VEZ/,/120 MG SC DE 12/,/20 MG SC/,/40 MG SC/].entries())ok(r.test(rr[i]),rr[i]);
});

caso("ficha","rascunho de infusão, alergia e evento sem ação inventada",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Noradrenalina","adu",70);
  const inf=p.locator("#det input.dose").first();
  for (const x of ["","-1","0","2", "0 1","4,,5"]) {
    await inf.fill(x);ok(await botao("+ Conduta").isDisabled(),"alvo incompleto "+x);
  }
  await ficha();await p.fill("#f-busca-med","noradrenalina");
  ok(!await p.locator("#f-res button:enabled").filter({hasText:/___/}).count(),"linha em branco");
  ok(!await p.inputValue("#f-cd")&&!await p.inputValue("#rxTexto"),"item inventado");
  await p.fill("#f-cd","NORADRENALINA ___ ML/H");
  ok(await p.isDisabled("#copiarRx"),"rascunho livre na saída final");
  await p.fill("#f-cd","");await p.fill("#f-ale","Dipirona");
  await p.fill("#f-busca-med","orfenadrina");
  ok(!await p.locator("#f-res button:enabled").filter({hasText:/DIPIRONA 300/}).count(),"associação na busca");
  await abrir("Orfenadrina + dipirona + cafeína","adu",70);
  ok(await botao("+ Conduta").isDisabled(),"associação no cartão");
  ok(/alergia.*dipirona/i.test(await p.locator("#det .acoes2").innerText()),"faltou identificar o componente");
  await abrir("Dipirona oral","adu");ok(await botao("+ Receita").isDisabled(),"saída domiciliar");
});
caso("ficha","uma só versão atual e registro confirmado",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Noradrenalina","adu",70);
  const inf=p.locator("#det input.dose").first();
  await inf.fill("0,1");await botao("+ Conduta").click();
  ok(/Ficha \(1\)/i.test(await p.locator("#modoFicha").innerText()),"contagem");
  await inf.fill("0,2");await ficha();
  ok(await p.isDisabled("#copiarRx")&&/revis/i.test(await p.locator("#rxInfo").innerText()),"plano desatualizado");
  await abrir("Noradrenalina","adu");await botao("+ Conduta").click();
  const prev=await p.locator("#compararPlano").textContent();
  ok(/6,56 ML\/H/.test(prev)&&/13,13 ML\/H/.test(prev),"comparação");
  await p.click("#atualizarPlano");await ficha();
  const cd=await p.inputValue("#f-cd");ok(/13,13 ML\/H/.test(cd)&&!/6,56/.test(cd),cd);
  ok(!await p.isDisabled("#copiarRx"),"correção confirmada ainda bloqueada");
  await p.locator("#registrosPlano [data-acao=realizado]").first().click();
  await p.fill("#horaAcao","15:42");await p.click("#confirmarAcao");
  const txt=await p.inputValue("#rxTexto");
  ok(/15:42/.test(txt)&&/confirmad|realizad/i.test(txt),txt);
});
caso("ficha","fentanil ao trocar preparo",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Fentanil — infusão contínua","ped",10,18);await botao("+ Conduta").click();
  await p.fill("#peso","10,1");
  ok(await botao("+ Conduta").isDisabled()&&await p.isVisible("#reverLinhaPS"),"aceitou outra vazão sem nova escolha");
  await escolherLinha(p,0);await botao("+ Conduta").click();
  const txt=await p.locator("#compararPlano").textContent();
  ok(/10 mcg\/mL/i.test(txt)&&/50 mcg\/mL/i.test(txt),txt);
  ok(await p.isDisabled("#atualizarPlano"),"concentração sem confirmar");
  await p.check("#confirmarPreparo");await p.click("#atualizarPlano");await ficha();
  ok(/0,101 ML\/H/.test(await p.inputValue("#rxTexto"))&&/CONFERIR PASSO/.test(await p.inputValue("#rxTexto")),"nova infusão");
});
caso("ficha","alergia reconhecida após inclusão, inclusive na prévia",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Dipirona oral","ped",15,36);await botao("+ Receita").click();
  await ficha();await p.selectOption("#alergiaEstado","referida");await p.fill("#f-ale","Dipirona");
  await p.fill("#alergiaReacao","urticária");await p.click("#modoPed");
  ok(await p.isDisabled("#copiarRx")&&/dipirona/i.test(await p.innerText("#rxInfo")),"receita não revalidada");
  await ficha();p.once("dialog",d=>d.accept());await p.selectOption("#alergiaEstado","nega");await p.click("#modoPed");
  ok(!await p.isDisabled("#copiarRx"),"negação não respeitada");
});
caso("ficha","preservar versões e simular cópia negada",async({p,ok,ficha})=>{
  await ficha();await p.fill("#f-subj","dor");
  await p.fill("#rxTexto","S: DOR\nNOTA MANUAL");await p.fill("#f-ant","asma");
  ok(/NOTA MANUAL/.test(await p.inputValue("#rxTexto")) && await p.isDisabled("#copiarRx"),"perdeu edição");
  await p.click("#verDiferencas");
  ok(/ASMA/.test(await p.locator("#mudancaTexto").innerText()),"comparação sem alteração");
  await p.click("#aceitarGerado");ok(/ASMA/.test(await p.inputValue("#rxTexto")),"atualização");
  await p.click("#desfazerGerado");ok(/MANUAL/.test(await p.inputValue("#rxTexto")),"desfazer");
  await p.click("#aceitarGerado");
  await p.evaluate(()=>{Object.defineProperty(navigator,"clipboard",{value:undefined,configurable:true});document.execCommand=()=>false;});
  await p.click("#copiarRx");const r=await p.locator("#copiarRx").innerText();
  ok(!/Copiado/i.test(r)&&/manual/i.test(r),r);
  ok(await p.evaluate(()=>$("rxTexto").selectionEnd===$("rxTexto").value.length),"seleção manual");
  ok(!/FRASES PADRÃO|GLASGOW 15|MURPHY|OTOSCOPIA: CONDUTOS AUDITIVOS EXTERNOS PÉRVIOS/.test(await p.inputValue("#rxTexto")),"exame não informado");
});

caso("ficha","revisão do rascunho e bloqueio após trocar o perfil",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Adrenalina — PCR","adu",70);await botao("+ Conduta").click();
  await ficha();await p.click("#casoAtual");await p.selectOption("#perfil","ped");await p.click("#aplicarPerfil");
  await p.fill("#anosCaso","8"); await p.fill("#peso","32");
  ok(await p.isDisabled("#copiarRx"),"perfil trocado sem invalidar");
  ok(/Pediatria/i.test(await p.locator("#registrosPlano").innerText()),"aviso ignorado");
  await p.locator("[data-acao=remover]").click();
  ok(!/ADRENALINA/.test(await p.inputValue("#rxTexto")),"não removeu");
  await p.fill("#f-ale","Nega alergia a dipirona?");
  ok(await p.locator(".alergias .caixa").isVisible(),"negação ambígua não pede confirmação");
  await p.fill("#f-ale","Dipirona");await p.fill("#f-cd","ORFENADRINA + DIPIRONA + CAFEÍNA");
  ok(await p.isDisabled("#copiarRx"),"associação manual");
});
caso("ficha","rascunhos de infusão por apresentação e texto não confirmado",async({p,ok})=>{
  const d=await p.evaluate(()=>{
    const erros=[];let n=0;
    for(const m0 of ADULTO) for(let k=0;k<(m0.aps?.length||1);k++) {
      apSel[chave(m0)]=k;const m=efetivo(m0);
      const conferir=()=>{if(linhasPS(m,70).some(l=>/__|\[\s*\d+\s*ML\]/.test(l)))erros.push(m.nome)};
      if (m.inf) for (const alvo of ["","0","-1","3,,4","1 1",String(m.inf.max+1)]) {
        infSel[chaveInf(m)]=alvo;n++;conferir();
      } else conferir();
    }
    return {n,erros};
  });
  ok(d.n>=132&&!d.erros.length,JSON.stringify(d));
});
caso("ficha","edita controle especial, muda a origem, descarta e desfaz",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Dipirona oral","ped",15,36);await botao("+ Receita").click();
  await abrir("Carbamazepina","ped");
  ok(await botao("+ Receita").isDisabled()&&/0,75 mL|1,25 mL/.test(await p.textContent("#det .medidaOral")),"confirmar graduação antes de prescrever");
  await p.locator("#det .medidaOral input").check();await botao("+ Receita").click();
  await abrir("Tobramicina colírio","ped");await botao("+ Receita").click();
  const extra=p.locator("#rxExtras textarea").first();
  ok(/Carbamazepina/.test(await extra.inputValue()),"parte de controle especial");
  await extra.fill("NOTA DE TESTE");
  await p.fill("#peso","4,5"); await ficha();await p.click("#modoPed");
  ok(await extra.inputValue()==="NOTA DE TESTE" && !await p.locator("#rxExtras button:enabled,#copiarConjunto:enabled").count(),"controle perdido");
  await p.click("#aceitarGerado"); ok(await p.isDisabled("#copiarRx"),"aceitou restrição");
  await p.click("#desfazerGerado");ok(await extra.inputValue()==="NOTA DE TESTE","perdeu versão");
  await p.evaluate(()=>limparPaciente());ok(!await p.locator("#rxExtras textarea").count()&&!await p.inputValue("#rxTexto"),"Novo manteve edição");
});
caso("ficha","confirmação expressa do exame e cópia manual da ficha",async({p,ok,ficha})=>{
  await ficha();const neuro=p.locator(".fcampo").filter({has:p.locator("#f-neuro")}).getByText("Normal",{exact:true});
  p.once("dialog",d=>d.dismiss());await neuro.click();ok(!await p.inputValue("#f-neuro"),"exame inventado");
  p.once("dialog",d=>d.accept());await neuro.click();ok(/GLASGOW/.test(await p.inputValue("#f-neuro")),"confirmação");
  await p.evaluate(()=>{Object.defineProperty(navigator,"clipboard",{value:{writeText:()=>Promise.reject(Error())}});document.execCommand=()=>false;});
  await p.click("#copiarRx");
  ok(/manual/i.test(await p.innerText("#copiarRx")),"não detectou a falha de cópia da ficha");
  ok(await p.evaluate(()=>{const t=$("rxTexto");return /GLASGOW/.test(t.value)&&t.selectionStart===0&&t.selectionEnd===t.value.length}),"seleção da ficha incompleta");
});
for(const w of [320,390,1366])caso("ficha","fim da ficha e texto para o prontuário sem convite externo em "+w,async({p,ok,ficha})=>{
  await ficha();await p.fill("#f-subj","Relato simulado");await p.fill("#f-cd","Conduta simulada");
  await p.click("#modoPed");await ficha();
  ok(!await p.locator("#lista .prompt").count()&&!/ChatGPT|Claude|copiar prompt|anotações muito soltas/i.test(await p.textContent("#lista")),"sugestão externa na ficha");
  ok(await p.evaluate(()=>typeof PROMPT_FICHA==="undefined"&&!document.querySelector("#lista textarea[readonly]")&&$("f-conc").closest(".card").nextElementSibling===null),"bloco residual após a conclusão");
  ok(await p.inputValue("#f-subj")==="Relato simulado"&&await p.inputValue("#f-cd")==="Conduta simulada","perdeu a edição");
  if(w<980)await p.click("#abrirRx");
  await p.evaluate(()=>{window.copiasTeste=[];Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>copiasTeste.push(t)}})});
  const texto=await p.inputValue("#rxTexto");await p.click("#copiarRx");
  ok(!/ChatGPT|Claude|copiar prompt/i.test(texto)&&/RELATO SIMULADO/.test(texto)&&/CONDUTA SIMULADA/.test(texto)&&await p.evaluate(t=>copiasTeste.length===1&&copiasTeste[0]===t,texto),"cópia da ficha divergente");
},w);

caso("ficha","edição de plano não mascara alvo, removidos não reaparecem",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Noradrenalina","adu",70);
  await p.fill("#det input.dose","0,1");await botao("+ Conduta").click();
  await p.fill("#peso","80");await ficha();
  ok(!/6,56 ML\/H/.test(await p.inputValue("#rxTexto")),"vazão antiga na saída");
  ok(/6,56 ML\/H/.test(await p.locator("#registrosPlano").innerText()),"referência crítica perdida");
  await p.fill("#f-cd","NORADRENALINA ajustada");ok(await p.isDisabled("#copiarRx"),"edição contornou revisão");
  await p.locator("#registrosPlano [data-acao=remover]").click();
  ok(!await p.inputValue("#f-cd"),"plano não esvaziado");
});
caso("ficha","restrições de preparo, princípio ativo e associação",async({p,ok,abrir,botao,ficha})=>{
  for (const med of ["Azul de metileno","Polimixina B","Sulfametoxazol + trimetoprima injetável"]) {
    await abrir(med,"adu",70);
    ok(!await botao("+ Conduta").count()||await botao("+ Conduta").isDisabled(),med);
    ok(!await p.evaluate(n=>linhasPS(efetivo(ADULTO.find(m=>m.nome===n),0),70,0).length,med),"bloqueio contornado "+med);
  }
  await abrir("Gentamicina","adu",70,480);
  const g=await p.locator("#det .pslinha").innerText();
  ok(/70 MG.*1,75 ML.*200 ML.*60 MIN.*CONVENCIONAL.*RENAL NORMAL/.test(g)&&!await botao("+ Conduta").isDisabled(),g);
  await ficha();await p.fill("#f-ale","Lidocaína");
  await p.click("#rotModo");await p.selectOption("#perfil","ped");
  await p.fill("#corrigirIdade","36");await p.fill("#corrigirPeso","15");await p.click("#aplicarPerfil");
  await abrir("Ceftriaxona — dose padrão","ped",15,36,2);
  ok(await botao("+ Conduta").isDisabled()&&await botao("+ Receita").isDisabled(),"diluente IM");
  await abrir("Ceftriaxona — dose padrão","ped",15,36,0);
  ok(!await botao("+ Conduta").isDisabled(),"cruzou lidocaína da outra via");
});

caso("busca","nome, indicação e abreviação inteiras nas duas abas",async({p,ok})=>{
  const erros=await p.evaluate(()=>{
    trocarModo("adu");selecionarPerfil("adu");$("peso").value="70";
    const nomes=ADULTO.filter(m=>temPS(m)).map(m=>[m.nome,m.nome]);
    const out=[];
    for(const [q,esperado] of nomes.concat([["alteplase TEP","Alteplase — TEP"],["paracetamol","Paracetamol"],["prednisolona","Prednisolona"],["HNF","Heparina não fracionada"],["CAD","Insulina regular — cetoacidose e estado hiperosmolar"]])){
      $("busca").value=q;recomecarLista();render();
      const a=document.querySelector("#rol .it .nm")?.textContent,b=buscarPS(q,70)[0]?.item;
      if(a!==esperado||b!==esperado)out.push([q,a,b]);
    }
    if(casaBusca("TEP","Alteplase — IAM com supra","","")||casaBusca("TEP","Alteplase — AVC isquêmico","",""))out.push("sigla no meio da palavra");
    return out;
  });
  ok(!erros.length,"busca divergente "+JSON.stringify(erros.slice(0,6)));
});
caso("busca","portas de entrada e escolha de contexto, sem inclusão automática",async({p,ok})=>{
  const saiu=await p.evaluate(()=>{
    trocarModo("adu");selecionarPerfil("adu");$("peso").value="70";const out=[];
    for(const t of ["AVCi","EAP","SRI","IOT","EHH","IAMCSST","choque","dor torácica","PCR","anafilaxia"]){
      $("busca").value=t;recomecarLista();render();
      const alvo=document.querySelector("#roteiro");
      if(!alvo||!alvo.querySelector("button")||(!/choque|dor/.test(t)&&!alvo.querySelector("a[href^='https:']")))out.push(t);
      if(/^(choque|dor torácica|SRI|IOT|EAP|EHH|AVCi|IAMCSST)$/.test(t)&&document.querySelector("#rol .it.on"))out.push(t+" abre sozinho");
      trocarModo("ficha");$("f-busca-med").value=t;resultadosPS();
      if(!document.querySelector("#f-res #roteiro"))out.push("Ficha "+t);
      trocarModo("adu");
    }
    return out.concat(itensConduta());
  });
  ok(!saiu.length,saiu.join(" | "));
});
caso("busca","revisão móvel em três ações e retorno ao cartão",async({p,ok,botao})=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","noradrenalina");
  await p.locator("#det input.dose").first().fill("0,1");
  const at=await p.evaluate(()=>{
    const alt=s=>document.querySelector(s)?.getBoundingClientRect().height;
    const fonte=s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
    return [alt("#det select"),fonte("#det .inf .ent .v"),fonte("#det .inf .big .v"),document.querySelector("#det .inf").textContent];
  });
  ok(at[0]>=44&&at[1]>at[2]&&/6,56 mL\/h/.test(at[3])&&/70 kg/.test(at[3]),"hierarquia "+at.slice(0,3));
  await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{window.copiado=t;}}}));
  await botao("+ Conduta").click();
  await p.locator("#det .revisarFicha:visible").first().click();
  ok(await p.locator("#painel.aberto #rxTexto").isVisible()&&await p.locator("#revisaoRapida").isVisible(),"revisão direta");
  ok(await p.locator("#revisaoRapida").getByText(/Noradrenalina/i).count(),"sem destaque");
  await p.click("#copiarRx"); ok(/6,56 ML\/H/i.test(await p.evaluate(()=>window.copiado)),"cópia");
  await p.click("#voltarConsulta"); ok(await p.inputValue("#busca")==="noradrenalina"&&await p.locator("#det input.dose").first().inputValue()==="0,1","perdeu busca");
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"rolagem lateral");
},320);
caso("busca","PCR exige perfil e só registra administração confirmada",async({p,ok,botao})=>{
  await p.click("#modoAdu"); await p.fill("#busca","pcr");await p.waitForSelector("#roteiro");
  ok(await p.locator("#roteiro select").count()||await p.locator("#roteiro button").filter({hasText:/perfil/i}).count(),"escolha de perfil ausente");
  ok(!await p.locator("#det .acoes2 button:enabled").filter({hasText:/Conduta/}).count(),"PCR sem perfil");
  await p.fill("#peso","70");await p.locator("#roteiro button").filter({hasText:/Adrenalina/}).first().click();
  ok(/0,1 mg\/mL/i.test(await p.locator("#det").textContent()),"concentração final");
  await botao("+ Conduta").click();ok(await p.evaluate(()=>!ficha.eventos.length),"evento presumido");
  await p.locator("#roteiro button").filter({hasText:/realização/}).first().click();
  await p.fill("#horaAcao","21:30");await p.click("#confirmarAcao");
  ok(/21:30/.test(await p.locator("#roteiro").textContent()),"não mostra o último evento");
  ok(await p.evaluate(()=>ficha.eventos.length===1&&!ficha.cd),"registro inconsistente");
});

caso("busca","anafilaxia IM separada da PCR e reavaliação com horário",async({p,ok,botao})=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","anafilaxia");
  await p.waitForSelector("#roteiro");ok(!(await p.locator("#roteiro").getByText(/Adrenalina — PCR/).count()),"ação PCR no contexto IM");
  await p.locator("#roteiro button").filter({hasText:/Adrenalina/}).click();await botao("+ Conduta").click();
  await p.locator("#roteiro").getByRole("button",{name:"Reavaliar"}).click();await p.fill("#horaReavaliacao","22:50");await p.click("#salvarReavaliacao");
  ok(await p.locator("#reavaliar").isVisible(),"registrou reavaliação vazia");
  await p.fill("#rev-resposta","Melhora referida");await p.fill("#rev-pa","124/82");await p.click("#salvarReavaliacao");
  const a=await p.evaluate(()=>[textoFicha(),ficha.eventos.length]);
  ok(a[0].includes("22:50")&&a[0].includes("124/82")&&/Melhora referida/i.test(a[0])&&a[1]===0,"registrou administração ou perdeu dados");
  await p.fill("#busca","sri");await p.waitForSelector("#roteiro .passo:nth-of-type(4)");
  ok(await p.locator("#roteiro .passo").count()===4,"etapas da intubação");
  await p.locator("#roteiro .passo").nth(1).getByRole("button",{name:"Etomidato"}).click();
  ok(await p.evaluate(()=>itensConduta().length===1)&&await p.locator("#det h3").evaluate(h=>h.firstChild.textContent==="Etomidato"),"inclusão em lote ou cartão errado");
},390);

caso("recursos","conferência inversa em todos os preparos e unidades",async({p,ok})=>{
  const x=await p.evaluate(()=>{
    const problemas=[];let n=0;
    for(const [arr,ped] of [[ADULTO,false],[MEDS,true]])for(const m0 of arr){
      for(let j=0;j<(m0.aps||[{}]).length;j++) {
        const m=efetivo(m0,j);if(!m.inf&&!m.psInf)continue;
        n++;
        for(const w of ped?[3.5,10,10.1,15,32,50]:[30,70,100,210]) {
          const f=infusaoDoCartao(m,w,84),mult=(f.un.includes("/kg")?w:1)*(f.un.endsWith("/min")?60:1);
          for(const v of [0.01,0.25,1,13.1,100]) {
            const d=doseDaBomba(f,v,w);
            if(!Number.isFinite(d)||Math.abs(d-v*f.sol/mult)>1e-9||Math.abs(vazao(f,d,w)-v)>1e-8)problemas.push([m.nome,v,w]);
          }
          if(doseDaBomba(f,-1,w)!=null||doseDaBomba(f,0,w)!=null||doseDaBomba(f,Infinity,w)!=null||f.un.includes("/kg")&&doseDaBomba(f,7,null)!=null)problemas.push([m.nome,"entrada inválida"]);
        }
      }
    }
    return [n,problemas];
  });
  ok(x[0]===32&&!x[1].length,JSON.stringify(x).slice(0,250));
});
caso("recursos","conferir rótulo, dose real, passo e autonomia sem iniciar prescrição",async({p,ok,abrir})=>{
  await abrir("Noradrenalina","adu",70);
  await p.fill("#det input.dose","0,2");await p.locator("#conferirBomba summary").click();
  await p.fill("#vazaoBomba","13,1");await p.fill("#volumeBomba","131");
  const txt=()=>p.locator("#resultadoBomba").textContent();
  ok(!/0,200/.test(await txt()),"calculou sem conferir");
  await p.check("#confirmaRotulo");
  ok(/0,200 mcg\/kg\/min/.test(await txt())&&/13,1 × 64/.test(await txt())&&/70 × 60/.test(await txt()),"cálculo sem fórmula");
  ok(/10 h/.test(await txt())&&/alvo/i.test(await txt()),"autonomia ou comparação");
  await p.selectOption("#passoBomba","1");ok(!/0,200 mcg/.test(await txt())&&/passo|resolução/i.test(await txt()),"resolução ignorada");
  await p.selectOption("#passoBomba","0.1");await p.locator('#det select[aria-label^="Apresentação"]').selectOption("1");
  ok(!await p.isChecked("#confirmaRotulo")&&/alter|mud/i.test(await p.locator("#conferirBomba").textContent()),"trocou sem reconfirmar");
  await p.fill("#vazaoBomba","13,1");await p.check("#confirmaRotulo");
  ok(/0,399 mcg\/kg\/min/.test(await txt()),"segundo rótulo");
  for(const v of ["","0","1 3","13,,1","-1","1e2","1.000"]) {
    await p.fill("#vazaoBomba",v);ok(!await p.locator("#resultadoBomba output").count(),"aceitou "+v);
  }
  ok(await p.evaluate(()=>!itensConduta().length),"prescrição automática");
  await p.evaluate(()=>limparPaciente());
  ok(await p.evaluate(()=>!bombaAtual),"bomba do caso antigo");
},390);
caso("recursos","pediatria exige nova confirmação se a concentração mudar com o peso",async({p,ok,abrir})=>{
  await abrir("Fentanil — infusão contínua","ped",10,24);await p.locator("#conferirBomba summary").click();
  await p.fill("#vazaoBomba","0,5");await p.check("#confirmaRotulo");
  ok(/0,500 mcg\/kg\/h/.test(await p.locator("#resultadoBomba").textContent()),"conversão por hora");
  await p.fill("#peso","10,1");
  ok(!await p.isChecked("#confirmaRotulo")&&!await p.locator("#resultadoBomba output").count(),"recuperou confirmação antiga");
  ok(/50 mcg\/mL/.test(await p.locator("#conferirBomba").textContent()),"nova concentração");
},320);

caso("recursos","reavaliação, transferência e exames sem declarar ações planejadas",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Adrenalina — anafilaxia","adu",70);await botao("+ Conduta").click();await ficha();
  await p.click("#novaReavaliacao");await p.fill("#horaReavaliacao","19:50");await p.fill("#rev-resposta","Melhora parcial");await p.fill("#rev-suporte","Oxigênio");await p.fill("#rev-sat","92");await p.click("#salvarReavaliacao");
  await p.click("#novaReavaliacao");await p.fill("#horaReavaliacao","20:05");await p.fill("#rev-sat","96");await p.fill("#rev-pendencias","Rever imagem");await p.click("#salvarReavaliacao");
  ok(await p.locator("#serieRevisoes .registro").count()===2,"histórico perdido");
  await p.locator("#serieRevisoes .registro").last().getByText("Corrigir").click();await p.fill("#rev-sat","97");await p.click("#salvarReavaliacao");
  ok(!/96%/.test(await p.inputValue("#rxTexto"))&&/97/.test(await p.inputValue("#rxTexto")),"duplicou correção");
  await p.click("#abrirTransferencia");
  await p.fill("#tr-motivo","Avaliação especializada");await p.fill("#tr-recurso","Leito monitorizado");
  const resumo=async()=>p.inputValue("#resumoTransferencia");
  ok(!/adrenalina|aceite|aceita|contato|administra/i.test(await resumo()),"inventou contato ou medicação");
  for(const [k,x] of ["indisponivel","solicitado","aguardando"].entries()){
    if(k)await p.click("#novoExame");
    await p.fill("#exame-"+k,"Exame "+(k+1));
    ok(await p.isDisabled("#copiarTransferencia"),"exame sem situação");
    await p.selectOption("#situacao-"+k,x);
  }
  const r=await resumo();
  for (const palavra of ["não disponível","solicitado","aguardando resultado","19:50","20:05","Melhora parcial","Oxigênio","97","Leito monitorizado"])ok(r.toLowerCase().includes(palavra.toLowerCase()),"faltou "+palavra);
  ok(!await p.isDisabled("#copiarTransferencia"),"cópia bloqueada");
  await p.click("#fecharTransferencia");await p.locator("#registrosPlano [data-acao=realizado]").click();await p.fill("#horaAcao","19:48");await p.click("#confirmarAcao");
  await p.click("#abrirTransferencia");ok(/19:48.*ADRENALINA/i.test(await resumo()),"administração omitida");
  await p.click("#fecharTransferencia");await p.evaluate(()=>limparPaciente());await p.click("#abrirTransferencia");
  ok(!/Exame 1|adrenalina|19:50|Leito/i.test(await resumo()),"dados residuais");
},390);
caso("busca","ao sair de Adulto, a busca de escala não apaga o horário que vai para a Ficha",async({p,ok})=>{
  await p.click("#modoAdu");await p.fill("#idade","45");await p.click("#modoEsc");
  await p.evaluate(()=>{
    $("busca").value="qsofa";$("busca").dispatchEvent(new Event("input",{bubbles:true}));
    document.querySelector('#rol .it[data-id="qsofa"]').click();
    $("escNenhum").click();$("horaMedida").value="12:00";$("horaMedida").dispatchEvent(new Event("input",{bubbles:true}));
  });
  await p.waitForTimeout(250);
  ok(await p.inputValue("#horaMedida")==="12:00","a busca apagou o horário já informado");
  await p.click("#escFicha");ok(await p.evaluate(()=>ficha.esc.includes("12:00")),"horário não registrado na Ficha");
});
caso("recursos","diferenciar medida seriada de correção de uma escala",async({p,ok,ficha})=>{
  await p.click("#modoEsc");await p.fill("#busca","qsofa");await p.waitForSelector('#rol .it[data-id="qsofa"]');await p.locator('#rol .it[data-id="qsofa"]').click();
  await p.click("#escNenhum");await p.fill("#horaMedida","12:00");await p.click("#escFicha");
  await p.locator("#det label.ck").first().click();await p.click("#escRestantes");await p.click("#escFicha");
  ok(await p.locator("#decisaoEscala").isVisible(),"substituiu a anterior");
  await p.fill("#horaEscala","12:20");await p.click("#novaMedida");
  const linhas=async()=>p.evaluate(()=>ficha.esc.split("\n"));
  let a=await linhas();ok(a.length===2&&a[0].includes("12:00")&&a[1].includes("12:20"),"perdeu medida");
  await p.locator("#det label.ck").nth(1).click();await p.click("#escRestantes");await p.click("#escFicha");await p.click("#corrigirMedida");
  let b=await linhas();ok(b.length===2&&a[0]===b[0]&&a[1]!==b[1]&&b[1].includes("12:20"),"correção errada");
  await ficha();await p.fill("#f-esc",b[0]+"\nRelato revisto");
  await p.click("#modoEsc");await p.click("#escFicha");
  ok(await p.isDisabled("#corrigirMedida"),"pode sobrescrever edição");
});

caso("recursos","frascos apenas após conferir reconstituição e estabilidade",async({p,ok,abrir,botao})=>{
  await abrir("Amoxicilina — dose padrão","ped",15,36);
  await p.locator("#frascos summary").click();await p.fill("#volumeUtil","60");
  const resultado=()=>p.locator("#totalFrascos").innerText();
  ok(!/2 frascos/.test(await resultado())&&/105 mL/.test(await resultado()),"calculou antes de confirmar");
  await p.check("#frascoConferido");ok(!/2 frascos/.test(await resultado()),"ignorou estabilidade");
  await p.check("#frascoEstavel");ok(/2 frascos/.test(await resultado())&&/5 mL × 3 × 7/.test(await resultado()),"quantidade");
  await p.click("#aplicarFrascos");
  ok(/2 frascos de 60 mL/i.test(await p.innerText("#det .apresentacaoRx")),"faltou na prévia");
  await botao("+ Receita").click();ok(/2 FRASCOS DE 60 ML/i.test(await p.inputValue("#rxTexto")),"não chegou à receita");
  await p.locator("#det .opcoesDuracao input").nth(1).check();
  ok(!/2 FRASCOS/i.test(await p.inputValue("#rxTexto")),"manteve a confirmação após trocar duração");
  if(!await p.locator("#frascos").evaluate(x=>x.open))await p.locator("#frascos summary").click();
  await p.fill("#volumeUtil","0");await p.check("#frascoConferido");await p.check("#frascoEstavel");
  ok(await p.isDisabled("#aplicarFrascos"),"aceitou volume inválido");
  p.once("dialog",d=>d.accept());
  await p.selectOption('#det [aria-label^="Apresentação"]',"3");
  ok(await p.inputValue('#det [aria-label^="Apresentação"]')==="3","troca não confirmada");
  ok(!await p.locator("#frascos").count(),"calculou frascos para cápsula");
},390);

caso("recursos","ClCr vinculada no limiar, coleta, peso e mudanças de contexto",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Enoxaparina","adu",72,960);await p.selectOption("#enoxIndicacao","tev");
  await p.click("#calcularClCr");
  const campo=id=>p.locator('#det input[data-id="'+id+'"]');
  for(const [id,v] of Object.entries({idade:"80",peso:"72",cr:"2,001"}))await campo(id).fill(v);
  await p.getByRole("button",{name:"Masculino",exact:true}).click();await p.click("#voltarEnox");
  ok(await botao("+ Conduta").isDisabled(),"aplicou sem confirmar");
  await p.locator("#ponteRenal summary").click();
  ok(/29,985|< 30/.test(await p.locator("#ponteRenal").textContent()),"usou total arredondado");
  await p.check("#conferirClCr");ok(await p.isDisabled("#usarClCr"),"faltou coleta");
  const coleta=await p.evaluate(()=>{const x=new Date(Date.now()-3600000);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16);});
  await p.fill("#coletaClCr",coleta);await p.selectOption("#contextoRenal","instavel");
  ok(await p.isDisabled("#usarClCr"),"uso com função instável");
  await p.selectOption("#contextoRenal","estavel");await p.check("#conferirClCr");await p.click("#usarClCr");
  ok(await p.inputValue("#enoxRim")==="ir"&&/1 VEZ AO DIA/.test(await p.locator("#det .pslinha").textContent()),"não aplicou faixa 15–29");
  await botao("+ Conduta").click();await ficha();ok(/COCKCROFT/i.test(await p.inputValue("#rxTexto")),"sem método");
  await p.click("#modoEsc");await campo("cr").fill("1,4");await ficha();
  ok(await p.isDisabled("#copiarRx")&&!/72 MG SC/.test(await p.inputValue("#rxTexto")),"creatinina antiga continua ativa");
  await abrir("Enoxaparina","adu",73,960);
  ok(await botao("+ Conduta").isDisabled()&&/diverg|difer/i.test(await p.locator("#ponteRenal").textContent()),"aceitou peso diferente");
  await p.evaluate(()=>limparPaciente());
  ok(await p.evaluate(()=>!origemRenal&&!Object.keys(enoxOp).length),"vínculo persiste após novo");
});

caso("recursos","farmácia por apresentação e unidade, sem guardar o caso",async({p,ok,abrir})=>{
  await abrir("Noradrenalina","adu",71.25,456,1);
  await p.click("#vincularFarmacia");await p.fill("#unidadeFarmacia","PS Simulado");
  const d=await p.evaluate(()=>new Date(Date.now()-86400000).toISOString().slice(0,10));
  await p.fill("#dataFarmacia",d);ok(await p.isDisabled("#salvarFarmacia"),"registro sem conferência");
  await p.check("#farmaciaConferida");await p.check("#lembrarFarmacia");await p.click("#salvarFarmacia");
  ok(/PS Simulado/.test(await p.locator("#marcaFarmacia").innerText()),"unidade ausente");
  await p.locator('#det select[aria-label^="Apresentação"]').selectOption("0");
  ok(!/PS Simulado/.test(await p.locator("#marcaFarmacia").innerText()),"registro valeu para outra concentração");
  await abrir("Paracetamol","adu",71.25,456);await p.locator("#det .fixa").click();
  await p.check("#somenteConferidos");await p.fill("#busca","Adrenalina");await p.waitForTimeout(250);
  ok(!await p.locator("#rol .it").filter({hasText:/Adrenalina — PCR/}).count(),"sem cadastro exibido");
  await p.fill("#busca","");await p.waitForSelector(".casa");ok(await p.locator(".casa .cel").filter({hasText:"Paracetamol"}).count(),"ocultou favorito");
  await p.fill("#busca","noradrenalina");await p.waitForSelector("#rol .it");await p.locator("#det .abrirConferida").first().click();
  ok(await p.inputValue('#det select[aria-label^="Apresentação"]')==="1","abriu outra apresentação");
  await p.evaluate(()=>limparPaciente());
  ok(await p.evaluate(()=>!!document.querySelector("#somenteConferidos")&&!/71[.,]25|456/.test(JSON.stringify(localStorage))),"estado clínico persistiu");
  await p.reload();ok(await p.locator("#somenteConferidos").count()&&!(await p.inputValue("#peso")),"preferência ou paciente errado");
});

caso("integracao","alergia exige contexto e não sugere antibiótico como primeira ação",async({p,ok,ficha})=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","alergia");await p.waitForTimeout(245);
  ok(await p.locator("#roteiro").count()&&!await p.locator("#rol .it.on").count()&&!await p.locator("#rol .it").filter({hasText:/Levofloxacino|Clindamicina/}).count(),"antibiótico em alergia");
  await ficha();await p.fill("#f-busca-med","alergia");
  await p.locator("#f-res").getByRole("button",{name:/Registrar alergia/}).click();
  ok(await p.evaluate(()=>document.activeElement.id==="alergiaEstado"&&itensConduta().length===0),"não chegou à alergia");
});
caso("integracao","rede, cópia offline limpa e versão da página",async({p,ok})=>{
  const fs=require("node:fs"),fonte=fs.readFileSync(path.resolve(__dirname,"../index.html"));
  const req=[],http=require("node:http");
  const servidor=http.createServer((pedido,resposta)=>{
    if(pedido.url==="/icone-180.png") {
      resposta.setHeader("Content-Type","image/png");resposta.end(fs.readFileSync(path.resolve(__dirname,"../icone-180.png")));return;
    }
    resposta.setHeader("Content-Type","text/html; charset=utf-8");resposta.end(fonte);
  });
  await new Promise((ok,falha)=>servidor.on("error",falha).listen(0,"127.0.0.1",ok));
  const origem="http://127.0.0.1:"+servidor.address().port;
  try {
  p.on("request",r=>req.push(r.url()));
  await p.goto(origem+"/");await p.fill("#peso","19,27");await p.click("#modoFicha");await p.fill("#f-subj","FICTICIO-EXCLUSIVO-DESSE-CASO");
  ok(req.every(u=>u===origem+"/"||u===origem+"/icone-180.png"),"comunicações inesperadas "+req.join(" | "));
  ok(await p.locator("#baixarOffline").count(),"sem opção offline");
  const versao=await p.locator('meta[name="version"]').getAttribute("content");
  ok(versao&&(await p.innerText("footer")).includes(versao)&&(await p.textContent("#avisoOffline")).includes(versao),"versão divergente na consulta offline");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#baixarOffline")]);
  ok(dl.suggestedFilename().includes(versao),"nome do download não indica a versão");
  const file=await dl.path(),bytes=fs.readFileSync(file);
  ok(fonte.equals(bytes)&&!bytes.includes("FICTICIO-EXCLUSIVO"),"arquivo com estado do médico ou diferente da fonte");
  const os=require("node:os"),dir=fs.mkdtempSync(path.join(os.tmpdir(),"dose-teste-"));
  try {
    const local=path.join(dir,"download.html");fs.copyFileSync(file,local);
    // Algumas versões do WebKit do Playwright bloqueiam até file: em modo offline.
    // Interceptar HTTP e HTTPS desde a abertura e desligar a rede no cálculo.
    const tentativas=[];
    await p.route(/^https?:/,r=>{tentativas.push(r.request().url());return r.abort();});
    if(!process.env.WEBKIT)await p.context().setOffline(true);
    await p.goto(pathToFileURL(local).href);await p.context().setOffline(true);
    await p.click("#modoFicha");
    ok(await p.locator("#avisoOffline").isVisible()&&/versão|revisão/i.test(await p.locator("#avisoOffline").textContent()),"sem data de referência");
    ok(!await p.inputValue("#f-subj")&&!await p.inputValue("#peso"),"dados do paciente no arquivo offline");
    await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","noradrenalina");await p.locator("#det input.dose").fill("0,1");
    ok(/6,56 mL\/h/.test(await p.locator("#det .contextoAlvo").evaluate(x=>x.parentNode.textContent)),"cálculo offline falhou");
    ok(!tentativas.length,"tentou acessar "+tentativas.join(" | "));
  } finally {await p.context().setOffline(false);fs.rmSync(dir,{recursive:true,force:true});}
  } finally {servidor.close();servidor.closeAllConnections?.();}
});
caso("integracao","Novo apaga atendimento inclusive após voltar",async({p,ok,botao})=>{
  await p.click("#modoAdu");await p.fill("#peso","72");await p.fill("#busca","noradrenalina");
  await p.locator("#det input.dose").fill("0,1");await botao("+ Conduta").click();
  await p.locator("#det .revisarFicha").click();await p.click("#editarCampos");await p.fill("#f-subj","DADO-NAO-PERSISTIR");
  await p.click("#abrirTransferencia");await p.fill("#tr-motivo","CASO-SEM-NOME");await p.click("#fecharTransferencia");
  await p.click("#novoM");await p.click("#novoPed");await p.goBack();await p.waitForTimeout(120);
  const a=await p.evaluate(()=>[textoFicha(),$("peso").value,perfilAtivo!=="ped",retornoConsulta,bombaAtual,origemRenal,transferenciaPreenchida(),itensConduta().length,contaSel(),$("rxTexto").value]);
  ok(!a.some(Boolean),"Novo restaurou atendimento "+JSON.stringify(a));
  ok(!/DADO-NAO|CASO-SEM|noradrenalina/i.test(await p.evaluate(()=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join("|"))),"dados em URL ou armazenamento");
},390);

caso("integracao","preparos com limitação e referências próximas da dose",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Fenitoína","adu",70,840);
  ok(!await p.locator("#det .dose-cx").count()&&await botao("+ Conduta").isDisabled()&&/bula|suspensa/i.test(await p.locator("#det .acoes2").innerText()),"ataque com divergência foi liberado");
  await ficha();await p.fill("#f-busca-med","fenitoína");
  ok(!await p.locator("#f-res button").filter({hasText:/FENITOÍNA 1\.400 MG/}).count(),"linha contornou restrição");
  await abrir("Difenidramina injetável","adu",70,840);
  const v=await p.evaluate(()=>linhasPS(ADULTO.find(m=>m.nome==="Difenidramina injetável"),70));
  ok(v.filter(t=>/EV/.test(t)).every(t=>/2 MIN/.test(t)&&/25 MG\/MIN/.test(t))&&v.some(t=>/\bIM PROFUNDA$/.test(t)&&!/\bMIN\b/.test(t)),"velocidade ou via");
  await abrir("Cefotaxima","ped",15,36);
  ok(await p.locator('#det a[href*="dailymed"]').count()>0,"sem fonte da diluição");
  ok(await p.locator("#det .referenciaDados").count()>0,"sem distinção de campos");
});

caso("revisao","peso informado depois da linha fixa de cartão misto",async({p,ok,abrir,botao,ficha})=>{
  for(const nome of ["Alteplase — TEP","Alteplase — IAM com supra","Clorpromazina injetável","Hidratação oral na dengue (grupos A e B)"]){
    await p.evaluate(()=>limparPaciente());await abrir(nome,"adu",undefined,480);
    if(nome.startsWith("Alteplase")){
      ok(await botao("+ Conduta").isDisabled(),"linha sem peso "+nome);
      await p.fill("#peso","70");
      ok(!await botao("+ Conduta").isDisabled(),"linha sem ativar após peso "+nome);
      await botao("+ Conduta").click();await ficha();
      const antiga=await p.inputValue("#f-cd");
      ok(antiga.length>0,"sem linha na ficha "+nome);
      await p.fill("#peso","");
      ok(await p.isDisabled("#copiarRx")&&!(await p.inputValue("#rxTexto")).includes(antiga),"peso retirado manteve linha "+nome);
      await p.locator("[data-acao=remover]").click();
      ok(!await p.inputValue("#f-cd"),"item preso "+nome);
      continue;
    }
    await botao("+ Conduta").click();await ficha();
    const linha=await p.inputValue("#f-cd");
    ok(!!linha&&!(await p.isDisabled("#copiarRx")),"sem linha fixa "+nome);
    await p.fill("#peso","70");
    ok(await p.evaluate(()=>pendenciasPlano().length===0),"linha fixa com erro após pesar "+nome);
    ok((await p.inputValue("#rxTexto")).includes(linha),nome+" desapareceu");
    await p.locator("[data-acao=remover]").click();
    ok(!await p.inputValue("#f-cd"),"item preso "+nome);
  }
});

caso("revisao","desfazer na conduta mantém vínculo com peso e dose",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Noradrenalina","adu",70);await p.fill("#det .dose","0,1");await botao("+ Conduta").click();await ficha();
  await p.fill("#peso","80");const cd=p.locator("#f-cd"), velha=await cd.inputValue();
  ok(await p.isDisabled("#copiarRx"),"peso novo sem trava");
  await cd.focus();await cd.selectText();await p.keyboard.press("Backspace");
  await p.keyboard.press("ControlOrMeta+z");
  ok((await cd.inputValue())===velha,"atalho de desfazer não executado");
  ok(await p.isDisabled("#copiarRx")&&!/6,56 ML\/H/.test(await p.inputValue("#rxTexto")),"vazão obsoleta restaurada");
  await cd.fill("");await cd.fill("ECG\n1. "+velha);
  ok(await p.isDisabled("#copiarRx")&&await p.locator("[data-acao=remover]").count()===1,"colagem perdeu vínculo");
  await p.locator("[data-acao=remover]").click();ok((await cd.inputValue())==="ECG","perdeu texto livre");
  await p.fill("#rxTexto","CONDUTA PLANEJADA:\n1. ECG\n2. "+velha);
  ok(await p.isDisabled("#copiarRx"),"prévia reinseriu linha inválida");
});

caso("revisao","cada solução da busca guarda seu próprio alvo",async({p,ok,abrir,ficha})=>{
  await abrir("Noradrenalina","adu",70,null,1);await p.fill("#det .dose","0,3");
  await p.selectOption('#det [aria-label^="Apresentação"]',"0");await p.fill("#det .dose","0,1");
  await ficha();await p.fill("#f-busca-med","noradrenalina");
  await p.locator("#f-res button").filter({hasText:"0,3 MCG/KG/MIN"}).first().click();
  ok(await p.evaluate(()=>ficha.planos[0].alvo===0.3&&ficha.planos[0].conc===128),"alvo de outra concentração");
  ok(!await p.isDisabled("#copiarRx")&&/0,3 MCG\/KG\/MIN/.test(await p.inputValue("#rxTexto")),"esquema coerente travado");
});

caso("revisao","texto só na prévia pede confirmação antes de limpar",async({p,ok,ficha})=>{
  await ficha();await p.fill("#rxTexto","NOTA MANUAL SEM OUTROS CAMPOS");
  p.on("dialog",d=>d.dismiss());await p.click("#novoPac");await p.getByRole("button",{name:"Cancelar",exact:true}).click();
  ok((await p.inputValue("#rxTexto")).includes("NOTA MANUAL"),"Novo apagou rascunho sem perguntar");
  await p.click("#limparRx");ok((await p.inputValue("#rxTexto")).includes("NOTA MANUAL"),"Limpar apagou rascunho sem perguntar");
});


caso("revisao2","recuperação, duplicação e mudança de perfil de linhas do plano",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Noradrenalina","adu",70);await p.fill("#det .dose","0,1");await botao("+ Conduta").click();await ficha();
  const original=await p.inputValue("#f-cd");
  await p.fill("#f-cd",original+"\nECG\n"+original);
  ok(await p.isDisabled("#copiarRx"),"cópia duplicada");
  await p.locator("[data-acao=remover]").first().click();
  ok((await p.inputValue("#f-cd"))==="ECG","retirada deixou duplicata órfã");
  await p.fill("#f-cd","ECG\n"+original);
  await p.locator("#casoAtual").click();await p.selectOption("#perfil","ped");await p.click("#aplicarPerfil");
  ok(await p.isDisabled("#copiarRx")&&!/ML\/H/.test(await p.inputValue("#rxTexto")),"ficou dose adulta restaurada");
  await p.evaluate(()=>limparPaciente());
  ok(!await p.inputValue("#f-cd")&&!await p.inputValue("#rxTexto"),"Novo conservou a linha");
});

caso("revisao2","Tópicos conferem idade antes e depois da seleção",async({p,ok})=>{
  await p.fill("#peso","4,5");await p.selectOption("#idadeUn","m");await p.fill("#idade","1");
  await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  for(const nome of ["Permetrina 5%","Permetrina 1%","Neomicina + bacitracina","Sulfadiazina de prata"]){
    const b=p.locator("#det li").filter({hasText:nome}).locator("button").first();
    ok(await b.isDisabled(),nome+" com 1 mês");
    await p.fill("#idade","");ok(await b.isDisabled(),nome+" sem idade");
    await p.fill("#idade","30");ok(!await b.isDisabled(),"acima do limite "+nome);
    await b.click();ok(!await p.isDisabled("#copiarRx"),nome+" elegível");
    await p.fill("#idade","1");
    ok(await p.isDisabled("#copiarRx")&&!/Aplicar/.test(await p.inputValue("#rxTexto")),nome+" sem revalidação");
    await p.getByRole("button",{name:"Voltar ao cartão",exact:true}).click();
    ok(await b.isVisible(),"sem caminho para retirar "+nome);await b.click();
  }
});

caso("revisao2","Zinco distingue o limite da indicação",async({p,ok,abrir,botao})=>{
  await abrir("Zinco","ped",20,72);
  ok(await botao("+ Receita").isDisabled()&&/indica[çc][aã]o/i.test(await p.locator("#det .acoes2").innerText()),"fora da indicação");
  await p.fill("#idade","59");await botao("+ Receita").click();
  ok(!await p.isDisabled("#copiarRx"),"antes dos 5 anos");
  await p.fill("#idade","60");
  ok(await p.isDisabled("#copiarRx")&&!/Dar \d/i.test(await p.inputValue("#rxTexto")),"limite de 60 meses");
});

caso("revisao2","troca de aba e Novo apagam títulos e partes antigas",async({p,ok,abrir,botao,ficha})=>{
  for(const modo of ["ficha","esc"]){
    await abrir("Dipirona oral","ped",20,72);await botao("+ Receita").click();
    await abrir("Carbamazepina","ped");
  ok(await botao("+ Receita").isDisabled()&&/0,75 mL|1,25 mL/.test(await p.textContent("#det .medidaOral")),"confirmar graduação antes de prescrever");
  await p.locator("#det .medidaOral input").check();await botao("+ Receita").click();
    ok(/Controle especial/.test(await p.textContent("#rxTit0"))&&/Dipirona[\s\S]*Carbamazepina/.test(await p.inputValue("#rxTexto"))&&!await p.locator("#rxExtras textarea").count(),"itens compatíveis em receita única");
    await abrir("Tobramicina colírio","ped");await botao("+ Receita").click();
    ok(/2 partes.*antimicrobiano/i.test(await p.textContent("#rxPartes"))&&/Carbamazepina/.test(await p.inputValue("#rxExtras textarea")),"sem aviso inicial");
    if(modo==="ficha"){
      await ficha();ok(!(await p.textContent("#rxPartes")),"aviso da receita na ficha");
    } else await p.click("#modoEsc");
    await p.click("#novoPac");await p.click("#novoPed");
    const texto=await p.evaluate(()=>["rxPartes","rxTit0","rxInfo","copiarRx","rxExtras","revisaoRapida"].map(id=>$(id).textContent).join(" "));
    ok(!/controle especial|2 partes|20 kg|carbamazepina/i.test(texto),"resíduos após Novo "+modo);
  }
});

caso("revisao2","ClCr nas duas saídas usa o mesmo lado do limiar",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Enoxaparina","adu",72,960);await p.selectOption("#enoxIndicacao","tev");await p.click("#calcularClCr");
  for(const [id,v] of Object.entries({idade:"80",peso:"72",cr:"2,001"}))await p.fill('#det input[data-id="'+id+'"]',v);
  await p.getByRole("button",{name:"Masculino",exact:true}).click();
  ok(/29,985/.test(await p.innerText("#escRes .tot"))&&/29,985/.test(await p.innerText("#escLinha")),"resultado arredondado para 30");
  await p.click("#escFicha");await p.click("#voltarEnox");await p.locator("#ponteRenal summary").click();
  const data=await p.evaluate(()=>{const x=new Date(Date.now()-600000);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16);});
  await p.fill("#coletaClCr",data);await p.selectOption("#contextoRenal","estavel");await p.check("#conferirClCr");await p.click("#usarClCr");
  await botao("+ Conduta").click();await ficha();
  const t=await p.inputValue("#rxTexto");
  ok((t.match(/29,985/g)||[]).length===2&&!/GAULT\) 30 ML/i.test(t),"ClCr divergente "+t);
});

caso("revisao2","fases explícitas do esquema coexistem, alternativas são revistas",async({p,ok,abrir,botao,ficha})=>{
  for (const [nome,indices] of [["Alteplase — IAM com supra",[0,1,2]],["Alteplase — TEP",[0,1]],["Alteplase — AVC isquêmico",[0,1]],["Acetilcisteína IV — paracetamol",[0,1,2]],["Sulfato de magnésio",[1,2]],["Vancomicina",[0,1]]]) {
    await p.evaluate(()=>limparPaciente());await abrir(nome,"adu",70,660);
    for(const k of indices){
      await escolherLinha(p,k);await botao(/Conduta|Adicionado/i).click();
      ok(!await p.locator("#compararPlano").count(),"substituiu fase de "+nome);
    }
    await ficha();
    ok(await p.evaluate(n=>itensConduta().length===n&&ficha.planos.length===n&&!ficha.eventos.length,indices.length),"faltou fase em "+nome);
    ok(!await p.isDisabled("#copiarRx"),"bloqueou fases "+nome);
  }
  await p.evaluate(()=>limparPaciente());await abrir("Dipirona injetável","adu",70);
  await botao("+ Conduta").click();await escolherLinha(p,1);await botao(/Conduta|Adicionado/i).click();
  ok(await p.locator("#compararPlano").isVisible(),"alternativas duplicaram");
});

caso("revisao2","um único arredondamento para frascos fracionários",async({p,ok,abrir,botao})=>{
  await abrir("Amoxicilina — dose padrão","ped",7.5,9);
  await p.locator("#frascos summary").click();await p.fill("#volumeUtil","52,5");
  await p.check("#frascoConferido");await p.check("#frascoEstavel");
  ok(/52,5 mL no total/.test(await p.innerText("#totalFrascos"))&&/1 frasco de/.test(await p.innerText("#totalFrascos")),"total exato");
  await p.fill("#volumeUtil","52,49");
  ok(/2 frascos de/.test(await p.innerText("#totalFrascos")),"volume insuficiente");
  await p.fill("#volumeUtil","52,5");await p.click("#aplicarFrascos");await botao("+ Receita").click();
  ok(/52,5 mL no total · 1 frasco de 52,5/.test(await p.inputValue("#rxTexto")),"total divergente na receita");
});

caso("fases","não mistura indicações nem apresenta etapas como já realizadas",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Alteplase — IAM com supra","adu",70,600);await botao("+ Conduta").click();
  await escolherLinha(p,1);await botao(/Conduta|Adicionado/i).click();
  ok(!await p.locator("#compararPlano").count(),"fase ativa substituída");
  await ficha();
  const t=await p.inputValue("#rxTexto");
  ok(/IAM COM SUPRA.*1\/3/i.test(t)&&/2\/3/i.test(t)&&!/confirmada/i.test(t),"etapas sem contexto de indicação "+t);
  await abrir("Alteplase — TEP","adu",70,600);await botao("+ Conduta").click();
  ok(!await p.evaluate(()=>ficha.planos.some(o=>o.rot.endsWith("TEP"))),"misturou indicações");
  ok(await p.locator("dialog").isVisible()&&/indicaç|esquema|plano/i.test(await p.locator("dialog").innerText()),"sem alerta de conflito");
});
caso("fases","ordem inversa exige conferência e atualização mostra a fase",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Acetilcisteína IV — paracetamol","adu",70,600);await escolherLinha(p,2);
  await botao("+ Conduta").click();await escolherLinha(p,0);await botao(/Conduta|Adicionado/i).click();
  ok(!await p.locator("#compararPlano").count(),"fase anterior substituiu a próxima");
  await ficha();
  const t=await p.inputValue("#rxTexto");
  ok(t.indexOf("1/3")>=0&&t.indexOf("3/3")>t.indexOf("1/3"),"fases do plano fora de ordem");
  await p.locator("[data-acao=realizado]").first().click();await p.click("#confirmarAcao");
  ok((await p.inputValue("#rxTexto")).split("CONDUTA PLANEJADA:")[0].includes("1/3"),"evento perdeu a fase");
});


caso("topicos","limites dos produtos e vínculos das referências",async({p,ok,abrir,botao})=>{
  await abrir("Zinco","ped",7,6);await botao("+ Receita").click();
  ok(/2,5 mL/.test(await p.inputValue("#rxTexto"))&&/10 mg/.test(await p.locator("#det .res").innerText()),"limite do Plano A aos 6 meses");
  await p.fill("#idade","7");
  ok(/5 mL/.test(await p.inputValue("#rxTexto"))&&/20 mg/.test(await p.locator("#det .res").innerText()),"acima dos 6 meses");
  ok(await p.locator('#det a[href*="gov.br/saude"]').count()&&await p.locator('#det a[href*="ncbi"]').count(),"fontes divergentes sem contexto");
  await p.evaluate(()=>limparPaciente());await p.selectOption("#idadeUn","m");await p.fill("#idade","2");
  await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  const li=t=>p.locator('#det li[data-topico^="'+t+'"]').first();
  ok(!await li("Permetrina 5%").locator("button").isDisabled()&&await li("Permetrina 1%").locator("button").isDisabled(),"concentrações com mesmo limite");
  ok(await li("Sulfadiazina").locator("button").isDisabled(),"sulfadiazina aos 2 meses");
  await p.fill("#idade","3");
  ok(!await li("Sulfadiazina").locator("button").isDisabled(),"sulfadiazina acima dos 2 meses");
  await p.fill("#idade","2");
  ok(await li("Cloreto de sódio 0,9% — inalação").locator("button").isDisabled(),"volume não verificado");
  ok(await p.locator("#det li").count()===13&&(await p.locator("#det li details a").count())>=12,"sem origem dos tópicos");
  await li("Permetrina 5%").locator("button").click();
  ok(!/\[lactentes/i.test(await p.inputValue("#rxTexto"))&&/couro cabeludo/.test(await p.inputValue("#rxTexto")),"template para lactentes");
  await p.fill("#idade","36");ok(!/couro cabeludo/.test(await p.inputValue("#rxTexto")),"texto de lactente em criança maior");
});

caso("topicos","lavagem nasal individualizada e invalidada por idade",async({p,ok})=>{
  await p.selectOption("#idadeUn","m");await p.fill("#idade","2");
  await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  const l=p.locator("#det li").filter({hasText:"Cloreto de sódio 0,9% — lavagem nasal"}),b=l.locator("button");
  ok(await b.isDisabled()&&/1 mL/.test(await l.innerText()),"gerou lavagem padrão antes de conferir");
  await p.fill("#volumeNasal","5");await p.selectOption("#frequenciaNasal","2");
  ok(await b.isDisabled(),"aceitou volume de outra faixa");
  await p.fill("#volumeNasal","1");await b.click();
  ok(/1 mL/.test(await p.inputValue("#rxTexto"))&&/2 vezes/.test(await p.inputValue("#rxTexto")),"texto incompleto");
  await p.fill("#idade","48");ok(await p.isDisabled("#copiarRx")&&!/1 mL/.test(await p.inputValue("#rxTexto")),"volume antigo");
  await p.evaluate(()=>limparPaciente());
  await p.fill("#idade","5");await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  ok(!await p.inputValue("#volumeNasal")&&!await p.inputValue("#frequenciaNasal"),"configuração herdada");
});

caso("topicos","alergia a componente identificado na formulação",async({p,ok,ficha})=>{
  await ficha();await p.fill("#f-ale","Amendoim");await p.click("#modoPed");await p.fill("#idade","3");
  await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  const l=p.locator("#det li").filter({hasText:"Óxido de zinco + vitaminas"});
  ok(await l.locator("button").isDisabled()&&/alergia referida a amendoim/i.test(await l.innerText()),"óleo de amendoim ignorado");
  ok(!await p.locator("#det li").filter({hasText:"Dexpantenol"}).locator("button").isDisabled(),"bloqueio indiscriminado");
});

caso("acesso","atalho abre a alergia e retoma a revisão com a mesma busca",async({p,ok,botao})=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","dipirona injetável");
  await botao("+ Conduta").click();await p.locator("#det .revisarFicha").click();
  ok(/Novo · Dipirona/i.test(await p.innerText("#revisaoRapida")),"sem indicação de item novo");
  await p.click("#editarCampos");await p.fill("#f-ale","Dipirona");await p.click("#abrirRx");
  ok(await p.isDisabled("#copiarRx")&&await p.locator("#corrigirPendencia").isVisible(),"sem correção direta");
  await p.click("#corrigirPendencia");ok(await p.evaluate(()=>document.activeElement.id==="f-ale"),"não chegou ao campo");
  await p.click("#retomarRevisao");ok(await p.isDisabled("#copiarRx"),"retorno liberou item");
  p.once("dialog",d=>d.accept());await p.click("#removerPendente");
  ok(!/EV LENTO/i.test(await p.inputValue("#rxTexto"))&&/ALERGIAS/.test(await p.inputValue("#rxTexto")),"perdeu relato ou manteve exposição");
  await p.click("#voltarConsulta");ok((await p.inputValue("#busca"))==="dipirona injetável","perdeu busca");
},375);

caso("acesso","revisão de vazão retorna ao campo do cartão com busca preservada",async({p,ok,botao})=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","noradrenalina");
  await p.fill("#det input.dose","0,1");await botao("+ Conduta").click();
  await p.fill("#det input.dose","0,2");await p.locator("#det .revisarFicha").click();
  ok(await p.locator("#corrigirPendencia").isVisible(),"sem atalho de correção");
  await p.click("#corrigirPendencia");
  ok(await p.evaluate(()=>document.activeElement.matches("#det input.dose")&&$("busca").value==="noradrenalina"),"não chegou ao alvo");
  await botao("+ Conduta").click();await p.click("#atualizarPlano");await p.click("#retomarRevisao");
  ok((await p.inputValue("#rxTexto")).includes("13,13 ML/H")&&!await p.isDisabled("#copiarRx"),"não atualizou na volta");
  ok(/Alterado/.test(await p.innerText("#revisaoRapida")),"atualização sem destaque");
},390);

caso("acesso","corrigir só a idade da receita e retornar sem limpar a busca",async({p,ok,botao})=>{
  await p.fill("#peso","15");await p.fill("#idade","3");await p.fill("#busca","dipirona oral");
  await botao("+ Receita").click();await p.fill("#idade","0");await p.click("#abaRx");
  ok(await p.isDisabled("#copiarRx")&&await p.locator("#corrigirPendencia").isVisible(),"sem ação direta");
  await p.click("#corrigirPendencia");
  const id=await p.evaluate(()=>document.activeElement.id);
  ok(["idade","anosCaso"].includes(id),"correção não levou à idade");
  await p.fill("#"+id,"3");await p.click("#retomarRevisao");
  ok(!await p.isDisabled("#copiarRx")&&/Dipirona/.test(await p.inputValue("#rxTexto")),"receita não revalidada");
  await p.click("#fecharRx");ok((await p.inputValue("#busca"))==="dipirona oral","perdeu busca");
},320);

caso("acesso","histórico do navegador e nomes acessíveis do painel",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Dipirona oral","ped",20,72);await botao("+ Receita").click();
  await abrir("Carbamazepina","ped");
  ok(await botao("+ Receita").isDisabled()&&/0,75 mL|1,25 mL/.test(await p.textContent("#det .medidaOral")),"confirmar graduação antes de prescrever");
  await p.locator("#det .medidaOral input").check();await botao("+ Receita").click();
  const estado=await p.evaluate(()=>JSON.stringify(history.state));
  ok(!/Carbamazepina|Dipirona|Neurologia|Anticonvulsiv/i.test(estado),"nome de cartão no histórico "+estado);
  ok(await p.evaluate(()=>caixasTexto().every(t=>t.getAttribute("aria-label")||t.labels?.length)),"receituário sem rótulo");
  await ficha();ok(/ficha/i.test(await p.getAttribute("#rxTexto","aria-label")),"editor sem contexto");
  await p.evaluate(()=>limparPaciente());ok(await p.isDisabled("#copiarRx"),"botão ativo sem texto");
},1366);

caso("coerencia","consulta cruzada não personaliza dose no perfil incompatível",async({p,ok,abrir,botao})=>{
  await abrir("Adrenalina — PCR","ped",32,96);
  await abrir("Adrenalina — PCR","adu");
  ok(await botao("+ Conduta").isDisabled()&&!await p.locator("#det .pslinha:visible").count(),"prévia de dose adulta");
  ok(!await p.locator("#det .dose-cx:visible").count()&&await p.locator("#det .avisoPerfil").isVisible(),"dose adulta destacada");
  ok(!/1 mg = 10 mL/.test(await p.locator("#rol .it.on .rs").innerText()),"dose adulta na lista");
  await p.locator("#det .biblioteca summary").click();
  ok(/1 mg = 10 mL/.test(await p.locator("#det .biblioteca").innerText()),"não preservou a referência");
  await abrir("Noradrenalina","adu");
  ok(!await p.locator("#det input.dose:visible").count()&&!await p.locator("#det .pslinha:visible").count(),"infusão numérica em perfil alheio");
  await abrir("Etomidato","adu");
  ok(!await p.locator("#det .res:visible,#det .pslinha:visible,#det select.ps:visible,#det .opcoesPS:visible").count(),"personalizou etomidato");
  await p.evaluate(()=>limparPaciente());
  await abrir("Ceftriaxona — dose padrão","ped",4,0);
  ok(!await p.locator("#det .dose-cx:visible").count()&&await botao("+ Conduta").isDisabled(),"dose neonatal em destaque");
});
caso("coerencia","tópico e referência não pedem peso desnecessário",async({p,ok})=>{
  await p.fill("#busca","lavagem nasal");await p.locator("#det li").first().waitFor();
  ok(!/digite o peso/i.test(await p.locator("#alertas").innerText()),"pediu peso para tópico");
  await p.click("#modoFicha");await p.fill("#f-busca-med","ondans");
  ok(!await p.locator("#f-res button").count()&&await p.locator("#f-res a").count(),"misturou navegação com ação");
  await p.locator("#f-res a").click();ok(await p.evaluate(()=>document.activeElement.id==="perfil"),"foco de perfil");
});

caso("auditoria","repetir a auditoria de vazões, entradas inválidas e equivalência de massa e volume",async({p,ok})=>{
  const r=await p.evaluate(()=>{
    // Compara o cálculo interno. O arredondamento da exibição tem teste próprio em app.test.js (testeQuatroAjustes).
    const enxugar=enxugarNumeros;enxugarNumeros=t=>t;
    // Preparos, unidades e limites da amostra original. Não derivar os valores esperados de inf.sol.
    // Esta comparação testa aritmética e formatação. Não certifica a adequação clínica do preparo.
    const adultos={
      "Amiodarona — taquiarritmia com pulso/0":[900/500,"MG/MIN"],
      "Noradrenalina/0":[16000/250,"MCG/KG/MIN"],"Noradrenalina/1":[32000/250,"MCG/KG/MIN"],
      "Adrenalina — infusão/0":[6000/100,"MCG/KG/MIN"],"Adrenalina — infusão/1":[2000/250,"MCG/MIN"],
      "Vasopressina/0":[20/100,"UNIDADE/MIN"],"Dopamina/0":[250000/250,"MCG/KG/MIN"],
      "Dobutamina/0":[250000/250,"MCG/KG/MIN"],"Dobutamina/1":[1e6/250,"MCG/KG/MIN"],
      "Nitroglicerina/0":[50000/250,"MCG/MIN"],"Nitroprussiato de sódio/0":[50000/250,"MCG/KG/MIN"],
      "Esmolol/0":[2500000/250,"MCG/KG/MIN"],"Fentanil/0":[1000/100,"MCG/KG/H"],
      "Fentanil/1":[50,"MCG/KG/H"],"Propofol/0":[10,"MG/KG/H"],"Midazolam/0":[100/100,"MG/KG/H"],
      "Dexmedetomidina/0":[200/50,"MCG/KG/H"],"Heparina não fracionada/0":[25000/250,"UNIDADES/KG/H",1000],
      "Heparina não fracionada/1":[25000/250,"UNIDADES/KG/H"],
      "Insulina regular — cetoacidose e estado hiperosmolar/0":[100/100,"UNIDADE/KG/H"],
      "Insulina regular — cetoacidose e estado hiperosmolar/1":[50/250,"UNIDADE/KG/H"],
      "Octreotida/0":[500/250,"MCG/H"]
    };
    const criancas=w=>({
      "Adrenalina — infusão contínua/0":[2000/122,"MCG/KG/MIN"],
      "Adrenalina — infusão contínua/1":[w<5?20:w<=20?80:160,"MCG/KG/MIN"],
      "Noradrenalina/0":[1000/131,"MCG/KG/MIN"],"Noradrenalina/1":[w<5?20:w<=20?80:160,"MCG/KG/MIN"],
      "Dopamina/0":[160000/50,"MCG/KG/MIN"],"Dobutamina/0":[250000/50,"MCG/KG/MIN"],
      "Milrinona/0":[10000/50,"MCG/KG/MIN"],"Midazolam — infusão contínua/0":[50/50,"MG/KG/H"],
      "Fentanil — infusão contínua/0":[w<=10?10:50,"MCG/KG/H"],"Insulina regular — cetoacidose/0":[w<5?0.2:1,"UNIDADE/KG/H"]
    });
    const pc=[[3.5,1],[4.5,2],[4.99,2],[5,3],[5.01,3],[6,5],[6.5,6],[7,7],[9.99,14],[10,18],[10.01,18],[12,24],[15,36],[19.99,60],[20,60],[20.01,60],[25,84],[30,96],[35,108],[40,132],[41,144],[55,168],[70,192],[80,204]];
    const pv=[[3.5,1],[4.5,2],[5,3],[5.5,4],[6,5],[7,6],[8,8],[9,9],[10,12],[11,18],[12,24],[14,36],[16,48],[18,60],[20,72],[22,84],[25,96],[30,108],[32,108],[36,120],[40,132],[45,144],[50,156],[55,168],[60,180],[70,192],[80,204]];
    pv.push([3,1],[4.99,2],[6.01,4],[7.49,6],[8.6,6],[10.1,18],[12.7,23],[13.9,33],[16.5,36],[19.95,59],[22.3,65],[33.3,92],[41.9,145],[49.9,165],[80.1,211]);
    const valor=t=>Number(t.replace(/\./g,"").replace(",","."));
    let ad=0,ped=0,invalidos=0,pares=0; const erros=[];
    function comparar(id,w,linha,alvo){
      const adulto=alvo!=null;
      const [c,un,teto=Infinity]=(adulto?adultos:criancas(w))[id];
      const a=linha?.match(/BIC A ([\d.,]+) ML\/H \(([^)]+)/);
      if(!a||!a[2].includes(" "+un)){erros.push([id,w,linha]);return;}
      const dose=alvo??valor(a[2].split(" ")[0]);
      const exata=Math.min(dose*(un.includes("/KG")?w:1)*(un.endsWith("/MIN")?60:1),teto)/c;
      const passo=0.01; // duas casas na vazão, sem depender da ordem de grandeza
      if(!(Math.abs(valor(a[1])-exata)<=passo/2+1e-8))erros.push([id,w,linha,exata]);
      if(adulto)ad++;else ped++;
    }
    for(const m0 of ADULTO)for(let j=0;j<(m0.aps?.length||1);j++){
      const m=efetivo(m0,j);if(!m.inf)continue;
      const id=m.nome+"/"+j,k=chaveInf(m,j);
      for(const v of ["","-1","0","4,,5",String(m.inf.max*2)]){
        infSel[k]=v;
        if(linhasPS(m,70,j).some(l=>l.includes("ML/H")))erros.push([id,v]);
        invalidos++;
      }
      for(const w of [30,40,50,60,70,80,90,100,120,150,200,300]){
        for(const d of new Set([m.inf.min,+((m.inf.min+m.inf.max)/2).toFixed(6),m.inf.max])){
          infSel[k]=String(d).replace(".",",");
          const linha=linhasPS(m,w,j).find(l=>l.includes("ML/H"));
          // Os dois esquemas usam etapas discretas. A dose intermediária deve ser recusada.
          if(id.startsWith("Amiodarona")&&d===0.75 || id.startsWith("Insulina regular")&&d===0.075){
            if(linha)erros.push([id,w,d,linha]);
            invalidos++;
          } else comparar(id,w,linha,d);
        }
      }
      delete infSel[k];
    }
    for(const m0 of MEDS)for(let j=0;j<(m0.aps?.length||1);j++){
      const m=efetivo(m0,j),id=m.nome+"/"+j;
      if(m.psInf)for(const [w,i] of pc)for(const l of m.cadInfantil?linhasCatalogoPed(m,w,i):linhasPSped(m,w,i))comparar(id,w,l);
      if(usoUnidadePed(m0))for(const [w,i] of pv){
        const c=conferirLactente(m,w,i);
        if(c) {
          if(linhasPSped(m,w,i).length)erros.push([id,w,i,"lactente sem confirmação"]);
          medidasConfirmadas[c.chave]=c.id;
        }
        for(const l of linhasPSped(m,w,i)){
        const a=l.match(/([\d.,]+) (MG|MCG) \(([\d.,]+) ML (?:DA SOLUÇÃO DE |DA SOLUÇÃO DILUÍDA A |DA AMPOLA (?:DL |DE )|DA SUSPENSÃO DE |DE (?:OXACILIL A )?)([\d.,]+) (MG|MCG)\/ML(?=[), ])/);
        if(!a||a[2]!==a[5])continue;
        // Sinalizador histórico de investigação, sem valor de tolerância clínica.
        if(!(Math.abs(valor(a[3])*valor(a[4])/valor(a[1])-1)<0.001))erros.push([id,w,l,Math.abs(valor(a[3])*valor(a[4])/valor(a[1])-1)]);
          pares++;
        }
        if(c)delete medidasConfirmadas[c.chave];
      }
    }
    enxugarNumeros=enxugar;
    return {ad,ped,invalidos,pares,erros:erros.slice(0,20)};
  });
  ok(!r.erros.length,JSON.stringify(r));
  ok(r.ad===708&&r.ped===401&&r.invalidos===146&&r.pares===4561,JSON.stringify(r));
});

caso("consultaPed","Ficha encaminha a apresentação pediátrica e não insere dose por conta própria",async({p,ok,ficha,botao})=>{
  await p.fill("#peso","32");await p.fill("#idade","8");await ficha();
  await p.fill("#f-subj","ENSAIO DE CONTINUIDADE");
  await p.fill("#f-busca-med","adrenalina pcr");
  const link=p.locator("#f-res a.consultaPed").first();
  ok(await link.isVisible()&&/Adrenalina — PCR/.test(await link.innerText()),"sem ligação ao cartão pediátrico");
  ok(!await p.locator("#f-res button").count()&&!/1 MG|1 mg/.test(await p.innerText("#f-res")),"ofereceu dose antes de conferir");
  ok(await link.evaluate(e=>e.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth),"alvo apertado ou estouro");
  await p.keyboard.press("Tab");
  ok(await link.evaluate(a=>document.activeElement===a),"teclado pulou o cartão pediátrico");
  await p.keyboard.press("Enter");
  ok(await p.inputValue("#busca")==="adrenalina pcr"&&/0,32 MG \(3,2 ML/.test(await p.innerText("#det .pslinha")),"abriu outra indicação ou abandonou a busca");
  ok(!await p.evaluate(()=>itensConduta().length||contaSel())&&await p.inputValue("#peso")==="32","alterou o plano ou o paciente");
  await botao("+ Conduta").click();await p.click("#det .revisarFicha");
  const t=await p.inputValue("#rxTexto");
  ok(/ENSAIO DE CONTINUIDADE/.test(t)&&/0,32 MG \(3,2 ML/.test(t)&&!/ 1 MG /.test(t),"alterou a evolução ou a dose");
  await p.click("#editarCampos");
  ok(await p.inputValue("#f-busca-med")==="adrenalina pcr","perdeu a consulta da Ficha");
  ok(!/adrenalina|continuidade/i.test(await p.evaluate(()=>JSON.stringify(history.state)+location.href)),"busca no histórico");
},320);

caso("consultaPed","o primeiro resultado acompanha Pediatria em nomes, indicações, marcas e tópicos",async({p,ok})=>{
  const r=await p.evaluate(()=>{
    selecionarPerfil("ped");$("peso").value="16";$("idade").value="4";
    const amostras=MEDS.map(m=>m.nome).concat(TOPICOS.map(t=>t[0]),["febre","pneumonia","amoxicilina","dor","vômitos","novalgina","tylenol","lavagem nasal","constipação","broncoespasmo","diarreia","adrenalina pcr"]);
    const exatos=new Map(MEDS.map(m=>[m.nome,chave(m)]).concat(TOPICOS.map(t=>[t[0],"__topicos"])));
    const lista=[];
    for(const q of amostras){
      $("busca").value=q;recomecarLista();render();
      const id=document.querySelector("#rol .it")?.dataset.id;
      if(!temaClinico(q,"ped"))lista.push({q,id});
    }
    trocarModo("ficha");const dif=[];
    for(const {q,id} of lista){
      $("f-busca-med").value=q;resultadosPS();
      const outro=document.querySelector("#f-res .consultaPed")?.dataset.id;
      if(!id||id!==outro||exatos.has(q)&&exatos.get(q)!==id||document.querySelector("#f-res button"))dif.push([q,id,outro]);
    }
    return [lista.length,dif];
  });
  ok(r[0]>=177&&!r[1].length,JSON.stringify(r[1].slice(0,5)));
});

caso("consultaPed","restrições no retorno, tópicos e farmácia da unidade",async({p,ok,ficha})=>{
  await p.fill("#peso","4,5");await p.selectOption("#idadeUn","m");await p.fill("#idade","4");await ficha();
  await p.fill("#f-busca-med","dipirona oral");
  const link=p.locator("#f-res a.consultaPed").first();
  ok(await link.isVisible(),"sem link de consulta mesmo com alerta");
  await link.click();
  ok(await p.locator("#det .bloco button").filter({hasText:"+ Receita"}).isDisabled(),"contornou o limite de peso");
  await p.goBack();await p.waitForSelector("#f-busca-med");
  ok(await p.inputValue("#f-busca-med")==="dipirona oral"&&await p.inputValue("#peso")==="4,5","voltar perdeu a consulta");
  await p.fill("#f-busca-med","lavagem nasal");await link.click();
  ok(await p.isVisible("#volumeNasal")&&!await p.evaluate(()=>contaSel()),"tópico ausente ou incluído sozinho");
  await ficha();await p.fill("#f-busca-med","noradrenalina");
  await p.evaluate(()=>{filtroFarmacia=true;resultadosPS();});
  ok(!await link.count()&&/conferida/i.test(await p.innerText("#f-res")),"filtro ignorado");
  await p.evaluate(()=>{filtroFarmacia=false;limparPaciente();});
  ok(!await p.inputValue("#f-busca-med")&&!await link.count(),"Novo manteve resultado");
},390);

caso("consultaPed","quem começa pela Ficha escolhe o perfil, sem inferir idade pelo peso",async({p,ok,ficha})=>{
  await ficha();await p.fill("#peso","14");await p.fill("#f-busca-med","lavagem nasal");
  ok(await p.locator("#f-res a.irPerfil").isVisible()&&!await p.locator("#f-res .consultaPed,#f-res button").count(),"faltou a escolha explícita de perfil");
  await p.keyboard.press("Tab");
  ok(await p.locator("#f-res a.irPerfil").evaluate(a=>document.activeElement===a),"teclado pulou o perfil");
  await p.keyboard.press("Enter");await p.selectOption("#perfil","ped");
  await p.fill("#anosCaso","3");
  ok(/3 anos/.test(await p.innerText("#f-res"))&&await p.locator("#f-res a.consultaPed").count()===1,"perfil não refletido na busca");
  await p.fill("#anosCaso","30");
  ok(await p.locator("#f-res a.irPerfil").isVisible()&&await p.isVisible('#f-res a[aria-controls="idade"]')&&!await p.locator("#f-res button").count(),"perfil incompatível sem correção");
  await p.click('#f-res [aria-controls="idade"]');
  ok(await p.evaluate(()=>document.activeElement===$("idade")&&perfilAtivo==="ped"),"atalho da idade trocou o perfil");
  await p.selectOption("#perfil","adu");
  ok(await p.isDisabled("#aplicarPerfil")&&await p.inputValue("#perfil")==="ped","troca liberada com peso incompatível");
  await p.fill("#corrigirPeso","70");await p.click("#aplicarPerfil");
  await p.fill("#peso","14");await p.fill("#f-busca-med","dipirona");
  ok(await p.locator("#f-res a.irPerfil").isVisible()&&/abaixo de 30 kg/.test(await p.innerText("#f-res"))&&await p.isVisible('#f-res a[aria-controls="peso"]')&&!await p.locator("#f-res button").count(),"peso incompatível");
  await p.click('#f-res [aria-controls="peso"]');
  ok(await p.evaluate(()=>document.activeElement===$("peso")&&perfilAtivo==="adu"),"atalho de peso trocou o perfil");
},390);

caso("cad","potássio para iniciar e para reavaliar a infusão no celular",async({p,ok,abrir,botao,ficha})=>{
  const nome="Insulina regular — cetoacidose";
  await abrir(nome,"ped",10,24);
  const travada=async()=>await botao("+ Conduta").isDisabled()&&!(await p.locator("#det .pslinha").count());
  const selecionar=(id,v)=>p.selectOption("#"+id,v);
  const conf=()=>p.check("#confirmaCad");
  ok(await travada()&&await p.inputValue("#quadroCad")==="","quadro pré-escolhido");
  await selecionar("quadroCad","misto");
  ok(!await p.locator("#etapaCad").count()&&/osmolalidade/.test(await p.innerText("#cadPed"))&&await travada(),"misto liberado");
  await selecionar("quadroCad","cad");
  ok(await travada()&&await p.inputValue("#etapaCad")==="","dose pré-escolhida");
  await selecionar("etapaCad","inicio");await selecionar("potassioCad","baixo");
  ok(await travada()&&/Adiar o início/.test(await p.innerText("#cadPed"))&&!await p.locator("#doseCad").count(),"início com K de 3 a <3,5");
  await selecionar("potassioCad","usual");ok(await travada()&&await p.inputValue("#doseCad")==="","sem selecionar dose");
  await selecionar("doseCad","padrao");ok(await travada(),"sem confirmar contexto");
  await conf();
  ok(await botao("+ Conduta").isEnabled()&&/1 ML\/H \(0,1 UNIDADE\/KG\/H/.test(await p.innerText("#det .pslinha")),"dose inicial padrão");
  await botao("+ Conduta").click();
  ok(await p.evaluate(()=>ficha.planos.length===1&&!pendenciasPlano().length),"plano errado");
  await selecionar("etapaCad","curso");
  ok(await travada()&&await p.inputValue("#potassioCad")===""&&await p.evaluate(()=>!!pendenciasPlano().length),"fase não invalidou plano e K");
  await selecionar("potassioCad","grave");
  ok(await travada()&&/Pausar a infusão/.test(await p.innerText("#cadPed")),"K <3 em curso");
  await selecionar("potassioCad","baixo");await selecionar("doseCad","reduzida");await conf();
  ok(/0,5 ML\/H \(0,05 UNIDADE\/KG\/H/.test(await p.innerText("#det .pslinha"))&&await p.evaluate(()=>!!pendenciasPlano().length),"troca de dose sem reconferência");
  await botao("+ Conduta").click();
  ok(await p.isVisible("#compararPlano"),"alterou plano sem rever");
  await p.click("#atualizarPlano");
  ok(await p.evaluate(()=>!pendenciasPlano().length&&ficha.planos.length===1&&ficha.cd.includes("EM CURSO")),"falhou atualização");
  await selecionar("potassioCad","alto");ok(await travada()&&/Adiar|adiar/.test(await p.innerText("#cadPed")),"K >5,5");
  await p.fill("#peso","12");await p.fill("#peso","10");
  ok(await travada()&&!await p.inputValue("#quadroCad")&&await p.evaluate(()=>!!pendenciasPlano().length),"voltou ao peso sem rever");
  await p.evaluate(()=>limparPaciente());
  await abrir(nome,"ped",4.9,8);await selecionar("quadroCad","cad");await selecionar("etapaCad","inicio");await selecionar("potassioCad","usual");await selecionar("doseCad","reduzida");await conf();
  ok(/1,225 ML\/H \(0,05 UNIDADE\/KG\/H/.test(await p.innerText("#det .pslinha"))&&/0,2 UNIDADE\/ML/.test(await p.innerText("#det .pslinha")),"concentração abaixo de 5 kg");
  await p.fill("#idade","9");
  ok(await travada()&&await p.inputValue("#quadroCad")==="","nova idade");
  await ficha();await p.fill("#f-busca-med","insulina regular");
  ok(!await p.locator("#f-res button:enabled").filter({hasText:/ML\/H/i}).count(),"Ficha contornou a conferência");
},375);

caso("conduta","componentes comuns em dose oral, injetável e combinação fixa",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Dipirona injetável","adu",70,480);
  await botao("+ Conduta").click();
  await abrir("Escopolamina (hioscina)","adu",70,480,1);
  await botao("+ Conduta").click();
  ok(await p.isVisible("#conflitoEsquema")&&/duplicação de dipirona/.test(await p.innerText("#conflitoEsquema")),"falta identificar a substância comum");
  await p.getByRole("button",{name:"Rever plano"}).click();
  ok((await p.inputValue("#f-cd")).startsWith("DIPIRONA")&&!/ESCOPOLAMINA/.test(await p.inputValue("#f-cd")),"duplicou antiálgico");
  await abrir("Escopolamina (hioscina)","adu",70,480,0);await botao("+ Conduta").click();
  ok(!await p.locator("dialog").count()&&await p.evaluate(()=>ficha.planos.length===2&&!pendenciasPlano().length),"forma simples bloqueada");
  await abrir("Dipirona oral","adu",70,480,1);await botao("+ Receita").click();
  ok(await p.evaluate(()=>ficha.planos.length===2&&gerarReceita(70,480).includes("Dipirona")),"misturou alta com plano imediato");
},390);
caso("conduta","bloqueia sobreposição de dipirona oral com IV na Pediatria",async({p,ok,abrir,botao,ficha})=>{
  await abrir("Dipirona oral","ped",16,48);
  await botao("+ Conduta").click();
  await abrir("Dipirona injetável","ped",16,48);
  await botao("+ Conduta").click();
  ok(await p.isVisible("#conflitoEsquema")&&/duplicação de dipirona/.test(await p.innerText("#conflitoEsquema")),"não identificou via alternativa");
  await p.getByRole("button",{name:"Cancelar"}).click();
  await ficha();
  ok(await p.evaluate(()=>ficha.planos.length===1&&!pendenciasPlano().length&&ficha.eventos.length===0),"incluiu ou registrou dose indevida");
},375);

caso("lactente","chiado no lactente não indica automaticamente tratamento de asma",async({p,ok,abrir,botao})=>{
  for(const nome of ["Salbutamol spray — crise","Salbutamol nebulização","Ipratrópio","Metilprednisolona","Prednisolona / prednisona"]){
    await abrir(nome,"ped",7,6);
    ok(await botao("+ Conduta").isDisabled()&&/bronquiolite/.test(await p.innerText("#det .alert.warn"))&&
      !await p.locator("#det .pslinha").count(),nome+" sem confirmação");
    await p.check(".confirmarLactente input");
    ok(!await botao("+ Conduta").isDisabled()&&!!await p.locator("#det .pslinha").count(),nome+" após confirmação");
    await p.fill("#peso","7,5");
    ok(await botao("+ Conduta").isDisabled()&&!await p.isChecked(".confirmarLactente input"),nome+" perdeu vínculo");
    await p.fill("#idade","12");ok(!await p.locator(".confirmarLactente").count(),nome+" após completar um ano");
  }
},390);

caso("lactente","prematuridade em Luftal e conferência de outro gotejador",async({p,ok,abrir,botao})=>{
  await abrir("Simeticona","ped",5,2);
  await p.check("#det .conferirRx");
  ok(await botao("+ Receita").isDisabled()&&/44 semanas/.test(await p.innerText(".confirmarLactente")),"faltou a idade pós-menstrual");
  await p.check(".confirmarLactente input");
  ok(!await botao("+ Receita").isDisabled(),"confirmações de gotejador e prematuridade");
  await p.selectOption('#det [aria-label^="Apresentação"]',"2");
  ok(!await p.locator(".confirmarLactente").count()&&await botao("+ Receita").isDisabled(),"troca de marca exige nova confirmação");
  await p.selectOption('#det [aria-label^="Apresentação"]',"0");
  ok(!await p.isChecked(".confirmarLactente input"),"confirmação reaproveitada");
},390);

caso("lactente","dose por tomada realmente dispensada",async({p,ok,abrir,botao})=>{
  await abrir("Amoxicilina + clavulanato","ped",7.5,14,1);
  const t=await p.innerText(".doseNaReceita");
  ok(/2,1 mL \(168 mg de amoxicilina\).*2 vezes ao dia por 7 dias/.test(t),t);
  await botao("+ Receita").click();
  ok(/Dar 2,1 mL por via oral de 12 em 12 horas/.test(await p.inputValue("#rxTexto")),"divergência");
});

caso("preparo","clavulanato BD, o volume do frasco cobre o curso, a estabilidade não",async({p,ok,abrir,botao})=>{
  await abrir("Amoxicilina + clavulanato","ped",7.5,14,1);
  await p.locator("#det .opcoesDuracao input").nth(1).check();
  await p.locator("#frascos summary").click();
  await p.fill("#volumeUtil","70");await p.check("#frascoConferido");await p.check("#frascoEstavel");
  const resultado=()=>p.locator("#totalFrascos").innerText();
  ok(/42 mL no total/.test(await resultado())&&/2 frascos de 70 mL/.test(await resultado()),await resultado());
  for(const prazo of ["0","-1","1.5","8","1e2",""]){
    await p.fill("#prazoUtil",prazo);
    ok(await p.isDisabled("#aplicarFrascos"),"prazo "+prazo);
  }
  await p.fill("#prazoUtil","3");ok(/4 frascos/.test(await resultado()),"validade menor");
  await p.fill("#prazoUtil","7");await p.click("#aplicarFrascos");
  await botao("+ Receita").click();
  const t=await p.inputValue("#rxTexto");
  ok(/2 frascos de 70 mL úteis · usar cada frasco por até 7 dias/i.test(t)&&/preparar um frasco por vez/i.test(t),t);
  await p.locator("#det .opcoesDuracao input").nth(0).check();
  ok(!/2 frascos de 70/i.test(await p.inputValue("#rxTexto")),"confirmação preservada indevidamente");
},390);

caso("preparo","secnidazol, volume total em uma tomada e copo do produto",async({p,ok,abrir,botao})=>{
  await abrir("Secnidazol","ped",31,108);
  ok(await botao("+ Receita").isDisabled(),"não exigiu conferência");
  ok(/31 mL.*copo/.test(await p.innerText(".medidaOral")),"não identificou medida");
  await p.check(".medidaOral input");await p.locator("#frascos summary").click();await p.fill("#volumeUtil","30");
  await p.check("#frascoConferido");await p.check("#frascoEstavel");
  ok(!await p.locator("#prazoUtil").count()&&/2 frascos/.test(await p.innerText("#totalFrascos")),"frasco parcial na dose única");
  await p.click("#aplicarFrascos");await botao("+ Receita").click();
  const t=await p.inputValue("#rxTexto");
  ok(/31 mL no total.*2 frascos/i.test(t)&&/31 mL \(930 mg\) ao todo.*por via oral em dose única/i.test(t)&&/descartar a sobra/i.test(t),t);
  await p.fill("#peso","29");ok(!await p.isChecked(".medidaOral input")&&!/930 MG/i.test(await p.inputValue("#rxTexto")),"medida antiga");
});

caso("preparo","levetiracetam em lactente, volume e graduação da seringa",async({p,ok,abrir,botao})=>{
  await abrir("Levetiracetam","ped",5,3);
  ok(await botao("+ Receita").isDisabled()&&/0,35 mL/.test(await p.innerText(".medidaOral")),"medida sem confirmação");
  await p.check(".medidaOral input");await botao("+ Receita").click();
  ok(/0,35 mL \(35 mg\).*por via oral de 12 em 12 horas/i.test(await p.inputValue("#rxTexto")),"início 7 mg/kg por dose");
  await p.fill("#peso","6");ok(!await p.isChecked(".medidaOral input")&&!/35 MG/i.test(await p.inputValue("#rxTexto")),"trouxe confirmação anterior");
  await p.fill("#peso","5");ok(!await p.isChecked(".medidaOral input"),"reutilizou confirmação");
},390);

caso("reperfusao","tenecteplase, escolher o esquema aos 75 anos e redefinir se mudar peso ou idade",async({p,ok,abrir,botao,ficha})=>{
  const nome="Tenecteplase — IAM com supra",seletor="#det .opcoesPS",linha="#det .pslinha";
  await abrir(nome,"adu",85,900);
  ok(await p.locator(seletor+" input").count()===2&&!await p.locator(seletor+" input:checked").count()&&await botao("+ Conduta").isDisabled()&&!await p.isVisible(linha),"pré-seleção no limiar");
  await escolherLinha(p,1);
  ok(/22,5 MG \(4,5 ML\).*MEIA DOSE/.test(await p.innerText(linha)),await p.innerText(linha));
  await p.fill("#peso","90");ok(await p.locator(seletor+" input").count()===2&&!await p.locator(seletor+" input:checked").count()&&await botao("+ Conduta").isDisabled(),"mudou peso");
  await escolherLinha(p,0);ok(/50 MG \(10 ML\).*INTEGRAL/.test(await p.innerText(linha)),"dose total");
  await p.evaluate(()=>editarPerfil());await p.fill("#anosCaso","901");ok(await p.locator(seletor+" input").count()===2&&!await p.locator(seletor+" input:checked").count()&&await botao("+ Conduta").isDisabled(),"mudou idade");
  await p.evaluate(()=>editarPerfil());await p.fill("#anosCaso","899");ok(!await p.locator(seletor).count()&&/50 MG/.test(await p.innerText(linha)),"antes do corte");
  await p.evaluate(()=>editarPerfil());await p.fill("#anosCaso","900");await escolherLinha(p,1);await botao("+ Conduta").click();
  await ficha();await p.fill("#f-busca-med","Tenecteplase");
  ok(!await p.locator("#f-res button").filter({hasText:/INTEGRAL|MEIA DOSE/i}).count()&&/Conferir protocolo/.test(await p.innerText("#f-res")),"atalho da Ficha");
  ok(await p.evaluate(()=>ficha.planos.length===1&&ficha.planos[0].linha.includes("25 MG (5 ML)")),"não registrou a escolha");
},390);

caso("reperfusao","troca de fibrinolítico, repetição de bólus e continuidade da infusão",async({p,ok,abrir,botao,ficha})=>{
  const iam="Alteplase — IAM com supra",tnk="Tenecteplase — IAM com supra";
  await abrir(iam,"adu",70,600);await botao("+ Conduta").click();
  await abrir(tnk,"adu",70,600);await botao("+ Conduta").click();
  ok(await p.isVisible("#conflitoEsquema")&&await p.evaluate(()=>ficha.planos.length===1),"duas drogas simultâneas");
  await p.getByRole("button",{name:"Cancelar"}).click();
  await ficha();await p.locator("[data-acao=realizado]").first().click();await p.click("#confirmarAcao");
  for(const n of [iam,tnk,"Alteplase — TEP","Alteplase — AVC isquêmico"]){
    await abrir(n,"adu",70,600);await botao("+ Conduta").click();
    ok(await p.isVisible("#conflitoEsquema")&&/Já consta administração/.test(await p.innerText("#conflitoEsquema")),n);
    await p.getByRole("button",{name:"Cancelar"}).click();
    ok(await p.evaluate(()=>!ficha.planos.length&&ficha.eventos.length===1),"inserção duplicada");
  }
  await abrir(iam,"adu",70,600);await escolherLinha(p,1);await botao("+ Conduta").click();
  ok(!await p.locator("dialog").count()&&await p.evaluate(()=>ficha.planos.length===1&&ficha.planos[0].etapa.n===2&&!validarPlano(ficha.planos[0])),"etapa seguinte");
});

caso("topicos","concentração por extenso no atalho, na receita e na volta da Ficha",async({p,ok,ficha})=>{
  await p.click("#modoPed");await p.fill("#idade","3");await p.fill("#peso","15");
  await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  const nist=p.locator('#det li[data-topico^="Nistatina"]');
  ok(/100\.000 unidades internacionais\/g/.test(await nist.innerText()),"concentração na pomada");
  ok(!/\bUI?\b/.test(await p.locator("#det .ref").innerText()),"abreviação nos atalhos");
  ok(/Dermodex/.test(await nist.innerText())&&await nist.locator("details a").count()>0,"busca por marca ou fontes perdidas");
  await nist.locator("button").click();
  const r=await p.inputValue("#rxTexto");
  ok(/100\.000 unidades internacionais\/g/i.test(r)&&!/\bUI?\b/.test(r)&&/fraldas/i.test(r),"concentração na receita");
  await ficha();await p.click("#modoPed");await p.fill("#busca","Dermodex");
  ok(await nist.isVisible()&&/Na receita/i.test(await nist.locator("button").innerText()),"identificação na volta");
});

caso("ressalvas","conferência de produtos IV e reset em 320 px",async({p,ok,abrir,ficha})=>{
  const texto=()=>p.locator(".conferenciaIV .refResultado").first().innerText();
  const escolha=(k,v)=>p.selectOption("#iv-"+k,v);
  const cabe=async()=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll("#det select")].every(s=>s.offsetWidth===0||s.getBoundingClientRect().right<=innerWidth)),"extravasou a tela");
  await abrir("Fenitoína","adu",70,720);
  ok(!await p.isVisible("#iv-carga")&&!await texto(),"carga sem história");
  await escolha("previa","uso");
  ok(!await p.isVisible("#iv-carga")&&/nova carga integral/.test(await texto()),"tratamento em curso");
  await escolha("previa","livre");
  ok(!await p.isVisible("#iv-carga")&&!await p.inputValue("#iv-peso"),"peso ainda não conferido");
  await escolha("peso","ajustar");
  ok(!await p.isVisible("#iv-carga")&&/1,33/.test(await texto())&&!/mL/.test(await texto()),"obesidade sem conta automática");
  await escolha("peso","direto");await escolha("carga","20");await escolha("velocidade","20");
  ok(/1\.?400 mg = 28 mL/.test(await texto())&&/70 min/.test(await texto()),"HUWC "+await texto());
  await cabe();
  await escolha("carga","10");
  ok(!await texto()&&!await p.inputValue("#iv-velocidade"),"velocidade mantida");
  await escolha("velocidade","50");
  ok(/700 mg = 14 mL/.test(await texto())&&/14 min/.test(await texto()),"bula");
  await escolha("peso","ajustar");
  ok(!/700 mg|14 mL/.test(await texto())&&!await p.inputValue("#iv-velocidade"),"peso de cálculo alterado");
  await escolha("peso","direto");
  ok(!await p.inputValue("#iv-carga")&&!await texto(),"voltou com carga pré-selecionada");
  await p.fill("#peso","80");
  ok(!await texto()&&!await p.inputValue("#iv-previa"),"peso não limpou");
  await abrir("Manitol 20%","adu",70,600);
  await escolha("manitol","0.5");await escolha("checagem","ok");
  ok(/35 g = 175 mL.*5–15 min/.test(await texto())&&!/30–60/.test(await texto()),"manitol");
  await escolha("manitol","1");
  ok(!await texto(),"manitol manteve confirmação");
  await escolha("checagem","ok");ok(/350 mL.*5–15 min/.test(await texto())&&/250 mL/.test(await texto()),"volume acima de uma bolsa");
  await escolha("manitol","outro");ok(!/350 mL/.test(await texto()),"regime de bula misturado");
  await abrir("Pralidoxima","adu",70,600);
  await escolha("sal","cloreto");ok(/100 mL finais/.test(await texto())&&/200 mg\/min/.test(await texto()),"Protopam");
  await escolha("sal","metilsulfato");ok(/20 mg\/mL/.test(await texto())&&!/50 mg\/mL/.test(await texto()),"Contrathion");
  await escolha("sal","outro");ok(!/\d+ mg/.test(await texto()),"sal incerto");
  await abrir("Azul de metileno","adu",70,600);
  await escolha("produto","topico");
  ok(!await p.isVisible("#iv-checagem")&&/Não injetar/.test(await texto()),"uso externo");
  for(const [ap,ml] of [["br",7],["eua",14],["ue",14]]){
    await escolha("produto",ap);
    ok(!/70 mg =/.test(await texto()),"troca de produto ou volume anterior");
    await escolha("checagem","ok");
    ok((await texto()).includes("70 mg = "+ml+" mL")&&/1 mg\/kg/.test(await texto()),"concentração "+ap);
    await cabe();
    await escolha("checagem","renal");ok(!/70 mg =/.test(await texto())&&/Sem cálculo/.test(await texto()),"função renal "+ap);
  }
  await abrir("Estreptoquinase — IAM com supra","adu",70,600);
  ok(!await p.locator("#det .pslinha").count()&&!await p.locator("#det button:enabled").filter({hasText:"+ Conduta"}).count(),"estreptoquinase liberada");
  await ficha();await p.fill("#f-busca-med","estreptoquinase");await p.waitForTimeout(210);
  ok(!await p.locator("#f-res button:enabled").filter({hasText:/ML\/H|1\.500\.000/}).count(),"estreptoquinase na Ficha");
},320);

caso("antibioticos","conferência de polimixina, TMP e diluente",async({p,ok,abrir})=>{
  const texto=()=>p.locator(".conferenciaIV .refResultado").first().innerText();
  const sel=(k,v)=>p.selectOption("#atb-"+k,v);
  const cabe=async()=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll("#det select")].every(s=>!s.offsetWidth||s.getBoundingClientRect().right<=innerWidth)),"largura");
  await abrir("Polimixina B","adu",70,520);
  ok(!await texto()&&!await p.isVisible("#atb-conferir"),"dose prévia");
  await sel("fase","ataque");await sel("conferir","nao");
  ok(!/140 mg/.test(await texto()),"ataque sem confirmar");await sel("conferir","ok");
  ok(/140 mg/.test(await texto())&&/3 frascos/.test(await texto())&&/Não reunir/.test(await texto()),"conta do ataque");
  await cabe();await sel("fase","alta");ok(!await texto(),"troca de fase");
  await sel("conferir","ok");ok(/105 mg/.test(await texto()),"manutenção");
  await p.fill("#peso","115");ok(!await texto(),"reset por peso");
  await sel("fase","ataque");await sel("conferir","ok");ok(/excede/.test(await texto())&&!/230 mg/.test(await texto()),"acima do teto");
  await abrir("Sulfametoxazol + trimetoprima injetável","adu",60,520);
  await sel("objetivo","bula");
  for(const [v,r] of [["um",130],["dois",260],["tres",515],["restricao",80]]){
    await sel("ampola",v);
    ok((await texto()).includes("somado de "+r+" mL")&&(await texto()).includes("até "+(r===80?2:6)+" h"),"preparo "+r);
  }
  await sel("objetivo","pcp");ok(!await texto()&&!await p.isVisible("#atb-intervalo"),"mistura entre modos");
  for(const [v,t] of [["medio","12 h"],["baixo","24 h"],["hd","após hemodiálise"],["outro","Sem conta"]]){
    await sel("rim",v);ok(!await p.isVisible("#atb-intervalo")&&(await texto()).includes(t)&&!/900 mg/.test(await texto()),"renal "+v);
  }
  await sel("rim","acima");await sel("intervalo","8");
  ok(/900 mg/.test(await texto())&&/18,75 mL/.test(await texto()),"volume permitido "+await texto());
  await sel("intervalo","6");
  ok(/960 mg/.test(await texto())&&!/18,75 mL/.test(await texto()),"alerta limite EUA");
  await cabe();await sel("rim","hd");ok(!/960 mg/.test(await texto())&&!await p.inputValue("#atb-intervalo"),"reset em diálise");
},320);

caso("orais","doxiciclina, sem presumir a forma ou a seringa",async({p,ok,abrir,botao})=>{
  await abrir("Doxiciclina — febre maculosa","ped",25,72);
  const box=p.locator("#det .medidaOral input");
  ok(await botao("+ Receita").isDisabled()&&/5,5 mL \(55 mg\)/.test(await p.innerText("#det .medidaOral")),"fração");
  await box.check();await botao("+ Receita").click();
  ok(/100 mg em 10 mL.*5,5 mL/.test(await p.inputValue("#rxTexto")),"preparo de Campinas");
  await p.fill("#peso","25.5");
  ok(!await box.isChecked()&&!/5,5 mL/.test(await p.inputValue("#rxTexto"))&&/arredondamento/.test(await p.innerText("#det .medidaOral")),"peso alterado");
  await p.fill("#peso","45");ok(!await box.count()&&!/dar imediatamente/i.test(await p.inputValue("#rxTexto")),"inteiro");
},320);
caso("orais","aciclovir oral, indicação e teto por tomada",async({p,ok,abrir,botao})=>{
  const box=p.locator("#det .medidaOral input");
  for(const [n,mg,dias] of [["Aciclovir — gengivoestomatite herpética",200,7],["Aciclovir — varicela",800,5]]){
    await p.evaluate(()=>limparPaciente());await abrir(n,"ped",45,160);
    const dose=p.locator("#det .conferirRx");
    ok(!await dose.isChecked()&&await botao("+ Receita").isDisabled(),"pré-seleção "+n);
    await dose.check();
    ok(await botao("+ Receita").isDisabled()&&/função renal/.test(await p.innerText("#det .medidaOral")),"contraindicações");
    await box.check();await botao("+ Receita").click();
    const t=await p.inputValue("#rxTexto");
    ok(t.includes(mg/40+" mL ("+mg+" mg)")&&t.includes(dias+" dias"),t);
    await p.fill("#peso","36");
    ok(!await p.locator("#det .medidaOral input:checked").count()&&!(await p.inputValue("#rxTexto")).includes(mg+" mg)"),"peso mudou");
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"largura");
  }
},320);

caso("epilepsia","lamotrigina, comprimido disponível, idade e ajuste por peso",async({p,ok,abrir,botao})=>{
  await abrir("Lamotrigina","ped",40,100);
  const escolher=()=>p.locator("#det .opcoesRx input").first().check();
  const box=p.locator('#det .medidaOral input');
  await escolher();
  ok(await botao("+ Receita").isDisabled()&&/Alvo por peso de 6 mg.*5 mg por tomada/.test(await p.innerText("#det .medidaOral")),"dispersível de 5 mg");
  await box.check();
  ok(!await botao("+ Receita").isDisabled(),"esquema possível");
  await p.fill("#peso","60");await escolher();
  ok(!await box.count()&&await botao("+ Receita").isDisabled()&&/unidade mais próxima/.test(await p.innerText("#det")),"9 mg");
  await p.fill("#peso","67");await escolher();
  ok(!await box.isChecked()&&/10 mg por tomada/.test(await p.innerText("#det .medidaOral")),"mudança de peso");
  await p.fill("#idade","156");await escolher();
  ok(!await box.isChecked()&&/25 mg/.test(await p.innerText("#det .medidaOral")),"adolescente");
  await abrir("Clobazam","ped",20,120);
  ok(await botao("+ Receita").isDisabled()&&/Cellera/.test(await p.innerText("#det")),"Nova titular do clobazam");
},320);

caso("prazos","duração vinculada ao atendimento, indicação e dose de fexofenadina",async({p,ok,abrir,botao})=>{
  await abrir("Fexofenadina","ped",10,20,0);
  const prazo=p.locator("#det #dias-P072"),box=p.locator("#det .medidaOral input"),texto=()=>p.inputValue("#rxTexto");
  ok(await prazo.inputValue()===""&&await botao("+ Receita").isDisabled(),"sem prazo automático");
  await prazo.selectOption("4");
  ok(await botao("+ Receita").isDisabled()&&/urticária/.test(await p.innerText("#det .medidaOral")),"confirmar indicação");
  await box.check();await botao("+ Receita").click();
  ok(/urticária.*2,5 mL.*4 dias/.test(await texto()),"receita do caso");
  await prazo.selectOption("1");
  ok(!await box.isChecked()&&!/2,5 mL/.test(await texto()),"também reconfirmar indicação após mudar o prazo");
  await box.check();
  ok(/por 1 dia\./.test(await texto()),"singular");
  await p.fill("#peso","11");await p.fill("#peso","10");
  ok(await prazo.inputValue()===""&&!/2,5 mL/.test(await texto()),"voltar ao peso anterior não restaura a duração");
  await prazo.selectOption("15");await p.fill("#idade","22");await p.fill("#idade","20");
  ok(await prazo.inputValue()==="","idade");
  await prazo.selectOption("15");
  await p.evaluate(()=>limparPaciente());
  ok(!await p.evaluate(()=>Object.keys(prazosPed).length),"limpar paciente");
},320);
caso("prazos","sobreposição aos 12 anos e xarope de acebrofilina",async({p,ok,abrir,botao})=>{
  await abrir("Acebrofilina","ped",41,144,0);
  const prazo=p.locator("#det #dias-P069"),box=p.locator("#det .medidaOral input");
  await prazo.selectOption("3");
  ok(await botao("+ Receita").isDisabled()&&/50 mg, não 100 mg/.test(await p.innerText("#det .medidaOral")),"frasco pediátrico");
  await box.check();
  await p.locator("#det select").first().selectOption("1");
  ok(await prazo.inputValue()===""&&await botao("+ Receita").isDisabled(),"trocou o produto");
  await prazo.selectOption("2");
  ok(!await box.isChecked()&&/100 mg/.test(await p.innerText("#det .medidaOral")),"novo frasco");
  await box.check();await botao("+ Receita").click();
  ok(/10 mL \(100 mg\) do xarope de 10 mg\/mL.*por 2 dias/.test(await p.inputValue("#rxTexto")),"concentração e dose");
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"largura");
},320);

caso("inalacao","propionato nasal aos 12, diretriz e frasco",async({p,abrir,botao,ok})=>{
  await abrir("Fluticasona spray nasal","ped",40,144,1);
  const box=p.locator("#det .medidaOral input");
  ok(/consenso brasileiro/.test(await p.innerText("#det .medidaOral"))&&await botao("+ Receita").isDisabled(),"sem consentimento automático");
  await box.check();await botao("+ Receita").click();
  const t=await p.inputValue("#rxTexto");
  ok(t.includes("Propionato de fluticasona 50")&&t.includes("2 jatos em cada narina")&&!t.includes("27,5 mcg"),"apresentação nasal");
  await p.fill("#idade","145");
  ok(!await box.isChecked()&&!/2 jatos/.test(await p.inputValue("#rxTexto")),"revalidar idade");
},320);
caso("inalacao","manutenção aos 5 anos exige técnica e plano",async({p,abrir,botao,ok})=>{
  for(const [n,expr] of [["Formoterol + budesonida 6 + 100 mcg","Turbuhaler 6/100 de 12 em 12 horas"],["Beclometasona spray — manutenção","1 jato (50 mcg)"]]){
    await p.evaluate(()=>limparPaciente());await abrir(n,"ped",19,60);
    await p.locator("#det .conferirRx").check();
    ok(await botao("+ Receita").isDisabled(),"dispositivo sem confirmação");
    await p.locator("#det .medidaOral input").check();
    await botao("+ Receita").click();
    ok((await p.inputValue("#rxTexto")).includes(expr),"plano "+n);
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"largura");
  }
},320);

caso("digestivo","racecadotrila sem botão de prescrição e sem marca de adulto",async({p,ok,abrir,botao})=>{
  await abrir("Racecadotrila","ped",14,48);
  const texto=()=>p.innerText("#det .card.med");
  ok(!(await botao("+ Receita").count())&&!(await botao("+ Conduta").count())&&!(await p.locator("#det .acoes2 select").count()),"bloqueio real");
  ok((await texto()).includes("ultrapassaria")&&(await texto()).includes("não usar antidiarreicos")&&!(await texto()).includes("Nomes comerciais: Tiorfan, Avide"),"14 kg");
  await p.fill("#peso","15");
  ok((await texto()).includes("somam 90 mg")&&/Tabela da bula/i.test(await texto())&&!(await botao("+ Receita").count()),"15 kg");
},320);
caso("digestivo","macrogol não duplica o regime sem nova decisão",async({p,ok,abrir,botao})=>{
  await abrir("Macrogol 3350","ped",32.81,112);
  await p.locator("#det .conferirRx").check();await botao("+ Receita").click();
  const t=()=>p.inputValue("#rxTexto");
  ok(/14 g em 125 mL.*1 vez ao dia/.test(await t()),"1 envelope");
  await p.fill("#peso","32.82");
  const escolha=p.locator("#det .conferirRx");
  ok(!await escolha.isChecked()&&await p.evaluate(()=>travasRx.length===1),"mudança de manutenção sem confirmar");
  await escolha.check();
  ok(!/12 em 12 horas/.test(await t())&&/2 envelopes/.test(await p.innerText("#det .medidaOral")),"sem duplicar");
  await p.check("#det .medidaOral input");
  ok(/14 g em 125 mL.*12 em 12 horas/.test(await t()),"2 envelopes");
  await p.fill("#peso","65.63");ok(!/12 em 12 horas/.test(await t()),"fora do limite");
},320);
caso("digestivo","escopolamina em gotas e diarreia",async({p,ok,abrir,botao})=>{
  await abrir("Escopolamina gotas","ped",20,72);
  await p.locator("#det .conferirRx").check();
  ok(await botao("+ Receita").isDisabled(),"sem duração predefinida");
  await p.selectOption("#det #dias-P135","1");await botao("+ Receita").click();
  ok(/12 gotas \(6 mg\).*1 dia\..*diarreia/.test(await p.inputValue("#rxTexto")),"menor dose inteira do intervalo e alerta");
  await p.fill("#idade","3");
  ok(!/Dar \d+ gotas/.test(await p.inputValue("#rxTexto"))&&await p.isDisabled("#det #dias-P135"),"sem cálculo aos 3 meses");
},320);

caso("vinculo","recusar peso ou idade inválida sem reaproveitar a conferência IV",async({p,ok,abrir})=>{
  const box=p.locator("#det .conferenciaIV");
  for(const n of ["Fenitoína","Manitol 20%","Pralidoxima","Azul de metileno","Polimixina B","Sulfametoxazol + trimetoprima injetável"]){
    await abrir(n,"adu",70,540);
    ok(await box.isVisible(),"cartão válido "+n);
    for(const [campo,x,v] of [["idade","13a","540"],["idade","1.2.3","540"],["peso","75kg","70"],["peso","301","70"],["peso","29","70"],["idade","215","540"]]){
      if(campo==="idade")await p.evaluate(()=>editarPerfil());
      const alvo=campo==="idade"?"#anosCaso":"#peso";
      await p.fill(alvo,x);
      ok(!await box.count()&&!!await p.locator("#det .alert.danger").count(),n+" recebeu "+x);
      await p.fill(alvo,v);
      ok(await box.isVisible()&&!await box.locator("select").first().inputValue(),n+" manteve a escolha");
    }
  }
},320);
caso("vinculo","troca de faixa etária depois de emitir receita de manutenção",async({p,abrir,ok,botao})=>{
  const texto=()=>p.inputValue("#rxTexto"),s=p.locator("#det .conferirRx");
  for(const n of ["Beclometasona spray — manutenção","Formoterol + budesonida 6 + 100 mcg"]){
    await p.evaluate(()=>limparPaciente());await abrir(n,"ped",19,71);
    await s.check();await p.check("#det .medidaOral input");await botao("+ Receita").click();
    ok(/Aplicar 1 jato|Fazer 1 inalação/.test(await texto()),"sem linha inicial "+n);
    await p.fill("#idade","72");
    ok(!await s.isChecked()&&!/Aplicar|Fazer/.test(await texto())&&await p.evaluate(()=>travasRx.length===1),"trocou a conduta sem nova confirmação "+n);
    await s.check();
    ok(/Aplicar 2 jatos|Fazer 1 inalação/.test(await texto())&&await p.evaluate(()=>!travasRx.length),"nova linha "+n);
    await p.fill("#peso","20");await p.fill("#peso","19");
    ok(!await s.isChecked()&&!/Aplicar|Fazer/.test(await texto())&&await p.evaluate(()=>travasRx.length===1),"reutilizou escolha anterior "+n);
  }
},320);

caso("formulacao","a referência acompanha a apresentação, mantendo a busca comercial",async({p,ok,abrir})=>{
  const casos=[
    ["Acetilcisteína",["Fluimucil","Eurofarma","Fluimucil","Fluimucil"]],
    ["Aciclovir — varicela",["HPMix","Zovirax","Novartis"]],
    ["Aciclovir — gengivoestomatite herpética",["HPMix","Zovirax"]],
    ["Acebrofilina",["Brondilat","Eurofarma"]],
    ["Fluticasona spray nasal",["Avamys","Flixonase"]]
  ];
  for(const [n,refs] of casos){
    await abrir(n,"ped",24,100);
    const a=p.locator('#det select[aria-label^="Apresentação de"]');
    for(let k=0;k<refs.length;k++){
      await a.selectOption(String(k));
      const r=p.locator("#det .bulaAp");
      ok(await r.count()===1&&(await r.innerText()).includes(refs[k])&&!(await p.locator("#det .marcas").count()),n+" · "+k);
      ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"largura "+n);
    }
  }
  ok(await p.evaluate(()=>marcasDe(MEDS.find(x=>x.nome==="Fluticasona spray nasal")).includes("Flixonase")),"perdeu a busca de marca");
},320);
