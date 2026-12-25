/* Fluxos de plantão em contextos descartáveis. Nunca acessar a área de transferência do aparelho. */
const { chromium, webkit } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor = process.env.WEBKIT ? webkit : chromium;
const casos = [];
let total = 0;
function caso(grupo,nome,largura,run){casos.push({grupo,nome,largura,run});}
function ok(b,msg){assert.ok(b,msg);total++;}
async function procurar(p,nome){
  await p.fill("#busca",nome);
  const lista=p.locator("#rol .it").filter({hasText:nome}).first();
  await lista.waitFor();
  if(!await p.locator("#det h3").filter({hasText:nome}).count())await lista.click();
  await p.locator("#det h3").filter({hasText:nome}).first().waitFor();
}
function acao(p,nome){return p.locator("#det button").filter({hasText:nome}).first();}
async function novo(p,alvo="Adu"){
  await p.locator("#novoPac:visible,#novoM:visible").click();
  await p.click("#novo"+alvo);
}
async function rodar(){
  const grupo=process.argv[2],tarefas=casos.filter(t=>!grupo||t.grupo===grupo);
  assert(tarefas.length,"Grupo de teste desconhecido");
  const b=await motor.launch();
  let falhas=0;
  try{
    for(const {nome,largura,run} of tarefas){
      const p=await b.newPage({viewport:{width:largura,height:largura<400?710:800},colorScheme:largura===390||largura>1200?"dark":"light",hasTouch:largura<980});
      const erros=[];
      p.on("pageerror",e=>erros.push(e.message));
      p.setDefaultTimeout(3400);
      try{
        await p.addInitScript(()=>{
          window.copias=[];
          Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>{window.copias.push(t);}}});
          document.execCommand=()=>false;
        });
        await p.goto(url);
        if(await p.isVisible("#irDireto"))await p.click("#irDireto");
        await p.evaluate(()=>document.fonts.ready);
        await run(p);
        ok(!erros.length,erros.join(" | "));
        console.log("OK",nome,largura);
      }catch(e){falhas++;console.error("FALHA",nome,largura,e.message,e.stack.split("\n").filter(x=>x.includes("fluxo.test.js:")).slice(0,2).join(" "));}
      finally{await p.close();}
    }
  }finally{await b.close();}
  if(falhas)throw Error(falhas+" cenário(s) com falha");
  console.log("OK",total,"verificações de fluxo em",motor.name());
}

