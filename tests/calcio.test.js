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
  assert(n>0);console.log("OK",n,"verificações de cálcio corrigido pela albumina em",motor.name());
 }finally{await b.close();}
}
async function adulto(p){
 await p.click("#modoAdu");await p.fill("#idade","47");await p.fill("#peso","70");
}
async function iniciar(p){await adulto(p);await p.click("#modoEsc");await p.click("#abrirCalcio")}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente())}
async function informar(p,ca="8,2",alb="2,5"){
 await p.fill("#cal-ca",ca);await p.fill("#cal-alb",alb);
}
async function entrar(p,termo="cálcio corrigido"){
 await p.fill("#f-busca-med",termo);await p.click('#f-res [data-escala="calcio"]');
}
async function enviar(p,h){
 await p.fill("#horaMedida",h);await p.check("#conferirCalcio");await p.click("#escFicha");
}
async function travas(p,invalido=true){
 ok(await p.isDisabled("#escCopiar"));ok(await p.isDisabled("#escFicha"));
 eq(await p.isDisabled("#conferirCalcio"),invalido);ok(!await p.isChecked("#conferirCalcio"));
 eq(await p.locator("#cal-corrigido").count(),0);eq(await p.textContent("#escLinha"),"");
 ok(!/≈/.test(await p.innerText('#rol [data-id="calcio"] .rs')));
}
caso("cálculo em quatro pares de unidades, fronteiras e filtros",async p=>{
 const dados=await p.evaluate(()=>{
  const e=ESCALAS.find(x=>x.id==="calcio");if(!e)return null;
  const testar=(ca,alb,uca="mg/dL",ualb="g/dL")=>{
   const v={ca,alb,uca,ualb};escSel.calcio={};
   e.itens.forEach((it,k)=>{
    if(v[it.id]!=null)escSel.calcio[k]=it.tipo==="num"?String(v[it.id]):it.opcoes.findIndex(x=>x[1]===v[it.id]);
   });
   return pontuarEscala(e);
  };
  const validos=[
   ["8,2","2,5"],[8.2,25,"mg/dL","g/L"],[2.05,2.5,"mmol/L"],[2.05,25,"mmol/L","g/L"],
   [9,3],[9,2.99],[9,4],[9,4.01],[8,39.99,"mg/dL","g/L"],[2.1,40,"mmol/L","g/L"],
   [1,0.1],[30,8],[0.25,1,"mmol/L","g/L"],[7.50,80,"mmol/L","g/L"],["8.55","2.13"]
  ].map(v=>testar(...v));
  const invalidos=[];
  for(const t of ["",null,"0","-1","+3","2,","1e0","2/1","1.234","2,500","1.200,02","2,3.1","2 5","8mg","NaN","Infinity","0xF","0001"]){
    invalidos.push(testar(t,3),testar(8,t));
  }
  for(const v of [[0.99,2],[30.01,2],[8,0.09],[8,8.01],[8,25],[0.24,2,"mmol/L"],[7.51,3,"mmol/L"],[8,0.99,"mg/dL","g/L"],[8,80.01,"mg/dL","g/L"]])invalidos.push(testar(...v));
  return {validos,invalidos};
 });
 ok(dados,"Cartão de cálcio corrigido ausente");
 const esperado=[9.4,9.4,2.35,2.35,9.8,9.808,null,null,8.0008,null,4.12,null,1.03,null,10.046];
 dados.validos.forEach((x,i)=>{
   ok(x.ok,JSON.stringify(x));
   if(esperado[i]===null)eq(x.corrigido,null);
   else ok(Math.abs(x.corrigido-esperado[i])<1e-10,JSON.stringify(x));
   eq(x.baixa,[0,1,2,3,5,10,12,14].includes(i));ok(x.linha.includes("ionizado"));
 });
 for(const r of dados.invalidos){eq(r.ok,false);ok(!r.linha&&!!r.aviso)}
},[390]);

