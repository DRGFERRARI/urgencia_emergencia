/* Fluxo de Adulto. Contexto isolado e dados fictícios. Não usar a área de transferência do aparelho. */
const {chromium,webkit}=require("playwright"), assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url"), path=require("node:path");
const url=process.env.URL_TESTE||pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor=process.env.WEBKIT?webkit:chromium, casos=[];
const teste=(grupo,nome,largura,rodar)=>casos.push({grupo,nome,largura,rodar});
let n=0;
function ok(x,msg){assert.ok(x,msg);n++;}
async function abrir(p,nome,ap=0,peso=70,idade=40){
  await p.evaluate(({nome,ap,peso,idade})=>{
    if(modoApp!=="adu")trocarModo("adu");
    const m=ADULTO.find(x=>x.nome===nome);
    if(!m)throw Error("Não consta no catálogo "+nome);
    perfilAtivo="adu";$("idadeUn").value="a";$("idade").value=idade??"";$("peso").value=peso??"";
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
        await p.evaluate(()=>document.fonts.ready);await p.click("#modoAdu");
        await rodar(p);ok(!erros.length,erros.join(" | "));console.log("OK",grupo,nome,largura);
      }catch(e){falhas++;console.error("FALHA",grupo,nome,largura,e.message.slice(0,430),e.stack.split("\n").filter(x=>x.includes("adulto.test.js:")).slice(-2).join(" "));}
      finally{await p.close();}
    }
  }finally{await b.close()}
  if(falhas)throw Error(falhas+" cenário(s) com falha");
  console.log("OK",n,"verificações de Adulto em",motor.name());
}
teste("receita","todos os modelos e alternativas de receita",1366,async p=>{
  const r=await p.evaluate(()=>{
    const e=[],n={modelos:0,opcoes:0,diretos:0,expressos:0,multi:0,livres:0,referencia:0};
    const exigir=(x,id,descricao)=>{if(!x)e.push([id,descricao]);};
    perfilAtivo="adu";$("idadeUn").value="a";$("idade").value="40";$("peso").value="70";
    const ident=new Set(["Simeticona","Olopatadina","Policresuleno + cinchocaína","Benzidamina"]);
    for(const m0 of ADULTO)for(const [k] of (m0.aps||[m0]).entries()){
      apSel[chave(m0)]=k;const m=efetivo(m0,k),ch=chaveRx(m0,k),op=m.rx?.opc||[];
      delete opSel[ch];const c=cartao(m0,70,480,true);
      const btn=el=>[...el.querySelectorAll(".acoes2 button")].find(b=>b.textContent==="+ Receita");
      const a=c.querySelector(".receitaAdulto");
      if(!m.rx?.nome){exigir(!btn(c)&&!a,ch,"sem receita");continue;}
      n.modelos++;
      if(m.somenteReferencia){
        n.referencia++;n.opcoes+=op.length;
        exigir(!a&&!c.querySelector(".previaRx")&&btn(c)?.disabled&&!!motivoReceita(m,false,70,480,ch),ch,"referência com prescrição");
        continue;
      }
      const radio=c.querySelectorAll(".opcoesRx input[type=radio]"),conf=c.querySelector(".conferirRx");
      exigir(a&&!a.querySelector("select"),ch,"menu de receita remanescente");
      exigir(a?.textContent.includes(m.rx.nome),ch,"apresentação não identificada");
      if(m.escolhaRx)exigir(a?.textContent.includes(m.escolhaRx),ch,"conferência ausente");
      if(op.length>1){
        n.multi++;
        exigir(radio.length===op.length&&[...radio].every((b,j)=>b.value===""+j&&b.closest("label").textContent.includes(op[j][0])),ch,"opções ou ordem");
        exigir(!conf,ch,"passo adicional");
        exigir(m.escolhaRx?![...radio].some(b=>b.checked):radio[0]?.checked,ch,"escolha inicial");
        if(m.escolhaRx)exigir(btn(c)?.disabled&&!a?.querySelector(".previaRx"),ch,"obrigatória já liberada");
      }else if(m.escolhaRx){
        exigir(op.length===1&&a?.textContent.includes(op[0][0]),ch,"esquema único invisível");
        if(ident.has(m.nome)){
          n.diretos++;
          exigir(!conf&&!btn(c)?.disabled&&a?.querySelector(".previaRx")&&opSel[ch]==null,ch,"pediu de novo ou confirmou ao abrir");
        }else{
          n.expressos++;
          exigir(conf?.type==="checkbox"&&!conf.checked&&btn(c)?.disabled&&!a?.querySelector(".previaRx"),ch,"liberação sem conferência clínica");
        }
      }else{n.livres++;exigir(!conf&&!radio.length,ch,"criou uma etapa");}
      exigir(!selecionados[ch]&&opSel[ch]==null,ch,"abrir o cartão não inclui nem confirma");
      for(let j=0;j<(op.length||1);j++){
        n.opcoes++;opSel[ch]=j;
        const tela=cartao(m0,70,480,true),prev=tela.querySelector(".previaRx");
        const motivo=motivoReceita(m,false,70,480,ch),ad=btn(tela);
        exigir(ad&&ad.disabled===!!motivo,ch,"bloqueio "+j);
        if(motivo){exigir(!prev,ch,"prévia indevida");continue;}
        selecionados[ch]=true;
        const t=partesReceita(70,480)[0]?.texto;
        delete selecionados[ch];
        const l=prev?.textContent;
        exigir(!!l&&t?.endsWith(l)&&!/_[_]|NaN|undefined/.test(l),ch,"prévia diferente do texto "+j);
      }
      delete opSel[ch];
    }
    return {n,e};
  });
  ok(!r.e.length,r.e.length+" divergências "+JSON.stringify(r.e.slice(0,5)));
  ok(JSON.stringify(r.n)===JSON.stringify({modelos:306,opcoes:450,diretos:11,expressos:83,multi:114,livres:97,referencia:1}),JSON.stringify(r.n));
});
for(const largura of [320,390,1366]){
  teste("receita","uma apresentação, um toque e cópia fiel",largura,async p=>{
    await abrir(p,"Simeticona",2);
    ok(!await p.locator("#det .receitaAdulto select,#det .receitaAdulto input").count()&&await rx(p).isEnabled(),"lista ou confirmação sem alternativa");
    const antes=await p.textContent("#det .receitaAdulto");
    ok(/Flagass/.test(antes)&&/16 gotas/.test(antes)&&/Confirmar conta-gotas/.test(antes),"faltou gotejador, dose ou aviso");
    const previa=await p.textContent("#det .previaRx");
    await rx(p).click();
    ok(await p.evaluate(()=>opSel["A:Simeticona|2"]===0&&contaSel()===1),"opção não confirmada no clique");
    if(largura<980)await p.click("#abaRx");
    await p.click("#copiarRx");
    ok(await p.evaluate(t=>copias[0]===$("rxTexto").value&&copias[0].endsWith(t),previa),"texto copiado diverge da prévia");
    if(largura<980)await p.click("#fecharRx");
    await p.selectOption('#det [aria-label="Apresentação de Simeticona"]',"0");
    ok(/Flagass/.test(await p.inputValue("#rxTexto"))&&/Luftal/.test(await p.innerText("#det .receitaAdulto")),"apresentação trocada na receita");
    await rx(p).click();ok(await p.isDisabled("#copiarRx")&&/duas apresentações/.test(await p.innerText("#rxInfo")),"duplicidade liberada");
    await rx(p).click();ok(await p.isEnabled("#copiarRx"),"não conseguiu remover o item em conflito");
    await novo(p);ok(!await p.inputValue("#rxTexto")&&await p.evaluate(()=>!Object.keys(opSel).length),"resto da receita no Novo");
  });
  teste("receita","conferência clínica e decisão entre opções",largura,async p=>{
    await abrir(p,"Rivaroxabana");
    const caixa=p.locator("#det input.conferirRx"),escolhas=p.locator("#det .opcoesRx input");
    ok(await rx(p).isDisabled()&&await caixa.isVisible()&&!await caixa.isChecked(),"fase liberada ou conferência escondida");
    ok(/fase.*renal.*hemorrágico/i.test(await caixa.evaluate(b=>b.labels[0].innerText)),"aviso cortado");
    await caixa.check();ok(await rx(p).isEnabled()&&!await p.inputValue("#rxTexto"),"seleção incluiu sozinha");
    await rx(p).click();await caixa.uncheck();
    ok(await p.isDisabled("#copiarRx")&&await rx(p).isEnabled()&&!await p.locator("#det .previaRx").count(),"retirada da confirmação");
    await rx(p).click();
    await p.selectOption('#det [aria-label="Apresentação de Rivaroxabana"]',"1");
    ok(!await caixa.isChecked()&&await rx(p).isDisabled(),"confirmação transferida entre fases");
    await novo(p);await abrir(p,"Sertralina");
    ok(await escolhas.count()>=2&&!await escolhas.evaluateAll(a=>a.some(x=>x.checked))&&await rx(p).isDisabled(),"seleção obrigatória presumida");
    await escolhas.nth(1).check();
    ok(await rx(p).isEnabled()&&!await p.inputValue("#rxTexto"),"incluiu antes de pedir");
    const prev=await p.textContent("#det .previaRx");
    await rx(p).click();ok((await p.inputValue("#rxTexto")).endsWith(prev),"esquema escolhido diferente");
    ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"rolagem lateral");
    if(largura>=980){
      await p.fill("#rxTexto","Anotação de teste");await escolhas.first().check();
      ok(await p.inputValue("#rxTexto")==="Anotação de teste"&&await p.isDisabled("#copiarRx")&&await p.isVisible("#verDiferencas"),"edição sobrescrita ou copiável");
    }
  });
}
teste("receita","indicação, alergia, interação, peso e idade conservados",1366,async p=>{
  const conf=p.locator("#det input.conferirRx"),prev=p.locator("#det .previaRx");
  await abrir(p,"Apixabana",1,70,40);
  ok(await rx(p).isDisabled()&&!await prev.count()&&/creatinina/i.test(await p.innerText("#det .receitaAdulto")),"critério da apresentação reduzida escondido");
  await p.fill("#peso","59");await p.fill("#idade","80");
  await conf.check();ok(await rx(p).isEnabled()&&await prev.isVisible(),"bloqueio não reavaliado");
  await p.fill("#idade","");ok(await rx(p).isDisabled()&&!await prev.count(),"idade desconhecida liberada");
  await novo(p);await abrir(p,"Simeticona",1,70,17);
  ok(await rx(p).isDisabled()&&!await prev.count(),"adulto em menor");
  await p.fill("#idade","42");
  await p.evaluate(()=>{ficha.alergiaEstado="referida";ficha.ale="simeticona";render();});
  ok(await rx(p).isDisabled()&&!await prev.count(),"alergia ignorada");
  await novo(p);await abrir(p,"Tramadol oral");await rx(p).click();
  await abrir(p,"Clonazepam");await conf.check();await rx(p).click();
  ok(await p.isDisabled("#copiarRx")&&/depressão respiratória/i.test(await p.innerText("#rxInfo")),"interação de sedação perdida");
  await novo(p);await abrir(p,"Rifampicina — contato de meningite",0,null,42);
  ok(await p.isVisible('#det [aria-controls="peso"]')&&await rx(p).isDisabled(),"sem caminho para o peso");
  await p.click('#det [aria-controls="peso"]');await p.keyboard.type("70");
  ok(await rx(p).isDisabled(),"inferiu indicação pela massa");
  await p.locator("#det .opcoesRx input").first().check();ok(await rx(p).isEnabled(),"indicação confirmada não libera com peso");
});
teste("receita","teclado preserva foco e escolha",1366,async p=>{
  await abrir(p,"Ibuprofeno");
  const r=p.locator("#det .opcoesRx input");
  ok(await r.count()===2&&await r.first().isChecked(),"padrão anterior alterado");
  await r.first().focus();await p.keyboard.press("ArrowDown");
  ok(await r.nth(1).isChecked()&&await r.nth(1).evaluate(b=>b===document.activeElement),"perdeu o foco após selecionar");
  await p.keyboard.press("Tab");ok(await rx(p).evaluate(b=>b===document.activeElement),"mais de um foco por grupo");
  await p.keyboard.press("Enter");ok(/se dor/i.test(await p.inputValue("#rxTexto")),"não incluiu por teclado");
});


