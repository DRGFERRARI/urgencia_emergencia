/* Fluxos de plantão. Arquivo local sem rede, dados fictícios, prancheta simulada. */
const { chromium, webkit }=require("playwright");
const { pathToFileURL }=require("node:url");
const path=require("node:path"), assert=require("node:assert/strict");
const motor=process.env.WEBKIT?webkit:chromium;
const arquivo=process.env.URL_TESTE||pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const casos=[];
const caso=(nome,executar)=>casos.push({nome,executar});
let n=0;
function igual(a,b,msg){assert.deepEqual(a,b,msg);n++;}
function ok(v,msg){assert.ok(v,msg);n++;}
const texto=(p,s)=>p.locator(s).innerText();
async function perfil(p,modo="adu",peso="70",idade="40"){
  await p.click(modo==="adu"?"#modoAdu":"#modoPed");
  await p.fill("#peso",peso); await p.fill("#idade",idade);
}
async function busca(p,q){await p.fill("#busca",q);await p.evaluate(()=>concluirBuscaPendente());}
caso("pneumonia, Ficha e volta sem perder a edição",async p=>{
  await perfil(p);
  await busca(p,"pneumonia");
  ok((await texto(p,"#lista")).includes("CURB-65"),"a busca por pneumonia deveria encontrar a escala");
  igual(await p.locator("#rol .it").count(),22);
  await p.click("#modoFicha");
  await p.fill("#f-hd","Hipótese simulada");
  await p.fill("#f-busca-med","CURB-65");
  ok(!/Nenhum cartão/.test(await texto(p,"#f-res")));
  await p.click('#f-res [data-escala="curb65"]');
  igual(await texto(p,"#det h3"),"CURB-65");
  ok(await p.isDisabled("#escFicha"));
  await p.click("#escNenhum");
  await p.fill("#horaMedida","11:17");
  await p.click("#escFicha");
  await p.waitForSelector("#f-esc");
  ok((await p.inputValue("#f-esc")).includes("11:17"));
  igual(await p.inputValue("#f-hd"),"Hipótese simulada");
  igual(await p.inputValue("#f-busca-med"),"CURB-65");
  igual(await p.inputValue("#f-cd"),"");
  await p.fill("#f-busca-med","dor torácica");
  await p.click('#f-res [data-escala="heart"]');
  await p.click("#voltarBuscaFicha");
  igual(await p.inputValue("#f-busca-med"),"dor torácica");
  await p.click("#modoAdu");
  await busca(p,"TEP"); ok((await texto(p,"#lista")).includes("PERC"));
  await busca(p,"diluição");ok(await p.isVisible('#lista [data-util="preparo"]'));
  await busca(p,"passagem");ok(await p.isVisible('#lista [data-util="plantao"]'));
});
async function rodar(){
 const b=await motor.launch();
 let erros=0;
 try{
  for(const {nome,executar} of casos){
    if(process.env.CASO&&!nome.includes(process.env.CASO))continue;
    for(const largura of [390,1366]){
      const p=await b.newPage({viewport:{width:largura,height:840},colorScheme:largura===390?"dark":"light"});
      const falhas=[];p.on("pageerror",e=>falhas.push(e.message));
      p.setDefaultTimeout(2800);
      await p.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{window.copiaTeste=t;}}});});
      try{
        await p.route(/^https?:/,r=>r.abort());
        await p.goto(arquivo);
        await p.context().setOffline(true);
        await executar(p,largura);
        igual(falhas,[]);
        console.log("OK",largura,nome);
      }catch(e){console.error("FALHA",largura,nome,e, falhas);erros++;}
      finally{await p.close();}
    }
  }
 }finally{await b.close();}
 assert.ok(n>0);assert.equal(erros,0);console.log("OK",n,"verificações",motor.name());
}

