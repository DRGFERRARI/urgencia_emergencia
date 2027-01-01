/* Atendimento e biblioteca. Apenas casos fictícios e área de transferência simulada. */
const { chromium, webkit } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const motor = process.env.WEBKIT ? webkit : chromium;
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const casos=[];
let verificacoes=0;
function caso(nome,largura,rodar){casos.push({nome,largura,rodar});}
function ok(valor,explicacao){assert.ok(valor,explicacao);verificacoes++;}
function igual(real,esperado,explicacao){assert.deepEqual(real,esperado,explicacao);verificacoes++;}
const acao=(p,nome)=>p.locator("#det .acoes2 button").filter({hasText:nome}).first();
const novo=p=>p.locator("#novoM:visible,#novoPac:visible");
const comando=(p,rotulo,area="#det .avisoPerfil")=>p.locator(area).getByRole("button",{name:rotulo});
const perfil=p=>p.inputValue("#perfil");
async function selecionar(p,alvo){
  if(!await p.isVisible("#perfil"))await p.click("#rotModo");
  await p.selectOption("#perfil",alvo);
  if(!await p.isVisible("dialog[open]"))await p.click("#casoAtual");
}
async function abrir(p,nome="Dipirona oral"){
  await p.fill("#busca",nome);
  const item=p.locator("#rol .it").filter({hasText:nome}).first();
  await item.waitFor();
  const titulo=p.locator("#det h3").filter({hasText:nome}).first();
  if(!await titulo.isVisible())await item.click();
  await titulo.waitFor();
}
async function estado(p){
  return p.evaluate(()=>({
    perfil:perfilAtivo,modo:modoApp,numero:atendimento,peso:$("peso").value,idade:$("idade").value,un:$("idadeUn").value,
    busca:$("busca").value,cartao:document.querySelector("#det h3")?.textContent,
    texto:textoFicha(),cd:ficha.cd,planos:JSON.stringify(ficha.planos),eventos:JSON.stringify(ficha.eventos),
    receita:JSON.stringify(selecionados),opcoes:JSON.stringify(opSel),manual:JSON.stringify(painelGuardado),
    escala:JSON.stringify(escSel),infusao:JSON.stringify(infSel)
  }));
}
async function conferirToque(p){
  const controles=p.locator("dialog.perfilDialogo[open] :is(input,select,button)");
  const n=await controles.count();
  ok(n>=2,"controles do diálogo ausentes");
  for(let i=0;i<n;i++){
    const campo=controles.nth(i),caixa=await campo.boundingBox();
    ok(caixa&&caixa.width>=44&&caixa.height>=44,"área de toque pequena em "+await campo.evaluate(el=>el.id||el.textContent));
  }
}
async function bloqueado(p){
  for(const t of ["+ Conduta","+ Receita"])ok(await acao(p,t).isDisabled(),t+" disponível no perfil errado");
  ok(!await p.locator("#det .dose-cx:visible,#det .pslinha:visible").count(),"prévia personalizada no perfil errado");
  igual(await p.locator("#det .avisoPerfil").count(),1,"aviso contextual único");
  ok(!/perfil (Adulto|Pediatria) ativo/i.test(await p.innerText("#det .acoes2")),"avisos repetidos nos botões");
}
for(const largura of [320,390,980,1366]){
  caso("Aba e perfil visíveis ao rolar e ao voltar",largura,async p=>{
    await p.fill("#peso","18");await p.fill("#idade","5");
    await p.click("#modoAdu");
    const b=p.getByRole("button",{name:/Perfil.*Pediatria/i}).first();
    ok(await b.isVisible(),"perfil oculto com painel fechado");
    igual(await p.getAttribute("#modoAdu","aria-pressed"),"true","aba ativa");
    ok(/Aba Adulto.*Perfil Pediatria/is.test(await p.textContent("#avisoAba")),"faltam os dois contextos");
    ok(await comando(p,/perfil Adulto/i,"#avisoAba").isVisible(),"correção indisponível antes de escolher cartão");
    ok(!await p.isVisible("dialog[open]"),"consulta interrompida");
    await abrir(p);await bloqueado(p);
    await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
    for(const id of ["rotModo","avisoAba"]){
      const pos=await p.locator("#"+id).boundingBox();
      ok(pos&&pos.y>=-1&&pos.y+pos.height<=220&&pos.x>=-1&&pos.x+pos.width<=largura+1,id+" saiu do cabeçalho");
    }
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      ["rotModo","avisoAba","campoPeso","campoIdade"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)),"corte no cabeçalho");
    await comando(p,/Voltar à Pediatria/).click();
    igual(await perfil(p),"ped","voltou sem alterar perfil");
    igual(await p.inputValue("#busca"),"Dipirona oral","perdeu a busca");
    ok(!await p.isVisible("#avisoAba")&&!await p.isVisible("#perfil"),"aviso ou painel residual");
    for(const aba of ["modoFicha","modoEsc","modoAdu"]){
      await p.click("#"+aba);
      ok(await b.isVisible()&&await perfil(p)==="ped","perdeu o perfil em "+aba);
      igual(await p.isVisible("#avisoAba"),aba==="modoAdu","aviso fora de contexto");
    }
    await p.focus("#rotModo");await p.keyboard.press("Enter");
    ok(await p.evaluate(()=>document.activeElement===$("perfil")),"perfil sem acesso por teclado");
  });
}
caso("Correção direta sem dados dispensa nova confirmação",390,async p=>{
  await selecionar(p,"ped");await p.click("#modoAdu");await abrir(p);await bloqueado(p);
  const antes=await estado(p);
  await comando(p,/perfil Adulto/i).click();
  igual(await perfil(p),"adu","não corrigiu");
  igual((await estado(p)).numero,antes.numero,"abriu outro paciente");
  ok(!await p.isVisible("dialog[open]")&&!await p.isVisible("#avisoAba"),"atrito depois de corrigir");
  igual(await p.inputValue("#busca"),antes.busca,"perdeu contexto");
  ok(await acao(p,"+ Conduta").isEnabled()&&await acao(p,"+ Receita").isEnabled(),"Dipirona oral bloqueada sem motivo");
  await p.click("#modoPed");await abrir(p);await bloqueado(p);
  await comando(p,/perfil Pediatria/i,"#avisoAba").click();
  igual(await perfil(p),"ped","não corrigiu para Pediatria");
  ok(await acao(p,"+ Conduta").isDisabled()&&await acao(p,"+ Receita").isDisabled(),"desconsiderou os dados obrigatórios");
});
caso("Dados conflitantes só mudam após validação e confirmação",320,async p=>{
  await p.fill("#peso","18,5");await p.selectOption("#idadeUn","m");await p.fill("#idade","60");
  await p.click("#modoAdu");await abrir(p);
  const antes=await estado(p);
  await comando(p,/perfil Adulto/i).click();
  ok(await p.isVisible("#trocarPerfil")&&await p.isDisabled("#aplicarPerfil"),"idade e peso incompatíveis ignorados");
  igual(await p.inputValue("#corrigirUn"),"m","converteu meses silenciosamente");
  await conferirToque(p);
  await p.fill("#corrigirPeso","70");await p.fill("#corrigirIdade","35");
  ok(await p.isDisabled("#aplicarPerfil"),"35 meses liberados");
  await p.keyboard.press("Escape");igual(await estado(p),antes,"Esc alterou o paciente");
  await comando(p,/perfil Adulto/i).click();await p.fill("#corrigirIdade","");
  await p.fill("#corrigirPeso","70,5");ok(await p.isDisabled("#aplicarPerfil"),"apagou idade conflitante para liberar");
  await p.fill("#corrigirIdade","216");ok(await p.isEnabled("#aplicarPerfil"),"limite de 18 anos");
  await p.click("#aplicarPerfil");
  igual([await perfil(p),await p.inputValue("#idade"),await p.inputValue("#peso"),await p.inputValue("#idadeUn")],
    ["adu","216","70,5","m"],"dados não conferem");
  ok(await acao(p,"+ Receita").isEnabled(),"não liberou com dados compatíveis");
  await p.click("#modoPed");await comando(p,/perfil Pediatria/i,"#avisoAba").click();
  ok(await p.isDisabled("#aplicarPerfil"),"216 meses aceitos em Pediatria");
  await p.fill("#corrigirIdade","215");await p.click("#aplicarPerfil");
  igual(await perfil(p),"ped","215 meses incompatíveis");
});
caso("Voltar ao perfil original exige rever conduta, receita e cópia",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","65");await abrir(p);
  await acao(p,"+ Conduta").click();await acao(p,"+ Receita").click();
  await p.click("#modoFicha");await p.fill("#f-subj","Relato fictício");await p.fill("#f-ale","Poeira");
  const cd=await p.inputValue("#f-cd");
  await p.click("#modoPed");
  const antes=await estado(p);
  await comando(p,/perfil Pediatria/i,"#avisoAba").click();
  ok(/conduta/i.test(await p.innerText("#trocarPerfil"))&&/receita/i.test(await p.innerText("#trocarPerfil")),"impacto incompleto");
  await p.getByRole("button",{name:"Cancelar",exact:true}).click();igual(await estado(p),antes,"cancelar perdeu informações");
  await selecionar(p,"ped");igual(await perfil(p),"adu","seletor alterou o perfil antes da confirmação");
  await p.click("#aplicarPerfil");igual(await perfil(p),"ped","seletor antigo sem confirmação");
  ok(await p.isDisabled("#copiarRx"),"receita anterior liberada");
  await p.click("#modoFicha");
  igual(await p.inputValue("#f-cd"),cd,"conduta apagada");
  ok(/relato fictício/i.test(await p.inputValue("#f-subj"))&&/poeira/i.test(await p.inputValue("#f-ale")),"apagou ficha");
  ok(await p.isDisabled("#copiarRx"),"ficha incompatível liberada");
  await p.click("#modoAdu");await comando(p,/perfil Adulto/i,"#avisoAba").click();await p.click("#aplicarPerfil");
  ok(await p.isDisabled("#copiarRx")&&await p.evaluate(()=>contaSel()===1&&ficha.planos.length===1&&!!pendenciasPlano().length),"ida e volta revalidou os itens");
  await p.click("#modoFicha");ok(await p.isDisabled("#copiarRx"),"cópia da conduta sem nova revisão");
});
caso("Novo protege até dados isolados e começa no perfil escolhido",390,async p=>{
  await p.fill("#peso","22");await p.click("#modoAdu");await abrir(p);
  const antes=await estado(p);
  await novo(p).click();
  ok(/peso/i.test(await p.innerText("#novoAtendimento")),"risco de limpeza invisível");
  await conferirToque(p);
  await p.keyboard.press("Escape");igual(await estado(p),antes,"Esc não preservou o caso");
  await comando(p,/Novo paciente adulto/i).click();
  ok(await p.isVisible("#novoAdu")&&!await p.isVisible("#novoPed"),"pedido explícito exigiu escolher de novo");
  await p.click("#novoAdu");
  const depois=await estado(p);
  igual([depois.perfil,depois.modo,depois.numero,depois.peso,depois.idade,depois.busca],["adu","adu",antes.numero+1,"","",""],"caso novo incorreto");
  await p.goBack();await p.waitForFunction(()=>!$("busca").value);
  igual(await perfil(p),"adu","Voltar mudou o perfil");
  await novo(p).click();await p.click("#novoPed");
  igual([await perfil(p),await p.evaluate(()=>modoApp)],["ped","ped"],"Novo sem dados não abriu o perfil escolhido");
});
caso("Novo pelo cartão sem dados não exige outra escolha",1366,async p=>{
  await selecionar(p,"adu");await p.click("#modoPed");await abrir(p);
  const nr=(await estado(p)).numero;
  await comando(p,/Novo paciente pediátrico/i).click();
  igual([await perfil(p),(await estado(p)).numero,await p.inputValue("#busca")],["ped",nr+1,""],"paciente novo não iniciado");
});
caso("Correção com peso compatível, retorno e foco seguro",390,async p=>{
  await p.fill("#peso","68,5");await p.click("#modoAdu");await abrir(p);
  const b=comando(p,/perfil Adulto/i);
  await b.focus();await p.keyboard.press("Enter");
  igual([await perfil(p),await p.inputValue("#peso"),await p.inputValue("#idade")],["adu","68,5",""],"dados compatíveis");
  ok(!await p.isVisible("dialog[open]"),"confirmação redundante");
  ok(await p.evaluate(()=>!document.activeElement.closest(".acoes2")),"Enter pode incluir sem querer");
  await p.keyboard.press("Enter");
  ok(await p.evaluate(()=>!contaSel()&&!itensConduta().length),"Enter repetido prescreveu");
  await p.fill("#idade","7");ok(await p.isVisible("#det .avisoPerfil.danger"),"erro de idade apagado");
  ok(!await p.isVisible("#avisoAba"),"idade incompatível não é troca de biblioteca");
  await bloqueado(p);
});
caso("Planos e receitas retidos podem ser reconferidos individualmente",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await abrir(p);
  await acao(p,"+ Conduta").click();await acao(p,"+ Receita").click();
  const texto=await p.inputValue("#rxTexto"),n=await p.evaluate(()=>itensConduta().length);
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
    ok(await p.isDisabled("#copiarRx"),"receita reutilizada antes da revisão");
    ok(await p.evaluate(()=>!document.querySelector("#copiarConjunto:enabled:not([hidden])")),"cópia coletiva ativa");
  }
  await abrir(p);await acao(p,"Reconfirmar receita").click();
  igual(await p.inputValue("#rxTexto"),texto,"dose/itens alterados na reconfirmação");
  ok(await p.isEnabled("#copiarRx"),"receita não recuperada após confirmação");
  ok(await p.evaluate(()=>pendenciasPlano().length===1),"confirmar a receita liberou o plano");
  await acao(p,"+ Conduta").click();
  igual(await p.evaluate(()=>[itensConduta().length,pendenciasPlano().length,contaSel()]),[n,0,1],"reconferência misturou ou duplicou");
  await p.click("#modoFicha");ok(await p.isEnabled("#copiarRx"),"plano não liberado depois da revisão");
});
caso("Edição manual e alergia permanecem na correção e na volta",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","52");
  await p.click("#modoFicha");await p.fill("#f-subj","História simulada");
  await p.selectOption("#alergiaEstado","referida");await p.fill("#f-ale","Dipirona");
  const original=await p.inputValue("#rxTexto");
  await p.fill("#rxTexto",original+"\nANOTAÇÃO FICTÍCIA");
  await p.click("#modoPed");await abrir(p);
  ok(/alergia/i.test(await p.innerText("#det .avisoPerfil")),"aviso de alergia oculto pela troca");
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");
    ok(/edições manuais/i.test(await p.innerText("#trocarPerfil")),"não avisou sobre a edição");
    await p.click("#aplicarPerfil");await abrir(p);
    ok(await acao(p,"+ Receita").isDisabled()&&await acao(p,"+ Conduta").isDisabled(),"ignorada a alergia");
  }
  await p.click("#modoFicha");
  igual(await p.inputValue("#rxTexto"),original+"\nANOTAÇÃO FICTÍCIA","perdeu o texto manual");
  ok(await p.isVisible("#aceitarGerado")&&await p.isDisabled("#copiarRx"),"edição antiga passou sem revisão");
});
caso("Cancelar e voltar pelo navegador não afetam a ficha ou a bomba",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await abrir(p,"Noradrenalina");
  await p.fill("#det .dose","0,1");await acao(p,"+ Conduta").click();
  await p.click("#modoPed");const antes=await estado(p);
  await p.click("#usarPerfil");await p.keyboard.press("Escape");igual(await estado(p),antes,"houve mutação após Escape");
  await p.click("#usarPerfil");await p.goBack();
  await p.waitForFunction(()=>!document.querySelector("dialog.perfilDialogo[open]"));
  igual(await perfil(p),"adu","o histórico alterou o perfil");
  igual((await estado(p)).infusao,antes.infusao,"o histórico alterou o preparo");
  await p.click("#modoPed");await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  ok(await p.evaluate(()=>!Object.keys(infSel).length&&!bombaAtual&&ficha.planos.length===1&&pendenciasPlano().length>0),"infusão mantida como válida");
});
caso("Novo confirma idade, medidas inválidas e escala isolada",320,async p=>{
  await p.selectOption("#idadeUn","m");await p.fill("#idade","12");
  await novo(p).click();
  ok(/idade/.test(await p.innerText("#novoAtendimento")),"limpeza sem aviso de idade");
  await p.keyboard.press("Enter");igual(await p.inputValue("#idade"),"12","Enter confirmou por padrão");
  await p.click("#modoAdu");await p.fill("#peso","4p");await p.click("#usarPerfil");
  ok(await p.isDisabled("#aplicarPerfil"),"peso inválido aceito");
  await p.fill("#corrigirIdade","240");await p.fill("#corrigirPeso","301");
  ok(await p.isDisabled("#aplicarPerfil"),"peso acima do limite liberado");
  await p.fill("#corrigirPeso","30");ok(await p.isEnabled("#aplicarPerfil"),"peso no limite negado");
  await p.keyboard.press("Escape");await novo(p).click();await p.click("#novoAdu");
  await p.click("#modoEsc");await p.fill("#busca","CURB-65");await p.waitForFunction(()=>$("escNenhum"));
  await p.click("#escNenhum");await novo(p).click();
  ok(/escalas/.test(await p.innerText("#novoAtendimento")),"escala isolada sem confirmação");
  await p.click("#novoPed");
  ok(await p.evaluate(()=>!Object.keys(escNada).length&&perfilAtivo==="ped"&&$("idadeUn").value==="a"),"sobrou escala ou unidade");
});
caso("Troca de paciente limpa edições, transferência e navegação",390,async p=>{
  await p.fill("#peso","18");await p.fill("#idade","5");await abrir(p);
  await acao(p,"+ Conduta").click();await acao(p,"+ Receita").click();
  await p.click("#modoFicha");await p.fill("#f-subj","Teste de prontuário fictício");
  await p.click("#abrirTransferencia");await p.fill("#tr-motivo","TESTE-FICTICIO-TRANSFERENCIA");await p.click("#fecharTransferencia");
  await p.click("#abrirRx");await p.fill("#rxTexto","Edição fictícia");await p.click("#fecharRx");
  await p.click("#modoAdu");await abrir(p);
  const antes=await estado(p);
  await comando(p,/Novo paciente adulto/i).click();const aviso=await p.innerText("#novoAtendimento");
  for(const nome of ["peso","idade","Ficha","conduta","receita","transferência","edições manuais"])ok(aviso.includes(nome),"omitiu "+nome);
  await p.keyboard.press("Escape");igual(await estado(p),antes,"cancelar destruiu conteúdo");
  await comando(p,/Novo paciente adulto/i).click();await p.click("#novoAdu");
  for(const etapa of ["antes","depois"]){
    if(etapa==="depois")await p.goBack();
    ok(await p.evaluate(()=>perfilAtivo==="adu"&&!textoFicha()&&!contaSel()&&!ficha.cd&&!temEdicaoPainel()&&
      !transferenciaPreenchida()&&!$("busca").value&&!$("peso").value&&!$("idade").value&&!$("rxTexto").value&&
      !/fict.ci/i.test(JSON.stringify([history.state,sessionStorage,localStorage,location.href]))),"registro residual "+etapa);
  }
});
caso("Todas as apresentações da biblioteca oposta ficam em consulta",1366,async p=>{
  const r=await p.evaluate(()=>{
    const erros=[];let cartoes=0,apresentacoes=0,acoes=0;
    for(const [perfil,modo,catalogo] of [["ped","adu",ADULTO],["adu","ped",MEDS]]){
      novoAtendimento(perfil);
      $("peso").value="65";$("idade").value=perfil==="ped"?"14":"32";
      trocarModo(modo);
      const {w,i}=contextoPaciente();
      for(const m of catalogo){
        cartoes++;
        for(let k=0;k<(m.aps?.length||1);k++){
          apSel[chave(m)]=k;
          const card=cartao(m,w,i,true),errosCartao=[];
          apresentacoes++;
          if(!card.querySelector(".avisoPerfil.consultaPerfil"))errosCartao.push("sem aviso");
          for(const b of card.querySelectorAll(".acoes2 button")){
            acoes++;
            if(!b.disabled||b.getAttribute("aria-describedby")!=="consultaPerfil")errosCartao.push("ação liberada ou sem motivo");
          }
          if(card.querySelector(".pslinha,.modeloRx,.previaRx,.res:not(.biblioteca .res),.dose,.medidaOral,.confirmarIM,.confirmarLactente,#conferirBomba"))errosCartao.push("prévia de dose");
          if(errosCartao.length)erros.push([modo,m.nome,k,errosCartao]);
        }
      }
      limparPaciente();
    }
    return {cartoes,apresentacoes,acoes,erros};
  });
  ok(r.cartoes>=500&&r.apresentacoes>=r.cartoes&&r.acoes>500,"varredura incompleta "+JSON.stringify(r).slice(0,250));
  igual(r.erros,[],"exceções na biblioteca oposta "+JSON.stringify(r.erros.slice(0,8)));
  console.log(r.cartoes+" cartões, "+r.apresentacoes+" apresentações, "+r.acoes+" ações bloqueadas");
});

