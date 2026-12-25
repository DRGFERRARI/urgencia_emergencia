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
  let aps=0, refs=0, semSaida=0, confirmacao=0, esquemaUnico=0;
  verificar(ADULTO.length===359 && MEDS.length===152 && Object.keys(REVISAO_DA_DOSE).length===511,"quantidade de cartões");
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
        const referenciaAdulto=letra==="A"&&!m.rx?.nome&&!m.inf?.ps&&!m.ps?.length&&!m.enox&&!m.regCorrecao;
        const relevantes=[m.apres,m.via,m.freq,m.obs,m.rx?.nome,m.inf?.un,m.inf?.prep,m.un,...(m.fx||[]).flat()];
        const automaticas=letra==="A"?linhasPS(m,w,k):linhasPSped(m,w,i);
        verificar(![...relevantes,...automaticas].some(s=>/\bUI?\b/.test(s)),nome+" unidade por extenso",m.nome);
        if(m.somenteReferencia || m.nvDose || m.cargaPendente||referenciaAdulto) {
          const ls=letra==="A"?linhasPS(m,w,k):linhasPSped(m,w,i);
          verificar(!ls.length&&![...card.querySelectorAll("button:enabled")].some(b=>/^\+ (Receita|Conduta)$/.test(b.textContent)),nome+" sem automatismo",ls);
          semSaida++;
        }
        if(m.somenteReferencia)verificar(!card.querySelector(".acoes2 select"),nome+" sem seletores de receita para consulta");
        if(!m.somenteReferencia && m.escolhaRx && m.rx?.nome) {
          const op=letra==="P"?m.rx.alvos:m.rx.opc;
          const pendente=!!motivoReceita(m,letra==="P",w,i,ch);
          if(letra==="P"){
            const campos=[...card.querySelectorAll(".receitaPed .conferirRx,.receitaPed .opcoesRx input")];
            verificar(op?.length>0&&campos.length===op.length&&campos.every(x=>!x.checked)&&pendente&&
              card.querySelector(".receitaPed button.acao")?.disabled&&card.querySelector(".receitaPed")?.textContent.includes(m.escolhaRx),
              nome+" exige escolha",m.nome);
          }else{
            const b=card.querySelector(".receitaAdulto"),v=b?.querySelectorAll("input");
            const direta=["A128","A193","A308","A341"].includes(codigo)&&op.length===1;
            verificar(op?.length>0&&pendente&&b?.textContent.includes(m.escolhaRx)&&
              v?.length===(direta?0:op.length)&&![...v].some(x=>x.checked)&&
              b.querySelector("button").disabled!==direta,nome+" conferência antes de prescrever",m.nome);
          }
          confirmacao++;
        }
        if(m.avisoAntesRx||codigo==="A112"){
          const aviso=card.querySelector("#avisoAntesRx");
          verificar(codigo==="A112" && !m.escolhaRx && m.rx.opc.length===1 &&
            aviso?.textContent.includes(m.rx.opc[0][0]) && /contraindicações.*sedativos/.test(aviso.textContent) &&
            m.checarIdade && m.idosoManual && !motivoReceita(m,false,w,i,ch) &&
            [null,215,720].every(a=>!!motivoReceita(m,false,w,a,ch)),nome+" esquema único com restrições",m.nome);
          esquemaUnico++;
        }
        if(m.somenteReferencia)refs++;
      });
    });
  }
  verificar(TOPICOS.every(t=>!/\bUI?\b/.test(t.join(" "))),"unidades por extenso nos atalhos");
  verificar(TOPICOS.length===13&&TOPICOS.every(t=>FONTES_TOPICOS[t[0]]?.every(k=>!!FONTES_CLINICAS[k])),"fontes dos atalhos");
  verificar(aps===736&&codigos.size===511&&refs===20&&semSaida===34&&confirmacao===196&&esquemaUnico===1,"cobertura",[aps,codigos.size,refs,confirmacao,esquemaUnico]);
  resultadoClinico.totais={cartoes:codigos.size,aps,urls:fontes.size,semSaida,confirmacao,esquemaUnico};
});
grupo("pendencias25",()=>{
  for(const [cod,estado,provas] of [
    ["A043","delimitado",["3.009","101510116","250.000","reperfusão"]],
    ["P071","pendente",["1142433269","0800847245","1372092251","1374877255","0630839263","12 a 17"]],
    ["P125","corrigido",["3.421","3.416","1003301310076","125 mL"]],
    ["A133",null,["3.421","3.416","1003301310076","125 mL"]]
  ]){
    const m=apresentacao(cod),r=referenciaDados(m,chave(m));
    verificar(r.textContent.includes("25/12/2026")&&provas.every(t=>r.textContent.includes(t)),cod+" evidência e data");
    if(estado)verificar(CONFERENCIA_CLINICA[cod][0]===estado,cod+" desfecho");
  }
  casoClinico("adu",70,500);
  const adulto=apresentacao("A133");
  for(const [,texto] of adulto.rx.opc){
    verificar(/1 envelope de 14 g em 125 mL/.test(texto)&&/outros medicamentos/.test(texto)&&!/meio copo|8 envelopes|62[.,]5/.test(texto),"A133 preparo inequívoco",texto);
  }
  const st=apresentacao("A043");
  verificar(st.somenteReferencia&&!st.fx&&!temPS(st)&&!st.rx&&!st.inf&&
    /registro.*cancelado/i.test(st.somenteReferencia)&&/reperfusão/i.test(st.somenteReferencia),"A043 decisão de referência");
  for(const termo of ["Streptase","Ductoquinase","estreptoquinase","estreptoquinase 250.000 UI"]){
    const a=buscaAdultoNaFicha(termo);
    verificar(a.length===1&&a[0].nome===st.nome&&!buscarPS(termo,70,a).length,termo+" sem ordem automática");
  }
  casoClinico("ped",37,145);
  const c=apresentacao("P071");
  for(const i of [144,...Array.from({length:71},(_,k)=>145+k),215.99]){
    for(const w of [null,15,25,48,50,70,150]){
      const t=calcular(c,w,i).linhas.flat().join(" ");
      verificar(/12 a 17 anos/.test(t)&&!/(\d+ gotas|\d+ mg\b)/.test(t)&&!linhasPSped(c,w,i).length&&
        /12 a 17 anos/.test(motivoReceita(c,true,w,i,c.nome))&&itemReceita(c,w,i).texto.startsWith("["),"P071 sem extrapolação",[w,i]);
    }
  }
  for(const w of [22,24.88,24.9,24.99,25,25.01]){
    const pend=medidaFracionada(c,w,84);
    verificar(w>=25?!pend:!!pend&&!/\bou 1 mg\/kg\b/.test(pend.rotulo)&&/1 mg\/kg/.test(pend.rotulo),"P071 arredondamento do alerta",w);
  }
  for(const [w,i,g] of [[12,11.99,0],[12,12,12],[24.99,83.99,24],[24.99,84,25],[29,143.99,25],[29,144,0]]){
    const t=itemReceita(c,w,i).texto;
    verificar(g?t.startsWith("Dar "+g+" gotas")&&t.includes("água filtrada")&&t.includes("3 tomadas em 24 horas"):t.startsWith("["),"P071 transições",[w,i]);
  }
  verificar(!/12 a 17 anos/.test(restricaoPaciente(c,true,63,216)),"P071 fora da pediatria");
});