caso("preparo independente e cinco cálculos",async p=>{
  await perfil(p,"adu","60");
  await busca(p,"diluição");
  await p.click('#lista [data-util="preparo"]');
  const entrada=async dados=>{for(const [id,v] of Object.entries(dados))await p.fill("#prep-"+id,v);};
  const modo=x=>p.selectOption("#prep-modo",x);
  const res=()=>texto(p,"#resultadoPreparo");
  const valor=async()=>texto(p,"#resultadoPreparo output");
  await entrada({rotulo:"10",ampola:"2",dose:"25"});
  igual(await valor(),"2,5 mL");
  ok(/2ª ampola\s*0,5 mL/.test(await res()));
  await entrada({rotulo:"0,1",ampola:"1",dose:"0.3"});
  igual(await valor(),"3 mL");
  ok(!/4ª/.test(await res()));
  for(const dose of ["0","-1","1e3","1 000","1,2.4","12..5","0,00000001","1mg","NaN","","1,"]){
    await entrada({dose});
    igual(await p.locator("#resultadoPreparo output").count(),0,dose);
  }
  await p.selectOption("#prep-unidade","pct");
  igual(await p.inputValue("#prep-rotulo"),"");
  await entrada({rotulo:"2",ampola:"5",dose:"30"});igual(await valor(),"1,5 mL");
  await p.selectOption("#prep-unidade","total");
  await entrada({rotulo:"50",ampola:"2",dose:"12,5"});igual(await valor(),"0,5 mL");
  await modo("solucao");
  await entrada({rotulo:"4",ampola:"5",quantidade:"2",final:"100"});
  igual(await valor(),"0,4 mg/mL");ok((await res()).includes("90 mL"));
  await entrada({final:"9"});ok((await res()).includes("menor"));
  await entrada({quantidade:"1,1",final:"30"});igual(await p.locator("#resultadoPreparo output").count(),0);
  await modo("alvo");await entrada({rotulo:"50",ampola:"10",alvo:"10",final:"100"});
  igual(await valor(),"20 mL");ok((await res()).includes("80 mL"));
  await entrada({alvo:"51"});igual(await p.locator("#resultadoPreparo output").count(),0);
  await modo("bomba");
  await entrada({concentracao:"60",vazao:"12"});
  igual(await valor(),"0,2 mcg/kg/min");
  await p.selectOption("#prep-unidade","mg");igual(await p.inputValue("#prep-concentracao"),"");
  await entrada({concentracao:"0,06",vazao:"12"});igual(await valor(),"0,2 mcg/kg/min");
  await modo("tempo");
  await entrada({volume:"500",tempo:"120"});igual(await valor(),"250 mL/h");
  ok(!(await res()).includes("gotas/min"));
  await p.selectOption("#prep-equipo","60");ok((await res()).includes("250 gotas/min"));
  await p.click("#limparPreparo");igual(await p.locator("#resultadoPreparo output").count(),0);
  await p.click("#preparoFechar");
  igual(await p.evaluate(()=>[ficha.cd,contaSel(),Object.keys(infSel).length,ficha.eventos.length]),["",0,0,0]);
});

caso("SRI · etapas, alergia, apresentações e faixas etárias",async p=>{
  await perfil(p);
  await busca(p,"SRI");
  const etapa=(i,k)=>'#roteiro .passo[data-etapa="'+i+'"] [data-farmaco="'+k+'"]';
  const et=etapa(2,"Etomidato"),cet=etapa(2,"Cetamina"),su=etapa(3,"Succinilcolina (suxametônio)");
  igual(await p.locator("#roteiro .passo").count(),4);
  ok((await texto(p,et)).includes("14 – 21 mg"));
  ok((await texto(p,cet)).includes("35 – 70 mg"));
  ok((await texto(p,su)).includes("7 – 10,5 mL"));
  const pos=await texto(p,'#roteiro [data-etapa="4"]');
  ok(pos.includes("mL/h")&&!pos.includes("pré-indução")&&!pos.includes("70 – 210 mcg"),"mistura entre bomba e indução");
  await p.check('#roteiro .listaPreparo input:first-of-type >> nth=0');
  await p.fill("#idade","60");
  igual(await p.locator("#roteiro input:checked").count(),0);
  ok((await texto(p,et)).includes("10,5 – 14 mg"));
  ok((await texto(p,etapa(2,"Propofol"))).includes("Individualizar"));
  await p.fill("#idade","");
  igual(await p.locator("#roteiro .doseSRI").count(),0);
  await p.fill("#idade","40");
  await p.fill("#peso","70x");igual(await p.locator("#roteiro .doseSRI").count(),0);
  await p.fill("#peso","70");
  await p.evaluate(()=>{ficha.ale="Etomidato";ficha.alergiaEstado="referida";render();});
  igual(await p.locator(et+" .doseSRI").count(),0);
  ok(/alergia/i.test(await texto(p,et)));
  await p.click(su+" button");
  await p.selectOption("#det select[aria-label^='Apresentação']", {index:1});
  ok((await texto(p,su)).includes("1,4 – 2,1 mL"));
  await p.click("#modoPed");
  igual(await p.locator("#roteiro .doseSRI").count(),0);
  await p.evaluate(()=>limparPaciente());
  await perfil(p,"ped","18","5");await busca(p,"iot");
  ok((await texto(p,cet)).includes("0,9 – 1,8 mL"));
  ok(!(await texto(p,cet)).includes("Dose IM"));
  await p.click(cet+" button");
  await p.selectOption("#det select[aria-label^='Apresentação']", {index:1});
  igual(await p.locator(cet+" .doseSRI").count(),0,"procedimento pediátrico tratado como indução");
  igual(await p.evaluate(()=>[ficha.cd,contaSel(),ficha.eventos.length]),["",0,0]);
});