teste("clomi","identificação, busca, formulação, fontes e proteção do cartão A359",390,async p=>{
  const dados=await p.evaluate(()=>{
    const m=ADULTO[358];if(m?.nome!=="Clomipramina")return null;
    const [id,nota,fontes]=REVISAO_DA_DOSE[chave(m)];
    return {id,cat:m.cat,unico:ADULTO.filter(x=>/clomipramina/i.test(x.nome)).length===1,nota,fontes:fontes.map(k=>FONTES_CLINICAS[k][1]),
      marcas:["Anafranil","Anafranil SR","Clo","clomipramina"].filter(q=>correspondeMedicamento(q,m,"adu")),
      modelos:m.aps.map((_,k)=>{
        const a=efetivo(m,k),ch=chaveRx(m,k);
        return [a.rx.ctrl,a.rx.nome,a.via,!!a.escolhaRx,temPS(m),[null,215,216,719,720].map(i=>!!motivoReceita(a,false,null,i,ch,0))];
      })};
  });
  ok(dados?.id==="A359"&&dados.cat==="Psiquiatria"&&dados.unico,"cadastro A359 ausente ou duplicado");
  ok(dados.marcas.length===4,"nome ou marca não localizável "+dados.marcas);
  ok(/10 mg/.test(dados.nota)&&/75 mg/.test(dados.nota)&&dados.fontes.length>=5,"rastreabilidade por apresentação");
  ok(dados.modelos.length===3,"apresentações");
  for(const [k,[ctrl,nome,via,escolha,ps,imp]] of dados.modelos.entries()){
    ok(ctrl==="c1"&&via==="VO"&&escolha&&!ps&&nome.includes([10,25,75][k]+" mg")&&
      /liberação prolongada/.test(nome)===(k===2),"controle, concentração, formulação e uso "+k);
    ok(imp.join()==="true,true,false,false,true","faixa ou idade ausente "+k+" "+imp);
  }
  await abrir(p,"Clomipramina",2,null,null);
  ok(await rx(p).isDisabled()&&await p.isVisible("#det .pedirDado")&&!await ps(p).count(),"idade sem atalho ou uso na unidade indevido");
  const t=await p.textContent("#det");
  for(const s of ["IMAO","QT","infarto","suic","convuls","24/12/2026","aleitamento","14 dias","75 mg","SR"])ok(t.toLowerCase().includes(s.toLowerCase()),"alerta ou data "+s);
  ok(!await p.locator("#det .previaRx").count(),"sugestão com idade ausente");
});
teste("clomi","esquemas escritos e cópia idêntica, sem aumento de dose automático",1366,async p=>{
  for(const [k,j,expressao] of [[0,0,/10 mg.*1 vez ao dia/],[1,0,/25 mg.*2 vezes ao dia/],[1,1,/25 mg.*3 vezes ao dia/],[2,0,/75 mg.*à noite/]]){
    await novo(p);await abrir(p,"Clomipramina",k,null,35);
    const op=p.locator("#det .receitaAdulto input");
    ok(await rx(p).isDisabled()&&!await op.evaluateAll(a=>a.some(b=>b.checked)),"esquema presumido "+k);
    await op.nth(j).check();
    ok(!await p.inputValue("#rxTexto")&&await rx(p).isEnabled(),"mudança sem inclusão "+k);
    const prev=await p.textContent("#det .previaRx");
    ok(expressao.test(prev)&&!/aumentar|ajustar|depois|titular|___/i.test(prev),"texto incorreto "+prev);
    if(k===2)ok(/inteiro/.test(prev)&&/prolongada/.test(await p.textContent("#det .apresentacaoRx")),"SR omitido");
    await rx(p).click();const t=await p.inputValue("#rxTexto");
    ok(t.endsWith(prev)&&/clomipramina/i.test(t)&&await p.isEnabled("#copiarRx"),"texto na receita "+k);
    await p.click("#copiarRx");ok(await p.evaluate(()=>copias.at(-1)===$("rxTexto").value),"cópia "+k);
  }
  await p.selectOption('#det [aria-label="Apresentação de Clomipramina"]',"1");
  ok(await rx(p).isDisabled()&&!await p.locator("#det .opcoesRx input:checked").count(),"escolha migrou entre formulações");
  await p.locator("#det .opcoesRx input").first().check();await rx(p).click();
  ok(await p.isDisabled("#copiarRx")&&/duas apresentações/.test(await p.innerText("#rxInfo")),"duplicidade");
});
teste("clomi","alergias, interações nos dois sentidos e recuperação da receita",390,async p=>{
  await abrir(p,"Clomipramina",2,null,30);
  const erros=await p.evaluate(()=>{
    const m=ADULTO[358],erros=[];
    for(const nome of ["Clomipramina","Anafranil","Anafranil SR","Clo"]){
      ficha.ale=nome;ficha.alergiaEstado="referida";ficha.alergiaConferida=true;
      for(const k of [0,1,2])if(!/alergia referida/i.test(motivoReceita(efetivo(m,k),false,null,360,chaveRx(m,k),0)))erros.push(nome+k);
    }
    ficha.ale="";ficha.alergiaEstado="nega";
    const esperados={"Tramadol oral":/seroton.*convuls/i,"Ciclobenzaprina":/seroton/i,"Linezolida":/seroton/i,
      "Fluoxetina":/seroton/i,"Escitalopram":/QT/i,"Carbonato de lítio":/seroton/i,"Venlafaxina":/seroton/i,
      "Amitriptilina":/tricíclic/i,"Hidroxizina":/QT/i,"Moxifloxacino":/QT/i,"Amiodarona oral":/QT/i,"Bupropiona":/convuls/i};
    for(const [nome,re] of Object.entries({...esperados,"Dipirona oral":null,"Moxifloxacino colírio":null})){
      const outro=ADULTO.find(x=>x.nome===nome),ch=chaveRx(outro,0);
      for(const k of [0,1,2]){
        const c=chaveRx(m,k);selecionados[c]=selecionados[ch]=true;
        const aviso=conflitoReceita(c);
        if(aviso!==conflitoReceita(ch)||(re?!re.test(aviso):!!aviso))erros.push(nome+" "+k);
        delete selecionados[c];delete selecionados[ch];
      }
    }
    return erros;
  });
  ok(!erros.length,erros.join(", "));
  await p.check("#det .conferirRx");await rx(p).click();
  await abrir(p,"Tramadol oral",0,null,30);
  const op=p.locator("#det .receitaAdulto input");
  if(await op.count())await op.first().check();
  await rx(p).click();
  ok(await p.isDisabled("#copiarRx")&&/seroton/i.test(await p.innerText("#rxInfo")),"associação de risco liberada");
  await rx(p).click();
  ok(await p.isEnabled("#copiarRx")&&/clomipramina/i.test(await p.inputValue("#rxTexto")),"não recuperou a receita");
});

