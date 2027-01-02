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
  assert(n>0);console.log("OK",n,"verificações de gasometria em",motor.name());
 }finally{await b.close();}
}
const basico={ph:"7,29",pco2:"26",hco3:"12"};
const completo={...basico,na:"140",cl:"104",alb:"2"};
async function calcular(p,dados){
 return p.evaluate(v=>{
   const e=ESCALAS.find(x=>x.id==="gasometria");
   if(!e)return null;
   const r={};
   e.itens.forEach((it,k)=>{if(v[it.id]!=null)r[k]=String(v[it.id]);});
   escSel[e.id]=r;
   return escResultado(e);
 },dados);
}
caso("equilíbrio e compensação",async p=>{
 await p.click("#modoAdu");
 const ac=await calcular(p,basico);
 ok(ac?.ok,"não foi possível calcular a gasometria com os três dados básicos");
 contem(ac.curta,/acidemia/i);contem(ac.linha,/acidose metabólica/i);contem(ac.linha,/Winter/i);
 eq([ac.comp.min,ac.comp.max,ac.comp.posicao],[24,28,"dentro"]);
 eq(ac.gap,null);
 for(const [ph,pco2,hco3,posicao,leitura] of [
   ["7,32",24,12,"dentro",/acidose metabólica/i],["7.255",28,12,"dentro",/acidose metabólica/i],
   ["7,20",32,12,"acima",/acidose respiratória/i],["7.34",23,12,"abaixo",/alcalose respiratória/i],
   ["7,10",20,6,"acima",/acidose respiratória/i],["7,50",48,36,"dentro",/alcalose metabólica/i],
   ["7,61",35,34,"abaixo",/alcalose respiratória/i],["7,49",60,44,"acima",/acidose respiratória/i]
 ]){
   const x=await calcular(p,{ph,pco2,hco3});ok(x.ok,JSON.stringify(x));
   eq(x.comp.posicao,posicao,[ph,pco2,hco3].join("/"));contem(x.linha,leitura);
 }
 const alc=await calcular(p,{ph:"7,50",pco2:48,hco3:36});
 eq([alc.comp.min,alc.comp.max],[47.2,49]);
 for(const [ph,pco2,hco3,aguda,cronica,termo] of [
   ["7,26",60,26,[26,28],[30,32],/acidose respiratória/i],
   ["7,336",60,31,[26,28],[30,32],/acidose respiratória/i],
   ["7,55",25,21,[21,22.5],[16.5,18],/alcalose respiratória/i],
   ["7,455",25,17,[21,22.5],[16.5,18],/alcalose respiratória/i]
 ]){
   const x=await calcular(p,{ph,pco2,hco3});ok(x.ok);contem(x.linha,termo);
   eq(x.comp.aguda,aguda);eq(x.comp.cronica,cronica);
 }
 for(const [ph,pco2,hco3] of [["7.400",40,24],["7,35",41,22],["7,45",37,25]]){
   const x=await calcular(p,{ph,pco2,hco3});ok(x.ok);contem(x.curta,/pH na faixa/i);
   eq(x.comp,null);contem(x.linha,/não exclui distúrbio misto/i);
 }
 const misto=await calcular(p,{ph:7.4,pco2:20,hco3:12});
 ok(misto.ok);contem(misto.linha,/misto|compensa/i);ok(!/gasometria normal/i.test(misto.linha));
},[1366]);
caso("gap sem potássio, albumina e CO₂ total opcional",async p=>{
 await p.click("#modoAdu");
 const sem=await calcular(p,{...basico,na:140,cl:104});
 ok(sem?.ok);eq(sem.gap.valor,24);eq(sem.gap.corrigido,null);
 const com=await calcular(p,completo);
 eq(com.gap.valor,24);eq(com.gap.corrigido,29);contem(com.linha,/24.*29/);contem(com.linha,/2 g\/dL/);
 const serico=await calcular(p,{...completo,co2:14,alb:"2.5"});
 eq(serico.gap.valor,22);eq(serico.gap.corrigido,25.75);contem(serico.linha,/CO₂ total.*14/);
 eq(serico.comp.min,24,"CO₂ total não substitui HCO₃ atual para a compensação");
 const negativo=await calcular(p,{...completo,na:110,cl:110});
 ok(negativo.ok);eq(negativo.gap.valor,-12);contem(negativo.linha,/negativo/i);
},[390]);
caso("não libera dados ausentes, ambíguos ou incoerentes",async p=>{
 await p.click("#modoAdu");
 for(const alteracao of [
   {ph:""},{pco2:" "},{hco3:""},{ph:"7e0"},{ph:"7,4.1"},{ph:"74"},{ph:"7,40"},
   {pco2:0},{pco2:"5 kPa"},{pco2:260},{hco3:"-12"},{hco3:"12 mEq/L"},
   {na:140},{cl:104},{alb:"2"},{co2:12},{na:14,cl:104},
   {na:140,cl:1},{na:140,cl:104,alb:25},{na:140,cl:104,alb:0},{na:140,cl:104,co2:0},
   {na:140,cl:"104,0,0"},{na:140,cl:104,alb:"2.500"}
 ]){
   const x=await calcular(p,{...basico,...alteracao});
   ok(x&&!x.ok&&!x.linha,JSON.stringify(alteracao));ok(x.aviso);
 }
 contem((await calcular(p,{...basico,ph:"7,40"})).aviso,/pH|incoeren/i);
},[1366]);