caso("passagem · somente o que foi feito, pendências, revisão e Novo",async p=>{
  await perfil(p);
  await p.click("#modoFicha");
  await p.fill("#f-hd","Hipótese fictícia 133");
  await p.fill("#f-cd","PROPOSTA EM PLANO");
  await p.evaluate(()=>{
    ficha.revisoes.push({horario:"10:20",resposta:"Anterior"},{horario:"11:45",resposta:"Melhora simulada"});
    ficha.transferencia={motivo:"Não incluir na passagem",exames:[{nome:"Exame fictício",situacao:"aguardando"}]};
    registrarEvento("Administração confirmada","11:30","ADMINISTRAÇÃO SIMULADA");
    registrarEvento("Ajuste proposto","11:40","APENAS PROPOSTO");
    atualizarFicha();
  });
  await p.fill("#f-ale","Agente fictício");
  await p.fill("#alergiaReacao","Reação simulada");
  const abrir=()=>p.click("#abrirPassagem"),fechar=()=>p.click("#plantaoFechar");
  const resumo=()=>p.inputValue("#resumoPassagem");
  await abrir();
  ok(await p.isDisabled("#conferirPassagem"));
  await p.fill("#turno-situacao","Em observação");
  ok(await p.isDisabled("#conferirPassagem"),"alergia livre pendente");
  await fechar();await p.check(".alergias input[type=checkbox]");await abrir();
  ok(await p.isEnabled("#conferirPassagem"),await texto(p,"#passagem"));
  await p.fill("#turno-resumo","Síntese fictícia");
  await p.fill("#turno-suporte","Suporte simulado");
  await p.fill("#turno-contingencia","Se mudar, comunicar a equipe");
  await p.fill("#tarefa-0","Conferir exame");
  await p.click("#adicionarPendencia");
  await p.fill("#tarefa-1","Revisar o caso");
  await p.check(".pendenciaTurno:nth-child(2) input[type=checkbox]");
  let saida=await resumo();
  for(const item of ["Em observação","Hipótese fictícia 133","Síntese fictícia","Agente fictício","Reação simulada",
    "11:30 · ADMINISTRAÇÃO SIMULADA","11:45","Melhora simulada","Exame fictício · Aguardando resultado","Suporte simulado",
    "Conferir exame","Se mudar, comunicar a equipe"])ok(saida.includes(item),item);
  ok(!/PROPOST|Anterior|Revisar o caso|Não incluir/.test(saida));
  ok(await p.isDisabled("#copiarPassagem"));
  await p.check("#conferirPassagem");
  ok(await p.isEnabled("#copiarPassagem"));
  await p.fill("#tarefa-1","Nova tarefa");
  ok(!await p.isChecked("#conferirPassagem"));
  ok(!await p.isChecked(".pendenciaTurno:nth-child(2) input[type=checkbox]"));
  ok(await p.isDisabled("#copiarPassagem"));
  await p.fill("#turno-suporte","Vazão de __ mL/h");
  ok(await p.isDisabled("#conferirPassagem"));
  await p.fill("#turno-suporte","Cuidado em curso");
  await p.check("#conferirPassagem");
  await p.click("#copiarPassagem");
  igual(await p.evaluate(()=>window.copiaTeste),await resumo());
  ok(!(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,history.state,location.href]))).includes("fictícia"));
  await fechar();
  ok(await p.evaluate(()=>perdeAoSair()));
  await p.fill("#f-hd","Hipótese revista");
  await abrir();
  ok((await resumo()).includes("Hipótese revista"));
  igual(await p.inputValue("#tarefa-1"),"Nova tarefa");
  ok(!await p.isChecked("#conferirPassagem"));
  await fechar();
  await p.evaluate(()=>{ficha.transferencia.exames[0].situacao="";});
  await abrir();
  ok(await p.isDisabled("#conferirPassagem"));
  await fechar();
  const novo=()=>p.click("#novoM:visible,#novoPac:visible");
  await novo();ok((await texto(p,"#novoAtendimento")).includes("passagem de plantão"));
  await p.keyboard.press("Escape");await abrir();igual(await p.inputValue("#tarefa-1"),"Nova tarefa");await fechar();
  await novo();await p.click("#novoPed");await p.click("#modoFicha");await abrir();
  igual(await p.inputValue("#turno-situacao"),"");igual(await p.inputValue("#tarefa-0"),"");
  ok(!/simulad|fictíci|Hipótese revista|Nova tarefa/i.test(await resumo()));
});