caso("Atendimento em Escalas não deixa a cópia antiga ativa",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await abrir(p);await acao(p,"+ Receita").click();
  ok(await p.isEnabled("#copiarRx"),"faltou receita válida");
  await p.click("#modoEsc");await selecionar(p,"ped");
  await p.click("#aplicarPerfil");
  ok(await p.isDisabled("#copiarRx"),"cópia antiga permaneceu ativa");
  await p.evaluate(()=>$("copiarRx").click());
  igual(await p.evaluate(()=>copias),[],"cópia indevida");
  await p.click("#modoPed");
  ok(await p.isDisabled("#copiarRx"),"voltou ao cartão com receita incompatível");
});
caso("Atendimento com conferência isolada exige decisão explícita",1366,async p=>{
  await selecionar(p,"adu");await p.click("#modoAdu");await abrir(p,"Complexo protrombínico");
  await p.selectOption("#ccpINR","35");
  await p.click("#modoPed");
  await p.click("#usarPerfil");ok(await p.isVisible("#trocarPerfil"),"perdeu a conferência sem perguntar");
  await p.keyboard.press("Escape");igual(await p.evaluate(()=>ccpOp.faixa),"35","cancelar zerou a escolha");
  await novo(p).click();ok(/conferências/.test(await p.innerText("#novoAtendimento")),"Novo ignorou a conferência");
  await p.click("#novoPed");ok(await p.evaluate(()=>!ccpOp.faixa),"dado anterior presente no caso novo");
});
caso("Atendimento novo não navega pelo histórico anterior",390,async p=>{
  await p.fill("#peso","18");await p.fill("#idade","5");await abrir(p);
  await p.click("#modoFicha");await p.fill("#f-subj","Relato descartável");
  await p.click("#modoEsc");
  await novo(p).click();await p.click("#novoAdu");
  const antes=await estado(p);
  await p.goBack();
  igual(await estado(p),antes,"o histórico do caso antigo mudou o atendimento novo");
});
caso("Atendimento em tópicos conserva o perfil e a alergia",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","73");await p.fill("#idade","30");
  await p.click("#modoFicha");await p.fill("#f-ale","Permetrina");
  await p.click("#modoPed");await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  ok(await p.isVisible("#det .avisoPerfil"),"tópicos sem ações de correção");
  ok(await p.locator("#det li button:disabled").count()>5&&!await p.locator("#det li button:enabled").count(),"inclusão de tópico no perfil oposto");
  ok(!await p.isVisible("#volumeNasal"),"exibiu ajuste do perfil errado");
  ok(/alergia/i.test(await p.locator("#det li").filter({hasText:"Permetrina"}).first().innerText()),"alergia mascarada pela divergência");
  await comando(p,/Voltar/).click();igual(await perfil(p),"adu","perfil trocado");
});

