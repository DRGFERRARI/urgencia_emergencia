/* Casos inteiramente fictícios. Execução direta com Node e Playwright.
   As relações conhecidas abaixo são independentes das funções do aplicativo. */
const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict"), path=require("node:path");
const url=process.env.URL_TESTE||require("node:url").pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor=process.env.WEBKIT?webkit:chromium;
let n=0;
function eq(a,b,m){assert.deepEqual(a,b,m);n++;}
function ok(a,m){assert.ok(a,m);n++;}
function contem(a,r,m){assert.match(a,r,m);n++;}
const cenarios=[];
function caso(t,f,larguras=[390,1366]){cenarios.push({t,f,larguras});}
async function abrir(p,largura){
  p.setDefaultTimeout(4000);
  const falhas=[];
  p.on("pageerror",e=>falhas.push(e.message));
  await p.route(/^https?:/,r=>{falhas.push("rede: "+r.request().url());return r.abort()});
  await p.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>{window.textoCopiado=s;}}}));
  await p.goto(url);await p.context().setOffline(true);
  if(await p.isVisible("#irDireto"))await p.click("#irDireto");
  return falhas;
}
async function rodar(){
 const b=await motor.launch();
 try{
  for(const {t,f,larguras} of cenarios)for(const largura of larguras){
    if(process.env.CASO&&!t.includes(process.env.CASO))continue;
    const p=await b.newPage({viewport:{width:largura,height:largura<400?770:890},colorScheme:largura<600?"dark":"light",hasTouch:largura<=1024});
    try{
      const falhas=await abrir(p,largura);
      await f(p,largura);
      eq(falhas,[]);
      console.log("OK",largura,t);
    }catch(e){console.error("FALHA",largura,t);throw e;}
    finally{await p.close();}
  }
  assert(n>0);console.log("OK",n,"verificações de sódio e osmolaridade em",motor.name());
 }finally{await b.close();}
}
const dados={na:"128",glicose:"600",extra:"60"};
async function comparar(p,v){
 return p.evaluate(v=>{
   const e=ESCALAS.find(x=>x.id==="sodio");
   if(!e)return null;
   const r={}; e.itens.forEach((it,k)=>{if(v[it.id]!=null)r[k]=v[it.id]});
   escSel[e.id]=r;
   return escResultado(e);
 },v);
}
async function adulto(p){
 await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#idade","40");
}
async function iniciar(p){await adulto(p);await p.click("#modoEsc");await p.click("#abrirSodio")}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente())}
async function preencher(p,d=dados){for(const [k,v] of Object.entries(d))await p.fill("#sod-"+k,String(v))}
const texto=(p,s="#escRes")=>p.innerText(s);
caso("versão igual no rodapé, download, metadados e aviso local",async p=>{
 const versao=await p.getAttribute("meta[name=version]","content");
 ok((await p.textContent("#avisoOffline")).includes(versao));
 eq(await p.getAttribute("#baixarOffline","download"),"Dose e Conduta - "+versao+".html");
 ok((await p.textContent("body")).includes("versão "+versao+" · Catálogo"));
},[390]);
caso("empates decimais na tela, Ficha e cópia",async p=>{
 await iniciar(p);
 for(const [na,glicose,id,valor] of [
   ["120,05","200","katz","121,7"],["120,07","220","hillier","123"],
   ["120,02","207,18","efetiva","251,6"],["120,02","207,18","total","261,6"]
 ]){
   await preencher(p,{na,glicose,extra:"60"});
   eq((await texto(p,"#sod-"+id)).split(" ")[0],valor);
   ok((await p.textContent("#escLinha")).includes(valor+" "));
   await p.check("#conferirSodio");await p.click("#escCopiar");
   ok((await p.evaluate(()=>window.textoCopiado)).includes(valor+" "));
 }
},[390]);
caso("fatores, glicose abaixo do referencial e unidades de ureia",async p=>{
 const r=await comparar(p,dados);
 ok(r?.ok,"calculadora de sódio ausente ou sem resultado");
 eq([r.katz,r.hillier],[136,140]);ok(Math.abs(r.efetiva-289.3333333333333)<1e-9);
 ok(Math.abs(r.total-299.3333333333333)<1e-9);
 const b=await comparar(p,{...dados,extra:"28",exame:1});eq(b.total,r.total);
 contem(b.linha,/BUN 28 mg\/dL/);contem(r.linha,/Ureia 60 mg\/dL/);
 for(const [g,n1,n2] of [[90,null,null],[100,null,null],[101,128.016,128.024],[300,131.2,132.8],[400,132.8,135.2],[401,132.816,135.224],[500,134.4,137.6]]){
   const a=await comparar(p,{na:128,glicose:g});
   ok(a.ok);eq(a.total,null);ok(Math.abs(a.efetiva-(256+g/18))<1e-10);
   if(n1!=null){ok(Math.abs(a.katz-n1)<1e-8);ok(Math.abs(a.hillier-n2)<1e-8)}
   else {eq([a.katz,a.hillier],[null,null]);ok(!a.linha.includes("fator 1,6"))}
 }
 const d=await comparar(p,{na:"139,5",glicose:"190.5",extra:"33,50"});
 ok(d.ok);ok(Math.abs(d.efetiva-289.5833333333333)<1e-9);ok(Math.abs(d.total-295.1666666666667)<1e-8);
},[390]);
caso("limites técnicos, entradas incompletas e valores não numéricos",async p=>{
 for(const [k,lo,hi] of [["na",50,230],["glicose",1,3000],["extra",1,1200]]){
  for(const v of [lo,hi])ok((await comparar(p,{...dados,[k]:v})).ok,k+" "+v);
  for(const v of [lo-.01,hi+.01,"0","0,00","+",-3,"1.000","1,000","1.000,0","1e2","5 4","-","NaN","∞","123mg","00120","100,","12٫3","１２８"]){
    const r=await comparar(p,{...dados,[k]:v});ok(!r.ok&&!r.linha,k+" "+v);
  }
 }
 for(const v of [{},{na:"128"},{glicose:"600"},{...dados,extra:561,exame:1}])ok(!(await comparar(p,v)).ok);
},[390]);
caso("conferência, troca de exame, prévia e cópia",async p=>{
 await iniciar(p);await preencher(p);
 for(const [id,v] of [["katz","136"],["hillier","140"],["efetiva","289,3"],["total","299,3"]])ok((await texto(p,"#sod-"+id)).includes(v),id);
 ok(await p.isDisabled("#escFicha"));ok(await p.isDisabled("#escCopiar"));
 await p.check("#conferirSodio");await p.fill("#horaMedida","01:25");ok(await p.isDisabled("#escCopiar"));
 await p.check("#conferirSodio");await p.click("#escCopiar");const l=await p.evaluate(()=>window.textoCopiado);
 for(const parte of ["128","600 mg/dL","1,6","2,4","136","140","Ureia 60","289,3","299,3","01:25"])ok(l.includes(parte),parte);
 await p.selectOption("#sod-exame","bun");eq(await p.inputValue("#sod-extra"),"");ok(await p.isDisabled("#escFicha"));ok(!await p.isVisible("#sod-total"));ok(!await p.isChecked("#conferirSodio"));
 await preencher(p,{extra:"28"});ok((await texto(p,"#sod-total")).includes("299,3"));
 await p.check("#conferirSodio");await preencher(p,{extra:"1.000"});ok(await p.isDisabled("#escFicha"));eq(await p.locator("#sod-katz").count(),0);ok(!(await texto(p)).includes("299,3"));
 await preencher(p,{extra:"",glicose:"90"});eq(await p.locator("#sod-katz").count(),0);contem(await texto(p),/sem correção/i);ok(await p.isVisible("#sod-efetiva"));
 await p.click("#escLimpar");eq(await p.inputValue("#sod-na"),"");eq(await p.inputValue("#sod-extra"),"");eq(await p.inputValue("#horaMedida"),"");eq(await p.inputValue("#sod-exame"),"ureia");
});
caso("busca, perfil, fixados e retorno pelo cartão",async p=>{
 await adulto(p);
 for(const q of ["sódio corrigido","sodio","osmolaridade","osmolalidade","osmolaridade total","osmolalidade total","glicose","tonicidade","Na corrigido","hiperglicemia"]){
  await busca(p,q);eq(await p.locator("#lista .atalho").filter({hasText:/sódio e osmolaridade/i}).count(),1,q);
 }
 await p.locator("#lista .atalho").filter({hasText:/sódio e osmolaridade/i}).click();ok(await p.isVisible("#sod-na"));await p.click('[data-favorito="esc:sodio"]');
 await busca(p,"");eq(await p.locator('[data-fixo="esc:sodio"]').count(),1);eq(await p.locator("#abrirSodio").count(),0);
 await p.click('[data-fixo="esc:sodio"]');await preencher(p);
 await p.click('[data-favorito="esc:sodio"]');await busca(p,"");eq(await p.locator('[data-fixo="esc:sodio"]').count(),0);
 eq(await p.locator("#abrirSodio").count(),1);await p.click("#abrirSodio");eq(await p.inputValue("#sod-na"),"128");
});
caso("texto colado manualmente antes do primeiro envio",async p=>{
 await iniciar(p);await preencher(p);await p.fill("#horaMedida","01:33");await p.check("#conferirSodio");await p.click("#escCopiar");
 const linha=await p.evaluate(()=>window.textoCopiado);
 await p.click("#modoFicha");await p.fill("#f-esc",linha);await p.fill("#f-busca-med","osmolar");await p.click('#f-res [data-escala="sodio"]');
 await p.check("#conferirSodio");await p.click("#escFicha");
 ok(await p.isVisible("#coletaJaInserida"));eq(await p.evaluate(()=>ficha.esc),linha);
 await p.fill("#horaMedida","01:48");ok(!await p.isVisible("#coletaJaInserida"));ok(await p.isDisabled("#escFicha"));
 await p.check("#conferirSodio");await p.click("#escFicha");eq((await p.inputValue("#f-esc")).split("\n").length,2);
});
caso("registro, duplicação, correção, limpeza e privacidade",async p=>{
 await adulto(p);await p.click("#modoFicha");await p.fill("#f-hd","SUPOSIÇÃO FICTÍCIA");
 const entrar=async()=>{await p.fill("#f-busca-med","osmolar");await p.click('#f-res [data-escala="sodio"]')};
 const enviar=async h=>{await p.fill("#horaMedida",h);await p.check("#conferirSodio");await p.click("#escFicha")};
 await entrar();await preencher(p);await enviar("11:00");
 const linha=await p.inputValue("#f-esc");contem(linha,/136/);contem(linha,/11:00/);
 eq(await p.inputValue("#f-hd"),"SUPOSIÇÃO FICTÍCIA");eq(await p.inputValue("#f-cd"),"");eq(await p.evaluate(()=>contaSel()),0);
 await entrar();eq(await p.inputValue("#sod-na"),"");eq(await p.inputValue("#sod-extra"),"");
 await preencher(p,{...dados,na:"128,0"});await enviar("11:00");await p.click("#novaMedida");ok(await p.isVisible("#sodioDuplicada"));
 await p.fill("#horaEscala","11:45");await p.click("#novaMedida");eq((await p.inputValue("#f-esc")).split("\n").length,2);
 await entrar();await preencher(p,{...dados,extra:"72"});await enviar("");await p.click("#corrigirMedida");const linhas=(await p.inputValue("#f-esc")).split("\n");
 eq(linhas.length,2);eq(linhas[0],linha);contem(linhas[1],/Ureia 72.*11:45/);
 const st=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));ok(!/SUPOSIÇÃO|11:45|Ureia 72/.test(st));
 await p.evaluate(()=>limparPaciente());eq(await p.evaluate(()=>[ficha.esc||"",Object.keys(escSel).length]),["",0]);
});
caso("perfil ausente ou incompatível e idade inválida",async p=>{
 await p.click("#modoEsc");await p.click("#abrirSodio");await preencher(p);
 ok(await p.isDisabled("#escFicha"));ok(!await p.isVisible("#sod-efetiva"));await p.click("#sodUsarAdulto");
 await preencher(p);ok(await p.isVisible("#sod-efetiva"));
 await p.click("#modoAdu");await p.fill("#idade","15");await p.click("#modoEsc");await busca(p,"osmolaridade");await preencher(p);
 ok(await p.isDisabled("#conferirSodio"));ok(!await p.isVisible("#sod-katz"));
},[390]);
caso("pediatria não libera resultados",async p=>{
 await p.click("#modoPed");await p.fill("#idade","9");await p.click("#modoEsc");eq(await p.locator("#abrirSodio").count(),0);await busca(p,"sodio corrigido");await preencher(p);
 ok(await p.isDisabled("#conferirSodio"));ok(!await p.isVisible("#sod-efetiva"));
},[390]);
caso("dimensões, toque e texto de fontes",async(p,w)=>{
 await iniciar(p);await preencher(p,{na:"135,55",glicose:1111,extra:1000});await p.click("#sodFormulas summary");
 eq(await p.locator("#sodFormulas a").count()>=4,true);
 const problemas=await p.evaluate(()=>{
  const ruim=[];
  if(document.documentElement.scrollWidth>innerWidth+1)ruim.push("página");
  for(const c of document.querySelectorAll('.sodio :is(summary,button,select,label,div,strong,input,output)')){
    if(!c.getClientRects().length||c.closest('details:not([open])')&&!c.matches("summary"))continue;
    const r=c.getBoundingClientRect();
    if(c.clientWidth>0&&c.scrollWidth>c.clientWidth+2)ruim.push(c.id||c.className||c.tagName);
    if(c.matches('button,select,input:not([type=checkbox]),.gasConfere')&&r.height<43.9)ruim.push("toque "+(c.id||c.tagName));
  }return ruim;
 });eq(problemas,[],w+" "+problemas.join(","));
},[320,375,440,768,1024,1366]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