caso("favoritos e busca · voltar de Escalas, remover, persistir apenas IDs",async p=>{
  await perfil(p);
  const fixar=k=>p.click('[data-favorito="'+k+'"]');
  const fixado=k=>'#meusAtalhos [data-fixo="'+k+'"]';
  const preparo='#lista [data-util="preparo"]';
  await p.click(preparo);await fixar("util:preparo");await p.click("#preparoFechar");
  igual(await p.locator(preparo).count(),1,"ferramenta duplicada ao fixar");
  await p.click(fixado("util:preparo"));await fixar("util:preparo");await p.click("#preparoFechar");
  igual(await p.locator(preparo).count(),1,"remoção não deve esconder o atalho comum");
  await busca(p,"SRI");await fixar("rota:adu:sri");
  await p.click("#modoFicha");await p.fill("#f-hd","Sessão fictícia");
  await p.fill("#f-busca-med","pneumonia");
  await p.click('[data-escala="curb65"]');await fixar("esc:curb65");
  await p.click("#voltarBuscaFicha");igual(await p.inputValue("#f-hd"),"Sessão fictícia");
  await p.click("#modoAdu");await busca(p,"");
  ok(await p.isVisible(fixado("rota:adu:sri")));
  igual(await p.locator("#lista button").filter({hasText:/^SRI$/}).count(),1,"SRI duplicada nos atalhos");
  await p.click(fixado("esc:curb65"));igual(await texto(p,"#det h3"),"CURB-65");
  await busca(p,"");await p.click(fixado("esc:curb65"));igual(await texto(p,"#det h3"),"CURB-65");
  await busca(p,"dipirona");await p.click('[data-biblioteca="adu"]');
  igual(await p.inputValue("#busca"),"dipirona");
  await busca(p,"");await p.click(fixado("rota:adu:sri"));ok(await p.isVisible("#roteiro"));
  await busca(p,"");await p.click("#modoPed");
  igual(await p.locator(fixado("rota:adu:sri")).count(),0);
  igual(await p.evaluate(()=>JSON.parse(localStorage.getItem("dose.atalhos.v1"))),["rota:adu:sri","esc:curb65"]);
  await p.evaluate(()=>limparPaciente());
  await p.context().setOffline(false);
  await p.reload();
  await p.context().setOffline(true);
  await p.click("#modoAdu");
  ok(await p.isVisible(fixado("esc:curb65")));
  ok(await p.isVisible(fixado("rota:adu:sri")));
  igual(await p.inputValue("#peso"),"");
  await p.click(fixado("esc:curb65"));await fixar("esc:curb65");
  igual(await p.evaluate(()=>JSON.parse(localStorage.getItem("dose.atalhos.v1"))),["rota:adu:sri"]);
});