for(const largura of [320,390,980,1366]){
  caso("dados","dados visíveis e sincronizados",largura,async p=>{
    for(const modo of ["Adu","Ficha","Ped"]){
      await p.click("#modo"+modo);
      for(const id of ["peso","idade","idadeUn"]){
        const x=await p.locator("#"+id).boundingBox();
        ok(x&&x.width>=35&&x.x>=0&&x.x+x.width<=largura+1,modo+" esconde "+id);
      }
      ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"rolagem lateral em "+modo);
      ok(await p.evaluate(()=>["campoPeso","campoIdade"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1) &&
        (innerWidth>=980 || Math.abs($("novoM").getBoundingClientRect().top-$("campoIdade").getBoundingClientRect().top)<3)),modo+" cabeçalho cortado ou Novo em outra linha");
      if(modo==="Adu"){
        await p.fill("#idade","41");
        ok(await p.inputValue("#anosCaso")==="41"&&await p.inputValue("#perfil")==="adu","idade sem peso deve definir o atendimento adulto");
      }else if(modo==="Ficha"){
        await p.fill("#peso","74,5");await p.fill("#idade","42");
        ok(/74,5 kg.*42 anos/.test(await p.textContent("#casoAtual")),"peso e idade no resumo");
        await p.click("#casoAtual");await p.fill("#anosCaso","43");
        ok(await p.inputValue("#idade")==="43","correção na faixa do atendimento");
      }else{
        ok(await p.inputValue("#perfil")==="adu"&&await p.inputValue("#idade")==="43","mudar a aba trocou o perfil");
        await novo(p,"Ped");
        ok(await p.inputValue("#idade")===""&&await p.inputValue("#peso")===""&&await p.inputValue("#perfil")==="ped","dados residuais ou perfil diferente do escolhido");
      }
    }
    await p.click("#modoEsc");ok(!await p.isVisible("#idade")&&!await p.isVisible("#peso"),"não confundir as entradas próprias das escalas");
  });
}
for(const largura of [390,1366]){
  caso("dados","ciclobenzaprina no cartão",largura,async p=>{
    await p.click("#modoAdu");await procurar(p,"Ciclobenzaprina");
    const rx=acao(p,"+ Receita"),ps=acao(p,"+ Conduta");
    ok(await rx.isDisabled()&&await ps.isDisabled(),"não pressupor faixa etária");
    const atalho=p.locator('#det [aria-controls="idade"]');
    ok(await atalho.count()===1&&await atalho.isVisible(),"falta o acesso direto à idade");
    ok(/60 anos.*aplicativo/i.test(await p.innerText("#det .pedirDado")),"explicitar que o corte pertence ao aplicativo");
    await atalho.click();
    ok(await p.evaluate(()=>document.activeElement===$("idade")&&!$("perfilCaso").open),"atalho deve focar a idade diretamente");
    await p.keyboard.type("39");
    ok(await p.inputValue("#busca")==="Ciclobenzaprina"&&await p.inputValue("#peso")==="","atalho apagou a busca ou exigiu peso");
    ok(await rx.isEnabled()&&await ps.isEnabled()&&!await p.locator('#det [aria-label="Opção da receita"]').count(),"escolha redundante do único esquema");
    ok(/10 mg de 12\/12 h por até 7 dias[\s\S]*contraindicaç[õo]es[\s\S]*sedativos/i.test(await p.textContent("#det .acoes2")),"esquema e cautelas antes de incluir");
    for(const [v,libera] of [["17",false],["18",true],["59",true],["60",false],["120",false],["4a",false],["",false],["39",true]]){
      await p.fill("#idade",v);
      ok(await rx.isEnabled()===libera&&await ps.isEnabled()===libera,"idade "+v);
    }
    await p.selectOption("#idadeUn","m");ok(await rx.isDisabled()&&await ps.isDisabled(),"meses interpretados como anos");
    await p.selectOption("#idadeUn","a");await rx.click();
    ok(/ciclobenzaprina.+\n.+10 mg/i.test(await p.inputValue("#rxTexto")),"esquema escolhido no clique");
    await p.fill("#idade","60");
    ok(await p.isDisabled("#copiarRx")&&!/Tomar/.test(await p.inputValue("#rxTexto")),"troca de faixa após incluir");
  });
  caso("dados","busca dentro da Ficha",largura,async p=>{
    await p.click("#modoFicha");await p.fill("#f-busca-med","ciclobenzaprina");
    ok(await p.isVisible("#f-res .irPerfil")&&!await p.locator("#f-res button").count(),"Ficha sem perfil");
    await p.click("#f-res .irPerfil");await p.selectOption("#perfil","adu");await p.click("#casoAtual");
    const atalho=p.locator('#f-res [aria-controls="idade"]').first();
    ok(await atalho.isVisible(),"idade na Ficha sem abrir outro cartão");
    ok(await atalho.getAttribute("href")==="#idade"&&!await p.locator("#f-res button").count(),"a navegação até a idade deve ser distinta da inclusão da conduta");
    if(largura===1366)await atalho.press("Enter");else await atalho.click();
    ok(await p.evaluate(()=>document.activeElement===$("idade")&&modoApp==="ficha"),"foco deve permanecer na Ficha");
    await p.keyboard.type("42");
    const linha=p.locator("#f-res button").filter({hasText:/CICLOBENZAPRINA 10 MG/}).first();
    ok(await linha.isVisible()&&await p.inputValue("#f-busca-med")==="ciclobenzaprina","resultado não voltou após digitar a idade");
    await linha.click();ok(/CICLOBENZAPRINA/i.test(await p.inputValue("#rxTexto")),"conduta não incluída");
    await p.fill("#f-busca-med","noradrenalina");
    const peso=p.locator('#f-res [aria-controls="peso"]').first();
    ok(await peso.isVisible(),"falta acesso ao peso na Ficha");
    await peso.click();ok(await p.evaluate(()=>document.activeElement===$("peso")),"foco no peso");
    await p.keyboard.type("70");ok(await p.inputValue("#f-busca-med")==="noradrenalina"&&await p.inputValue("#idade")==="42","perda de contexto na Ficha");
  });
}

