/* Primeiros passos. Só dados fictícios. Nunca abre WhatsApp nem envia mensagens.
   node tests/ajuda.test.js [entrada|tutorial|compartilhar|ajuda] */
const {chromium, webkit} = require("playwright");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor = process.env.WEBKIT ? webkit : chromium;
const casos=[];
function caso(grupo,nome,opcoes,teste) { casos.push({grupo,nome,opcoes,teste}); }
async function rodar() {
  const b=await motor.launch();
  let n=0, erros=0;
  try {
    for (const {nome,grupo,opcoes,teste} of casos.filter(x=>!process.argv[2]||process.argv[2]===x.grupo)) {
      const {w=390,h=800,cor="light",iniciar,sufixo=""}=opcoes;
      const p=await b.newPage({viewport:{width:w,height:h},colorScheme:cor,locale:"pt-BR",hasTouch:w<980,isMobile:w<980});
      const falhas=[],externos=[];
      p.setDefaultTimeout(3300);
      p.on("pageerror",e=>falhas.push(e.message));
      await p.route("**/*",r=>{
        const a=new URL(r.request().url());
        if(a.protocol==="https:" && a.hostname!==new URL(url).hostname){externos.push(a.hostname);return r.abort();}
        return r.continue();
      });
      const ok=(cond,msg)=>{n++;assert.ok(cond,msg);};
      const igual=(a,b,msg)=>{n++;assert.deepStrictEqual(a,b,msg);};
      try {
        if(iniciar)await p.addInitScript(iniciar);
        await p.goto(url+sufixo,{timeout:25000});
        await p.evaluate(()=>document.fonts.ready);
        await teste(p,ok,igual);
        igual(falhas,[],"erro do aplicativo");
        igual(externos,[],"requisição externa inesperada");
        console.log("ok",grupo,nome);
      } catch(e) {
        erros++;console.error("FALHA",grupo,nome,e.stack.slice(0,1100));
      } finally {await p.close();}
    }
  } finally {await b.close();}
  if(!n||erros)throw Error(erros+" cenários falharam. "+n+" verificações executadas.");
  console.log("OK",n,"verificações de ajuda e compartilhamento em",motor.name());
}
const fechado=p=>p.locator("#central").waitFor({state:"detached"});
const aberto=p=>p.locator("#central[open]").waitFor();
async function dimensoes(p,igual) {
  const excede=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll("#central, #central *, #boasVindas, #atalhosAjuda")]
    .filter(x=>x.clientWidth>0 && x.scrollWidth>x.clientWidth+2 && !x.matches("input,option,select,svg,svg *"))
    .map(x=>[x.id||x.className||x.localName,x.clientWidth,x.scrollWidth]));
  igual(excede,[],"conteúdo cortado ou rolagem horizontal");
}
const estado=p=>p.evaluate(()=>({
  modo:modoApp, valores:["peso","idade","idadeUn","busca","rxTexto"].map(id=>$(id).value),
  formulario:[...document.querySelectorAll("#lista input,#lista textarea,#lista select")].map(i=>[i.value,i.checked]),
  ficha:JSON.stringify(ficha),tema:document.documentElement.dataset.tema,
  local:JSON.stringify(localStorage),sessao:JSON.stringify(sessionStorage),
  caso:$("casoAtual").textContent,lista:$("lista").innerText,alertas:$("alertas").innerText
}));
caso("entrada","boas-vindas opcionais e dispensa permanente",{w:320,h:568},async(p,ok,igual)=>{
  ok(await p.isVisible("#boasVindas"),"faltou a apresentação de primeiro acesso");
  const txt=await p.textContent("#boasVindas");
  for(const s of ["Bem-vindo ao Dose e Conduta","Conhecer o aplicativo","Ir direto ao aplicativo"])ok(txt.includes(s),s);
  ok(await p.isVisible("#peso")&&await p.isVisible("#alertas"),"não cobrir o atendimento");
  await dimensoes(p,igual);
  await p.click("#irDireto");
  ok(!await p.isVisible("#boasVindas"),"dispensa");
  await p.reload({timeout:25000});
  ok(!await p.isVisible("#boasVindas"),"repetiu o convite");
  ok(await p.isVisible("#comoUsar"),"ajuda permanente");
});
caso("entrada","digitar no atendimento dispensa a apresentação",{w:1366},async(p,ok,igual)=>{
  ok(await p.isVisible("#boasVindas"),"primeira visita");
  await p.fill("#peso","21,5");
  ok(!await p.isVisible("#boasVindas"),"ainda visível durante uso");
  igual(await p.inputValue("#peso"),"21,5");
  await p.reload({timeout:25000});ok(!await p.isVisible("#boasVindas"),"repetiu na recarga");
});
caso("entrada","já havia preferências",{iniciar:()=>localStorage.setItem("tema","escuro")},async(p,ok,igual)=>{
  ok(!await p.isVisible("#boasVindas"),"usuário recorrente");
  igual(await p.getAttribute("html","data-tema"),"escuro");
  ok(await p.isVisible("#comoUsar"),"ajuda indisponível");
});
caso("entrada","armazenamento bloqueado",{iniciar:()=>{
  for(const k of ["localStorage","sessionStorage"])Object.defineProperty(window,k,{get(){throw new DOMException("negado","SecurityError")}});
}},async(p,ok,igual)=>{
  ok(await p.isVisible("#boasVindas"),"primeiro acesso");
  await p.click("#conhecer");await aberto(p);await p.click("#pularTutorial");await fechado(p);
  ok(!await p.isVisible("#boasVindas"),"boas-vindas voltaram após pular");
  await p.fill("#peso","24");igual(await p.inputValue("#peso"),"24");
});
const simularCopia=()=>{window.copias=[];Object.defineProperty(navigator,"clipboard",{value:{writeText:async v=>window.copias.push(v)},configurable:true});};
for(const [w,h,cor,perfil] of [[320,568,"light","ped"],[390,740,"dark","adu"],[1366,830,"light","ped"]]){
  caso("tutorial","oito passos em "+w,{w,h,cor,iniciar:simularCopia},async(p,ok,igual)=>{
    const antes=await estado(p);
    await p.click("#conhecer");await aberto(p);
    igual(new URL(p.url()).hash,"#tutorial");
    const acao=async id=>p.click('#exemplo [data-acao="'+id+'"]');
    const inicio=await p.locator("#avancarTutorial").boundingBox();
    const conferir=async i=>{
      const r=await p.locator("#avancarTutorial").boundingBox();
      ok(r.y+r.height<=h && Math.abs(inicio.y-r.y)<2,"controle saltou no passo "+i+" ("+inicio.y+" → "+r.y+")");
      igual(await p.textContent("#passoAtual"),"Passo "+i+" de 8");
      ok(/fictício/i.test(await p.innerText("#central")),"identificação da simulação");
      ok(await p.isVisible("#pularTutorial"),"saída no passo "+i);
      ok(!/\d\s*(?:mg|mcg|mL|UI)\b/.test(await p.innerText("#central")),"dose utilizável em simulação");
      await dimensoes(p,igual);
    };
    const proximo=async i=>{await p.click("#avancarTutorial");await conferir(i);};
    await conferir(1);
    await acao(perfil);igual(await p.getAttribute('#exemplo [data-acao="'+perfil+'"]',"aria-pressed"),"true");
    const corAtiva=await p.locator('#exemplo [aria-pressed=true]').evaluate(async b=>{
      await Promise.all(b.getAnimations().map(a=>a.finished));
      return getComputedStyle(b).color;
    });
    if (cor==="dark" && perfil==="adu") igual(corAtiva,"rgb(143, 176, 255)","código visual de Adulto");
    await proximo(2);await acao("preencher");
    ok((await p.innerText("#exemplo")).includes(perfil==="ped"?"20 kg":"70 kg"),"perfil escolhido");
    await proximo(3);await acao("buscar");
    ok(/Dipirona/.test(await p.innerText("#exemplo")),"resultado da busca");
    await p.click("#voltarTutorial");await conferir(2);
    ok((await p.innerText("#exemplo")).includes(perfil==="ped"?"20 kg":"70 kg"),"perdeu exercício");
    await proximo(3);await proximo(4);
    await p.selectOption("#formaExemplo",{index:1});await acao("fontes");
    ok(/bula/i.test(await p.innerText("#respostaExemplo")),"fontes");
    await proximo(5);await acao("receita");ok(/domiciliar/i.test(await p.innerText("#respostaExemplo")),"receita");
    await acao("conduta");ok(/ficha/i.test(await p.innerText("#respostaExemplo")),"conduta");
    await proximo(6);await acao("revisar");await acao("copiar");
    ok(/simula|copiado/i.test(await p.innerText("#respostaExemplo")),"cópia simulada");
    await proximo(7);await acao("escala");ok(/Glasgow/.test(await p.innerText("#exemplo")),"escala");
    await proximo(8);
    for(const k of ["fixar","tema","offline","novo"]){await acao(k);ok((await p.innerText("#respostaExemplo")).length>10,k);}
    igual(await p.textContent("#avancarTutorial"),"Concluir");
    await p.click("#avancarTutorial");await fechado(p);
    igual(await p.evaluate(()=>window.copias),[],"tutorial usou área de transferência");
    igual(new URL(p.url()).hash,"");
    igual(await estado(p),antes,"atendimento mudou");
    igual(await p.title(),"Dose e Conduta");
    ok(!await p.isVisible("#boasVindas"),"fim da apresentação");
  });
}
caso("tutorial","link público, histórico e atalho global",{sufixo:"#tutorial",w:1024},async(p,ok,igual)=>{
  ok(await p.isVisible("#central[open]"),"link direto não abriu");
  ok(!await p.isVisible("#boasVindas"),"convite duplicado");
  await p.keyboard.press("/");
  ok(await p.evaluate(()=>document.activeElement.closest("#central")!=null),"atalho focou busca real");
  await p.keyboard.press("Escape");await fechado(p);
  igual(new URL(p.url()).hash,"");igual(await p.inputValue("#busca"),"");
  await p.click("#modoFicha");await p.fill("#f-subj","CASO-FICTICIO-47");
  const antes=await estado(p);
  await p.click("#comoUsar");await aberto(p);
  if(await p.isVisible("#abrirTutorial"))await p.click("#abrirTutorial");
  await p.click("#avancarTutorial");await p.click('[data-acao="preencher"]');
  await p.goBack();await p.waitForFunction(()=>location.hash!=="#tutorial");
  if(await p.isVisible("#central"))await p.goBack();
  await fechado(p);
  igual(await estado(p),antes,"Voltar modificou a ficha");
  await p.goForward();await aberto(p);await p.keyboard.press("Escape");await fechado(p);
  igual(await estado(p),antes,"avançar modificou a ficha");
  igual(await p.evaluate(()=>document.activeElement.id),"comoUsar","foco ao voltar");
});
caso("tutorial","busca pendente e texto editado",{w:1280},async(p,ok,igual)=>{
  await p.fill("#peso","20");await p.fill("#idade","6");
  await p.fill("#rxTexto","TEXTO-EDITADO-FICTICIO");
  await p.evaluate(()=>{$("busca").value="dipirona";$("busca").dispatchEvent(new Event("input",{bubbles:true}));$("comoUsar").click();});
  await aberto(p);await p.waitForTimeout(230);await p.goBack();await fechado(p);
  igual(await p.inputValue("#busca"),"dipirona");igual(await p.inputValue("#rxTexto"),"TEXTO-EDITADO-FICTICIO");
  ok(/dipirona/i.test(await p.innerText("#lista")),"busca perdida");
  igual(new URL(p.url()).hash,"");
});
const publico="https://doseeconduta.com.br/";
const simularSistema=()=>{
  window.saidas=[];
  const grava=(chave,dado)=>window.saidas.push([chave,dado]);
  Object.defineProperties(navigator,{
    clipboard:{value:{writeText:async t=>grava("link",t)}},
    share:{value:async d=>grava("sistema",d)},
    canShare:{value:d=>!!d.url}
  });
};
caso("compartilhar","privacidade com uma ficha preenchida",{w:390,h:780,cor:"dark",iniciar:simularSistema,sufixo:"?origem=TESTE-PRIVADO"},async(p,ok,igual)=>{
  ok(await p.isVisible("#compartilhar"),"atalho ausente");
  await p.fill("#peso","27,83");await p.fill("#idade","9");
  await p.click("#modoFicha");await p.fill("#f-subj","FICHA-APENAS-NESTA-ABA");
  const antes=await estado(p);
  await p.click("#compartilhar");await aberto(p);
  igual(new URL(p.url()).hash,"#compartilhar");
  igual(await p.inputValue("#linkPublico"),publico);
  igual(await p.evaluate(()=>window.saidas),[],"não contatar ninguém automaticamente");
  ok(!/FICHA-APENAS|27[.,]83|TESTE-PRIVADO/.test(await p.locator("#central").evaluate(d=>d.outerHTML)),"vazamento no conteúdo");
  const whatsapp=new URL(await p.getAttribute("#compartilharWhats","href"));
  igual(whatsapp.origin,"https://wa.me");
  igual([...whatsapp.searchParams.keys()],["text"]);
  const msg=whatsapp.searchParams.get("text");
  ok(msg.includes(publico)&&msg.includes("Como usar"),"convite sem link ou instrução");
  ok(!/FICHA-APENAS|27[.,]83|TESTE-PRIVADO|#compartilhar/i.test(msg),"vazamento no convite");
  igual(await p.getAttribute("#compartilharWhats","target"),"_blank");
  ok((await p.getAttribute("#compartilharWhats","rel")).includes("noreferrer"),"referrer");
  await p.click("#copiarLink");await p.click("#compartilharSistema");
  const saidas=await p.evaluate(()=>window.saidas);
  igual(saidas,[["link",publico],["sistema",{title:"Dose e Conduta",text:msg.replace(publico,"").trim(),url:publico}]]);
  ok(!/enviado|entregue/i.test(await p.innerText("#estadoCompartilhar")),"falsa confirmação");
  await p.click("#abrirQR");ok(await p.isVisible("#qrSite"),"QR invisível");
  ok((await p.getAttribute("#qrSite","src")).startsWith("data:image/png;base64,"),"QR depende de terceiro");
  ok(await p.locator("#qrSite").evaluate(i=>i.naturalWidth>=222),"resolução do QR");
  const opaco=await p.evaluate(()=>getComputedStyle($("central"),"::backdrop").backgroundColor);
  ok(/^rgb\(/.test(opaco),"dados visíveis atrás do QR");
  const link=await p.locator("#guiaRapido").evaluate(a=>a.href);
  igual(link,publico+"guia-rapido.pdf","destino do guia");
  await dimensoes(p,igual);await p.click("#fecharCentral");await fechado(p);
  igual(await estado(p),antes,"ficha alterada");
  igual(await p.evaluate(()=>document.activeElement.id),"compartilhar");
});
caso("compartilhar","acesso por link, dispositivo sem APIs",{w:320,h:568,sufixo:"#compartilhar",iniciar:()=>{
  for(const n of ["share","canShare","clipboard"])Object.defineProperty(navigator,n,{value:undefined});
}},async(p,ok,igual)=>{
  ok(await p.isVisible("#central[open]"),"painel do link");
  ok(!await p.isVisible("#compartilharSistema"),"opção incompatível");
  await p.click("#copiarLink");
  ok(/manual|selecione|selecionado/i.test(await p.innerText("#estadoCompartilhar")),"sem instrução manual");
  igual(await p.locator("#linkPublico").evaluate(i=>i.value.slice(i.selectionStart,i.selectionEnd)),publico);
  await p.click("#abrirQR");await dimensoes(p,igual);
  await p.click("#abrirQR");ok(!await p.isVisible("#qrSite"),"QR não recolheu");
  if(url.startsWith("file:"))ok(/internet|conexão/i.test(await p.innerText("#central")),"PDF externo sem aviso offline");
  await p.keyboard.press("Escape");await fechado(p);
  igual(new URL(p.url()).hash,"");ok(!await p.isVisible("#boasVindas"),"convite duplicado");
});
caso("compartilhar","cancelamento e permissão negada",{w:1200,iniciar:()=>{
  window.tentativa=0;
  Object.defineProperties(navigator,{
    share:{value:async()=>{throw new DOMException("teste",++window.tentativa===1?"AbortError":"NotAllowedError")}},
    canShare:{value:()=>true},
    clipboard:{value:{writeText:async()=>{throw new DOMException("teste","NotAllowedError")}}}
  });
}},async(p,ok,igual)=>{
  ok(await p.isVisible("#compartilhar"),"atalho");
  await p.click("#compartilhar");await p.click("#compartilharSistema");
  ok(/cancelado/i.test(await p.innerText("#estadoCompartilhar")),"cancelamento");
  await p.click("#compartilharSistema");
  ok(/copi|outra opção/i.test(await p.innerText("#estadoCompartilhar")),"rejeição do sistema");
  await p.click("#copiarLink");
  ok(!/link copiado/i.test(await p.innerText("#estadoCompartilhar")),"falsa confirmação");
  igual(await p.locator("#linkPublico").evaluate(i=>i.value.slice(i.selectionStart,i.selectionEnd)),publico);
  await p.goBack();await fechado(p);igual(new URL(p.url()).hash,"");
});
caso("compartilhar","prévia pública e cópia sem Web Share compatível",{w:360,h:658,iniciar:()=>{
  window.teste=[];
  Object.defineProperties(navigator,{
    share:{value:async()=>{throw Error("não abrir")}},canShare:{value:()=>false},
    clipboard:{value:{writeText:async v=>window.teste.push(v)}}
  });
}},async(p,ok,igual)=>{
  const meta=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map(t=>[t.getAttribute("property"),t.content])));
  igual(meta["og:url"],publico,"URL da prévia");
  igual(meta["og:image"],publico+"compartilhar.png");
  igual(meta["og:title"],"Dose e Conduta");
  ok(meta["og:description"].includes("plantão"),"descrição da prévia");
  await p.click("#compartilhar");ok(!await p.isVisible("#compartilharSistema"),"conteúdo não aceito");
  await p.click("#copiarLink");igual(await p.evaluate(()=>window.teste),[publico]);
  igual(await p.innerText("#estadoCompartilhar"),"Link copiado.");
  await dimensoes(p,igual);
});
rodar().catch(e=>{console.error(e.message);process.exitCode=1;});
