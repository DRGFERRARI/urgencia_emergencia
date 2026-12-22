/* Casos fictícios e contratos de segurança. node tests/plantao.test.js [grupo] */
const { chromium, webkit } = require("playwright");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname, "../index.html")).href;
const casos = [];
function caso(grupo, nome, teste, width=1366) { casos.push({grupo,nome,teste,width}); }
async function rodar() {
  const b = await (process.env.WEBKIT ? webkit : chromium).launch();
  let n = 0, ruins = 0;
  try {
    for (const t of casos.filter(t => !process.argv[2] || t.grupo === process.argv[2])) {
      const p = await b.newPage({viewport:{width:t.width,height:900}}), erros=[];
      p.on("pageerror", e => erros.push(e.message)); p.setDefaultTimeout(2600);
      try {
        await p.goto(url); await p.waitForFunction(()=>typeof render==="function");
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
      if(!b?.disabled)erros.push(m.nome);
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
  await abrir("Carbamazepina","ped");await botao("+ Receita").click();
  ok(await p.locator("#rxExtras button").count()>=1,"faltou controle especial");
  for(const v of ["0","1 4","","216"]){
    await p.fill("#idade",v);
    ok(!await p.locator("#copiarRx:enabled,#rxExtras button:enabled").count(),"cópia com idade "+v);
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
  ok(!/4:1/.test(await p.locator("#det .pslinha").textContent()),"mistura automática");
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
  ok(/30 MG IV/.test(await linha()) && /100 MG SC/.test(await linha()),"primeiras doses antes dos 75");
  await p.evaluate(()=>limparPaciente());await abrir("Enoxaparina","adu",120,960);ok(await trava(),"Novo reaproveitou ramo anterior");
});

caso("clinica","confirmar os restantes, desfazer e enviar a ressalva",async({p,ok})=>{
  await p.click("#modoEsc");await p.fill("#busca","qsofa");
  await p.locator('#rol [data-id="qsofa"]').click();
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