async function adulto(p){
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#idade","40");
}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente());}
async function abrirGas(p){
  await adulto(p);await p.click("#modoEsc");await busca(p,"gasometria");
  if(!await p.isVisible("#det .esc"))await p.click('#rol [data-id="gasometria"]');
}
async function preencher(p,dados){
  for(const [id,v] of Object.entries(dados)){
    if(["na","cl","co2","alb"].includes(id)&&!await p.isVisible("#gas-"+id))await p.click("#gasComplemento summary");
    await p.fill("#gas-"+id,String(v));
  }
}
const texto=(p,s)=>p.locator(s).innerText();
async function travada(p,valor=true){
  for(const b of ["#escCopiar","#escFicha"])eq(await p.isDisabled(b),valor,b);
}
caso("biblioteca, atalhos e busca integrada",async p=>{
 await adulto(p);
 eq((await p.textContent("#modoEsc")).trim(),"Calculadoras");
 for(const q of ["gasometria","gaso","acidose","aníon gap","gap aniônico","ânion gap","Winter","paco2","bicarbonato","distúrbio ácido-base"]){
    await busca(p,q);contem(await texto(p,"#lista"),/gasometria arterial/i,q);
 }
 await busca(p,"ânion gap");await p.locator("#lista .atalho").filter({hasText:/gasometria arterial/i}).first().click();
 eq(await texto(p,"#det h3"),"Gasometria arterial");
 await p.click('[data-favorito="esc:gasometria"]');
 await p.click("#modoAdu");await busca(p,"");
 eq(await p.locator('[data-fixo="esc:gasometria"]').count(),1);
 await p.click('[data-fixo="esc:gasometria"]');
 eq(await texto(p,"#det h3"),"Gasometria arterial");
 await p.click("#modoFicha");
 contem(await texto(p,"#escalasFicha"),/calculadoras/i);
 await p.fill("#f-busca-med","gasometria");await p.click('#f-res [data-escala="gasometria"]');
 await p.click("#voltarBuscaFicha");eq(await p.inputValue("#f-busca-med"),"gasometria");
 await p.click("#escalasFicha");await busca(p,"");
 eq(await p.locator("#rol .it").count(),34);
 for(const q of ["gaso","gas arterial","acidose","ânion gap","albumina","abg","equilíbrio ácido-base","gap aniônico","bicarbonato"]){
   await busca(p,q);eq(await p.locator('#rol [data-id="gasometria"]').count(),1,q);
 }
 await busca(p,"curb65");eq(await p.locator("#rol .it").count(),1);ok(await p.isVisible('#rol [data-id="curb65"]'));
});
caso("interface, opcionais e conferência antes de exportar",async p=>{
 await abrirGas(p);
 ok(await p.isVisible("#gas-ph"),"faltou o formulário de gasometria");
 await travada(p);
 eq(await p.locator("#gasComplemento[open]").count(),0);
 await preencher(p,{ph:"7,29",pco2:26});await travada(p);
 contem(await texto(p,"#escRes"),/HCO/);
 await preencher(p,{hco3:12});contem(await texto(p,"#escRes"),/24–28 mmHg/);await travada(p);
 await p.check("#conferirGas");await travada(p,false);
 await p.click("#escCopiar");contem(await p.evaluate(()=>window.textoCopiado),/pH 7,29.*26 mmHg.*12 mEq\/L/i);
 await preencher(p,{na:140});ok(!await p.isChecked("#conferirGas"));await travada(p);
 eq(await p.textContent("#escLinha"),"");contem(await texto(p,"#escRes"),/Cl⁻/);
 await preencher(p,{cl:104,alb:"2"});contem(await texto(p,"#gasGap"),/24.*29/s);
 await p.check("#conferirGas");await travada(p,false);
 await preencher(p,{alb:"20"});await travada(p);contem(await texto(p,"#escRes"),/g\/dL/);
 await preencher(p,{alb:"2",ph:"7.40"});await travada(p);
 eq(await p.locator("#gasGap").count(),0);contem(await texto(p,"#escRes"),/incoerentes/i);
 await preencher(p,{ph:"7,29"});await p.click("#gasFormulas summary");
 const form=await texto(p,"#gasFormulas");
 for(const termo of [/Henderson/,/0,03/,/Winter/,/0,75/,/albumina/i,/2,5/])contem(form,termo);
 ok(await p.locator("#gasFormulas a[href^='https://']").count()>=3);
 await p.click("#escLimpar");await travada(p);
 eq(await p.inputValue("#gas-ph"),"");eq(await p.inputValue("#gas-alb"),"");
 eq(await p.inputValue("#horaMedida"),"");
 eq(await p.evaluate(()=>[contaSel(),ficha.cd,ficha.eventos.length,ficha.esc||""]),[0,"",0,""]);
});