caso("Conduta digitada exige revisão explícita e preserva bloqueios próprios",390,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","65");await p.click("#modoFicha");
  await p.fill("#f-subj","Teste fictício");await p.fill("#f-cd","1. NOTA DE CONDUTA A\n2. NOTA DE CONDUTA B");
  const original=await p.inputValue("#f-cd");
  await p.click("#modoPed");await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  await p.click("#modoFicha");
  igual(await p.inputValue("#f-cd"),original,"perdeu as linhas originais");
  ok(await p.isDisabled("#copiarRx")&&!/NOTA DE CONDUTA/.test(await p.inputValue("#rxTexto")),"texto antigo liberado");
  await p.fill("#f-cd","NOTA  DE  CONDUTA A\nOBSERVAÇÃO NOVA");
  ok(await p.isDisabled("#copiarRx")&&/OBSERVAÇÃO NOVA/.test(await p.inputValue("#rxTexto")),"apagou a pendência ou travou linha nova");
  await p.click("#abrirRx");
  await p.locator("#rxInfo button").filter({hasText:"Rever conduta digitada"}).click();
  ok(await p.isVisible("#reverDigitadas")&&/Pediatria/.test(await p.innerText("#reverDigitadas")),"sem acesso à revisão da conduta digitada");
  await p.click("#reverDigitadas");
  ok(await p.isEnabled("#copiarRx")&&/NOTA  DE  CONDUTA A/.test(await p.inputValue("#rxTexto")),"sem recuperação após revisão");
  await p.fill("#f-ale","Dipirona");await p.fill("#f-cd","DIPIRONA");
  await p.click("#modoAdu");await p.click("#usarPerfil");await p.click("#aplicarPerfil");await p.click("#modoFicha");
  await p.click("#reverDigitadas");
  ok(await p.isDisabled("#copiarRx")&&/alergia/i.test(await p.textContent("#rxInfo")),"revisão manual contornou alergia");
  await novo(p).click();await p.click("#novoPed");await p.click("#modoFicha");await p.fill("#f-cd","NOTA DE CONDUTA A");
  ok(!await p.isVisible("#reverDigitadas")&&await p.isEnabled("#copiarRx"),"o novo atendimento herdou bloqueios do anterior");
});
caso("Conduta digitada e automática independentes após ida e volta",1366,async p=>{
  await p.click("#modoAdu");await p.fill("#peso","65");await abrir(p);await acao(p,"+ Conduta").click();
  await p.click("#modoFicha");const cd=await p.inputValue("#f-cd");await p.fill("#f-cd",cd+"\nTESTE MANUAL");
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  }
  await p.click("#modoFicha");await p.click("#reverDigitadas");
  ok(await p.isDisabled("#copiarRx")&&/TESTE MANUAL/.test(await p.inputValue("#rxTexto")),"revisão manual liberou o plano");
  await p.click("#modoAdu");await abrir(p);await acao(p,"+ Conduta").click();await p.click("#modoFicha");
  ok(await p.isEnabled("#copiarRx")&&await p.evaluate(()=>itensConduta().length===2),"não recompôs o plano após ambas as conferências");
});

