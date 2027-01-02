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
  assert(n>0);console.log("OK",n,"verificações de QT corrigido em",motor.name());
 }finally{await b.close();}
}
async function adulto(p){
 await p.click("#modoAdu");await p.fill("#idade","47");await p.fill("#peso","70");
}
async function iniciar(p){await adulto(p);await p.click("#modoEsc");await p.click("#abrirQTc")}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente())}
const ids=["bazett","fridericia","framingham","hodges"];
async function informar(p,qt="400",ciclo="75"){
 await p.fill("#qt-qt",qt);await p.fill("#qt-ciclo",ciclo);
}
async function modo(p,id){await p.click('[data-qtmodo="'+id+'"]')}
async function entrar(p,termo="QTc"){
 await p.fill("#f-busca-med",termo);await p.click('#f-res [data-escala="qtc"]');
}
async function enviar(p,h){
 await p.fill("#horaMedida",h);await p.check("#conferirQT");await p.click("#escFicha");
}
async function travas(p,invalido=true){
 ok(await p.isDisabled("#escCopiar"));ok(await p.isDisabled("#escFicha"));
 eq(await p.isDisabled("#conferirQT"),invalido);ok(!await p.isChecked("#conferirQT"));
 eq(await p.locator("#escRes .gasPares strong").count(),0);eq(await p.textContent("#escLinha"),"");
 ok(!/Bazett .*ms/.test(await p.innerText('#rol [data-id="qtc"] .rs')));
}
async function resultados(p,valores){
 for(const [i,k] of ids.entries())eq(await p.innerText("#qtc-"+k),valores[i]+" ms",k);
}
caso("fórmulas, entradas equivalentes e limites",async p=>{
 const dados=await p.evaluate(()=>{
  const e=ESCALAS.find(x=>x.id==="qtc");if(!e)return null;
  const testar=(qt,ciclo,modo="fc")=>{
   const v={qt,ciclo,modo};escSel.qtc={};
   e.itens.forEach((it,k)=>{
    if(v[it.id]!=null)escSel.qtc[k]=it.tipo==="num"?String(v[it.id]):it.opcoes.findIndex(x=>x[1]===v[it.id]);
   });
   return pontuarEscala(e);
  };
  const validos=[
   [400,60],[400,75],[400,800,"ms"],[400,"0,800","s"],[400,"0.8","s"],
   [360,120],[440,48],[440,"1.250","s"],[440,1250,"ms"],[500,60],[400,90],[400,90.01],
   [410,"88,5"],[380,835,"ms"],[420,50],[380,"0.835","s"],[480,75],[420,100]
  ].map(a=>testar(...a));
  const extremos=[[180,30],[299,200],[1000,"2,000","s"],[200,300,"ms"],[299,"0.300","s"],
    [400,59.99],[400,60.01],[400,667,"ms"],[400,666,"ms"],[400,1001,"ms"],[400,1000,"ms"],
    ["499,99",60],[500,60],["339,99",60],[340,60],[450,60],[470,60]].map(a=>testar(...a));
  const invalidos=[];
  for(const t of ["",null,"0","-1","+3","2,","1e2","4/1","1.234,01","1,2.2","4 00","4ms","NaN","Infinity","0xF","00080","<400","1.2.0"]){
   invalidos.push(testar(t,60),testar(400,t),testar(400,t,"ms"),testar(400,t,"s"));
  }
  for(const v of [[179.99,60],[1000.01,40],[400,29.99],[200,200.01],[400,299,"ms"],[400,2001,"ms"],
    [400,"1.000","ms"],[400,"800.5","ms"],[400,800,"s"],[400,"0,299","s"],[400,2.001,"s"],
    [400,"0,8001","s"],[400,60.666],["400,123",60],[400,0.80],[400,800],[400,0.800,"ms"],
    [400,150],[500,500,"ms"],[400,"0.4","s"],[400,200],[501,"0,500","s"],["0.400",60],["0400","070"]])
      invalidos.push(testar(...v));
  return {validos,extremos,invalidos};
 });
 ok(dados,"Cartão de QTc ausente");
 const a=[447.2135955,430.886938,430.8,426.25],b=[393.547964,408.4598174,401.5,419],c=[415.8534979,403.5414078,405.41,400.748503];
 const esperado=[[400,400,400,400],a,a,a,a,[509.1168825,453.571578,437,465],b,b,b,[500,500,500,500],
  [489.8979486,457.885697,451.3333333,452.5],[489.9251644,457.9026551,451.3447395,452.5175],
  [497.9432699,466.7108136,459.5932203,459.875],c,[383.4057903,395.2351321,389.2,402.5],c,
  [536.6563146,517.0643256,510.8,506.25],[542.2176685,497.9650626,481.6,490]];
 dados.validos.forEach((x,i)=>{
   ok(x.ok,JSON.stringify(x));
   ids.forEach((k,j)=>ok(Math.abs(x.valores[k]-esperado[i][j])<1e-6,k+" · "+JSON.stringify(x)));
   eq(x.linear,[5,6,7,8,11,14,17].includes(i));ok(!/normal|liberad|seguro/i.test(x.linha));
 });
 dados.extremos.forEach((x,i)=>{
   ok(x.ok,JSON.stringify(x));
   eq(x.linear,[0,1,2,3,4,5,8,9].includes(i));
   ids.forEach(k=>ok(Number.isFinite(x.valores[k])&&x.valores[k]>0));
 });
 for(const r of dados.invalidos){ok(!r.ok,JSON.stringify(r));ok(!r.linha&&!!r.aviso)}
 eq(dados.validos[5].altos,["Bazett"]);eq(dados.validos[16].altos.length,4);
 eq(dados.extremos[11].altos,[]);eq(dados.extremos[12].altos.length,4);
 eq(dados.extremos[13].baixos.length,4);eq(dados.extremos[14].baixos,[]);
},[1366]);
caso("confirmação, cálculo, horário e cópia",async p=>{
 await iniciar(p);await travas(p);await informar(p);await travas(p,false);
 const conf=await p.innerText(".qtc .gasConfere");contem(conf,/400 ms.*75 bpm/);contem(conf,/QRS.*120/);contem(conf,/sinusal/i);
 await p.check("#conferirQT");await resultados(p,["447,2","430,9","430,8","426,3"]);
 contem(await p.innerText("#escRes"),/RR.*800 ms/);
 await p.fill("#horaMedida","09:42");await travas(p,false);
 await p.check("#conferirQT");await p.click("#escCopiar");const linha=await p.evaluate(()=>window.textoCopiado);
 eq(linha,await p.textContent("#escLinha"));contem(linha,/QT medido 400 ms.*FC 75 bpm.*QTc.*Bazett 447,2 ms.*Fridericia 430,9 ms.*Framingham 430,8 ms.*Hodges 426,3 ms.*09:42/);
 ok(!/normal|seguro|síndrome|liberad/i.test(linha));await p.uncheck("#conferirQT");await travas(p,false);
 await p.check("#conferirQT");await p.fill("#qt-qt","390");await travas(p,false);
 await p.check("#conferirQT");await p.fill("#qt-ciclo","80");await travas(p,false);
 await p.check("#conferirQT");await p.fill("#qt-qt","");await travas(p);
 eq(await p.evaluate(()=>[ficha.esc||"",contaSel(),ficha.cd]),["",0,""]);
});
caso("troca entre FC e RR sem reutilizar a medida anterior",async p=>{
 await iniciar(p);await informar(p);await p.check("#conferirQT");await modo(p,"ms");
 await travas(p);eq(await p.inputValue("#qt-ciclo"),"");eq(await p.inputValue("#qt-qt"),"400");
 contem(await p.innerText("#qtTroca"),/apagad/i);contem(await p.getAttribute("#qt-ciclo","aria-label"),/RR.*ms/);
 await p.fill("#qt-ciclo","800");await p.check("#conferirQT");await resultados(p,["447,2","430,9","430,8","426,3"]);
 contem(await p.innerText("#escRes"),/FC.*75 bpm/);contem(await p.textContent("#escLinha"),/RR 800 ms/);
 await modo(p,"s");await travas(p);eq(await p.inputValue("#qt-ciclo"),"");await p.fill("#qt-ciclo","0.800");await p.check("#conferirQT");
 await resultados(p,["447,2","430,9","430,8","426,3"]);contem(await p.textContent("#escLinha"),/RR 0,8 s/);
 await modo(p,"s");eq(await p.inputValue("#qt-ciclo"),"0.800");ok(await p.isChecked("#conferirQT"));
 await p.fill("#qt-ciclo","800");await travas(p);eq(await p.getAttribute("#qt-ciclo","aria-invalid"),"true");
 await p.fill("#qt-ciclo","0,4");await travas(p);contem(await p.innerText("#escRes"),/menor que.*RR/i);
 await p.fill("#qt-ciclo","0,835");await p.fill("#qt-qt","380");await p.check("#conferirQT");
 await resultados(p,["415,9","403,5","405,4","400,7"]);contem(await p.textContent("#escLinha"),/0,835 s/);
 await p.click("#escLimpar");await travas(p);eq(await p.getAttribute('[data-qtmodo="fc"]',"aria-pressed"),"true");
 await informar(p,"0,4","60");await travas(p);eq(await p.getAttribute("#qt-qt","aria-invalid"),"true");
 await informar(p,"400","800");await travas(p);contem(await p.innerText("#escRes"),/bpm/);
});
caso("limiares, discordância de métodos e mensagem na Ficha",async p=>{
 await iniciar(p);await informar(p,"360","120");
 ok(await p.isVisible("#qtAviso"));contem(await p.innerText("#qtAviso"),/Bazett.*superestimar.*Framingham.*Hodges/i);
 await p.check("#conferirQT");ok(await p.isVisible("#qtAviso"));
 await resultados(p,["509,1","453,6","437","465"]);
 for(const t of [await p.innerText("#escRes"),await p.textContent("#escLinha")]){
   contem(t,/≥ 500 ms.*Bazett/);contem(t,/confir/i);
 }
 contem(await p.textContent("#escLinha"),/preferir Framingham e Hodges/i);
 await informar(p,"440","48");await travas(p,false);contem(await p.innerText("#qtAviso"),/subestimar/i);
 await p.check("#conferirQT");await resultados(p,["393,5","408,5","401,5","419"]);
 await informar(p,"400","90");ok(!await p.isVisible("#qtAviso"));await p.check("#conferirQT");
 ok(!/≥ 500/.test(await p.textContent("#escLinha")));
 contem(await p.innerText("#escRes"),/450 ms.*470 ms/);
 await p.fill("#qt-ciclo","90.01");ok(await p.isVisible("#qtAviso"));await travas(p,false);
 await informar(p,"500","60");ok(!await p.isVisible("#qtAviso"));await p.check("#conferirQT");contem(await p.textContent("#escLinha"),/≥ 500 ms/);
 await p.fill("#qt-qt","499,99");await p.check("#conferirQT");contem(await p.textContent("#escLinha"),/arredond/i);ok(!/≥ 500/.test(await p.textContent("#escLinha")));
 eq(await p.innerText("#qtc-bazett"),"< 500 ms");
 await p.fill("#qt-qt","339,99");await p.check("#conferirQT");contem(await p.innerText("#escRes"),/< 340 ms/);
 eq(await p.innerText("#qtc-fridericia"),"< 340 ms");contem(await p.textContent("#escLinha"),/Hodges < 340 ms/);
 await p.fill("#qt-qt","340");await p.check("#conferirQT");ok(!/< 340 ms/.test(await p.textContent("#escLinha")));
});
caso("busca, atalhos e favoritos sem prescrição",async p=>{
 await adulto(p);
 const termos=["QTc","QT","QT corrigido","intervalo QT","intervalo QT corrigido","QT longo","QT prolongado","Bazett","Friderícia","Framingham","Hodges","torsades de pointes","correção do QT","QTcF","QTcB","QT c",
   "QTc prolongado","QTc longo","QTc curto","correção do QTc","cálculo do QTc","QTc de Bazett","QTc por Friderícia",
   "QTc de Hodges","QTc por Framingham","síndrome do QT longo","intervalo QTc corrigido",
   "correção QTc","QT corrigido Bazett","QT corrigido por Friderícia","QT corrigido Hodges","QT corrigido por Framingham"];
 for(const q of termos){
   await busca(p,q);eq(await p.locator("#lista .atalho,#lista [data-escala=qtc]").filter({hasText:/QTc/i}).count(),1,q);
   ok(!/nomes parecidos|nada com/i.test(await p.innerText("#lista")),q);
 }
 await p.click("#lista .atalho:has-text('QTc'),#lista [data-escala=qtc]");ok(await p.isVisible("#qt-qt"));
 await p.click('[data-favorito="esc:qtc"]');await busca(p,"");
 eq(await p.locator('[data-fixo="esc:qtc"]').count(),1);eq(await p.locator("#abrirQTc").count(),0);
 await p.click('[data-fixo="esc:qtc"]');await informar(p);await p.check("#conferirQT");
 await busca(p,"Hodges");eq(await p.inputValue("#qt-qt"),"400");await travas(p,false);
 for(const q of termos){
  await busca(p,q);eq(await p.locator('#rol [data-id=qtc]').count(),1,q);
 }
 await p.click("#modoFicha");
 for(const q of termos){
  await p.fill("#f-busca-med",q);eq(await p.locator("#f-res [data-escala=qtc]").count(),1,q);
 }
 await entrar(p,"intervalo QT");await p.click("#voltarBuscaFicha");eq(await p.inputValue("#f-busca-med"),"intervalo QT");
 eq(await p.evaluate(()=>[contaSel(),ficha.esc||"",ficha.cd]),[0,"",""]);
});
caso("perfil, idade em meses e novo atendimento",async p=>{
 await p.click("#modoEsc");await p.click("#abrirQTc");await informar(p);await travas(p);
 await p.click("#qtUsarAdulto");await informar(p);await p.check("#conferirQT");ok(await p.isVisible("#qtc-bazett"));
 for(const [v,u] of [["17","a"],["215","m"],["120","a"],["abc","a"]]){
   await p.evaluate(([v,u])=>{$("idade").value=v;$("idadeUn").value=u;render()},[v,u]);await travas(p);
 }
 await p.evaluate(()=>{$("idade").value="216";$("idadeUn").value="m";render()});await travas(p,false);
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"22",idade:"8",un:"a"}));await busca(p,"");
 eq(await p.locator("#abrirQTc").count(),0);
 await busca(p,"QTc");await informar(p);await travas(p);
 await p.click("#novoM:visible,#novoPac:visible");await p.click("#novoAdu");await p.click("#modoEsc");await busca(p,"QTc");
 eq(await p.inputValue("#qt-qt"),"");eq(await p.inputValue("#qt-ciclo"),"");await travas(p);
});
caso("Ficha, equivalência, série e correção sem apagar edições",async p=>{
 await adulto(p);await p.click("#modoFicha");await p.fill("#f-hd","HD FICTÍCIA");await p.fill("#f-esc","Registro anterior");
 await entrar(p);await informar(p);await enviar(p,"11:00");
 const inicial=await p.inputValue("#f-esc");contem(inicial,/Registro anterior\n.*QT medido 400 ms.*FC 75 bpm.*447,2 ms.*11:00/);
 contem(await p.inputValue("#rxTexto"),/ESCALAS E CÁLCULOS/);eq(await p.inputValue("#f-hd"),"HD FICTÍCIA");
 eq(await p.inputValue("#f-cd"),"");eq(await p.evaluate(()=>[contaSel(),ficha.eventos.length]),[0,0]);
 await entrar(p);eq(await p.inputValue("#horaMedida"),"");eq(await p.inputValue("#qt-qt"),"");eq(await p.inputValue("#qt-ciclo"),"");
 await modo(p,"ms");await informar(p,"400","800");await enviar(p,"11:00");await p.click("#novaMedida");ok(await p.isVisible("#qtcDuplicada"));
 await p.fill("#horaEscala","11:30");await p.click("#novaMedida");
 eq((await p.inputValue("#f-esc")).split("\n").length,3);
 await entrar(p);await modo(p,"s");await informar(p,"400","0,800");await enviar(p,"11:30");
 await p.click("#novaMedida");ok(await p.isVisible("#qtcDuplicada"));await p.keyboard.press("Escape");
 await informar(p,"410","0,8");await enviar(p,"");await p.click("#corrigirMedida");
 const linhas=(await p.inputValue("#f-esc")).split("\n");eq(linhas.length,3);eq(linhas.slice(0,2).join("\n"),inicial);
 contem(linhas[2],/410 ms.*RR 0,8 s.*458,4 ms.*11:30/);
 await p.fill("#f-esc",linhas.join("\n")+" · editado");await entrar(p);await modo(p,"fc");await informar(p,"360","120");await enviar(p,"12:20");
 ok(await p.isDisabled("#corrigirMedida"));await p.click("#novaMedida");contem(await p.inputValue("#f-esc"),/editado\n.*≥ 500 ms.*Bazett.*12:20/);
 const registro=await p.inputValue("#f-esc");eq(await p.evaluate(()=>pendenciaMedidas()),"");
 await p.evaluate(()=>aplicarPerfil("ped",{peso:"20",idade:"6",un:"a"}));eq(await p.inputValue("#f-esc"),registro);
 ok(await p.isDisabled("#copiarRx"));contem(await p.evaluate(()=>pendenciaMedidas()),/QTc/i);
 await p.click("#abrirPassagem");await p.fill("#turno-situacao","Situação simulada");ok(await p.isDisabled("#conferirPassagem"));
 ok(!/458,4 ms/.test(await p.inputValue("#resumoPassagem")));await p.click("#plantaoFechar");
 await p.click("#abrirTransferencia");await p.fill("#tr-motivo","Teste");await p.fill("#tr-recurso","Teste");ok(await p.isDisabled("#copiarTransferencia"));
 ok(!/458,4 ms/.test(await p.inputValue("#resumoTransferencia")));await p.keyboard.press("Escape");
 const st=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state,location.href]));ok(!/FICTÍCIA|11:30|458,4 ms/.test(st));
 await p.evaluate(()=>limparPaciente());eq(await p.evaluate(()=>[ficha.esc||"",ficha.medidasEnviadas?.size||0,Object.keys(escSel).length,Object.keys(escHora).length]),["",0,0,0]);
});
caso("cópia manual, linha colada e tentativa de envio repetido",async p=>{
 await iniciar(p);await informar(p);await p.check("#conferirQT");
 await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error("teste")};document.execCommand=()=>false});
 await p.click("#escCopiar");const linha=await p.inputValue(".copiaManual");eq(linha,await p.textContent("#escLinha"));
 await p.uncheck("#conferirQT");eq(await p.locator(".copiaManual").count(),0);
 await p.evaluate(()=>{navigator.clipboard.writeText=()=>new Promise((_,r)=>window.recusar=r)});
 await p.check("#conferirQT");await p.click("#escCopiar");await p.fill("#qt-ciclo","76");await p.evaluate(()=>window.recusar(Error("teste")));
 await travas(p,false);eq(await p.locator(".copiaManual,.copiaEscalaPendente").count(),0);
 await p.click("#modoFicha");await p.fill("#f-esc",linha.toUpperCase());await entrar(p);
 await informar(p);await enviar(p,"");ok(await p.isVisible("#coletaJaInserida"));
 eq(await p.evaluate(()=>ficha.esc),linha.toUpperCase());
},[390]);
caso("fontes, texto, toque e acessibilidade",async(p,w)=>{
 await iniciar(p);await informar(p,"480","75");await p.check("#conferirQT");await p.click("#qtFormulas summary");
 ok(await p.locator("#qtFormulas a").count()>=5);eq(await p.locator('#qtFormulas a[href*="PMC6201387"]').count(),1);contem(await p.innerText("#qtFormulas"),/154/);contem(await p.innerText("#qtFormulas"),/1,75/);
 contem(await p.innerText(".qtc"),/fibrilação atrial/i);contem(await p.innerText(".qtc"),/estimul/i);
 if(w>=1366)eq(await p.locator(".qtc .gasPares").evaluate(x=>new Set([...x.children].map(c=>c.offsetTop)).size),1);
 const erros=await p.evaluate(()=>{
  const ruim=[];if(document.documentElement.scrollWidth>innerWidth+1)ruim.push("página");
  for(const c of document.querySelectorAll('.qtc :is(summary,button,select,label,div,strong,input,output)')){
   if(!c.getClientRects().length||c.closest('details:not([open])')&&!c.matches("summary"))continue;
   if(c.clientWidth>0&&c.scrollWidth>c.clientWidth+2)ruim.push(c.id||c.className||c.tagName);
   if(c.matches('button,select,input:not([type=checkbox]),.gasConfere')&&c.getBoundingClientRect().height<43.9)ruim.push("toque "+(c.id||c.tagName));
  }return ruim;
 });eq(erros,[],w+" "+erros.join(","));
},[320,375,440,768,1024,1366]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