const segunda={ph:"7,40",pco2:40,hco3:24,na:140,cl:106,alb:4};
async function salvar(p,hora){
 if(hora)await p.fill("#horaMedida",hora);
 await p.check("#conferirGas");await travada(p,false);await p.click("#escFicha");
}
async function primeiraNaFicha(p){
 await adulto(p);await p.click("#modoFicha");await p.fill("#f-hd","Hipótese fictícia");
 await p.fill("#f-busca-med","gaso");await p.click('#f-res [data-escala="gasometria"]');
 await preencher(p,completo);await salvar(p,"23:52");
 eq(await p.inputValue("#f-hd"),"Hipótese fictícia");
 eq(await p.inputValue("#f-busca-med"),"gaso");
 const a=await p.inputValue("#f-esc");contem(a,/pH 7,29.*AG corrigido 29 mEq\/L.*23:52/i);
 eq(await p.inputValue("#f-cd"),"");eq(await p.evaluate(()=>[contaSel(),ficha.eventos.length]),[0,0]);
 return a;
}
caso("série na Ficha, entrada após meia-noite e correção",async p=>{
 const primeira=await primeiraNaFicha(p);
 ok(await p.isVisible("#gasSerieFicha"),"primeiro registro precisa aparecer na série");
 await p.click("#gasAbrirFicha");
 for(const id of Object.keys(completo))eq(await p.inputValue("#gas-"+id),"",id+" da coleta anterior reaproveitado");
 eq(await p.inputValue("#horaMedida"),"");
 await preencher(p,segunda);
 ok(await p.isVisible("#gasComparar"),"faltou a comparação do rascunho com a medida registrada");
 contem(await texto(p,"#gasComparar"),/23:52/);
 const variacao=async (raiz,chave)=>p.locator(raiz+' tr[data-valor="'+chave+'"] td').last().textContent();
 eq(await variacao("#gasComparar","ph"),"+0,11");
 eq(await variacao("#gasComparar","pco2"),"+14");
 eq(await variacao("#gasComparar","ag"),"−14");
 eq(await variacao("#gasComparar","agc"),"−19");
 await salvar(p,"00:12");eq(await p.inputValue("#horaEscala"),"00:12");
 await p.click("#novaMedida");
 const duas=(await p.inputValue("#f-esc")).split("\n");
 eq(duas.length,2);eq(duas[0],primeira);contem(duas[1],/00:12/);
 contem(await texto(p,"#gasSerieFicha"),/23:52.*00:12/s);
 eq(await variacao("#gasSerieFicha","hco3"),"+12");
 await p.click("#gasAbrirFicha");await preencher(p,{...segunda,co2:25});
 await salvar(p);eq(await p.inputValue("#horaEscala"),"","não inventar horário da coleta");
 await p.click("#corrigirMedida");
 const corrigidas=(await p.inputValue("#f-esc")).split("\n");
 eq(corrigidas.length,2);eq(corrigidas[0],primeira);contem(corrigidas[1],/CO₂ total sérico 25.*00:12/);
 eq(await variacao("#gasSerieFicha","ag"),"—","não comparar gap calculado com fontes diferentes");
 contem(await texto(p,"#gasSerieFicha"),/bases diferentes|métodos diferentes/i);
 await p.click("#abrirPassagem");
 const passagem=await p.inputValue("#resumoPassagem");
 contem(passagem,/23:52.*00:12/s);ok(!passagem.includes("Gasometria venosa"));
 await p.click("#plantaoFechar");
 // A edição manual nunca deve ser interpretada como medida estruturada confirmada.
 await p.fill("#f-esc",primeira+"\n"+corrigidas[1].replace("00:12","00:45"));
 eq(await p.locator("#gasSerieFicha table").count(),0);
 await p.click("#gasAbrirFicha");await preencher(p,basico);await salvar(p,"01:01");
 ok(await p.isDisabled("#corrigirMedida"));await p.keyboard.press("Escape");
 eq(await p.evaluate(()=>ficha.esc.split("\n").length),2);
 await p.click("#voltarBuscaFicha");contem(await p.inputValue("#f-esc"),/00:45/);
 await p.fill("#f-esc",primeira+"\n"+primeira);
 ok(!await p.isVisible("#gasSerieFicha"),"não mostrar comparações ambíguas após duplicação");
});
caso("impede duplicação e não conserva confirmação",async p=>{
 await abrirGas(p);await preencher(p,basico);await salvar(p,"09:30");
 await travada(p);eq(await p.inputValue("#gas-ph"),"");
 await preencher(p,basico);await salvar(p,"09:30");await p.click("#novaMedida");
 eq(await p.evaluate(()=>ficha.esc.split("\n").length),1);
 ok(await p.isVisible("#decisaoEscala"));contem(await texto(p,"#decisaoEscala"),/já existe/i);
 await p.fill("#horaEscala","10:30");await p.click("#novaMedida");
 eq(await p.evaluate(()=>ficha.esc.split("\n").length),2);
 await travada(p);eq(await p.inputValue("#gas-ph"),"");
});
async function mudarPerfil(p,modo){
 if(!await p.isVisible("#perfil"))await p.click("#rotModo");
 await p.selectOption("#perfil",modo);
 if(!await p.isVisible("dialog[open]"))await p.click("#casoAtual");
 if(await p.isVisible("#corrigirIdade")){
   ok(await p.isDisabled("#aplicarPerfil"),"não deve transferir idade incompatível");
   await p.fill("#corrigirIdade",modo==="ped"?"5":"40");
 }
 if(await p.isVisible("#corrigirPeso"))await p.fill("#corrigirPeso",modo==="ped"?"18":"70");
 if(await p.isVisible("#aplicarPerfil"))await p.click("#aplicarPerfil");
}
caso("troca de perfil, privacidade e Novo",async p=>{
 const original=await primeiraNaFicha(p);
 await mudarPerfil(p,"ped");await p.fill("#peso","18");await p.fill("#idade","5");
 eq(await p.inputValue("#f-esc"),original);ok(await p.isDisabled("#copiarRx"));
 ok(!await p.isVisible("#gasSerieFicha"));
 await p.click("#abrirPassagem");ok(await p.isDisabled("#conferirPassagem"));
 ok(!(await p.inputValue("#resumoPassagem")).includes("7,29"));
 await p.click("#plantaoFechar");
 await p.click("#abrirTransferencia");await p.fill("#tr-motivo","Teste");await p.fill("#tr-recurso","Teste");
 ok(await p.isDisabled("#copiarTransferencia"));await p.keyboard.press("Escape");
 await p.click("#modoEsc");await busca(p,"gasometria");await preencher(p,completo);
 await travada(p);ok(await p.isDisabled("#conferirGas"));
 ok(!await p.isVisible("#gasGap"));eq(await p.textContent("#escLinha"),"");
 await p.click("#novoM:visible,#novoPac:visible");await p.click("#novoAdu");
 await p.click("#modoEsc");await busca(p,"gasometria");
 eq(await p.inputValue("#gas-ph"),"");eq(await p.inputValue("#gas-na"),"");
 eq(await p.evaluate(()=>ficha.esc||""),"");ok(!await p.isVisible("#gasComparar"));
 await preencher(p,completo);await p.fill("#horaMedida","17:36");
 const dados=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state,location.href]));
 ok(!/hipótese fictícia|7,29|7\.29|17:36|23:52|104 mEq/i.test(dados));
 if(motor===webkit)await p.context().setOffline(false);
 await p.reload();await p.context().setOffline(true);
 await p.click("#modoEsc");await busca(p,"gasometria");
 eq(await p.inputValue("#gas-ph"),"");eq(await p.inputValue("#gas-na"),"");
 eq(await p.inputValue("#horaMedida"),"");eq(await p.evaluate(()=>ficha.esc||""),"");
});

