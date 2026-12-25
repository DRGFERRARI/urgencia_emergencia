/* Fluxo de Pediatria. Contexto isolado e dados fictícios. Não usar a área de transferência do aparelho. */
const {chromium,webkit}=require("playwright"), assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url"), path=require("node:path");
const url=process.env.URL_TESTE||pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor=process.env.WEBKIT?webkit:chromium, casos=[];
const teste=(grupo,nome,largura,rodar)=>casos.push({grupo,nome,largura,rodar});
let n=0;
function ok(x,msg){assert.ok(x,msg);n++;}
async function abrir(p,nome,ap=0,peso=18,idade=68){
  await p.evaluate(({nome,ap,peso,idade})=>{
    if(modoApp!=="ped")trocarModo("ped");
    const m=MEDS.find(x=>x.nome===nome);
    if(!m)throw Error("Não consta no catálogo "+nome);
    perfilAtivo="ped";$("idadeUn").value="m";$("idade").value=idade??"";$("peso").value=peso??"";
    $("busca").value="";definirAp(chave(m),ap);abrirItem(m);
  },{nome,ap,peso,idade});
}
const acao=(p,re)=>p.locator("#det .acoes2 button").filter({hasText:re}).first();
const rx=p=>acao(p,/\+ Receita|Na receita/i);
const ps=p=>acao(p,/\+ Conduta|Adicionado/i);
const novo=p=>p.evaluate(()=>limparPaciente());
async function executar(){
  const lista=casos.filter(x=>!process.argv[2]||process.argv[2].split(",").includes(x.grupo));
  assert(lista.length,"Grupo inexistente");
  const b=await motor.launch();let falhas=0;
  try{
    for(const {grupo,nome,largura,rodar} of lista){
      const p=await b.newPage({viewport:{width:largura,height:largura<980?800:860},locale:"pt-BR",colorScheme:largura===390?"dark":"light",isMobile:largura<980,hasTouch:largura<980});
      const erros=[];p.on("pageerror",e=>erros.push(e.message));p.setDefaultTimeout(4300);
      try{
        await p.addInitScript(()=>{
          window.copias=[];
          Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>window.copias.push(t)}});
          document.execCommand=()=>false;
        });
        await p.goto(url,{timeout:25000});
        if(await p.isVisible("#irDireto"))await p.click("#irDireto");
        await p.evaluate(()=>document.fonts.ready);await p.click("#modoPed");
        await rodar(p);ok(!erros.length,erros.join(" | "));console.log("OK",grupo,nome,largura);
      }catch(e){falhas++;console.error("FALHA",grupo,nome,largura,e.message.slice(0,430),e.stack.split("\n").filter(x=>x.includes("pediatria.test.js:")).slice(-2).join(" "));}
      finally{await p.close();}
    }
  }finally{await b.close()}
  if(falhas)throw Error(falhas+" cenário(s) com falha");
  console.log("OK",n,"verificações de Pediatria em",motor.name());
}
teste("dados","campos junto à decisão e entrada incompleta em todas as apresentações",390,async p=>{
  const r=await p.evaluate(()=>{
    const erros=[];let total=0,semPeso=0,semIdade=0,invalidas=0;
    const exige=(x,id,detalhe)=>{if(!x)erros.push(id+" "+detalhe);};
    perfilAtivo="ped";$("idadeUn").value="m";
    for(const m0 of MEDS)for(const [k] of (m0.aps||[m0]).entries()){
      definirAp(m0.nome,k);
      const id=REVISAO_DA_DOSE[m0.nome][0]+"."+k,m=efetivo(m0),usa=!m.somenteReferencia||m.tabelaConferencia;
      total++;
      for(const [kg,meses] of [["",""],["18",""],["18","2,"],["0","68"],["18","0"],["18","216"],["150,01","68"],["2,99","68"]]){
        $("peso").value=kg;$("idade").value=meses;
        const {w,i}=lerEntradas(),valido=w>=3&&w<=150;
        const card=cartao(m0,w,i,valido),qt=s=>card.querySelectorAll(s).length;
        const idade=qt('.pedirDado [aria-controls="idade"]'),peso=qt('.pedirDado [aria-controls="peso"]');
        exige(idade<=1&&peso<=1,id,"atalho repetido");
        if(!kg){
          if(usa)semPeso++;
          exige(peso===Number(!!usa),id,"peso");
        }
        if(kg==="18"&&meses===""){
          const precisa=usa&&(m.cadInfantil||faltaIdadeCalculo(m,w,i)||restricaoPaciente(m,true,w,i).startsWith("informe a idade"));
          if(precisa)semIdade++;
          exige(idade===Number(!!precisa),id,"idade");
          exige(!idade||!Array.from(card.querySelectorAll(".tag")).some(x=>/^Informe a idade/i.test(x.textContent)),id,"aviso repetido");
        }
        if(meses==="2,"){
          exige(idade===Number(!!usa),id,"correção da idade");
          if(usa)exige(/corrig|inválid/i.test(resumoDose(m0,w,i,valido).txt),id,"resumo durante edição");
        }
        if(!valido||meses==="2,"||i!=null&&(i<1||i>=216)){
          invalidas++;
          exige(!qt(".dose-cx.calc,.pslinha,.previaRx,.doseNaReceita,.medidaOral input"),id,"valor residual em "+kg+"/"+meses);
          exige(!qt(".acoes2 .acao:not(:disabled)"),id,"ação sem dados");
        }
      }
    }
    return {total,semPeso,semIdade,invalidas,erros};
  });
  ok(!r.erros.length,JSON.stringify(r.erros.slice(0,10)));
  ok(r.total===254&&r.semPeso===239&&r.semIdade>195&&r.semIdade<239&&r.invalidas===1778,JSON.stringify(r));
});
teste("dados","atalho sem modal, unidade, limite e correção no mesmo cartão",360,async p=>{
  await abrir(p,"Dipirona oral",0,"","");
  for(const [id,valor] of [["peso","18,5"],["idade","2"]]){
    const a=p.locator('#det .pedirDado [aria-controls="'+id+'"]');
    ok(await a.count()===1,"atalho "+id);
    await a.tap();
    ok(await p.evaluate(id=>document.activeElement===$(id),id),"foco "+id);
    await p.fill("#"+id,valor);
    ok(await p.locator("#det h3").filter({hasText:"Dipirona oral"}).isVisible(),"perdeu o cartão");
    if(id==="peso")ok(((await p.locator("#alertas,#rol .it.on,#det").allInnerTexts()).join(" ").match(/Informe a idade/gi)||[]).length===1,"pediu idade várias vezes no celular");
  }
  ok(await rx(p).isDisabled()&&!await p.locator("#det .calc").count(),"abaixo da idade mínima em meses");
  await p.selectOption("#idadeUn","a");
  const calculo=await p.locator("#det .calc").innerText();
  ok(await rx(p).isEnabled()&&calculo.length>0,"idade em anos não recuperada");
  await p.fill("#idade","2,");
  ok(await rx(p).isDisabled()&&!await p.locator("#det .calc").count(),"idade incompleta");
  await p.locator('#det .pedirDado [aria-controls="idade"]').tap();
  ok(await p.evaluate(()=>$("idade").selectionEnd===2&&$("idade").selectionStart===0),"não selecionou o valor inválido");
  await p.fill("#idade","24");await p.selectOption("#idadeUn","m");
  ok(await p.locator("#det .calc").innerText()===calculo,"2 anos e 24 meses divergiram");
  await p.fill("#peso","18,");
  ok(await rx(p).isDisabled()&&!await p.locator("#det .calc").count(),"peso incompleto");
  await p.fill("#peso","18.5");
  ok(await p.locator("#det .calc").innerText()===calculo,"vírgula e ponto");
});
teste("dados","sem barreira global de idade e sem ação antiga ao redigitar",1366,async p=>{
  await abrir(p,"Hidrocortisona",0,18,"");
  ok(!await p.locator('#det .pedirDado [aria-controls="idade"]').count()&&await ps(p).isEnabled(),"adicionou trava");
  ok(!await p.locator("#alertas").getByText(/Informe a idade/i).count(),"exigiu idade sem critério");
  const r=await p.evaluate(()=>{
    const digitar=q=>{$("busca").value=q;$("busca").dispatchEvent(new Event("input",{bubbles:true}));};
    digitar("Dipirona oral");const d=$("det")?.querySelector("h3")?.textContent;
    digitar("zzzinexistente");return {d,acoes:document.querySelectorAll("#det .acoes2").length};
  });
  ok(/Dipirona oral/.test(r.d)&&!r.acoes,"ação antiga no mesmo evento "+JSON.stringify(r));
  await abrir(p,"Hidrocortisona",0,18,"2,");
  ok(await ps(p).isDisabled()&&!await p.locator("#det .calc").count(),"confundiu entrada incompleta com campo vazio");
});
teste("receita","uma confirmação por critério e prévia fiel em todo o catálogo",1366,async p=>{
  const r=await p.evaluate(()=>{
    perfilAtivo="ped";$("idadeUn").value="m";
    const erros=[];let n=0,unicas=0,multiplas=0,travas=0,previas=0,duracoes=0;
    for(const m0 of MEDS)for(const [k] of (m0.aps||[m0]).entries()){
      const id=REVISAO_DA_DOSE[m0.nome][0]+"."+k;
      const confere=(x,msg)=>{if(!x)erros.push(id+" "+msg);};
      definirAp(m0.nome,k);const m=efetivo(m0);
      for(const [w,i] of [[18,68],[5.5,2],[45,156]]){
        $("peso").value=w;$("idade").value=i;
        const c=cartao(m0,w,i,true),um=s=>c.querySelector(s);
        const a=um('select[aria-label^="Apresentação"]');
        if(a)confere(a.nextElementSibling?.textContent===a.selectedOptions[0].textContent,"apresentação cortada");
        const receita=Array.from(c.querySelectorAll(".bloco")).find(b=>b.querySelector(".rot")?.textContent==="Para casa");
        if(!m.rx?.nome||m.somenteReferencia){confere(!receita,"bloco vazio ou referência");continue;}
        if(i===68)n++;
        confere(!um('select[aria-label="Dose na receita"]'),"menu de dose");
        const op=m.rx.alvos||[],ds=m.rx.durs||[];
        if(op.length===1){
          const x=um(".conferirRx");
          confere(m.escolhaRx&&x?.type==="checkbox"&&!x.checked&&x.closest("label").textContent.includes(m.escolhaRx)&&x.closest("label").title===op[0][1],"conferência única");
          if(i===68)unicas++;
        }
        if(op.length>1){
          const itens=[...c.querySelectorAll(".opcoesRx input")];
          confere(itens.length===op.length&&itens.every((x,j)=>x.type==="radio"&&x.closest("label").textContent===op[j][1]&&x.checked===(!m.escolhaRx&&j===0)),"alternativas de dose");
          if(i===68)multiplas++;
        }
        if(ds.length>1){
          const itens=[...c.querySelectorAll(".opcoesDuracao input")];
          confere(itens.length===ds.length&&itens.every((x,j)=>x.closest("label").textContent===ds[j][1]&&x.checked===(j===0)),"durações");
          if(i===68)duracoes++;
        }
        const motivo=motivoReceita(m,true,w,i,m.nome);
        if(motivo){
          travas++;
          confere(!um(".previaRx")&&receita?.querySelector("button.acao")?.disabled,"liberou "+motivo);
        }else{
          const it=itemReceita(m,w,i);previas++;
          confere(um(".previaRx")?.textContent===it.texto&&um(".apresentacaoRx")?.textContent===it.titulo&&!receita?.querySelector("button.acao")?.disabled,"modelo divergente");
        }
      }
    }
    return {n,unicas,multiplas,previas,travas,duracoes,erros};
  });
  ok(!r.erros.length,JSON.stringify(r.erros.slice(0,9)));
  ok(r.n===146&&r.unicas===24&&r.multiplas===13&&r.previas>100&&r.travas>100&&r.duracoes>30,JSON.stringify(r));
});
teste("receita","hidroxizina vincula a duração e permite desfazer e retirar mesmo bloqueada",390,async p=>{
  await abrir(p,"Hidroxizina",0,"","");
  const x=p.locator("#det .conferirRx"),dur=p.locator("#det .opcoesDuracao input"),prev=p.locator("#det .previaRx");
  ok(await x.count()===1&&await x.isDisabled()&&await rx(p).isDisabled(),"confirmação antes dos dados");
  await p.fill("#peso","18");await p.fill("#idade","68");
  const rotulo=await x.evaluate(e=>e.closest("label").textContent);
  ok(/interações/i.test(rotulo)&&/indicação/i.test(rotulo)&&rotulo.match(/QT/g)?.length===1,"critério repetido ou incompleto");
  ok(!await x.isChecked()&&!await prev.count()&&await rx(p).isDisabled(),"presumiu conferência");
  await x.check();
  ok(await rx(p).isEnabled()&&/5 dias/.test(await prev.innerText())&&await p.evaluate(()=>contaSel()===0),"confirmar incluiu ou não atualizou");
  await x.uncheck();ok(await rx(p).isDisabled()&&!await prev.count(),"desmarcar");
  await x.check();await dur.nth(1).check();
  ok(!await x.isChecked()&&await rx(p).isDisabled()&&!await prev.count(),"conferência anterior sobreviveu ao novo prazo");
  await x.check();await rx(p).click();
  ok(/7 dias/.test(await p.inputValue("#rxTexto"))&&(await p.inputValue("#rxTexto")).includes(await prev.innerText()),"prévia");
  await p.fill("#peso","19");await p.fill("#peso","18");
  ok(!await x.isChecked()&&!await prev.count()&&await p.evaluate(()=>travasRx.length>0),"reaproveitou a conferência");
  await rx(p).click();
  ok(await p.evaluate(()=>contaSel()===0),"não permitiu retirada");
});
teste("receita","seleção de regime com teclado e troca de apresentação cancelada",360,async p=>{
  await abrir(p,"Amoxicilina — dose padrão");
  const ds=p.locator("#det .opcoesDuracao input");
  ok(await ds.count()===4,"faltou regime");
  await ds.first().focus();await p.keyboard.press("ArrowDown");
  ok(await ds.nth(1).isChecked()&&await ds.nth(1).evaluate(x=>x===document.activeElement),"foco após seleção");
  const t=await p.innerText("#det .previaRx");
  ok(/10 dias/.test(t)&&/12 em 12 horas/.test(t),"indicação trocada");
  await rx(p).click();const antes=await p.inputValue("#rxTexto");
  ok(antes.includes(t),"divergiu da prévia");
  let avisou=false;
  p.once("dialog",d=>{avisou=true;return d.dismiss();});
  const ap=p.locator('#det select[aria-label^="Apresentação"]');
  await ap.selectOption("1");
  ok(avisou&&await ap.inputValue()==="0"&&await ds.nth(1).isChecked()&&antes===await p.inputValue("#rxTexto"),"cancelamento");
  p.once("dialog",d=>d.accept());await ap.selectOption("1");
  ok(await ds.first().isChecked()&&await ap.inputValue()==="1"&&antes!==await p.inputValue("#rxTexto"),"nova apresentação reteve dados");
});
teste("receita","confirmações de indicação e de medida independentes, sem herança",320,async p=>{
  await abrir(p,"Aciclovir — varicela",0,18,68);
  const x=p.locator("#det .conferirRx"),medida=p.locator("#det .medidaOral input");
  ok(await x.count()===1&&!await medida.count(),"pré-seleção");
  await x.check();
  ok(await rx(p).isDisabled()&&await medida.count()===1,"faltou revisão renal");
  await medida.check();
  ok(await rx(p).isEnabled(),"conferência");
  await x.uncheck();await x.check();
  ok(!await medida.isChecked()&&await rx(p).isDisabled(),"medida de outro regime");
  await medida.check();await p.selectOption('#det select[aria-label^="Apresentação"]',"1");
  ok(!await x.isChecked()&&!await medida.count()&&await rx(p).isDisabled(),"troca de formulação");
});
async function linha(p,k){
  const expandir=p.locator("#det .maisPS:not([open]) summary");
  if(await expandir.count())await expandir.click();
  await p.locator("#det .opcoesPS input").nth(k).check();
}
teste("conduta","via, dose e preparo legíveis em todas as apresentações",1366,async p=>{
  const r=await p.evaluate(()=>{
    const erros=[],unidade=new Set(),multi=new Set(),semAcao=new Set();let alternativas=0;
    perfilAtivo="ped";$("idadeUn").value="m";
    for(const m0 of MEDS)for(const [k] of (m0.aps||[m0]).entries()){
      definirAp(m0.nome,k);const m=efetivo(m0),id=REVISAO_DA_DOSE[m0.nome][0]+"."+k;
      const confere=(x,t)=>{if(!x)erros.push(id+" "+t);};
      for(const [w,i] of [[5,4],[18,68],[42,144],[75,215]]){
        $("peso").value=w;$("idade").value=i;
        const c=cartao(m0,w,i,true),b=[...c.querySelectorAll(".bloco")].find(x=>x.querySelector(".rot")?.textContent==="Na unidade");
        if(!usoUnidadePed(m0)||m.semPS||m.estimativa||m.somenteReferencia){
          confere(!b,"ação impossível");
          if(usoUnidadePed(m0))semAcao.add(id);
          continue;
        }
        unidade.add(id);
        const ls=impedimento(m,true,w,i)?[]:linhasPSped(m,w,i);
        const op=[...c.querySelectorAll(".opcoesPS label")];
        confere(b&&!c.querySelector("select.ps"),"menu de conduta");
        const acao=b?.querySelector(".acao"),texto=b?.querySelector(".pslinha")?.textContent;
        confere(acao&&acao.disabled===!ls.length,"ação divergente");
        if(ls.length)confere(texto===ls[0],"prévia");
        if(ls.length>1){
          multi.add(id);alternativas+=ls.length;
          confere(op.length===ls.length&&op.every((l,j)=>l.textContent===ls[j]&&l.querySelector("input")?.checked===(j===0)),"alternativas divergentes");
          confere(c.querySelector(".opcoesPS")?.getAttribute("role")==="radiogroup","grupo");
        }else confere(!op.length,"opção sem escolha");
      }
    }
    return {erros,unidade:unidade.size,multi:multi.size,semAcao:semAcao.size,alternativas};
  });
  ok(!r.erros.length,JSON.stringify(r.erros.slice(0,9)));
  ok(r.unidade===112&&r.semAcao===7&&r.multi>=60&&r.alternativas>300,JSON.stringify(r));
});
teste("conduta","troca de dados com cartão fechado não reaproveita via ou posição",390,async p=>{
  await abrir(p,"Dipirona injetável");
  const ops=p.locator("#det .opcoesPS input");
  ok(await ops.count()===4,"faltaram opções IV e IM");
  await linha(p,3);
  const escolhida=await p.locator("#det .opcoesPS label").nth(3).textContent();
  ok(/\bIM\b/.test(escolhida)&&await p.evaluate(()=>!ficha.planos.length),"escolha ou inclusão");
  await abrir(p,"Hidrocortisona");
  await p.fill("#peso","19");await p.fill("#peso","18");
  await abrir(p,"Dipirona injetável");
  ok(!await p.locator("#det .opcoesPS input:checked").count()&&await ps(p).isDisabled()&&await p.isVisible("#reverLinhaPS"),"escolha antiga após voltar");
  await linha(p,2);await ps(p).click();
  const via=await p.locator("#det .opcoesPS label").nth(2).textContent();
  ok(/\bIM\b/.test(via)&&await p.evaluate(t=>ficha.planos.length===1&&ficha.cd===t&&ficha.planos[0].linha===t,via),"linha não corresponde");
  await p.fill("#idade","8");
  ok(await ps(p).isDisabled()&&await p.evaluate(()=>pendenciasPlano().length>0),"não invalidou a via anterior");
  ok((await p.locator("#det .opcoesPS label").allTextContents()).every(s=>/\bIM\b/.test(s)),"ofereceu linha IV a lactente");
  await novo(p);await abrir(p,"Dipirona injetável");
  ok(await ops.first().isChecked()&&await p.evaluate(()=>!ficha.cd&&!ficha.planos.length),"Novo não limpou a escolha");
});
teste("conduta","vazão escolhida, correção de peso e abertura da Ficha",320,async p=>{
  await abrir(p,"Noradrenalina",0,10,36);
  const ops=p.locator("#det .opcoesPS label");
  ok(await ops.count()===2,"duas linhas de infusão");
  await linha(p,1);
  const t=await ops.nth(1).textContent();
  ok(/7,86 ML\/H/.test(t)&&/10 KG/.test(t),"linha ou peso da infusão");
  await ps(p).click();await p.click("#modoFicha");
  ok((await p.inputValue("#f-cd")).includes(t),"linha divergente na Ficha");
  await p.fill("#peso","11");await p.getByRole("button",{name:"Voltar ao cartão"}).click();
  ok(await ps(p).isDisabled()&&!await p.locator("#det .opcoesPS input:checked").count(),"passou para a primeira vazão sem aviso");
  await linha(p,0);
  ok(await ps(p).isEnabled()&&/11 KG/.test(await ops.first().textContent())&&await p.evaluate(()=>pendenciasPlano().length===1),"reavaliação ou edição implícita");
});
teste("conduta","troca da apresentação solta a escolha e respeita o preparo IM",360,async p=>{
  await abrir(p,"Ceftriaxona — dose padrão",0,14,36);
  const ap=p.locator('#det select[aria-label^="Apresentação"]');
  ok(await p.locator("#det .opcoesPS input").count()===2,"alternativas de dose");
  await linha(p,1);await ap.selectOption("2");
  ok(await ps(p).isDisabled()&&await rx(p).isDisabled(),"IM sem conferir preparo");
  await p.check("#det .confirmarIM input");
  ok(await ps(p).isEnabled()&&!await p.locator("#det .opcoesPS").count()&&/\bIM\b/.test(await p.innerText("#det .pslinha")),"IM liberou opção incorreta");
  await ap.selectOption("0");
  ok(await ps(p).isDisabled()&&!await p.locator("#det .opcoesPS input:checked").count(),"ao voltar à IV, assumiu a dose");
  await linha(p,0);await ps(p).click();
  ok(await p.evaluate(()=>/\bIV\b/.test(ficha.cd)&&!/\bIM\b/.test(ficha.cd)),"via trocada");
});
teste("conduta","lista longa recolhe no toque e permanece aberta com as setas",360,async p=>{
  await abrir(p,"Dipirona injetável");
  const painel=p.locator("#det .maisPS"),op= painel.locator("label");
  await painel.locator("summary").tap();
  const t=await op.last().textContent();
  await op.last().tap();
  ok(!await painel.evaluate(e=>e.open)&&await p.locator("#det .pslinha").isVisible()&&await p.innerText("#det .pslinha")===t,"linha não ficou à vista");
  ok(await p.locator("#det .pslinha").evaluate(e=>e.getBoundingClientRect().top>=document.querySelector("header").getBoundingClientRect().bottom-1),"cabeçalho encobriu o preparo");
  await painel.locator("summary").click();await painel.locator("input").last().focus();
  await p.keyboard.press("ArrowUp");
  ok(await painel.evaluate(e=>e.open)&&await painel.locator("input").nth(2).isChecked(),"lista fechou durante navegação por teclado");
});
executar().catch(e=>{console.error(e.message);process.exitCode=1;});