caso("dados","corrigir o dado inválido sem sair da Ficha",390,async p=>{
  await p.click("#modoAdu");await p.fill("#idade","42");
  await p.click("#modoFicha");await p.fill("#f-busca-med","ciclobenzaprina");
  for(const [id,v] of [["peso","x"],["peso","29"],["peso","301"],["idade","4a"],["idade","120"]]){
    await p.fill("#"+id,v);
    const alvo=p.locator('#f-res [aria-controls="'+id+'"]');
    ok(await alvo.count()===1&&await alvo.isVisible(),"não ofereceu corrigir "+id+" "+v);
    ok(!await p.locator("#f-res button").count(),"permitiu conduta com dado inválido");
    await alvo.click();
    ok(await p.evaluate(id=>document.activeElement===$(id)&&modoApp==="ficha"&&perfilAtivo==="adu"&&$("f-busca-med").value==="ciclobenzaprina",id),"desvio da Ficha com "+id+" "+v);
    await p.keyboard.type(id==="peso"?"70":"42");
    ok(/CICLOBENZAPRINA 10 MG/i.test(await p.innerText("#f-res")),"não voltou à conduta após corrigir "+id);
  }
});
caso("dados","peso obrigatório também nas apresentações de dose fixa",390,async p=>{
  await p.click("#modoAdu");await p.fill("#idade","42");await p.click("#modoFicha");
  for(const busca of ["imipenem","teicoplanina","domperidona"]){
    await p.fill("#peso","");await p.fill("#f-busca-med",busca);
    const alvo=p.locator('#f-res [aria-controls="peso"]');
    ok(await alvo.count()===1&&await alvo.isVisible(),"sem atalho único de peso em "+busca);
    await alvo.click();
    ok(await p.evaluate(()=>document.activeElement===$("peso")&&modoApp==="ficha"),"abriu cartão em "+busca);
    await p.keyboard.type("70");
    ok(await p.inputValue("#f-busca-med")===busca&&!await alvo.count()&&await p.locator("#f-res button").count()>0,"resultado ausente depois de preencher o peso em "+busca);
  }
});

