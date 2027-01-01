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
  assert(n>0);console.log("OK",n,"verificações de CID-10 em",motor.name());
 }finally{await b.close();}
}
// Todos os casos são fictícios. O teste não usa a área de transferência real.
const busca=async(p,q)=>{await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente())};
const ficha=async p=>{await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#idade","40");await p.click("#modoFicha")};
const abrirCID=async(p,q="")=>{await p.click("#cidHd");if(q)await p.fill("#cidBusca",q)};
const linha=c=>'#cidResultados [data-cid="'+c+'"]';
const ver=async(p,c)=>{await p.click(linha(c));eq(await p.getAttribute("#cidDetalhe","data-codigo"),c)};
const escolher=async(p,c)=>{await p.fill("#cidBusca",c);await ver(p,c)};
caso("fonte, abrangência, nomes, referências e hierarquia",async p=>{
 const raw=await p.textContent("#dadosCid10",{timeout:900});
 ok(raw,"tabelas locais ausentes");
 const {registros,capitulos,grupos}=JSON.parse(raw);
 eq(capitulos.length,22);eq(grupos.length,277);eq(registros.length,14456);
 eq(registros.filter(([, ,f])=>f.includes("!")).length,82);
 eq(registros.filter(([, ,f])=>f.includes("E")).length,10);
 const dic=new Map(registros.map(v=>[v[0],v]));eq(dic.size,registros.length);
 for(const [k,nome,flags] of registros){
  ok(/^[A-Z]\d{2,4}$/.test(k)&&nome.trim().length>0&&!/[\u0000-\u001f\uFFFD\u4e00-\u9fff<|]/.test(nome),k);
  ok(capitulos.filter(([de,ate])=>k.slice(0,3)>=de&&k.slice(0,3)<=ate).length===1,k);
  ok(grupos.some(([de,ate])=>k.slice(0,3)>=de&&k.slice(0,3)<=ate),k);
  ok(k.length===3||dic.has(k.slice(0,-1)),k);
  ok(typeof flags==="string"&&/^[DMABO]/.test(flags),k);
 }
 for(const [k,re] of [["I10",/Hipertensão essencial/],["J189",/Pneumonia não especificada/i],["E119",/sem complicações/i],["N181",/renal crônica.*1/i],["A97",/dengue/i],["U071",/COVID-19, vírus identificado/i],["B1809",/phase/i],["U069",/Zika/i],["X599",/outro traumatismo/i],["O930",/Morte materna/i],["U92",/Covid/i],["N975",/Infertilidade/],["U089",/COVID-19/i],["P354",/Zika/],["I480",/fibrilação atrial paroxística/i],["Z000",/Exame médico geral/]])contem(dic.get(k)[1],re,k);
 for(const k of ["A90","A91","I840","K359","N180","R501","M723"])ok(dic.get(k)[2].includes("!"),k);
 for(const k of ["I10","R51","U071","Z000","Z760","N181","W190"])ok(!dic.get(k)[2].includes("!"),k);
 ok(dic.get("G01")[2].includes("*"));ok(dic.get("A170")[2].includes("+"));contem(dic.get("A170")[3],/G01/);
 eq(await p.evaluate(()=>typeof catalogoCID==='undefined'||!catalogoCID),true,"o índice não deve ser construído na partida");
},[390]);

caso("consulta por código, descrição e atalho sem decidir diagnóstico",async p=>{
 await ficha(p);await abrirCID(p);
 eq(await p.locator("#cidResultados [data-cap]").count(),22);ok(await p.isVisible("#cidFontes"));
 for(const [q,c] of [["J18.9","J189"],["j189","J189"],["J 18 . 9","J189"],["CID-10 J18.9","J189"],["i10","I10"],["B18.09","B1809"],["hipertensao essencial","I10"],["hipertensão essencial","I10"],["HAS","I10"],["TEP","I26"],["falta de ar","R060"],["ITU","N390"],["dor de cabeça","R51"],["IAM","I21"],["AVC","I64"],["infarto miocardio","I21"],["pneumonia não especificada","J189"],["COVID-19","U071"],["Septicemia não especificada","A419"],["septicemia por salmonela","A021"],["DM2","E11"]]){
  await p.fill("#cidBusca",q);ok(await p.isVisible(linha(c)),q+" não retornou "+c);
  eq(await p.locator("#cidDetalhe").count(),0);
 }
 await p.fill("#cidBusca","pneumonia");ok((await p.locator("#cidResultados [data-cid]").count())>=20);
 ok(await p.isVisible("#cidMais"));const n=await p.locator("#cidResultados [data-cid]").count();await p.click("#cidMais");
 ok((await p.locator("#cidResultados [data-cid]").count())>n);
 eq(await p.evaluate(()=>ficha.hd||""),"");
 for(const t of ["J18.99","I10.0","J1899","J18..9","J18.9X","J18.900","Z99.999","<svg onload=alert(1)>","qzxw"]){
  await p.fill("#cidBusca",t);eq(await p.locator("#cidResultados [data-cid]").count(),0,t);
  ok(await p.isVisible("#cidVazio"));
 }
 await p.click("#cidLimpar");eq(await p.locator("#cidResultados [data-cap]").count(),22);
});
caso("capítulos, grupos, categorias e busca dentro do grupo",async p=>{
 await ficha(p);await abrirCID(p);await p.click('#cidResultados [data-cap="J00"]');
 ok(await p.isVisible('#cidResultados [data-grupo="J09-J18"]'));
 await p.click('#cidResultados [data-grupo="J09-J18"]');await ver(p,"J18");
 ok(await p.isVisible('#cidDetalhe [data-cid="J189"]'));eq(await p.locator("#cidAdicionar").count(),0);
 await p.click('#cidDetalhe [data-cid="J189"]');eq(await p.getAttribute("#cidDetalhe","data-codigo"),"J189");
 await p.click("#cidVoltar");eq(await p.getAttribute("#cidDetalhe","data-codigo"),"J18");
 await p.click("#cidVoltar");ok(await p.isVisible(linha("J18")));
 await p.fill("#cidBusca","I10");ok(!await p.isVisible(linha("I10")));await p.click("#cidTudo");ok(await p.isVisible(linha("I10")));
 await p.keyboard.press("Escape");ok(!await p.isVisible("#cid10"));eq(await p.inputValue("#f-hd"),"");
});
caso("cópia isolada e inclusão confirmada na hipótese preservam o atendimento",async p=>{
 await ficha(p);
 await p.fill("#f-hd","Hipótese fictícia");await p.fill("#f-cd","Manter anotação de teste");await p.fill("#f-esc","Exame fictício");
 await p.fill("#f-busca-med","pneumonia");await p.click('#f-res [data-util="cid10"]');
 eq(await p.inputValue("#cidBusca"),"pneumonia");await escolher(p,"J189");
 ok(await p.isDisabled("#cidAdicionar"));await p.click("#cidCopiar");eq(await p.evaluate(()=>window.textoCopiado),"J18.9");
 eq(await p.inputValue("#f-hd"),"Hipótese fictícia");await p.check("#cidConferi");
 await p.click("#cidVoltar");await ver(p,"J189");ok(!await p.isChecked("#cidConferi"));
 await p.check("#cidConferi");await p.click("#cidAdicionar");
 const hd=await p.inputValue("#f-hd");ok(hd.startsWith("Hipótese fictícia"));contem(hd,/J18\.9.*Pneumonia não especificada/i);
 eq(await p.inputValue("#f-cd"),"Manter anotação de teste");eq(await p.inputValue("#f-esc"),"Exame fictício");eq(await p.inputValue("#f-busca-med"),"pneumonia");
 eq(await p.evaluate(()=>[ficha.eventos.length,contaSel()]),[0,0]);contem(await p.evaluate(()=>textoFicha()),/J18\.9/);
 await abrirCID(p);await escolher(p,"J189");ok(await p.isDisabled("#cidAdicionar"));contem(await p.innerText("#cidDetalhe"),/já consta/i);
 await p.click("#cid10Fechar");await abrirCID(p);await escolher(p,"I10");await p.check("#cidConferi");await p.click("#cidAdicionar");
 const hd2=await p.inputValue("#f-hd");ok(hd2.startsWith(hd));eq((hd2.match(/J18\.9/g)||[]).length,1);contem(hd2,/I10.*Hipertensão essencial/);
 await p.fill("#f-hd","Texto manual (j189)");await abrirCID(p);await escolher(p,"J189");ok(await p.isDisabled("#cidAdicionar"));await p.click("#cid10Fechar");
 eq(await p.inputValue("#f-hd"),"Texto manual (j189)");
});
caso("históricos e manifestações não se tornam diagnóstico primário",async p=>{
 await ficha(p);await abrirCID(p);
 for(const c of ["A90","K359","G01","U99","N180"]){
   await escolher(p,c);ok(!await p.isVisible("#cidAdicionar")||await p.isDisabled("#cidAdicionar"),c);
   contem(await p.innerText("#cidDetalhe"),c==="U99"?/reservado para consulta/i:c==="G01"?/manifestação/i:/histórico/i);await p.click("#cidVoltar");
 }
 await escolher(p,"A170");contem(await p.innerText("#cidDetalhe"),/G01/);await p.click("#cidVoltar");
 await escolher(p,"U071");contem(await p.innerText("#cidDetalhe"),/Ministério da Saúde/);await p.click("#cidVoltar");
 await escolher(p,"Z227");contem(await p.innerText("#cidDetalhe"),/fora da tabela brasileira|ausente da tabela principal/i);
 eq(await p.inputValue("#f-hd"),"");
},[390]);
caso("atalhos nas duas bibliotecas, filtros, limpeza e persistência mínima",async p=>{
 await p.click("#modoPed");await p.fill("#peso","24");await p.fill("#idade","8");
 await busca(p,"J18.9");await p.click('#lista [data-util="cid10"]');eq(await p.inputValue("#cidBusca"),"J18.9");
 await p.click('[data-favorito="util:cid10"]');await ver(p,"J189");await p.check("#cidConferi");await p.click("#cidAdicionar");
 eq(await p.evaluate(()=>perfilAtivo),"ped");eq(await p.inputValue("#peso"),"24");eq(await p.inputValue("#idade"),"8");eq(await p.inputValue("#f-cd"),"");
 await p.click("#modoPed");await busca(p,"");eq(await p.locator('[data-fixo="util:cid10"]').count(),1);await p.click('[data-fixo="util:cid10"]');
 eq(await p.inputValue("#cidBusca"),"");await p.fill("#cidBusca","TEXTO-FICTICIO-CDX");await p.click("#cid10Fechar");
 await p.click("#modoEsc");await busca(p,"CID 10");await p.click('#lista [data-util="cid10"]');eq(await p.inputValue("#cidBusca"),"");
 await p.click("#cid10Fechar");await p.click("#modoPed");await busca(p,"cid asma");await p.click('#lista [data-util="cid10"]');
 eq(await p.inputValue("#cidBusca"),"asma");
 const estado=await p.evaluate(()=>[localStorage,sessionStorage,history.state,location.href].map(x=>JSON.stringify(x)).join("|"));
 ok(!/J18|J189|pneumonia|TEXTO-FICTICIO|asma/i.test(estado));
 await p.evaluate(()=>limparPaciente());eq(await p.locator("#cid10").count(),0);eq(await p.evaluate(()=>ficha.hd||""),"");
});
caso("perfil e atendimento não podem mudar entre a conferência e o registro",async p=>{
 await ficha(p);await abrirCID(p);await escolher(p,"I10");await p.check("#cidConferi");
 await p.evaluate(()=>{ficha.hd="Edição posterior"});await p.click("#cidAdicionar");
 eq(await p.evaluate(()=>ficha.hd),"Edição posterior");ok(await p.isDisabled("#cidAdicionar"));
 await p.click("#cid10Fechar");await p.fill("#f-hd","Base fictícia");await abrirCID(p);await escolher(p,"I10");await p.check("#cidConferi");
 await p.evaluate(()=>{atendimento++});await p.click("#cidAdicionar");eq(await p.evaluate(()=>ficha.hd),"Base fictícia");
},[390]);
caso("segurança da inclusão com perfil em conflito e confirmação vencida",async p=>{
 await ficha(p);await p.fill("#f-hd","Hipótese original");
 await p.click("#modoPed");await busca(p,"J18.9");await p.click('#lista [data-util="cid10"]');
 await ver(p,"J189");ok(await p.isDisabled("#cidConferi"));ok(await p.isDisabled("#cidAdicionar"));
 ok(!await p.isDisabled("#cidCopiar"));await p.click("#cid10Fechar");
 await p.click("#modoFicha");await p.fill("#idade","9");await abrirCID(p,"J189");await ver(p,"J189");
 ok(await p.isDisabled("#cidConferi"));await p.click("#cid10Fechar");
 await p.fill("#idade","40");await abrirCID(p,"J189");await ver(p,"J189");await p.check("#cidConferi");
 await p.evaluate(()=>{$("peso").value="80";$("peso").dispatchEvent(new Event("input",{bubbles:true}));});
 await p.click("#cidAdicionar");eq(await p.inputValue("#f-hd"),"Hipótese original");ok(await p.isDisabled("#cidAdicionar"));
},[390]);
caso("duplicata com espaços, distinção entre extensões e cópia manual",async p=>{
 await ficha(p);await p.fill("#f-hd","Teste (j 18 . 9)");await abrirCID(p,"J189");await ver(p,"J189");ok(await p.isDisabled("#cidConferi"));
 await p.click("#cid10Fechar");await p.fill("#f-hd","Teste (B18.0)");await abrirCID(p,"B181");await ver(p,"B181");ok(!await p.isDisabled("#cidConferi"));
 await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error("Sem autorização")};document.execCommand=()=>false;});
 await p.click("#cidCopiar");eq(await p.inputValue(".cidManual"),"B18.1");
 eq(await p.inputValue("#f-hd"),"Teste (B18.0)");
},[390]);
caso("códigos adicionais, divergentes e históricos com desdobramentos",async p=>{
 await ficha(p);await abrirCID(p);
 for(const cod of ["B950","B980","U820","U85","Y95","R650","G01","U129"]){
  await escolher(p,cod);contem(await p.innerText("#cidDetalhe"),/adicional|manifestação/i);
  ok(!await p.isVisible("#cidAdicionar"));ok(await p.isVisible("#cidCopiar"));await p.click("#cidVoltar");
 }
 for(const cod of ["Z917","B1800","D024","M725","U99","A91","O930","U069"]){
  await escolher(p,cod);ok(!await p.isVisible("#cidAdicionar"));ok(!await p.isVisible("#cidCopiar"));
  if(cod==="Z917"||cod==="U069")contem(await p.innerText("#cidDetalhe"),/diverg/i);
  await p.click("#cidVoltar");
 }
 await escolher(p,"A90");await p.click("#cidRelacionada");eq(await p.getAttribute("#cidDetalhe","data-codigo"),"A97");
 ok(!await p.isVisible("#cidAdicionar"));await p.click("#cidVoltar");eq(await p.getAttribute("#cidDetalhe","data-codigo"),"A90");
 await p.click("#cidVoltar");await p.fill("#cidBusca","septicemia não especificada");
 eq(await p.locator("#cidResultados [data-cid]").first().getAttribute("data-cid"),"A419");
 contem(await p.innerText(linha("A419")),/descrição anterior/i);eq(await p.inputValue("#f-hd"),"");
},[390]);
caso("atalhos curtos e texto da consulta preservado",async p=>{
 await p.click("#modoAdu");
 for(const t of ["FA","IC","CID hipertensão essencial","CID-10 J18.9"]){
  await busca(p,t);await p.click('#lista [data-util="cid10"]');eq(await p.inputValue("#cidBusca"),t.replace(/^CID(?:-10)? /,""));
  ok(await p.isVisible("#cidResultados [data-cid]:first-child"));await p.click("#cid10Fechar");
 }
},[1366]);
caso("a busca de medicamentos da Ficha pediátrica só oferece CID por pedido explícito",async p=>{
 await p.click("#modoPed");await p.fill("#peso","16");await p.fill("#idade","4");await p.click("#modoFicha");
 for(const q of ["febre","pneumonia","vômitos","diarreia"]){
  await p.fill("#f-busca-med",q);
  ok(await p.locator("#f-res .consultaPed").first().isVisible());
  eq(await p.locator("#f-res button").count(),0);
 }
 for(const q of ["CID febre","R50.9","cid10 J189","CID-10"]){
  await p.fill("#f-busca-med",q);await p.click('#f-res [data-util="cid10"]');ok(await p.isVisible("#cidBusca"));
  eq(await p.inputValue("#cidBusca"),q.replace(/^cid(?:-?10)?\s*/i,""));await p.click("#cid10Fechar");
 }
 eq(await p.evaluate(()=>[perfilAtivo,contaSel(),ficha.cd,ficha.hd||""]),["ped",0,"",""]);
},[390]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
