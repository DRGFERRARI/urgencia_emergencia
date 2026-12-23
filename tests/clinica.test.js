/* Conferência documental, equivalência de unidades e barreiras do receituário.
   Usar somente casos sintéticos. Os casos numéricos são calculados de forma
   independente do aplicativo. Não substituem revisão clínica nem análise do produto disponível.
   node tests/clinica.test.js [grupo] | WEBKIT=1 | URL_TESTE=https://... */
const {chromium, webkit} = require("playwright");
const {pathToFileURL} = require("node:url");
const {resolve} = require("node:path");
const pagina = process.env.URL_TESTE || pathToFileURL(resolve(__dirname,"../index.html")).href;
const casos = [];
const grupo = (titulo,teste)=>casos.push({titulo,teste});

function utilitarios() {
  window.resultadoClinico={n:0, erros:[], totais:{}};
  window.verificar=(cond,chave,dado)=>{
    const r=resultadoClinico;
    r.n++;
    if(!cond && r.erros.length<12) r.erros.push([chave,dado]);
  };
  window.casoClinico=(modo,peso,meses)=>{
    limparPaciente(); trocarModo(modo); selecionarPerfil(modo);
    $("peso").value=peso??""; $("idadeUn").value="m"; $("idade").value=meses??"";
    render();
  };
  window.apresentacao=(codigo,k=0)=>{
    const m0=(codigo[0]==="A"?ADULTO:MEDS)[Number(codigo.slice(1))-1];
    apSel[chave(m0)]=k;
    return efetivo(m0,k);
  };
  window.numeroBR=t=>Number(t.replace(/\./g,"").replace(",","."));
}
async function executar() {
  const b=await (process.env.WEBKIT?webkit:chromium).launch();
  let n=0, falhas=0;
  try {
    for(const {titulo,teste} of casos.filter(c=>!process.argv[2]||process.argv[2].split(",").includes(c.titulo))) {
      const p=await b.newPage({viewport:{width:1366,height:900}}), erros=[];
      p.on("pageerror",e=>erros.push(e.message));
      try {
        await p.addInitScript(utilitarios);
        await p.goto(pagina);
        await p.waitForFunction(()=>typeof referenciaDados==="function",null,{timeout:10000});
        await p.evaluate(teste);
        const r=await p.evaluate(()=>resultadoClinico);
        n+=r.n;
        console.log(titulo,r.n,r.totais);
        if(!r.n||r.erros.length||erros.length){
          console.error(titulo,JSON.stringify({erros,dados:r.erros}).slice(0,2600)); falhas++;
        }
      } catch(e){console.error(titulo,String(e.stack).slice(0,800));falhas++;}
      finally{await p.close();}
    }
  }finally{await b.close();}
  if(falhas||!n){console.error("FALHOU",falhas,"grupos",n,"verificações");process.exitCode=1;}
  else console.log("OK",n,"verificações clínicas de software");
}

