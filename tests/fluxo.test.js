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
async function novo(p){
  p.once("dialog",d=>d.accept());
  await p.locator("#novoPac:visible,#novoM:visible").click();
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
        await novo(p);
        ok(await p.inputValue("#idade")===""&&await p.inputValue("#peso")===""&&await p.inputValue("#perfil")==="","dados residuais");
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
    await atalho.click();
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

rodar().catch(e=>{console.error(e.message);process.exitCode=1;});