const textos=p=>p.locator("#rxTexto,#rxExtras textarea").evaluateAll(ts=>ts.map(t=>t.value));
const copias=p=>p.evaluate(()=>window.copias);
async function marcar(p,chaves,modo="adu"){
  await p.evaluate(({chaves,modo})=>{
    if(modoApp!==modo)trocarModo(modo);
    for(const d of [selecionados,opSel])for(const k of Object.keys(d))delete d[k];
    perfilAtivo=modo;$("idade").value=modo==="adu"?"42":"8";$("idadeUn").value="a";$("peso").value=modo==="adu"?"70":"28";
    for(const ch of chaves){const k=modo==="adu"?"A:"+ch:ch;selecionados[k]=true;opSel[k]=0;}
    render();
  },{chaves,modo});
}
async function painel(p){
  if(p.viewportSize().width<980&&!await p.isVisible("#rxTexto"))await p.click("#abaRx");
}
for(const largura of [320,390,1366]){
  caso("receita","analgesia da busca à cópia",largura,async p=>{
    await p.click("#modoAdu");
    for(const nome of ["Tramadol oral","Dipirona oral","Ibuprofeno"]){
      await procurar(p,nome);await acao(p,"+ Receita").click();
    }
    await painel(p);
    const ts=await textos(p);
    ok(ts.length===1,"três itens compatíveis terminaram em "+ts.length+" documentos");
    const t=ts[0];
    if(largura<980)ok(await p.locator("#rxTexto").evaluate(el=>el.clientHeight>innerHeight*0.42),"pouco espaço para revisar a receita unificada");
    ok(/3 itens/i.test(await p.innerText("#painelTitulo")),"não mostra quantos itens foram selecionados");
    ok(/^USO ORAL\n\n1\) Dipirona 1 g[\s\S]*\n\n2\) Ibuprofeno 600 mg[\s\S]*\n\n3\) Cloridrato de tramadol 50 mg/.test(t),"numeração ou apresentação");
    ok(t.match(/USO ORAL/g).length===1&&t.match(/^\d+\) /gm).length===3,"não repetir via ou itens");
    ok(/controle especial/i.test(await p.textContent("#rxTit0"))&&/2 vias/i.test(await p.innerText("#painel")),"sinalizar o documento no painel");
    ok(!/receita|notificaç|controle especial|2 vias/i.test(t),"avisos administrativos no corpo");
    await p.click("#copiarRx");
    ok((await copias(p))[0]===t,"cópia incompleta");
    const editado=t+"\n\nObservação fictícia para testar a edição.";
    await p.fill("#rxTexto",editado);await p.click("#copiarRx");
    ok((await copias(p))[1]===editado,"perdeu a edição");
    if(largura<980)await p.click("#fecharRx");
    await procurar(p,"Tramadol oral");await acao(p,"Na receita").click();
    await painel(p);
    ok(await p.isVisible("#verDiferencas")&&await p.isDisabled("#copiarRx")&&await p.inputValue("#rxTexto")===editado,"edição perdida ao retirar controle");
    await p.click("#aceitarGerado");
    ok(!/tramadol/i.test(await p.inputValue("#rxTexto"))&&!(await p.textContent("#rxTit0")),"não limpou o controle");
    await p.click("#desfazerGerado");ok(await p.inputValue("#rxTexto")===editado&&await p.isDisabled("#copiarRx"),"recuperar edição antiga");
  });
}
caso("receita","apresentação, vias e limites do controle",1366,async p=>{
  for(const [nomes,trecho] of [
    [["Tramadol oral|1","Dipirona oral|1"],/Dipirona 500 mg[\s\S]*tramadol 100 mg\/mL[\s\S]*20 gotas/],
    [["Sertralina","Dipirona oral|0"],/Dipirona[\s\S]*sertralina/i],
    [["Paracetamol + codeína","Ibuprofeno|1"],/Ibuprofeno 400 mg[\s\S]*codeína/],
    [["Amoxicilina|0","Dipirona oral|0"],/Dipirona[\s\S]*Amoxicilina/],
    [["Colagenase|0","Tramadol oral|0"],/tramadol[\s\S]*USO TÓPICO[\s\S]*2\) Colagenase/i]
  ]){
    await marcar(p,nomes);const ts=await textos(p);
    ok(ts.length===1&&trecho.test(ts[0]),"não reuniu "+nomes+" em um texto");
    ok(await p.isEnabled("#copiarRx"),"cópia não disponível "+nomes);
  }
  await marcar(p,["Dipirona oral|0","Sertralina","Amitriptilina|0","Quetiapina","Risperidona|0"]);
  const div=await textos(p);
  ok(div.length===2&&(div[0].match(/^\d+\) /gm)||[]).length===4&&div[1].match(/^\d+\) /gm)?.length===1,"o item comum não entra na contagem de controlados");
  ok((div.join(" ").match(/Dipirona/g)||[]).length===1&&/3|três/.test(await p.textContent("#rxPartes")),"comum duplicado ou falta o limite");
  await marcar(p,["Amoxicilina|1","Dipirona oral|0","Tramadol oral|0"]);
  const sep=await textos(p);
  ok(sep.length===2&&/Dipirona[\s\S]*Amoxicilina/.test(sep[0])&&!/tramadol/.test(sep[0])&&/tramadol/.test(sep[1])&&!/Dipirona/.test(sep[1]),"controle e antimicrobiano");
  ok(/antimicrobiano/i.test(await p.textContent("#rxPartes")),"motivo da separação");
  await marcar(p,["Diazepam oral","Dipirona oral|0"]);
  const b=await textos(p);
  ok(b.length===2&&/Dipirona/.test(b[0])&&/Diazepam/.test(b[1])&&/Notificação B/.test(await p.innerText("#painel")),"notificação individual");
  await marcar(p,["Tramadol oral|0","Clonazepam|0"]);
  ok(await p.isDisabled("#copiarRx")&&await p.isDisabled("#rxExtras button")&&/depressão respiratória/.test(await p.textContent("#rxInfo")),"interação entre documentos");
});
caso("receita","conferir todos os modelos com retenção em ambos os catálogos",1366,async p=>{
  const {total,erros,receitas}=await p.evaluate(()=>{
    const erros=[],total={A:0,P:0,T:0},receitas={A:0,P:0,T:0};
    // Listas independentes das etiquetas de controle no catálogo.
    const atm=/amoxicilina|cefalexina|cefuroxima|azitromicina|claritromicina|doxiciclina|ciprofloxacino|levofloxacino|norfloxacino|nitrofurantoína|fosfomicina|sulfametoxazol|metronidazol|clindamicina|ceftriaxona|penicilina|tobramicina|cloranfenicol|polimixina|mupirocina|ácido fusídico|sulfadiazina|gentamicina|tetraciclina|cefadroxila|linezolida|moxifloxacino|rifampicina|eritromicina|cefaclor/i;
    for(const [grupo,lista] of [["A",ADULTO],["P",MEDS],["T",TOPICOS]]){
      const adulto=grupo==="A",topico=grupo==="T";
      trocarModo(adulto?"adu":"ped");perfilAtivo=modoApp;
      const w=adulto?70:30,i=adulto?504:108;
      $("peso").value=String(w);$("idade").value=String(i/12);
      const controle=adulto?"A:Tramadol oral|0":"Carbamazepina";
      for(const m0 of lista)for(const [k] of (m0.aps||[m0]).entries()){
        const m=topico?null:efetivo(m0,k),nome=topico?m0[0]:m.rx?.nome;
        if(!nome)continue;
        const ctrl=topico?REGRAS_TOPICOS[nome]?.ctrl:m.rx.ctrl;
        const deveSeparar=atm.test(nome);
        receitas[grupo]++;
        if((ctrl==="atm")!==deveSeparar)erros.push([grupo,nome,ctrl]);
        if(!deveSeparar)continue;
        total[grupo]++;
        for(const id of Object.keys(selecionados))delete selecionados[id];
        selecionados[controle]=true;
        if(!adulto&&!topico)apSel[chave(m0)]=k;
        const id=topico?nome:adulto?chaveRx(m0,k):m0.nome;
        selecionados[id]=true;
        const partes=partesReceita(w,i);
        if(partes.length!==2||partes[0].id!=="comum"||partes[1].id!=="c1")erros.push([grupo,id,k,partes.map(r=>r.id)]);
      }
    }
    return {total,erros,receitas};
  });
  ok(!erros.length,"classificação da apresentação "+JSON.stringify(erros.slice(0,4)));
  ok(JSON.stringify(receitas)===JSON.stringify({A:306,P:156,T:13}),"cobertura de modelos "+JSON.stringify(receitas));
  ok(JSON.stringify(total)===JSON.stringify({A:43,P:48,T:2}),"antimicrobianos por grupo "+JSON.stringify(total));
});