caso("dimensões de toque e rótulos",async (p,largura)=>{
 const auditar=async estado=>{
   const erros=await p.evaluate(()=>{
     const problemas=[];
     if(document.documentElement.scrollWidth>innerWidth+1)problemas.push("rolagem horizontal da página");
     const abrigo=document.querySelector("header").getBoundingClientRect();
     if(abrigo.right>innerWidth+1)problemas.push("cabeçalho");
     for(const a of document.querySelectorAll(".modo button,.modo button span,.gasometria,.gasCampos input,.gasConfere,.gasometria .btn,.gasometria summary,.gasSerie table,.gasSerie th,.gasSerie td,.gasSerie button,.gasSerie select")){
       const r=a.getBoundingClientRect();
       if(!r.width||!r.height||a.closest("[hidden]")||a.closest("details:not([open])")&&!a.matches("summary"))continue;
       if(r.left< -1||r.right>innerWidth+1||a.scrollWidth>a.clientWidth+2&&a.clientWidth>0)problemas.push([a.id||a.tagName,a.innerText?.slice(0,18),r.width,a.scrollWidth]);
       const alvo=a.closest(".modo")&&innerWidth>=980&&!matchMedia("(pointer:coarse)").matches?32:44;
       if(a.matches("button,.gasConfere,input,select,summary")&&r.height<alvo-.5)problemas.push([a.id||a.tagName,"altura",r.height]);
       if(a.matches(".modo button span")){
         const pai=a.parentElement.getBoundingClientRect();
         if(r.left<pai.left-1||r.right>pai.right+1)problemas.push([a.textContent,"rótulo fora do botão"]);
       }
     }
     return problemas;
   });
   eq(erros,[],estado+" · "+largura+" · "+JSON.stringify(erros));
 };
 await abrirGas(p);await auditar("entrada");
 await preencher(p,completo);await auditar("complemento");
 await salvar(p,"19:00");await preencher(p,segunda);await auditar("comparação");
 await salvar(p,"19:30");await p.click("#novaMedida");await p.click("#modoFicha");await auditar("série");
},[320,375,440,1024,1366]);