caso("Opção não padrão de receita continua como proposta bloqueada",1366,async p=>{
  await p.click("#modoAdu");await abrir(p,"Cefalexina");
  await p.locator("#det .receitaAdulto .opcoesRx input").nth(1).check();
  await acao(p,"+ Receita").click();const original=await p.inputValue("#rxTexto");
  ok(original.trim()&&await p.isEnabled("#copiarRx"),"receita inicial");
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
    ok(await p.isDisabled("#copiarRx"),"liberou versão anterior");
  }
  await abrir(p,"Cefalexina");
  ok(await p.locator("#det .receitaAdulto .opcoesRx input").nth(1).isChecked(),"trocou pela primeira opção");
  await acao(p,"Reconfirmar receita").click();
  igual(await p.inputValue("#rxTexto"),original,"mudou texto ou quantidade");
});
caso("Opção de receita em elaboração e conferência da bomba recolhida",1366,async p=>{
  await selecionar(p,"adu");await p.click("#modoAdu");await abrir(p,"Cefalexina");
  await p.locator("#det .receitaAdulto .opcoesRx input").nth(1).check();
  await novo(p).click();ok(/escolhas|receita/i.test(await p.innerText("#novoAtendimento")),"omitiu opção já escolhida");
  await p.click("#novoAdu");await abrir(p,"Nitroglicerina");
  await p.click("#conferirBomba summary");await p.fill("#vazaoBomba","6,5");await p.check("#confirmaRotulo");
  await p.click("#conferirBomba summary");await p.waitForFunction(()=>bombaAtual&&!bombaAtual.aberta);
  await p.click("#modoPed");await abrir(p);
  await comando(p,/Novo paciente pediátrico/i).click();
  ok(await p.isVisible("#novoAtendimento"),"bomba recolhida esquecida");
  await p.keyboard.press("Escape");
  ok(await p.evaluate(()=>bombaAtual.conf&&bombaAtual.v==="6,5"&&perfilAtivo==="adu"),"perdeu conferência ao cancelar");
  await p.click("#usarPerfil");ok(await p.isVisible("#trocarPerfil"),"troca desprotegida");
  await p.click("#aplicarPerfil");ok(await p.evaluate(()=>!bombaAtual),"reaproveitou a conferência");
});
caso("Opção de duração pediátrica preservada, dependências revistas",1366,async p=>{
  await p.fill("#peso","40");await p.fill("#idade","12");await abrir(p,"Amoxicilina — dose padrão");
  const segunda=p.locator("#det .opcoesDuracao input").nth(1);
  await segunda.check();await acao(p,"+ Receita").click();
  const anterior=await p.inputValue("#rxTexto");
  for(const [aba,idade] of [["Adu","19"],["Ped","12"]]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");
    await p.fill("#corrigirIdade",idade);await p.click("#aplicarPerfil");
    ok(await p.isDisabled("#copiarRx"),"liberou antes de rever");
  }
  await abrir(p,"Amoxicilina — dose padrão");
  ok(await segunda.isChecked(),"substituiu o prazo escolhido pelo prazo padrão");
  await acao(p,"Reconfirmar receita").click();igual(await p.inputValue("#rxTexto"),anterior,"regime substituído");
});
caso("Opção de receita nunca envia o teclado à conduta",1366,async p=>{
  await p.click("#modoAdu");await abrir(p);await acao(p,"+ Receita").click();
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  }
  await p.click("#corrigirPendencia");
  ok(await p.evaluate(()=>document.activeElement.closest(".receitaAdulto")!==null),"o foco saiu da receita");
  await p.keyboard.press("Enter");
  igual(await p.evaluate(()=>[contaSel(),itensConduta().length]),[1,0],"Enter incluiu conduta ou retirou a receita");
});

