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
          const s=card.querySelector('select[aria-label="Dose na receita"],select[aria-label="Opção da receita"]');
          verificar(op?.length>0 && s?.value==="-1" && !!motivoReceita(m,letra==="P",w,i,ch),nome+" exige escolha",m.nome);
          confirmacao++;
        }
        if(m.somenteReferencia)refs++;
      });
    });
  }
  verificar(TOPICOS.every(t=>!/\bUI?\b/.test(t.join(" "))),"unidades por extenso nos atalhos");
  verificar(TOPICOS.length===13&&TOPICOS.every(t=>FONTES_TOPICOS[t[0]]?.every(k=>!!FONTES_CLINICAS[k])),"fontes dos atalhos");
  verificar(aps===733&&codigos.size===510&&refs===17&&semSaida===31&&confirmacao===195,"cobertura",[aps,codigos.size,refs,confirmacao]);
  resultadoClinico.totais={cartoes:codigos.size,aps,urls:fontes.size,semSaida,confirmacao};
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
            Object.assign(cadPed,{etapa,k,dose,conf,paciente:idPacienteRenal()});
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
  verificar(outras>0&&mantidas>0&&retiradas===404,"via IM");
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
    ["P055",0,12.5,36,/15,625 MG \(5,2083 ML DA AMPOLA DL 3 MG\/ML COM PIRIDOXINA 5 MG\/ML\) IV.*10 ML.*2 MIN/,true],
    ["P055",0,24,72,/30 MG \(10 ML DA AMPOLA DL 3 MG\/ML COM PIRIDOXINA 5 MG\/ML\) IV/,false],
    ["P087",0,3.5,2,/0,035 MG \(0,035 ML.*1 MG\/ML\) IM.*SEM DILUIR.*GRADUAÇÃO/,true],
    ["P088",0,3.5,2,/0,035 MG \(0,35 ML.*0,1 MG\/ML\) IV/,false],
    ["P097",0,7,10,/0,2333 ML/,true],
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
executar();