caso("conferência, medido em primeiro lugar, aviso e cópia",async p=>{
 await iniciar(p);await travas(p);eq(await p.inputValue("#cal-uca"),"mg/dL");eq(await p.inputValue("#cal-ualb"),"g/dL");
 await informar(p);await travas(p,false);
 contem(await p.innerText("#escRes"),/erro|imprecis/i);
 await p.check("#conferirCalcio");eq(await p.innerText("#cal-medido"),"8,2 mg/dL");eq(await p.innerText("#cal-corrigido"),"9,4 mg/dL");
 const res=await p.innerText("#escRes");contem(res,/ionizado/i);contem(res,/erro|imprecis/i);
 ok(res.indexOf("8,2 mg/dL")<res.indexOf("9,4 mg/dL"));
 await p.fill("#horaMedida","09:42");await travas(p,false);await p.check("#conferirCalcio");await p.click("#escCopiar");
 const linha=await p.evaluate(()=>window.textoCopiado);eq(linha,await p.textContent("#escLinha"));
 contem(linha,/cálcio total medido 8,2 mg\/dL.*albumina 2,5 g\/dL.*estim.*9,4 mg\/dL.*ionizado.*09:42/i);
 contem(linha,/imprecis|erro/i);ok(!/normal|hipocalcem|hipercalcem|gluconato|prescrever/i.test(linha));
 await p.uncheck("#conferirCalcio");await travas(p,false);
 await p.check("#conferirCalcio");await p.fill("#cal-ca","8,55");await travas(p,false);await p.fill("#cal-alb","2,13");
 await p.check("#conferirCalcio");eq(await p.innerText("#cal-corrigido"),"10,05 mg/dL");
 await p.fill("#cal-alb","3");await travas(p,false);await p.check("#conferirCalcio");
 ok(!/maior risco de erro/i.test(await p.textContent("#escLinha")));eq(await p.innerText("#cal-corrigido"),"9,35 mg/dL");
 await p.fill("#cal-alb","4");await p.check("#conferirCalcio");eq(await p.locator("#cal-corrigido").count(),0);
 contem(await p.textContent("#escLinha"),/sem ajuste/i);eq(await p.innerText("#cal-medido"),"8,55 mg/dL");
 await p.fill("#cal-alb","4,8");await p.check("#conferirCalcio");eq(await p.locator("#cal-corrigido").count(),0);
 ok(!/≈|7,91/.test(await p.textContent("#escLinha")));contem(await p.innerText("#escRes"),/sem ajuste/i);
 eq(await p.evaluate(()=>[ficha.esc||"",contaSel(),ficha.cd]),["",0,""]);
});
caso("unidades independentes, troca sem reaproveitar valor e rejeição de milhares",async p=>{
 await iniciar(p);await informar(p);await p.check("#conferirCalcio");
 await p.selectOption("#cal-uca","mmol/L");await travas(p);eq(await p.inputValue("#cal-ca"),"");eq(await p.inputValue("#cal-alb"),"2,5");
 contem(await p.innerText("#calTroca"),/apagado/i);
 await p.fill("#cal-ca","2.05");await p.check("#conferirCalcio");eq(await p.innerText("#cal-corrigido"),"2,35 mmol/L");
 await p.selectOption("#cal-ualb","g/L");await travas(p);eq(await p.inputValue("#cal-alb"),"");eq(await p.inputValue("#cal-ca"),"2.05");
 await p.fill("#cal-alb","25");await p.check("#conferirCalcio");eq(await p.innerText("#cal-corrigido"),"2,35 mmol/L");
 contem(await p.textContent("#escLinha"),/2,05 mmol\/L.*25 g\/L.*2,35 mmol\/L/);
 await p.fill("#cal-alb","2,5");contem(await p.innerText("#calUnidades"),/g\/dL/);
 await p.fill("#cal-alb","25");await p.fill("#cal-ca","8,2");await travas(p);eq(await p.getAttribute("#cal-ca","aria-invalid"),"true");
 await p.selectOption("#cal-uca","mg/dL");await p.fill("#cal-ca","1.200");await travas(p);
 await p.fill("#cal-ca","8");await p.fill("#cal-alb","2e1");await travas(p);eq(await p.getAttribute("#cal-alb","aria-invalid"),"true");
 await p.click("#escLimpar");await travas(p);eq(await p.inputValue("#cal-ualb"),"g/dL");
});
caso("avisos de unidade antes da conferência e junto do resultado",async p=>{
 await p.setViewportSize({width:375,height:650});await iniciar(p);
 await p.selectOption("#cal-ualb","g/L");await informar(p,"2,01","2,4");
 ok(await p.isVisible("#calUnidades"),"os avisos devem anteceder a confirmação");
 const aviso=await p.innerText("#calUnidades");
 contem(aviso,/g\/dL/);contem(aviso,/mg\/dL/);contem(aviso,/ionizado/);
 const pos=await p.evaluate(()=>{
   const c=$("conferirCalcio"),a=$("calUnidades");
   window.scrollBy(0,c.getBoundingClientRect().bottom-innerHeight+77);
   return [a.getBoundingClientRect().bottom<=c.getBoundingClientRect().top,
     a.getBoundingClientRect().top>=document.querySelector("header").getBoundingClientRect().bottom];
 });
 eq(pos,[true,true]);contem(await p.innerText(".calcio .gasConfere"),/2,01 mg\/dL.*2,4 g\/L/);
 await p.tap("#conferirCalcio");eq(await p.innerText("#cal-corrigido"),"5,02 mg/dL");
 ok(await p.isVisible("#calUnidades"));eq(await p.innerText("#calUnidades"),aviso);
 await p.fill("#cal-ca","8,4");await travas(p,false);ok(!/ionizado/.test(await p.innerText("#calUnidades")));
 await p.fill("#cal-alb","32");ok(!await p.isVisible("#calUnidades"));
 await p.selectOption("#cal-uca","mmol/L");await p.fill("#cal-ca","1,15");
 await p.check("#conferirCalcio");contem(await p.innerText("#calUnidades"),/ionizado/);
 await p.click("#escLimpar");ok(!await p.isVisible("#calUnidades"));
},[375]);
caso("busca, gasometria, acesso por problema, atalhos e favoritos",async p=>{
 await adulto(p);
 for(const q of ["cálcio corrigido","calcio corrigido pela albumina","ca corrigido","calcio ajustado","hipocalcemia","hipercalcemia","albumina"]){
   await busca(p,q);eq(await p.locator('#lista .atalho,#lista [data-escala="calcio"]').filter({hasText:/cálcio corrigido/i}).count(),1,q);
 }
 eq(await p.locator('#lista [data-escala="gasometria"]').count(),1);
 await p.click('#lista [data-escala="calcio"]');ok(await p.isVisible("#cal-ca"));
 await p.click('[data-favorito="esc:calcio"]');await busca(p,"");
 eq(await p.locator('[data-fixo="esc:calcio"]').count(),1);eq(await p.locator("#abrirCalcio").count(),0);
 await p.click('[data-fixo="esc:calcio"]');await informar(p);
 await p.click('[data-favorito="esc:calcio"]');await busca(p,"");eq(await p.locator("#abrirCalcio").count(),1);
 await busca(p,"albumina");for(const k of ["gasometria","calcio"])eq(await p.locator('#rol [data-id="'+k+'"]').count(),1);
 await busca(p,"gasometria arterial");eq(await p.inputValue("#gas-alb"),"");await busca(p,"cálcio corrigido");
 eq(await p.inputValue("#cal-alb"),"2,5");await travas(p,false);
});
caso("albumina sem fármaco aproximado e grafias do cálculo",async p=>{
 await adulto(p);await busca(p,"albumina");
 ok(!/nalbufina|nomes parecidos|nada com/i.test(await p.innerText("#lista")),"albumina não deve sugerir nalbufina");
 eq(await p.locator('#lista [data-escala="gasometria"]').count(),1);
 eq(await p.locator('#lista [data-escala="calcio"]').count(),1);
 await busca(p,"nalbufina");contem(await p.innerText("#rol"),/nalbufina/i);
 await busca(p,"nalbufna");contem(await p.innerText("#lista"),/nomes parecidos.*nalbufina/is);
 await busca(p,"gluconato de calcio");contem(await p.innerText("#rol"),/gluconato de cálcio/i);
 eq(await p.locator('#lista [data-escala="calcio"]').count(),0);
 const termos=["cálcio corrigido por albumina","ca corrigido pela albumina","calcio ajustado por albumina","cálcio sérico corrigido","cálcio total corrigido","albumina sérica"];
 for(const q of termos){
  await busca(p,q);eq(await p.locator("#lista .atalho").filter({hasText:/cálcio corrigido/i}).count(),1,q);
 }
 await p.click("#modoFicha");
 for(const q of termos){
  await p.fill("#f-busca-med",q);eq(await p.locator('#f-res [data-escala="calcio"]').count(),1,q);
 }
 await entrar(p,termos[0]);ok(await p.isVisible("#cal-ca"));await p.click("#voltarBuscaFicha");eq(await p.inputValue("#f-busca-med"),termos[0]);
 eq(await p.evaluate(()=>[contaSel(),ficha.esc||"",ficha.cd]),[0,"",""]);
});
caso("perfil obrigatório, idade em meses, pediatria e Novo",async p=>{
 await p.click("#modoEsc");await p.click("#abrirCalcio");await informar(p);await travas(p);
 await p.click("#calUsarAdulto");await informar(p);await p.check("#conferirCalcio");eq(await p.innerText("#cal-corrigido"),"9,4 mg/dL");
 for(const [v,u] of [["17","a"],["215","m"],["120","a"],["abc","a"]]){
   await p.evaluate(([v,u])=>{$("idade").value=v;$("idadeUn").value=u;render()},[v,u]);await travas(p);
 }
 await p.evaluate(()=>{$("idade").value="216";$("idadeUn").value="m";render()});await travas(p,false);
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"22",idade:"8",un:"a"}));await busca(p,"");
 eq(await p.locator("#abrirCalcio").count(),0);await busca(p,"hipocalcemia");eq(await p.locator('#rol [data-id="calcio"]').count(),0);
 await busca(p,"cálcio corrigido");await informar(p);await travas(p);
 await p.click("#novoM:visible,#novoPac:visible");await p.click("#novoAdu");await p.click("#modoEsc");await busca(p,"calcio corrigido");
 eq(await p.inputValue("#cal-ca"),"");eq(await p.inputValue("#cal-alb"),"");await travas(p);
});
caso("Ficha, repetição, série, correção, perfil e privacidade",async p=>{
 await adulto(p);await p.click("#modoFicha");await p.fill("#f-hd","HD FICTÍCIA");await p.fill("#f-esc","Registro anterior");
 await entrar(p,"hipocalcemia");await informar(p);await enviar(p,"11:00");
 const inicial=await p.inputValue("#f-esc");contem(inicial,/Registro anterior\n.*8,2 mg\/dL.*9,4 mg\/dL.*11:00/);
 contem(await p.inputValue("#rxTexto"),/ESCALAS E CÁLCULOS/);eq(await p.inputValue("#f-hd"),"HD FICTÍCIA");
 eq(await p.inputValue("#f-cd"),"");eq(await p.evaluate(()=>[contaSel(),ficha.eventos.length]),[0,0]);
 await entrar(p);eq(await p.inputValue("#horaMedida"),"");eq(await p.inputValue("#cal-ca"),"");eq(await p.inputValue("#cal-alb"),"");
 await p.selectOption("#cal-ualb","g/L");await informar(p,"8.20","25");await enviar(p,"11:00");
 await p.click("#novaMedida");ok(await p.isVisible("#calcioDuplicada"));
 await p.fill("#horaEscala","11:30");await p.click("#novaMedida");
 eq((await p.inputValue("#f-esc")).split("\n").length,3);
 await entrar(p);eq(await p.inputValue("#cal-ualb"),"g/L");await informar(p,"8.8","32");await enviar(p,"");await p.click("#corrigirMedida");
 const linhas=(await p.inputValue("#f-esc")).split("\n");eq(linhas.length,3);eq(linhas.slice(0,2).join("\n"),inicial);
 contem(linhas[2],/8,8 mg\/dL.*32 g\/L.*9,44 mg\/dL.*11:30/);
 await p.fill("#f-esc",linhas.join("\n")+" · editado");await entrar(p);await informar(p,"9","40");await enviar(p,"12:20");
 ok(await p.isDisabled("#corrigirMedida"));await p.click("#novaMedida");contem(await p.inputValue("#f-esc"),/editado\n.*sem ajuste.*12:20/i);
 const registro=await p.inputValue("#f-esc");eq(await p.evaluate(()=>pendenciaMedidas()),"");
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"20",idade:"6",un:"a"}));eq(await p.inputValue("#f-esc"),registro);
 ok(await p.isDisabled("#copiarRx"));contem(await p.evaluate(()=>pendenciaMedidas()),/cálcio corrigido/i);
 await p.click("#abrirPassagem");await p.fill("#turno-situacao","Situação simulada");ok(await p.isDisabled("#conferirPassagem"));
 ok(!/9,44 mg/.test(await p.inputValue("#resumoPassagem")));await p.click("#plantaoFechar");
 await p.click("#abrirTransferencia");await p.fill("#tr-motivo","Teste");await p.fill("#tr-recurso","Teste");ok(await p.isDisabled("#copiarTransferencia"));
 ok(!/9,44 mg/.test(await p.inputValue("#resumoTransferencia")));await p.keyboard.press("Escape");
 const st=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state,location.href]));ok(!/FICTÍCIA|11:30|9,44 mg/.test(st));
 await p.evaluate(()=>limparPaciente());eq(await p.evaluate(()=>[ficha.esc||"",ficha.medidasEnviadas?.size||0,Object.keys(escSel).length,Object.keys(escHora).length]),["",0,0,0]);
});
caso("cópia manual recusada e alteração pendente",async p=>{
 await iniciar(p);await informar(p);await p.check("#conferirCalcio");
 await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error("teste")};document.execCommand=()=>false});
 await p.click("#escCopiar");eq(await p.inputValue(".copiaManual"),await p.textContent("#escLinha"));
 await p.uncheck("#conferirCalcio");eq(await p.locator(".copiaManual").count(),0);
 await p.evaluate(()=>{navigator.clipboard.writeText=()=>new Promise((_,r)=>window.recusar=r)});
 await p.check("#conferirCalcio");await p.click("#escCopiar");await p.fill("#cal-alb","3,5");await p.evaluate(()=>window.recusar(Error("teste")));
 await travas(p,false);eq(await p.locator(".copiaManual,.copiaEscalaPendente").count(),0);
},[390]);
caso("fontes, texto e toque",async(p,w)=>{
 await iniciar(p);await informar(p,"19,99","2,99");await p.check("#conferirCalcio");await p.click("#calFormulas summary");
 ok(await p.locator("#calFormulas a").count()>=3);contem(await p.innerText("#calFormulas"),/0,8/);contem(await p.innerText("#calFormulas"),/0,02/);
 const erros=await p.evaluate(()=>{
  const ruim=[];if(document.documentElement.scrollWidth>innerWidth+1)ruim.push("página");
  for(const c of document.querySelectorAll('.calcio :is(summary,button,select,label,div,strong,input,output)')){
   if(!c.getClientRects().length||c.closest('details:not([open])')&&!c.matches("summary"))continue;
   if(c.clientWidth>0&&c.scrollWidth>c.clientWidth+2)ruim.push(c.id||c.className||c.tagName);
   if(c.matches('button,select,input:not([type=checkbox]),.gasConfere')&&c.getBoundingClientRect().height<43.9)ruim.push("toque "+(c.id||c.tagName));
  }return ruim;
 });eq(erros,[],w+" "+erros.join(","));
},[320,375,440,768,1024,1366]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