caso("volumes de diluente, concentração em mcg e bloqueios por kg",async p=>{
  await p.click("#modoAdu");await busca(p,"diluição de medicamentos");
  await p.click('#lista [data-util="preparo"]');
  const entrada=async dados=>{for(const [id,v] of Object.entries(dados))await p.fill("#prep-"+id,v);};
  const escolha=(campo,v)=>p.selectOption("#prep-"+campo,v);
  const resultado=()=>texto(p,"#resultadoPreparo");
  const valor=()=>texto(p,"#resultadoPreparo output");
  const semResultado=async()=>igual(await p.locator("#resultadoPreparo output").count(),0);
  await escolha("modo","solucao");
  await escolha("base","diluente");
  await entrada({rotulo:"4",ampola:"5",quantidade:"2",diluente:"90"});
  igual(await valor(),"0,4 mg/mL");
  ok(/Volume final\s*100 mL/.test(await resultado()));
  await escolha("base","final");await semResultado();igual(await p.inputValue("#prep-final"),"");
  await escolha("modo","alvo");await escolha("unidadeAlvo","mcg");
  await entrada({rotulo:"2",ampola:"2",alvo:"10",final:"100"});
  igual(await valor(),"0,5 mL");ok((await resultado()).includes("99,5 mL"));
  await escolha("modo","dose");await escolha("unidade","mcg");await escolha("massa","mcg");
  await entrada({rotulo:"50",ampola:"5",dose:"375"});
  igual(await valor(),"7,5 mL");
  await entrada({dose:"1.000"});await semResultado();
  await entrada({rotulo:"99999999",dose:"0,000001"});await semResultado();
  await escolha("modo","bomba");
  await entrada({concentracao:"1000",vazao:"12"});await semResultado();
  await escolha("saida","mg/h");igual(await valor(),"12 mg/h");
  await escolha("saida","mcg/min");igual(await valor(),"200 mcg/min");
  await escolha("saida","mcg/kg/min");await semResultado();
  await p.click("#preparoFechar");await perfil(p,"adu","25","40");
  await p.click('#lista [data-util="preparo"]');await escolha("modo","bomba");
  await entrada({concentracao:"1000",vazao:"12"});await semResultado();
  await p.click("#preparoFechar");await p.fill("#peso","60");
  await p.click('#lista [data-util="preparo"]');await escolha("modo","bomba");
  await entrada({concentracao:"1000",vazao:"12"});
  await escolha("saida","mg/kg/h");igual(await valor(),"0,2 mg/kg/h");
  await escolha("saida","mcg/kg/h");igual(await valor(),"200 mcg/kg/h");
  await escolha("modo","tempo");await escolha("periodo","h");
  await entrada({volume:"100",tempo:"1,5"});await escolha("equipo","20");
  igual(await valor(),"≈ 66,666667 mL/h");
  ok((await resultado()).includes("≈ 22,222222 gotas/min"));
  await p.click("#preparoFechar");
  await p.click('#lista [data-util="preparo"]');igual(await p.inputValue("#prep-rotulo"),"");
  await semResultado();
});

caso("SRI · cartão correto no pós e retorno à etapa, em ambos os perfis",async (p,largura)=>{
  for(const modo of ["adu","ped"]){
    await p.evaluate(()=>limparPaciente());
    await perfil(p,modo,modo==="adu"?"70":"18",modo==="adu"?"40":"5");
    await busca(p,"intubação");
    await p.click('[data-util="intubacao"]');
    const alvo='#roteiro [data-etapa="4"]';
    if(largura<980){
      for(const k of [2,3,4]){
        await p.click('#roteiro .irEtapa [aria-controls="etapaSRI-'+k+'"]');
        igual(await p.evaluate(()=>document.activeElement.dataset.etapa),String(k));
        ok(await p.evaluate(()=>{
          const top=document.activeElement.getBoundingClientRect().top;
          return top>=document.querySelector("header").offsetHeight-1&&top<innerHeight-88;
        }));
        igual(await p.locator("#roteiro .listaPreparo input:checked").count(),0);
      }
    }
    const nomes=await p.locator(alvo+" .opcaoSRI").evaluateAll(lista=>lista.map(x=>x.dataset.farmaco));
    igual(nomes.length,modo==="adu"?3:2);
    for(const [i,nome] of nomes.entries()){
      await p.locator(alvo+" .opcaoSRI button").nth(i).click();
      ok((await texto(p,"#det h3")).includes(nome));
      ok((await texto(p,"#det .posSRI")).includes(nome.split(" — ")[0]));
      ok((await texto(p,".posSRI + .res")).includes("mL/h"));
      ok(await p.evaluate(()=>{
        const r=document.querySelector("#det .posSRI").getBoundingClientRect();
        return r.top>=document.querySelector("header").getBoundingClientRect().bottom-2&&r.bottom<innerHeight;
      }),"o destino da infusão deve estar visível acima das doses");
      await p.click("#det .posSRI button");
      igual(await p.evaluate(()=>document.activeElement.dataset.etapa),"4");
    }
    igual(await p.evaluate(()=>[ficha.cd,contaSel(),ficha.eventos.length]),["",0,0]);
    await p.evaluate(()=>{filtroFarmacia=true;render();});
    igual(await p.locator("#roteiro .doseSRI").count(),0,"apresentação não conferida na farmácia");
    await p.locator(alvo+" .opcaoSRI button").first().click();
    ok(await p.isVisible("#det .posSRI .avisoFarmaciaSRI"),"advertência de farmácia ausente no destino da infusão");
    await p.evaluate(()=>{filtroFarmacia=false;render();});
    await p.click("#modoFicha");await p.fill("#f-busca-med","SRI");
    ok(await p.isVisible("#f-res #roteiro .listaPreparo"));
    await p.locator("#roteiro .listaPreparo input").first().check();
    ok(await p.evaluate(()=>perdeAoSair()));
    await p.evaluate(()=>limparPaciente());
    igual(await p.evaluate(()=>ficha.sri),undefined);
  }
});