caso("Revalidar frascos no cartão antes de reconfirmar a receita",1366,async p=>{
  await p.fill("#peso","15");await p.fill("#idade","3");await abrir(p,"Amoxicilina — dose padrão");
  const aplicar=async()=>{
    await p.click("#frascos summary");await p.fill("#volumeUtil","60");
    await p.check("#frascoConferido");await p.check("#frascoEstavel");await p.click("#aplicarFrascos");
  };
  await aplicar();await acao(p,"+ Receita").click();
  const original=await p.inputValue("#rxTexto");
  ok(/2 frascos de 60 mL/i.test(original),"faltou a quantidade conferida");
  for(const [aba,peso,idade] of [["Adu","71","32"],["Ped","15","3"]]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.fill("#corrigirIdade",idade);
    await p.fill("#corrigirPeso",peso);await p.click("#aplicarPerfil");
  }
  await abrir(p,"Amoxicilina — dose padrão");
  ok(!await p.evaluate(()=>frascosConfirmados.size),"reaproveitou a conferência antiga");
  await aplicar();ok(await p.isDisabled("#copiarRx"),"conferir frascos liberou a receita");
  await acao(p,"Reconfirmar receita").click();
  igual(await p.inputValue("#rxTexto"),original,"apagou a nova conferência feita antes da reconfirmação");
});
caso("Revalidar uma escolha obrigatória sem pressupor a primeira opção",390,async p=>{
  await p.click("#modoAdu");await abrir(p,"Betaistina");
  const radios=p.locator("#det .receitaAdulto .opcoesRx input");
  await radios.nth(1).check();await acao(p,"+ Receita").click();
  const original=await p.inputValue("#rxTexto");
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  }
  await abrir(p,"Betaistina");
  ok(await acao(p,"Reconfirmar receita").isDisabled()&&!await radios.evaluateAll(a=>a.some(b=>b.checked)),"critério obrigatório reaproveitado");
  await p.tap("#abaRx");await p.tap("#corrigirPendencia");
  ok(await p.evaluate(()=>document.activeElement.matches(".receitaAdulto input")),"foco fora da escolha obrigatória");
  await radios.nth(1).check();ok(await p.isDisabled("#copiarRx"),"escolher soltou a cópia");
  await acao(p,"Reconfirmar receita").click();
  igual(await p.inputValue("#rxTexto"),original,"regime original não recuperado");
});