grupo("cad",()=>{
  let inicios=0,emCurso=0,bloqueadas=0;
  for(const peso of [3,4.9,5,5.1,10,14.2,20,40,60,99,130,150]){
    const meses=peso<10?8:peso<25?60:168;
    casoClinico("ped",peso,meses);
    const m=apresentacao("P113");
    verificar(linhasPSped(m,peso,meses).length===0,"CAD sem dados",peso);
    for(const [etapa,limite] of [["inicio",3.5],["curso",3.0]]){
      for(const [k,potassio] of [["",null],["grave",2.9],["baixo",3],["usual",3.5],["alto",5.6]]){
        for(const dose of ["","padrao","reduzida"]){
          for(const conf of [false,true]){
            Object.assign(cadPed,{quadro:"cad",etapa,k,dose,conf,paciente:idPacienteRenal()});
            const ls=linhasPSped(m,peso,meses);
            const pode=!!(potassio&&potassio>=limite&&dose&&conf);
            const msg=impedimento(m,true,peso,meses);
            const id=[peso,etapa,k,dose,conf];
            if(pode){
              if(etapa==="inicio")inicios++;else emCurso++;
              const a=ls[0]?.match(/EM BIC A ([\d,]+) ML\/H \(([\d,]+) UNIDADE\/KG\/H/);
              const u= dose==="padrao"?.1:.05;
              verificar(!msg&&ls.length===1&&a&&numeroBR(a[2])===u&&Math.abs(numeroBR(a[1])*(peso<5?.2:1)/(u*peso)-1)<0.00101&&
                ls[0].includes(etapa==="inicio"?"INÍCIO APÓS 1–2 H DE FLUIDOS E K ≥ 3,5 MMOL/L":"EM CURSO")&&ls[0].includes("SEM BÓLUS")&&ls[0].includes("PAUSAR SE K < 3,0 MMOL/L"),"CAD dose",[id,msg,ls]);
            }else{
              bloqueadas++;
              verificar(!ls.length&&!!msg,"CAD deve bloquear",[id,ls,msg]);
            }
          }
        }
      }
    }
  }
  resultadoClinico.totais={inicios,emCurso,bloqueadas};
});
grupo("mesmaDose",()=>{
  let n=0;
  for(const [modo,w,i,amostras] of [
    ["adu",70,480,[
      ["A029",0,"A101",0],["A029",0,"A031",1],["A031",1,"A113",0],["A129",1,"A116",1],["A101",1,"A129",0],
      ["A031",0,"A129",3],["A102",0,"A110",0],["A030",0,"A103",0],["A103",0,"A109",0],
      ["A032",0,"A119",0],["A033",0,"A120",2],["A034",0,"A121",0],["A060",0,"A172",1],
      ["A138",0,"A139",0],["A151",0,"A170",0],["A029",0,"A031",0,false],["A029",0,"A129",2,false],
      ["A029",0,"A032",0,false],["A101",0,"A102",0,false]
    ]],
    ["ped",16,48,[["P001",0,"P002",0],["P004",0,"P071",0],["P049",0,"P050",0],["P051",0,"P052",0],
      ["P006",0,"P008",0],["P062",0,"P063",0],["P001",0,"P049",0,false]]]
  ]){
    for(const [a,k,b,h,duplicado=true] of amostras){
      for(const inverter of [false,true]){
        casoClinico(modo,w,i);
        const selecionar=(codigo,ap)=>{
          const m=apresentacao(codigo,ap);
          const linha=(modo==="adu"?linhasPS(m,w,ap):linhasPSped(m,w,i))[0];
          if(!linha)return null;
          return origemPlano(m,modo,ap,linha);
        };
        const um=selecionar(a,k),dois=selecionar(b,h);
        if(!um||!dois){verificar(false,"linha ausente",[a,k,!!um,b,h,!!dois]);continue;}
        const [x,y]=inverter?[dois,um]:[um,dois];
        const p=addConduta(x.linha,x), q=addConduta(y.linha,y);
        const d=$("conflitoEsquema");
        verificar(p&&(duplicado?(!q&&!!d&&ficha.planos.length===1&&ficha.cd===x.linha):q&&!d&&ficha.planos.length===2),x.id+" e "+y.id,[p,q,!!d,ficha.cd]);
        d?.close();d?.remove();
        if(duplicado){
          ficha.planos.push(y);
          verificar(!!validarPlano(x)&&!!validarPlano(y),x.id+" e "+y.id+" recuperar plano");
        }
        n++;
      }
    }
  }
  resultadoClinico.totais={ordensTestadas:n};
});
grupo("reperfusao",()=>{
  const ps=(c,w)=>linhasPS(apresentacao(c),w,0);
  const medir=(l="")=>{
    const r=/^ALTEPLASE ([\d,]+) MG \(([\d,]+) ML A 1 MG\/ML\) EV/.exec(l);
    const h=/BIC A ([\d,]+) ML\/H/.exec(l);
    return r?[numeroBR(r[1]),numeroBR(r[2]),h?numeroBR(h[1]):null]:[];
  };
  const aprox=(x,y)=>Number.isFinite(x)&&Math.abs(x-y)<1e-7;
  casoClinico("adu",70,899);
  for(const c of ["A040","A041","A042","A047"])verificar(!ps(c,null).length,c,"sem peso");
  for(let gr=300;gr<=1200;gr++){
    const w=gr/10,iam=ps("A040",w),tep=ps("A041",w),avc=ps("A047",w);
    // Frações decimais com numerador inteiro. O saldo arredondado deve completar o total no AVC.
    const p=gr>=650?50:gr*3/40, q=gr>=650?35:gr/20;
    const te=gr>=650?100:gr*3/20, total=Math.min(900,Math.floor((gr*9+5)/10)), bolus=Math.min(90,Math.floor((gr*9+50)/100));
    for(const [nome,lista,doses,dur,limite] of [
      ["IAM",iam,[15,p,q],[0,0.5,1],100],["TEP",tep,[10,te-10],[0,2],100],["AVC",avc,[bolus/10,(total-bolus)/10],[0,1],90]
    ]){
      const med=lista.map(medir);
      const certo=lista.length===doses.length&&med.every(([d,v,h],j)=>aprox(d,doses[j])&&aprox(v,d)&&(j?aprox(h*dur[j],d)&&lista[j].includes("POR "+(dur[j]===2?"2 H":dur[j]*60+" MIN")):h===null&&lista[j].includes("BÓLUS")));
      verificar(certo&&med.reduce((s,r)=>s+r[0],0)<=limite+1e-7,"alteplase "+nome,[w,doses,med]);
    }
    const normal=ps("A042",w);
    verificar(normal.length===1&&normal[0].includes("INTEGRAL"),"TNK antes de 75",[w,normal]);
  }
  casoClinico("adu",70,900);
  for(let gr=300;gr<=1200;gr++) {
    const w=gr/10, tnk=ps("A042",w),dose=30+[600,700,800,900].filter(x=>x<=gr).length*5;
    for(let idx=0;idx<2;idx++){
      const l=tnk[idx]||"",m=/TENECTEPLASE ([\d,]+) MG \(([\d,]+) ML\) A 5 MG\/ML EV EM BÓLUS ÚNICO EM 5–10 S/.exec(l);
      verificar(tnk.length===2&&m&&numeroBR(m[1])===dose/(idx+1)&&numeroBR(m[2])*5===numeroBR(m[1])&&l.includes(idx?"MEIA DOSE":"INTEGRAL"),"TNK a partir de 75",[w,idx,l]);
    }
  }
  casoClinico("adu",75,null);
  verificar(!ps("A042",75).length,"TNK","sem idade");
});
grupo("criticos",()=>{
  casoClinico("adu",70,480);
  const ps=(c,k=0)=>linhasPS(apresentacao(c,k),70,k);
  verificar(!ps("A070").length&&/30 g de pó e 27 g de resina/.test(apresentacao("A070").apres),"resina","pó e ativo");
  const [ins]=ps("A063");
  verificar(/10 UNIDADES \(0,1 ML DE 100 UNIDADES\/ML\).*50% 50 ML \(25 G\).*5–15 MIN.*10% A 50 ML\/H POR 5 H.*6 H/.test(ins),"hipercalemia",ins);
  for(const [k,pct] of [[0,50],[1,10]]){
    const x=ps("A068",k);
    verificar(x.length===4,"magnésio",x.length);
    x.forEach((l,i)=>{
      const r=/MAGNÉSIO (\d+)% (\d+) ML \((\d+) G\)/.exec(l),g=[2,4,5,2][i];
      verificar(r&&+r[1]===pct&&+r[2]*pct/100===g&&+r[3]===g&&l.includes(["20 MIN","10 MIN","50 ML/H","10 MIN"][i]),"massa de magnésio e tempo",[k,i,l]);
    });
    const [vol,sf,vaz]=x[2].match(/(\d+) ML \(5 G\) \+ SF 0,9% (\d+) ML EV EM BIC A (\d+) ML\/H/).slice(1).map(Number);
    verificar(vol+sf===250&&5*vaz/(vol+sf)===1,"magnésio na bomba",[k,x[2]]);
  }
  const orais=apresentacao("A132").rx.opc;
  verificar(orais.length===2&&[15,30].every((n,j)=>orais[j][1].includes(n+" mL por via oral 1 vez ao dia")),"lactulose",orais);
  for(const c of ["P093","A051","P137","A271","P138","A268"]){
    const m=apresentacao(c);
    verificar(m.restricaoBula&&/gesta|gravidez/i.test(m.restricaoBula),"alerta de bula",c);
  }
});
grupo("duplicidade",()=>{
  casoClinico("adu",70,480);
  const chs=new Map([...ADULTO,...MEDS].map(m=>[chave(m),m]));
  let pares=0,excecoes=0;
  function testar(ch1,ch2,bloqueia,gera=false){
    selecionados[ch1]=true;
    verificar(!conflitoReceita(ch1),ch1+" isolado");
    selecionados[ch2]=true;
    const a=conflitoReceita(ch1), b=conflitoReceita(ch2);
    verificar(bloqueia?!!a&&!!b:!a&&!b,"dupla "+ch1+" e "+ch2,[a,b]);
    if(gera){
      opSel[ch1]=opSel[ch2]=0;
      const falhas=[],rx=partesReceita(70,480,falhas).map(r=>r.texto).join("\n");
      verificar(bloqueia?falhas.length===2&&!/Tomar |Dissolver /.test(rx):!falhas.length&&/21 dias/.test(rx)&&/22º dia/.test(rx),"saída "+ch1+" e "+ch2,[falhas,rx]);
      delete opSel[ch1];delete opSel[ch2];
    }
    delete selecionados[ch1];
    verificar(!conflitoReceita(ch2),ch2+" após retirada");
    delete selecionados[ch2];
  }
  for(const [a,b] of paresEvitarRx){
    verificar(chs.has(a)&&chs.has(b)&&a!==b,"par existente",[a,b]);
    const key=m=>m.aps&&ehChaveAdulto(chave(m))?chave(m)+"|"+m.aps.findIndex((_,j)=>efetivo(m,j).rx?.nome):chave(m);
    testar(key(chs.get(a)),key(chs.get(b)),true);
  }
  for (const [j,m] of ADULTO.entries()){
    const op=(m.aps||[]).map((_,i)=>efetivo(m,i).rx?.nome?chaveRx(m,i):"").filter(Boolean);
    for(let a=0;a<op.length;a++)for(let b=a+1;b<op.length;b++){
      // As fases da rivaroxabana e as loções de permetrina com indicações distintas podem coexistir.
      const excecao=[209,224].includes(j+1);
      if(excecao)excecoes++;else pares++;
      testar(op[a],op[b],!excecao,[60,119,138,139,150,151,172,224,268,269,272].includes(j+1));
    }
  }
  for(const [x,y] of [[60,172],[138,139]])testar(chaveRx(ADULTO[x-1],0),chaveRx(ADULTO[y-1],0),true,true);
  casoClinico("ped",18,72);
  for(const [x,y] of [[6,7],[6,8],[7,8],[15,16],[126,127]])testar(MEDS[x-1].nome,MEDS[y-1].nome,true);
  verificar(excecoes===2&&pares>80,"cobertura de duplas",[pares,excecoes]);
  resultadoClinico.totais={pares,excecoes,restricoes:paresEvitarRx.length};
});
grupo("enoxaparina",()=>{
  // Tabela do fabricante, comprimida por indicação e fase.
  // Matrizes por célula [dose por kg, intervalo em horas, teto da dose SC, bólus IV].
  const base=[1,12,Infinity,false], insuf=[1,24,Infinity,false], reduzida=[.75,12,Infinity,false];
  const tabelas={
    jovem:{ok:[[1,12,100,true],[1,12,100,false],base],ir:[[1,24,100,true],insuf,insuf]},
    idoso:{ok:[[.75,12,75,false],[.75,12,75,false],reduzida],ir:[[1,24,100,false],insuf,insuf]}
  };
  const cenarios=[['iam','inicio'],['iam','segunda'],['iam','depois'],['tev'],['sca'],['prof']];
  let bloqueios=0,feitas=0;
  for(const idade of [216,899,900,901,1140])for(const peso of [30,44.9,57,77.5,99.9,100,100.1,120,150,150.1]){
    casoClinico("adu",peso,idade);
    if(idade===1140){
      verificar(!linhasPS(apresentacao("A038"),peso).length,"entrada de mês com quatro dígitos");
      $("idadeUn").value="a";$("idade").value="95";render();
    }
    verificar(contextoPaciente().i===idade,"conversão de idade "+idade);
    cenarios.forEach(([indicacao,fase],idx)=>{
      const prof=indicacao==="prof",m=apresentacao(prof?"A246":"A038");
      for(const rim of ["ok","ir","rever",""]){
        const titulo=[indicacao,fase,idade,peso,rim].join("-");
        Object.assign(opcoesEnox(m),{indicacao,rim,fase,paciente:idPacienteRenal()});
        const x=esquemaEnox(m,peso),ls=linhasPS(m,peso);
        if(peso>150||rim==="rever"||!rim){
          verificar(x.erro&&!ls.length,titulo+" revisão individual",x);
          bloqueios++;continue;
        }
        const [fator,intervalo,teto,bolus]=indicacao==="iam"?
           tabelas[idade<900?"jovem":"idoso"][rim][idx]:rim==="ir"?insuf:base;
        const dose=prof?(rim==="ir"?20:40):Math.min(fator*peso,teto);
        const valor=numeroBR((x.doseTxt||"").replace(" mg SC",""));
        verificar(Math.abs(valor-dose)<1e-5&&ls.length===1&&ls[0]===x.linha?.toLocaleUpperCase("pt-BR"),titulo+" SC e Ficha",x);
        verificar((intervalo===24||prof)?/1 vez ao dia/.test(x.linha):/12\/12 h/.test(x.linha),titulo+" intervalo",x);
        verificar(/30 mg IV/.test(x.linha)===bolus,titulo+" bólus único",x);
        feitas++;
      }
    });
    const m=apresentacao("A038");
    Object.assign(opcoesEnox(m),{indicacao:"iam",fase:"",rim:"ok",paciente:idPacienteRenal()});
    verificar(!linhasPS(m,peso).length,"sem fase "+peso);
  }
  for(const [c,t] of [["A038",/bolus|bólus/],["A246",/anticorpos circulantes/]]){
    const m=apresentacao(c);verificar(t.test(m.obs),c+" ressalva",m.obs);
    verificar(REVISAO_DA_DOSE[chave(m)][2].some(r=>/Clexane.*2025/.test(FONTES_CLINICAS[r][0])),c+" edição de referência");
  }
  resultadoClinico.totais={feitas,bloqueios};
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
    if(m.prazoPed)escolherDias(m,20,mes-.1,3);
    const valido=!itemReceita(m,20,mes-.1).texto.startsWith("[");
    if(m.prazoPed)escolherDias(m,20,mes,3);
    verificar(valido&&itemReceita(m,20,mes).texto.startsWith("[")&&(!m.prazoPed||!prazosPed[m.nome]),cod+" meses completos "+mes);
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
  const ids=["P002","P027","P039","P049","P052","P058","P060","P082"];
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
    ["P022",0,27,/600\.000 unidades internacionais \(2 mL/], ["P022",0,27.01,/1\.200\.000 unidades internacionais \(4 mL/],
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
  verificar(outras>0&&mantidas>0&&retiradas===415,"via IM");
  resultadoClinico.totais={mantidas,retiradas,outras};
});
grupo("insulina",()=>{
  casoClinico("adu",78,504);
  const m=apresentacao("A233");
  verificar(!linhasPS(m,78,0).length,"sem escolha não existe dose de correção");
  verificar(!buscarPS("insulina regular",78).some(x=>x.item===m.nome&&x.linha),"atalho direto");
  const esperado=[[0,1,1,2,2,3,3,4],[1,2,3,4,5,6,7,8],[2,4,6,8,10,12,14,16]];
  const faixas=["141–180","181–220","221–260","261–300","301–340","341–380","381–420","> 420"];
  for(let s=0;s<3;s++)for(let g=0;g<8;g++){
    const x=esperado[s][g];
    const dados={g:String(g+1),s:String(s+1),paciente:idPacienteRenal(),conf:false};
    Object.assign(correcaoSC,dados);
    verificar(!linhasPS(m,78,0).length,"falta confirmação",[s,g]);
    correcaoSC.conf=true;
    const ls=linhasPS(m,78,0),l=ls[0]||"";
    verificar(x===0?ls.length===0:
      ls.length===1&&l.startsWith("INSULINA REGULAR "+x+" "+(x===1?"UNIDADE":"UNIDADES")+" POR VIA SUBCUTÂNEA")&&
      l.includes(faixas[g]+" MG/DL")&&l.includes(["SENSÍVEL","USUAL","RESISTENTE"][s])&&l.includes("DOSE ÚNICA"),
      "escala SBD",[g,s,x,ls]);
  }
  for(const [g,s] of [["","1"],["1",""],["1","4"],["9","1"],["1.1","2"]]){
    Object.assign(correcaoSC,{g,s,conf:true});
    verificar(!linhasPS(m,78,0).length,"escolha ausente ou inválida",[s,g]);
  }
  Object.assign(correcaoSC,{g:"6",s:"2",conf:true});
  const l=linhasPS(m,78,0)[0], origem=origemPlano(m,"adu",0,l);
  correcaoSC.g="1";
  verificar(!!validarPlano(origem),"a glicemia mudou e o plano anterior continuou válido");
  $("peso").value="79";render();
  $("peso").value="78";render();
  verificar(!linhasPS(m,78,0).length&&!correcaoSC.conf,"reaproveitou verificação após mudança do caso");
  limparPaciente();
  verificar(!Object.keys(correcaoSC).length,"novo caso herdou insulina");
});
grupo("liquidos",()=>{
  // Ensaio de consistência. Recalcular a massa a partir do volume que vai ao
  // texto final, incluindo troca de concentração, alvo, duração e peso decimal.
  // Os limites abaixo são os do catálogo. O ensaio não define doses clínicas.
  const faixas=[[1,3,8],[5,4,12],[11,5,15],[23,7,18],[36,8,23],[65,9,35],[75,12,40],[95,16,55],[130,20,61],[146,25,75],[201,30,115]];
  selecionarPerfil("ped");trocarModo("ped");
  let geradas=0,suspensas=0;
  const aps=new Set();
  for(const m0 of MEDS){
    for(const k of (m0.aps||[m0]).keys()){
      apSel[chave(m0)]=k;
      const o=efetivo(m0,k);
      if(!o.rx?.nome||o.somenteReferencia||o.mg||o.rx.gotas||o.rx.txt||o.min==null||!o.conc||o.ajusteInicio)continue;
      for(const h of (o.rx.durs||[null]).keys()){
        durSel[m0.nome]=h;
        for(const b of (o.rx.alvos||[null]).keys()){
          alvoSel[m0.nome]=b;
          const m=efetivo(m0,k);
          for(const [i,w1,w2] of faixas){
            for(let wi=10*w1;wi<10*w2;wi+=7){
              const w=wi/10;
              if(restricaoPaciente(m,true,w,i))continue;
              const t=itemReceita(m,w,i).texto;
              if(t.startsWith("[")){suspensas++;continue;}
              const v=t.match(/\bdar (\d+(?:,\d+)?) mL/i),massa=v?numeroBR(v[1])*m.conc:NaN;
              const f=faixaDose(m,w,i),alvo=doseAlvo(m,w,f,i);
              verificar(massa>0 && massa<=Math.min(f.b,tetoAlvo(m,i))+1e-8&&
                (!m.oralAtb||Math.abs(massa-alvo)<=.05*alvo+1e-8),
                m.nome+" · massa do volume na receita",[k,h,b,w,i,massa,alvo,f.b,t]);
              geradas++;aps.add(chave(m0)+"/"+k);
            }
          }
        }
      }
    }
  }
  verificar(geradas>39000&&suspensas>1000,"cobertura dos volumes",[geradas,suspensas]);
  resultadoClinico.totais={apresentacoes:aps.size,geradas,suspensas};
});
grupo("gotejadores",()=>{
  casoClinico("adu",70,480);
  const ch=k=>chaveRx(ADULTO[119],k);
  for (const k of [0,1,2]){
    const m=apresentacao("A120",k),ps=linhasPS(m,70,k);
    if(k===1) {
      verificar(!m.rx?.nome&&!ps.length&&m.somenteReferencia&&/21 gotas/.test(m.apres),"21 gotas/mL",ps);
      continue;
    }
    verificar(ps.length===1&&!ps[0].includes("53 GOTAS")&&ps[0].includes(k===2?"50 GOTAS":"1 CP"),"conduta unitária",ps);
    selecionados[ch(k)]=true;
    for(const w of [null,30,49.9,50,59,59.9,59.99,60,60.01,61,70,90,100,300]){
      const erros=[],rx=partesReceita(w,480,erros).map(p=>p.texto).join("\n");
      const d=k===2?50*4/20:10,ok=w!==null&&3*d<=Math.min(30,w*0.5);
      verificar(ok?(!erros.length&&rx.includes(k===2?"50 gotas (10 mg)":"1 comprimido")&&rx.includes(k===2?"10 minutos":"30 minutos")&&rx.includes("3 doses em 24 horas")&&(!k||rx.includes("20 gotas/mL"))):erros.length>0&&!rx.includes("Tomar "),"limite de 0,5 mg/kg/dia",[w,k,erros,rx]);
    }
    delete selecionados[ch(k)];
  }
  for(const codigo of ["A102","A110"]){
    const m0=ADULTO[+codigo.slice(1)-1];
    (m0.aps||[m0]).forEach((_,j)=>{
      const m=apresentacao(codigo,j),c=chaveRx(m0,j);
      if(!m.rx?.nome)return;
      opSel[c]=0;
      verificar(/50 kg/.test(motivoReceita(m,false,49.9,480,c))&&!motivoReceita(m,false,50,480,c),"baixo peso",c);
    });
  }
});
grupo("seringa",()=>{
  casoClinico("ped",20,72);
  let medidas=0, recusas=0;
  for(const [codigo,alvos,conc,min,max,cap] of [["P138",[15,10],50,10,15,3000],["P141",[8,10],60,8,10,600]]){
    for(const [k,alvo] of alvos.entries()){
      const a=apresentacao(codigo);alvoSel[a.nome]=k;
      const m=apresentacao(codigo);
      for(let deci=30;deci<=1000;deci++){
        const w=deci/10,lo=Math.min(min*w,cap),hi=Math.min(max*w,cap),d=Math.min(alvo*w,cap);
        const t=itemReceita(m,w,144).texto;
        const passo=conc*2/10;
        const loteMin=Math.ceil(Math.max(lo,d*.95)/passo-1e-8),loteMax=Math.floor(Math.min(hi,d*1.05)/passo+1e-8);
        const chave=codigo+" "+alvo+" mg/kg/dia "+w+" kg";
        const match=t.match(/Dar ([\d,]+) mL \(([\d.,]+) mg\).*por via oral de 12 em 12 horas/);
        if(!match){
          recusas++;
          verificar(loteMax<loteMin&&t.startsWith("["),chave+" bloqueio",t);
        }else{
          medidas++;
          const ml=numeroBR(match[1]),mg=numeroBR(match[2]);
          verificar(Math.abs(ml*conc-mg)<1e-8 && Number.isInteger(ml*10)&&ml*10>=loteMin&&ml*10<=loteMax,chave+" dose, limite e alvo",t);
          const r=calcular(m,w,144).linhas;
          verificar(r.some(([rot,v])=>rot==="Volume para início"&&v.includes(match[1]+" mL ("+match[2]+" mg)")),chave+" cartão",r);
        }
      }
    }
  }
  for(const meses of [1,5.99,6,59,60,72,144,192]){
    for(const w of [3,3.1,4,4.1,5,5.5,7,8,8.9,9,10,12.5,15,19.9,20,24.9,35,49.9,50,65,90,100]){
      for(const id of ["P139","P140"]){
        const m=apresentacao(id),tx=itemReceita(m,w,meses).texto,k=tx.match(/Dar ([\d,]+) mL \(([\d.,]+) mg\)/);
        const v=k&&numeroBR(k[1]),mg=k&&numeroBR(k[2]),lev=id==="P140";
        const alvo=lev?(w>=50?500:w*(meses<6?7:10)):(meses<60?Math.max(20,Math.min(5*w,60)):100)/4;
        const ch=[id,w,meses].join(" ");
        verificar(k&&Math.abs(v*(lev?100:20)-mg)<1e-7&&Math.abs(alvo-mg)<=(lev?.50001:.10001)&&tx.includes("por via oral de "+(lev?"12 em 12":"6 em 6")+" horas"),ch,tx);
        if(k&&k[1].split(",")[1]?.length===2)verificar(/seringa oral/.test(motivoReceita(m,true,w,meses,m.nome)),ch+" exige graduação",tx);
      }
    }
  }
  for(const id of ["P011","P012","P137"]){
    const m0=apresentacao(id);alvoSel[m0.nome]=0;const m=apresentacao(id);
    for(let w10=30;w10<=1001;w10++){
      const w=w10/10,tx=itemReceita(m,w,96).texto,ch=id+" "+w;
      if(id==="P137"){
        const g=tx.match(/Dar (\d+) gotas \((\d+) mg/);
        verificar(w>100?tx.startsWith("["):g&&+g[1]===+g[2]&&+g[1]===Math.ceil(3*w-1e-8)&&+g[1]<=Math.min(4*w,300),ch,tx);
      }else{
        const got=tx.match(/Dar ([\d,]+) mL \(([\d.,]+)/);
        if(id==="P011")verificar(got&&Math.abs(numeroBR(got[1])*m.conc-numeroBR(got[2]))<1e-8&&Math.abs(numeroBR(got[2])*4-(w>=45?2000:w*40))<1e-8&&/6 em 6 horas.*14 dias/.test(tx),ch,tx);
        if(id==="P012"){
          const ui=got&&numeroBR(got[2]);
          const alvo=Math.min(500000,w*50000/3);
          const semMedida=alvo<500000&&Math.abs(Math.round(alvo/8000)*8000-alvo)>alvo*.05+1e-7;
          verificar(w>60||semMedida?tx.startsWith("["):got&&Math.abs(numeroBR(got[1])*80000-ui)<1e-8&&ui<=500000&&ui*3>=25000*w-1e-7&&ui*3<=90000*w+1e-7&&Math.abs(alvo-ui)<=alvo*.05+1e-7&&/8 em 8 horas.*10 dias/.test(tx),ch,tx);
        }
      }
    }
  }
  resultadoClinico.totais={medidas,recusas};
});

grupo("frascos",()=>{
  casoClinico("ped",10,36);
  for(const [id,k,diasValidos] of [["P008",0,7],["P008",1,7],["P008",2,7],["P008",3,10],["P012",0,7]]){
    const m=apresentacao(id,k);durSel[m.nome]=m.rx.durs.findIndex(x=>x[0]===10);
    const q=itemReceita(m,10,72).liquido;
    verificar(q?.dias===10&&q.estavel===diasValidos,id+" após reconstituição "+k,q);
    if(!q)continue;
    verificar(totalFrascos(q,250)===Math.ceil(10/diasValidos)&&!totalFrascos(q,250,diasValidos+1),id+" limite de utilização "+k,q);
  }
  for(const ml of [.25,.35,1.25,1.3,2.1,3.3,5,6.25,7.5,8.7,11.1,20,30])for(const vezes of [1,2,3,4,5]){
    for(const dias of [3,5,7,10,14])for(const v of [15,30,40,52.49,52.5,60,70,80,100,120,140])for(const prazo of [1,5,7,10,14]){
      let saldo=0,expira=0,frascos=0;
      if(ml<=v)for(let dia=0;dia<dias;dia++)for(let j=0;j<vezes;j++){
        // Abertura logo antes da primeira dose do frasco. Prazo em períodos de 24 horas.
        const hora=24*dia+(vezes===5?4:24/vezes)*j;
        if(saldo+1e-7<ml||hora>=expira){saldo=v;expira=hora+24*prazo;frascos++;}
        saldo-=ml;
      }
      const q={ml,vezes,dias,total:ml*vezes*dias};
      verificar(totalFrascos(q,v,prazo)===(frascos||null),"dispensação sem juntar sobras",[q,v,prazo,frascos]);
    }
  }
});
grupo("vazao",()=>{
  /* Verificar a dose efetivamente representada pelo texto. A meta e o teto
     precisam sobreviver à conversão para mL/h. Passo da bomba verificado à parte. */
  const estado={adulto:0,ped:0,precisao:0}, taxa=l=>{
    const s=l?.match(/BIC A ([\d.,]+) ML\/H/);
    return s?numeroBR(s[1]):NaN;
  };
  const pesos=[30,30.01,30.15,31.27,33.33,41.08,43.83,56.71,61.11,69.95,70,73.21,80.65,83.33,83.34,83.35,90.25,100,122.34,281.17,300];
  casoClinico("adu",70,360);
  ADULTO.forEach((m0,j)=>(m0.aps||[m0]).forEach((_,k)=>{
    const m=efetivo(m0,k),f=m.inf;if(!f)return;
    for(const w of pesos)for(const d of new Set([f.min,f.max,...(f.fases||[(f.min+f.max)/2])])){
      const ck=chaveInf(m,k);infSel[ck]=String(d);
      const l=linhasPS(m,w,k).find(s=>s.includes("BIC A "));
      const mH=(f.un.includes("/kg")?w:1)*(f.un.endsWith("/min")?60:1);
      const alvo=Math.min(d*mH,f.tetoH||Infinity),lo=Math.min(f.min*mH,f.tetoH||Infinity),hi=Math.min(f.max*mH,f.tetoH||Infinity);
      const v=taxa(l),h=v*f.sol;
      verificar(h>=lo-1e-8&&h<=hi+1e-8&&Math.abs(h-alvo)<=alvo*.001+1e-8,
        "A"+(j+1)+"/"+k+" · "+d,[w,lo,alvo,hi,h,l?.slice(-95)]);
      if(Math.abs(v*100-Math.round(v*100))>1e-6)estado.precisao++;
      estado.adulto++;
      delete infSel[ck];
    }
  }));
  casoClinico("ped",10,24);
  const pp=[3,3.01,3.05,3.16,3.27,4.63,4.99,5,5.01,5.07,6.23,7.49,9.99,10,10.01,10.49,11.03,12.54,19.99,20,20.01,27.99,30.13,41.07,45.97,52.71,70.97,75.37,150];
  MEDS.forEach((m0,j)=>(m0.aps||[m0]).forEach((_,k)=>{
    const m=efetivo(m0,k);if(!m.psInf)return;
    for(const w of pp)for(const i of [5,6,6.1,96]){
      const f=infusaoDoCartao(m,w,i),ls=m.cadInfantil?linhasCatalogoPed(m,w,i):linhasPSped(m,w,i);
      verificar(ls.length>0,"P"+(j+1)+" sem linha",[k,w,i]);
      for(const l of ls){
        const d=numeroBR(l.match(/ML\/H \(([\d.,]+) /)[1]);
        const v=taxa(l),real=v*f.sol/w/(f.un.endsWith("/min")?60:1);
        verificar(real>=f.min-1e-9&&real<=f.max+1e-9&&Math.abs(real-d)<=.001*d+1e-9,
          "P"+(j+1)+"/"+k+" · "+d,[w,i,f.min,f.max,real,l.slice(-95)]);
        estado.ped++;
      }
    }
  }));
  verificar(estado.adulto>1000&&estado.ped>1500&&estado.precisao>100,"cobertura de infusões",estado);
  resultadoClinico.totais=estado;
});
grupo("volumes",()=>{
  const casos=[
    ["P055",0,12.5,36,/15,6 MG \(5,2 ML DA AMPOLA DL 3 MG\/ML COM PIRIDOXINA 5 MG\/ML\) IV.*10 ML.*2 MIN/,true],
    ["P055",0,24,72,/30 MG \(10 ML DA AMPOLA DL 3 MG\/ML COM PIRIDOXINA 5 MG\/ML\) IV/,false],
    ["P087",0,3.5,2,/0,035 MG \(0,035 ML.*1 MG\/ML\) IM.*SEM DILUIR.*GRADUAÇÃO/,true],
    ["P088",0,3.5,2,/0,035 MG \(0,35 ML.*0,1 MG\/ML\) IV/,false],
    ["P097",0,7,10,/0,233 ML/,true],
    ["A035",0,70,540,/DIMENIDRINATO 30 MG.*DL.*3 MG\/ML.*10 ML.*EV.*2 MIN/,false],
    ["A122",1,70,540,/DIMENIDRINATO 50 MG.*PIRIDOXINA 50 MG.*1 ML.*IM PROFUNDA/,false],
    ["A122",0,70,540,/DIMENIDRINATO 50 MG.*PIRIDOXINA 10 MG.*VO/,false],
    ["A024",0,45.2,396,/6,78 ML/,false],
    ["A024",1,45.2,396,/0,904 ML|1,356 ML/,true]
  ];
  for(const [cod,ap,w,i,reg,atencao] of casos){
    const ped=cod.startsWith("P"),modo=ped?"ped":"adu";
    casoClinico(modo,w,i);
    const m=apresentacao(cod,ap);
    const ls=ped?linhasPSped(m,w,i):linhasPS(m,w,ap),l=ls[0]||"";
    verificar(reg.test(l),cod+" linha",l);
    verificar(atencao===/VOLUME TEÓRICO|GRADUAÇÃO/.test(l),cod+" preparo",l);
    if(l){
      const o=origemPlano(m,modo,ap,l);
      verificar(addConduta(l,o)&&!validarPlano(o)&&ficha.cd===l,cod+" preservação da linha",ficha.cd);
    }
    if(ped){
      const card=cartao(MEDS[Number(cod.slice(1))-1],w,i,true);
      verificar(!!card.querySelector(".medidaInjetavel")===atencao,cod+" sinalização",card.querySelector(".res")?.textContent);
    }
  }
  for(const [via,t,resultado] of [
    ["IV","0,04 mL",true],["IV","2,315 mL",true],["IM","2,315 – 5 mL",true],["SC","0,09 mL",true],["IV","100,05 mL",false],
    ["IV","0,05 mg/kg/min = 0,045 mL/h",false],["IV","0,0123 mL/kg",false],["VO","0,045 mL",false],["IV","0,1 mL",false],
    ["IV","0,034 mg (0,34 mL da solução a 0,1 mg/mL)",false]
  ]){
    verificar(!!volumeAConferir({via},t)===resultado,"unidades "+via,t);
  }
});

grupo("seis",()=>{
  const adultos=(k,w=70,i=600)=>{
    casoClinico("adu",w,i);
    const m=apresentacao(k), card=cartao(m,w,i,true);
    verificar(!rascunhosPS(m,w,0).length&&!linhasPS(m,w,0).length&&!card.querySelector(".pslinha")?.textContent.trim(),k+" sem ordem pronta");
    verificar(![...card.querySelectorAll("button:enabled")].some(b=>/^\+ (Conduta|Receita)$/.test(b.textContent)),k+" bloqueio");
    return {m,c:card,t:card.innerText||card.textContent};
  };
  const st=adultos("A043");
  verificar(!temPS(st.m)&&!st.m.fx&&/250\.000/.test(st.m.sus)&&/inativ/i.test(st.t)&&!/100 mL\/h|reconstituir cada frasco/i.test(st.t),"registro da estreptoquinase");
  const f=adultos("A050"),ma=adultos("A052"),p=adultos("A096"),a=adultos("A098");
  verificar(/Contrathion/.test(p.t)&&/Protopam/.test(p.t)&&/metilsulfato/.test(p.t)&&/200 mg/.test(p.m.sus),"produtos de pralidoxima");
  verificar(/uso externo/i.test(a.t)&&/G6PD/.test(a.t),"via e G6PD");
  for(const {m,c} of [f,ma,p,a]){
    verificar(c.querySelector(".conferenciaIV select")?.value===""&&!c.querySelector(".refResultado")?.textContent,"escolha vazia",m.nome);
    const t=resumoDose(m,70,600,true);
    verificar(!/\d+\s*(mL\/h|mg\/kg|g\/kg)/i.test(t.txt),"resumo sem dose ativa",t);
  }
  let n=0;
  for(const w of [30,31.2,45.5,50,70,74.9,75,80.5,95,100,100.1,120,150,300]){
    for(const dose of [10,15,20])for(const taxa of [20,50]){
      const x=conferirCarga(w,"livre",String(dose),String(taxa),"direto");
      for(const peso of ["","ajustar",null])verificar(!conferirCarga(w,"livre",String(dose),String(taxa),peso)?.mg,"peso de carga não confirmado",peso);
      const d=dose===20?Math.min(1500,dose*w):w*dose;
      if(d>1500)verificar(!x?.mg,"fora da faixa calculada",x);
      else {
        verificar(x.mg===d&&Math.abs(x.ml*50-d)<1e-7&&x.min===Math.ceil(d/taxa)&&x.mg/x.min<=taxa,"carga e tempo",[w,dose,taxa,x]);n++;
      }
      for(const motivo of ["","uso","incerto"])verificar(!conferirCarga(w,motivo,String(dose),String(taxa),"direto")?.mg,"carga repetida",motivo);
    }
    for(const fator of [.5,1]){
      const x=conferirManitol(w,String(fator),"ok");
      verificar(x.g===fator*w&&Math.abs(x.ml*.2-x.g)<1e-7,"concentração 20%",x);
      verificar(!conferirManitol(w,String(fator),"")?.ml,"sem confirmação manitol");
    }
    for(const [ap,c] of [["br",10],["eua",5],["ue",5]]){
      const x=conferirAzul(w,ap,"ok");
      verificar(x.mg===w&&Math.abs(x.ml*c-x.mg)<1e-7,"concentração azul",x);
      verificar(!conferirAzul(w,ap,"")?.ml,"sem confirmação azul");
    }
  }
  for(const w of [null,0,NaN,29.9,301,Infinity]){
    verificar(!conferirCarga(w,"livre","20","50","direto")?.mg&&!conferirManitol(w,"1","ok")?.ml&&!conferirAzul(w,"br","ok")?.ml,"peso inválido",w);
  }
  verificar(!conferirCarga(70,"livre","30","50","direto")?.mg&&!conferirCarga(70,"livre","20","100","direto")?.mg&&!conferirAzul(70,"topico","ok")?.mg&&!conferirManitol(70,"2","ok")?.ml,"protocolos não reconhecidos");
  for(const w of [4.9,5,10,20]){
    casoClinico("ped",w,12);
    const m=apresentacao("P113");
    for(const quadro of ["","misto","hiper","cad"]){
      for(const k of ["grave","baixo","usual","alto"]){
        Object.assign(cadPed,{etapa:"inicio",quadro,k,dose:"padrao",conf:true,paciente:idPacienteRenal()});
        const ls=linhasPSped(m,w,12);
        const t=cartao(m,w,12,true),pode=quadro==="cad"&&["usual","alto"].includes(k);
        verificar(ls.length===(pode?1:0)&&!t.innerText?.includes("undefined"),"CAD diferenciada",[quadro,k,ls]);
        verificar(!t.querySelector(".res")?.textContent.includes("Dose inicial"),"não oferecer faixa sem decisão",[quadro,k]);
        if(!pode)verificar(!t.querySelector(".pslinha")?.innerText&&!t.querySelector(".res")?.textContent.includes("mL/h"),"sem vazão se bloqueada");
      }
    }
  }
  resultadoClinico.totais={cargas:n};
});

grupo("antimicrobianosIV",()=>{
  casoClinico("adu",70,480);
  for(const k of ["A243","A294","A295"]){
    const m=apresentacao(k),d=cartao(m,70,480,true);
    verificar(!linhasPS(m,70,0).length&&!rascunhosPS(m,70,0).length&&!m.rx?.nome&&!d.querySelector(".pslinha")?.textContent.trim(),k+" sem linha pronta");
    if(k==="A243"){
      verificar(/para lentes/.test(m.nv)&&/não prescrever/i.test(m.obs)&&/uso supervisionado/i.test(m.obs)&&/duração/.test(m.nv),"tempo para lentes e uso profissional");
      verificar(marcasDe(m).join()==="Oxinest"&&m.apres.includes("Oxibuprocaína")&&/0,4%.*4 mg\/mL/.test(m.apres),"formulação ativa");
      const texto=m.fx.flat().join(" ");
      verificar(/1 gota no saco conjuntival/.test(texto)&&/90 s/.test(texto)&&/20–30 min/.test(texto)&&!/proximetacaína|tetracaína/i.test(texto),"dose e duração só de Oxinest",texto);
      verificar(m.somenteReferencia.includes("infecção ocular")&&/0,118 mg/.test(m.obs)&&/perfuração/.test(m.obs),"barreiras de procedimento");
      continue;
    }
    verificar(d.querySelector(".conferenciaIV select")?.value===""&&!d.querySelector(".refResultado").textContent,"sem dose pré-selecionada");
    verificar(!/\d+\s*(mL|mg|unidades)/i.test(resumoDose(m,70,480,true).txt),"sem dose no resumo");
  }
  for(const [ap,med,sg,horas] of [["um",5,125,6],["dois",10,250,6],["tres",15,500,6],["restricao",5,75,2]]){
    const x=preparoBacSulfitrin(ap);
    verificar(x.ml===med&&x.tmp===med*16&&x.smx===med*80&&x.diluente===sg&&x.total===sg+med&&x.horas===horas,"preparo "+ap,x);
  }
  for(const ap of ["",null,"outro","constructor"])verificar(!preparoBacSulfitrin(ap),"quantidade inválida",ap);
  for(const w of [30,31.2,45,48,48.01,50,60,64,64.1,70,75.5,80,90,100,100.1,120,140,150,160,165,200,300]){
    for(const [f,mgkg] of [["ataque",2],["manutencao",1.25],["alta",1.5]]){
      const x=dosePolimixinaB(w,f,"ok");
      const base=w*mgkg;
      verificar(base>200?x.excede&&!x.unidades&&!x.mg:Math.abs(x.unidades/10000-base)<1e-8&&Math.abs(x.mg-base)<1e-8&&x.frascos===Math.ceil(base/50),"polimixina B "+f,[w,x]);
      verificar(!dosePolimixinaB(w,f,"nao")&&!dosePolimixinaB(w,f,""),"anuência pendente");
    }
    for(const h of [6,8]){
      const x=dosePCPHiv(w,String(h),"acima"),dia=(h===6?20:15)*w;
      verificar(Math.abs(x.dia-dia)<1e-7&&x.tmp===5*w&&Math.abs(x.smx-25*w)<1e-7&&x.ml*16===x.tmp&&x.acimaEUA===(dia>960),"TMP "+h,[w,x]);
      for(const cr of ["medio","baixo","hd","outro",""])verificar(!dosePCPHiv(w,String(h),cr),"depuração não liberada");
    }
  }
  for(const w of [0,NaN,null,29.99,301,Infinity,"70"])verificar(!dosePCPHiv(w,"8","acima")&&!dosePolimixinaB(w,"ataque","ok"),"peso inválido",w);
  verificar(!dosePCPHiv(70,"12","acima")&&!dosePolimixinaB(70,"","ok"),"esquema alheio");
});

grupo("orais",()=>{
  casoClinico("ped",20,72);
  const perto=(a,b)=>Math.abs(a-b)<1e-7;
  const doxi=apresentacao("P020");
  for(const w of [3,3.01,3.1,3.15,3.35,3.4,4,5,7.5,10,11.6,15,18,20,25,40,44.9,44.99,45,45.01,50,85]){
    const s=itemReceita(doxi,w,72).texto,med=medidaFracionada(doxi,w,72);
    if(w>=45){
      verificar(!med&&/^Tomar 1 comprimido \(100 mg\)/.test(s)&&!/\d mL/.test(s),"comprimido inteiro",w);
      continue;
    }
    const mg=2.2*w,dose=Math.round(mg+1e-9);
    if(Math.abs(dose-mg)>mg*.05+1e-8){
      verificar(!med&&s.startsWith("["),"arredondamento excessivo",w);
      continue;
    }
    const r=s.match(/imediatamente ([\d,]+) mL \(([\d,]+) mg\)/);
    verificar(r&&perto(numeroBR(r[1])*10,dose)&&perto(numeroBR(r[2]),dose)&&/100 mg em 10 mL/.test(s)&&/Descartar o restante/.test(s)&&!/50 mL/.test(s),"dose parcial",[w,s]);
    verificar(med&&/POP de Campinas/.test(med.rotulo)&&motivoReceita(doxi,true,w,72,doxi.nome),"exige checagem",w);
    medidasConfirmadas[doxi.nome]=med.id;
    verificar(!motivoReceita(doxi,true,w,72,doxi.nome)&&!!motivoReceita(doxi,true,w,73,doxi.nome),"confirmação do caso",w);
    delete medidasConfirmadas[doxi.nome];
  }
  const sec=apresentacao("P128");
  verificar(sec.nv.includes("Bulário")&&/cópia/.test(sec.fonte),"identifica o limite de fonte da suspensão");
  verificar(/bula do produto/.test(medidaFracionada(sec,12,36).rotulo),"exige confirmar o produto dispensado");
  for(const w of [8,10.5,15,25,30,31,45,60,66.6,66.7,67,100]){
    verificar(itemReceita(sec,w,23).texto.startsWith("[")&&itemReceita(sec,w,null).texto.startsWith("["),"limite da ferramenta",w);
    const t=itemReceita(sec,w,48),x=medidaFracionada(sec,w,48);
    verificar(t.liquido.dias===1&&t.liquido.vezes===1&&t.liquido.total===Math.min(66.6,w)&&t.liquido.total*30<=2000&&/dose única/.test(t.texto)&&/copo/.test(x.rotulo),"secnidazol",t);
  }
  for(const [id,kg,cap,div,dias,min] of [["P126",20,800,4,5,24],["P127",15,200,5,7,12]]){
    const m=apresentacao(id);
    verificar(itemReceita(m,20,48).texto.startsWith("[")&&!!motivoReceita(m,true,20,48,m.nome),"sem esquema implícito",id);
    alvoSel[m.nome]=0;
    for(const w of [3,3.1,3.4,8,10,12,12.5,15,19.96,20,20.1,24,28,30,35,39.9,40,40.1,50,100]){
      const alvo=Math.min(w*kg,cap),x=apresentacao(id),marca=Math.floor(alvo/4+1e-9)*4,mg=id!=="P127"?alvo:marca>=alvo*0.95?marca:Math.floor(alvo/2+1e-9)*2,ml=mg/40,f=faixaDose(x,w,120),rx=itemReceita(x,w,120),med=medidaFracionada(x,w,120);
      verificar(perto(f.a,mg)&&perto(f.b,mg)&&x.div===div&&x.maxDose===cap&&x.div*mg<=(id==="P126"?3200:1000),id+" teto",[w,f]);
      if(id==="P127")verificar(mg<=alvo+1e-9&&mg>=alvo*0.95&&perto(ml*20,Math.round(ml*20))&&f.teto===(w*kg>cap)&&!rx.texto.startsWith("["),"gengivoestomatite na marca da seringa, nunca acima do alvo",[w,mg,rx.texto]);
      verificar([null,min-0.1].every(i=>itemReceita(x,w,i).texto.startsWith("[")),id+" idade mínima",w);
      if(!perto(ml*100,Math.round(ml*100))){
        verificar(!med&&rx.texto.startsWith("[")&&!!motivoReceita(x,true,w,120,x.nome),id+" medida não expressa",[w,rx]);
        continue;
      }
      const dose=rx.texto.match(/^Dar ([\d,]+) mL \(([\d,]+) mg\)/);
      verificar(dose&&perto(numeroBR(dose[1]),ml)&&perto(numeroBR(dose[2]),mg)&&perto(rx.liquido.total,ml*div*dias)&&rx.liquido.dias===dias,id+" equivalência e total",[w,rx]);
      verificar(med&&/função renal/.test(med.rotulo)&&!/undefined/.test(med.rotulo)&&!!motivoReceita(x,true,w,120,x.nome),id+" confirmação",w);
      medidasConfirmadas[x.nome]=med.id;
      verificar(!motivoReceita(x,true,w,120,x.nome)&&motivoReceita(x,true,w,119,x.nome),id+" autorização descartável",w);
      delete medidasConfirmadas[x.nome];
    }
    for(const k of id==="P126"?[1,2]:[1]){
      for(const w of [12,14,20,22,40,52]){
        const x=apresentacao(id,k),mg=Math.min(w*kg,cap),q=mg/x.mg,t=itemReceita(x,w,120).texto;
        verificar(Number.isInteger(q)?t.startsWith("Tomar "+q+" comp")&&!!medidaFracionada(x,w,120):t.startsWith("["),id+" só comprimido inteiro",[w,k,t]);
      }
    }
    delete alvoSel[m.nome];
  }
});

grupo("quatroDoses",()=>{
  const perto=(a,b)=>Math.abs(a-b)<1e-7;
  const nota=id=>{const m=apresentacao(id);return m.obs+" "+m.fonte;};
  casoClinico("ped",21,72);
  verificar(/SBP \(2024\) usa corte de 20 kg/.test(nota("P022")),"benzatina registra a divergência da SBP");
  verificar(/0,5 g\/kg \(5 mL\/kg a 10%\)/.test(nota("P105"))&&/sulfonilureia.*0,5–1 g\/kg.*infusão contínua.*octreotida/.test(nota("P105")),"glicose registra o limite e a exceção");
  for(const [w,ml,g] of [[3,"6","0,6"],[10,"20","2"],[60,"120","12"],[126,"250","25"]]){
    const x=glicosePed(apresentacao("P105"),w);
    verificar(x.final===ml+" mL de glicose 10%"&&x.dose===g+" g","glicose mantém 2 mL/kg",[w,x]);
  }
  const f=apresentacao("A051");
  for(const w of [40,50,66.7,70,100,120,166,167,200]){
    const x=faixaDose(f,w,480),l=linhasPS(f,w);
    verificar(perto(x.a,Math.min(15*w,2500))&&perto(x.a,x.b)&&l.length===1&&!/20 MG\/KG/.test(l[0]),"fenobarbital 15 mg/kg até 2.500 mg",[w,x.a,l]);
    const min=+l[0].match(/EM ([\d.,]+) MIN OU MAIS/)[1];
    verificar(x.a/min<=50+1e-9,"fenobarbital até 50 mg/min",[w,min]);
  }
  verificar(/HUWC-UFC usa 15–20 mg\/kg, limita a 1\.000 mg/.test(nota("A051")),"fenobarbital registra a divergência do HUWC");
});

grupo("epilepsia",()=>{
  casoClinico("ped",40,100);
  const nome="Lamotrigina";
  let liberaveis=0,semUnidade=0,excede=0;
  // Dose em milésimos de mg por tomada. Escolha da unidade independente de lamoEtapa.
  for(const [k,fator,tomadas,max] of [[0,150,1,12500],[1,300,1,25000],[2,600,2,50000]]){
    alvoSel[nome]=k;
    const m=apresentacao("P142");
    for(const w of [3,10,12,16,16.66,16.67,17,20,24.99,25,25.01,30,33,33.33,33.34,34,40,41.67,49.99,50,50.01,55,60,67,70,83.33,83.34,84,90,100,120,150]){
      const dose=Math.min(fator*w,max)/tomadas;
      let melhor=5000;
      for(let mg=10000;mg<=50000;mg+=5000)if(Math.abs(mg-dose)<Math.abs(melhor-dose)-1e-7)melhor=mg;
      const t=itemReceita(m,w,100).texto,med=medidaFracionada(m,w,100);
      const c=calcular(m,w,100).linhas[k][1];
      if(melhor>dose+1e-7){
        if(dose<5000)semUnidade++;else excede++;
        verificar(!med&&t.startsWith("[")&&/individualizar desde o início/.test(c)&&!!motivoReceita(m,true,w,100,nome),"sem arredondamento para cima",[k,w,t,c]);
      }else{
        liberaveis++;
        verificar(t.startsWith("Dar "+melhor/5000+" comp")&&t.includes("("+melhor/1000+" mg)")&&t.includes(tomadas===1?"1 vez ao dia":"de 12 em 12 horas"),"unidades e intervalo",[k,w,t]);
        verificar(med&&/Lamictal dispersível de 5 mg/.test(med.rotulo)&&!!motivoReceita(m,true,w,100,nome),"confirmação",w);
        medidasConfirmadas[nome]=med.id;
        verificar(!motivoReceita(m,true,w,100,nome)&&!!motivoReceita(m,true,w,101,nome),"medida e idade",w);
        delete medidasConfirmadas[nome];
      }
      verificar(itemReceita(m,w,23).texto.startsWith("[")&&itemReceita(m,w,156).texto.includes("25 mg"),"mudança do esquema",[k,w]);
    }
  }
  delete alvoSel[nome];
  const cl=apresentacao("P144");
  const links=REVISAO_DA_DOSE[cl.nome][2].map(k=>FONTES_CLINICAS[k]);
  for(const exp of ["1149614269","1149723262"])verificar(links.some(([rot,url])=>rot.includes(exp)&&url.startsWith("https://consultas.anvisa.gov.br/#/bulario/q/?")),"Bulário da Cellera",exp);
  verificar(/proíbem partir/.test(cl.nv)&&/29.10.2026/.test(cl.nv),"bula de clobazam atual");
  for(const i of [null,12,35,36,72,191,192,211])for(const w of [4,10,20,39.9,40,60,135,150]){
    verificar(!!motivoReceita(cl,true,w,i,cl.nome)&&itemReceita(cl,w,i).texto.startsWith("[")&&!linhasPSped(cl,w,i).length,"sem divisão de clobazam",[w,i]);
    if(i===72){
      const t=calcular(cl,w,i).linhas[1][1];
      verificar(w>134?/Individualizar/.test(t):w>=40?/40 mg\/dia/.test(t):t.includes(valorDose(w)+" mg/dia"),"teto de clobazam",[w,t]);
    }
  }
  resultadoClinico.totais={liberaveis,semUnidade,excede};
});

grupo("prazos",()=>{
  casoClinico("ped",20,72);
  for(const [id,k,w,i,min,max] of [
    ["P048",0,14,48,1,5],["P048",1,50,156,1,5],
    ["P068",0,18,42,5,10],["P068",1,30,96,5,10],
    ["P069",0,12,24,1,5],["P069",1,45,144,1,5],
    ["P072",0,10,30,1,30],["P072",1,40,144,1,30],["P072",2,40,144,1,30],
    ["P078",0,15,38,1,5],["P078",1,50,156,1,5]
  ]) {
    const m0=apresentacao(id,k),n=m0.nome;
    if(m0.escolhaRx){
      escolherDias(m0,w,i,min);
      verificar(!prazosPed[n]&&!!motivoReceita(m0,true,w,i,n),"sem indicação confirmada",[id,k]);
      alvoSel[n]=0;
    }
    const m=apresentacao(id,k);
    for(const d of [null,0,min-1,max+1,NaN,Infinity,min+0.5,"2",min,max]){
      escolherDias(m,w,i,d);
      const t=itemReceita(m,w,i).texto,ok=d===min||d===max;
      verificar(ok?t.includes("por "+d+(d===1?" dia.":" dias.")):t.startsWith("[")&&!!motivoReceita(m,true,w,i,n),"prazo e recusa",[n,k,d,t]);
      verificar(!diasDoCaso(m,w+1,i)&&!diasDoCaso(m,w,i+1)&&!linhasPSped(m,w,i).length,"sem herdar prazo ou usar como prescrição de PS",[n,d]);
    }
    definirAp(n,k===1?0:1);
    verificar(!prazosPed[n],"troca de produto",id);
  }
  const rx=(m,w,i,d=5)=>{escolherDias(m,w,i,d);return itemReceita(m,w,i).texto;};
  for(const k of [0,1,2,3]){
    const m=apresentacao("P068",k);
    for(const i of [null,23,24,59,60,72,155,215])for(const w of [3,10,13.33,13.34,14,18,19.99,20,22.22,22.23,26.66,26.67,27,33.33,33.34,40,44.44,44.45,50]){
      const n=k>1||i==null||i<24?0:[2,3,4].find(n=>(i<60?n<=3:n>=3)&&100*n/w>=9&&100*n/w<=15)||0;
      const t=rx(m,w,i),l=calcular(m,w,i).linhas.flat().join(" ");
      verificar(n?t.includes("a cada "+24/n+" horas por 5 dias.")&&l.includes(n*100+" mg (")&&t.includes(k?"envelope de 100 mg":"5 mL (100 mg)")&&!!medidaFracionada(m,w,i):t.startsWith("[")&&!!motivoReceita(m,true,w,i,m.nome),"acetilcisteína por peso, idade e apresentação",[i,w,k,t,l]);
    }
  }
  const f=apresentacao("P072",0);
  for(const w of [9.5,10.5,10.6,12,23])for(const i of [5,6,23.9,24,30,143,144]){
    const t=rx(f,w,i,1),b=medidaFracionada(f,w,i),baixa=i<24||w<=10.5;
    verificar(i<6||i>=144?t.startsWith("["):t.includes(baixa?"Para urticária, dar 2,5 mL":"Dar 5 mL")&&baixa===!!b&&t.includes("por 1 dia."),"fexofenadina e fronteiras",[w,i,t]);
  }
  for(const [k,i,w,esperado] of [[0,23,12,null],[0,24,12.2,"2,44 mL (12,2 mg)"],[0,35,12.55,"2,51 mL (12,55 mg)"],[0,35,12.56,null],[0,36,14,"5 mL (25 mg)"],[0,71,20,"5 mL (25 mg)"],[0,72,23,"10 mL (50 mg)"],[0,144,40,"10 mL (50 mg)"],[0,155,45,"10 mL (50 mg)"],[0,156,45,null],[1,143,45,null],[1,144,45,"10 mL (100 mg)"],[1,155,45,"10 mL (100 mg)"]]){
    const m=apresentacao("P069",k),t=rx(m,w,i,3);
    verificar(esperado?t.includes(esperado+" do xarope de "+(k?10:5)+" mg/mL")&&!!medidaFracionada(m,w,i)===(i<36||i>=144):t.startsWith("["),"acebrofilina e concentração",[w,i,k,t]);
  }
  const n=apresentacao("P048").nome;alvoSel[n]=0;
  const x=apresentacao("P048");
  for(const [i,d] of [[24,"1,25"],[71,"1,25"],[72,"2,5"],[144,"2,5"],[155,"2,5"],[156,"5"]]){
    const t=rx(x,25,i,2);
    verificar(t.includes(d+" mL")&&t.includes("por 2 dias.")&&(i>=72||!!conferirSeringa(x,25,i)),"betametasona e medida",[i,t]);
  }
});

grupo("inalacao",()=>{
  casoClinico("ped",20,72);
  const w=20;
  for(const k of [0,1]){
    const m=apresentacao("P080",k);
    for(const i of [null,23,24,47,48,143,143.9,144,148,155.9,156,205]){
      const t=itemReceita(m,w,i),d=calcular(m,w,i).linhas.flat().join(" ");
      const a=i>=144?2:1,precisa=k&&i>=144&&i<156;
      if(i==null||i<(k?48:24)){
        verificar(t.texto.startsWith("[")&&!!motivoReceita(m,true,w,i,m.nome),"idade do produto",[i,k,t]);continue;
      }
      verificar(t.titulo.includes(k?"Propionato de fluticasona 50":"Furoato de fluticasona 27,5")&&t.texto.startsWith("Aplicar "+a+" jato")&&d.includes(a+" jato")&&/cada narina 1 vez/.test(t.texto),"éster e via",[i,k,t,d]);
      verificar(!!motivoReceita(m,true,w,i,m.nome)===!!precisa,"corte das bulas e consenso",[i,k,t]);
      if(precisa){
        medidasConfirmadas[m.nome]=medidaFracionada(m,w,i).id;
        verificar(!motivoReceita(m,true,w,i,m.nome)&&!!motivoReceita(m,true,w+1,i,m.nome),"confirmação individual",i);
        delete medidasConfirmadas[m.nome];
      }
    }
  }
  for(const id of ["P073","P076"]){
    const n=apresentacao(id).nome;
    verificar(!!motivoReceita(apresentacao(id),true,w,72,n),"exigir dispositivo",n);
    alvoSel[n]=0;
    const m=apresentacao(id);
    for(const i of [null,36,47,48,59,59.9,60,61,71.9,72,143.9,144,155,167,192,215]){
      const t=itemReceita(m,w,i).texto,d=calcular(m,w,i).linhas.flat().join(" ");
      if(i==null||i<60){
        verificar(t.startsWith("[")&&!!motivoReceita(m,true,w,i,n),"abaixo dos 5 anos",[id,i,t]);
        continue;
      }
      if(id==="P073")
        verificar(t.startsWith(i<72?"Aplicar 1 jato (50 mcg)":"Aplicar 2 jatos (100 mcg)")&&t.includes("spray de 50 mcg por jato")&&d.includes(i<72?"Total diário 100 mcg":"Total diário 200 mcg"),"jatos, concentração e frequência",[i,t,d]);
      else{
        verificar(/1 inalação pelo Turbuhaler 6\/100 de 12 em 12 horas/.test(t)&&!t.includes("6/200")&&t.includes("Não fazer doses extras")&&!marcasDe(m).includes("Alenia"),"sem extrapolar para cápsula ou resgate",[i,t]);
        verificar(i<72?d.includes("especializada"):i<144?d.includes("8 em 24 h"):d.includes("6/200"),"faixas etárias",[i,d]);
      }
      verificar(!!motivoReceita(m,true,w,i,n)===(i<72),"pré-escolar",[id,i]);
      if(i<72){
        medidasConfirmadas[n]=medidaFracionada(m,w,i).id;
        verificar(!motivoReceita(m,true,w,i,n)&&!!motivoReceita(m,true,w+1,i,n),"confirmação pré-escolar",[i,n]);
        delete medidasConfirmadas[n];
      }
    }
    delete alvoSel[n];
  }
});

grupo("digestivo",()=>{
  casoClinico("ped",20,72);
  const r=apresentacao("P134");
  verificar(!r.rx?.nome&&marcasDe(r).join()==="Tiorfan"&&marcasDe(apresentacao("A309")).includes("Avide"),"separação das cápsulas",marcasDe(r));
  for(const i of [null,2.99,3,10,35.99,36,48,108,179,180])for(const w of [3,4.99,5,8.99,9,9.99,10,13,13.01,13.9,14,14.99,15,16,26.99,27,27.01,29.99,30,59]){
    const texto=calcular(r,w,i).linhas.flat().join(" ");
    const mg=i==null||i<3||i>=180?0:w>=5&&w<9?10:w>=10&&w<=13?20:i>=36&&w>=15&&w<=27?30:i>=36&&w>=30?60:0;
    verificar(!mg?!texto.includes("por tomada"):texto.includes("por tomada ("+mg+" mg)")&&texto.includes("somam "+mg*3+" mg")&&mg*3/w<=6,"sachês, limites e peso fracionário",[i,w,texto]);
    selecionados[r.nome]=true;alvoSel[r.nome]=0;
    verificar(!partesReceita(w,i).length&&!linhasPSped(r,w,i).length&&itemReceita(r,w,i).texto.startsWith("["),"somente consulta",[i,w]);
    delete selecionados[r.nome];delete alvoSel[r.nome];
  }
  const e=apresentacao("P135");alvoSel[e.nome]=0;
  for(const i of [null,0,3,11.99,12,24,72,83.99,84,90,180,215]){
    for(const w of [3,6,9.99,10,10.1,15,16.66,16.67,17,18.2,19.9,20,21,25,30,32,33.33,33.34,34,40,60]){
      const m=apresentacao("P135");
      escolherDias(m,w,i,1);
      const g=i==null||i<12?0:i>=84?20:Array.from({length:11},(_,j)=>10+j).find(x=>x/(2*w)>=.3-1e-10&&x/(2*w)<=.5+1e-10)||0;
      const t=itemReceita(m,w,i).texto,v=calcular(m,w,i).linhas.flat().join(" ");
      verificar(!g?t.startsWith("[")&&!v.includes("gotas ("):t.includes(g+" gotas ("+String(g/2).replace(".",",")+" mg)")&&v.includes(g+" gotas (")&&t.includes("por até 1 dia.")&&t.includes("3 tomadas em 24 horas"),"escopolamina por idade e peso",[w,i,t,v]);
      verificar(!linhasPSped(m,w,i).length&&(!g||!!motivoReceita(m,true,w,i,m.nome)===(i>=84&&w<20)),"conferência de 10 mg",[w,i,t]);
    }
  }
  const n=apresentacao("P125").nome;alvoSel[n]=0;
  const m=apresentacao("P125");
  for(const i of [null,83.99,84,96,155,199,215])for(const w of [15,16.4,16.40625,16.41,20,31,32.81,32.8125,32.82,36,49,65.62,65.625,65.63,70,85]){
    const qtd=i==null||i<84||w<16.40625||w>65.625?0:w>32.8125?2:1;
    const t=itemReceita(m,w,i).texto,c=calcular(m,w,i).linhas.flat().join(" ");
    verificar(!qtd?t.startsWith("[")&&!c.includes("Total diário"):t.includes("1 envelope de 14 g em 125 mL de água")&&t.includes(qtd===2?"12 em 12 horas":"1 vez ao dia")&&c.includes(qtd===2?"26,25 g de PEG":"13,125 g de PEG"),"PEG por peso e idade",[w,i,c,t]);
    verificar(!!motivoReceita(m,true,w,i,n)===(qtd!==1),"PEG, duas tomadas exigem confirmação",[w,i,t]);
    if(qtd===2){
      medidasConfirmadas[n]=medidaFracionada(m,w,i).id;
      verificar(!motivoReceita(m,true,w,i,n),"PEG, número de tomadas",w);delete medidasConfirmadas[n];
    }
  }
});

executar();