caso("atalhos por problema e retorno à Ficha pelo navegador",async p=>{
  await perfil(p,"ped","18","5");
  await busca(p,"TCE");
  igual(await p.locator('#lista [data-escala^="pecarn"]').count(),2);
  igual(await p.locator('#lista [data-escala="tc_cranio_canadense"]').count(),0);
  await p.click('[data-escala="pecarn_2oumais"]');
  ok((await texto(p,"#det h3")).includes("2 anos ou mais"));
  await p.click("#modoFicha");
  await p.fill("#f-hd","Rascunho fictício");
  await p.fill("#f-busca-med","pneumonia");
  igual(await p.locator("#f-res [data-escala=curb65]").count(),0);
  await p.fill("#f-busca-med","tep");
  igual(await p.locator("#f-res [data-escala=perc]").count(),0);
  await p.fill("#f-busca-med","TCE");
  await p.click('[data-escala="glasgow_pediatrico"]');
  await p.goBack();await p.waitForSelector("#f-hd");
  igual(await p.inputValue("#f-busca-med"),"TCE");
  igual(await p.inputValue("#f-hd"),"Rascunho fictício");
  await p.click("#escalasFicha");await p.click("#voltarBuscaFicha");
  igual(await p.evaluate(()=>document.activeElement.id),"escalasFicha");
  await p.evaluate(()=>limparPaciente());await perfil(p);
  await p.click("#modoFicha");await p.fill("#f-busca-med","TCE");
  igual(await p.locator('#f-res [data-escala^="pecarn"]').count(),0);
  igual(await p.locator('#f-res [data-escala="tc_cranio_canadense"]').count(),1);
});