caso("gap zero sem falso negativo, inclusive com albumina fracionária",async p=>{
 await adulto(p);
 const r=await calcular(p,{ph:"7,403",pco2:30,hco3:"18,1",na:140,cl:"121,9",alb:4});
 ok(r.ok);eq(r.gap.valor,0);eq(r.gap.corrigido,0);eq(r.gap.aviso,"");
 ok(!/negativo|[−-]0 mEq/i.test(r.linha));
 const r2=await calcular(p,{...basico,na:140,cl:128,alb:"3,999"});
 eq(r2.gap.corrigido,0.0025);contem(r2.linha,/AG corrigido 0,0025 mEq\/L/);
},[1366]);
caso("ordem após remover e reinscrever a primeira coleta",async p=>{
 const a=await primeiraNaFicha(p);
 await p.click("#gasAbrirFicha");await preencher(p,segunda);await salvar(p,"00:12");await p.click("#novaMedida");
 const b=(await p.inputValue("#f-esc")).split("\n")[1];
 await p.fill("#f-esc",b);
 await p.click("#gasAbrirFicha");await preencher(p,completo);await salvar(p,"23:52");await p.click("#novaMedida");
 eq(await p.inputValue("#f-esc"),b+"\n"+a);
 const valores=()=>p.locator('#gasSerieFicha tr[data-valor="ph"] td').allTextContents();
 eq((await valores()).at(-1),"−0,11");eq(await valores(),["7,40","7,29","−0,11"]);
 await p.click("#gasAbrirFicha");await preencher(p,{...completo,ph:"7,287"});
 eq((await p.locator('#gasComparar tr[data-valor="ph"] td').allTextContents()).at(-1),"−0,003");
 await salvar(p);await p.click("#corrigirMedida");
 eq(await valores(),["7,40","7,287","−0,113"]);
});
caso("duplicatas numéricas e horário de cópia",async p=>{
 await abrirGas(p);await preencher(p,completo);await salvar(p,"09:30");
 await preencher(p,{ph:"7,290",pco2:"26,0",hco3:"12,0",na:"140,00",cl:"104.0",alb:"2,0"});
 await salvar(p,"09:30");await p.click("#novaMedida");
 eq(await p.evaluate(()=>ficha.esc.split("\n").length),1,"duplicou apesar dos números iguais");
 ok(await p.isVisible("#gasDuplicada"));
 await p.keyboard.press("Escape");
 await p.fill("#horaMedida","15:34");await travada(p);await p.check("#conferirGas");await p.click("#escCopiar");
 contem(await p.evaluate(()=>window.textoCopiado),/7,290.*26,0.*15:34$/i);
 contem(await p.textContent("#escLinha"),/15:34$/);
 eq(await p.evaluate(()=>ficha.esc.split("\n").length),1);
});
caso("toque no celular deitado",async p=>{
 await p.setViewportSize({width:740,height:320});await p.click("#modoAdu");await p.tap("#modoEsc");
 await p.tap("#abrirGasometria");await p.waitForSelector("#gas-ph");
 await travada(p);eq(await p.evaluate(()=>perfilAtivo),"");
 ok(await p.isVisible("#gasUsarAdulto"),"falta escolher explicitamente o perfil ao chegar sem atendimento");
 await p.tap("#gasUsarAdulto");eq(await p.evaluate(()=>perfilAtivo),"adu");
 eq(await p.inputValue("#idade"),"");eq(await p.inputValue("#peso"),"");
 await p.tap("#gasComplemento summary");await p.waitForSelector("#gas-na");
 await preencher(p,completo);await p.tap("#conferirGas");await travada(p,false);
 await p.tap("#escFicha");await p.waitForFunction(()=>ficha.esc?.includes("7,29"));
 await p.tap("#modoFicha");
 await p.tap("#gasAbrirFicha");await p.waitForSelector("#gas-ph");eq(await p.inputValue("#gas-ph"),"");
},[740]);