for(const largura of [390,1366]){
  caso("Enter repetido não retira item reconfirmado de uma receita",largura,async p=>{
    await p.click("#modoAdu");await abrir(p);await acao(p,"+ Receita").click();
    await abrir(p,"Cefalexina");await p.locator("#det .receitaAdulto .opcoesRx input").nth(1).check();
    await acao(p,"+ Receita").click();const original=await p.inputValue("#rxTexto");
    for(const aba of ["Ped","Adu"]){
      await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
    }
    for(let n=0;n<2;n++){
      if(largura<980)await p.tap("#abaRx");
      await p.click("#corrigirPendencia");
      ok(await p.evaluate(()=>document.activeElement.matches("[data-reconfirmar]")),"foco na ação incorreta");
      await p.keyboard.down("Enter");await p.keyboard.down("Enter");await p.keyboard.up("Enter");
      igual(await p.evaluate(()=>[contaSel(),itensConduta().length]),[2,0],"auto-repetição mudou a receita");
      igual(await p.isDisabled("#copiarRx"),n===0,"liberação da cópia fora de hora");
    }
    igual(await p.inputValue("#rxTexto"),original,"receita recomposta sem os dois itens");
    if(largura<980)await p.tap("#abaRx");
    await p.click("#copiarRx");igual(await p.evaluate(()=>copias),[original],"cópia com item ausente");
  });
}
caso("Enter repetido em Pediatria e Tópicos não remove o item revisto",1366,async p=>{
  await p.fill("#peso","43");await p.fill("#idade","12");await abrir(p);
  await acao(p,"+ Receita").click();
  await p.fill("#busca","");await p.locator("#chips .chip",{hasText:"Tópicos"}).click();
  await p.locator("#det li[data-topico^=Dexpantenol] button").first().click();
  const anterior=await p.inputValue("#rxTexto");
  for(const [aba,idade] of [["Adu","30"],["Ped","12"]]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.fill("#corrigirIdade",idade);await p.click("#aplicarPerfil");
  }
  for(let n=0;n<2;n++){
    await p.click("#corrigirPendencia");
    ok(await p.evaluate(()=>document.activeElement.matches("[data-reconfirmar]")),"foco na ação errada");
    await p.keyboard.down("Enter");await p.keyboard.down("Enter");await p.keyboard.up("Enter");
    igual(await p.evaluate(()=>contaSel()),2,"teclado retirou item da receita pediátrica");
  }
  igual(await p.inputValue("#rxTexto"),anterior,"não manteve a receita de origem");
});