teste("conduta","todas as apresentações, alternativas por extenso e bloqueios da unidade",390,async p=>{
  const r=await p.evaluate(()=>{
    $("peso").value="70";$("idade").value="40";$("idadeUn").value="a";perfilAtivo="adu";
    const e=[],n={total:0,acoes:0,multi:0,linhas:0,alvos:0,semAcao:0,semReceita:0};
    const palco=document.createElement("div");palco.hidden=true;document.body.appendChild(palco);
    const verificar=(cond,nome,msg)=>{if(!cond)e.push([nome,msg]);};
    for(const m0 of ADULTO)for(const [k] of (m0.aps||[m0]).entries()){
      n.total++;
      const id=chave(m0);definirAp(id,k);delete psSel[id];
      const m=efetivo(m0,k),nome=m.nome+" "+k,ls=rascunhosPS(m,70,k);
      const c=cartao(m0,70,480,true),b=[...c.querySelectorAll(".acoes2 button")].find(x=>x.textContent==="+ Conduta");
      palco.replaceChildren(c);
      const disponivel=!!(m.ps?.length||m.inf?.ps||m.regCorrecao||m.enox||m.cargaPendente);
      if(temPS(m0)&&!disponivel){
        n.semAcao++;
        verificar(!b&&!c.textContent.includes("não tem linha de conduta"),nome,"ação indisponível");
      }
      if(m0.rx&&!m.rx?.nome){
        n.semReceita++;verificar(!c.textContent.includes("Esta apresentação não tem receita"),nome,"bloco sem ação de receita");
      }
      if(b)n.acoes++;
      verificar(!!b===(temPS(m0)&&disponivel),nome,"ação não corresponde à apresentação");
      if(!ls.length){verificar(!b||b.disabled,nome,"sem linha liberada");continue;}
      const rg=c.querySelector(".opcoesPS"),ops=rg?.querySelectorAll("input")||[];
      if(ls.length>1){
        n.multi++;
        verificar(rg?.getAttribute("role")==="radiogroup"&&ls.length===ops.length&&!c.querySelector("select.ps"),nome,"opções escondidas");
      }else verificar(!rg,nome,"controle inútil");
      for(const [j,l] of ls.entries()){
        n.linhas++;
        const motivo=restricaoPreparo(m,l)||alertaAlergia(m,l),op=ops[j];
        if(m.inf?.ps&&l.includes("__")){
          n.alvos++;
          verificar(c.querySelector(".irDose:not([hidden])")?.getAttribute("aria-controls")===c.querySelector("input.dose")?.id,nome,"dose sem atalho");
        }
        if(ls.length>1){
          verificar(op?.type==="radio"&&op.value===String(j)&&op.disabled===!!motivo&&op.closest("label").textContent===(motivo||l),nome,"texto/estado "+j);
          if(!op||motivo)continue;
          op.click();
        }
        const pv=c.querySelector(".pslinha");
        verificar(b?.disabled===!!motivo&&(motivo?!pv?.textContent:pv?.textContent===l),nome,"prévia "+j);
      }
      verificar(!c.querySelector(".acoes2")?.textContent.includes("___"),nome,"preparo incompleto");
    }
    return {e,n,semInclusao:!ficha.planos.length&&!itensConduta().length};
  });
  ok(!r.e.length,r.e.length+" divergências "+JSON.stringify(r.e.slice(0,5)));
  ok(r.semInclusao&&r.n.total===482&&r.n.acoes===271&&r.n.multi===92&&r.n.linhas===377&&r.n.alvos===20&&
    r.n.semAcao===6&&r.n.semReceita===9,"cobertura "+JSON.stringify(r.n));
});
teste("conduta","um pedido por dado ausente, inclusive enoxaparina, sem pedir nas referências",390,async p=>{
  const r=await p.evaluate(()=>{
    const e=[],n={peso:0,idade:0};perfilAtivo="adu";$("idade").value="";$("peso").value="";
    for(const m0 of ADULTO)for(const [k] of (m0.aps||[m0]).entries()){
      definirAp(chave(m0),k);const m=efetivo(m0),c=cartao(m0,null,null,false),q=s=>c.querySelectorAll(s).length;
      const a=q('.pedirDado [aria-controls="idade"]'),w=q('.pedirDado [aria-controls="peso"]');
      n.peso+=w;n.idade+=a;
      const pedeW=!m.cargaPendente&&!m.nvDose&&(m.enox||m.ccp||m.exigirPeso||m.limiteMeto||psPorPeso(m)||m.rx?.nome&&typeof instrucaoRx(m,chaveRx(m0))==="function");
      const pedeA=m.enox||m.checarIdade||m.avaliarIdade||m.inducaoIdoso||m.idadeInducao;
      const repetido=(c.textContent.match(/(?:digite|informe|informar) (?:o )?peso/ig)||[]).length>1;
      if(a>1||w>1||repetido||(m.somenteReferencia||m.cargaPendente?a||w:!!pedeA&&!a||!!pedeW&&!w))e.push([m.nome,k,a,w,repetido]);
    }
    return {n,e};
  });
  ok(!r.e.length&&r.n.peso>40&&r.n.idade>10,JSON.stringify([r.n,r.e.length,r.e.slice(0,5)]));
  await abrir(p,"Enoxaparina",0,null,55);
  ok(!await p.locator('#det [aria-controls="idade"]').count(),"voltou a pedir a idade");
  await p.click('#det .pedirDado [aria-controls="peso"]');
  ok(await p.evaluate(()=>document.activeElement===$("peso")),"atalho de peso");
  await p.fill("#peso","70");ok(await ps(p).isDisabled(),"dispensou indicação e função renal");
});
for(const largura of [320,390,1366]){
  teste("conduta","dose de infusão incompleta, válida, inválida e reaberta",largura,async p=>{
    await abrir(p,"Noradrenalina");
    const link=p.locator("#det .irDose"),campo=p.locator("#det input.dose");
    ok(await link.isVisible()&&await ps(p).isDisabled(),"atalho ou trava");
    await link.click();ok(await campo.evaluate(x=>document.activeElement===x&&x.getBoundingClientRect().top>0&&x.getBoundingClientRect().bottom<innerHeight),"campo fora da tela");
    await campo.fill("0,1");
    ok(await link.isHidden()&&await ps(p).isEnabled()&&!/___/.test(await p.innerText("#det .pslinha")),"dose não atualizada");
    await campo.fill("0");ok(await link.isVisible()&&await ps(p).isDisabled()&&!(await p.isVisible("#det .pslinha")),"vazão anterior reutilizada");
    await link.click();ok(await campo.evaluate(x=>x.selectionEnd===x.value.length&&x.selectionStart===0),"corrigir alvo");
    await campo.fill("0,08");
    const l=await p.innerText("#det .pslinha");await ps(p).click();
    ok(await p.evaluate(l=>ficha.planos.length===1&&ficha.planos[0].linha===l,l),"linha de infusão divergente");
    await campo.fill("");ok(await p.evaluate(()=>!!pendenciasPlano().length)&&await ps(p).isDisabled(),"liberou plano antigo sem alvo");
  });
  teste("conduta","alternativas legíveis, troca de apresentação, teclado e linha registrada",largura,async p=>{
    await abrir(p,"Cetamina");
    const ops=p.locator("#det .opcoesPS input");
    await ops.first().focus();await p.keyboard.press("ArrowDown");
    ok(await ops.nth(1).isChecked()&&await p.evaluate(()=>!ficha.planos.length),"tecla ou inclusão sem pedido");
    await p.selectOption('#det [aria-label="Apresentação de Cetamina"]',"1");
    ok(await ops.first().isChecked()&&!await ops.nth(1).isChecked()&&/RACÊMICA 105 MG/.test(await p.textContent("#det .pslinha")),"posição transferida a outra formulação");
    await abrir(p,"Penicilina cristalina");
    const mais=p.locator("#det details.maisPS");
    ok(await mais.isVisible()&&!await mais.evaluate(d=>d.open),"linhas longas sem resumo");
    await mais.locator("summary").click();
    ok(await ops.count()===3&&await ops.evaluateAll(a=>a.every(o=>{
      const l=o.closest("label");return l.scrollWidth<=l.clientWidth+1&&l.scrollHeight<=l.clientHeight+1&&getComputedStyle(l).whiteSpace!=="nowrap";
    })),"alternativa cortada");
    await ops.nth(2).check();const t=await p.textContent("#det .pslinha");
    ok(/LEPTOSPIROSE GRAVE/.test(t)&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"fim truncado ou rolagem lateral");
    if(await mais.evaluate(d=>d.open))await mais.locator("summary").click();
    ok(await p.isVisible("#det .pslinha")&&await p.innerText("#det .pslinha")===t,"resumo não corresponde à escolha");
    await ps(p).click();ok(await p.evaluate(l=>ficha.planos.length===1&&ficha.planos[0].linha===l,t),"conduta trocada");
  });
}
teste("conduta","concentração inteira no celular e limpeza dos campos vinculados",320,async p=>{
  const ler=async seletor=>p.locator(seletor).evaluate(s=>{
    const rot=s.parentElement.querySelector(".valorSelecionado"),est=rot&&getComputedStyle(rot);
    return !!rot&&rot.getAttribute("aria-hidden")==="true"&&rot.textContent===s.selectedOptions[0]?.textContent&&
      rot.clientWidth>0&&rot.scrollWidth<=rot.clientWidth+1&&rot.scrollHeight<=rot.clientHeight+1&&est.whiteSpace!=="nowrap"&&
      s.offsetHeight>=44&&s.offsetHeight>=rot.offsetHeight-1&&s.getBoundingClientRect().right<=innerWidth;
  });
  const sel='#det [aria-label^="Apresentação de "]';
  for(const nome of ["Succinilcolina (suxametônio)","Fentanil","Noradrenalina"]){
    await abrir(p,nome);
    ok(await ler(sel),"não mostra concentração completa de "+nome);
    await p.selectOption(sel,"1");
    ok(await ler(sel)&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"texto desatualizado de "+nome);
  }
  await abrir(p,"Fenitoína");
  for(const [k,v] of [["previa","livre"],["peso","direto"],["carga","20"],["velocidade","20"]]){
    await p.selectOption("#iv-"+k,v);ok(await ler("#iv-"+k),"rótulo de "+k);
  }
  await p.selectOption("#iv-carga","10");
  ok(await ler("#iv-carga")&&await ler("#iv-velocidade")&&!await p.inputValue("#iv-velocidade"),"exibiu a velocidade anterior");
});