caso("exibe limites sem ocultar a diferença que muda a interpretação",async p=>{
 await p.click("#modoAdu");
 const a=await calcular(p,{ph:"7,255",pco2:"28,002",hco3:"12,001"});
 eq(a.comp.posicao,"acima");contem(a.linha,/24,0015–28,0015 mmHg/);
 const b=await calcular(p,{ph:"7,50",pco2:"48",hco3:"36,001"});
 eq(b.comp.posicao,"dentro");contem(b.linha,/47,2006–49,00075 mmHg/);
},[1366]);

caso("opcionais recolhidos continuam visíveis e podem ser retirados",async p=>{
 await abrirGas(p);
 await preencher(p,{...completo,co2:14});
 await p.click("#gasComplemento summary");
 ok(await p.isVisible("#gasDadosAtivos"));
 const resumo=await texto(p,"#gasDadosAtivos");
 for(const parte of ["Na⁺ 140 mEq/L","Cl⁻ 104 mEq/L","Albumina 2 g/dL","CO₂ total sérico 14 mmol/L"])ok(resumo.includes(parte),parte);
 await p.check("#conferirGas");
 await preencher(p,{ph:"7,28"});await travada(p);
 ok(await p.isVisible("#gasDadosAtivos"));
 await p.click("#gasComplemento summary");await p.click("#limparGasOpcionais");
 eq(await p.inputValue("#gas-ph"),"7,28");
 for(const k of ["na","cl","alb","co2"])eq(await p.inputValue("#gas-"+k),"");
 ok(!await p.isVisible("#gasDadosAtivos"));eq(await p.locator("#gasGap").count(),0);
 await p.check("#conferirGas");await p.click("#escCopiar");
 ok(!/Na⁺ 140|AG corrigido|CO₂ total sérico/.test(await p.evaluate(()=>window.textoCopiado)));
 await preencher(p,{ph:"7,45",pco2:40,hco3:"23,93"});
 await travada(p);contem(await texto(p,"#escRes"),/antes do arredondamento/i);
});
caso("a referência da série acompanha a coleta, mesmo após editar campos alheios",async p=>{
 await primeiraNaFicha(p);
 for(const [hora,dados] of [["00:12",segunda],["00:52",{ph:"7,46",pco2:"35",hco3:"24"}]]){
  await p.click("#gasAbrirFicha");await preencher(p,dados);await salvar(p,hora);await p.click("#novaMedida");
 }
 const delta=async()=>p.locator('.gasSerie tr[data-valor="ph"] td').last().textContent();
 await p.selectOption("#gasReferencia","0");eq(await delta(),"+0,17");
 await p.fill("#f-hd","Outro dado fictício");eq(await delta(),"+0,17");
 eq(await p.inputValue("#gasReferencia"),"0");
 await p.click("#gasAbrirFicha");await preencher(p,{ph:"7,50",pco2:48,hco3:36});
 await p.selectOption("#gasReferencia","0");eq(await delta(),"+0,21");
 await p.fill("#horaMedida","01:10");eq(await delta(),"+0,21");
 await preencher(p,{ph:"7,51"});eq(await delta(),"+0,22");
 await p.click("#voltarBuscaFicha");eq(await delta(),"+0,17");
 // A referência some ao retirar a linha de origem.
 const linhas=(await p.inputValue("#f-esc")).split("\n");
 await p.fill("#f-esc",linhas.slice(1).join("\n"));eq(await delta(),"+0,06");eq(await p.locator("#gasReferencia").count(),0);
 await p.click("#gasAbrirFicha");eq(await delta(),"+0,05");
 await p.click("#novoM:visible,#novoPac:visible");await p.click("#novoAdu");
 await p.click("#modoFicha");ok(!await p.isVisible("#gasSerieFicha"));
 await p.click("#modoEsc");await busca(p,"gasometria");await preencher(p,basico);
 ok(!await p.isVisible("#gasComparar"));
});