caso("Horário opcional da escala permanece no atendimento atual",1366,async p=>{
  await selecionar(p,"adu");await p.click("#modoEsc");await p.fill("#busca","CURB-65");
  await p.waitForFunction(()=>$("escNenhum"));await p.fill("#horaMedida","14:35");
  await novo(p).click();ok(/escalas/.test(await p.innerText("#novoAtendimento")),"horário isolado não protegido");
  await p.keyboard.press("Escape");igual(await p.inputValue("#horaMedida"),"14:35","cancelar apagou a hora");
  await p.click("#escNenhum");await selecionar(p,"ped");await p.click("#aplicarPerfil");
  igual(await p.inputValue("#horaMedida"),"14:35","correção perdeu a hora");
  await p.click("#modoFicha");await p.click("#modoEsc");igual(await p.inputValue("#horaMedida"),"14:35","consultar outra aba perdeu a hora");
  // A correção de perfil não apaga a medida. CURB-65 só pode ser enviado
  // quando o perfil voltar a ser compatível com a população do cartão.
  ok(await p.isDisabled("#escFicha")&&await p.isDisabled("#escCopiar"),"CURB-65 exportável em Pediatria");
  ok(!await p.evaluate(()=>ficha.esc),"registrou medida em perfil incompatível");
  await selecionar(p,"adu");await p.click("#aplicarPerfil");
  igual(await p.inputValue("#horaMedida"),"14:35","retorno ao perfil de adulto perdeu a hora");
  await p.click("#escFicha");igual(await p.inputValue("#horaMedida"),"","reutilizou a hora após envio");
  ok(await p.evaluate(()=>ficha.esc.includes("14:35")),"não registrou a hora");
  await p.fill("#horaMedida","15:00");await p.click("#escLimpar");igual(await p.inputValue("#horaMedida"),"","limpar conservou a medida");
  await p.fill("#horaMedida","16:30");await novo(p).click();await p.click("#novoAdu");
  await p.click("#modoEsc");await p.fill("#busca","CURB-65");await p.waitForFunction(()=>$("escNenhum"));
  igual(await p.inputValue("#horaMedida"),"","horário de outro paciente");
});
caso("Duplo clique na reconfirmação não descarta o item",1366,async p=>{
  await p.click("#modoAdu");await abrir(p);await acao(p,"+ Receita").click();
  await abrir(p,"Cefalexina");await p.locator("#det .receitaAdulto .opcoesRx input").nth(1).check();await acao(p,"+ Receita").click();
  const original=await p.inputValue("#rxTexto");
  for(const aba of ["Ped","Adu"]){
    await p.click("#modo"+aba);await p.click("#usarPerfil");await p.click("#aplicarPerfil");
  }
  await p.click("#corrigirPendencia");await p.locator("#det [data-reconfirmar]").click();
  await p.click("#corrigirPendencia");await p.locator("#det [data-reconfirmar]").dblclick();
  igual(await p.evaluate(()=>contaSel()),2,"duplo clique retirou a seleção");
  igual(await p.inputValue("#rxTexto"),original,"liberou cópia parcial");
});

