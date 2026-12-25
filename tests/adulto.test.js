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
  ok(JSON.stringify(r.n)===JSON.stringify({modelos:303,opcoes:446,diretos:11,expressos:81,multi:113,livres:97,referencia:1}),JSON.stringify(r.n));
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





executar().catch(e=>{console.error(e.message);process.exitCode=1;});