caso("o atalho da calculadora não se apresenta como favorito sem ser fixado",async p=>{
 await adulto(p);await p.click("#modoEsc");
 await p.click('#atalhosPlantao [data-util="preparo"]');await p.click('[data-favorito="util:preparo"]');await p.click("#preparoFechar");
 await p.click('#atalhosPlantao [data-util="plantao"]');await p.click('[data-favorito="util:plantao"]');await p.click("#plantaoFechar");
 eq(await p.locator("#meusAtalhos button").count(),2);
 eq(await p.locator("#abrirGasometria").count(),1);
 await p.click("#abrirGasometria");await p.click('[data-favorito="esc:gasometria"]');await busca(p,"");
 eq(await p.locator("#meusAtalhos button").count(),3);eq(await p.locator("#abrirGasometria").count(),0);
 await p.click('[data-fixo="esc:gasometria"]');await p.click('[data-favorito="esc:gasometria"]');await busca(p,"");
 eq(await p.locator("#meusAtalhos button").count(),2);
});
caso("não interpreta um valor truncado pelo resumo",async p=>{
 await abrirGas(p);await preencher(p,{...completo,na:"000000000000000000140"});
 await travada(p);ok(!await p.isVisible("#gasGap"));
 await p.click("#gasComplemento summary");
 ok(!/Na⁺ 000000+ mEq/.test(await texto(p,"#gasDadosAtivos")));
},[390]);
rodar().catch(e=>{console.error(e);process.exitCode=1;});
