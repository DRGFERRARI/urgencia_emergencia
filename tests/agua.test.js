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
  assert(n>0);console.log("OK",n,"verificações de déficit de água livre em",motor.name());
 }finally{await b.close();}
}
async function adulto(p,peso="70",idade="40"){
 await p.click("#modoAdu");await p.fill("#idade",idade);await p.fill("#peso",peso);
}
async function iniciar(p,peso,idade){await adulto(p,peso,idade);await p.click("#modoEsc");await p.click("#abrirAgua")}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente())}
async function preencher(p,na="160",peso="70",perfil="homem"){
 await p.fill("#agua-na",na);
 if(peso==null)await p.click("#aguaPesoCaso");else await p.fill("#agua-peso",peso);
 await p.check("#agua-"+perfil);
}
async function entrar(p){
 await p.fill("#f-busca-med","água livre");await p.click('#f-res [data-escala="agua"]');
}
async function enviar(p,h){
 await p.fill("#horaMedida",h);await p.check("#conferirAgua");await p.click("#escFicha");
}
async function bloqueada(p){
 ok(await p.isDisabled("#conferirAgua"));ok(await p.isDisabled("#escFicha"));ok(await p.isDisabled("#escCopiar"));
 eq(await p.locator("#agua-deficit").count(),0);eq(await p.textContent("#escLinha"),"");
 ok(!/≈/.test(await p.innerText('#rol [data-id="agua"] .rs')));
}
caso("exemplo publicado, quatro fatores, limites e entradas inválidas",async p=>{
 const resultados=await p.evaluate(()=>{
   const e=ESCALAS.find(x=>x.id==="agua");if(!e)return null;
   const testar=(na,peso,perfil)=>{
     const v={na,peso,perfil};escSel.agua={};
     e.itens.forEach((it,k)=>{
       if(v[it.id]==null)return;
       escSel.agua[k]=it.tipo==="radio"?it.opcoes.findIndex(o=>o[1]===perfil):String(v[it.id]);
     });
     return pontuarEscala(e);
   };
   const validos=[[166,60,"mulher"],[160,70,"homem"],[154,60,"idoso"],[154,60,"idosa"],
     ["145,01","30.00","mulher"],["230","300","homem"],["151,12","70.25","idosa"]].map(v=>testar(...v));
   const invalidos=[testar(160,70,null)];
   for(const x of ["",null,"-60"," 1 60 ","1e2","1.600","160.000","1.600,00","160,111","160 kg","NaN","Infinity","0","2,","1..6","+160","0xA0"]){
     invalidos.push(testar(x,70,"homem"),testar(160,x,"mulher"));
   }
   for(const na of [140,144.99,145,230.01])invalidos.push(testar(na,70,"homem"));
   for(const peso of [29.99,300.01])invalidos.push(testar(160,peso,"idosa"));
   return {validos,invalidos};
 });
 ok(resultados,"Cartão de déficit de água livre ausente");
 const referencias=[[30,39/7],[42,6],[30,3],[27,2.7],[15,15*5.01/140],[180,810/7],[31.6125,31.6125*11.12/140]];
 resultados.validos.forEach(({ok:valido,act,deficit},i)=>{
   ok(valido);ok(Math.abs(act-referencias[i][0])<1e-10);ok(Math.abs(deficit-referencias[i][1])<1e-10);
 });
 for(const x of resultados.invalidos){eq(x.ok,false);ok(!x.linha&&!x.curta&&!!x.aviso)}
},[390]);
caso("unidades, escolha ativa, precisão, cópia e mudança de dados",async p=>{
 await iniciar(p,"60");eq(await p.inputValue("#agua-peso"),"");
 await p.fill("#agua-na","166");await p.click("#aguaPesoCaso");await bloqueada(p);
 eq(await p.locator('.agua input[type=radio]:checked').count(),0);
 await p.check("#agua-mulher");eq(await p.innerText("#agua-deficit"),"5,57 L");eq(await p.innerText("#agua-act"),"30 L");
 const res=await p.innerText("#escRes");contem(res,/140 mEq\/L/);contem(res,/perdas em curso/i);contem(res,/reposição/i);
 ok(await p.isDisabled("#escCopiar"));ok(await p.isDisabled("#escFicha"));
 await p.check("#conferirAgua");await p.fill("#horaMedida","13:05");ok(await p.isDisabled("#escCopiar"));
 await p.check("#conferirAgua");await p.click("#escCopiar");
 const linha=await p.evaluate(()=>window.textoCopiado);
 eq(linha,await p.textContent("#escLinha"));
 for(const r of [/5,57 L/,/30 L/,/166 mEq\/L/,/140 mEq\/L/,/60 kg/,/mulher/i,/0,50/,/13:05/,/perdas em curso/i,/não define reposição/i])contem(linha,r);
 ok(!/mL\/h|infundir|prescrever/i.test(linha));
 await p.check("#agua-homem");eq(await p.innerText("#agua-deficit"),"6,69 L");
 ok(!await p.isChecked("#conferirAgua"));ok(await p.isDisabled("#escFicha"));
 await p.check("#conferirAgua");await p.fill("#agua-na","145");await bloqueada(p);contem(await p.innerText("#escRes"),/145/);
 await p.fill("#agua-na","1.660");await bloqueada(p);eq(await p.getAttribute("#agua-na","aria-invalid"),"true");
 await p.fill("#agua-na","166,0");await p.fill("#agua-peso","59,98");await bloqueada(p);contem(await p.innerText("#escRes"),/60 kg/);
 eq(await p.inputValue("#peso"),"60");await p.click("#aguaPesoCaso");eq(await p.innerText("#agua-deficit"),"6,69 L");
 await p.click("#escLimpar");eq(await p.inputValue("#agua-na"),"");eq(await p.inputValue("#horaMedida"),"");await bloqueada(p);
});
caso("limites clínicos, perfil ausente e idade incompatível",async p=>{
 await p.click("#modoEsc");await p.click("#abrirAgua");await preencher(p);await bloqueada(p);
 await p.click("#aguaUsarAdulto");await preencher(p);eq(await p.innerText("#agua-deficit"),"6 L");
 eq(await p.inputValue("#peso"),"");eq(await p.locator("#aguaPesoCaso").count(),0);
 for(const [peso,idade] of [["70","17"],["70","120"],["70","x"],["3","40"],["320","70"],["1.5.4","33"],["80","30"]]){
   await p.evaluate(([w,i])=>{$("peso").value=w;$("idade").value=i;render()},[peso,idade]);await bloqueada(p);
 }
 await p.evaluate(()=>{$("peso").value="70";$("idade").value="18";render()});
 eq(await p.innerText("#agua-deficit"),"6 L");ok(!await p.isChecked("#conferirAgua"));
},[390]);
caso("atalhos, busca por problema e perfil pediátrico",async p=>{
 await adulto(p);
 for(const q of ["déficit de água livre","deficit agua livre","agua livre","hipernatremia","sódio alto"]){
  await busca(p,q);eq(await p.locator("#lista .atalho").filter({hasText:/água livre/i}).count(),1,q);
 }
 await p.locator("#lista .atalho").filter({hasText:/água livre/i}).click();ok(await p.isVisible("#agua-na"));
 await p.click('[data-favorito="esc:agua"]');await busca(p,"");
 eq(await p.locator('[data-fixo="esc:agua"]').count(),1);eq(await p.locator("#abrirAgua").count(),0);
 await p.click('[data-fixo="esc:agua"]');await preencher(p);
 await p.click('[data-favorito="esc:agua"]');await busca(p,"");eq(await p.locator("#abrirAgua").count(),1);
 await p.click("#abrirAgua");eq(await p.inputValue("#agua-na"),"160");
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"32",idade:"8",un:"a"}));await busca(p,"");
 eq(await p.locator("#abrirAgua").count(),0);await busca(p,"hipernatremia");eq(await p.locator('#rol [data-id="agua"]').count(),0);
 await busca(p,"deficit de agua livre");await preencher(p,"160","32");await bloqueada(p);
});
caso("Ficha, registro, correção, bloqueio de duplicatas, perfil e privacidade",async p=>{
 await adulto(p);await p.click("#modoFicha");await p.fill("#f-hd","HD FICTÍCIA");await p.fill("#f-esc","Nota prévia");
 await entrar(p);await preencher(p,"160",null);await enviar(p,"11:00");
 const linha=await p.inputValue("#f-esc");contem(linha,/Nota prévia\n.*6 L.*11:00/);
 eq(await p.inputValue("#f-hd"),"HD FICTÍCIA");eq(await p.inputValue("#f-cd"),"");eq(await p.evaluate(()=>contaSel()),0);
 await entrar(p);eq(await p.inputValue("#agua-na"),"");eq(await p.inputValue("#agua-peso"),"");
 await preencher(p,"160,0","70.0");await enviar(p,"11:00");await p.click("#novaMedida");ok(await p.isVisible("#aguaDuplicada"));
 await p.fill("#horaEscala","11:45");await p.click("#novaMedida");eq((await p.inputValue("#f-esc")).split("\n").length,3);
 await entrar(p);await preencher(p,"154");await enviar(p,"");await p.click("#corrigirMedida");const linhas=(await p.inputValue("#f-esc")).split("\n");
 eq(linhas.length,3);eq(linhas.slice(0,2).join("\n"),linha);contem(linhas[2],/4,2 L.*11:45/);
 await p.fill("#f-esc",linhas.join("\n")+" · editado");await entrar(p);await preencher(p);await enviar(p,"12:01");
 ok(await p.isDisabled("#corrigirMedida"));await p.click("#novaMedida");contem(await p.inputValue("#f-esc"),/editado\n.*12:01/);
 eq(await p.evaluate(()=>pendenciaMedidas()),"");
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"32",idade:"8",un:"a"}));contem(await p.evaluate(()=>pendenciaMedidas()),/água livre/i);
 const st=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));ok(!/FICTÍCIA|11:45|160 mEq/.test(st));
 await p.evaluate(()=>limparPaciente());eq(await p.evaluate(()=>[ficha.esc||"",Object.keys(escSel).length,Object.keys(escHora).length]),["",0,0]);
});
caso("peso alterado depois do envio, saídas e correção de uma série",async p=>{
 await adulto(p);await p.click("#modoFicha");await entrar(p);await preencher(p);await enviar(p,"08:30");
 const inicial=await p.inputValue("#f-esc");ok(await p.isEnabled("#copiarRx"));
 await p.fill("#peso","100");
 ok(await p.isDisabled("#copiarRx"),"não copiar 70 kg na estimativa com 100 kg no cabeçalho");
 eq(await p.inputValue("#f-esc"),inicial);contem(await p.innerText("#avisoMedidasFicha"),/70 kg/);
 await p.click("#abrirPassagem");await p.fill("#turno-situacao","Situação fictícia");
 ok(await p.isDisabled("#conferirPassagem"));ok(!/≈ 6 L/.test(await p.inputValue("#resumoPassagem")));
 await p.click("#plantaoFechar");await p.click("#abrirTransferencia");
 await p.fill("#tr-motivo","Teste");await p.fill("#tr-recurso","Teste");ok(await p.isDisabled("#copiarTransferencia"));
 ok(!/≈ 6 L/.test(await p.inputValue("#resumoTransferencia")));await p.keyboard.press("Escape");
 await p.fill("#peso","70,0");ok(await p.isEnabled("#copiarRx"));
 contem(await p.inputValue("#rxTexto"),/ESCALAS E CÁLCULOS/);
 await entrar(p);await preencher(p,"154");await enviar(p,"09:00");await p.click("#novaMedida");
 await p.fill("#peso","100");await entrar(p);await preencher(p,"154",null);await enviar(p,"");await p.click("#corrigirMedida");
 const registro=await p.inputValue("#f-esc");contem(registro,/70 kg.*08:30\n.*100 kg.*09:00/);
 ok(await p.isDisabled("#copiarRx"),"o primeiro horário ainda tem peso divergente");
 await p.fill("#f-esc",registro.split("\n")[1]);ok(await p.isEnabled("#copiarRx"));
 await p.fill("#peso","0");ok(await p.isDisabled("#copiarRx"));
 await p.fill("#peso","100");ok(await p.isEnabled("#copiarRx"));
 if(!await p.isVisible("#rxTexto"))await p.click("#abrirRx");
 await p.fill("#rxTexto",inicial.toUpperCase());ok(await p.isDisabled("#copiarRx"),"revisar texto colado na prévia");
});
caso("cópia e colagem da própria linha, sem envio",async p=>{
 await iniciar(p);await preencher(p);await p.check("#conferirAgua");await p.click("#escCopiar");
 const linha=await p.evaluate(()=>window.textoCopiado);await p.click("#modoFicha");
 eq(await p.inputValue("#f-esc"),"");await p.fill("#f-esc",linha);ok(await p.isEnabled("#copiarRx"));
 await p.fill("#peso","86");ok(await p.isDisabled("#copiarRx"));await p.fill("#peso","70");
 await entrar(p);await p.check("#conferirAgua");await p.click("#escFicha");ok(await p.isVisible("#coletaJaInserida"));
 eq(await p.evaluate(()=>ficha.esc),linha);
},[1366]);
caso("dimensões, toque e texto de fontes",async(p,w)=>{
 await iniciar(p,"300");await preencher(p,"229,99","300");await p.click("#aguaFormulas summary");
 eq(await p.locator("#aguaFormulas a").count()>=2,true);
 const problemas=await p.evaluate(()=>{
  const ruim=[];
  if(document.documentElement.scrollWidth>innerWidth+1)ruim.push("página");
  for(const c of document.querySelectorAll('.agua :is(summary,button,select,label,div,strong,input,output)')){
    if(!c.getClientRects().length||c.closest('details:not([open])')&&!c.matches("summary"))continue;
    const r=c.getBoundingClientRect();
    if(c.clientWidth>0&&c.scrollWidth>c.clientWidth+2)ruim.push(c.id||c.className||c.tagName);
    if(c.matches('button,select,input:not([type=checkbox],[type=radio]),.gasConfere,.aguaPerfil label')&&r.height<43.9)ruim.push("toque "+(c.id||c.tagName));
  }return ruim;
 });eq(problemas,[],w+" "+problemas.join(","));
},[320,375,440,768,1024,1366]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