teste("conduta","o resumo respeita a formulação e os impedimentos de Adulto",390,async p=>{
  const r=await p.evaluate(()=>{
    const e=[],resumos=[],n={bloqueios:0,total:0};
    perfilAtivo="adu";$("idadeUn").value="a";
    for(const [w,i] of [[70,480],[70,960],[70,null],[null,480],[40,216]]){
      $("idade").value=i==null?"":i/12;$("peso").value=w??"";
      for(const m0 of ADULTO)for(const [k] of (m0.aps||[m0]).entries()){
        definirAp(chave(m0),k);const m=efetivo(m0,k),bloq=impedimento(m,false,w,i);
        const r=resumoDose(m0,w,i,!!w);n.total++;
        if(bloq){
          n.bloqueios++;
          if(!r.alerta||/\d+\s*(mg|mL|gotas|comprimido)/i.test(r.txt))e.push([m.nome,k,w,i,r.txt.slice(0,45)]);
        }
        if(m.nome==="Clomipramina"&&i===480&&w)resumos.push([r.txt,m.fx[0].join(" ")]);
        if(!bloq&&i===480&&w&&["Simeticona","Ibuprofeno","Sumatriptano","Ipratrópio (alta)"].includes(m.nome)&&!r.txt.includes(m.apres))e.push([m.nome,k,r.txt]);
      }
    }
    return {e,n,resumos};
  });
  ok(r.n.total===2410&&r.n.bloqueios>70&&!r.e.length,JSON.stringify([r.n,r.e.length,r.e.slice(0,4)]));
  for(const [k,mg] of [10,25,75].entries())ok(r.resumos[k].every(t=>t.includes(mg+" mg")),"apresentação ou primeira faixa de clomipramina "+mg);
  ok(!r.resumos[2].join(" ").includes("10 mg"),"SR abriu no esquema de pânico");
  await abrir(p,"Clomipramina",2,70,65);
  ok(await rx(p).isDisabled()&&!await p.locator("#det .receitaAdulto .resumoRx,#det .receitaAdulto input").count(),"esquema pronto apesar da restrição de idade");
});




executar().catch(e=>{console.error(e.message);process.exitCode=1;});