const dois=["Amoxicilina|0","Dipirona oral|0","Tramadol oral|0"];
for(const largura of [320,390,1366]){
  caso("copia","conjunto para prontuário e cópia individual",largura,async p=>{
    await marcar(p,dois);await painel(p);
    const botao=p.locator("#copiarConjunto");
    ok(await botao.isVisible()&&await botao.isEnabled(),"falta cópia do conjunto");
    const partes=await textos(p);
    for(const [i,t] of partes.entries()){
      const campo=i?"#rxExtras textarea":"#rxTexto";
      await p.fill(campo,t+"\nTeste manual "+(i+1));
    }
    await botao.click();
    const [t]=await copias(p), [a,b]=await textos(p);
    ok(/PRONTUÁRIO/i.test(t)&&/DISTINTOS|SEPARADOS/i.test(t)&&/antimicrobiano/i.test(t)&&/controle especial/i.test(t),"identificação do resumo");
    ok(t.includes(a)&&t.includes(b)&&t.match(/Teste manual/g)?.length===2,"resumo diverge das edições");
    ok(/Copiado/.test(await botao.innerText()),"não confirmou cópia atual");
    await p.click("#rxExtras .btn");
    ok((await copias(p))[1]===b,"a cópia individual passou a levar cabeçalhos");
    await p.fill("#rxTexto","");
    ok(await botao.isDisabled()&&!/Copiado/.test(await botao.innerText()),"resumo parcial ou confirmação expirada");
    await p.fill("#rxTexto",a);ok(await botao.isEnabled(),"restauração de item");
    if(largura<980)await p.click("#fecharRx");
    await p.fill("#idade","45");await painel(p);
    ok(await botao.isDisabled()&&await p.isDisabled("#copiarRx")&&await p.isDisabled("#rxExtras .btn"),"revisão desatualizada");
    await p.click("#aceitarGerado");
    ok(await botao.isEnabled()&&!(await textos(p)).join("").includes("Teste manual"),"nada de edições antigas no resumo novo");
    if(largura<980)await p.click("#fecharRx");
    await p.click("#modoFicha");
    ok(!await botao.isVisible(),"prontuário recebeu botão extra");
    await novo(p);
    ok(!await botao.isVisible()&&!(await textos(p)).join("").trim(),"Novo deixou texto");
  });
}
caso("copia","bloqueios, manual e Novo",1366,async p=>{
  const btn=p.locator("#copiarConjunto");
  await marcar(p,["Tramadol oral|0","Clonazepam|0"]);
  ok(await btn.count()===1&&await btn.isDisabled(),"interação deve impedir cópia conjunta");
  await marcar(p,["Diazepam oral","Dipirona oral|0"]);
  await btn.click();
  ok(/notificação b/i.test((await copias(p))[0]),"notificação B sem identificação");
  await p.evaluate(()=>navigator.clipboard.writeText=async()=>{throw new Error("recusado");});
  await btn.click();
  const r=p.locator("#conjuntoManual");
  ok(await r.isVisible()&&/manualmente/.test(await btn.textContent()),"falha de permissão sem recuperação");
  ok(await r.evaluate(t=>t.readOnly&&t.selectionStart===0&&t.selectionEnd===t.value.length)&&await r.inputValue()===(await copias(p))[0],"texto manual incorreto ou não selecionado");
  await p.fill("#rxExtras textarea","Teste editado");
  ok(!await r.count(),"sobrou cópia obsoleta");
  await btn.click();ok((await r.inputValue()).includes("Teste editado"),"seleção manual anterior à edição");
  await novo(p);
  ok(!await r.count()&&!await btn.isVisible()&&!JSON.stringify(await p.evaluate(()=>[localStorage,sessionStorage,history.state])).includes("Teste editado"),"Novo preservou dados do caso");
});
caso("copia","resposta lenta ao copiar",1366,async p=>{
  await marcar(p,dois);
  const btn=p.locator("#copiarConjunto");
  ok(await btn.isVisible(),"sem cópia");
  for(const troca of [false,true]){
    await p.evaluate(()=>navigator.clipboard.writeText=()=>new Promise((resolve,reject)=>{window.fim={resolve,reject};}));
    await btn.click();
    if(troca)await novo(p);
    else await p.fill("#rxTexto",(await p.inputValue("#rxTexto"))+"\nEdição durante a cópia.");
    await p.evaluate(falha=>falha?window.fim.reject():window.fim.resolve(),troca);
    ok(!await p.locator("#conjuntoManual").count()&&!/Copiado|manualmente/.test(await btn.textContent()),"confirmação ou seleção atrasada");
  }
});