caso("passagem · sinais vitais, perfil incompatível, alergia e edição antiga",async p=>{
  await p.click("#modoAdu");
  const abrir=()=>p.click('#lista [data-util="plantao"],#abrirPassagem'),fechar=()=>p.click("#plantaoFechar");
  await abrir();await p.fill("#turno-situacao","Observação simulada");
  ok(await p.isDisabled("#conferirPassagem"));ok(await p.isVisible("#perfilPassagem"));
  await fechar();
  await perfil(p);
  await p.click("#modoPed");await abrir();
  ok(await p.isDisabled("#conferirPassagem"));await p.click("#perfilPassagem");
  igual(await p.evaluate(()=>modoApp),"adu");
  await p.click("#modoFicha");
  await p.fill("#f-pa","121x81");await p.fill("#f-ale","Dipirona");
  await p.fill("#f-hd","Hipótese inicial");
  await abrir();
  ok((await p.inputValue("#resumoPassagem")).includes("121x81 mmHg"));
  igual(await p.inputValue("#turno-situacao"),"Observação simulada");
  await p.fill("#tarefa-0","Conferir dipirona");
  ok(await p.isDisabled("#conferirPassagem"));ok((await texto(p,"#passagem")).includes("alergia referida"));
  await p.fill("#tarefa-0","Revisar evolução");ok(await p.isEnabled("#conferirPassagem"));await fechar();
  await p.evaluate(()=>{
    const e=$("rxTexto");
    e.value+="\nAnotação manual fictícia";e.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await abrir();
  ok((await texto(p,"#passagem")).includes("edição manual"));
  ok(!(await p.inputValue("#resumoPassagem")).includes("Anotação manual fictícia"));
  ok(await p.isEnabled("#conferirPassagem"));
  await fechar();
  await p.click("#modoAdu");await p.fill("#peso","82");
  await abrir();
  ok(await p.isDisabled("#conferirPassagem"));
  ok((await texto(p,"#passagem")).includes("Revise a edição manual"));
  await fechar();await p.click("#modoFicha");
  ok((await p.inputValue("#rxTexto")).includes("Anotação manual fictícia"));
  ok(await p.isDisabled("#copiarRx"));
});


caso("SRI · a apresentação pediátrica de procedimento permanece fora da indução",async p=>{
  await perfil(p,"ped","18","5");await busca(p,"SRI");
  const cet='#roteiro [data-etapa="2"] [data-farmaco="Cetamina"]';
  await p.click(cet+" button");
  const apresentacao="#det select[aria-label^='Apresentação']";
  await p.selectOption(apresentacao,{index:1});
  igual(await p.locator("#det .voltaSRI").count(),0,"cartão de procedimento rotulado como indução");
  igual(await p.locator("#det .res,#det .acoes2 button.acao:enabled").count(),0);
  ok(!/\bmg\b/i.test(await texto(p,"#rol .it.on .rs")));
  ok((await texto(p,"#det")).includes("fora da SRI"));
  await p.selectOption(apresentacao,{index:0});
  ok((await texto(p,"#det .voltaSRI")).includes("Indução"));
  await p.selectOption(apresentacao,{index:1});
  await p.click("#consultarProcedimento");
  igual(await p.locator("#roteiro").count(),0);
  ok((await texto(p,"#det .acoes2")).includes("PROCEDIMENTO"));
  await p.click("#det .acoes2 button.acao");
  igual(await p.evaluate(()=>ficha.planos.length),1);
  await busca(p,"IOT");
  igual(await p.locator("#acoesTema button").filter({hasText:/Confirmar realização/}).count(),0);
  await p.click("#modoFicha");await p.fill("#f-busca-med","SRI");
  igual(await p.locator("#acoesTema button").filter({hasText:/Confirmar realização/}).count(),0);
  ok((await p.inputValue("#f-cd")).includes("PROCEDIMENTO"));
  igual(await p.evaluate(()=>ficha.eventos.length),0);
});

caso("escalas · problemas por perfil e nenhuma transferência incompatível",async p=>{
  await perfil(p,"ped","18","5");await p.click("#modoFicha");await p.click("#escalasFicha");
  for(const [q,id] of [["pneumonia","curb65"],["sepse","qsofa"],["TEP","wells_tep"],["TCE","tc_cranio_canadense"]]){
    await busca(p,q);
    igual(await p.locator('#rol [data-id="'+id+'"]').count(),0,q);
  }
  await busca(p,"CURB-65");
  ok(await p.isVisible("#det .esc"),"consulta nominal não acessível");
  await p.click("#escNenhum");
  ok(await p.isDisabled("#escFicha"));ok(await p.isDisabled("#escCopiar"));
  ok((await texto(p,"#det")).includes("Somente consulta"));
  igual(await p.evaluate(()=>ficha.esc||""),"");
  await p.click("#voltarBuscaFicha");
  await p.fill("#f-busca-med","TCE");
  await p.click('[data-escala="pecarn_menor2"]');
  ok((await texto(p,"#det")).includes("Somente consulta"));
  await p.click("#voltarBuscaFicha");
  await p.click('[data-escala="pecarn_2oumais"]');
  ok(!(await texto(p,"#det")).includes("Somente consulta"));
  await p.click("#voltarBuscaFicha");igual(await p.inputValue("#f-esc"),"");
});


caso("passagem · não reativar linha de medicamento antiga ou duplicada",async p=>{
  await perfil(p);await busca(p,"SRI");
  await p.click('#roteiro [data-farmaco="Etomidato"] button');
  await p.click("#det .acoes2 .acao");
  await p.click("#modoFicha");
  const linha=await p.inputValue("#f-cd");ok(/ETOMIDATO/i.test(linha));
  await p.click("#abrirPassagem");await p.fill("#turno-situacao","Em observação");
  await p.fill("#tarefa-0",linha);ok(await p.isEnabled("#conferirPassagem"));
  await p.fill("#turno-contingencia",linha);ok(await p.isDisabled("#conferirPassagem"));
  ok((await texto(p,"#passagem")).includes("duplicada"));
  await p.fill("#turno-contingencia","");await p.click("#plantaoFechar");
  await p.fill("#f-cd","");await p.fill("#peso","95");
  await p.click("#abrirPassagem");ok(await p.isDisabled("#conferirPassagem"));
  ok((await texto(p,"#passagem")).includes("retirada do plano"));
  await p.check(".pendenciaTurno input[type=checkbox]");
  ok(await p.isEnabled("#conferirPassagem"));
  await p.fill("#turno-contingencia",linha);ok(await p.isDisabled("#conferirPassagem"));
  await p.fill("#turno-contingencia","");await p.click("#plantaoFechar");
  await p.evaluate(l=>{registrarEvento("Administração confirmada","10:42",l);},linha);
  await p.click("#abrirPassagem");
  ok((await p.inputValue("#resumoPassagem")).includes("10:42 · "+linha));
  ok(await p.isEnabled("#conferirPassagem"));
});


caso("medidas seriadas · perfil corrigido preserva o original e bloqueia saídas incompatíveis",async p=>{
  const selecionar=async modo=>{
    if(!await p.isVisible("#perfil"))await p.click("#rotModo");
    await p.selectOption("#perfil",modo);
    if(!await p.isVisible("dialog[open]"))await p.click("#casoAtual");
    if(await p.isVisible("#aplicarPerfil"))await p.click("#aplicarPerfil");
  };
  await selecionar("adu");await p.click("#modoEsc");await busca(p,"CURB-65");
  await p.click("#escNenhum");await p.fill("#horaMedida","14:35");await p.click("#escFicha");
  await p.locator("#det label.ck").first().click();await p.click("#escRestantes");
  await p.click("#escFicha");await p.fill("#horaEscala","15:35");await p.click("#novaMedida");
  const original=await p.evaluate(()=>ficha.esc);
  ok(original.includes("14:35")&&original.includes("15:35"));
  await selecionar("ped");await p.click("#modoFicha");
  await p.fill("#peso","18");await p.fill("#idade","5");
  igual(await p.inputValue("#f-esc"),original);
  ok(await p.isDisabled("#copiarRx"),"Ficha incompatível ainda exportável");
  await p.click("#abrirPassagem");await p.fill("#turno-situacao","Observação fictícia");
  ok(await p.isDisabled("#conferirPassagem"));
  ok(!(await p.inputValue("#resumoPassagem")).includes("baixo risco"));
  await p.click("#reverMedidasPassagem");
  igual(await p.evaluate(()=>document.activeElement.id),"f-esc");
  const inicial=original.split("\n")[0];
  await p.fill("#f-esc",inicial);
  await p.click("#abrirPassagem");ok(await p.isDisabled("#conferirPassagem"));
  await p.click("#plantaoFechar");
  await p.click("#abrirTransferencia");await p.fill("#tr-motivo","Avaliação simulada");await p.fill("#tr-recurso","Recurso simulado");
  ok(await p.isDisabled("#copiarTransferencia"));
  await p.keyboard.press("Escape");
  await p.fill("#f-esc","Registro livre sem a medida anterior");
  await p.click("#abrirPassagem");ok(await p.isEnabled("#conferirPassagem"));
  await p.fill("#tarefa-0",inicial);ok(await p.isDisabled("#conferirPassagem"));
  await p.fill("#tarefa-0","");ok(await p.isEnabled("#conferirPassagem"));
  await p.click("#plantaoFechar");
  await p.fill("#f-esc",inicial);ok(await p.isDisabled("#copiarRx"));
  await p.evaluate(()=>limparPaciente());
  igual(await p.evaluate(()=>ficha.medidasEnviadas),undefined);
});

rodar().catch(e=>{console.error(e);process.exitCode=1;});
