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
executar().catch(e=>{console.error(e.message);process.exitCode=1;});