caso("Duplo toque na tela não remove a receita reconfirmada",390,async p=>{
  await p.tap("#modoAdu");await abrir(p);await acao(p,"+ Receita").tap();
  const original=await p.inputValue("#rxTexto");
  for(const aba of ["Ped","Adu"]){
    await p.tap("#modo"+aba);await p.tap("#usarPerfil");await p.tap("#aplicarPerfil");
  }
  await p.tap("#abaRx");await p.tap("#corrigirPendencia");
  const b=p.locator("#det [data-reconfirmar]");
  await b.scrollIntoViewIfNeeded();
  const pos=await b.boundingBox(),x=pos.x+pos.width/2,y=pos.y+pos.height/2;
  await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);
  igual(await p.evaluate(()=>contaSel()),1,"toque repetido retirou o item");
  await p.tap("#abaRx");await p.tap("#copiarRx");
  igual(await p.evaluate(()=>copias),[original],"receita incompleta após toque repetido");
  await p.tap("#fecharRx");await p.waitForFunction(()=>performance.now()-ultimaReconfirmacao.instante>=500);
  await acao(p,"Na receita").tap();igual(await p.evaluate(()=>contaSel()),0,"impossível retirar deliberadamente");
});

async function executar(){
  const b=await motor.launch();let falhas=0;
  try{
    for(const {nome,largura,rodar} of casos){
      if(process.argv[2]&&!nome.includes(process.argv[2]))continue;
      const p=await b.newPage({viewport:{width:largura,height:largura<=390?705:850},hasTouch:largura<980,colorScheme:largura===390||largura===1366?"dark":"light"});
      const erros=[];
      p.setDefaultTimeout(3000);
      p.on("pageerror",e=>erros.push(e.message));
      try{
        await p.addInitScript(()=>{
          window.copias=[];
          Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>{window.copias.push(t);}}});
          document.execCommand=()=>false;
        });
        await p.goto(url,{timeout:12000});
        if(url.startsWith("file:"))await p.context().setOffline(true);
        if(await p.isVisible("#irDireto"))await p.click("#irDireto");
        await p.evaluate(()=>document.fonts.ready);
        await rodar(p);igual(erros,[],"erros na página");console.log("OK",nome,largura);
      }catch(e){falhas++;console.error("FALHA",nome,largura,e.message,e.stack.split("\n").filter(x=>x.includes("perfil.test.js:")).slice(0,2).join(" "));}
      finally{await p.close();}
    }
  }finally{await b.close();}
  if(falhas||!verificacoes)throw Error(falhas+" cenários com falha, "+verificacoes+" verificações");
  console.log("OK",verificacoes,"verificações de perfil em",motor.name());
}
executar().catch(e=>{console.error(e);process.exitCode=1;});
