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