caso("copia","dois toques e permissão recusada",1366,async p=>{
  await marcar(p,dois);
  await p.evaluate(()=>{
    window.pendentes=[];
    navigator.clipboard.writeText=()=>new Promise((resolve,reject)=>pendentes.push({resolve,reject}));
    $("copiarConjunto").click();$("copiarConjunto").click();
    pendentes[1].reject();pendentes[0].reject();
  });
  ok(await p.locator("#conjuntoManual").count()===1,"duplicou a seleção manual no duplo clique");
  await p.click("#rxExtras button");
  ok(!await p.locator("#conjuntoManual").count(),"sobrou o resumo ao selecionar outra parte");
  await p.evaluate(()=>pendentes[2].reject());
  ok(await p.evaluate(()=>document.activeElement===document.querySelector("#rxExtras textarea")),"perdeu a seleção da última parte");
  await p.evaluate(()=>{$("copiarConjunto").click();$("copiarConjunto").click();pendentes[4].resolve();pendentes[3].reject();});
  ok(!await p.locator("#conjuntoManual").count()&&/Copiado/.test(await p.innerText("#copiarConjunto")),"falha antiga sobrepôs o sucesso");
});
caso("copia","uma resposta antiga não sobrescreve a última parte copiada",1366,async p=>{
  await marcar(p,dois);
  await p.evaluate(()=>{
    window.pendentes=[];
    navigator.clipboard.writeText=()=>new Promise((resolve,reject)=>pendentes.push({resolve,reject}));
    document.execCommand=()=>{copias.push(document.activeElement.value);return true;};
    $("copiarConjunto").click();document.querySelector("#rxExtras button").click();
    pendentes[1].reject();pendentes[0].reject();
  });
  const salvas=await copias(p);
  ok(salvas.length===1&&salvas[0]===(await textos(p))[1],"o resumo sobrescreveu a parte escolhida");
  ok(/Copiado/i.test(await p.innerText("#rxExtras button"))&&!/Copiado/.test(await p.innerText("#copiarConjunto")),"confirmação na parte errada");
  await p.evaluate(()=>{$("copiarConjunto").click();pendentes[2].resolve();});
  ok(!/Copiado/i.test(await p.innerText("#rxExtras button"))&&/Copiado/.test(await p.innerText("#copiarConjunto")),"confirmações simultâneas");
});

rodar().catch(e=>{console.error(e.message);process.exitCode=1;});
