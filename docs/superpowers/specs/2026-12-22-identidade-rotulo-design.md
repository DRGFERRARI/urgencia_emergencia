# Identidade visual "Rótulo" — desenho

**Data:** 22/12/2026. **Aprovado por Gabriel** no cartão de decisão da thread "Criar identidade visual exclusiva do app" (opção "A, Rótulo"), depois de ver as telas reais do app nas três direções (comparação: https://claude.ai/artifact/LBFJ9p7Yyh4UFHAtmdVkpi).

## Para quê
Gabriel vai compartilhar o app com os colegas do pronto-socorro e quer que ele tenha cara própria, "sem parecer mais um site criado em um dia por IA". O uso principal é o computador do consultório (tela de 1366 px, sala clara); o celular vem em segundo lugar.

## O que é
A etiqueta de ampola e de seringa: preto sobre branco, cantos retos, letra estreita de sinalização, cor só como código.

- **Letra:** Barlow (texto) e Barlow Semi Condensed (títulos, rótulos, números), licença OFL 1.1, embutidas no arquivo com subconjunto próprio (só os caracteres que o app usa).
- **Cor como código:** faixa de 6 px no topo com a cor do modo (azul Adulto, verde Pediatria); faixa de 8 px na lateral do cartão com a cor da via (verde VO, laranja IM, roxo IV); amarelo sólido para aviso e vermelho sólido para perigo. O resto é tinta e papel.
- **Dose:** valor calculado em 64 px no computador (56 px no celular), preto, entre dois filetes; número e unidade em elementos separados, com a unidade menor. O texto não muda.
- **Formas:** cantos de 2 a 3 px, bordas de 1,5 px, sem sombra, botões de ação pretos em maiúsculas.
- **Marca:** "D/C" em retângulo preto no cabeçalho e na tela inicial do celular; ícone quadrado com D no alto à esquerda, C embaixo à direita e a barra em diagonal.
- **Temas:** claro e escuro, com a mesma lógica (no escuro a tinta é clara e o papel é quase preto).

## Não muda
Nenhuma dose, cálculo, texto clínico, nome comercial, regra de busca, ordem das telas ou caminho de navegação. Classes sempre visíveis no computador. Nada do paciente é gravado. O app continua sendo um arquivo só, sem pedir nada à rede.

## Anti-objetivos
- Texto de cartão diferente do atual, mesmo que só um espaço.
- Aviso clínico menos visível do que hoje.
- Qualquer pedido de rede (fonte, ícone) para a página abrir.
- Estouro lateral em 320, 1024 ou 1366 px.

## Caminhos considerados
1. **A "Rótulo"** (escolhido): maior contraste em monitor comum e sala clara; dose dobra de tamanho sem ocupar mais espaço; cor vira código.
2. **B "Monitor"** (painel escuro de leituras luminosas): melhor à noite, pior em sala clara; o modo claro perde a personalidade.
3. **C "Bulário"** (guia impresso com serifa): o mais elegante, mas serifa pequena perde nitidez em tela de 1366 px e a lista fica mais lenta de varrer.

## Decisões de quem implementa (minhas, não de Gabriel)
- O CSS novo entra como um bloco único no fim da folha de estilo ("Identidade Rótulo"), e os valores das cores substituem os antigos no lugar. É o mesmo CSS das telas que ele aprovou.
- Pesos embutidos: Barlow 400, 500, 600, 700 e Barlow Semi Condensed 600, 700 (cerca de 90 KB no arquivo).
- Símbolos que a Barlow não tem (α, β, κ, ₂, ₄, →, ☆, ★, ☾, ☀, ✓) continuam na letra do sistema.
- O valor digitável da infusão ("Dose desejada") não é partido em número e unidade, porque é reescrito a cada tecla.
- A marca é desenhada em SVG a partir dos contornos da Barlow Semi Condensed Bold, para não depender de fonte no ícone.
