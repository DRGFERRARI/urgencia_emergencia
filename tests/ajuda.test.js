/* Primeiros passos. Só dados fictícios. Nunca abre WhatsApp nem envia mensagens.
   node tests/ajuda.test.js [entrada|tutorial|compartilhar|ajuda|retorno] */
const {chromium, webkit} = require("playwright");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
const url = process.env.URL_TESTE || pathToFileURL(path.resolve(__dirname,"../index.html")).href;
const motor = process.env.WEBKIT ? webkit : chromium;
const casos=[];
function caso(grupo,nome,opcoes,teste) { casos.push({grupo,nome,opcoes,teste}); }
// Os materiais são estáticos e iguais nas duas entradas, mesmo com atendimento aberto.
async function conferirGuias(p,ok,igual){
  const links=p.locator("#central .guiaDocumento a");
  igual(await links.count(),2,"oferecer PDF e imagem");
  const formatos=[
    ["guiaRapido","guia-rapido.pdf","Dose e Conduta - Guia rápido para o plantão.pdf",/PDF/i],
    ["guiaWhatsApp","guia-whatsapp.png","Dose e Conduta - Guia para WhatsApp.png",/imagem para WhatsApp/i]
  ];
  for(const [id,arquivo,nome,rotulo] of formatos){
    const link=p.locator("#"+id);
    igual(await link.getAttribute("href"),publico+arquivo,"somente o endereço público do material");
    igual(await link.getAttribute("download"),nome,"nome do arquivo");
    ok(rotulo.test(await link.innerText())&&await link.isVisible(),"rótulo do guia");
    ok((await link.getAttribute("rel")).includes("noreferrer"),"privacidade do link");
    const r=await link.boundingBox();
    ok(r.height>=44&&r.x>=-1&&r.x+r.width<=p.viewportSize().width+1,"alvo de toque do guia");
  }
  if(url.startsWith("file:"))ok(/internet|conexão/i.test(await p.innerText(".guiaDocumento")),"conexão do guia offline");
}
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
    igual(await p.textContent("#perfilExemplo"),perfil==="ped"?"Perfil Pediatria":"Perfil Adulto");
    ok(/mudar de aba mantém o perfil/i.test(await p.textContent("#respostaExemplo")),"o exemplo confundiu aba e perfil");
    const corAtiva=await p.locator('#exemplo [aria-pressed=true]').evaluate(async b=>{
      await Promise.all(b.getAnimations().map(a=>a.finished));
      return getComputedStyle(b).color;
    });
    if (cor==="dark" && perfil==="adu") igual(corAtiva,"rgb(143, 176, 255)","código visual de Adulto");
    await proximo(2);await acao("preencher");
    ok((await p.innerText("#exemplo")).includes(perfil==="ped"?"20 kg":"70 kg"),"perfil escolhido");
    if(perfil==="adu")ok(/42 anos/.test(await p.innerText("#exemplo"))&&!/idade no perfil|faixa do atendimento/i.test(await p.innerText("#central")),"dados visíveis em Adulto");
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
  ok(await p.isVisible("#compartilharApp"),"atalho ausente");
  await p.fill("#peso","27,83");await p.fill("#idade","9");
  await p.click("#modoFicha");await p.fill("#f-subj","FICHA-APENAS-NESTA-ABA");
  const antes=await estado(p);
  await p.click("#compartilharApp");await aberto(p);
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
  await conferirGuias(p,ok,igual);
  await dimensoes(p,igual);await p.click("#fecharCentral");await fechado(p);
  igual(await estado(p),antes,"ficha alterada");
  igual(await p.evaluate(()=>document.activeElement.id),"compartilharApp");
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
  ok(await p.isVisible("#compartilharApp"),"atalho");
  await p.click("#compartilharApp");await p.click("#compartilharSistema");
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
  await p.click("#compartilharApp");ok(!await p.isVisible("#compartilharSistema"),"conteúdo não aceito");
  await p.click("#copiarLink");igual(await p.evaluate(()=>window.teste),[publico]);
  igual(await p.innerText("#estadoCompartilhar"),"Link copiado.");
  await dimensoes(p,igual);
});
for(const [w,h,cor] of [[320,568,"light"],[430,865,"dark"],[1366,800,"light"]]){
  caso("ajuda","acesso direto com busca em "+w,{w,h,cor,sufixo:"#ajuda"},async(p,ok,igual)=>{
    ok(await p.isVisible("#central[open][data-pagina=ajuda]"),"página por link direto");
    igual(await p.title(),"Como usar · Dose e Conduta");
    ok(!await p.isVisible("#boasVindas"),"convite duplicado");
    const principal=await p.locator("#central").boundingBox();
    ok(principal.width>=w-2 && principal.height>=h-2,"página não ocupa a tela");
    const texto=await p.textContent("#central");
    for(const item of ["Pediatria","Adulto","kg","meses","Escalas","Novo","Fontes e critérios da dose",
        "+ Conduta","+ Receita","offline","Fixados","tema","511","23/12/2026","24/12/2026","validação clínica independente","privacidade"]){
      ok(texto.toLowerCase().includes(item.toLowerCase()),"tópico "+item);
    }
    const versao=await p.getAttribute('meta[name=version]',"content");
    ok(texto.includes(versao) && !versao.endsWith("23-r2"),"versão não atualizada");
    igual(await p.getAttribute("#revisoesAjuda","href"),await p.getAttribute('footer a[href*="REVISAO.md"]',"href"));
    igual(await p.getAttribute("#contatoAjuda","href"),await p.getAttribute("#contato","href"));
    igual(await p.getAttribute("#guiaRapido","href"),publico+"guia-rapido.pdf");
    await conferirGuias(p,ok,igual);
    const qtd=await p.locator("#topicosAjuda details").count();
    ok(qtd>=8,"poucos tópicos");
    await dimensoes(p,igual);
    const filtro=p.locator("#buscarAjuda");
    await filtro.fill("trocar de paciente");
    ok(/Usar perfil Adulto/.test(await p.innerText("#topicosAjuda"))&&/Cancelar/.test(await p.innerText("#topicosAjuda")),"falta distinguir aba, correção e troca de paciente");
    await filtro.fill("Clomipramina");
    ok(/Anafranil SR/i.test(await p.innerText("#topicosAjuda"))&&/liberação prolongada/i.test(await p.innerText("#topicosAjuda")),"identificação da apresentação");
    await filtro.fill("prévia");
    ok(/\+ Receita/.test(await p.innerText("#topicosAjuda")),"passo para incluir a receita");
    await filtro.fill("Outros resultados na unidade");
    ok(/Ficha/.test(await p.innerText("#topicosAjuda")),"abrir um cartão pela Ficha");
    await filtro.fill("Tramadol");
    ok(/controle especial/i.test(await p.innerText("#topicosAjuda"))&&/copiar conjunto/i.test(await p.innerText("#topicosAjuda")),"receita e exceções");
    await filtro.fill("Informar idade");
    ok(/topo/i.test(await p.innerText("#topicosAjuda"))&&!/após informar o peso/.test(texto),"idade acessível sem peso");
    await filtro.fill("DILUICAO");
    ok(await p.locator("#limparAjuda").evaluate(b=>{
      const r=document.createRange();r.selectNodeContents(b);return r.getClientRects().length===1;
    }),"botão Limpar quebrou a palavra");
    const achados=await p.locator("#topicosAjuda details:visible").count();
    ok(achados>0&&achados<qtd,"pesquisa sem acentos");
    ok(/diluição/i.test(await p.innerText("#topicosAjuda")),"resposta escondida");
    await filtro.fill("ALGO-INEXISTENTE-EM-AJUDA");
    ok(await p.isVisible("#ajudaVazia"),"busca vazia");
    igual(await p.locator("#topicosAjuda details:visible").count(),0);
    await p.click("#limparAjuda");igual(await filtro.inputValue(),"");
    igual(await p.locator("#topicosAjuda details:visible").count(),qtd);
    await p.evaluate(()=>{for(const t of document.querySelectorAll("#topicosAjuda details")) t.open=true;});
    await dimensoes(p,igual);
    await p.click("#fecharCentral");await fechado(p);
    igual(new URL(p.url()).hash,"");igual(await p.title(),"Dose e Conduta");
    ok(!/ALGO-INEXISTENTE/.test(await p.evaluate(()=>JSON.stringify([history.state,localStorage,sessionStorage]))),"busca persistida");
    await p.click("#modoAdu");await p.click("#modoEsc");
    await p.goBack();await p.waitForFunction(()=>modoApp==="adu");
  });
}
caso("ajuda","gesto Voltar e retorno do compartilhamento",{w:375,h:667,cor:"dark"},async(p,ok,igual)=>{
  await p.fill("#peso","22,75");await p.fill("#idade","60");await p.selectOption("#idadeUn","m");
  await p.fill("#busca","dipirona");
  await p.locator("#lista button:visible").filter({hasText:"Dipirona oral"}).first().click();
  await p.locator("#det select").first().selectOption({index:1});
  const antes=await estado(p);
  await p.click("#comoUsar");
  ok(await p.isVisible("#buscarAjuda"),"ajuda pela página atual");
  await p.fill("#buscarAjuda","FICHA");const qtd=await p.locator("#topicosAjuda details:visible").count();
  await p.click("#compartilharAjuda");
  igual(new URL(p.url()).hash,"#compartilhar");
  await p.click("#fecharCentral");
  await p.locator("#buscarAjuda").waitFor();igual(await p.inputValue("#buscarAjuda"),"FICHA","perdeu a pesquisa de ajuda");
  igual(await p.evaluate(()=>document.activeElement.id),"compartilharAjuda","foco ao sair do compartilhamento");
  await p.click("#abrirTutorial");await p.click("#avancarTutorial");
  await p.goBack();await p.locator("#buscarAjuda").waitFor();
  igual(await p.inputValue("#buscarAjuda"),"FICHA");
  igual(await p.locator("#topicosAjuda details:visible").count(),qtd);
  await p.goBack();await fechado(p);
  igual(await estado(p),antes,"alterou o cartão original");
  await p.goBack();await p.waitForFunction(()=>!document.querySelector("#det"));
  igual(await p.inputValue("#busca"),"dipirona","retorno à lista");
});
caso("ajuda","teclado e tamanhos de toque",{w:320,h:568},async(p,ok,igual)=>{
  await p.click("#irDireto");await p.focus("#comoUsar");await p.keyboard.press("Enter");
  ok(await p.isVisible("#buscarAjuda"),"ajuda pelo teclado");
  await p.keyboard.press("/");ok(await p.evaluate(()=>!!document.activeElement.closest("#central")),"atalho fora da ajuda");
  await p.focus("#buscarAjuda");await p.keyboard.type("offline");igual(await p.inputValue("#buscarAjuda"),"offline");
  for(let i=0;i<10;i++){
    await p.keyboard.press("Tab");
    ok(await p.evaluate(()=>!!document.activeElement.closest("#central")||document.activeElement===document.body),"foco saiu para o atendimento");
  }
  const pequenos=await p.evaluate(()=>[...document.querySelectorAll("#central button,#central .btn,#central summary,#atalhosAjuda button")]
    .filter(n=>n.offsetHeight && n.offsetHeight<44).map(n=>[n.textContent.trim(),n.offsetHeight]));
  igual(pequenos,[],"alvo pequeno");
  await p.focus("#buscarAjuda");await p.keyboard.press("Escape");
  ok(await p.isVisible("#buscarAjuda"),"o primeiro Esc fecha sem limpar a busca");
  igual(await p.inputValue("#buscarAjuda"),"","Esc da pesquisa");
  await p.keyboard.press("Escape");await fechado(p);igual(await p.evaluate(()=>document.activeElement.id),"comoUsar");
  await p.keyboard.press("/");igual(await p.evaluate(()=>document.activeElement.id),"busca");
});
caso("ajuda","links internos e externos na cópia local",{w:1024,h:740},async(p,ok,igual)=>{
  if(!url.startsWith("file:"))return;
  await p.context().setOffline(true);
  await p.click("#comoUsar");ok(await p.isVisible("#buscarAjuda"),"ajuda offline");
  ok(/conexão|internet/i.test(await p.innerText("#central")),"limites offline");
  await p.click("#abrirTutorial");await p.click("#avancarTutorial");
  await p.click("#pularTutorial");await p.locator("#buscarAjuda").waitFor();
  await p.click("#fecharCentral");await fechado(p);
  await p.fill("#peso","20");igual(await p.inputValue("#peso"),"20");
});
caso("ajuda","tela larga sem deslocar o alerta de peso",{w:1024,h:720},async(p,ok,igual)=>{
  await p.click("#irDireto");
  ok(await p.isVisible('#det .pedirDado [aria-controls="peso"]')&&!await p.isVisible("#alertas .alert"),"pedido de peso ausente ou duplicado");
  await p.fill("#busca","PCR");
  await p.waitForSelector("#alertas .alert");
  const y=await p.evaluate(()=>[$("alertas").firstElementChild,$("atalhosAjuda")].map(e=>e.getBoundingClientRect().top));
  ok(Math.abs(y[0]-y[1])<3,"espaço entre os atalhos e o alerta");
  await p.fill("#peso","188");
  ok(await p.isVisible("#alertas .alert.danger"),"alerta encoberto");
  await dimensoes(p,igual);
});
caso("ajuda","paisagem com apenas 320 px de altura",{w:740,h:320,cor:"dark"},async(p,ok,igual)=>{
  await p.click("#compartilharApp");await p.click("#abrirQR");
  const noQuadro=await p.evaluate(()=>{
    const c=$("conteudoCentral").getBoundingClientRect(),q=$("qrSite").getBoundingClientRect();
    return q.top>=c.top && q.bottom<=c.bottom && q.width>=148;
  });
  ok(noQuadro,"QR não cabe inteiro na área visível");
  await p.click("#fecharCentral");await fechado(p);
  await p.click("#comoUsar");await p.click("#abrirTutorial");
  const fim=await p.locator("#avancarTutorial").boundingBox();
  ok(fim.y+fim.height<=320,"botão fora da tela");
  await p.click('[data-acao="adu"]');await p.click("#avancarTutorial");
  igual(await p.textContent("#passoAtual"),"Passo 2 de 8");
});
caso("ajuda","sem acesso de escrita no histórico",{w:390,iniciar:()=>{
  history.pushState=()=>{throw new DOMException("não permitido","SecurityError")};
}},async(p,ok,igual)=>{
  await p.fill("#peso","20");await p.click("#comoUsar");await p.fill("#buscarAjuda","offline");
  await p.click("#abrirTutorial");await p.click("#pularTutorial");
  ok(await p.isVisible("#buscarAjuda"),"não voltou à ajuda sem histórico");
  igual(await p.inputValue("#buscarAjuda"),"offline");
  await p.click("#fecharCentral");await fechado(p);
  igual(await p.inputValue("#peso"),"20");
});
caso("entrada","convite sem chamar teclado e acesso por fragmento na mesma aba",{w:390,h:780},async(p,ok,igual)=>{
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  ok(!await p.evaluate(()=>/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)),"campo tomou foco antes da escolha");
  for(const hash of ["tutorial","ajuda","compartilhar"]){
    await p.goto(url+"#"+hash,{timeout:20000});
    await p.waitForFunction(id=>document.querySelector("#central")?.dataset.pagina===id,hash);
    igual(await p.evaluate(()=>document.activeElement.id),"tituloCentral","foco no link "+hash);
  }
});
caso("entrada","foco ao entrar pelo link de compartilhamento",{w:1024,h:768,sufixo:"#compartilhar"},async(p,ok,igual)=>{
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  igual(await p.evaluate(()=>document.activeElement.id),"tituloCentral","âncora sob o painel");
});
caso("retorno","não reconstruir cartão nem fechar as fontes consultadas",{w:375,h:667},async(p,ok,igual)=>{
  await p.fill("#peso","20");await p.fill("#idade","6");await p.fill("#busca","dipirona");
  await p.locator("#lista button:visible").filter({hasText:"Dipirona oral"}).first().click();
  await p.locator("#det .referenciaDados summary").first().click();
  const det=await p.locator("#det").elementHandle();
  await p.click("#comoUsar");await p.click("#fecharCentral");await fechado(p);
  ok(await det.evaluate(d=>d===$("det") && d.querySelector(".referenciaDados").open),"cartão recriado ou fontes fechadas");
  await p.locator("#lista button:visible").filter({hasText:"Dipirona oral"}).first().click();
  igual(await p.locator("#det").count(),0,"cartão não recolhido no início");
  await p.click("#compartilharApp");await p.click("#fecharCentral");await fechado(p);
  igual(await p.locator("#det").count(),0,"reabriu cartão recolhido");
});
caso("retorno","manter edição após revisar a conduta",{w:390,h:844},async(p,ok,igual)=>{
  await p.click("#modoAdu");await p.fill("#peso","70");await p.fill("#busca","dipirona");
  await p.locator("#lista button:visible").filter({hasText:"Dipirona injetável"}).first().click();
  await p.locator("#det button").filter({hasText:"+ Conduta"}).first().click();
  await p.locator("#det .revisarFicha").first().click();
  await p.click("#editarCampos");await p.fill("#f-subj","EXEMPLO-FICTICIO-DE-EDICAO");
  ok(!await p.isVisible("#painel.aberto"),"painel já aberto");
  await p.click("#comoUsar");await p.click("#abrirTutorial");await p.click("#pularTutorial");
  await p.locator("#buscarAjuda").waitFor();await p.click("#fecharCentral");await fechado(p);
  ok(!await p.isVisible("#painel.aberto"),"reabriu a revisão sobre a edição em curso");
  igual(await p.inputValue("#f-subj"),"EXEMPLO-FICTICIO-DE-EDICAO");
});
caso("retorno","avançar do navegador durante busca em andamento",{w:1280},async(p,ok,igual)=>{
  await p.click("#modoAdu");await p.click("#comoUsar");await p.click("#fecharCentral");await fechado(p);
  await p.evaluate(()=>{
    $("busca").value="dipirona";
    $("busca").dispatchEvent(new Event("input",{bubbles:true}));
    history.forward();
  });
  await p.locator("#buscarAjuda").waitFor();
  await p.waitForTimeout(240); // Supera os 150 ms do atraso da busca.
  igual(await p.evaluate(()=>history.state),{apoio:true},"busca substituiu a entrada da ajuda");
  await p.click("#fecharCentral");await fechado(p);
  igual(await p.inputValue("#busca"),"dipirona");
  ok(/dipirona/i.test(await p.innerText("#lista")),"busca não aplicada");
  igual(new URL(p.url()).hash,"");
});
caso("retorno","várias posições de uma vez no histórico",{w:390},async(p,ok,igual)=>{
  await p.click("#modoAdu");await p.click("#modoFicha");await p.click("#comoUsar");await p.click("#abrirTutorial");
  await p.evaluate(()=>history.go(-3));await fechado(p);
  igual(await p.evaluate(()=>[history.state.m,modoApp]),["adu","adu"],"não respeitou o destino do histórico");
  ok(await p.isVisible("#busca"),"permaneceu na ficha");
});
rodar().catch(e=>{console.error(e.message);process.exitCode=1;});
