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
  ok(r.unidade===114&&r.semAcao===7&&r.multi>=60&&r.alternativas>300,JSON.stringify(r));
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
teste("busca","concentração, formulação, marca e via no resultado antes de abrir",1366,async p=>{
  await p.fill("#peso","18");await p.fill("#idade","5");
  const casos=[
    ["dipirona 50 mg/mL","Dipirona oral",1],["Novalgina 50mg/ml","Dipirona oral",1],
    ["Tylenol bebê","Paracetamol",1],["paracetamol 32mg/mL","Paracetamol",2],
    ["ibuprofeno 100","Ibuprofeno",1],["ibuprofeno gotas 50","Ibuprofeno",0],
    ["amoxicilina 400 mg/5ml","Amoxicilina — dose padrão",2],
    ["amoxil 400mg/5 mL","Amoxicilina — dose alta",2],["prednisona 5 mg","Prednisolona / prednisona",3],
    ["ceftriaxona IM 500 mg","Ceftriaxona — dose padrão",3],["ceftriaxona 1g EV","Ceftriaxona — dose padrão",0],
    ["Mylicon","Simeticona",2],["Flagass","Simeticona",1],["Flixonase","Fluticasona spray nasal",1],
    ["glicose 25%","Glicose — hipoglicemia",1]
  ];
  for(const [q,nome,k] of casos){
    await p.fill("#busca",q);
    const op=p.locator('#rol .it[data-id="'+nome+'"][data-ap="'+k+'"]');
    ok(!await p.locator("#det .med,#rol .acao,#rol .pslinha").count()&&await op.count()===1,q+" medicina errada ou automática");
    const e=await p.evaluate(({nome,k})=>efetivo(MEDS.find(m=>m.nome===nome),k).apres,{nome,k});
    ok((await op.innerText()).includes(e),q+" rótulo incompleto");
    if(/ceftriaxona IM/.test(q))ok(await p.locator("#rol .it").count()===1,"IM mostrou frasco IV");
    await op.click();
    ok((await p.locator("#det h3").textContent()).includes(nome)&&
       await p.evaluate(({nome,k})=>selItem.ped===nome&&(apSel[nome]||0)===k&&!contaSel()&&!ficha.planos.length,{nome,k}),q+" trocou a apresentação");
    ok((await p.locator("#det .valorSelecionado").first().textContent())===e,q+" divergiu do resultado");
  }
  for(const q of ["dipirona 51mg/ml","ibuprofeno 1000","paracetamol 3,2 mg/mL","ceftriaxona IM 2g","dipirona 50 mg/5 mL"]){
    await p.fill("#busca",q);
    ok(!await p.locator("#det .med,#rol .it").count()&&/apresentação|concentração/i.test(await p.innerText("#lista")),q+" substituição indevida");
  }
});
teste("busca","resultado específico no celular, na Ficha e na volta",320,async p=>{
  await abrir(p,"Dipirona oral",0,18,68);
  await p.fill("#busca","dipirona 50 mg/mL");
  const link=p.locator("#rol .it[data-ap]");
  ok(await link.count()===1&&/Solução oral 50 mg\/mL/.test(await link.innerText()),"não identificou a apresentação");
  await p.locator("#busca").press("ArrowDown");
  ok(await link.evaluate(e=>e===document.activeElement),"atalho com teclado");
  await link.press("Enter");
  ok(await p.inputValue('#det select[aria-label^="Apresentação"]')==="1"&&/50 mg\/mL/.test(await p.innerText("#det .apresentacaoRx")),"abriu gotas");
  await p.click("#modoFicha");await p.fill("#f-subj","CASO SINTÉTICO");
  await p.fill("#f-busca-med","paracetamol 32mg/ml");
  const item=p.locator("#f-res a.consultaPed");
  ok(await item.count()===1&&/32 mg\/mL/.test(await item.innerText())&&!await p.locator("#f-res button").count(),"Ficha divergiu do pedido");
  await item.tap();
  ok(await p.inputValue("#peso")==="18"&&await p.inputValue("#idade")==="68"&&await p.inputValue("#idadeUn")==="m","dados perdidos");
  ok(/32 mg\/mL/.test(await p.innerText("#det .valorSelecionado"))&&await p.evaluate(()=>!contaSel()&&!ficha.planos.length),"destino errado");
  await p.goBack();await p.waitForSelector("#f-busca-med");
  ok(await p.inputValue("#f-subj")==="CASO SINTÉTICO"&&await p.inputValue("#f-busca-med")==="paracetamol 32mg/ml","perdeu a consulta");
  ok(!/paracetamol|sint.tico/i.test(await p.evaluate(()=>JSON.stringify(history.state)+location.href)),"exposição no histórico");
  await p.fill("#f-busca-med","paracetamol 320 mg/ml");
  ok(!await item.count(),"forma não encontrada substituída na Ficha");
});
teste("busca","digitação não troca receita, cancelamento também não",390,async p=>{
  await abrir(p,"Dipirona oral");await rx(p).click();
  const r=await p.inputValue("#rxTexto");let avisos=0,aceita=false;
  p.on("dialog",d=>{avisos++;return aceita?d.accept():d.dismiss()});
  await p.fill("#busca","dipirona 50 mg/mL");
  const alvo=p.locator('#rol .it[data-ap="1"]');
  ok(!avisos&&await alvo.count()===1&&r===await p.inputValue("#rxTexto"),"aplicou ao digitar");
  await alvo.tap();
  ok(avisos===1&&r===await p.inputValue("#rxTexto")&&await p.evaluate(()=>!apSel["Dipirona oral"]),"cancelamento não respeitado");
  aceita=true;await alvo.tap();
  ok(avisos===2&&await p.evaluate(()=>apSel["Dipirona oral"]===1&&contaSel()===1)&&/50 mg\/mL/.test(await p.inputValue("#rxTexto")),"troca confirmada não refletida");
  await p.fill("#busca","dipirona 50");await alvo.tap();ok(avisos===2,"confirmação duplicada sem troca");
});
teste("busca","marca exata antes dos prefixos e sem decidir a indicação",1366,async p=>{
  await p.fill("#peso","18");await p.fill("#idade","5");await p.fill("#busca","Adren");
  const v=p.locator("#rol .it");
  ok(await v.count()>=4&&await v.first().getAttribute("data-id")==="Adrenalina — infusão contínua","prioridade da marca");
  ok(!await p.locator("#det .acoes2").count(),"confundiu busca ambígua com indicação");
  await p.click("#modoFicha");await p.fill("#f-busca-med","Adren");
  const primeiro=p.locator("#f-res a.consultaPed").first();
  ok(await primeiro.getAttribute("data-id")==="Adrenalina — infusão contínua"&&/IV contínuo/i.test(await primeiro.innerText()),"marca e via na Ficha");
});
teste("busca","filtro de farmácia respeita a apresentação pedida",390,async p=>{
  await abrir(p,"Paracetamol");
  await p.evaluate(()=>{
    const m=MEDS.find(x=>x.nome==="Paracetamol");
    farmacia=[{id:chave(m),k:1,unidade:unidadeFarmacia,assin:assinaturaFarmacia(m,1),data:"2026-12-01"}];
    filtroFarmacia=true;render();
  });
  await p.fill("#busca","paracetamol 32mg/ml");
  ok(!await p.locator("#rol .it,#det .med").count(),"mostrou outro produto");
  await p.fill("#busca","paracetamol 100mg/ml");
  ok(await p.locator('#rol .it[data-ap="1"]').count()===1,"escondeu apresentação conferida");
  await p.click("#modoFicha");await p.fill("#f-busca-med","paracetamol 32mg/ml");
  ok(!await p.locator("#f-res a.consultaPed").count(),"filtro ignorado na Ficha");
});
teste("busca","todos os nomes e marcas, incluindo letras e números do próprio nome",390,async p=>{
  const r=await p.evaluate(()=>{
    const erros=[],termos=new Map();
    for(const m of MEDS)for(const q of [m.nome,...marcasDe(m)]){
      if(!termos.has(q))termos.set(q,[]);
      termos.get(q).push(chave(m));
    }
    perfilAtivo="ped";$("peso").value="18";$("idadeUn").value="m";$("idade").value="68";
    const testar=(modo,seletor)=>{
      for(const [q,ids] of termos){
        if(modo==="ped"){$("busca").value=q;aplicarBusca(false);}
        else{$("f-busca-med").value=q;resultadosPS();}
        const encontrados=[...document.querySelectorAll(seletor)].map(b=>b.dataset.id);
        if(!ids.includes(encontrados[0])||ids.some(id=>!encontrados.includes(id)))erros.push([modo,q,ids,encontrados.slice(0,3)]);
      }
    };
    testar("ped","#rol .it");trocarModo("ficha");testar("ficha","#f-res a.consultaPed");
    return {n:termos.size,erros,semInclusao:!contaSel()&&!ficha.planos.length};
  });
  ok(r.n>=360&&r.semInclusao&&!r.erros.length,JSON.stringify(r.erros.slice(0,4)));
});
teste("busca","decimais, teor equivalente explícito e tópicos",390,async p=>{
  const r=await p.evaluate(()=>{
    const erros=[];
    for(const [q,id,k] of [["cefalexina 50mg/ml","P009",0],["amoxil 80 mg/mL","P006",2],
        ["ipratropio 0.25mg/ml","P065",0],["ipratrópio 0,25 mg/mL","P065",0],["Novamox 2X 400","P008",1]]){
      const a=buscaFormaPed(q);
      if(!a?.some(x=>REVISAO_DA_DOSE[x.m.nome][0]===id&&x.k===k))erros.push(q);
    }
    for(const q of ["50 mg/mL","ibuprofeno 5 mg/mL","ipratrópio 25 mg/ml","ibuprofeno 10 mg/mL","paracetamol 12 mg/ml"]){
      if(buscaFormaPed(q)?.length!==0)erros.push(q);
    }
    for(const q of ["permetrina 5%","mupirocina 2%","hidrocortisona 1%","soro fisiológico 0,9%"]){
      $("busca").value=q;aplicarBusca(false);
      if(document.querySelector("#rol .it")?.dataset.id!=="__topicos")erros.push(q);
    }
    return erros;
  });
  ok(!r.length,r.join(" / "));
});
teste("busca","da escolha da via à revisão do plano com alergia registrada",390,async p=>{
  await p.evaluate(()=>{ficha.alergiaEstado="referida";ficha.ale="Lidocaína";ficha.alergiaConferida=true;});
  for(const k of [2,3]){
    await abrir(p,"Ceftriaxona — dose padrão",k,10,36);
    ok(await ps(p).isDisabled()&&await rx(p).isDisabled()&&/alergia referida a Lidocaína/i.test(await p.innerText("#det")),"diluente IM "+k);
  }
  for(const k of [1,0]){
    await abrir(p,"Ceftriaxona — dose padrão",k,10,36);
    ok(await ps(p).isEnabled()&&/SEM LIDOCAÍNA/.test(await p.innerText("#det .pslinha")),"advertência IV confundida com componente");
  }
  await ps(p).click();
  const r=await p.evaluate(()=>{
    const l=ficha.cd,m=efetivo(MEDS.find(x=>x.nome==="Ceftriaxona — dose padrão"));
    const livre=alertaAlergia(null,l),adicional=alertaAlergia(m,l+" COM LIDOCAÍNA");
    const pendencias=pendenciasPlano();
    ficha.ale="Ceftriaxona";render();
    return {livre,adicional,pendencias,revalidar:pendenciasPlano(),l};
  });
  ok(/SEM LIDOCAÍNA/.test(r.l)&&r.pendencias.length===0,"linha IV legítima não chegou à Ficha");
  ok(r.livre&&r.adicional,"liberou texto sem vínculo ou menção adicional");
  ok(r.revalidar.length>0&&await ps(p).isDisabled(),"alergia ao antibiótico ignorada");
  await abrir(p,"Ceftriaxona — dose padrão",2,10,36);
  ok(await ps(p).isDisabled()&&await rx(p).isDisabled(),"alergia ao antibiótico IM");
});
teste("busca","um pedido por dado e uma explicação por limite",390,async p=>{
  await abrir(p,"Vancomicina",0,18,"");
  const avisos=await p.innerText("#det");
  ok((avisos.match(/informe a idade/gi)||[]).length===1&&/Abaixo de 3 meses.*10 mg\/kg/.test(avisos),"repetição ou perda do alerta");
  await abrir(p,"Dipirona oral",2,18,68);
  ok(((await p.innerText("#det")).match(/abaixo da idade mínima/gi)||[]).length===1&&await ps(p).isDisabled()&&await rx(p).isDisabled(),"limite repetido ou inativo");
});
teste("busca","idade não arredonda para outra faixa no atendimento, Ficha e transferência",1366,async p=>{
  await abrir(p,"Dipirona oral",2,42,181);
  ok(/15 anos e 1 mês/.test(await p.innerText("#det")),"mínimo em meses inexato");
  const r=await p.evaluate(()=>{
    const erros=[];
    for(const [v,un,t] of [["11,99","m","11,99 meses"],["23,99","m","23,99 meses"],["71,99","m","5 anos e 11,99 meses"],["215,99","m","17 anos e 11,99 meses"],["17,99","a","17,99 anos"],["12","m","1 ano"],["1","m","1 mês"],["100","m","8 anos e 4 meses"]]){
      $("idadeUn").value=un;$("idade").value=v;render();
      const d=document.createElement("div");consultaPedNaFicha(d,"dipirona");
      const saidas=[$("casoAtual").textContent,d.textContent,resumoTransferencia({exames:[]})];
      if(saidas.some(x=>!x.includes(t)))erros.push({v,un,t,saidas:saidas.map(x=>x.slice(0,65))});
    }
    return erros;
  });
  ok(!r.length,JSON.stringify(r.slice(0,2)));
});
teste("busca","nomes, apresentações equivalentes escritas no rótulo e variantes de uso",1366,async p=>{
  const divergencias=await p.evaluate(()=>{
    const erros=[];
    for(const [q,alvos] of [
      ["adrenalina IV","P088.0 P106.0 P106.1"],["epinefrina central","P106.1"],["norepinefrina central","P107.1"],
      ["loratadina xarope","P043.0"],["desloratadina xarope","P045.0"],["desonida 50 mcg",""],
      ["desonida 0,05%","P151.0"],["paracetamol suspensão oral 32mg/mL","P003.2"],
      ["rifampicina influenzae","P021.1"],["rifampicina meningocócica","P021.0"],
      ["Acetilcisteína 20mg/ml","P068.0"],["acetilcisteina 40 mg/mL","P068.2"],["Acetilcisteína 600mg","P068.3"],
      ["Acebrofilina 25 mg/5 mL","P069.0"],["HPMix 200 mg/5 ml","P126.0 P127.0"],
      ["Luftal 75 mg/mL","P136.0"],["Avamys 50mcg",""],["Brondilat 50mg/5ml",""],["HPMix 400 mg",""],
      ["dipirona solução","P001.1"],["prednisolona solução","P057.0 P057.1"],
      ["cetamina 50mg/mL","P082.0 P082.1"],["escetamina","P082.0"],["cetamina racêmica","P082.1"],
      ["adenosina 2ª dose","P097.1"],["adenosina 0,2mg",""],["sulfato ferroso prevenção","P124.1 P124.2"],
      ["noradrenalina central","P107.1"],["midazolam IN","P091.0"],["midazolam 1 mg/mL IM",""],
      ["morfina 9mL",""],["ceftriaxona 9,4 ml",""],["ceftriaxona IM 1%",""]
    ]){
      const a=buscaFormaPed(q)?.map(o=>REVISAO_DA_DOSE[o.m.nome][0]+"."+o.k).join(" ");
      if(a!==alvos)erros.push(q+" => "+a);
    }
    return erros;
  });
  ok(!divergencias.length,divergencias.join(" | "));
});
teste("busca","via pedida no cartão com mais de uma via, sem presumir a linha",390,async p=>{
  await abrir(p,"Dipirona oral",0,18,68);
  await p.fill("#busca","dipirona IM");await p.tap("#rol .formaBusca");
  ok(await ps(p).isDisabled()&&/via.*IM/i.test(await p.innerText("#reverLinhaPS"))&&!/dados mudaram/i.test(await p.innerText("#reverLinhaPS")),"via ignorada ou alteração inexistente");
  await linha(p,2);await ps(p).click();
  ok(await p.evaluate(()=>ficha.planos.length===1&&/\bIM\b/.test(ficha.cd)),"linha IM não chegou à Ficha");
  await novo(p);await abrir(p,"Dipirona oral",0,18,68);
  await p.fill("#busca","amicacina 50 mg/ml IM");await p.tap("#rol .formaBusca");
  ok(await ps(p).isDisabled()&&/IM/.test(await p.innerText("#reverLinhaPS")),"linha IV selecionada após pedir IM");
  await p.fill("#busca","amicacina 50 mg/ml IV");await p.tap("#rol .formaBusca");
  ok(await ps(p).isEnabled()&&/ IV\b/.test(await p.innerText("#det .pslinha")),"exigiu confirmar uma única via compatível");
});
teste("integracao","ajuda e identificação do arquivo acompanham a versão",390,async p=>{
  const versao=await p.getAttribute("meta[name=version]","content");
  ok(versao>"2026.12.24-r3"&&(await p.getAttribute("#baixarOffline","download")).endsWith(versao+".html"),"versão ou nome do arquivo");
  ok((await p.textContent("#avisoOffline")).includes(versao)&&(await p.textContent("footer")).includes(versao),"versão no rodapé");
  await p.click("#comoUsar");await p.fill("#buscarAjuda","Pediatria");
  const texto=await p.innerText("#topicosAjuda");
  for(const termo of ["Informe o peso","Informe a idade","concentração","via","prévia","duração","linha","Novo"])
    ok(texto.includes(termo),"ajuda de Pediatria sem "+termo);
  await p.fill("#buscarAjuda","50 mg/mL");
  ok(/apresentação/.test(await p.innerText("#topicosAjuda")),"exemplo de busca por concentração");
});
teste("integracao","consulta no celular da embalagem à cópia, edição, mudança de dados e Novo",390,async p=>{
  await p.fill("#busca","dipirona 50mg/ml");await p.tap("#rol .formaBusca");
  for(const [campo,v] of [["peso","18"],["idade","68"]]){
    await p.tap('#det .pedirDado [aria-controls="'+campo+'"]');
    if(campo==="idade")await p.selectOption("#idadeUn","m");
    await p.fill("#"+campo,v);
  }
  const texto=await p.innerText("#det .previaRx");
  ok(!!texto&&/mL/.test(texto)&&!/gotas/.test(texto),"unidade da solução");
  await rx(p).tap();await p.tap("#abaRx");
  const receita=await p.inputValue("#rxTexto");
  ok(receita.endsWith(texto)&&/50 mg\/mL/.test(receita)&&!/500 mg\/mL/.test(receita),"prescrição diferente da escolha");
  await p.tap("#copiarRx");
  ok(await p.evaluate(t=>copias.length===1&&copias[0]===t,receita),"cópia diferente do que foi revisto");
  const editado=receita+"\nOBSERVAÇÃO SIMULADA.";
  await p.fill("#rxTexto",editado);await p.tap("#fecharRx");
  await p.fill("#peso","19");await p.tap("#abaRx");
  ok(await p.inputValue("#rxTexto")===editado&&await p.isDisabled("#copiarRx")&&await p.isVisible("#verDiferencas"),"edição perdida ou cópia antiga");
  await p.evaluate(()=>$("copiarRx").click());
  ok(await p.evaluate(()=>copias.length===1),"copiou edição desatualizada");
  await p.tap("#fecharRx");await p.tap("#novoM");await p.tap("#novoPed");
  ok(await p.evaluate(()=>!contaSel()&&!ficha.planos.length&&!$("peso").value&&!$("idade").value&&!$("busca").value&&!$("rxTexto").value&&!Object.keys(psSel).length&&!Object.keys(apSel).length),"resíduo após Novo");
});
teste("integracao","conferência da linha vinculada no texto copiado da Ficha",390,async p=>{
  await abrir(p,"Ceftriaxona — dose padrão",1,10,36);
  await p.evaluate(()=>{ficha.alergiaEstado="referida";ficha.ale="Lidocaína";ficha.alergiaConferida=true;render()});
  const t=await p.innerText("#det .pslinha");
  await ps(p).click();await p.click("#det .revisarFicha");
  ok(/SEM LIDOCAÍNA/.test(t)&&await p.isEnabled("#copiarRx"),"bloqueio da advertência ou falta dela");
  await p.click("#copiarRx");
  ok(await p.evaluate(t=>copias.length===1&&copias[0]===$("rxTexto").value&&copias[0].toUpperCase().includes(t.toUpperCase()),t),"linha da Ficha diferente da copiada");
  await p.click("#editarCampos");await p.fill("#idade","35");
  ok(await p.isDisabled("#copiarRx")&&await p.evaluate(()=>pendenciasPlano().some(v=>/idade mudou/.test(v))),"cópia liberada com idade anterior");
});
teste("revisao","a volta ao peso anterior preserva a linha mas pede a reconferência",390,async p=>{
  await abrir(p,"Dipirona injetável");await linha(p,3);await ps(p).tap();
  const antes=await p.evaluate(()=>ficha.cd);
  await p.click("#det .revisarFicha");await p.click("#editarCampos");
  await p.fill("#peso","19");await p.fill("#peso","18");
  ok(await p.evaluate(t=>ficha.cd===t&&ficha.planos.length===1&&pendenciasPlano().length===1,antes),"voltou a liberar o plano antigo");
  ok(await p.isDisabled("#copiarRx")&&!(await p.inputValue("#rxTexto")).includes(antes),"linha inválida no documento");
  await p.evaluate(()=>$("copiarRx").click());ok(await p.evaluate(()=>!copias.length),"copiou o plano antigo");
  await p.evaluate(()=>$("corrigirPendencia").click());
  ok(!await p.locator("#det .opcoesPS input:checked").count()&&await ps(p).isDisabled(),"reutilizou a escolha");
  await linha(p,3);await ps(p).tap();
  ok(!await p.locator("#compararPlano").count()&&await p.evaluate(t=>ficha.cd===t&&ficha.planos.length===1&&!pendenciasPlano().length&&!ficha.eventos.length,antes),"duplicou ou exigiu comparar linhas idênticas");
  await p.click("#retomarRevisao");await p.click("#copiarRx");
  ok(await p.evaluate(t=>copias.length===1&&copias[0].includes(t),antes),"cópia não recuperada");
});
teste("revisao","o plano continua pendente ao desfazer a mudança e pode ser retirado",1366,async p=>{
  for(const campo of ["idade","unidade","perfil","apresentação"]){
    await novo(p);await abrir(p,"Ceftriaxona — dose padrão",0,10,36);await ps(p).click();
    if(campo==="idade"){await p.fill("#idade","2,");await p.fill("#idade","36");}
    if(campo==="unidade"){await p.selectOption("#idadeUn","a");await p.selectOption("#idadeUn","m");}
    if(campo==="perfil")await p.evaluate(()=>{perfilAtivo="adu";render();perfilAtivo="ped";render()});
    if(campo==="apresentação")for(const k of ["1","0"])await p.selectOption('#det select[aria-label^="Apresentação"]',k);
    await p.click("#modoFicha");
    ok(await p.isDisabled("#copiarRx")&&await p.isVisible("#removerPendente"),"plano reaproveitado "+campo);
    p.once("dialog",d=>d.accept());await p.click("#removerPendente");
    ok(await p.evaluate(()=>!ficha.cd&&!ficha.planos.length&&!pendenciasPlano().length),"não retirou "+campo);
  }
});
teste("revisao","apenas navegar não invalida a linha e uma dose diferente exige comparação",390,async p=>{
  await abrir(p,"Dipirona injetável");await linha(p,2);await ps(p).tap();
  const anterior=await p.evaluate(()=>ficha.cd);
  await p.click("#modoEsc");await p.click("#modoPed");
  ok(await p.evaluate(()=>!pendenciasPlano().length),"pediu confirmação sem alteração");
  await abrir(p,"Hidrocortisona");await p.fill("#peso","22");await p.fill("#peso","18");
  await abrir(p,"Dipirona injetável");await linha(p,3);await ps(p).tap();
  ok(await p.isVisible("#compararPlano")&&!await p.isDisabled("#atualizarPlano"),"não comparou a linha diferente");
  await p.click("#atualizarPlano");
  ok(await p.evaluate(t=>!pendenciasPlano().length&&ficha.cd!==t&&ficha.planos.length===1,anterior),"não reconciliou a mudança");
});
teste("revisao","a bomba fechada também perde a confirmação ao trocar e voltar",390,async p=>{
  await abrir(p,"Noradrenalina",0,18,68);
  await p.click("#conferirBomba > summary");await p.check("#confirmaRotulo");await p.fill("#vazaoBomba","4");
  await p.waitForFunction(()=>bombaAtual?.aberta);
  await abrir(p,"Hidrocortisona");await abrir(p,"Noradrenalina");
  ok(await p.isChecked("#confirmaRotulo")&&await p.inputValue("#vazaoBomba")==="4","perdeu a conferência na consulta do mesmo caso");
  await abrir(p,"Hidrocortisona");await p.fill("#peso","19");await p.fill("#peso","18");
  await abrir(p,"Noradrenalina");
  ok(!await p.isChecked("#confirmaRotulo")&&!await p.inputValue("#vazaoBomba")&&/Confira de novo o rótulo/.test(await p.innerText("#conferirBomba")),"usou a bomba anterior");
  await p.check("#confirmaRotulo");await p.fill("#vazaoBomba","3");
  await p.click("#modoFicha");await p.fill("#idade","69");await p.fill("#idade","68");
  await abrir(p,"Noradrenalina");
  ok(!await p.isChecked("#confirmaRotulo")&&!await p.inputValue("#vazaoBomba"),"mudança na Ficha ignorada");
});
teste("revisao","Corrigir aponta para a conferência ou a duração, sem retirar a Receita",390,async p=>{
  for(const [nome,controle] of [["Hidroxizina",".conferirRx"],["Fexofenadina",".prazoPed select"]]){
    await novo(p);await abrir(p,nome);const alvo=p.locator("#det "+controle);
    if(nome==="Hidroxizina")await alvo.check();
    else await alvo.selectOption({index:1});
    await rx(p).click();await p.fill("#peso","19");await p.tap("#abaRx");await p.tap("#corrigirPendencia");
    ok(await alvo.evaluate(e=>document.activeElement===e)&&await p.evaluate(()=>contaSel()===1),"Corrigir desviou de "+nome);
  }
});
teste("navegacao","busca por nome continua compartilhada ao voltar de Adulto",390,async p=>{
  await p.fill("#busca","dipirona");await p.locator("#rol .it").filter({hasText:"Dipirona oral"}).first().tap();
  await p.click("#modoAdu");await p.fill("#busca","ceftriaxona");await p.locator("#rol .it").filter({hasText:"Ceftriaxona"}).first().waitFor();
  await p.goBack();await p.waitForFunction(()=>modoApp==="ped");
  ok(await p.inputValue("#busca")==="ceftriaxona"&&!await p.locator("#det .med").count(),"termo antigo reabriu o cartão anterior");
});
for(const largura of [320,360,390,1024,1366])teste("navegacao","esquemas longos sem destaque indevido nem colunas estreitas",largura,async p=>{
  for(const nome of ["Lamotrigina","Topiramato"]){
    await abrir(p,nome,0,14,36);
    const linhas=await p.locator("#det .calc .line").evaluateAll(ls=>ls.map(l=>{
      const v=l.querySelector(".v"),est=getComputedStyle(v),r=v.getBoundingClientRect();
      return [l.matches(".big"),r.width/l.parentNode.clientWidth,Math.round(r.height/parseFloat(est.lineHeight))];
    }));
    ok(linhas.length>1&&linhas.every(([d,w,n])=>!d&&w>.82&&n<=(largura<980?9:largura<1280?8:5)),nome+" "+JSON.stringify(linhas));
  }
});
teste("revisao","Voltar restaura os resultados específicos sem gravar a busca",390,async p=>{
  await p.fill("#peso","18");await p.fill("#idade","5");await p.fill("#busca","ceftriaxona IM");
  const itens=p.locator("#rol .formaBusca");await itens.first().tap();
  ok(await p.inputValue('#det select[aria-label^="Apresentação"]')==="2","forma IM");
  await p.goBack();await p.waitForFunction(()=>document.querySelectorAll("#rol .formaBusca").length===2);
  ok(await p.inputValue("#busca")==="ceftriaxona IM"&&await itens.last().getAttribute("data-ap")==="3"&&!await p.locator("#det .med").count(),"perdeu os resultados");
  await p.goForward();await p.waitForSelector("#det .med");
  ok(await p.inputValue('#det select[aria-label^="Apresentação"]')==="2","avanço não reencontra o cartão");
  ok(!/ceftriaxona|mg\/ml/i.test(await p.evaluate(()=>[location.href,JSON.stringify(history.state),JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join(" "))),"vazamento da busca");
  await novo(p);await p.goBack();await p.waitForFunction(()=>!$("busca").value);
  ok(await p.evaluate(()=>!$("peso").value&&!$("idade").value&&!JSON.stringify([...navegacaoLocal]).includes("ceftriaxona")),"Novo trouxe dados da busca anterior");
});
teste("revisao","problemas, escalas e atalhos de outra aba com siglas, formas ou números",1366,async p=>{
  const naoEncontrados=await p.evaluate(()=>{
    const erros=[];
    for(const [q,termo] of [["candidíase oral","Nistatina"],["sais de reidratação oral","reidratação oral"],["CURB-65","Ver em Calculadoras"],["curb65","Ver em Calculadoras"],["ABCD2","Ver em Calculadoras"],["CHA2DS2-VA","Ver em Calculadoras"],["PECARN < 2 a","Ver em Calculadoras"],["PECARN ≥ 2 a","Ver em Calculadoras"],["Manitol 20%","Só na aba Adulto"],["Tramadol oral","Só na aba Adulto"],["Zitromax IV","Só na aba Adulto"]]){
      $("busca").value=q;aplicarBusca(false);
      if(!$("lista").textContent.includes(termo)||contaSel()||ficha.planos.length)erros.push(q);
    }
    trocarModo("ficha");perfilAtivo="ped";$("f-busca-med").value="candidíase oral";resultadosPS();
    if(!$("f-res").textContent.includes("Nistatina"))erros.push("Ficha");
    return erros;
  });
  ok(!naoEncontrados.length,naoEncontrados.join(" / "));
});
teste("revisao","início com alvos distintos não usa o primeiro sem escolha",1366,async p=>{
  for(const [nome,k] of [["Oxcarbazepina",0],["Ácido valproico / valproato de sódio",0],["Ácido valproico / valproato de sódio",1]]){
    await novo(p);await abrir(p,nome,k,50,156);
    const semAlvo=async()=>await p.evaluate(nome=>{
      const m=MEDS.find(m=>m.nome===nome),e=efetivo(m);
      return !document.querySelector("#det .opcoesRx input:checked,#det .calc,#det .previaRx,#det .medidaOral input")&&
        ![...document.querySelectorAll("#det .apres")].some(a=>a.textContent.includes(regra(e,156,50)))&&
        /escolha|selecione/i.test(resumoDose(m,50,156,true).txt);
    },nome);
    ok(await semAlvo()&&await rx(p).isDisabled(),"alvo antecipado "+nome+k);
    const ops=p.locator("#det .opcoesRx input");
    await ops.nth(1).check();
    ok(await rx(p).isEnabled()&&await p.isVisible("#det .calc")&&await p.isVisible("#det .previaRx"),"não ativou a segunda opção "+nome+k);
    const txt=await p.innerText("#det .previaRx");
    await rx(p).click();ok((await p.inputValue("#rxTexto")).endsWith(txt),"segunda opção não chegou à receita");
    await p.fill("#peso","51");await p.fill("#peso","50");
    ok(await semAlvo()&&await p.isDisabled("#copiarRx"),"alvo reapareceu sem escolha "+nome+k);
    await rx(p).click();ok(await p.evaluate(()=>!contaSel()),"retirada bloqueada");
    await ops.first().check();ok(await p.isVisible("#det .calc")&&await ops.first().isChecked(),"não recuperou o cálculo");
  }
});
teste("revisao","resumo da lista não destaca outra indicação quando o cartão compara esquemas",390,async p=>{
  for(const nome of ["Lamotrigina","Topiramato"]){
    await abrir(p,nome,0,45,156);
    const ops=p.locator("#det .opcoesRx input");
    const resumo=()=>p.evaluate(nome=>resumoDose(MEDS.find(m=>m.nome===nome),45,156,true).txt,nome);
    ok(/escolha|selecione/i.test(await resumo())&&!await p.locator("#det .opcoesRx input:checked").count(),"resumo presumiu a indicação "+nome);
    await ops.nth(1).check();
    const rotulo=await ops.nth(1).evaluate(e=>e.closest("label").textContent);
    ok((await resumo()).includes(rotulo)&&!await p.locator("#det .calc .line.big").count(),"resumo ou destaque divergiu da escolha "+nome);
    ok(await p.locator("#det .calc .line").count()>1,"perdeu orientações alternativas");
  }
});
for(const largura of [320,1366]){
  teste("pendencias25","cetoprofeno sem dose de outra idade ou pedido inútil de peso",largura,async p=>{
    const nome="Cetoprofeno gotas";
    await abrir(p,nome,0,null,144);
    const checar=async()=>{
      const t=await p.innerText("#det");
      ok(/12 a 17 anos/.test(t)&&/bula/i.test(t)&&!/Informe o peso|Conferir a alternativa|\b(?:25|50) gotas/.test(t),"texto no adolescente "+t.slice(0,285));
      ok(!await p.locator("#det .previaRx,#det .pslinha,#det .dadosPed").count()&&await rx(p).isDisabled(),"ação indevida");
    };
    await checar();
    await p.fill("#peso","24,99");await p.fill("#idade","143");
    const aviso=p.locator("#det .medidaOral");
    ok(!/\bou 1 mg\/kg\b/.test(await aviso.innerText())&&await rx(p).isDisabled(),"alerta arredondado para o limite");
    await aviso.locator("input").check();await rx(p).click();
    await p.fill("#idade","144");
    const bloqueio=await p.evaluate(()=>[motivoReceita(MEDS[70],true,24.99,144,MEDS[70].nome),
      !!medidasConfirmadas[MEDS[70].nome],partesReceita(24.99,144).map(x=>x.texto).join(" ")]);
    ok(bloqueio[0].includes("12 a 17")&&!bloqueio[1]&&!/Dar 25 gotas/.test(bloqueio[2]),"receita antiga liberada");
    await p.fill("#idade","143");
    ok(!await aviso.locator("input").isChecked()&&!await p.locator("#det .previaRx").count(),"confirmação antiga reaproveitada");
    await novo(p);await abrir(p,nome,0,45,215);await checar();
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"rolagem horizontal");
  });
  teste("pendencias25","macrogol de 7 g sem conversão na busca e na Ficha",largura,async p=>{
    await abrir(p,"Macrogol 3350",0,28,110);
    for(const q of ["Muvinlax 7","Muvinlax 7g","macrogol 3350 7 g","macrogol 6,562 g","PEG 3350 7 g","Muvinlax 7 gramas"]){
      await p.fill("#busca",q);
      const t=await p.innerText("#lista");
      ok(/registro cancelado/i.test(t)&&!/125 mL|62[.,]5|Informe o peso/.test(t)&&!await p.locator("#rol .it,#det .med").count(),q+" "+t.slice(0,70));
    }
    for(const q of ["Muvinlax 17 g","macrogol 0,7 g","Muvinlax 7 dias","PEG 4000 7 g"]){
      await p.fill("#busca",q);ok(!/registro cancelado/i.test(await p.innerText("#lista")),"falso positivo "+q);
    }
    for(const q of ["PEG 4000","macrogol 3350 sem eletrólitos 7 g","PEG sem sais 14g","PEG 3350 7 g/kg","macrogol 7 g/dia"]){
      await p.fill("#busca",q);
      const t=await p.innerText("#lista");
      ok(!/registro cancelado|Só na aba/i.test(t)&&!await p.locator("#rol .it,#det .med").count(),"formulação ou dose confundida com envelope "+q);
    }
    for(const q of ["PEG 3350 14g","Muvinlax14g","Muvinlax 14 g","PEG 3350 com eletrólitos 14 g","Muvinlax sachê de 14 g","Muvinlax 14 gramas"]){
      await p.fill("#busca",q);
      ok(await p.locator("#rol .it[data-ap]").count()===1&&/14 g/.test(await p.innerText("#rol")),q+" forma incorreta");
    }
    await p.locator("#rol .it[data-ap]").click();
    ok(/14 g .*125 mL/.test(await p.innerText("#det"))&&await rx(p).isDisabled(),"perdeu o envelope válido ou a confirmação");
    await p.click("#modoFicha");await p.fill("#f-busca-med","Muvinlax 7 g");
    ok(/registro cancelado/i.test(await p.innerText("#f-res"))&&!await p.locator("#f-res a.consultaPed,#f-res button").count(),"troca pela Ficha");
    await p.fill("#f-busca-med","PEG 3350 sem eletrólitos 7g");
    ok(!/registro cancelado/i.test(await p.innerText("#f-res"))&&!await p.locator("#f-res a,#f-res button").count(),"outra formulação na Ficha");
    await p.fill("#f-busca-med","Muvinlax 14 g");
    ok(await p.locator("#f-res a.consultaPed").count()===1,"14 g na Ficha");
  });
}

executar().catch(e=>{console.error(e.message);process.exitCode=1;});