grupo("catalogo",()=>{
  const codigos=new Set(), fontes=new Set();
  let aps=0, refs=0, semSaida=0, confirmacao=0;
  verificar(ADULTO.length===358 && MEDS.length===152 && Object.keys(REVISAO_DA_DOSE).length===510,"quantidade de cartões");
  for(const [letra,lista,modo,w,i] of [["P",MEDS,"ped",20,72],["A",ADULTO,"adu",70,480]]) {
    casoClinico(modo,w,i);
    lista.forEach((m0,j)=>{
      const codigo=letra+String(j+1).padStart(3,"0"), id=chave(m0);
      const [c,nota,links]=REVISAO_DA_DOSE[id]||[];
      verificar(c===codigo&&nota?.length>15&&!codigos.has(c),codigo+" identificação",nota);
      codigos.add(c);
      const urls=links.map(k=>FONTES_CLINICAS[k][1]);
      const docs=new Set(urls.map(url=>url.split("#")[0]));
      verificar(docs.size>=2 && urls.every(u=>new URL(u).protocol==="https:"),codigo+" referências",urls);
      docs.forEach(x=>fontes.add(x));
      (m0.aps||[m0]).forEach((_,k)=>{
        const m=apresentacao(codigo,k), ch=chaveRx(m0,k), nome=codigo+"/"+k;
        const card=cartao(m0,w,i,true), entrada=card.querySelector(".referenciaDados");
        aps++;
        verificar(m.nome===m0.nome&&!!m.via&&!!m.fonte&&!/\b(undefined|NaN|Infinity)\b/.test(card.textContent),nome+" campos",m.nome);
        verificar(entrada?.dataset.codigo===codigo&&entrada.textContent.includes(nota)&&
          urls.every(url=>[...entrada.querySelectorAll("a")].some(a=>a.getAttribute("href")===url&&a.rel.includes("noopener"))),nome+" fontes visíveis",id);
        if(m.somenteReferencia || m.nvDose || m.cargaPendente) {
          const ls=letra==="A"?linhasPS(m,w,k):linhasPSped(m,w,i);
          verificar(!ls.length&&![...card.querySelectorAll("button:enabled")].some(b=>/^\+ (Receita|Conduta)$/.test(b.textContent)),nome+" sem automatismo",ls);
          semSaida++;
        }
        if(m.escolhaRx && m.rx?.nome) {
          const op=letra==="P"?m.rx.alvos:m.rx.opc;
          const s=card.querySelector('select[aria-label="Dose na receita"],select[aria-label="Opção da receita"]');
          verificar(op?.length>0 && s?.value==="-1" && !!motivoReceita(m,letra==="P",w,i,ch),nome+" exige escolha",m.nome);
          confirmacao++;
        }
        if(m.somenteReferencia)refs++;
      });
    });
  }
  verificar(TOPICOS.length===13&&TOPICOS.every(t=>FONTES_TOPICOS[t[0]]?.every(k=>!!FONTES_CLINICAS[k])),"fontes dos atalhos");
  verificar(aps===732&&codigos.size===510&&refs===16&&confirmacao>180,"cobertura",[aps,codigos.size,refs,confirmacao]);
  resultadoClinico.totais={cartoes:codigos.size,aps,urls:fontes.size,semSaida,confirmacao};
});
grupo("transicao",()=>{
  for(const [codigo,kgFinal,primeiroAcima,mesFinal,ap] of [
    ["P023",49.99,50,155,0],["P023",49.99,50,155,2],
    ["P026",39.99,40,null,0],["P031",40,40.01,null,0],["P031",40,40.01,null,1],
    ["P033",49.99,50,155,0],["P035",50,50.01,155,0],["P037",40,40.01,155,0]
  ]){
    for(const [w,i,ativo] of [[kgFinal,90,true],[primeiroAcima,90,false],...(mesFinal?[[32,mesFinal+.9,true],[32,mesFinal+1,false]]:[])]){
      casoClinico("ped",w,i);
      const m=apresentacao(codigo,ap),n=codigo+" ap"+ap+" "+w+" kg "+i+" m",linhas=linhasPSped(m,w,i),ls=calcular(m,w,i).linhas;
      verificar(!!linhas.length===ativo,n+" linhas",linhas);
      if(!ativo){
        const c=cartao(MEDS[+codigo.slice(1)-1],w,i,true);
        verificar(/adulto/.test(JSON.stringify(ls))&&/adulto/.test(c.textContent)&&
          !c.querySelector(".confirmarIM")&&![...c.querySelectorAll("button:enabled")].some(b=>/^\+ (Conduta|Receita)/.test(b.textContent)),n+" bloqueio no cartão",ls);
        if(m.rx?.nome)verificar(!/Aplicar \d/.test(itemReceita(m,w,i).texto),n+" bloqueio na receita");
      }
    }
  }
  casoClinico("ped",45,150);
  verificar(!linhasPSped(apresentacao("P036"),49.9,156).length&&/2\.000 MG/.test(linhasPSped(apresentacao("P036"),50,156)[0]),"meropenem meningite no adolescente");
  const us=apresentacao("P038");
  verificar(linhasPSped(us,39.9,120).length===2&&linhasPSped(us,40,120).length===1&&linhasPSped(us,10,11).length===1&&
    !regra(us,120,40).includes("300")&&regra(us,120,39).includes("300"),"Unasyn e transição da bula americana");
  for(const [cod,k,mes] of [["P071",0,144],["P072",0,144],["P077",0,72],["P077",2,180],["P078",0,156]]) {
    const m=apresentacao(cod,k);alvoSel[m.nome]=0;
    verificar(!itemReceita(m,20,mes-.1).texto.startsWith("[")&&itemReceita(m,20,mes).texto.startsWith("["),cod+" meses completos "+mes);
  }
  const m=apresentacao("P071");
  for(const w of [10,15,20,24.99,25,25.1,40,50,50.01,51,99,150]){
    verificar((w>50)===itemReceita(m,w,80).texto.startsWith("[")&&(w>50)===!linhasPSped(m,w,80).length,"cetoprofeno limite por tomada "+w);
    verificar(!!motivoReceita(m,true,w,84,m.nome)===(w<25),"cetoprofeno dose fixa "+w);
  }
});
grupo("im",()=>{
  casoClinico("ped",20,72);
  const amostras=[[3.5,1],[4.5,2],[5,3],[5.5,4],[6,5],[7,6],[8,8],[9,9],[10,12],[11,18],[12,24],[14,36],[16,48],[18,60],[20,72],[22,84],[25,96],[30,108],[32,108],[36,120],[40,132],[45,144],[50,156],[55,168],[60,180],[70,192],[80,204],[3,1],[4.99,2],[6.01,4],[7.49,6],[8.6,6],[10.1,18],[12.7,23],[13.9,33],[16.5,36],[19.95,59],[22.3,65],[33.3,92],[41.9,145],[49.9,165],[80.1,211]];
  let retiradas=0, mantidas=0, outras=0;
  const ids=["P002","P027","P039","P052","P058","P060","P082"];
  verificar(MEDS.filter(m=>m.triagemIM).length===ids.length,"grupos de triagem");
  for(const id of ids) {
    const base=MEDS[+id.slice(1)-1];
    for(let k=0;k<(base.aps?.length||1);k++){
      const m=apresentacao(id,k);
      for(const [w,i] of amostras){
        const ls=linhasPSped(m,w,i), controle=linhasPSped({...m,triagemIM:false},w,i);
        const aceitas=controle.filter(l=>{
          if(!/ IM,/.test(l)){outras++;return true;}
          const v=l.match(/\(([\d.,]+) ML /);
          if(!v){verificar(false,id+" volume IM",l);return false;}
          const max=i<=35?1:i<=143?1.5:2;
          if(numeroBR(v[1])>max){retiradas++;return false;}
          mantidas++;return true;
        });
        verificar(JSON.stringify(ls)===JSON.stringify(aceitas),id+"/"+k+" "+w+" kg "+i+" meses",[ls,aceitas]);
      }
    }
  }
  for (const [id,k,peso,idade,nIM] of [
    ["P027",0,8,35,1],["P027",0,8.1,35,0],["P027",0,12,36,1],["P027",0,12.1,36,0],
    ["P027",0,16,143,0],["P027",0,16,144,1],["P027",2,40,108,0],["P039",1,40,108,0]
  ]) {
    const ls=linhasPSped(apresentacao(id,k),peso,idade);
    verificar(ls.some(l=>/ IV,/.test(l))&&ls.filter(l=>/ IM,/.test(l)).length===nIM,id+" limiar "+peso+" kg "+idade+" meses",ls);
  }
  const [a,b]=linhasPSped(apresentacao("P027",2),40,108);
  verificar(/200 MG \(20 ML .*10 MG\/ML\) IV,.*40 ML FINAIS.*60 MIN/.test(a)&&/240 MG \(24 ML .*10 MG\/ML\) IV,.*48 ML FINAIS.*60 MIN/.test(b),"gentamicina 10 mg/mL",[a,b]);
  const l=linhasPSped(apresentacao("P039",1),40,108);
  verificar(l.length===1&&/300 MG \(6 ML .*50 MG\/ML\) IV,.*3 AMPOLAS DE 100 MG.*60 ML FINAIS.*60 MIN/.test(l[0]),"amicacina 50 mg/mL",l);
  for (const k of [0,1]) {
    const m=apresentacao("P023",k);
    selecionados[m.nome]=true;
    verificar(!gerarReceita(14,36)&&!itemReceita(m,14,36).titulo&&/^\[sem receita/.test(itemReceita(m,14,36).texto),"nenhum texto IM para frasco IV",k);
    delete selecionados[m.nome];
  }
  for(const [id,k,w,esperado] of [
    ["P022",0,27,/600\.000 UI \(2 mL/], ["P022",0,27.01,/1\.200\.000 UI \(4 mL/],
    ["P023",2,14,/700 mg \(≈ 2,46 mL a 285 mg\/mL.*2,9 mL de lidocaína 1%, nunca IV/],
    ["P023",2,20,/1\.000 mg \(frasco IM inteiro, adicionar 3,5 mL de lidocaína 1%, nunca IV/],
    ["P023",3,9,/450 mg \(≈ 1,8 mL a 250 mg\/mL.*1,7 mL de lidocaína 1%, nunca IV/],
    ["P023",3,10,/500 mg \(frasco IM inteiro, adicionar 2 mL de lidocaína 1%, nunca IV/]
  ]){
    casoClinico("ped",w,72);
    const m=apresentacao(id,k);
    const im=confirmarIM(m,w,72);
    selecionados[m.nome]=true;
    verificar(!!im&&/confirme o preparo IM/i.test(gerarReceita(w,72))&&!esperado.test(gerarReceita(w,72)),id+" trava inicial "+w,gerarReceita(w,72));
    medidasConfirmadas[m.nome]=im.id;
    verificar(esperado.test(gerarReceita(w,72)),id+" após conferência "+w,gerarReceita(w,72));
    verificar(/confirme o preparo IM/i.test(gerarReceita(w-0.1,72))&&/confirme o preparo IM/i.test(gerarReceita(w,73)),id+" trava com novo peso ou idade "+w);
  }
  verificar(outras>0&&mantidas>0&&retiradas===404,"via IM");
  resultadoClinico.totais={mantidas,retiradas,outras};
});
executar();
