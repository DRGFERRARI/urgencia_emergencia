# Dose e Conduta · 1º de janeiro de 2027

**Versão 2027.01.01-r7** · QT corrigido (QTc) em adultos

### Uso no plantão

Em **Calculadoras**, abra **QTc** ou procure por “QT”, “QT corrigido”, “intervalo QT”, “QTc prolongado” ou pelo nome da fórmula. O cartão fica em **Cardiologia**, funciona sem rede e pode ser fixado pela estrela. A busca da Ficha também dá acesso ao cálculo.

- Use o **QT medido em ms** antes da correção e escolha uma das três entradas do mesmo ECG. Informe a frequência em bpm ou o intervalo RR que precede o complexo em ms ou segundos. Ao trocar a entrada, o cartão limpa só o segundo valor. Nenhuma frequência é importada dos sinais vitais.
- Para usar o cartão, confira o ritmo sinusal regular e estável, o QRS abaixo de 120 ms e o fim da onda T nítido. Não use em fibrilação atrial, variação importante do RR, QRS largo ou estimulação ventricular. O aplicativo não analisa o traçado. Cabe ao profissional conferir essas condições e a medida manual. [AHA, ACCF e HRS sobre a medição do QT](https://doi.org/10.1161/CIRCULATIONAHA.108.191096).
- A confirmação libera as quatro estimativas, a cópia e o envio explícito à Ficha, com horário opcional do ECG. Editar uma medida, o modo de entrada ou o horário exige nova conferência. O envio limpa o cartão. Uma segunda medida permite corrigir o último registro íntegro ou acrescentar um ECG. A verificação de duplicatas considera entradas equivalentes exatas com o mesmo horário. Texto livre exige revisão manual.
- O registro discrimina o QT medido, a FC ou o RR informado, os métodos e os alertas. A troca para um perfil incompatível bloqueia a cópia de registros vinculados e íntegros na sessão. O cartão não libera medicamentos nem altera a conduta ou a prescrição.

### Cálculo e referências

Com QT e QTc em ms, RR em segundos e FC em bpm, RR = 60 ÷ FC. Para RR medido em ms, o cartão divide a entrada por 1000. As fórmulas são as de [Bazett, Fridericia, Framingham e Hodges](https://doi.org/10.1161/JAHA.116.003264), conforme a [errata de Hodges publicada em 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6201387/).

| Método | QTc em ms |
| --- | --- |
| Bazett | QT ÷ √RR |
| Fridericia | QT ÷ ∛RR |
| Framingham | QT + 154 × (1 − RR) |
| Hodges | QT + 1,75 × (FC − 60) |

A [SBC, seção 9.1.1.5](https://www.scielo.br/j/abc/a/4QcQvX3T6kZBjNQLzrt5cXj/?lang=pt), orienta preferir métodos lineares abaixo de 60 ou acima de 90 bpm. Nessas frequências, Framingham e Hodges ficam destacados, com uma ressalva sobre Bazett. O cartão mostra como referência os limites superiores da SBC de 450 ms em homens e 470 ms em mulheres. Para comparar traçados, mantenha o mesmo método e a mesma derivação, conforme as [recomendações da AHA para monitorização hospitalar](https://doi.org/10.1161/CIR.0000000000000527).

O cartão sinaliza os métodos que produziram QTc inferior a 340 ms ou de pelo menos 500 ms. O segundo alerta segue a [atualização da Canadian Cardiovascular Society](https://pubmed.ncbi.nlm.nih.gov/37827588/). O valor isolado não confirma uma síndrome e a ausência de alerta não indica normalidade. Os alertas são decididos antes do arredondamento. A tela usa até uma casa decimal e indica quando esse arredondamento ocultaria a passagem por um limite de referência.

Os filtros de digitação cobrem QT de 180 a 1000 ms, FC de 30 a 200 bpm ou RR de 300 a 2000 ms (0,3 a 2 s). O cartão exige QT menor que o RR. São limites de uso desta ferramenta. Medidas fora desse escopo requerem avaliação direta do traçado.

A versão reúne 35 escalas e calculadoras. Os testes de software usam dados fictícios e telas emuladas. A revisão técnica independente não equivale a uma validação clínica ou a um teste em aparelho físico.

---

**Versão 2027.01.01-r6** · Cálcio corrigido pela albumina

### Consulta e registro

Em **Calculadoras**, abra **Cálcio corrigido** ou procure por “cálcio corrigido”, “hipocalcemia” ou “hipercalcemia” na busca da biblioteca ou da Ficha. A busca por “albumina” distingue os atalhos de cálcio e gasometria e evita sugerir nalbufina por semelhança de grafia. O cartão pode ser fixado pela estrela e funciona sem rede.

- Use o **perfil Adulto** e o cálcio total medido e a albumina da mesma coleta. Não insira o cálcio ionizado nem um resultado já corrigido. Confira cada unidade no laudo. A confirmação repete os valores e as unidades. Os avisos de possível troca de unidade ficam visíveis antes e depois da conferência. Ao mudar de unidade, o cartão limpa apenas o valor correspondente.
- Depois da conferência, o cartão exibe primeiro o cálcio total medido. A estimativa é apresentada separadamente. Abaixo de 3 g/dL de albumina, um aviso destaca o maior risco de erro na tela e no registro. Qualquer alteração dos campos ou do horário exige nova conferência.
- A cópia ou o envio à Ficha só ocorre por ação explícita. A linha inclui as medidas, as unidades, o resultado, as ressalvas e o horário, se informado. É possível corrigir o último envio íntegro ou registrar outra coleta. O envio conserva apenas as unidades do cartão para a próxima medida. **Limpar campos** restaura mg/dL e g/dL. A gasometria não compartilha dados com esta ferramenta. O cálculo não classifica a calcemia nem sugere prescrição.

### Fórmula e limites clínicos

O [PCDT do Ministério da Saúde para hipoparatireoidismo](https://www.gov.br/saude/pt-br/assuntos/pcdt/h/hipoparatireoidismo/view) descreve a correção do cálcio total pela albumina. Esta calculadora usa o ajuste convencional em mg/dL, somando ao cálcio total 0,8 × (4 − albumina em g/dL). Para cálcio em mmol/L, soma 0,02 × (40 − albumina em g/L). A unidade escolhida para o cálcio é preservada. O cartão ajusta a unidade da albumina para a fórmula e arredonda apenas a apresentação da estimativa, até duas casas decimais.

A partir de 4 g/dL ou 40 g/L de albumina, o app mantém apenas o cálcio medido. O [V Workshop Internacional sobre hiperparatireoidismo primário](https://doi.org/10.1002/jbmr.4677) descreve incerteza sobre a aplicação do fator acima dessa referência. Os limites de entrada, de 1 a 30 mg/dL ou 0,25 a 7,5 mmol/L para cálcio e de 0,1 a 8 g/dL ou 1 a 80 g/L para albumina, são filtros técnicos de digitação.

A correção pode mascarar hipocalcemia e não substitui o cálcio ionizado. [Desgagnés e colaboradores](https://pmc.ncbi.nlm.nih.gov/articles/PMC11751745/) observaram maior risco de classificação incorreta com albumina abaixo de 30 g/L. O [posicionamento de 2026 de IOF, IFCC e EFLM](https://www.eflm.eu/upload/publications/2075-2026-ClinChemLabMed-Cavalier-et-al.pdf) desaconselha o relato laboratorial rotineiro do cálcio corrigido. Priorize a medida direta do ionizado quando a conduta depender da calcemia ou a interpretação do total for pouco confiável, especialmente em doença crítica, distúrbios importantes do pH, doença renal avançada ou diálise.

A versão reúne 34 escalas e calculadoras. O reconhecimento das linhas vinculadas depende da preservação do texto na mesma sessão. Edições livres exigem revisão do profissional. Os testes de software usam dados fictícios. A revisão técnica não substitui validação clínica independente ou teste em aparelho físico.

---

**Versão 2027.01.01-r5** · Déficit de água livre em adultos

### Consulta e registro

Em **Calculadoras**, abra **Déficit de água livre** ou procure “água livre” ou “hipernatremia”. A ferramenta também está na busca da Ficha. É possível fixá-la pela estrela. Funciona sem rede.

- Informe o **Na⁺ medido**, o **peso atual** e escolha o fator de água corporal. Use o botão com o peso do atendimento para evitar redigitá-lo. A calculadora não altera o peso das prescrições. Se houver um peso inválido ou divergente, confira os dados na aba Adulto.
- Para copiar ou enviar, confira os dados e o contexto. A linha contém a estimativa, os valores de entrada, a referência, o fator, a água corporal total (ACT) e o horário, se informado. O envio libera os campos para uma nova coleta. Também é possível corrigir o último envio íntegro. Se o peso do atendimento mudar, a Ficha, a passagem e a transferência bloqueiam a cópia de linhas vinculadas com peso divergente. Confira o peso ou revise as medidas anteriores. O app reconhece as linhas enviadas ou copiadas nesta sessão enquanto o texto original está presente. Não interpreta alterações livres. A conduta e as prescrições permanecem intactas.
- Perfil Adulto obrigatório. A ferramenta destina-se a adultos não gestantes com hipernatremia por perda de água, sem ganho de sódio ou hiperglicemia relevante. Confira a glicemia antes de usar. A faixa de entrada é de 30 a 300 kg e o Na⁺ deve ser superior a 145 e no máximo 230 mEq/L. Os limites superiores são filtros de digitação.

### Como interpretar a estimativa

O déficit em litros corresponde à ACT × (Na⁺ medido ÷ 140 − 1). A referência teórica de **140 mEq/L** não é uma meta imediata. A estimativa exclui perdas insensíveis e perdas em curso. Não indica solução, volume a infundir, velocidade ou prazo de correção. Avalie causa, duração, hemodinâmica e função renal. Monitore o sódio em série. Veja a [equação 5 e as limitações discutidas por Yun, Baek e Kim](https://pmc.ncbi.nlm.nih.gov/articles/PMC10175862/).

A ACT em litros é o peso em kg multiplicado pelo fator escolhido. Adotamos os fatores da [revisão de Szczech no MDCalc](https://mdcalc.scholasticahq.com/article/154432-update-review-of-free-water-deficit-in-hypernatremia) de 0,60 para homens e 0,50 para mulheres, com 0,50 e 0,45, respectivamente, em idosos. Yun e colaboradores descrevem uma redução de cinco pontos percentuais com a idade, que resultaria em 0,55 para homens idosos. O app não deduz o fator pela idade. A composição corporal, o edema e a depleção importante podem reduzir a precisão. O arredondamento para até duas casas ocorre apenas na exibição.

A versão reúne 33 calculadoras. Os testes de software usam dados fictícios. A revisão técnica e as simulações de tela não substituem validação clínica independente ou teste em aparelho físico.

---

**Versão 2027.01.01-r4** · Dicionário CID-10

### Consulta no plantão

Na **Ficha**, toque em **CID-10** ao lado da hipótese diagnóstica. O dicionário também aparece nos atalhos de Pediatria, Adulto e Calculadoras. Use a estrela para fixá-lo. Procure um código com ou sem ponto, um termo com ou sem acento ou uma sigla. Na busca geral, digite um código ou escreva “CID” antes do termo. Na busca de medicamentos da Ficha pediátrica, use o próprio código ou o prefixo “CID” para abrir o dicionário. É possível navegar pelos 22 capítulos e pelos grupos.

- **Consultar e copiar.** Abra uma entrada para conferir o título, a edição de origem, os alertas e as subdivisões. **Copiar código** copia apenas o identificador com a pontuação. Se o navegador recusar a cópia, o campo permite selecionar o código manualmente.
- **Acrescentar à Ficha.** Confira a prévia e marque a confirmação. O código e a descrição são acrescentados ao texto da hipótese, sem substituir o que já foi escrito. A inclusão é bloqueada se o código já estiver no campo, se o perfil estiver incoerente ou se o atendimento mudar durante a conferência. A consulta não cria conduta, prescrição nem evento.
- **Limites.** As siglas e as descrições anteriores ajudam na localização. A escolha é sempre do profissional. Não há sugestão automática de diagnóstico nem verificação de todas as regras de inclusão, exclusão, óbito ou faturamento. Confira a versão que o serviço utiliza.
- **Privacidade.** A base está dentro do HTML. A busca e a navegação funcionam sem rede. O favorito guarda apenas o atalho do dicionário. Abrir os links das fontes exige conexão.

### Base brasileira e referências

A [tabela eletrônica de 2019 do CC BR-FIC, Ministério da Saúde](http://plataforma.saude.gov.br/cc-br-fic/#cid10Tabelas-2019) determina a presença e a situação dos **14.446 registros brasileiros**. São 14.364 ativos e 82 inativos. Ambos os totais incluem categorias. As 10 entradas adicionais dos [metadados da OMS de 2019](https://icdcdn.who.int/icd10/index.html) que não aparecem nessa tabela ficam restritas à consulta. Duas têm título na lista nacional de atualizações e oito conservam o título original em inglês.

- Os nomes completos e a hierarquia partem das [tabelas do DATASUS de 2008](http://www2.datasus.gov.br/cid10/V2008/descrcsv.htm). Na escolha do título, prevalecem as [descrições atualizadas pelo Ministério da Saúde, páginas 17 a 24](https://dive.saude.sc.gov.br/phocadownload/06-sistemas-informacoes/sim/manuais-protocolos/LISTA-ATUALIZACAO-CODIGOS-CID-10.pdf#page=17) e uma seleção da [lista de alterações de 2019/2020](http://plataforma.saude.gov.br/cc-br-fic/CID10-v2019-lista-codigos.xlsx). O gerador preserva a descrição anterior para comparação. A origem indicada em cada entrada se refere ao título. As faixas de navegação abrangem as categorias posteriores, inclusive O93 e U92.
- O [SIGTAP de dezembro de 2026](http://sigtap.datasus.gov.br/tabela-unificada/app/download.jsp) informa exclusivamente se o identificador consta nessa competência. A presença no SIGTAP pode coexistir com a inativação em outra tabela.
- Os registros inativos, as referências externas à tabela brasileira, O93 e suas subdivisões, U99 e as divergências de situação entre as tabelas brasileiras (I84, U06, U06.9, U80, U81 e U89) ficam apenas para consulta. Em Z91.7 há divergência de significado entre a lista de alterações brasileira e a OMS. O botão para consultar uma categoria relacionada nunca efetua uma troca de código.
- A Ficha tem um campo único de hipótese. Por segurança, o app permite consultar e copiar, sem inserir ali, as [manifestações com asterisco](https://dive.saude.sc.gov.br/phocadownload/06-sistemas-informacoes/sim/manuais-protocolos/CID%2010%20volume%202.pdf#page=33) e os códigos adicionais de [B95–B98](https://icd.who.int/browse10/2019/en/GetConcept?ConceptId=B95), [R65](https://icd.who.int/browse10/2019/en/GetConcept?ConceptId=R52), [U82–U85](https://icd.who.int/browse10/2019/en/GetConcept?ConceptId=U82), [Y90–Y98](https://icd.who.int/browse10/2019/en/GetConcept?ConceptId=Y95) e [U12.9](https://cdn.who.int/media/docs/default-source/classification/icd/covid-19/covid-19-coding-updates-3-4-combined.pdf?download=true#page=2). Quando há subdivisões nacionais, escolha o nível específico.
- **Créditos.** International Classification of Diseases, Tenth Revision (ICD-10), Sixth Edition, 2019. Geneva, World Health Organization, 2019. © OMS. [CC BY-ND 3.0 IGO](https://creativecommons.org/licenses/by-nd/3.0/igo/). Tradução da edição brasileira de 2008 pelo Centro Colaborador da OMS para a Classificação de Doenças em Português, FSP-USP, Edusp. A OMS não endossa o aplicativo.

O script `tools/gerar_cid10.py` registra os seis arquivos de origem e seus resumos SHA-256. Para conferir o HTML sem alterá-lo, use `python3 tools/gerar_cid10.py PASTA_DAS_FONTES --check` com as versões das dependências indicadas no script. A planilha principal é [PREVISAO_TABELA_CID10.xlsx](http://plataforma.saude.gov.br/cc-br-fic/PREVISAO_TABELA_CID10.xlsx). Os arquivos de preparação não são necessários para usar a versão offline.

O catálogo, as 32 calculadoras, os alertas e as proteções de dose, inclusive o bloqueio de receita automática de P071 entre 12 e 17 anos, foram preservados. Testes de software com dados fictícios e revisão técnica independente. Permanecem pendentes a validação clínica independente e o teste em iPhone físico.

**Versão 2027.01.01-r3** · Sódio corrigido e osmolaridade sérica

### Cálculos e registro

Na aba **Calculadoras**, na busca de Adulto ou na Ficha, procure “sódio corrigido”, “osmolaridade”, “osmolalidade” ou “tonicidade”. Use a estrela para fixar o cartão.

- Use o Na⁺ **medido** em mEq/L e a glicemia em mg/dL da mesma coleta. Para glicemia acima de 100 mg/dL, o cartão apresenta lado a lado as estimativas pelos fatores 1,6 e 2,4 por 100 mg/dL de glicose acima dessa referência. Até 100 mg/dL o cartão não aplica uma correção negativa.
- A [Sociedade Brasileira de Diabetes](https://diretriz.diabetes.org.br/manejo-da-sindrome-hiperglicemica-hiperosmolar-nao-cetotica-shhnc/) admite 1,6 em elevações menores e destaca 2,4 nas mais intensas. A [revisão de Ing e colaboradores](https://www.frontiersin.org/journals/medicine/articles/10.3389/fmed.2020.00477/full) discute o modelo de Katz. No [estudo de Hillier](https://pubmed.ncbi.nlm.nih.gov/10225241/), 2,4 foi a estimativa média e a relação foi não linear, sobretudo acima de 400 mg/dL. Mostramos as duas estimativas com o fator ao lado de cada valor e sem troca automática em um ponto de corte.
- Usamos a convenção clínica de **osmolalidade sérica estimada** em mOsm/kg. A efetiva equivale a 2 × Na⁺ medido + glicemia ÷ 18. Para estimar a total, some a ureia em mmol/L. O sódio corrigido não entra nessas contas. Consulte as [fórmulas da ADA](https://diabetesjournals.org/care/article/49/Supplement_1/S339/163925/16-Diabetes-Care-in-the-Hospital-Standards-of).
- **Ureia e BUN.** O texto brasileiro sobre hiperglicemia hiperosmolar apresenta a expressão “ureia” com o divisor 2,8. Em mg/dL esse divisor corresponde ao nitrogênio ureico (BUN). Para converter ureia em mg/dL para mmol/L, usamos o divisor aproximado 6. A seleção segue o nome no laudo. Trocar o exame limpa o valor anterior. Consulte a [conversão de ureia do fabricante](https://www.monlab.es/document/Bioquimica/Bioquimica%20rutina/Substratos/IFU%20Urea%20monlabtest.pdf#page=2) e a [conversão de BUN da rede de laboratórios da Nova Zelândia](https://northernlabstestguide.health.nz/test/blood-urea-nitrogen-calculated-from-urea-measurement/).
- A conferência perde a validade ao editar dados, exame ou horário no cartão. O registro distingue correção do último envio e nova coleta. Nenhuma linha de prescrição é criada. A ferramenta destina-se a adultos e não estabelece diagnóstico ou tratamento. O resultado calculado pode divergir da osmolalidade medida.

O catálogo, as verificações de dose e o bloqueio de receita automática de P071 dos 12 aos 17 anos foram mantidos. Foram usados dados fictícios. A validação clínica independente continua pendente.

**Versão 2027.01.01-r2** · Calculadoras e gasometria arterial

### Calculadoras

A aba Escalas passa a se chamar **Calculadoras**. As 30 ferramentas anteriores permanecem disponíveis. A 31ª é a **Gasometria arterial**. Acesse pela aba, pela busca de Adulto, pela estrela dos fixados ou pela Ficha. Busque, por exemplo, “gasometria”, “acidose” ou “ânion gap”.

### Equilíbrio ácido-base

- **População e limites.** Estimativa em adultos não gestantes com amostra arterial. Não aplicar a amostras venosas. O cartão não avalia oxigenação, não determina a causa do distúrbio e não indica tratamento. Para interpretar, confirme o perfil Adulto e reveja eventuais conflitos de idade.
- **Leitura inicial.** Use o pH, a PaCO₂ em mmHg e o HCO₃⁻ atual em mEq/L da mesma coleta. Se a diferença absoluta entre o pH informado e o estimado por Henderson–Hasselbalch ultrapassar 0,05 antes do arredondamento, a leitura e as saídas ficam bloqueadas. Essa conferência não detecta todo erro de coleta ou transcrição.
- **Compensação.** A ferramenta mostra a faixa estimada de PaCO₂ nos padrões metabólicos e referências de HCO₃⁻ para fases aguda e crônica nos padrões respiratórios. Os intervalos são aproximações. Um pH na faixa de referência não exclui distúrbios mistos. A evolução clínica e os exames anteriores são indispensáveis para interpretar o resultado.
- **Ânion gap.** Na⁺ e Cl⁻ habilitam a estimativa sem potássio. Use amostras correspondentes. Para o painel sérico, informe também o CO₂ total sérico do mesmo painel. Esse valor só entra no gap. Na ausência dele, o cartão identifica o uso de HCO₃⁻ da gasometria. A albumina em g/dL permite a correção para 4 g/dL. Confira o intervalo do laboratório. Se faltar um dado indispensável do bloco opcional iniciado, complete-o ou use **Limpar opcionais**.

### Envio, revisão e comparação

Antes de copiar ou enviar, confira a coleta, a população e as unidades. Alterações nos campos invalidam a confirmação. O horário informado acompanha a linha. O envio limpa os campos do cálculo. Em medidas seguintes, escolha entre corrigir o último registro íntegro ou incluir uma nova coleta com seu horário. A inclusão não cria uma conduta, uma administração ou uma receita.

Na Ficha, a tabela compara registros íntegros do campo **Escalas e cálculos**, na ordem de inclusão. Os horários não são usados para inferir datas. Registros removidos, modificados manualmente ou duplicados ficam fora da comparação. Para o AG calculado com bases diferentes, a variação fica em branco com o símbolo “—”. As edições feitas apenas no texto para copiar não alteram a tabela. Os dados do atendimento e as comparações são temporários. Ao iniciar outro atendimento, o histórico desse caso é apagado.

### Referências e verificação

As faixas arteriais e a conferência de coerência seguem o [guia de interpretação de gasometrias de 2025](https://safpj.co.za/index.php/safpj/article/download/6058/pdf#page=2). As estimativas de compensação seguem a [tabela do Manual MSD](https://www.msdmanuals.com/pt/profissional/multimedia/table/altera%C3%A7%C3%B5es-e-compensa%C3%A7%C3%B5es-prim%C3%A1rias-em-dist%C3%BArbios-%C3%A1cidos-base-simples). Para o AG e a correção pela albumina, consulte o [painel de especialistas publicado em Annals of Intensive Care](https://link.springer.com/article/10.1186/s13613-019-0563-2) e o [estudo sobre intervalos laboratoriais de referência](https://onlinelibrary.wiley.com/doi/10.1111/imj.15396). Para as particularidades da gestação, veja a [revisão de fisiologia materna](https://pmc.ncbi.nlm.nih.gov/articles/PMC4928162/).

Catálogo e esquemas de dose preservados. A restrição de receita automática de P071 permanece ativa dos 12 aos 17 anos. A ferramenta passou por testes de software com dados fictícios e revisão técnica. A validação clínica independente continua pendente.

**Versão 2027.01.01-r1** · Atualização 1 · Ferramentas de plantão

### Busca, Ficha e fixados

- Em Adulto e Pediatria, a busca mostra os cartões, as escalas relacionadas a problemas cadastrados e as ferramentas de plantão. A partir de Escalas também é possível consultar os cartões. Um atalho de busca não determina indicação clínica.
- Na Ficha, abra Escalas pela barra de ações ou procure pelo nome. É possível voltar à Ficha sem enviar ou registrar o resultado depois das conferências habituais. Os dados preenchidos e a busca são mantidos.
- A busca por problema respeita os vínculos cadastrados para o perfil. A busca nominal mantém a escala acessível para consulta. Quando há incompatibilidade com os limites de idade ou perfil verificados pelo app, o envio para a Ficha e a cópia da linha ficam bloqueados. Confira sempre a população e os critérios do cartão. Depois de corrigir o perfil ou a idade, reveja também as medidas anteriores no campo Escalas da Ficha. A Ficha, a passagem e a transferência preservam o histórico e bloqueiam a cópia de resultados reconhecidos como incompatíveis. Essa verificação é parcial e não interpreta reformulações livres do texto.
- A estrela fixa também escalas, roteiros e as ferramentas de preparo e passagem. Cada roteiro fica na sua biblioteca. O navegador guarda apenas os identificadores dos atalhos.

Entre as referências de população estão a [coorte de adultos do CURB-65](https://pubmed.ncbi.nlm.nih.gov/12728155/), as [regras pediátricas do PECARN](https://pubmed.ncbi.nlm.nih.gov/19758692/) e as [recomendações do NICE para doença tromboembólica em adultos](https://www.nice.org.uk/guidance/ng158/resources/venous-thromboembolic-diseases-diagnosis-management-and-thrombophilia-testing-pdf-66141847001797#page=4). Para o uso do qSOFA, mantenha as ressalvas do cartão e confira a [Surviving Sepsis Campaign de 2026 em adultos](https://sccm.org/clinical-resources/guidelines/guidelines/surviving-sepsis-campaign-international-guidelines-for-management-of-sepsis-and-septic-shock-2026).

### Sequência rápida de intubação

O roteiro SRI reúne preparo, indução, bloqueio e pós-intubação. No celular, os atalhos permitem ir diretamente à etapa desejada sem marcar o preparo. A comparação usa as apresentações selecionadas, o perfil, o peso e a idade do atendimento. Abra o cartão para conferir via, limites e cuidados. No pós-intubação, confira a infusão separadamente da dose de indução. Marcar o preparo não registra administrações. A comparação não escolhe um fármaco nem inclui condutas em lote. A opção pediátrica de cetamina para procedimento pode ser consultada pelo cartão fora da SRI. Ela permanece separada da indução e das confirmações do roteiro.

O conteúdo de referência do roteiro permanece vinculado às fontes dos cartões, à [SCCM para adultos](https://sccm.org/clinical-resources/guidelines/guidelines/guidelines-rapid-sequence-intubation) e ao [Royal Children’s Hospital para pediatria](https://www.rch.org.au/clinicalguide/guideline_index/Emergency_airway_management/).

### Preparo e diluição

Cinco contas avulsas permitem converter dose em volume, obter a concentração final pelas ampolas, calcular volumes para uma concentração alvo, conferir a dose pela vazão observada ou calcular vazão e gotejamento. O volume final inclui o produto. Ao informar só o diluente, a soma considera volumes aditivos e exige conferência do volume final real. O fator de gotas é informado pelo usuário. O cálculo por kg usa o peso do atendimento.

A ferramenta trabalha com massa e volume de soluções de concentração conhecida. Não converte UI ou mEq. Valores aproximados são sinalizados. Não valida compatibilidade, estabilidade, indicação, dose prescrita ou precisão do dispositivo. Nenhum resultado é incorporado automaticamente ao atendimento. Confira o rótulo, a via, o preparo real e o protocolo local.

As referências de cálculo são o [Science Workbook da University of Nottingham, pp. 13–20](https://www.nottingham.ac.uk/studentservices/welcome/documents/gem-science-workbook-2025.pdf#page=13) e os capítulos do Open RN sobre [gotejamento](https://wtcs.pressbooks.pub/nursingskills/chapter/5-14-iv-infusion-by-gravity/) e [conversões em várias etapas](https://wtcs.pressbooks.pub/nursingskills/chapter/5-17-multi-step-calculations/). Consulte também o [protocolo de segurança da Anvisa](https://www.gov.br/anvisa/pt-br/centraisdeconteudo/publicacoes/servicosdesaude/publicacoes/protocolo-de-seguranca-na-prescricao-uso-e-administracao-de-medicamentos/%40%40download/file).

### Passagem de plantão

A prévia usa os campos da Ficha e reúne situação atual, síntese, alergias, escalas, sinais vitais documentados, última reavaliação, suporte, exames da transferência, tarefas em aberto e plano de contingência. Somente os eventos confirmados aparecem em administrações. Tarefas resolvidas saem da lista de pendências. A conferência das tarefas abertas inclui as linhas de medicamento removidas ou repetidas que o aplicativo reconhece. Os registros históricos são preservados.

Revise também as edições manuais do texto da Ficha, que não substituem os campos originais da passagem. Confira o resumo antes de copiar, sem identificadores, e confirme o plano com quem assume. A ferramenta não envia dados. O rascunho é temporário e se perde ao fechar a página ou iniciar outro atendimento. A estrutura se inspira nas práticas de [passagem de cuidados da AHRQ](https://psnet.ahrq.gov/primer/handoffs).

**Escopo e limites.** O catálogo permanece na revisão de 25/12/2026. Os esquemas de dose e os critérios das escalas permanecem os mesmos. A pendência P071 continua com receita automática bloqueada na faixa de 12 a 17 anos. Os testes de software não substituem a validação clínica independente.

# Dose e Conduta · 25 de dezembro de 2026

**Versão 2026.12.25-r6**

### Perfil do atendimento e aba de consulta

- **Perfil sempre à vista.** O botão Perfil no topo identifica o atendimento, mesmo com os dados recolhidos. Abrir outra aba mantém o paciente. Quando aba e perfil divergem, o aviso permite voltar à biblioteca do paciente, corrigir o perfil ou iniciar outro atendimento. As referências continuam disponíveis e as inclusões incompatíveis ficam bloqueadas.
- **Mesmo paciente.** Use o atalho do aviso ou o seletor de perfil. Confira dados conflitantes antes de aplicar. Se houver registros, o aplicativo pede confirmação e mantém a Ficha, os itens e as edições. As escolhas comuns ficam como propostas. Refaça as conferências exigidas, revise a conduta digitada e reconfirme cada item antes de copiar. Mudar de perfil não converte doses.
- **Outro paciente.** Novo permite escolher Adulto ou Pediatria. Se houver dados, inclusive só peso ou idade, confira o que será apagado. Salve o atendimento no prontuário antes de iniciar o próximo. Cancelar preserva o caso atual.
- **Ajuda e tutorial.** Os exemplos explicam a diferença entre consultar outra aba, corrigir o perfil e trocar de paciente.
- **Guias para o plantão.** O [PDF de uma página](https://doseeconduta.com.br/guia-rapido.pdf) e a [imagem para WhatsApp](https://doseeconduta.com.br/guia-whatsapp.png) mostram o perfil no topo, a busca por apresentação e o uso de Novo. O PDF também mostra o aviso de incompatibilidade e explica quando voltar à aba, corrigir o perfil ou iniciar outro atendimento. O exemplo é fictício.

A atualização trata do fluxo de atendimento. Não houve alteração de doses ou das fontes do catálogo.

**Versão 2026.12.25-r5**

### Quatro doses revistas pelas fontes atuais

- **P127, aciclovir na gengivoestomatite herpética. Dose alterada.** Passa de 10 para **15 mg/kg por tomada**, 5 vezes ao dia por 7 dias. O máximo continua em 200 mg por tomada. A dose e o teto são os do [protocolo do Einstein, versão 3, de junho de 2025](https://medicalsuite.einstein.br/pratica-medica/Pathways/Gengivoestomatite%20v.3.pdf), que admite início em até 96 h. O [ensaio controlado de Amir, BMJ 1997](https://doi.org/10.1136/bmj.314.7097.1800), usou 15 mg/kg por 7 dias em crianças de 1 a 6 anos. O volume é ajustado para baixo, à marca da seringa (0,1 mL, ou 0,05 mL se a diferença passar de 5%). Pesos que antes bloqueavam a receita por exigir mais de duas casas decimais (8,5 kg, por exemplo) passam a ter dose. A monografia de Perth, de março de 2026, continua em 10 mg/kg com o mesmo teto, e o cartão registra essa divergência. A partir de 20 kg nada muda.
- **A051, fenobarbital no estado de mal do adulto. Dose alterada.** Uma única linha de **15 mg/kg, máximo de 2.500 mg**, conforme a [Liga Brasileira de Epilepsia, 2024, p. 96 do PDF](https://epilepsia.org.br/wp-content/uploads/2025/04/LIVRO_EPILEPSIA_PRATICA_2024_CY.pdf#page=96). A velocidade de até 50 mg/min continua sendo a do HUWC-UFC. A [American Epilepsy Society, 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4749120/) indica a mesma dose, só quando fosfenitoína, valproato e levetiracetam não estão disponíveis. A [Neurocritical Care Society, 2012](https://doi.org/10.1007/s12028-012-9695-z) usa 20 mg/kg. Antes o cartão seguia o HUWC-UFC, 15–20 mg/kg até 1.000 mg. Com esse teto, um adulto acima de 67 kg recebia menos que 15 mg/kg e as duas opções geravam a mesma linha. O esquema do HUWC e o da bula do Fenocris, menor e repetido a cada 6 h se necessário, ficam descritos nos cuidados. O fenobarbital da Pediatria não mudou.
- **P105, glicose na hipoglicemia pediátrica. Dose mantida** em 2 mL/kg de glicose a 10% (0,2 g/kg), da ISPAD (2022) e do RCH. O cartão passa a informar o limite de 5 mL/kg da ISPAD e a avisar que a intoxicação por sulfonilureia exige outra dose, 0,5–1 g/kg com infusão contínua nos casos sintomáticos e, às vezes, octreotida, segundo a [SBTox e a ABRACIT, 2025, pp. 27–28 do PDF](https://abracit.org.br/wp/wp-content/uploads/2025/03/Recomendacoes_Antidotos_SBTox_ABRACIT_final.pdf#page=27).
- **P022, penicilina benzatina na faringite estreptocócica. Corte mantido** em 27 kg, da Diretriz Brasileira de Valvopatias de 2026. O cartão passa a informar que o [documento 175 da SBP, de outubro de 2024, tabela 1](https://sbp.com.br/fileadmin/user_upload/24640b-DC_-_Febre_reumatica-diagn_tratam_profilaxia.pdf#page=7), usa 20 kg. As duas divergem entre 20 e 27 kg.

**Limites.** O protocolo do Einstein foi lido em uma cópia de texto, sem acesso ao PDF original. Do ensaio de 1997 e do capítulo de hipoglicemia da ISPAD de 2026 foram lidos só os resumos. A AES foi lida no algoritmo de uma página. Entre as fontes consultadas, o teto de 2.500 mg do fenobarbital aparece só na Liga Brasileira de Epilepsia. O catálogo mantém 511 cartões e 736 apresentações. Continua necessária a validação clínica independente.

**Versão 2026.12.25-r4**

### Vômitos na criança, números que se medem, aviso ao sair e buscas

- **P049, ondansetrona injetável.** Passa a atender a gastroenterite no pronto-socorro, com linhas IV e IM de 0,15 mg/kg em dose única, máximo de 8 mg. O uso é fora de bula e o cartão avisa. A linha **IV** vale a partir de 6 meses e segue o [protocolo do Nationwide Children's Hospital, 2024, pp. 6 e 10](https://www.nationwidechildrens.org/-/media/nch/for-medical-professionals/clinical-pathways/ed-acute-gastroenteritis-clinical-pathway.pdf#page=6). O preparo (25 mL de SF 0,9% em 20 min) respeita a bula, que pede de 25 a 50 mL em pelo menos 15 min. A linha **IM** só aparece de 1 a 12 anos, faixa do [ensaio brasileiro de Santa Maria, J Pediatr (Rio J) 2018](https://www.jped.com.br/en-download-pdf-S2255553617300915), com 175 crianças com vômitos agudos. O estudo não separou a causa e excluiu desidratação grave e doença cardíaca.
- **Divergência entre fontes.** O Ministério da Saúde e a Sociedade Brasileira de Pediatria descrevem a dose única por via **oral**. Não foi encontrada diretriz brasileira que recomende a via IV ou IM na gastroenterite. O cartão mantém a via oral como primeira escolha se a criança aceitar. A dose antes de quimioterapia, que era a única do cartão, continua descrita nos cuidados.
- **P050, ondansetrona oral.** Pode ir para a **Conduta**, além da receita.
- **Números da Pediatria.** Volumes orais aparecem na marca da seringa (4,6 mL no lugar de 4,6667 mL), sempre dentro da faixa e sem passar do máximo, e a dose em mg da linha corresponde ao volume medido. Nos demais textos, as casas decimais excedentes saem com diferença de até 1%. O cálculo interno não mudou. Volumes injetáveis menores que 1 mL mantêm a terceira casa quando retirá-la mudaria a dose em mais de 1% (0,133 mL, por exemplo), com o aviso de volume teórico. Vazões, concentrações, doses por kg e valores abaixo de 0,1 ficam como estavam. O levetiracetam oral conserva o volume teórico.
- **Frascos de gotas.** O destaque do cartão passa a ser o número de gotas, não o volume em mL.
- **Aviso ao sair.** Atualizar ou fechar a página com Ficha, receita ou transferência preenchida pede confirmação. Nada do atendimento é gravado. O aviso não aparece se a Ficha ou todas as partes da receita já foram copiadas e não mudaram. O formulário de transferência preenchido sempre avisa. Em alguns celulares o navegador pode não mostrar esse aviso.
- **Busca no Adulto.** Erisipela, faringite, TPSV, TSV e Toradol passam a encontrar os itens que já existiam. Na Pediatria, "gastroenterite" também lista a ondansetrona e continua abrindo a reidratação oral. "Toradol" é apenas termo de busca.

**Limites.** A linha IM da ondansetrona não aparece acima de 1 mL antes dos 3 anos, 1,5 mL dos 3 aos 11 anos (cerca de 20 kg) ou 2 mL aos 12 anos, pela regra de volume por local que o app já usava. Nesses casos fica a linha IV. O catálogo mantém 511 cartões e 736 apresentações. Continua necessária a validação clínica independente.

**Versão 2026.12.25-r3** · [Revisão das três pendências e fontes oficiais](docs/revisao-pendencias-2026-12-25.md)

### Estreptoquinase, cetoprofeno em gotas e macrogol

- **A043** permanece como referência histórica. A Anvisa cancelou o registro de Streptase. O cartão orienta acionar a rede de reperfusão de imediato e não gera preparo ou prescrição. As buscas por Streptase e Ductoquinase levam à referência.
- **P071** continua sem dose automática dos 12 aos 17 anos. As cinco bulas profissionais não esclarecem essa transição. O cartão explica o motivo sem pedir um peso que não liberaria o cálculo. Abaixo de 25 kg, a conferência da dose fixa dos 7 aos 11 anos exibe com mais precisão o valor em mg/kg. A receita de 8 em 8 horas explicita o limite de três tomadas em 24 horas e a diluição em água filtrada.
- **P125 e A133** distinguem o Muvinlax de 7 g, cujo registro foi cancelado, do envelope de 14 g. A busca e a Ficha sinalizam o cancelamento sem oferecer troca automática. O esquema de constipação usa somente o envelope de 14 g com 13,125 g de macrogol em 125 mL de água. A receita de Adulto explicita esse volume e orienta evitar a tomada simultânea de outros medicamentos. A busca distingue o PEG 4000 e as formulações sem eletrólitos.

O catálogo mantém 511 cartões e 736 apresentações. Houve revisão dirigida dessas três questões, com atualização da mesma formulação em Adulto. Permanecem as limitações da revisão documental assistida por IA e a necessidade de validação clínica independente.

**Versão 2026.12.25-r2** · [Guia rápido em PDF](https://doseeconduta.com.br/guia-rapido.pdf) · [Imagem para WhatsApp](https://doseeconduta.com.br/guia-whatsapp.png) · [Tutorial](https://doseeconduta.com.br/#tutorial)

### Ficha e guia rápido para o plantão

- A **Ficha** termina na conclusão. A sugestão de enviar anotações a uma ferramenta externa e o botão associado foram retirados. O texto para o prontuário continua disponível para revisão e cópia.
- O guia de uma página e a imagem vertical mostram a busca por apresentação, os atalhos de peso e idade e a diferença entre **+ Conduta** e **+ Receita**. As telas usam um caso fictício. O QR Code abre o tutorial.
- Em **Como usar** e **Compartilhar**, é possível baixar os dois formatos. Os arquivos são iguais para todos e não incluem dados da consulta.
- Esta edição mantém o catálogo de 24/12/2026, as regras de cálculo e os controles de prescrição da versão anterior.

**Versão 2026.12.25-r1** · [Como usar](https://doseeconduta.com.br/#ajuda) · [Tutorial](https://doseeconduta.com.br/#tutorial)

### Pediatria no pronto-socorro

**Se você usou uma versão anterior**, confira a apresentação, a via e o volume das prescrições em que pesquisou uma concentração ou via específica. A busca podia localizar o medicamento e deixar outra apresentação aberta, por exemplo, a de 500 mg/mL ao pesquisar dipirona 50 mg/mL. Substitua a cópia offline pelo arquivo atualizado no rodapé.

- A busca específica em **Pediatria** e na **Ficha** permite abrir a apresentação pelo rótulo e pela via. Buscar não inclui um medicamento. Confira a embalagem. Se a apresentação não for reconhecida, busque pelo nome e confira as opções do cartão.
- **Informe o peso** e **Informe a idade** levam ao campo necessário. O cartão evita repetir o pedido. Uma digitação incompleta interrompe a exibição do cálculo e a inclusão. Os limites em meses aparecem sem arredondamento para outra faixa.
- Na **Receita**, o cartão mostra a apresentação e a prévia do texto liberado. Os 24 menus de opção única viraram conferências explícitas. Os esquemas e as durações curtas aparecem por extenso. Se a duração mudar na hidroxizina, a conferência anterior perde a validade.
- Em **Conduta**, escolha a linha completa. Se o peso, a idade ou a apresentação mudar depois de uma escolha, reveja as alternativas. Uma busca por via não escolhe uma linha entre várias. A Ficha revalida as linhas antes da cópia, mesmo que você volte ao valor anterior. Use **Corrigir** para retomar a pendência. Toque em **+ Conduta** para reconfirmar uma linha idêntica. Se a proposta mudar, compare os textos antes de atualizar.
- A leitura da bomba e a conferência do rótulo são invalidadas após uma mudança dos dados da criança, inclusive em outra aba. Em oxcarbazepina e valproato, o cálculo do esquema inicial aguarda a escolha do alvo. Em lamotrigina e topiramato, o resumo acompanha o esquema escolhido.
- A checagem de alergia diferencia a advertência “sem lidocaína” da linha IV original de Rocefin do preparo IM com esse diluente. A advertência continua no texto. A exceção é limitada à frase gerada na linha IV vinculada. Menções adicionais e texto livre continuam sujeitos à checagem. Veja a [bula da Roche, p. 13](https://dialogoroche.com.br/content/dam/roche-dialogo/dialogo-brazil-assets/downloadable-assets/produtos/bulas/rocefin/Rocefin_Bula_Pacientes.pdf#page=13) e a [bula profissional, cópia, p. 9](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Rocefin-Profissional-Consulta-Remedios.pdf#page=9).

### Escopo e conferência

A revisão do fluxo cobriu 152 cartões e 254 apresentações. Os testes no Chromium e no WebKit usaram pacientes fictícios, inclusive nos limites, percorreram a busca e as ações e verificaram a cópia sem acessar o prontuário. A comparação com a versão anterior abrangeu 293.150 combinações por navegador. Os resultados numéricos e os bloqueios por peso e idade foram preservados. Em quatro apresentações, a descrição da idade mínima ficou mais precisa.

O catálogo segue datado de 24/12/2026. Esta atualização de software não equivale a uma nova validação clínica independente. Para a conferência de peso, dose, concentração e volume, consulte o [protocolo do Ministério da Saúde e da Anvisa](https://www.gov.br/anvisa/pt-br/centraisdeconteudo/publicacoes/servicosdesaude/publicacoes/protocolo-de-seguranca-na-prescricao-uso-e-administracao-de-medicamentos/%40%40download/file#page=11) e o [boletim do ISMP Brasil sobre pediatria](https://ismp-brasil.org/wp-content/uploads/2026/02/Boletim_ismp_prevencao_de_erros_pediatria-1.pdf#page=5).

---

# Dose e Conduta · 24 de dezembro de 2026

**Versão 2026.12.24-r3** · [Como usar](https://doseeconduta.com.br/#ajuda) · [Tutorial](https://doseeconduta.com.br/#tutorial)

### Correção da busca de clomipramina na r3

Na r2, a busca por “Clo 25 mg” ou “Clo 75 mg” podia manter outra apresentação ou misturar medicamentos com nomes parecidos. A marca aparece nas três concentrações da [bula profissional de Clo, pp. 2 e 20, cópia](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Clo-Profissional-Consulta-Remedios.pdf#page=20). A EMS também identifica os produtos de [25 mg](https://www.ems.com.br/medicamentos/clo-25mg/) e [75 mg](https://www.ems.com.br/medicamentos/clo-75mg/).

A busca com concentração reconhecida abre a forma correspondente em Adulto e na Ficha. Quando se digita apenas “Clo”, o cartão de clomipramina oferece as apresentações disponíveis sem pré-selecionar a dose. Se a concentração ou o tipo de liberação não forem reconhecidos, o aplicativo solicita a conferência da embalagem. O filtro de farmácia continua valendo. A consulta preserva a receita já montada. Os modelos de dose continuam os mesmos.

Se usou a r2 com a busca por marca, confira se a apresentação da receita corresponde à desejada. Substitua a cópia offline da r2.

### Prescrição em Adulto

O catálogo passa a 511 cartões. São 359 em Adulto, com 482 apresentações, e 152 em Pediatria. A revisão desta versão cobre o fluxo de uso de todos os cartões de Adulto. As doses e os textos de receita dos 510 cartões anteriores foram preservados.

- **Receita.** O cartão mostra apresentação, esquema e prévia. Na rifampicina para contatos de meningite, o título considera o peso e o esquema. Enquanto faltam dados, o cartão mostra as duas formas disponíveis. Em 11 apresentações de simeticona, olopatadina, policresuleno com cinchocaína e benzidamina, o toque em **+ Receita** confirma a opção única. Os cuidados continuam visíveis. Nas 83 apresentações com uma escolha única que exige conferência clínica, há uma caixa desmarcada com o critério. As 114 com múltiplas opções mostram as alternativas. Em 73 delas o médico precisa escolher o esquema antes de incluir.
- **Conduta.** As 92 apresentações com várias linhas permitem ler e escolher o texto por extenso. Em 11 listas longas, **Ver opções de conduta** mostra o restante e a linha selecionada fica visível. Saíram seis botões sem uma ação disponível. Em 20 apresentações com infusão, o atalho abre o campo de dose. A linha da infusão fica indisponível até haver dose e preparo válidos. Se uma mudança de peso retirar a opção escolhida, a inclusão de uma linha diferente exige nova escolha. Uma opção que permanece válida acompanha o recálculo.
- **Dados do caso.** Os atalhos de idade e peso levam ao campo correspondente. O app não presume idade, peso ou função renal. Continuam as restrições de perfil, cálculo, alergia, indicação e revisão de esquemas de maior risco.
- **Busca.** A aba Adulto atualiza os botões junto com o termo digitado. Na Ficha, o nome leva ao cartão sem acrescentar uma linha, inclusive quando falta idade ou peso. Antes, 139 nomes completos não davam resultado e oito retornavam apenas outros medicamentos. O nome exato ganha prioridade e as demais condutas podem ser consultadas à parte. Se uma marca se aplica a várias vias, confira qual delas corresponde ao produto. Ao buscar pela marca, acrescente a concentração para ir direto à apresentação. “Clo 10 mg”, “Clo 25 mg”, “Clo 75 mg” e “Anafranil SR” levam às respectivas opções, inclusive na Ficha.
- **Transição para Escalas.** A busca deixa de redesenhar a escala depois de preenchida. O teste reproduziu a perda do horário da primeira medida do qSOFA e conferiu o registro do horário na Ficha após a correção. A pontuação foi preservada.
- **Acesso sem internet.** Baixe novamente a cópia no rodapé para receber esta versão. O arquivo já baixado não se atualiza.

### Clomipramina · A359

Em **Adulto → Psiquiatria**, o cartão distingue o comprimido revestido de 10 mg para a etapa inicial já orientada no pânico ou na agorafobia, o de 25 mg e o de liberação prolongada de 75 mg (SR). Os dois últimos modelos são de manutenção já prescrita para depressão, TOC ou fobias. Não há resgate, aumento automático de dose ou inclusão na conduta da unidade. Consulte as bulas profissionais de [Clo, pp. 2, 11 e 20, cópia](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Clo-Profissional-Consulta-Remedios.pdf#page=11) e [Anafranil e Anafranil SR, pp. 4–9, cópia](https://farmacia.salvador.br/bula/documentos/100470657-health_professional-bdb8b880d521117c0d92250017526326.pdf#page=8), e o [NICE CG31, itens 1.5.4.4 e 1.5.4.11 a 1.5.4.15](https://www.nice.org.uk/guidance/cg31/chapter/Recommendations).

Para a receita, informe a idade e confirme o plano. O corte para individualização a partir dos 60 anos é uma precaução do aplicativo. A classificação de controle especial está na [lista C1 da Anvisa, item 38](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&numeroAto=00001052&orgao=RDC%2FDC%2FANVISA%2FMS&pesquisa=true&seqAto=000&tipo=RDC&valorAno=2026). A [RENAME 2024, p. 95 do arquivo](https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024.pdf#page=95) relaciona 10 e 25 mg. A disponibilidade precisa ser conferida na unidade.

Há 24 verificações adicionais entre a clomipramina e outros itens selecionados na mesma receita. O bloqueio da cópia automática indica necessidade de revisão individual. A gravidade e a orientação dependem do par. Confira ainda tratamentos anteriores, medicamentos em uso, condições do paciente e as contraindicações na bula. As verificações não abrangem todas as interações nem interpretam livremente a Ficha ou o texto editado.

Foram consultadas também as bulas de [Tramadon](https://www.cristalia.com.br/produto/277/bula-profissional#page=11), [Zyvox, cópia](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Zyvox-Profissional-Consulta-Remedios.pdf#page=31), [ciclobenzaprina](https://www.ache.com.br/wp-content/uploads/application/pdf/cloridrato-de-ciclobenzaprina.pdf#page=3) e [Wellbutrin XL](https://br.gsk.com/media/m42jfmk2/wellbutrin-xl.pdf#page=4), além de informações sobre o intervalo QT de [Medsafe](https://www.medsafe.govt.nz/profs/puarticles/DrugInducedQTProlongation.htm) e [EMA](https://www.ema.europa.eu/en/documents/referral/hydroxyzine-article-31-referral-annex-iii_en.pdf).

### Como foi verificado

A varredura usou dados fictícios em Chromium e WebKit. Cobriu os 359 nomes, 526 marcas, sete perfis de idade e peso por apresentação e o percurso da Ficha para o cartão. Incluiu troca de apresentação, navegação por teclado e toque, receitas editadas, cópia simulada, cálculo, ajuda e uso offline. No cenário de 40 anos e 70 kg, 805 ações permitidas no teste corresponderam à prévia e 27 permaneceram bloqueadas, inclusive preparos incompletos. Em 1.890 comparações de receitas individuais, os textos e as restrições dos itens anteriores coincidiram com a versão r1. As linhas de conduta foram comparadas em 12 condições de idade e 26 de peso para as 479 apresentações anteriores, sem divergências. Os testes de agrupamento e numeração verificam a organização dos documentos. Eles não demonstram que uma associação de medicamentos seja clinicamente apropriada.

A revisão documental foi assistida por IA. A aplicação e os testes de software não substituem a validação clínica independente.

---

# Dose e Conduta · 24 de dezembro de 2026

**Versão 2026.12.24-r1** · [Como usar](https://doseeconduta.com.br/#ajuda) · [Tutorial interativo](https://doseeconduta.com.br/#tutorial)

### Dados do atendimento

Peso, idade e unidade ficam visíveis em Adulto, Pediatria e Ficha. Os atalhos dos cartões e da busca na Ficha levam ao campo correspondente. A idade pode ser preenchida antes do peso. O perfil continua explícito e **Novo** limpa o atendimento.

Na ciclobenzaprina (A112), o único esquema aparece junto de **+ Receita**. O clique o seleciona, mantendo o aviso sobre contraindicações e sedativos. A idade real continua necessária. A partir dos 60 anos, o modelo mantém a exigência de individualização já existente no aplicativo. Esse corte é editorial. A [bula profissional do Miosan, p. 6, cópia](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Miosan-Profissional-Consulta-Remedios.pdf#page=6) descreve dados farmacocinéticos em pessoas com 65 anos ou mais.

### Texto para o receituário

O aplicativo organiza os itens marcados e indica o formulário na tela. A cópia individual leva o texto editável, sem cabeçalho administrativo. A emissão do documento, os dados obrigatórios, a assinatura e a conferência das regras do serviço cabem ao prescritor. O agrupamento dos textos não indica que uma combinação é adequada ao paciente.

| Seleção | Comportamento do aplicativo |
| --- | --- |
| Controle especial e itens comuns | Uma lista por via de uso, com numeração contínua. O primeiro bloco de controle especial recebe os itens comuns quando não há antimicrobiano sujeito a retenção. |
| Antimicrobianos sujeitos a retenção e itens comuns | Uma lista. Se houver controle especial, os itens comuns acompanham o antimicrobiano e o controlado sai à parte. |
| Notificação B | Uma parte por notificação. |
| Várias partes | Cópia por documento ou **Copiar conjunto para o prontuário**, que identifica os documentos distintos. Os bloqueios de segurança e a revisão de edições continuam valendo. |

**Critérios conferidos em 24/12/2026**

- O art. 8º da [RDC 471/2021, texto atualizado](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&numeroAto=00000471&orgao=RDC%2FDC%2FANVISA%2FMS&pesquisa=true&seqAto=000&tipo=RDC&valorAno=2021) admite outros itens desde que não estejam sujeitos a controle especial. A [IN 360/2025](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=9431&cod_modulo=310&link=S&numeroAto=00000360&orgao=DC%2FANVISA%2FMS&seqAto=000&tipo=INM&valorAno=2025) identifica as substâncias abrangidas. A classificação agora inclui os modelos pediátricos de antibióticos orais, injetáveis, otológicos e tópicos. A seleção considera a apresentação, inclusive quando existe uma versão com e outra sem antibiótico.
- A [Portaria SVS/MS 344/1998, arts. 35, § 7º, e 57](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&numeroAto=00000344&orgao=SVS%2FMS&pesquisa=true&seqAto=000&tipo=POR&valorAno=1998) trata das notificações individuais e do limite de três substâncias da lista C1 por receita. O aplicativo preserva o limite operacional de três substâncias controladas por bloco de controle especial, inclusive para os adendos. Itens comuns ficam fora dessa contagem.
- Na [atualização das listas pela RDC 1.052/2026, lista A2, adendo 3](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&numeroAto=00001052&orgao=RDC%2FDC%2FANVISA%2FMS&pesquisa=true&seqAto=000&tipo=RDC&valorAno=2026), as apresentações de tramadol com até 100 mg por unidade posológica requerem Receita de Controle Especial em duas vias no papel. As apresentações orais cadastradas usam esse modelo. O código interno de agrupamento não reclassifica a substância como C1. Consulte também a [lista da Anvisa](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/lista-substancias) e as [orientações sobre receituários](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2026/receituarios-de-medicamentos-controlados-anvisa-esclarece-prazos-e-regras-em-vigor/).

A versão mantém as doses, faixas e cálculos do catálogo de 23/12/2026, com 510 cartões e 733 apresentações. Os testes usam casos fictícios. A verificação de software não equivale a validação clínica independente. As notas abaixo registram versões anteriores.

---

# Dose e Conduta · 23 de dezembro de 2026

**Versão 2026.12.23-r3** · [Como usar](https://doseeconduta.com.br/#ajuda) · [Tutorial interativo](https://doseeconduta.com.br/#tutorial) · [Guia rápido em PDF](https://doseeconduta.com.br/guia-rapido.pdf)

A atualização de interface acrescenta boas-vindas opcionais, uma demonstração com dados fictícios, compartilhamento do endereço público e ajuda pesquisável. O catálogo e os cálculos permanecem os da versão 2026.12.23-r2, com as mesmas ressalvas clínicas descritas abaixo. Para ter os novos recursos na consulta offline, baixe a versão atual no rodapé do aplicativo.

---

# Dose e Conduta · segunda revisão de 23 de dezembro de 2026

**Versão 2026.12.23-r2** · [Consultar as decisões e as fontes dos 27 cartões](docs/revisao-27-cartoes-2026-12-23.md)

A segunda revisão abrangeu 39 apresentações, começando pelas seis situações de maior risco. Foram documentadas nove correções, 15 usos condicionados e três pendências. Dezenove cartões conservam aviso explícito de conferência. A ferramenta não gera automaticamente a conduta de estreptoquinase, a dose de cetoprofeno em gotas dos 12 aos 17 anos ou o preparo do envelope de macrogol de 7 g.

O catálogo mantém 510 cartões e 733 apresentações. Na [aplicação](https://doseeconduta.com.br/), confira **Fontes e critérios da dose**. A revisão teve assistência de IA e ainda requer validação clínica independente. As versões anteriores abaixo preservam o histórico e podem descrever condutas já alteradas.

---

# Dose e Conduta · revisão de 23 de dezembro de 2026

**Versão 2026.12.23-r1**. A revisão documental abrangeu 510 cartões de medicamentos, sendo 358 de adulto e 152 de pediatria. O catálogo passou de 701 para 733 apresentações. Os 13 atalhos pediátricos de uso local são adicionais.

[Consultar o registro por etapa e por cartão](docs/revisao-clinica-2026-12-23.md). Em cada cartão do [Dose e Conduta](https://doseeconduta.com.br/), abra **Fontes e critérios da dose** para consultar o código, as referências e as ressalvas.

A revisão teve assistência de IA e não passou por validação clínica independente. Antes de prescrever, conferir indicação, características do paciente, formulação, bula vigente e protocolo local. Registros anteriores abaixo preservam o histórico e podem incluir doses ou recursos já alterados.

---

# Revisão das doses — 08/12/2026

Registro do que foi conferido, corrigido e do que ficou sem confirmação na calculadora (`index.html`).

## Como foi feita

Cada medicamento foi comparado com fontes públicas: bulas profissionais de fabricantes (GSK, Abbott, Cristália, Fresenius, Blau), RENAME 2024, documentos do Ministério da Saúde, SBP, SBPT, SBC, GINA 2026 e diretrizes internacionais (CPS, RCH Melbourne, AES, EMA, FDA).

Limites da revisão:

- O bulário da ANVISA, o BNF for Children, o Red Book e o texto do PALS/AHA não puderam ser abertos.
- Várias bulas foram lidas em cópias de sites agregadores (em geral a bula do paciente), não no documento do fabricante. No cartão, a fonte traz "cópia" ou "agregador" nesses casos.
- A revisão foi feita por pesquisa automatizada. Ela não substitui a conferência do médico nem o protocolo do serviço.

Em cada cartão, a linha "Fonte" diz de onde veio a dose, e "Não verificado em fonte" lista o que não foi confirmado.

## Correções de segurança

| Medicamento | Problema encontrado | Correção |
|---|---|---|
| Metronidazol suspensão | Benzoilmetronidazol 40 mg/mL equivale a 25 mg/mL de metronidazol; o volume saía cerca de 40% menor | Cálculo com 25 mg/mL; amebíase em 50 mg/kg/dia, 4 tomadas |
| Oseltamivir | Menores de 1 ano recebiam 30 mg fixos (até 2,5 vezes a dose) | Dose por kg conforme a idade (3 ou 3,5 mg/kg/dose), em mL da diluição |
| Dipirona | "1 gota/kg" passava da dose única máxima da bula em vários pesos | Teto por faixa de peso da bula; receita com 15 mg/kg |
| Azitromicina | Receita com 10 mg/kg por 5 dias (67% acima do total da bula) | 10 mg/kg por 3 dias |
| Adrenalina IM | Teto único de 0,5 mg | 0,3 mg em crianças; 0,5 mg só com idade ≥ 12 anos informada |
| Prednisolona | Tetos por idade do GINA só no texto | Tetos de 20, 30 e 40 mg aplicados no cálculo |
| Prometazina IM | 0,5–1 mg/kg, teto de 25 mg, sem fonte | 0,25–0,5 mg/kg, teto de 12,5 mg em < 12 anos; marcada como fora de bula |
| Ondansetrona oral | Receita de 8/8 h por 2 dias; 8 mg em < 12 anos | Dose única; 8 mg só em ≥ 12 anos |
| Dimenidrinato | Teto único estourava o máximo diário de 2–6 anos; IV com teto de 50 mg | Teto por idade nas gotas; IV com teto de 30 mg, 6/6 h |
| Ivermectina | Faltava a contraindicação em < 5 anos | Idade mínima de 5 anos; repetição deixou de ser fixa |
| Lactulose | Dose por kg bem acima da bula | Dose de bula por idade |
| Dexametasona injetável | Só 4 mg/mL; a ampola de 2 mg/mL daria metade da dose | Seletor de apresentação |
| Gentamicina | Sem teto; risco de trocar ampolas de 10, 20 e 40 mg/mL | Seletor de ampola; dose de adulto a partir de 40 kg |
| Fenobarbital | Não avisava que a ampola de 200 mg/mL é IM | Aviso no cartão; cálculo só com 100 mg/mL |
| Hidrocortisona IV | 4–5 mg/kg e "ataque de 10 mg/kg" sem fonte | 2–4 mg/kg/dose, teto de 100 mg |
| Salbutamol spray | Mínimo de 2 jatos na crise; alta com 24 jatos/dia | Mínimo de 4 jatos; alta com 2–4 jatos se necessário, máx. 12 em 24 h |
| Ipratrópio | 40 gotas a partir de 6 anos | 40 gotas só em > 12 anos |
| Glicose | 2–5 mL/kg de SG 10% | 5–10 mL/kg (0,5–1 g/kg) |
| Holliday-Segar | Teto de 2.400 mL/dia | Teto de 2.000 mL/dia |
| Ceftriaxona, oxacilina | Concentração arredondada para 100 mg/mL | 95 e 93 mg/mL, conforme a bula |
| Ampicilina | Diluição assumida diferente da bula | Seletor com três diluições |

Ajuste de 08/12/2026, após comparação com o WeMEDS: a receita de sulfametoxazol + trimetoprima passou a usar 6 mg/kg/dia (bula brasileira) por padrão, com 8 mg/kg/dia como opção para infecção urinária e duração padrão de 10 dias; o volume da receita deixou de ser arredondado acima do máximo da faixa, em todos os medicamentos.

Inclusão de 08/12/2026: acetilcisteína, acebrofilina, budesonida spray nasal e dexclorfeniramina + betametasona, com doses fixas de bula por idade (bula Fluimucil da Zambon lida no site do fabricante; Brondilat, Celestamine, Busonid, Budecort Aqua e Noex lidas em cópias). Não verificado: duração do tratamento de acebrofilina e de dexclorfeniramina + betametasona (a receita usa 5 dias), dose de acebrofilina entre 12 e 18 anos e volume do soro fisiológico para inalação.

Outros ajustes: tetos de bula para menores de 12 anos no ibuprofeno e no paracetamol; dexclorfeniramina com dose fixa por idade; faixa do sulfametoxazol + trimetoprima reduzida para 6–8 mg/kg/dia; limite de 40 mg/kg/dia de amoxicilina + clavulanato 8/8 h em menores de 2 anos; morfina marcada como fora de bula; inclusão do Plano C; correções nos textos dos tópicos.

## Confirmados sem alteração de dose

Amoxicilina (padrão e alta), amoxicilina + clavulanato 12/12 h, cefalexina, claritromicina, albendazol, nistatina oral, zinco, loratadina, hidroxizina, bromoprida, metoclopramida, clindamicina, penicilina benzatina, adrenalina na PCR, SRO planos A e B, salbutamol para nebulização.

## Não verificado em fonte lida

Estes valores foram mantidos por serem de uso corrente, mas nenhuma fonte aberta os confirmou:

- Tetos: amoxicilina 4 g/dia, cefalexina 4 g/dia, clindamicina 900 mg/dose, oxacilina e ampicilina 12 g/dia, penicilina cristalina 24 milhões de UI/dia, fenitoína e fenobarbital 1.000 mg, diazepam 10 mg, dexametasona no crupe 10 mg.
- Doses: metronidazol 15 mg/kg/dia na giardíase; prometazina em mg/kg; midazolam IV 0,1–0,2 mg/kg; gentamicina em dose única diária; adrenalina nebulizada 0,5 mL/kg; glicose 2 mL/kg.
- Apresentações e preparo: gotas por mL de genéricos de paracetamol e do salbutamol; suspensões de paracetamol de 100 e 32 mg/mL; concentração da ondansetrona injetável; se o orodispersível de ondansetrona e o comprimido de ivermectina podem ser partidos; diluição IM da ceftriaxona; diluente da hidrocortisona; preparo e validade do SRO.
- Tópicos: posologia de miconazol e dexametasona creme; idade mínima da permetrina 1%; volume do soro nasal.
- Plano C: o cartaz do Ministério da Saúde traz 30 mL/kg em 30 min para ≥ 1 ano; o guia da SBP traz 10 mL/kg. Conferir o cartaz do serviço.

## Apresentações

A calculadora tem 64 medicamentos e 124 apresentações. Nas formas sólidas, o cálculo só propõe comprimidos ou cápsulas quando a dose fecha com unidades inteiras; caso contrário, indica a forma líquida.

# Seção de adulto — urgência e emergência (08/12/2026)

A seção tem 83 medicamentos e 99 apresentações ou diluições, em dez categorias. Cada item foi conferido por um revisor contra diretrizes e bulas; um revisor adicional conferiu a disponibilidade de todos na RENAME 2024.

## Fontes

- Diretrizes: algoritmos ACLS da AHA 2025; SBC (RCP 2019, IAM com supra 2015, SCA sem supra 2021, insuficiência cardíaca 2018, hipertensão 2020); Surviving Sepsis Campaign 2021; AHA/ASA 2026 e PCDT do AVC isquêmico (Ministério da Saúde, 2023); ESC 2019 (TEP); AES 2016 (estado de mal); GINA 2025; GOLD 2026; WAO 2020; ADA/EASD 2024 e Sociedade Brasileira de Diabetes 2026; UK Kidney Association 2026 (hipercalemia); diretriz europeia de hiponatremia 2014; Manual de Gestação de Alto Risco (Ministério da Saúde, 2022) e protocolo RBEHG 2023; diretrizes brasileiras de intoxicação por agrotóxicos (2018); Baveno VII.
- Bulas profissionais de fabricantes (Cristália, Blau, Fresenius Kabi, Zambon, Pfizer, Cellera) e, quando o site do fabricante não abriu, cópias em agregadores. Cada cartão diz qual foi usada.
- Não puderam ser abertos: o texto integral das diretrizes da AHA de RCP, ESC 2023 de SCA, PADIS 2018/2025, BNF, KDIGO, documentos da AMIB e da ABRAMEDE e a tabela SIGTAP.

## Correções feitas sobre o rascunho inicial

| Medicamento | Problema encontrado | Correção |
|---|---|---|
| Heparina não fracionada | SCA e tromboembolismo numa faixa só, sem teto (até 6.400 U e 1.440 U/h aos 80 kg) | Duas opções: SCA com teto de 4.000 U e 1.000 U/h; TEP/TVP com 80 U/kg e 18 U/kg/h |
| Noradrenalina | Rótulo de "2 mg/mL" refere-se ao sal; risco de dobrar a dose | Apresentação e preparo explicitados em norepinefrina base (4 mg por ampola) |
| Succinilcolina | Só o frasco de 100 mg; o de 500 mg daria volume 5 vezes maior | Seletor de frasco (10 mg/mL ou 50 mg/mL) |
| Furosemida | Dose por kg sem fonte | 20–40 mg sem uso prévio; 1 a 2,5 vezes a dose oral no usuário crônico |
| Fenobarbital | Velocidade de até 100 mg/min | No máximo 50–60 mg/min |
| Omeprazol IV | Infusão de 8 mg/h, inviável com o frasco de diluente próprio | 80 mg em bólus e 40 mg a cada 12 h |
| Vitamina K | Um só produto, por via IV | Kanakion MM (IV) separado de Kavit e genéricos (IM) |
| Bromoprida injetável | Teto de 60 mg/dia (é o da via oral) | 10–20 mg/dia, conforme a bula |
| Midazolam | Sem redução para idosos | Alerta de 0,05–0,15 mg/kg em 60 anos ou mais e críticos |
| Dipirona injetável | Faltava a contraindicação em hipotensão | Contraindicações completas; teto de 5 g/dia |
| Escopolamina composta | Sem aviso sobre a dipirona da ampola | Alerta de 2,5 g de dipirona por ampola; máximo de 2 ampolas/dia |
| Dexmedetomidina | "Não deprime a respiração" | Monitorar; acima de 0,7 mcg/kg/h marcado como fora de bula |
| Dopamina | Indicação da diretriz de sepse antiga | Só se não houver noradrenalina; bradicardia instável |
| Nitroprussiato | "Evitar na gestação" | Reservado para edema agudo de pulmão ou crise refratária |
| Alteplase no AVC | Lista de contraindicações incompleta | Lista conforme o PCDT 2023 e a AHA/ASA 2026 |
| Alteplase no TEP | Sem ajuste para menos de 65 kg; dose na PCR como regra | Máximo de 1,5 mg/kg abaixo de 65 kg; PCR sem esquema padronizado |
| Enoxaparina | Faltavam tetos em idosos e a restrição renal | 75 mg nas duas primeiras doses em 75 anos ou mais; não usar com depuração abaixo de 15 mL/min |
| Haloperidol | Repetição em 30 min; sem tetos por indicação | Repetir após 60 min; 10 mg/dia no delirium; 5 mg/dia em idosos |
| Insulina na cetoacidose | Faixa até 0,14 U/kg/h; mesma dose no estado hiperosmolar | 0,05–0,1 U/kg/h; 0,05 no hiperosmolar; potássio acima de 3,5 |
| Insulina na hipercalemia | Glicose condicionada à glicemia; controle horário | 25 g sempre; glicose 10% se glicemia prévia abaixo de 126; glicemia a cada 30 min nas 2 primeiras horas |
| Salbutamol | Mesmo esquema para asma e DPOC | Esquema próprio para DPOC, sem doses altas |
| Hidrocortisona e metilprednisolona | Doses acima das diretrizes na asma | 200 mg/dia de hidrocortisona; 40 mg/dia de metilprednisolona |
| Poliestirenossulfonato de cálcio | 15–30 g por via oral | 15 g por via oral; 30 g só por via retal; não trata a hipercalemia aguda |
| Bicarbonato de sódio | Indicações amplas | pH ≤ 7,2 com lesão renal; tricíclicos; PCR por hipercalemia; não rotineiro na hipercalemia |
| Sulfato de magnésio | Faltavam Pritchard, ajuste renal e critérios de suspensão | Incluídos |
| Ácido tranexâmico | Só a velocidade dos ensaios | Anotado o limite de bula de 50 mg/min |
| Terlipressina | Contraindicações imprecisas; uma apresentação | Contraindicações de bula; duas apresentações; dose por faixa de peso |
| Acetilcisteína IV | Volumes fixos | Volumes menores abaixo de 40 kg; número de ampolas |

A aritmética de todos os preparos e concentrações foi conferida e estava correta.

## Disponibilidade no SUS

A RENAME 2024 não tem relação de uso hospitalar: a ausência nela não significa que o hospital não disponha do medicamento. Dos 83 itens, 43 têm alguma apresentação na RENAME. Ficam fora, entre outros, fentanil, etomidato, cetamina, propofol, midazolam injetável, succinilcolina, rocurônio, vasopressina, nitroglicerina, nitroprussiato, adenosina, manitol, gluconato de cálcio e os injetáveis de ácido tranexâmico, omeprazol e ondansetrona.

Trombolíticos: alteplase e tenecteplase são custeadas por procedimento hospitalar; a tenecteplase também no pré-hospitalar (SAMU). No AVC isquêmico, o PCDT de 2023 prevê só alteplase, até 4,5 h. A CONITEC registrou em 2018 a descontinuação da estreptoquinase pelo fabricante.

## Não verificado em fonte lida

Trinta e dois itens trazem a linha "Não verificado em fonte" no cartão. Os principais:

- Tetos e faixas: noradrenalina 1 mcg/kg/min; fenitoína 1.500 mg; potássio 20 mEq/h em acesso central; bicarbonato 1–2 mEq/kg em bólus.
- Doses: dexametasona na meningite, no edema tumoral e na COVID-19; manitol 0,5–1 g/kg; salina 3% na hipertensão intracraniana; alteplase na PCR por TEP; magnésio no torsades pela AHA; hidrocortisona na anafilaxia; complexo protrombínico e plasma na reversão de varfarina.
- Outros: adenosina 3 mg no transplantado; amiodarona na FA pré-excitada; duração e janela de risco da succinilcolina; associação de haloperidol com prometazina; janelas de tempo da protamina; disponibilidade atual da estreptoquinase.

## Fora desta etapa

Antibióticos empíricos de sepse, soros antiveneno, hidroxocobalamina, glucagon como item próprio, levetiracetam e valproato IV, ticagrelor, prasugrel e fondaparinux não foram incluídos como cartões; alguns aparecem citados nas observações.

# Prescrição de adulto — fase 1 (08/12/2026)

Esta fase traz o mecanismo de prescrição, sem medicamentos novos.

- **Conduta da ficha em lista numerada.** O item 1 ("ANAMNESE + EXAME FÍSICO") é fixo; os demais entram por clique (medicamentos, exames, linhas padrão) ou por digitação, e a numeração é automática.
- **Linhas de prescrição prontas** para 47 itens de emergência, no formato "NOME DOSE (N AMP) + DILUENTE VOLUME VIA VELOCIDADE". Cada linha foi escrita só com dados que já estavam no cartão conferido (dose, via, preparo). Nas infusões contínuas, a linha usa o preparo do cartão e a vazão calculada.
- **Conferência independente das linhas.** Um revisor comparou as 85 linhas com os cartões: nenhuma conta de ampolas, comprimidos ou mL estava errada. Foram feitos 20 ajustes, entre eles: diazepam passou a seguir o peso (0,2 mg/kg, teto de 10 mg); a diluição da naloxona, que não estava no cartão, saiu; omeprazol passou a citar o diluente próprio; "EV lento" virou o tempo que o cartão traz; a menor dose vem primeiro; as infusões mostram a dose junto da vazão e saem em branco se a dose digitada estiver fora da faixa do cartão.
- **Sem linha por enquanto:** itens cuja dose ou cuja diluição usual ainda depende de conferência (dexametasona, manitol, bicarbonato, dipirona injetável, cetoprofeno, escopolamina, drogas de intubação por kg, entre outros). Entram na fase 2.
- **Receita de alta no modo Adulto**, por ora só para AAS, clopidogrel e prednisona. Antimicrobianos e controlados sairão em blocos separados; os cabeçalhos desses blocos serão conferidos na fase 2.
- **Testes automáticos** em `tests/app.test.js` (48 verificações).

# Prescrição de adulto — fase 2 (08/12/2026)

O modo Adulto ganhou os medicamentos de uso comum no pronto-socorro e na alta. Cada cartão traz apresentações, dose usual, indicação, cuidados, a linha pronta para a conduta (só o que é feito na unidade) e o texto da receita de alta, com opções de posologia e duração. O rodapé do cartão mostra a disponibilidade no SUS (RENAME 2024), a fonte e o que não foi confirmado em fonte lida.

## Como foi conferido

Rascunho redigido por categoria e enviado a cinco revisores independentes: quatro conferiram, item por item, apresentações, doses, linhas de conduta e receitas em bulas brasileiras, RENAME 2024 e diretrizes; o quinto conferiu o receituário exigido para antimicrobianos e controlados. As bulas foram lidas, na maioria, em cópias de agregador (Consulta Remédios), e não no bulário da Anvisa; algumas em PDF do fabricante. Regra aplicada às divergências: **quando hábito e bula divergem, a linha segue a bula**, e o que ficou sem fonte perdeu a linha ou a receita.

## Receituário

Fontes: Portaria SVS/MS 344/1998 e suas listas atualizadas (RDC 1.036/2026), RDC 1.000/2025 (receituários e receita eletrônica), RDC 471/2021 e IN 360/2025 (antimicrobianos), IN 285/2024 (isentos de prescrição).

| Bloco da receita | Entram | Regra |
|---|---|---|
| Antimicrobianos — receita em 2 vias | Antibióticos sistêmicos e também tópicos, colírios, otológicos e vaginais (mupirocina, ácido fusídico, sulfadiazina de prata, tobramicina, ciprofloxacino, cloranfenicol, polimixina B + neomicina, metronidazol) | Válida por 10 dias; a 2ª via fica na farmácia |
| Receita de controle especial — 2 vias | Tramadol, paracetamol + codeína, haloperidol | Válida por 30 dias; exige CPF do paciente |
| Notificação de receita B (azul) | Diazepam, clonazepam | Válida por 30 dias; uma substância por notificação; o texto gerado serve como a receita que acompanha a notificação |
| Receita simples | Antifúngicos, antivirais, antiparasitários (fluconazol, aciclovir, valaciclovir, oseltamivir, ivermectina, albendazol, secnidazol, nistatina), prometazina, ciclobenzaprina, neomicina + bacitracina (isento de prescrição) | — |

A pedido do médico (09/12/2026), o bloco de antimicrobianos deixou de trazer o cabeçalho "receita em 2 vias": o texto é colado no receituário do hospital, que já sai em duas vias. Os antibióticos continuam em bloco separado, no fim da receita, só com a via de uso; o aviso sobre o bloco aparece acima do texto, fora do que é copiado.

Não foram incluídos na receita de alta: morfina oral (exigiria notificação A) e misoprostol (uso restrito a hospitais cadastrados). Regras próprias do estado de São Paulo não foram consultadas.

## Principais correções feitas após a conferência

| Item | Problema no rascunho | Como ficou |
|---|---|---|
| Ciprofloxacino otológico | A associação com hidrocortisona aparecia como utilizável com tímpano perfurado | Duas apresentações: com corticoide (contraindicada na perfuração e na otite média) e sem corticoide (a indicada nesses casos) |
| Vancomicina | Volumes de diluente davam 5,5–8 mg/mL em pacientes pesados (limite: 5 mg/mL) | Volume passa a 500 ou 1.000 mL conforme a dose; tempo de infusão calculado a 10 mg/min |
| Clorpromazina na enxaqueca | Linha IV diluída, sem fonte; repetição a cada 15–30 min | Via IM, 0,1–0,25 mg/kg, repetir após 1 h até 3 doses (protocolo ABN/SBCe 2018); a via IV é fora de bula |
| Cetorolaco injetável | Só 30 mg; "1 ampola" ambíguo (há ampola de 60 mg) | Linhas de 15 e 30 mg em mL; teto de 60 mg/dia para 65 anos ou mais e menos de 50 kg |
| Formoterol + budesonida | "No máximo 12 por dia" | 8 cápsulas por dia (bula da cápsula); 12 inalações só no inalador multidose |
| Ivermectina | "3 comprimidos" para todo paciente acima de 80 kg (subdose a partir de 95 kg) | Faixas de 15 kg até 140 kg (200 mcg/kg) |
| Ciprofloxacino e norfloxacino | Cistite entre as indicações | Quinolonas fora da cistite não complicada (SBI/Febrasgo/SBU 2020 e EAU); norfloxacino mantido com alerta no cartão |
| Oxacilina | 1–2 g em 100 mL (fora da faixa de concentração da bula lida) | IV direta lenta, 5 mL de água destilada por frasco, em 10 min |
| Fluconazol | 150 mg em dose única na candidíase oral | 100 mg/dia por 7–14 dias; via oral contraindicada na gestação |
| Lactulose na encefalopatia | 30–45 mL, 3 a 4 vezes ao dia | 60 mL/dia, até 150 mL/dia (bula) |
| Enema de fosfato | 130 mL (frasco inteiro) | 100 mL, dose única em 24 h |
| Metoclopramida e bromoprida em gotas | 50 gotas; gotas pediátricas de bromoprida no adulto | 53 gotas (21 gotas/mL); bromoprida em solução de 1 mg/mL (10 mL) |
| Simeticona | 40 gotas; "comprimido de 125 mg" | 16 gotas; cápsula de 125 mg |
| Tenoxicam | 20–40 mg para qualquer indicação | 20 mg; 40 mg só no pós-operatório e na gota; reconstituição descrita |
| Dexametasona no pronto-socorro | Dose única de 10 mg para tudo, inclusive asma e DPOC | Alergia 4–8 mg IM (bula); enxaqueca 10 mg IV e faringoamigdalite até 10 mg (fora de bula, com fonte); asma e DPOC retiradas |
| Colchicina | Esquema sem fonte declarada | Dose baixa da diretriz ACR 2020, adaptada ao comprimido de 0,5 mg; ajuste renal da bula; esquema horário antigo desaconselhado |
| Hidroxizina | "Evitar" com drogas que prolongam o QT | Contraindicada (bula); máximo de 10 dias |
| Oximetazolina | Até 5 dias | Até 3 dias (bula) |
| Cetoconazol creme | 2 vezes ao dia | 1 vez ao dia (bula) |
| Nitrofurantoína | Contraindicada só com depuração abaixo de 30 | Evitar abaixo de 60 mL/min |
| Ceftriaxona na gonorreia | Sem a azitromicina | 500 mg IM mais azitromicina 1 g VO (PCDT 2022) |
| Secnidazol | Vaginose entre as indicações; receita em 2 vias | Indicação retirada; receita simples |
| Neomicina + bacitracina | Receita em 2 vias | Isento de prescrição: receita simples |
| Insulina regular de correção | Escala habitual de 2 a 10 UI, sem fonte e mais agressiva acima de 300 mg/dL; repetição em 4 h | Tabela da SBD 2026 (colunas usual e sensível); correção a cada 6 h; limites de uso da escala isolada |
| Profilaxia do tétano | "Nunca imunoglobulina" no ferimento limpo; faltavam ferida puntiforme e politrauma | Texto conforme o quadro do Guia de Vigilância em Saúde; imunoglobulina humana para imunodeprimidos |
| Haloperidol oral | Repetir após 1 h; teto de 20 mg/dia | Repetir só após 8–12 h; máximo de 15 mg/dia e de 5 mg/dia no idoso |
| Clonidina | Comprimido de 0,200 mg; repetição horária até 0,6 mg | Comprimidos de 0,100 e 0,150 mg; 0,1–0,2 mg, sem repetição horária; conduta da diretriz de 2025 |
| Rivaroxabana | Receita só dos primeiros 21 dias | Duas apresentações: 15 mg (21 dias, 42 comprimidos) e 20 mg a partir do 22º dia; ajuste renal da bula |
| Levonorgestrel | Repetir se vomitar em 2 h; frase sobre IMC | Repetir se vomitar em 4 h (bula); contraindicações da bula; frase sobre IMC retirada |
| Midazolam IM na agitação | Repetir após 10–20 min | Repetir após 30 min; evitar na intoxicação alcoólica |
| Clonazepam em gotas | Sem orientação de diluir | Gotas diluídas em água (bula); repetir após 1 h |
| Soro glicosado 5% | 200 kcal por litro; linha de 1.000 mL em 8 h | 170 kcal por litro; linha única de 500 mL; alerta de hiponatremia |

## Linhas de conduta dos itens de emergência

Os itens de emergência que tinham ficado sem linha na fase 1 ganharam a sua, conferida contra o cartão e a bula: drogas de intubação, trombolíticos, eletrólitos, anticonvulsivantes, antídotos e sintomáticos. Dos 83 itens de emergência, 79 têm linha; ficam sem linha dexametasona injetável, manitol e bicarbonato (dose não verificada) e protamina (dose depende da heparina recebida).

| Item | Problema na primeira redação | Como ficou |
|---|---|---|
| Fenobarbital | "Em 30 min" fixo passava de 60 mg/min em pacientes pesados | Tempo calculado para nunca passar de 50 mg/min; sem diluente (a bula não traz) |
| Fenitoína | SF 250 mL deixava a solução abaixo de 5 mg/mL | SF 100 mL até 1.000 mg e 150 mL acima disso; tempo calculado a 50 mg/min |
| Sulfato de magnésio | Linhas sem indicação (2 g em 2 min poderia ser escolhida para asma) | Cada linha termina com a indicação; asma vem primeiro |
| Cloreto de potássio | Vazão fixa; linha para acesso central | Só a linha periférica, "a até 250 mL/h (máx. 10 mEq/h)" |
| Dipirona injetável | Água destilada; "EV lento" sem tempo | SF 0,9% e 5 min (bula: no máximo 1 mL por minuto) |
| Etomidato | "Em bólus" | "EV lento em 30–60 s" (bula) |
| Enoxaparina | Doses que a seringa não entrega (64, 65 mg) | Arredondada para 10 mg; linha de 1 vez ao dia para depuração abaixo de 30 mL/min |
| Alteplase no IAM | Entre 65 e 66 kg o cartão dava 48,8 e 32,5 mg | Dose cheia (50 e 35 mg) a partir de 65 kg, no cartão e na linha |
| Drogas de intubação | mg e mL não fechavam após o arredondamento | Dose arredondada para um volume mensurável; succinilcolina e rocurônio informam o número de frascos |
| Salina a 3% | Preparo de 133,5 mL, que não se mede | Preparo de 500 mL e infusão de 150 mL |
| Ácido tranexâmico | Só 10 min (ensaios) | Linha de 20 min (limite de bula) primeiro; a de 10 min continua disponível |

Ordem das opções: a menor dose vem primeiro em tudo o que é titulável ou repetível. Na sequência rápida de intubação a dose plena vem primeiro, porque o risco é a subdose; a exceção é a dextrocetamina, em que 0,5 mg/kg vem antes.

## Números da fase 2

- 132 medicamentos novos em 17 categorias; o modo Adulto passa a ter 215 itens.
- 107 itens novos têm receita de alta e 82 têm linha de conduta.
- 18 itens novos trazem a linha "Não verificado em fonte" no cartão, quase sempre por detalhe (duração que a bula não fixa, disponibilidade comercial). Onde o detalhe não confirmado entraria numa linha, ele sai entre colchetes (volume de diluente da ampicilina + sulbactam e da cefepima) ou a linha foi retirada (xarope de cloreto de potássio).
- Testes automáticos: 103 verificações em `tests/app.test.js`.

## Diferenças em relação ao hábito, para o médico decidir

- **Dipirona EV:** a linha sai com SF 0,9% e "em 5 min"; a bula não cita água destilada como diluente.
- **Dexametasona 10 mg IM:** mantida como opção, mas a bula traz 4–8 mg IM na alergia aguda, e a evidência na enxaqueca e na faringoamigdalite é sobretudo com as vias IV e oral.
- **Clorpromazina na enxaqueca:** só a via IM; quem usa a via IV diluída precisa digitar a linha.
- **Oxacilina:** linha de IV direta lenta, e não a infusão em 100 mL.
- **Norfloxacino:** mantido, com alerta de que as diretrizes desaconselham quinolona na cistite simples.

## Sugestões dos revisores não incluídas nesta fase

Salbutamol spray como receita de alta; gentamicina colírio, tetraciclina pomada oftálmica e hipromelose (as opções da RENAME); gota otológica da RENAME (polimixina B + neomicina + fluocinolona + lidocaína); colírio anestésico e fluoresceína; enoxaparina profilática; tenecteplase em meia dose para maiores de 75 anos; fenitoína de manutenção; pantoprazol em infusão contínua. As doses desses itens não foram conferidas.

## Revisão final do conjunto

Um revisor independente examinou o ramo inteiro, comparou 6.267 saídas com a versão publicada (pediatria e emergência inalteradas, exceto a alteplase no IAM) e exercitou a página em 1366×768. Achou um problema crítico e sete importantes, todos no caminho entre o clique e o texto final; foram corrigidos, cada um com teste automático.

| Achado | Como ficou |
|---|---|
| Rivaroxabana: trocar a apresentação para 20 mg tirava da receita os 21 dias de 15 mg | A receita passa a ser marcada **por apresentação**: 15 mg e 20 mg entram juntas |
| Item sumia da receita ao trocar a apresentação para marcar a conduta (ampola na unidade, comprimido para casa) | Trocar a apresentação exibida não mexe na receita; o cartão avisa "Na receita: …" |
| Linhas por kg aceitavam qualquer peso na aba Ficha (700 kg, 12 kg, "1.200") | Só há linha por kg entre 30 e 300 kg, no cartão e na Ficha; a Ficha mostra o peso usado; "Limpar" apaga o peso |
| Busca da Ficha sem o nome do item em cada grupo de linhas | Nome do item acima de cada grupo; aviso quando faltam linhas por falta de peso |
| Linha de conduta cortada no seletor em 1366 px (asma e torsades pareciam iguais) | A linha escolhida aparece por extenso acima do botão; o botão insere exatamente esse texto |
| Dose máxima da lidocaína espremida na vertical | Valor passa para a linha de baixo quando o rótulo é longo |
| Numeração da conduta cortava doses digitadas ("2.400.000 UI" virava "400.000 UI") | Só é retirado número de lista de 1 ou 2 dígitos |
| Itens com detalhe não verificado tinham linha ou receita | Xarope de potássio sem linha nem receita; volume de diluente entre colchetes; dose não verificada marcada no próprio item |

Também ajustado: oxacilina 2 g em IV direta passa a "em 20 min" (a bula fala em cerca de 10 min por injeção de até 1 g).

Ficaram registrados como menores, sem correção nesta fase: aviso "acima de 150 kg" com limite de 300; arredondamento que passa em até 5 mg do máximo do cartão (etomidato, succinilcolina, enoxaparina); busca da Ficha limitada a 12 linhas sem aviso; busca dentro de uma categoria aberta não procura nas outras; foco do teclado ao trocar de filtro; impressão de todos os blocos de receituário na mesma folha; "Limpar" não reinicia apresentações nem a busca; trocar a apresentação de um item de adulto zera a duração escolhida do homônimo pediátrico.

# Ajustes de 09/12/2026

- **Receita com antibiótico sem o cabeçalho de 2 vias**, a pedido do médico (ver a seção Receituário).
- **Hidratação oral na dengue (grupos A e B)**, nos modos Pediatria e Adulto. Fonte: Ministério da Saúde, "Dengue: diagnóstico e manejo clínico — adulto e criança", 6ª edição, 2024, lida no PDF oficial (Quadro 3, fluxograma, Apêndice H e cartão de acompanhamento).
  - Adulto: 60 mL/kg/dia, um terço em soro de reidratação oral e dois terços em líquidos caseiros; o exemplo do manual (70 kg: 4,2 L por dia, 1,4 L nas primeiras 4 a 6 horas) é reproduzido pelo cálculo.
  - Criança (menos de 13 anos): até 10 kg, 130 mL/kg/dia; acima de 10 até 20 kg, 100 mL/kg/dia; acima de 20 kg, 80 mL/kg/dia; um terço em soro de reidratação oral; um terço do volume nas primeiras 4 a 6 horas. A regra foi aplicada ao pé da letra e tem degraus nas trocas de faixa (10 kg: 1.300 mL; 11 kg: 1.100 mL).
  - Duração: toda a febre e mais 24 a 48 horas.
  - Volumes arredondados para 50 mL. Os sinais de alarme do texto da receita vêm do cartão de acompanhamento do manual.
  - Não constam do manual, e por isso não entraram: volume por tomada conforme a idade, quantidade em copos e lista de líquidos a evitar.
- **Redesenho da interface** (aprovado pelo médico a partir de prévias e de um rascunho feito no Superdesign): tema escuro; lista de medicamentos à esquerda, cartão do item escolhido no centro e receita à direita; cabeçalho em uma linha; cor de destaque diferente em Pediatria (verde-água) e Adulto (azul); resposta visual ao cursor, ao clique e ao foco. O cartão foi reorganizado em dose, "Na unidade", "Para casa" e "Cuidados". Nenhuma dose, linha de conduta, receita ou texto clínico mudou; os testes de cálculo e de texto continuam os mesmos. Junto: a idade digitada na Pediatria deixou de aparecer na linha de informação da receita do Adulto.
  - Revisão independente do redesenho: comparou 1.745 combinações de item, apresentação e peso com a versão publicada (nenhum dado mudou) e clicou nos 282 itens (lista e cartão nunca divergem). Achou um problema sério e quatro importantes, todos corrigidos com teste: a lista passou a mostrar a dose em mg, e não o volume, que depende do frasco escolhido; abaixo da idade mínima a lista mostra o aviso no lugar da dose; peso fora da faixa (adulto com menos de 30 kg, criança com menos de 3 kg) não gera resumo calculado; busca ou categoria nova abre no primeiro item, no topo da lista; o foco do teclado volta ao controle usado depois de cada clique, só o item escolhido entra na ordem do Tab e a seta para baixo na busca leva à lista. Também: a roda do mouse rola a fileira de filtros.
  - Ficaram como menores: em 1024 px de largura, com a receita aberta, o seletor de apresentação corta rótulos longos; o destaque do item escolhido depende sobretudo da barra lateral colorida; as cores de Pediatria e Adulto têm luminosidade parecida (a diferença é de matiz); em navegadores muito antigos o esmaecimento dos filtros e o tema das barras de rolagem não aparecem.
- **Classes do Adulto no topo** (pedido do médico): os filtros do topo mostravam só as classes de emergência, e para chegar a um medicamento de receita era preciso voltar a "Todos". Agora há um seletor de grupo ao lado dos filtros — "PS geral e alta" (que abre primeiro) e "Emergência" — e os filtros mostram as classes do grupo escolhido. Abrir uma classe pela tela "Todos" acerta o grupo sozinho. A busca passou a valer para todas as classes: ao digitar, a classe aberta dá lugar a "Todos" (também na Pediatria).

# Entrega 1 de 11/12/2026 — o que atrapalhava no plantão

Pedidos do médico depois de usar o aplicativo na Santa Casa. O desenho aprovado está em `docs/superpowers/specs/2026-12-11-praticidade-plantao-design.md`.

- **Tema claro**, porque o escuro fica ilegível no monitor do hospital. Botão "Claro/Escuro" no topo; a escolha fica guardada no navegador (é a única coisa que o aplicativo guarda, e não é dado de paciente). Sem escolha guardada, vale a preferência do sistema.
- **Classes do topo sem rolagem lateral**: no computador as classes quebram em linhas (o computador do hospital não tem rolagem horizontal).
- **Receita em partes, sem avisos e sem impressão**: o receituário é feito no Wareline, que já gera o receituário comum e o especial. A receita sai separada em blocos, cada um com seu botão de copiar: comum (inclui antibiótico), controle especial (lista C1 e opioides de receita branca) e um bloco por medicamento de Notificação B. Os títulos dos blocos aparecem só na tela; o texto copiado não leva cabeçalho nem aviso de receituário. Saíram o botão de imprimir e a folha de impressão.
- **"Novo paciente"**: limpa peso, idade, busca, itens marcados, opções escolhidas e a Ficha, com confirmação quando há receita ou ficha em andamento.
- **Busca**: aceita vários termos (todos precisam casar); no nome vale qualquer posição, na apresentação, na indicação e no nome comercial só o início da palavra ("dor" não acha mais "vasodilatador"). A busca da Ficha avisa quando há mais resultados do que os 12 mostrados.
- **Pendências menores resolvidas**:
  - doses por kg que são escritas na conduta (indução, bloqueador neuromuscular, fenobarbital) arredondam para baixo, nunca acima da dose por kg que a própria linha anuncia (antes: 70 kg de etomidato saía 22 mg com rótulo de 0,3 mg/kg = 21 mg; agora 20 mg);
  - aviso de peso do Adulto cita 300 kg (limite do modo), e não 150;
  - volumes a partir de mil com ponto de milhar (vancomicina: "1.000 mL");
  - enema de fosfato sem "(1 fr)"; alteplase no IAM com "50 mg a partir de 65 kg" e "35 mg a partir de 65 kg"; salina a 3% com um único preparo (500 mL) e o bólus de 150 mL tirado dele;
  - trocar a apresentação no Adulto não zera a duração escolhida; o foco do teclado acompanha a classe escolhida; faixa de infusão com mínimo igual ao máximo aparece como um número só.
- **Busca por nome comercial**: 396 nomes comerciais em 224 itens (por exemplo, "profenid" acha o cetoprofeno; "novalgina", a dipirona). Servem só para a busca e para a linha "Nomes comerciais" do cartão: a conduta e a receita continuam pelo nome genérico.
  - Cada nome foi conferido na bula publicada em consultaremedios.com.br (princípio ativo e forma compatíveis com o item); os endereços estão em `docs/nomes-comerciais-fontes.json`. O bulário da Anvisa não pôde ser lido deste ambiente.
  - Ficaram fora: marcas com composição diferente da do item (Somalgin Cardio, Tandrilax, Dramin sem B6, Sorine, Lisador, Buscoduo e outras); marcas cuja bula só mostra outra via ou forma (Ancoron e Gardenal nos itens injetáveis, Akineton, Dilacoron, Pulmicort, Miflasona no item de spray); marcas sem bula localizada ou possivelmente descontinuadas (Levophed, Quelicin, Ketalar, Inderal, Floxacin, Streptase, Toradol e outras); e Dalacin C nos itens injetáveis de clindamicina, por não ter fonte lida. Por isso propranolol, norfloxacino e estreptoquinase não têm nome comercial.
  - Limites conhecidos: Capoten e Zofran entraram com composição conferida, mas sem confirmação de que seguem à venda; em cartões que reúnem duas concentrações ou dois sais (permetrina 1% e 5%, diclofenaco sódico e potássico, naproxeno, ciprofloxacino otológico com e sem corticoide), a linha lista as marcas juntas — daí o lembrete "confira forma e concentração".

## Revisão independente da entrega 1

Um revisor independente testou a entrega no navegador (cerca de 600 consultas de busca, 541 pesos de 30 a 300 kg, 2.230 saídas de receita comparadas com a versão publicada, os 282 itens nos dois temas). Não achou nada crítico: nenhuma dose acima do rótulo nas linhas alteradas, nenhum aviso de receituário no texto copiado, nenhum dado gravado além do tema, nenhum erro de JavaScript; as 1.450 receitas pediátricas saem idênticas às publicadas, e no adulto só mudam as de itens controlados, pela troca do cabeçalho. Achados importantes, todos corrigidos com teste:

| Achado | Correção |
|---|---|
| Em janela estreita (zoom de 150% num monitor de 1366 px, ou celular), a folha da receita não rolava e as partes extras ficavam inalcançáveis | A folha rola por dentro em qualquer largura; abrir a folha não apaga mais a marca de várias partes |
| Na altura útil de um monitor de 768 px, a segunda parte da receita ficava fora da vista, com risco de copiar só a primeira | Aviso em destaque no alto ("Receita em 2 partes, uma para cada receituário: Receita · Controle especial"), botões "Copiar 1 de 2: Receita" e "Copiar 2 de 2: Controle especial", e primeira caixa mais baixa |
| Termo com hífen, barra ou dois-pontos nunca casava ("pré-eclâmpsia", "50 mg/mL", "1:1.000") | Sinais separam termos do mesmo jeito na consulta e no texto |
| Diagnóstico escrito como palavra composta deixou de ser achado ("amigdalite" × "faringoamigdalite", "sinusite" × "rinossinusite") | Termos de 5 letras ou mais valem em qualquer posição da indicação; só os curtos exigem início de palavra |
| Em 1024 px, a busca da Pediatria ficava com 61 px | Entre 980 e 1279 px os botões extras encolhem ("Novo", só o ícone do tema) e os campos de peso e idade estreitam: a busca fica com mais de 200 px |

Menores corrigidos junto: "Novo paciente" zera o contador da aba Ficha; contraste do tema claro (texto de exemplo dos campos, verde da Pediatria, borda de campos e chips agora com 3:1, item escolhido da lista mais marcado); a busca também procura a via e a classe ("im", "alergia"), entende "itu", "sf", "sg", "ev", "sro", "sca" e "pcr", e só casa nome comercial a partir de 4 letras ("dor" não traz Dormonid); busca só com sinais não lista tudo; o foco do teclado acompanha o grupo e a classe abertos pela tela "Todos"; etomidato no teto mostra "máx. 60 mg"; salina a 3% diz como tirar o bólus dos 500 mL preparados; saiu "não exige receita em 2 vias" do cartão de neomicina + bacitracina.

Ficaram como estão, por decisão registrada:

- **Arredondamento para baixo nas linhas por kg.** No pior caso a linha fica 15% abaixo da dose por kg anunciada entre 50 e 120 kg (succinilcolina "1 mg/kg" a 59 kg: 50 mg) e até 23% abaixo entre 30 e 40 kg. Passos menores reduziriam a perda, mas dariam volumes pouco práticos (etomidato 21 mg = 10,5 mL, mais de uma ampola). As linhas que abrem primeiro na intubação ficam em pelo menos 1,21 mg/kg de succinilcolina e 1,06 mg/kg de rocurônio.
- **Enoxaparina (1 mg/kg), vancomicina (15 mg/kg) e fenitoína** continuam arredondando ao valor mais próximo (seringa de 10 em 10 mg; frascos de 500 mg): a enoxaparina pode passar do rótulo em até 14% a 35 kg, e a vancomicina fica dentro da faixa de 15–20 mg/kg do cartão.
- **Texto editado da receita** é refeito quando se muda o peso, os itens ou o item aberto (o aviso do painel diz para editar por último).
- **Portaria 344/98, art. 57** (lida): cada receita de controle especial leva no máximo 3 substâncias da lista C1. Hoje o bloco "Controle especial" só pode reunir 3 substâncias (codeína em associação, tramadol e haloperidol); se entrarem outras, o bloco precisará se dividir.
- Não verificado: navegador antigo de verdade, o monitor do hospital (o contraste é cálculo) e a colagem no Wareline.

Uma segunda revisão de telas, feita em outra sessão sobre um commit anterior (1366, 1024 e 390 px, claro e escuro), apontou os mesmos pontos principais — folha da receita sem rolagem no celular, busca espremida na Pediatria em 1024 px, bordas fracas no tema claro, contraste do texto de exemplo e do verde da Pediatria, rótulo "notificação b", cor do tema fixa — todos já corrigidos acima; conferido de novo em 390×844 com cinco itens e quatro partes (o último "Copiar" é alcançável). Dela entrou ainda: "Copiado ✓" permanece como marca da parte já copiada e volta ao rótulo se o texto for editado. Ficaram como estão: no celular o cabeçalho fixo ocupa cerca de um terço da tela (o uso real é no computador); "Prurizin" aparece também no cartão pediátrico de hidroxizina, embora a bula lida só mostre comprimidos (a chave é compartilhada com o adulto; vale o lembrete de conferir a forma); "Imigran" foi conferido em comprimidos, e o item de sumatriptano aceita via oral.

# Entrega 2 de 11/12/2026 — medicamentos que faltavam e aba Escalas

## Medicamentos (11 itens novos e a meia dose do tenecteplase)

Levantados em bula lida (fabricante ou cópias em bula.com.br, consultaremedios.com.br e bulas.med.br; o bulário da Anvisa negou acesso) e na RENAME 2024. O levantamento completo, com as frases das bulas e os endereços, está em `docs/medicamentos-entrega2-fontes.md`.

| Item | O que entrou | Onde a bula diverge do hábito |
|---|---|---|
| Salbutamol spray (alta) | 2 jatos se necessário, no máximo 4 vezes ao dia; opção de 6/6 h por 5 dias | "4–8 jatos de 4/4 h" excede a bula; a GINA manda usar só se necessário depois da alta |
| Ipratrópio (alta) | spray: 2 jatos 4x/dia; gotas: 40 gotas 3–4x/dia | 20 gotas é dose de 6 a 12 anos; na asma a GINA manda suspender após a fase hospitalar |
| Gentamicina colírio | 2 gotas 3–4x/dia, em geral 7 dias | — |
| Tetraciclina pomada oftálmica | 5 mg/g (0,5%), a cada 4–6 h | a pomada do SUS não é a 1% |
| Hipromelose colírio | 0,3% e 0,5% | — |
| Colírio anestésico e fluoresceína | uso na unidade: linha de conduta, sem receita | não prescrever anestésico para casa |
| Polimixina B + neomicina + fluocinolona + lidocaína | 3–4 gotas 2–4x/dia | a bula não fixa duração nem idade mínima; contraindicada na perfuração do tímpano |
| Enoxaparina — profilaxia de TEV | 40 mg SC 1x/dia; 20 mg se depuração < 30 mL/min | a bula limita a 6–14 dias |
| Fenitoína — manutenção | 100 mg IV ou VO a cada 6–8 h; receita de controle especial | a bula não recomenda diluir; ataque de bula é 10–15 mg/kg (o item de ataque já registra a diferença) |
| Pantoprazol injetável | 80 mg em bólus + 8 mg/h por 72 h, ou 40 mg 12/12 h | o esquema contínuo consta da bula brasileira |
| Tenecteplase | segunda linha com a meia dose por faixa de peso, para maiores de 75 anos | a bula dosa só por peso; a meia dose vem do STREAM, da ESC 2023 (IIa) e da SBC 2015 |

Não verificado em fonte, e dito no cartão: o preparo da infusão contínua de pantoprazol (2 frascos + 100 mL de SF, a 12 mL/h) é cálculo, a validar com a farmácia; a bula profissional vigente do tenecteplase não pôde ser aberta; duração do tratamento nos itens em que a bula não a fixa (ipratrópio na alta, tetraciclina, gota otológica); início e duração do efeito da tetracaína + fenilefrina; pomada oftálmica de gentamicina (consta na RENAME, bula não localizada).

**Receita de controle especial em lotes de até 3 substâncias** (Portaria 344/98, art. 57, lido): com a fenitoína, o aplicativo passa a ter quatro substâncias desse tipo, e o bloco se divide sozinho ("Controle especial (1 de 2)").

## Aba Escalas (30 escalas)

Cada escala foi conferida na fonte original ou na diretriz que a adota, por dois levantamentos independentes; os arquivos com os critérios, os endereços lidos e o que não foi lido estão em `docs/escalas-fontes-A.json` e `docs/escalas-fontes-B.json`. O cartão de cada escala cita a fonte e, quando há, o que não foi verificado.

- Neurologia: Glasgow (com "não testável": o total não é informado), Glasgow com resposta pupilar, NIHSS, ABCD2.
- Cardiologia: HEART, TIMI (sem supra), Killip, CHA₂DS₂-VA, CHA₂DS₂-VASc, HAS-BLED.
- Tromboembolismo venoso: Wells para TEP (duas leituras), Wells para TVP, PERC.
- Infecção: CURB-65, qSOFA, McIsaac, dengue (grupos A a D, pelo manual do Ministério da Saúde de 2024).
- Abdome: Alvarado, Glasgow-Blatchford. Rim: Cockcroft-Gault, CKD-EPI 2021.
- Trauma: regra canadense de TC de crânio, Ottawa (tornozelo, pé, joelho), Parkland.
- Pediatria: Glasgow pediátrico, PECARN (< 2 anos e ≥ 2 anos). Álcool: CIWA-Ar.

Decisões tomadas na montagem:

- **Ureia em mg/dL, não BUN.** CURB-65: ureia > 42 mg/dL (7 mmol/L × 6,006). Glasgow-Blatchford: 39 / 48 / 60 / 150 mg/dL de ureia; os números 18,2 / 22,4 / 28 / 70 que circulam são de BUN.
- **Dengue:** os nove sinais de choque do manual ficaram num critério só, para que taquicardia ou taquipneia isoladas não classifiquem o paciente como grupo D. Foram adotados os 8 sinais de alarme do fluxograma (o Quadro 1 do manual lista 7).
- **CHA₂DS₂-VA** (sem o ponto do sexo) vem primeiro, por ser o adotado pela ESC 2024 e pela SBC 2025; o CHA₂DS₂-VASc original fica disponível.
- **Wells para TEP:** a leitura em dois níveis (≤ 4 improvável; > 4 provável), que define D-dímero ou angiotomografia, é a principal; a de três níveis aparece ao lado. O D-dímero ajustado pela idade ficou de fora (diretriz não aberta).
- **Divergências entre fontes, com a versão adotada:** regra canadense, "2 ou mais vômitos" e "65 anos ou mais" (caixa do JAMA 2005); HEART, troponina 1–3× e ≥ 3× (folheto oficial); Wells TVP, cirurgia em 12 semanas (versão de 2003); PERC, saturação < 95% (versão de 2008); CIWA-Ar, faixas da ASAM 2020 (< 10, 10–18, ≥ 19).
- **Fórmulas conferidas com exemplos:** Cockcroft-Gault (60 anos, 70 kg, creatinina 1,0: 77,8 mL/min; mulher, 66,1); CKD-EPI 2021 (homem de 60 anos, creatinina 1,0: 86; mulher: 64); Parkland (100 kg, 50%: 20.000 mL).
- **Não verificado em fonte, e dito no cartão:** manual do ATLS (coeficientes de 3 e 4 mL e metas de diurese do Parkland); textos integrais de vários artigos originais lidos só em resumo ou em reprodução (Killip 1967, Lip 2010, Pisters 2010, Wells, Stiell, Sullivan 1989); fonte primária das faixas de gravidade do NIHSS; as traduções do NIHSS, do CIWA-Ar e do Glasgow pediátrico são próprias.

A linha da escala vai para o novo campo "Escalas e escores" da Ficha (sai como `ESCORES:` antes da HD) ou é copiada; reenviar a mesma escala troca a linha anterior.

## Revisão independente da entrega 2

Um revisor independente conferiu critérios, pontos e faixas das 30 escalas contra as fontes (os 48 artigos citados existem e correspondem), a classificação da dengue contra o manual do Ministério da Saúde e os 11 medicamentos contra o levantamento das bulas. Pela tela, testou 191.453 combinações de respostas (todas as possíveis em 25 escalas; 60 mil amostras em NIHSS, CIWA-Ar e dengue), sem nenhuma divergência entre o total exibido e a soma, e com toda soma possível caindo em exatamente uma faixa. Recalculou as fórmulas de forma independente para 660 entradas. Achados, todos corrigidos com teste:

| Gravidade | Achado | Correção |
|---|---|---|
| Crítico | Nos cálculos, o ponto era lido como milhar: creatinina "1.4" virava 14 (depuração de 3,9 em vez de 39 mL/min); peso "7.5" virava 75 no Parkland | Ponto ou vírgula valem como decimal; o ponto só é milhar com exatamente três algarismos depois ("1.000"); o que é ambíguo não é lido. As linhas de depuração de creatinina e de TFG repetem os valores usados (idade, peso, creatinina, sexo) |
| Importante | Parkland ignorava em silêncio o volume já infundido quando faltava o tempo, e mostrava "42.000 mL/h" com 7,9 h decorridas | Sem o tempo, pede o tempo; com menos de 1 h de janela, mostra quanto falta e manda titular pela diurese; tempo negativo não calcula; a vazão é arredondada uma vez só |
| Importante | A linha do Glasgow saía sempre com "TCE leve/moderado/grave", mesmo sem trauma | A linha traz só o total e os componentes; a classificação fica na tela, precedida de "Se for trauma craniano" |
| Importante | Wells para TEP com 2 a 4 pontos mostrava duas condutas opostas (D-dímero e "exame de imagem") | A leitura em três níveis ficou só com a prevalência; a conduta é a da leitura em dois níveis |
| Importante | "Fenitoína — manutenção" tinha linha IV sem as contraindicações da via | Acrescentadas: bradicardia sinusal, bloqueio sinoatrial, BAV de 2º e 3º graus, síndrome de Adams-Stokes, necrose por extravasamento |
| Importante | Reenviar o Glasgow apagava da Ficha a linha "ECG pediátrica" e qualquer anotação iniciada por "ECG" | O reenvio troca só a linha que aquela escala havia enviado; o resto do campo não é tocado |

Menores corrigidos junto: no Glasgow com pupilas, a reatividade precisa ser marcada (não vem mais pronta); item não testável do NIHSS aparece na linha ("NT: 5a"); escalas só de critérios, sem nada marcado, dizem "nenhum critério presente" na tela e na linha, e o PERC negativo lembra a condição de suspeita clínica baixa; Killip sai como "Killip III"; clicar de novo na opção marcada desmarca; a busca das escalas acha por problema clínico ("sepse", "hda", "embolia", "fa", "clearance", "amigdalite") e "sca" não traz mais "escala"; a linha longa (dengue com muitos critérios) rola dentro do quadro. Nos medicamentos: a opção de salbutamol de horário ficou rotulada como exacerbação de DPOC; saiu a opção de ipratrópio em gotas de 6/6 h (gastaria exatamente os 2 frascos); o spray de ipratrópio diz "uso contínuo, até reavaliação"; a gota otológica diz "1 frasco" e avisa que dois ouvidos pedem 2; as linhas do pantoprazol dizem "por 72 h" e "por 3 dias"; o ipratrópio cita a hipersensibilidade à atropina.

Ficaram como estão:

- **Em telas estreitas (celular), o quadro de resultado não acompanha a rolagem**: fica no fim do cartão. No computador ele acompanha, e em nenhuma das telas testadas cobre itens ou botões.
- **Lotes da receita de controle especial contam substâncias, não itens**: um bloco pode ter mais de 3 linhas se forem apresentações da mesma substância. O art. 57 fala em "substâncias constantes da lista C1 … ou medicamentos que as contenham"; a leitura por medicamento seria mais restritiva.
- **Glasgow pediátrico, 9 a 12**: o texto segue a tabela lida ("≤ 12 sugere TCE grave") e acrescenta que, na classificação usual do adulto, 9 a 12 é moderado.
- Não verificado pelo revisor: textos integrais de ESC 2024, SBC 2025, ESC 2019, ASAM 2020, ATLS e NICE (usou resumos); bulas além da do Hidantal injetável.

# Entrega 3 de 11/12/2026 — nome e ícone

Escolhidos pelo médico a partir de pranchas com as opções: nome **Dose e Conduta** e ícone da **gota com o sinal de mais, em fundo escuro** (degradê do azul do Adulto ao verde da Pediatria).

- O nome aparece no título da aba e no topo do site; entre 980 e 1279 px de largura o topo mostra só o ícone, para não tirar espaço da busca.
- O ícone da aba vai embutido na própria página (não depende de rede nem de outro arquivo). O arquivo `icone-180.png` serve ao atalho na tela de início do celular e no Dock do Mac; `icone.svg` é o desenho original.
- Antes de propor nomes, uma busca simples mostrou que "Beira Leito", "Guia Básico de Plantão", "Salva Plantão PS" e "PS Digital" já são aplicativos médicos, e por isso ficaram fora. Não foi feita consulta a registro de marca (INPI) para "Dose e Conduta".
- Endereço do site: https://doseeconduta.com.br (domínio próprio, registrado em 11/12/2026 no Registro.br e ligado ao GitHub Pages pelo arquivo `CNAME`). O endereço anterior, https://drgferrari.github.io/urgencia_emergencia/, redireciona para ele, assim como `www.doseeconduta.com.br`. O domínio precisa ser renovado todo ano (vence em 11/12/2027).

# Correções críticas de 15/12/2026

Origem: revisão geral de 14/12/2026 (análise do médico em Word, conferida item a item, mais a revisão do site em 390, 1024 e 1366 px). Esta entrega trata só dos erros que podiam levar dose errada ao texto copiado; os demais (altos e médios) ficam para as próximas.

- **Infusões**: a linha de conduta do cartão é refeita a cada tecla da "Dose desejada". Antes ela era calculada só quando o cartão era desenhado, e o botão "+ Conduta" enviava a vazão anterior ou "___ mL/h" (noradrenalina 70 kg: visor 13,1 mL/h e conduta 6,6 mL/h). Vale para os 22 preparos com linha de infusão.
- **Peso abaixo de 30 kg**: a busca de medicamento da Ficha e os botões "+ Conduta" e "+ Receita" dos cartões de Adulto ficam bloqueados, com aviso. Antes, com 10 kg, entravam "ADRENALINA 1 MG" e dipirona 1 g. Idade abaixo de 12 anos digitada na Pediatria (o campo fica escondido nas outras abas) gera aviso, sem bloquear.
- **Receita**: Adulto e Pediatria não se misturam. Ao marcar um item de uma aba com itens da outra já na receita, o site pergunta e, se aceito, retira os anteriores. Se o peso passa a ser de criança com itens de adulto já marcados, o painel da receita mostra aviso vermelho.
- **Troca de apresentação na Pediatria**: com o item já na receita, trocar a apresentação pede confirmação (acebrofilina 12 kg: de 2,4 mL do xarope pediátrico para 10 mL do adulto).
- **Peso e idade sempre legíveis**: os dois campos têm largura própria em qualquer tela. Entre 980 e 1279 px o peso aparecia cortado e a idade não aparecia; em 1280 a 1366 px a busca da Pediatria ficava com 39 a 125 px. Em celular de 320 a 360 px a idade também cortava.
- **Escalas só de caixas de marcar** (15: TIMI, HAS-BLED, Wells TEP e TVP, PERC, CURB-65, qSOFA, dengue, Alvarado, regra canadense, três de Ottawa e as duas do PECARN): sem nada marcado não há resultado nem envio à Ficha. Para registrar que nenhum critério está presente, o médico clica em "Nenhum critério presente"; o botão fica desligado quando há critério marcado.
- **"Limpar" da Ficha** passou a apagar também a idade e as respostas das escalas, por ser paciente novo.

## Revisão independente das correções críticas

Um revisor separado leu o diff, testou no navegador e rodou os testes novos contra 22 cópias do site com cada erro recolocado. Confirmou as seis correções e apontou o que entrou nesta mesma entrega: bloqueio também do "+ Receita" de adulto com peso de criança, aviso no painel da receita, aviso de idade no cartão de Adulto, "Limpar" da Ficha, botão de nenhum critério que apagava marcas, idade cortada em celular estreito, aba "Ficha (N)" quebrando em duas linhas e limites dos testes (29,9 e 30 kg; 11,5 e 12 anos).

Ficou para as próximas entregas, por decisão de escopo:
- Heparina com teto por hora: a linha ainda escreve a dose por kg pedida, e não a efetivamente infundida (item 8 da revisão de 14/12).
- A dose da infusão é guardada por medicamento, não por preparo (item 9).
- Escalas mistas (caixas e opções, como CHA₂DS₂-VA) ainda dão resultado com as caixas em branco.
- Na aba Adulto com peso abaixo de 30 kg os cartões ainda mostram o cálculo; só o envio para a conduta e para a receita está bloqueado.
- Criança sem peso e sem idade digitados não tem como ser reconhecida pelo site.

Não verificado: Safari e iPhone real (os testes rodam em Chromium); se o navegador suprimir a pergunta de confirmação, a troca não acontece, o que falha para o lado seguro.

Testes: `node tests/app.test.js` passou de 276 para 333 verificações.

# Correções altas e médias de 15/12/2026

Origem: os itens 6 a 9 e 11 a 24 da revisão geral de 14/12/2026 (o item 10 e os cinco críticos já tinham entrado na entrega anterior). Cada correção veio com teste que falhava antes dela.

## O que muda no uso

- **Peso e idade só aceitam número**: "12kg", "1,2,3", "-5" ou "12 5" deixam de ser lidos como 12 ou 125 e passam a dar "Peso inválido" ou "Idade inválida", sem cálculo. Aceita vírgula ou ponto, com até duas casas. Idade 0 é aceita (recém-nascido) e, se a unidade for anos, o aviso sugere usar meses. Idade acima de 18 anos avisa.
- **Peso fora da faixa não calcula**: Pediatria de 3 a 150 kg, Adulto de 30 a 300 kg. Fora disso o cartão mostra a etiqueta "Peso fora da faixa: dose não calculada" e a receita marca os itens calculados por peso com "[peso fora da faixa: dose não calculada]". Antes, 0,5 kg ou 500 kg davam dose. Item de adulto de dose fixa (ex.: amoxicilina 500 mg) mantém o texto; nesse caso só o aviso vermelho do painel muda, e ele mostra o peso como foi digitado.
- **Dipirona abaixo de 5 kg**: cartão, resumo e receita avisam "abaixo do peso mínimo (5 kg)". A injetável de 5 a 8 kg tem teto de 100 mg (0,2 mL). Com idade menor que 1 ano ou peso menor que 9 kg, o cartão mostra em vermelho "SÓ IM: não fazer IV" (bula da Novalgina injetável); nos demais, o lembrete fica em amarelo.
- **Intervalo alternativo**: oxacilina e penicilina cristalina mostram também a dose por tomada "se 4/4 h" e clindamicina "se 6/6 h". Na penicilina o teto é diário e não muda; na oxacilina e na clindamicina o teto é por dose, então o total do dia sobe no intervalo mais curto (oxacilina até 12 g/dia a 4/4 h; clindamicina até 3,6 g/dia a 6/6 h). Antes só havia a conta de 6/6 h (ou 8/8 h) e o texto mandava "4/4 ou 6/6 h".
- **Infusão por preparo**: a dose digitada é guardada por preparo, não por medicamento. Trocar de noradrenalina 4 mg/250 mL para 8 mg/250 mL não leva mais a dose digitada de um para o outro.
- **Heparina no teto**: quando o teto de 1.000 U/h corta a dose, a linha escreve "teto de 1.000 U/h = X U/kg/h" (a dose de fato infundida), e não mais os 12 U/kg/h pedidos. O teto existe só no preparo da SCA; o de TEP/TVP (18 U/kg/h) não tem teto. Infusão de dose única (heparina 12 U/kg/h na SCA) já vem preenchida. O visor e a linha passaram a dizer a mesma coisa no limite do teto e com dose fora da faixa.
- **NIHSS no coma**: com 1a = 3, o site só dá resultado se os itens seguirem a pontuação do coma: 1b 2, 1c 2, facial 3, motores 4, ataxia 0, sensibilidade 2, linguagem 3, disartria 2 e extinção 2. O botão "Coma: pontuar os itens obrigatórios" preenche todos de uma vez. "NT" continua aceito onde o formulário permite (membro amputado, ataxia, disartria no intubado), e o resultado avisa que NT no motor não vale para "não testável por coma". Olhar conjugado e campos visuais não são preenchidos pelo botão, e o resultado lembra de conferi-los. Antes, um paciente em coma podia sair com "NIHSS 12, moderado".
- **HEART de 0 a 3 com troponina elevada**: não aparece mais como baixo risco; a linha diz "troponina elevada: não é baixo risco".
- **Clearance de creatinina e CKD-EPI**: a linha copia a creatinina como foi digitada (0,80 não vira 0,8 e vice-versa não inventa casa).
- **Parkland**: sem o tempo desde a queimadura, a vazão vem com a ressalva "se iniciado na hora da queimadura"; com volume já infundido e sem tempo, pede o tempo em vez de dar vazão.
- **Vancomicina**: a linha diz os mg/kg reais e o motivo quando difere do pedido ("teto de 2.000 mg por dose" ou arredondamento a 250 mg).
- **Hidroxizina**: a dose não ganha mais a folga de arredondamento que deixava passar do máximo por kg.
- **Fenobarbital pediátrico**: texto refeito (bula do Fenocris: 15 a 20 mg/kg em 10 a 15 min, abaixo de 60 mg/min; o limite pediátrico de 1 mg/kg/min, que não está na bula, continua citado, e acima de 600 mg os 60 mg/min pedem mais de 10 min).
- **Ceftriaxona**: o volume do preparo IV é identificado como "(preparo IV)", para não ser lido como volume IM. (Em 20/12/2026 isso foi trocado: cada frasco diz no nome se é IV ou IM.)
- **Soro de reidratação, Plano A**: volume após cada evacuação por idade (menor de 1 ano, 1 a 10 anos, acima de 10 anos), no cartão e na receita. O Plano C avisa que o cartaz do Ministério não fixa teto de volume.
- **Receita e ficha editadas à mão**: o texto digitado só é refeito quando muda o que o site gera (item, apresentação, peso ou idade). Buscar ou abrir outro medicamento não apaga mais a edição. Ir à Ficha e voltar devolve a edição de cada painel.
- **Ficha**: ALTA, INTERNAÇÃO e TRANSFERÊNCIA são excludentes (vale a última; clicar de novo tira), inclusive se o desfecho foi digitado em minúsculas ("alta"). A mesma linha não entra duas vezes na conduta pelos botões; o botão mostra "Já está na conduta". Para repetir de propósito (exames seriados), basta digitar na caixa.
- **"Limpar" da Ficha e "Novo paciente"** fazem a mesma limpeza completa (peso, idade, receita, doses digitadas, escalas, ficha). O "Limpar" da Ficha pergunta antes sempre que há algo do paciente a perder (ficha, peso, idade, escala respondida ou receita).

## Revisão independente das correções altas e médias

Um revisor separado leu o diff e testou no navegador. Confirmou os itens 6 a 9, 12 a 14 e 16 a 24 e apontou dois bloqueios, corrigidos nesta mesma entrega: o NIHSS em coma ainda chegava a "12, moderado" (o bloqueio cobria só parte dos itens) e uma linha digitada à mão na receita de texto fixo sobrevivia à troca de peso (podia ficar com a dose do paciente anterior). Também entraram, a pedido dele: faixa de peso da receita pelo tipo do item, aviso de linha repetida nos botões rápidos, limpeza única de paciente, motivo na linha da vancomicina, via IM da dipirona em menor de 1 ano, textos dos alertas e testes de limite (3 e 150 kg, 83,3 kg na heparina, 4,5 kg na dipirona, 11 anos no soro).

Ficaram como estão, por decisão de escopo:
- Conclusão da Ficha em texto livre ("alta a pedido") não é reconhecida como desfecho: clicar em INTERNAÇÃO soma em vez de trocar.
- A Ficha não oferece atalho para exame seriado ("TROPONINA (2ª)"); repete-se digitando.
- Heparina na SCA de 83,35 a 83,39 kg: a linha diz "teto de 1.000 U/h = 12 U/kg/h", porque a dose efetiva arredonda para 12.
- A linha de conduta já enviada à Ficha não é refeita quando o peso muda (vancomicina 70 kg e depois 100 kg: ficam as duas linhas). Já era assim; a receita, sim, é refeita.
- Vancomicina com 37 kg: a manutenção sai 500 mg (13,5 mg/kg), com o motivo escrito, porque 750 mg passaria de 20 mg/kg.
- NIHSS: se "Demais itens = 0" for usado antes de marcar 1a = 3, olhar e campos visuais ficam em 0 sem exame; o resultado lembra de conferi-los, mas não obriga.
- NIHSS: trocar 1a de 3 para outro valor mantém os itens preenchidos pelo botão de coma; o médico precisa revisá-los.
- Escalas mistas (caixas e opções, como CHA₂DS₂-VA) ainda dão resultado com as caixas em branco.
- Dipirona de 3 a 4,9 kg: o site avisa, mas ainda mostra a conta.
- Depois de algumas ações o foco do teclado volta ao início da página.
- Itens de navegação e ferramentas novas da revisão de 14/12 não fazem parte desta entrega.

Não verificado: Safari e iPhone real (os testes rodam em Chromium). A convenção de pontuação do NIHSS no coma veio do manual do NINDS e de material de treinamento; os itens de olhar e campo visual ficaram manuais porque dependem do exame.

Uma segunda conferência independente, só dos ajustes acima, não achou dose errada nem texto de paciente anterior sobrevivendo (faixas de peso testadas em todos os itens; cerca de 25 sequências de edição da receita e da ficha). Achou o caminho do NIHSS com membros em NT e face normal, que ainda dava "12, moderado", e frases deste registro que não batiam com o site; ambos corrigidos. Também entraram a pedido dela: pergunta do "Limpar" da Ficha, desfecho em minúsculas, alerta vermelho de "só IM" na dipirona, peso como digitado nos avisos e visor da heparina igual à linha.

Testes: `node tests/app.test.js` passou de 333 para 435 verificações.

# Manitol e bicarbonato conferidos (15/12/2026)

Origem: duas das quatro doses que o resumo de 14/12 listava como não conferidas. Protamina e dexametasona bateram com as fontes e não mudaram.

- **Manitol 20%**: o tempo de infusão passou de "15–20 min" para "pelo menos 30 min", como na bula americana (ICU Medical, DailyMed), que dá 0,25 g/kg a cada 6–8 h. A faixa de 0,5–1 g/kg fica, por estar dentro da faixa de 0,25–1 g/kg da Brain Trauma Foundation (4ª ed.), que não fixa intervalo.
- **Bicarbonato de sódio 8,4%**: a dose passou de 1–2 mEq/kg para 1 mEq/kg por bólus, com teto de 50 mEq, conforme o Centro de Intoxicações do Children's Hospital of Philadelphia (QT3, antidepressivo cíclico, atualizado em 2025), que manda repetir até o QRS estreitar e manter pH de 7,45 a 7,55. Com 70 kg o cartão passa de 70–140 mEq para 50 mEq. Não foi encontrada fonte para 2 mEq/kg.

Continuam marcados como dose não verificada, sem linha de conduta: manitol (limite de osmolaridade e dose única de 0,5–1 g/kg) e bicarbonato fora do tricíclico (PCR por hipercalemia, acidose metabólica), porque a fonte lida trata só do tricíclico.

Não verificado: a suíte do navegador (`node tests/app.test.js`) não rodou nesta entrega, porque o ambiente não baixa o Chromium; os três testes novos estão no arquivo. Os valores dos cartões foram conferidos executando o script da página fora do navegador, antes e depois da mudança.

# Conduta e receita de injetáveis na Pediatria; lote 1 de medicamentos (20/12/2026)

Origem: pedido de Gabriel em 20/12. Na aba Pediatria, os antimicrobianos injetáveis não tinham botão para a conduta nem para a receita (caso concreto: ceftriaxona IM na otite média aguda que falhou com amoxicilina + clavulanato). Além disso, faltavam várias drogas de uso frequente.

## O defeito e a correção

Causa: as linhas de conduta existiam só na aba Adulto (cada item traz as suas, escritas à mão). Na Pediatria nenhum item tinha o bloco "Na unidade", e os injetáveis, por não terem receita, ficavam sem botão nenhum.

- **Linha de conduta na Pediatria**: todo item feito na unidade (injetáveis, nebulizações, hidratação, e também dipirona, paracetamol, ibuprofeno, prednisolona e salbutamol spray) ganhou o bloco "Na unidade" com "+ Conduta". A linha sai da mesma conta que o cartão mostra: dose, volume, de que solução é o volume, via e frequência. Há uma linha por via e por extremo da faixa de dose.
- **Travas da linha**: sem peso não há linha; fora de 3 a 150 kg, abaixo da idade ou do peso mínimos, também não. Itens cuja dose depende da idade (idade mínima, dipirona só IM no lactente, Plano C, ipratrópio spray) pedem a idade antes de gerar a linha. Comprimido só gera linha por via oral. Em gotas, a dose escrita é a das gotas inteiras e não passa do máximo da faixa. A linha escolhida volta à primeira quando peso, idade ou apresentação mudam.
- **Morfina**: a linha diz que o volume é da solução diluída e como diluir (a ampola é de 10 mg/mL; o volume sem esse aviso seria lido como dez vezes a dose).
- **Midazolam na crise convulsiva**: por via IM e intranasal a linha usa só 0,2 mg/kg, como o cartão já dizia; a ampola de 1 mg/mL gera linha só para a via IV.
- **Ceftriaxona pediátrica**: ganhou os frascos IM (1 g + 3,5 mL e 500 mg + 2 mL de lidocaína 1%), com teto de 1 g por aplicação; a linha não é gerada se a dose não cabe no frasco escolhido. A indicação "(preparo IV)" do volume saiu: agora cada frasco diz no nome se é IV ou IM. Ganhou também receita: 50 mg/kg (máx. 1 g) IM, 1 vez ao dia por 3 dias, ou dose única.
- **Penicilina benzatina**: receita injetável na Pediatria (600.000 UI abaixo de 20 kg; 1.200.000 UI a partir de 20 kg) e no Adulto (1.200.000 UI; 2.400.000 UI em dose única ou semanal por 3 semanas).
- **Ceftriaxona de adulto**: receita de 1 g IM por 3, 5 ou 7 dias, ou dose única.
- **Receita**: novo grupo "USO INJETÁVEL", no fim da parte comum. Trocar para uma apresentação sem receita (frasco IV) avisa e retira o item. O filtro "Uso domiciliar" não lista os injetáveis.

## Medicamentos novos

Adulto (27), todos com apresentações, doses, cuidados, nomes comerciais, situação no SUS, linha de conduta quando cabe e receita no receituário certo:

- **Alergia**: dexclorfeniramina + betametasona.
- **Cefaleia e enxaqueca**: naratriptana.
- **Psiquiatria** (classe nova, que recebeu também diazepam, clonazepam, haloperidol oral e midazolam IM): alprazolam, lorazepam, bromazepam, zolpidem, sertralina, fluoxetina, escitalopram, amitriptilina, nortriptilina, venlafaxina, trazodona, quetiapina, risperidona, olanzapina, clorpromazina oral, levomepromazina, carbonato de lítio.
- **Neurologia** (classe nova): ácido valproico / valproato, carbamazepina, lamotrigina, fenobarbital oral, levetiracetam, topiramato, gabapentina, pregabalina.

A antiga classe "Neurologia e psiquiatria" foi dividida nessas duas porque uma terceira classe não cabia no cabeçalho em telas de 1366 px.

Pediatria: sulfato de magnésio na asma grave (50 mg/kg, máx. 2 g, em 20 a 60 min).

Receituário: benzodiazepínicos e zolpidem em Notificação B (zolpidem em qualquer dose desde a RDC 877/2024); antidepressivos, antipsicóticos, lítio e anticonvulsivantes em controle especial, incluído o fenobarbital (lista B1 com adendo de receita de controle especial em duas vias); naratriptana e dexclorfeniramina + betametasona em receita comum.

## Revisão independente

Duas revisões separadas, feitas por sessões sem acesso à conversa.

**Conferência em fontes** (bulas profissionais de Viatris, Janssen, GSK, Abbott, Cristália, Novartis e UCB; cópias de bulas em sites de farmácia; RENAME 2024; lista consolidada da Portaria 344 na RDC 999/2025; protocolos do CHOP e do Children's Minnesota). Achou 1 erro e 17 imprecisões, todos corrigidos:

- **Carbamazepina**: a receita mandava tomar meio comprimido comum de 200 mg; a bula do Tegretol diz que o comprimido comum não deve ser partido para dar meia dose. A opção passou a ser 200 mg à noite por 7 dias e depois de 12/12 h; para 100 mg, a suspensão.
- Contraindicações acrescentadas: topiramato (gravidez e mulher sem contracepção eficaz, na profilaxia de enxaqueca), fenobarbital (teratogenicidade, insuficiência renal grave), valproato (doença hepática, ciclo da ureia, porfiria, POLG), clorpromazina, levomepromazina e carbamazepina (medula óssea, porfiria, HLA-B*1502).
- Zolpidem: apneia do sono e miastenia passaram de contraindicação a cautela, como na bula; entrou a contraindicação por comportamento complexo do sono prévio.
- Lítio: litemias da bula (0,8–1,4 na mania; 0,6–1,2 na manutenção).
- Amitriptilina: dose da bula (75 mg/dia) separada do início gradual, que é prática; os dois comprimidos constam na RENAME.
- Venlafaxina e fluoxetina: retirados o intervalo de 4 dias, o fracionamento e a pimozida, que não estão nas bulas brasileiras abertas.
- Naratriptana: máximo de 2,5 mg em 24 h na insuficiência renal ou hepática leve a moderada.
- Lamotrigina: reinício da titulação após 5 meias-vidas; receita com opção para quem usa valproato.
- Sulfato de magnésio pediátrico: bólus de SF junto da dose, como no protocolo citado; contraindicação na insuficiência renal grave; a GINA saiu das fontes, por não ter sido aberta.
- Olanzapina, fenobarbital e levetiracetam: o que existe no SUS e na marca de referência.
- Retirados por não terem sido confirmados em fonte: as marcas Alenthus XR e Quetros e a frase sobre lorazepam injetável.

**Revisão do código** (113 mil combinações de item, apresentação, peso e idade; 549 cartões desenhados em 390 e 1.440 px). Não achou erro de conta. Achou os riscos da morfina, do midazolam, do frasco de ceftriaxona, da escolha guardada por posição e da idade em branco, todos corrigidos acima, e nove falhas que os testes novos não pegavam; os testes foram refeitos para pegá-las.

## Ficou como está

- Volumes sem teto em adolescentes pesados (glicose, expansão com SF, soro oral, Plano C): o cálculo já era assim no cartão; agora também vira linha de conduta. Não foi fixado teto por faltar fonte conferida.
- Abaixo de 3,5 kg o arredondamento do cartão pode deixar mg e mL com até 14% de diferença (ex.: adrenalina diluída). É anterior a esta entrega.
- A receita de ceftriaxona de adulto não tem a dose de 500 mg IM da gonorreia, que é feita na unidade (há linha de conduta).
- No adulto convivem as classes "Neurologia" (pronto-socorro geral) e "Neurológico" (emergência).
- A RDC 1.000/2025, em vigor desde 02/2026, mudou os modelos dos receituários controlados sem mudar a classificação das substâncias; o site não cita modelos.
- Próximos lotes pedidos: antimicrobianos (orais e injetáveis), drogas de emergência, mais itens de prescrição domiciliar e de Pediatria.

Não verificado em fonte:

- Concentração do frasco IM de ceftriaxona depois de reconstituído (cerca de 250 e 225 mg/mL): estimada pelo volume de deslocamento do rótulo americano.
- Volume máximo por local de injeção IM conforme a idade.
- Carta da Anvisa de 06/2026 sobre topiramato na gravidez (o documento não abriu).
- Texto da GINA sobre sulfato de magnésio em crianças; Tabela 5 da AAP 2013 (os 3 dias de ceftriaxona vieram do protocolo do CHOP); texto original da RDC 877/2024 (a regra do zolpidem foi confirmada pela RDC 999/2025).
- Bulas de Naramig, Lexotan, Seroquel, Zyprexa, Donaren, Amplictil, Neozine, Carbolitium, Gardenal, Prozac e Celestamine foram lidas em cópias de sites de farmácia, não no documento do fabricante.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 2 de medicamentos: antimicrobianos, emergência, alta, psiquiatria e Pediatria (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 45 itens; nenhuma classe nova (o adulto segue com 28).

## Medicamentos novos

- **Adulto, antibióticos injetáveis (10)**: gentamicina (5 mg/kg em dose única diária, com o intervalo pela depuração), amicacina (15 mg/kg, máx. 1,5 g), cefazolina, cefalotina, ampicilina, penicilina cristalina, aciclovir injetável (10 e 5 mg/kg, com frascos e diluição a no máximo 5 mg/mL), levofloxacino, fluconazol e azitromicina injetáveis. Todos com linha de conduta e sem receita.
- **Adulto, emergência (6)**: sugamadex (16, 4 e 2 mg/kg), nalbufina, petidina, levetiracetam injetável no estado de mal (60 mg/kg, máx. 4.500 mg), terbutalina SC e glucagon.
- **Adulto, alta (17)**: cefadroxila, nitazoxanida, tinidazol, itraconazol, domperidona, flunarizina, cetirizina, diosmina + hesperidina, policresuleno + cinchocaína (uso retal), racecadotrila, *Saccharomyces boulardii*, trimebutina e, em Psiquiatria, paroxetina, duloxetina, mirtazapina, bupropiona e aripiprazol.
- **Pediatria (12)**: cefuroxima, cefadroxila, desloratadina, cetirizina, domperidona, budesonida em nebulização no crupe, levetiracetam no estado de mal, nitazoxanida, mebendazol, racecadotrila, escopolamina gotas e simeticona. A budesonida e o levetiracetam são de uso na unidade (linha de conduta); os demais têm receita.

Receituário: cefadroxila em receita de antimicrobiano (duas vias); nitazoxanida, tinidazol e itraconazol em receita comum; os cinco psicotrópicos em controle especial (lista C1).

## Revisão independente

Três revisões separadas, feitas por sessões sem acesso à conversa: duas de conteúdo, em fontes (bulas de GSK, Blau, Cristália, Eurofarma, Pfizer, Takeda, Organon, Janssen e FQM; cópias de bulas em sites de farmácia; RENAME 2024; IN Anvisa 360/2025; RDC 1.023/2026), e uma do código.

**Erro corrigido**

- **Domperidona pediátrica**: o rascunho dava 0,25 mg/kg para qualquer criança. A bula brasileira só traz dose a partir de 12 anos e 35 kg (10 mg) e, abaixo de 35 kg, 0,25 mg/kg para quem tem 12 anos ou mais. Para menores de 12 anos com menos de 35 kg o cartão agora diz que não há dose de bula e a receita não gera volume.

**Imprecisões corrigidas (cerca de 45)**, as principais:

- RENAME: gentamicina e ampicilina injetáveis não constam (o rascunho dizia que constavam); fluconazol injetável consta no componente Estratégico.
- Gentamicina e amicacina: a linha passou a dizer a condição de função renal; no obeso, aviso para digitar o peso ajustado. Aciclovir: no obeso, peso ideal.
- Sugamadex: arredondamento mais fino (passos de 20, 10 e 5 mg), porque o de 20 mg tirava até 25% da dose de 2 mg/kg em pacientes leves; apresentação só de 200 mg/2 mL.
- Cefuroxima pediátrica: 15 mg/kg de 12/12 h com teto de 500 mg por dose (bula de 2021); na amigdalite a bula usa 10 mg/kg (máx. 250 mg), dito na observação.
- Racecadotrila pediátrica: faixas da bula (menos de 9 kg; 9 a 13; 14 a 27; mais de 27 kg), e o sachê de 30 mg não é oferecido abaixo de 3 anos.
- Simeticona pediátrica: 3–5, 5–10 e 13 gotas (bula atual do Luftal), com aviso de que as gotas por mL mudam com a marca.
- Mebendazol: comprimido de 100 mg (genéricos); aviso de que o comprimido de Pantelmin é de 500 mg.
- Nitazoxanida: comprimido só a partir de 12 anos, no cartão e na receita.
- Budesonida no crupe: marcada como fora de bula no Brasil; com a suspensão de 0,25 mg/mL, a linha manda dividir em duas nebulizações.
- Levetiracetam: uso no estado de mal e dose de 60 mg/kg marcados como fora de bula no Brasil; diluição a no máximo 15 mg/mL na Pediatria.
- Paroxetina (dose máxima por indicação), duloxetina (contraindicações), mirtazapina (15 mg só orodispersível), bupropiona (12/12 h e XL separados), aripiprazol (depressão como adjuvante, fora de bula).
- Policresuleno + cinchocaína: retirada a concentração do supositório, que as fontes não confirmaram.
- Marcas retiradas por não terem sido confirmadas: Itranax, Debridat, Paxil CR e Keppra injetável.

**Código**: a revisão achou as faixas erradas da racecadotrila, o comprimido de nitazoxanida oferecido a criança pequena e a falta de aviso de peso no obeso, todos corrigidos; e mostrou que 15 de 26 alterações propositais passavam pelo teste do lote. O teste foi refeito.

## Segunda revisão independente (das correções)

As correções acima foram aplicadas depois da primeira revisão; por isso uma quarta sessão, também sem acesso à conversa, reviu só essas correções (bulas de Motilium, Tiorfan, Zinnat, Luftal, Buscopan, Annita, Pantelmin, Antara IV, Garamicina, Amicilon, Bridion, Dolosal, Aricilina, Zovirax e Aropax; RENAME 2024). Não achou dose, teto nem limite de idade ou peso em desacordo com a fonte. Achou uma falha de código e sete imprecisões, todas corrigidas:

- **Racecadotrila pediátrica sem idade digitada**: com 14 kg ou mais, o cartão e a receita davam o sachê de 30 mg sem aviso, e ele é contraindicado em menores de 3 anos. Agora, sem idade, os dois mostram as duas opções (sachê de 30 mg se 3 anos ou mais; 2 sachês de 10 mg se menos) e o aviso. A observação passou a dizer que os 2 sachês de 10 mg no menor de 3 anos com 14 kg ou mais são escolha do app (a bula não tem essa faixa).
- Nitazoxanida em comprimido sem idade: o cartão passou a mostrar as duas opções, como a receita.
- Gentamicina: a faixa de dose diz que os intervalos de 24, 36 e 48 h são os do protocolo de Hartford, descrito para 7 mg/kg, e que depois vale o nível sérico.
- Levetiracetam: a diluição estava incoerente entre Pediatria (até 15 mg/mL) e Adulto (100 mL para até 4.500 mg). Os dois textos agora dizem o que cada fonte traz: bula, no máximo 15 mg/mL em 15 min; ensaio ESETT, solução de 50 mg/mL em 10 min (conferido no texto do artigo, [DOI 10.1056/NEJMoa1905795](https://doi.org/10.1056/NEJMoa1905795), via PubMed). A linha de adulto segue com 100 mL (cerca de 30 mg/mL nas doses altas), e a observação diz isso.
- Cefuroxima em comprimido: a bula atual dos comprimidos (GSK, aberta agora) indica a partir de 6 anos; os comprimidos ganharam idade mínima de 6 anos, com aviso na receita abaixo disso. Ela também limita a criança a 250 mg de 12/12 h, enquanto a bula da suspensão vai a 500 mg de 12/12 h: o app segue a da suspensão e a observação aponta a diferença.
- Penicilina cristalina: saiu a frase "infundir em 60 min" na hipercalemia, que não está na bula; entrou o que ela diz (30 a 60 min; monitorar potássio ou ECG acima de 10 mEq/h).
- Sugamadex: prazos da bula para novo bloqueio (rocurônio 1,2 mg/kg após 5 min; rocurônio 0,6 mg/kg ou vecurônio 0,1 mg/kg após 4 h; 24 h na insuficiência renal leve a moderada ou depois de 16 mg/kg).
- Domperidona: a restrição britânica de 2019 é para menores de 12 anos ou com menos de 35 kg (conferida no aviso da MHRA).

## Testes

- `testeLote2` (31 verificações) confere o lote contra `tests/lote2-esperado.json`, que guarda o conteúdo revisado: classe, via, RENAME, apresentações, faixas de dose, linhas de conduta a 70 kg, receitas e, na Pediatria, cartão e receita em cada limite de idade e de peso. Uma mudança proposital pede conferir em fonte e corrigir o arquivo à mão.
- Além da fotografia: varredura de 30 a 300 kg no adulto e de 3 a 150 kg na Pediatria (nenhuma dose acima da regra por kg nem do teto); cartão e receita com a mesma dose mês a mês de idade; faixas da racecadotrila; receituário; telas.
- Conferido: 27 de 27 alterações propositais (tetos, limites de idade e de peso, mg/kg, classe, receituário, diluição, texto de faixa, comportamento sem idade) fazem o teste falhar. Suíte inteira: 516 verificações.

## Ficou como está

- Cefadroxila pediátrica em cápsula: entre 47,5 e 49,5 kg nenhuma quantidade inteira de cápsulas cabe na faixa, e o app manda usar a suspensão. É o comportamento antigo do cálculo de comprimidos.
- Nas suspensões, a receita arredonda o volume para baixo (0,5 mL), e o cartão mostra a conta exata (ex.: nitazoxanida 50 kg, 18,8 mL no cartão e 18,5 mL na receita). É anterior a este lote.
- Sugamadex: o volume é mostrado com uma casa decimal (135 mg aparece como 1,4 mL).
- Levetiracetam de adulto: o cartão mostra a conta exata e a linha de conduta arredonda para baixo em 100 mg (ex.: 65,5 kg, 3.930 mg no cartão e 3.900 mg na linha).
- A busca por marca não acha nomes com pedaço curto ("Uni Vir", "Wellbutrin XL"); é limite antigo da busca.
- Cefuroxima pediátrica em comprimido de 500 mg: o app aceita 500 mg de 12/12 h a partir de 6 anos quando o peso pede (bula da suspensão); a bula dos comprimidos limita a criança a 250 mg de 12/12 h. Decisão clínica de quem prescreve.
- Paxil CR ficou fora das marcas: há indício de bula no site da GSK, que não foi aberta.
- Simeticona de adulto continua com 16 gotas; a bula atual do Luftal traz 13. Fica para o próximo lote, com fonte aberta.
- A receita pediátrica não tem mecanismo de controle especial; por isso os anticonvulsivantes de manutenção da Pediatria ficaram de fora.
- Próximos lotes: mais drogas de emergência, tópicos, inalatórios e cardiovasculares orais, anticonvulsivantes de manutenção na Pediatria.

Não verificado em fonte:

- Sugestão de um revisor de reduzir a cefazolina para 500 mg de 8/8 h acima de 75 anos: não confirmada e não aplicada.
- Glucagon: a bula não abriu em nenhuma das revisões (vias, contraindicações e dose na intoxicação por betabloqueador ficaram sem conferência em fonte aberta).
- Teto de dose do ensaio ConSEPT e diluição usada em ConSEPT e EcLiPSE; texto completo do nomograma de Hartford (só o resumo); diretrizes da IDSA de meningite e de pele; PCDT de IST e guia de leptospirose; velocidade de 200 mg/h do fluconazol no rótulo.
- Bulas não abertas na segunda revisão (os textos corrigidos desses itens ficaram só com a primeira conferência): cetirizina, ampicilina injetável, cefazolina, levofloxacino, azitromicina IV, tinidazol, itraconazol, flunarizina, mirtazapina, bupropiona, aripiprazol, Proctyl, Daflon, desloratadina e cefadroxila.
- Marcas vistas só em título de busca ou sem checagem na segunda revisão: Levotac injetável, Irritratil, Necamin, Terbutil injetável, Remeron Soltab, Menelat, Pondera, Keflin Neutro.
- Bulas de Motilium, Antara IV e Bridion foram lidas por ferramenta que resume o PDF do fabricante, não pelo texto integral.
- Comercialização atual de algumas marcas (entre elas Cefamox); os artigos de Metcalf 1994 e da Cochrane 2016 sobre simeticona na cólica do lactente tiveram só a existência confirmada no PubMed, sem leitura do texto.
- Várias bulas foram lidas em cópias de sites de farmácia, não no documento do fabricante.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 3 de medicamentos: sedação e emergência na Pediatria, emergência e cardiovasculares orais no adulto (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 42 itens: 17 na Pediatria e 25 no adulto. A Pediatria ganha a classe "Sedação e intubação"; o adulto segue com 28 classes. Este lote não traz tópicos nem inalatórios de adulto, que ficam para o próximo.

## Medicamentos novos

- **Pediatria, sedação e intubação (6)**: fentanil (1–2 mcg/kg, máx. 100 mcg), cetamina (duas apresentações com doses próprias: escetamina e racêmica, IV e IM), midazolam para sedação (dose inicial por idade, com o total da bula), etomidato (0,3 mg/kg), rocurônio (1–1,2 mg/kg) e succinilcolina (2 mg/kg abaixo de 10 kg; 1,5 mg/kg a partir de 10 kg).
- **Pediatria, emergência (9)**: atropina, adenosina, amiodarona na PCR, naloxona, flumazenil, gluconato de cálcio 10%, bicarbonato de sódio 8,4%, furosemida e carvão ativado.
- **Pediatria, corticoides (2)**: dexametasona na crise de asma (0,3–0,6 mg/kg, máx. 12 mg, por 1 ou 2 dias) e metilprednisolona (1–2 mg/kg, máx. 60 mg).
- **Adulto, emergência (10)**: metaraminol, tiopental, ticagrelor, prasugrel, nimodipino, neostigmina, pralidoxima, hidroxocobalamina, azul de metileno e complexo protrombínico.
- **Adulto, cardiovascular oral (15)**: atenolol, succinato de metoprolol, carvedilol, enalapril, hidroclorotiazida, espironolactona, atorvastatina, sinvastatina, varfarina, apixabana, metildopa, nifedipino retard, hidralazina oral, digoxina e amiodarona oral. Todos com receita comum.

Todos os itens da Pediatria são de uso na unidade (linha de conduta, sem receita).

## Revisão independente

Quatro revisões separadas, feitas por sessões sem acesso à conversa: Pediatria, emergência do adulto, cardiovasculares orais (as três em fontes) e código. Fontes abertas: GINA 2026; diretrizes da AHA de 2025 (suporte avançado pediátrico); RENAME 2024; cadastro de medicamentos e tabela de preços da Anvisa (dados abertos, dez/2026); bulas de Ketamin, Selozok, carvedilol EMS, Beriplex P/N, Lasix e outras; bula alemã do Ketanest S; resumos europeus (EMA) e rótulos da FDA; diretrizes da SBC.

**Itens retirados (3)**, por não terem produto à venda no Brasil (sem registro ativo nem preço na Anvisa): fondaparinux, olanzapina injetável e ziprasidona injetável.

**Erros corrigidos**, os principais:

- **Dexametasona na asma (Pediatria)**: teto de 12 mg por dose, conforme a GINA 2026 (o rascunho ia além).
- **Amiodarona na PCR (Pediatria)**: 5 mg/kg (máx. 300 mg) na primeira dose; a segunda e a terceira, no máximo 150 mg cada.
- **Midazolam (Pediatria)**: os tetos de 6 e 10 mg são do total somado das doses, não de cada dose; a partir de 13 anos vale a dose inicial de adulto (até 2,5 mg).
- **Cetamina (Pediatria)**: o produto vendido no Brasil (Ketamin) é escetamina, com o dobro da potência; o item foi separado em duas apresentações, e o texto do rascunho descrevia a racêmica.
- **Azul de metileno**: total de 7 mg/kg, e de 4 mg/kg na intoxicação por dapsona ou anilina.
- **Complexo protrombínico**: os frascos são de 500, 600 ou 1.000 UI conforme a marca; a linha diz a regra em UI/kg e o número de frascos só para o de 500 UI.
- **Tiopental**: contraindicado no choque; teto de 1 g.
- **Pralidoxima**: a diretriz brasileira de 2018 não recomenda oximas, e não há produto registrado; os dois avisos estão no cartão.
- **Nimodipino**: sem produto registrado no Brasil (aviso no cartão; sem marca).
- **Ticagrelor**: texto sobre o pré-tratamento corrigido.
- **Receitas**: carvedilol (comprimido de 3,125 mg, sem partir), succinato de metoprolol (comprimido de 25 mg) e apixabana (opção da fibrilação atrial primeiro).
- **Marcas retiradas** por não constarem como ativas na Anvisa: Atenol, Coreg, Ictus, Eupressin, Zocor, Coumadin, Adalat Retard, Adalat Oros, Arixtra, Nimotop, Oxigen, Contrathion, Zyprexa IM e Geodon IM.

**Código**: nenhuma falha crítica. A revisão aplicou 138 alterações propositais; 21 passavam pelo teste do lote. O teste foi reforçado (fotografia dos textos, tetos do midazolam, marcas na tela, volume nas linhas de adulto).

## Segunda revisão independente (das correções)

Uma quinta sessão reviu só as correções. Não achou regressão de código. De 44 alterações propositais, 42 faziam o teste falhar (as duas restantes, no rótulo da linha do tiopental, ganharam verificação). Apontou 14 pontos, tratados assim:

- Cetamina: a bula alemã do Ketanest S traz 2–4 mg/kg IM; os 2–2,5 mg/kg IM do app são metade da dose da racêmica. O texto agora diz isso, e o ponto está em "não verificado".
- Cetamina racêmica: sem registro ativo nem preço na Anvisa; a apresentação ficou, com esse aviso no rótulo, para o caso de o frasco do hospital ser racêmico.
- Midazolam 5 mg/mL: abaixo de 15 kg o app não calcula mais essa ampola (a bula manda usar 1 mg/mL).
- Carvedilol: a proibição de partir o comprimido está na bula do genérico EMS, não em todas; texto ajustado.
- Hidroclorotiazida: a receita trazia um recado ao prescritor; foi para a observação.
- Furosemida (Pediatria): a velocidade por kg vem da monografia do Perth Children's Hospital, agora citada.
- Metilprednisolona: o álcool benzílico está no diluente do Solu-Medrol, não em todas as marcas.
- Nifedipino de liberação em 24 h: sem produto registrado (só há 10 e 20 mg na tabela de preços).
- Azul de metileno, complexo protrombínico e dexametasona: textos de "não verificado" e de via acertados.

## Testes

- `testeLote3` (27 verificações): fotografia do conteúdo em `tests/lote3-esperado.json` (doses, linhas de conduta, receitas) e dos textos em `tests/lote3-textos.json` (indicação, observação, fonte, marcas). Mudança proposital pede conferir em fonte e atualizar os arquivos.
- Varreduras: adulto de 30 a 300 kg (dose nunca acima da regra por kg nem do teto, e volume coerente com a concentração); Pediatria de 3 a 150 kg em 15 idades (dose, teto, idade mínima, volume, uma linha por via).
- Suíte inteira: 543 verificações.

## Ficou como está

- Hidroxocobalamina segue com a marca Cyanokit, embora sem registro nem preço na Anvisa: o fornecimento é pelo Ministério da Saúde, e a observação explica.
- Midazolam sem idade digitada: o cartão mostra a faixa mais larga, com teto de 10 mg.
- Complexo protrombínico: a dose é arredondada para o frasco de 500 UI mais próximo (pode ficar até 250 UI acima da regra), calculada para no máximo 100 kg.
- Succinilcolina: o corte de 10 kg entre 2 e 1,5 mg/kg é escolha do app (as fontes falam em lactentes e crianças pequenas).
- Volumes menores que 0,2 mL: o aviso de diluir está na observação de cada item; não há regra geral no cálculo.
- Marcas Adenocard e Solu-Medrol, de itens anteriores a este lote, aparecem como inativas ou fora da tabela de preços da Anvisa. Não foram mexidas aqui.
- Itens de adulto que dependem do peso mostram a caixa de resultado vazia enquanto o peso não é digitado (comportamento antigo).
- Próximos lotes: tópicos e inalatórios de adulto, mais antimicrobianos, infusões contínuas na Pediatria, anticonvulsivantes de manutenção na Pediatria e a correção da simeticona de adulto (16 gotas; a bula atual do Luftal traz 13).

Não verificado em fonte:

- Dose IM da escetamina de 2–2,5 mg/kg (escolha do app; a bula alemã traz 2–4 mg/kg).
- Segunda e terceira doses de amiodarona na PCR pediátrica com máximo de 150 mg: lidas na página da AHA por ferramenta que resume o texto, não no PDF.
- Dose fixa de 2.000 UI de complexo protrombínico (ACC 2020): lida em extrato; frasco de 1.000 UI do Beriplex não visto na bula; tabela por INR nas bulas do Octaplex e do Prothromplex.
- Cardioversão sincronizada de 0,5–1 J/kg subindo a 2 J/kg (texto da adenosina) e a frase de que o prasugrel não deve ser partido: nenhuma revisão abriu a fonte.
- Pediatria, marcados no cartão como não verificados: teto de 100 mcg do fentanil; corte de 10 kg e 1,5 mg/kg da succinilcolina; dose baixa de titulação da naloxona; texto da bula do flumazenil; limite de 100 mg/kg e teto de 2 g do gluconato de cálcio; furosemida acima da bula (1–2 mg/kg, até 40 mg); solução injetável de dexametasona por via oral e via IM; teto de 60 mg da metilprednisolona.
- Adulto, marcados no cartão como não verificados: fracionamento do nimodipino na hipotensão; tempo de ação da neostigmina na pseudo-obstrução; disponibilidade real da pralidoxima; concentração da ampola manipulada de azul de metileno; dose inicial menor de enalapril no idoso; cortes de potássio e de depuração da espironolactona; classificação de intensidade das estatinas; regra de 5 dias de heparina com a varfarina; teto de 40 mg de 12/12 h do nifedipino retard; pré-excitação como contraindicação da digoxina.
- Várias bulas foram lidas em cópias de sites de farmácia, não no documento do fabricante.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 4 de medicamentos: inaladores de manutenção, fenoterol, nariz e garganta, pele, ginecológicos e colírios no adulto (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 28 itens, todos no adulto: 1 de emergência e 27 de alta. Nenhuma classe nova (o adulto segue com 28).

## Medicamentos novos

- **Emergência (1)**: fenoterol em gotas para nebulização, com a dose da bula e a dose de protocolo (SBPT 2012) em linhas de conduta separadas. Sem receita.
- **Respiratório, alta (7)**: salmeterol + fluticasona (spray de 25 + 50, 25 + 125 e 25 + 250 mcg; pó de 50 + 250 mcg), formoterol + beclometasona, fluticasona + vilanterol, tiotrópio, umeclidínio + vilanterol, tiotrópio + olodaterol e fluticasona + umeclidínio + vilanterol.
- **Nariz e garganta (4)**: fluticasona nasal (propionato e furoato), mometasona nasal, benzidamina (pastilha, colutório e spray) e triancinolona em orabase.
- **Pele e tópicos (9)**: clotrimazol creme, cetoconazol + betametasona, betametasona + gentamicina + tolnaftato + clioquinol, clobetasol, mometasona creme, desonida, colagenase (0,6 U/g, 1,2 U/g e 0,6 U/g com cloranfenicol), polissulfato de mucopolissacarídeo e ácido fusídico + betametasona.
- **Procedimentos (1)**: lidocaína + prilocaína creme, com linha de conduta e receita.
- **Ginecológicos (3)**: nistatina vaginal, clotrimazol vaginal (creme 1%, creme 2% e comprimido de 500 mg) e fenticonazol (creme e óvulo).
- **Olhos (3)**: moxifloxacino, tobramicina + dexametasona e cetotifeno.

Receita de antimicrobiano nos cinco que têm antibiótico da lista da IN Anvisa 360/2025 (gentamicina, cloranfenicol, ácido fusídico, moxifloxacino, tobramicina). Os antifúngicos tópicos e vaginais não constam nessa lista.

Ficaram de fora antes de escrever: cetoprofeno gel e clindamicina creme vaginal (sem produto com preço na Anvisa); deltametrina; dexpantenol e nistatina + óxido de zinco (vão para um lote da Pediatria).

## Revisão independente

Três revisões separadas, feitas por sessões sem acesso à conversa: inaladores e nariz/garganta, pele/ginecológicos/colírios (as duas em fontes) e código. Fontes abertas: bulas do fabricante (GSK: Seretide Spray e Diskus, Relvar, Anoro, Trelegy, Avamys, Psorex creme; Chiesi: Fostair 6 + 100 e 6 + 200; Daiichi Sankyo: Hirudoid; Boehringer: Berotec) e cópias de bula das demais; diretrizes da SBPT para asma de 2012 (Quadro 13); GOLD 2027 e GINA 2026, que são as edições vigentes; PCDT de IST de 2022 (Quadro 33); diretriz de IST do CDC de 2021; IN Anvisa 360/2025; RENAME 2024; cadastro e tabela de preços da Anvisa; rótulos americanos (DailyMed).

Nenhuma dose, idade ou concentração numericamente errada. **Erros corrigidos (3)**:

- **Desonida**: a indicação citava pálpebras; a bula proíbe o uso nos olhos e perto deles. Saiu da indicação e o aviso entrou nos cuidados.
- **Colagenase**: o Iruxol Mono é de 1,2 U/g, não de 0,6. Entrou a apresentação de 1,2 U/g, e o cartão diz qual marca é qual.
- **Clotrimazol vaginal**: o texto mandava manter o tratamento durante a menstruação; as bulas mandam concluir antes dela. Corrigido (a nistatina, ao contrário, é mantida, conforme a bula).

**Imprecisões corrigidas**, as principais:

- **Fenoterol**: a bula limita o total a 8 gotas por dia e o intervalo a 4 h; a dose de protocolo passou a "10 a 20 gotas (2,5–5 mg), 3 doses na 1ª hora", como no Quadro 13 da SBPT. O aviso de dose não verificada saiu, porque a diretriz foi aberta.
- **Formoterol + beclometasona**: contraindicado para menores de 18 anos; a apresentação de 6 + 200 mcg é só de manutenção da asma, sem uso para alívio nem na DPOC.
- **Inaladores de pó (Diskus e Ellipta)**: contraindicação na alergia grave à proteína do leite.
- **Fluticasona + vilanterol**: indicação de DPOC restrita a VEF1 abaixo de 70% com exacerbações; teto de 100 + 25 mcg na insuficiência hepática moderada a grave.
- **Corticoides nasais**: doses de criança na faixa (propionato de 4 a 11 anos, furoato e mometasona de 2 a 11 anos); as receitas dizem por quanto tempo usar.
- **Benzidamina**: o colutório e o spray saem como uso tópico, com "não engolir"; a pastilha segue oral.
- **Tópicos de pele**: tetos semanais do clobetasol (50 g; creme, 7 g por dia) e do cetoconazol + betametasona (45 g); idades mínimas (Quadriderm, 3 anos; mometasona creme, 2 anos); contraindicações que faltavam.
- **Colagenase**: suspender se não houver melhora em 14 dias; contraindicações da associação com cloranfenicol.
- **Lidocaína + prilocaína**: limites de quantidade e de área por idade, inclusive de 6 a 11 anos.
- **Clotrimazol vaginal e fenticonazol**: textos de gestação refeitos conforme as bulas.
- **Colírios**: idades mínimas (moxifloxacino, 1 ano; tobramicina + dexametasona, 2 anos).
- **Citações**: GOLD 2026 e GINA 2025 trocadas por GOLD 2027 e GINA 2026 nos itens do lote, depois de conferido que o texto citado está nas edições novas.

**Código**: nenhuma falha crítica ou alta; telas de 1366 e 390 px sem estouro. De 148 alterações propositais, 9 passavam pelo teste do lote; com a fotografia regravada junto com o erro, 15 de 16 passavam. O teste ganhou cinco verificações (receita × faixa de dose, concentração do nome da receita × apresentação, campos fora da fotografia, ordem e total de itens, marcas órfãs). A busca passou a achar nome comercial de duas palavras digitado inteiro ("neo mistatin", "verutex b", "dalacin c", "humulin r"), que antes não achava nada.

## Segunda revisão independente (das correções)

Duas sessões reviram só as correções: uma em fontes, outra no código. Nenhum erro de dose, concentração, idade ou contraindicação. A suíte foi rodada de novo por fora, com o mesmo resultado. Pontos tratados:

- Formoterol + beclometasona: a frase sobre uso frequente do alívio estava atribuída ao GINA; quem a sustenta é a bula. Atribuição corrigida.
- Corticoides nasais: as opções de receita com idade de criança saíram do cartão de adulto, porque a receita do adulto fica bloqueada abaixo de 30 kg. As doses de criança continuam na faixa, para consulta.
- Benzidamina colutório: a receita fala em 15 mL (1 colher de sopa), sem o copo-medida, que muda de tamanho entre embalagens.
- Clotrimazol vaginal e fenticonazol: redação de gestação ajustada à letra das bulas.
- Mometasona nasal nos pólipos: depois do controle, 2 jatos em cada narina 1 vez ao dia.
- Cetotifeno: a dose máxima está na própria bula do Octifen.
- Polissulfato: "contusões" saiu da indicação (não está na bula).
- Lidocaína + prilocaína: a opção de receita diz que a quantidade é de adulto.
- Teste: de 143 alterações propositais, 139 faziam o teste falhar; as 4 restantes eram da busca e ganharam casos negativos. Entraram também rótulo × texto na quantidade e teto diário da receita × faixa.

## Testes

- `testeLote4` (25 verificações): fotografia do conteúdo em `tests/lote4-esperado.json` e dos textos em `tests/lote4-textos.json`; coerência entre receita e faixa de dose; via de uso de cada receita; antimicrobianos; busca por marca; receita real com seis vias de uso; três cartões na tela.
- Suíte inteira: 568 verificações.

## Ficou como está

- As receitas do cartão de adulto são de adulto. Corticoide nasal, benzidamina e tópicos para criança ficam para um lote da Pediatria (hoje a Pediatria só tem budesonida nasal).
- Busca: a frase de marca precisa ser a consulta inteira ("verutex b creme" não acha). Há proposta pronta de um revisor, não aplicada.
- Em telas de 390 px o seletor fechado corta os rótulos longos de opção e a linha longa do fenoterol; o texto inteiro aparece na lista aberta e logo abaixo.
- A marcação de antimicrobiano dos tópicos e colírios não muda a forma da receita (o app não tem modelo próprio para antimicrobiano); fica registrada no dado.
- Outros itens do app, de lotes anteriores, ainda citam GINA 2025 e GOLD 2026: não foram relidos contra as edições novas.
- O teste de coerência entre receita e faixa junta todas as linhas da faixa do item e não confere mL nem gramas. Mudança de texto continua pedindo conferência em fonte.
- Cetoconazol + betametasona: a indicação segue a bula (inclui dermatite seborreica) e o cuidado de evitar a face é de prática.
- Próximos lotes: tópicos, nasais e inalatórios de manutenção na Pediatria, mais antimicrobianos, infusões contínuas na Pediatria, anticonvulsivantes de manutenção na Pediatria, a correção da simeticona de adulto (16 gotas; a bula atual do Luftal traz 13) e as marcas Adenocard e Solu-Medrol.

Não verificado em fonte:

- Se as gotas de fenoterol seguem à venda: há registros ativos (Berotec e genéricos), mas a tabela de preços da Anvisa só traz o aerossol. A bula do Berotec lida é a do paciente, de 2015.
- Idade mínima do colutório de benzidamina (a cópia lida é de um texto antigo); no spray, cada "nebulização" da bula foi lida como 1 jato.
- Na RENAME 2024, o vínculo do fenoterol aerossol e do salmeterol com o protocolo de asma foi lido em tabela extraída do PDF, com as colunas achatadas.
- Afirmações de prática, sem fonte aberta: preferir salbutamol ao fenoterol; guardar o moxifloxacino para falha ou usuário de lente; compressas frias e lágrima artificial na conjuntivite alérgica; evitar a face com cetoconazol + betametasona e com Quadriderm; classificação de potência da desonida.
- Bulas de Tobracort, Micostalab, Combiwave e do creme vaginal de clotrimazol 1% de marca não foram abertas (o esquema de 6 dias veio do genérico). A diretriz do CDC foi lida no texto do PMC.
- Versão vigente das bulas lidas em cópias de sites de farmácia (o Bulário da Anvisa não abre).
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 5 de medicamentos: inaladores de manutenção, nasais, colírios, pele e tópicos na Pediatria; simeticona de adulto (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 16 itens na Pediatria (que passa a 111) e 3 tópicos (o cartão de tópicos passa a 13), todos com receita. Uma classe nova na Pediatria, "Olhos, ouvidos e pele". O adulto segue com 340 itens e 28 classes; muda só a simeticona.

## Medicamentos novos

- **Analgésicos (1)**: cetoprofeno gotas (20 mg/mL, 1 gota = 1 mg), a partir de 1 ano.
- **Anti-histamínicos (1)**: fexofenadina (suspensão de 6 mg/mL a partir de 6 meses; comprimidos de 120 e 180 mg a partir de 12 anos).
- **Respiratório (8)**: beclometasona spray de manutenção; fluticasona spray de manutenção; salmeterol + fluticasona (spray 25 + 50 mcg e pó 50 + 100 mcg); formoterol + budesonida 6 + 100 mcg; montelucaste (sachê de 4 mg, mastigáveis de 4 e 5 mg e comprimido de 10 mg, cada um com a sua faixa de idade); ambroxol (xarope pediátrico e adulto); mometasona nasal; fluticasona nasal (furoato e propionato).
- **Olhos, ouvidos e pele (6)**: tobramicina colírio, cetotifeno colírio, ciprofloxacino + hidrocortisona otológico, lidocaína + prilocaína creme (limite de quantidade, área e tempo por idade), desonida creme e mometasona creme.
- **Tópicos (3)**: óxido de zinco + vitaminas A e D, dexpantenol 5% e mupirocina 2%.
- **Simeticona de adulto**: o cartão dava 16 gotas, que é a dose do Flagass (30 gotas/mL). Agora traz o número de gotas de cada marca (Luftal, 13; Flagass, 16; Mylicon, 7), com uma opção de receita para o Luftal e outra para o Flagass.

Idade mínima de bula em cada item e em cada apresentação: abaixo dela, o cartão mostra a etiqueta vermelha e a receita sai com o aviso. Apresentação fora da faixa de idade (montelucaste, ambroxol, comprimidos de fexofenadina) não gera dose: o cartão e a receita dizem qual é a apresentação da idade.

Marcas trocadas na lista de nomes comerciais: Fluibron saiu do ambroxol (só existe em gotas e solução para inalação) e Fexodane saiu da fexofenadina (registro inativo).

Ficaram de fora antes de escrever: sulfato ferroso, polietilenoglicol, aciclovir oral e Saccharomyces boulardii pediátrico (para um lote de uso domiciliar); montelucaste no adulto.

## Revisão independente

Três revisões separadas, feitas por sessões sem acesso à conversa: respiratórios e nasais, orais/olhos/pele/tópicos (as duas em fontes) e código. Fontes abertas: bulas do fabricante (GSK: Flixotide Spray, Seretide Spray e Diskus, Avamys, Bactroban) e cópias de bula das demais (Profenid Gotas, Allegra e Allegra Pediátrico, Clenil HFA, Symbicort Turbuhaler, Alenia, Vannair, Foraseq, Singulair, Mucosolvan, Nasonex, Plurair, Flixonase, Tobrex, Octifen, Otociriax, EMLA, Adinos, Topison, Hipoglós, Luftal, Flagass, Mylicon); GINA 2026; IN Anvisa 360/2025; RENAME 2024; cadastro e tabela de preços da Anvisa; rótulos americanos (DailyMed).

Nenhuma dose, idade mínima ou limite de faixa errado. **Imprecisões corrigidas**, as principais:

- **Cetoprofeno**: contraindicado em menores de 1 ano e na suspeita de dengue (bula de 2023), agora com etiqueta no cartão; a dose de 12 a 17 anos aparece como dose de adulto.
- **Fexofenadina**: a bula dá 15 mg até 2 anos ou até 10,5 kg; o corte de peso entrou no cálculo. Entraram o intervalo de 2 horas para antiácido e o aviso de suco de fruta e refeição gordurosa.
- **Formoterol + budesonida**: o cartão passou a se chamar "6 + 100 mcg" e a dizer o que vale para cada marca (Alenia é cápsula e só tem dose fixa; Vannair é aerossol com outra dose; Foraseq não tem essa concentração). A frase da GINA 2026 ficou como está no documento ("uma das opções preferenciais" de 6 a 11 anos).
- **Corticoides inalados e nasais**: aviso de redução da velocidade de crescimento; lactose nos inaladores de pó; máscara abaixo de 4 anos e dose acima de 16 anos na fluticasona spray.
- **Ambroxol**: a regra de 0,5 mg/kg da bula aparece ao lado da dose fixa abaixo de 2 anos; avisos de sorbitol e de lesão de pele.
- **Lidocaína + prilocaína**: tempo de aplicação por idade.
- **Desonida**: indicação conforme a bula; o Adinos gel creme contém proteína do leite.
- **Mupirocina**: indicação da bula (impetigo, foliculite, furunculose) e cautela com a base de polietilenoglicol.
- **Simeticona**: número de gotas por marca, em vez de trocar 16 por 13.

**Código**: nenhuma falha alta; telas de 1366 e 390 px sem estouro. De 278 alterações propositais, 8 passavam pelo teste do lote; com a fotografia regravada junto com o erro, passavam 59. Por isso o teste ganhou listas escritas à mão, independentes da fotografia.

## Segunda revisão independente (das correções)

Duas sessões reviram só as correções: uma em fontes, outra no código, com 523 alterações propositais. Nenhum erro de dose, idade, unidade ou contraindicação. Pontos tratados:

- Cetoprofeno: a bula não manda evitar na varicela; ela diz que o remédio pode mascarar infecção. O texto passou a dizer isso, com "evitar na varicela" marcado como prudência.
- Lidocaína + prilocaína: a comparação com o rótulo americano estava invertida para 3 a 11 meses (ele admite 4 horas; a bula brasileira, cerca de 1 hora). Reescrita. A receita de 3 a 11 meses passou a dizer quando retirar o creme.
- Fluticasona nasal: a redução para 1 jato depois do controle só está na bula do furoato (Avamys).
- Ambroxol: o cartão dizia "acima de 12 anos" e avisava "idade mínima: 13 anos" no mesmo lugar. Ficou "a partir de 13 anos" em tudo. Na regra por peso, os mg passaram a ser calculados a partir do mL arredondado (antes saía "7 mg (2,5 mL)").
- Fluticasona spray sem idade informada: faltava a faixa acima de 16 anos.
- Tópicos: "contém lanolina e óleo de amendoim" é a fórmula do Hipoglós, e o texto agora diz isso; na mupirocina, "pele queimada" saiu (não está na bula).
- Teste: com a fotografia regravada junto com o erro, 59 de 469 alterações ainda passavam (frases dos cuidados, via trocada junto com a classe, erros em pesos e idades fora da amostra). Entraram mais frases de segurança por inteiro, a lista de classe, via e uso, a lista das idades em que cartão ou receita mudam, e a conta por peso refeita de 3 a 60 kg. Dez alterações propositais nas correções desta rodada: todas detectadas por lista escrita à mão.

## Testes

- `testeLote5` (30 verificações): fotografia do conteúdo em `tests/lote5-esperado.json` e dos textos em `tests/lote5-textos.json`; 107 linhas de cartão e receita escritas por inteiro; apresentações, títulos, avisos, marcas, frases dos cuidados e tópicos em listas escritas à mão; idade mínima com aviso só abaixo dela; varredura de 0 a 17 anos em 8 pesos; degraus de idade; contas por peso; busca por marca; receita real por via de uso; checagens de tela (classe nova, busca por marca, etiqueta de idade mínima, filtro de uso domiciliar e cartão de tópicos).
- Suíte inteira: 598 verificações.

## Ficou como está

- Os títulos de receita do cetotifeno e do ciprofloxacino + hidrocortisona seguem o padrão dos cartões de adulto (sal e concentração), não a letra do rótulo.
- Alenia aparece nos nomes comerciais do formoterol + budesonida 6 + 100 mcg sem ressalva na lista; a ressalva (cápsula, só dose fixa) está nos cuidados.
- Simeticona da Pediatria: segue com as gotas do Luftal e "outras marcas: conferir"; o limite de 12 anos usa regra diferente da dos itens novos; "após as mamadas ou refeições" não está na bula do Luftal.
- Fexofenadina abaixo de 6 meses e cetoprofeno abaixo de 1 ano: o cartão mostra a dose ao lado da etiqueta vermelha, como nos demais itens do app.
- Cetoprofeno de 12 a 17 anos com pouco peso: a receita sai com 50 gotas; o lembrete de considerar 25 gotas está nos cuidados.
- Busca: "desonida" abre primeiro a budesonida (a busca acha pedaço de palavra); "olhos", "ouvido" e "pele" acham a classe inteira.
- A varredura receita × cartão aceita o número em qualquer linha do cartão; as listas escritas à mão é que fixam o texto.
- O gerador das fotografias não fica no repositório. Mudança de texto continua pedindo conferência em fonte e regravação consciente.
- Próximos lotes: mais antimicrobianos; infusões contínuas na Pediatria; anticonvulsivantes de manutenção na Pediatria; uso domiciliar (sulfato ferroso, polietilenoglicol, aciclovir oral, S. boulardii); montelucaste no adulto; marcas Adenocard e Solu-Medrol; itens antigos que ainda citam GINA 2025 e GOLD 2026.

Não verificado em fonte:

- Regras do app, sem bula que as traga: teto de 25 gotas de cetoprofeno de 1 a 6 anos, dose de adulto de 12 a 17 anos e 3 dias de uso; durações de receita (fexofenadina 7 dias, ambroxol 5 dias, desonida e mometasona creme 7 dias, tobramicina 7 dias com pausa no sono); uso do xarope pediátrico de ambroxol até completar 13 anos.
- Beclometasona spray: idade mínima e idade em que passa a valer a dose de adulto (a bula lida não traz).
- Venda atual do sachê com a marca Singulair Baby (na tabela de preços, o sachê de 4 mg aparece como Montelair, Piemonte e genéricos) e bula do Flixonase no registro atual.
- Aviso de crescimento da mometasona nasal: está como efeito de classe; a bula do paciente do Nasonex não o traz.
- Hipoglós aparece como registro inativo nos dados abertos da Anvisa, embora tenha preço na tabela. Fórmula das outras pomadas de óxido de zinco + vitaminas A e D não vista.
- Idade mínima da desonida em outras marcas e genéricos (os 3 meses são da bula do Adinos).
- Bula profissional do Profenid Gotas (foi lida a do paciente, de 2023); posologia nas bulas de Altiva, Allexofedrin, Montelair, Piemonte e dos dexpantenóis (conferidas existência e apresentação).
- Afirmações de prática: compressas frias e lágrima artificial na conjuntivite alérgica; manter o ouvido seco na otite externa; "evitar na varicela" do cetoprofeno; não usar mupirocina em área extensa.
- Versão vigente das bulas lidas em cópias de sites de farmácia (o Bulário da Anvisa não abre).
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 6 de medicamentos: antimicrobianos na Pediatria (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 15 antimicrobianos na Pediatria (que passa de 111 a 126 itens): 3 orais com receita e 12 injetáveis com botão de conduta. O adulto segue com 340 itens e 28 classes; nele mudam só nomes comerciais. Os antimicrobianos de adulto ficam para o lote 7.

## Medicamentos novos

- **Antibióticos VO (3)**: cefaclor (suspensões de 250 mg/5 mL de 8/8 h e 375 mg/5 mL de 12/12 h; a receita deixa escolher 40 ou 20 mg/kg/dia e 10 ou 7 dias); doxiciclina na febre maculosa (2,2 mg/kg de 12/12 h abaixo de 45 kg, com o volume do comprimido solúvel dissolvido em 50 mL de água; 100 mg a partir de 45 kg); rifampicina para contato de meningite (doença meningocócica: 10 mg/kg de 12/12 h por 2 dias; Haemophilus influenzae b: 20 mg/kg 1 vez ao dia por 4 dias; metade abaixo de 1 mês; máx. 600 mg).
- **Antibióticos IV/IM (12)**: cefazolina, cefepima, ceftazidima, cefotaxima, vancomicina, meropenem (dose usual e dose de meningite, em dois cartões), piperacilina + tazobactam, ampicilina + sulbactam, amicacina, metronidazol injetável e aciclovir injetável.

Idade mínima de bula em cada item (cefazolina, cefotaxima, vancomicina, ampicilina + sulbactam e cefaclor: 1 mês; cefepima e ceftazidima: 2 meses; meropenem: 3 meses; piperacilina + tazobactam: 2 anos): abaixo dela o cartão mostra a etiqueta vermelha e não gera linha de conduta. Quando a faixa de dose muda com a idade (vancomicina abaixo de 3 meses, ampicilina + sulbactam abaixo de 1 ano, aciclovir a partir de 12 anos), o cartão sem idade mostra a faixa inteira e pede a idade antes de gerar a linha.

Nomes comerciais conferidos no cadastro de registros da Anvisa em 20/12/2026, o que também mexe no adulto: cefepima (Clocef, Unifepim), ampicilina + sulbactam (Ampctan, Ulctam), vancomicina (Vancocina CP, Vancoson, Novamicin), metronidazol injetável (Metronack, Hidazol, Endonidazol), aciclovir injetável (Uni-Vir); a amicacina fica sem marca (só genéricos com registro ativo). Saíram dos injetáveis Flagyl, Zovirax e Amicilon.

Ficaram para avaliar em outro lote: aciclovir oral, secnidazol e nitrofurantoína na Pediatria, eritromicina, penicilina V e griseofulvina.

## Correção em receitas antigas

O total de mL da receita somava 1 mL a mais quando a conta dava número inteiro com resto de ponto flutuante (0,8 mL x 3 x 10 saía 25 mL em vez de 24). Corrigido para todos os itens: 159 totais antigos mudam, todos de produto inteiro exato. As 274.815 linhas de conduta antigas comparadas ficaram iguais.

## Revisão independente

Três revisões separadas, feitas por sessões sem acesso à conversa: injetáveis e orais (as duas em fontes) e código. Fontes abertas: cópias de bula (Kefazol, Maxcef, Fortaz, Claforan, cloridrato de vancomicina, Meronem, Tazocin, Unasyn, sulfato de amicacina, Flagyl injetável, Zovirax injetável, Ceclor, Vibramicina, Rifaldin); rótulos americanos (DailyMed); Guia de Vigilância em Saúde, 6ª ed. revisada (Ministério da Saúde, 2024); notas técnicas do Ministério da Saúde sobre febre maculosa; nota técnica da SMS-SP de 07/11/2024; resumo executivo da diretriz americana de 2020 de monitorização da vancomicina (doi:10.1093/jpids/piaa057, via PubMed); RENAME 2024; cadastro e tabela de preços da Anvisa.

**Erro corrigido**: ampicilina + sulbactam aplicava 300 mg/kg/dia a lactentes; a bula dá 150 mg/kg/dia, e os 300 mg/kg/dia do rótulo americano valem a partir de 1 ano.

**Imprecisões corrigidas**, as principais:

- **Vancomicina**: teto de 1 g por dose em 6/6 h dava 4 g/dia; ficou 750 mg por dose (3 g/dia). Abaixo de 3 meses, só os 10 mg/kg da bula. A linha de conduta manda diluir a no máximo 5 mg/mL e infundir em pelo menos 60 min.
- **Aciclovir**: sem idade, o cartão mostrava a dose de menores de 12 anos e gerava linha; agora pede a idade.
- **Piperacilina + tazobactam**: a concentração depois de reconstituir é de cerca de 174 mg/mL de piperacilina (o volume final é de 23 mL, não 20).
- **Cefotaxima**: doses neonatais, aviso de que o volume vale para 1 g em 10 mL e risco de arritmia com bólus rápido por cateter central.
- **Amicacina**: conferir a ampola (50 ou 250 mg/mL) e usar a de 50 mg/mL abaixo de 10 kg.
- **Cefazolina**: contraindicação escrita como a bula traz.
- **Doxiciclina**: duração, preparo do comprimido dissolvido, alimento e leite, antiácido e ferro.
- **Rifampicina**: suspensão fornecida pelo SUS (a marca Rifaldin só tem cápsula), jejum, arredondamento do volume, dose quando a idade não é informada.
- **Cefaclor**: as duas doses de bula viraram opções da receita.

**Código**: nenhuma falha de JavaScript; telas de 1366 e 390 px sem estouro. De 252 alterações propositais, 10 passavam pelo teste do lote (27 com a fotografia regravada junto com o erro). O teste ganhou pesos até 150 kg, idades fracionadas, a segunda duração, regra, fonte e pendências nas listas escritas à mão.

## Segunda e terceira revisões independentes (das correções)

Duas sessões reviram as correções (fontes e código, 134 alterações propositais) e uma terceira reviu os ajustes que saíram dessa rodada (20 alterações propositais). Nenhum erro de dose, idade ou contraindicação. Pontos tratados:

- **Metronidazol a partir de 12 anos**: a bula brasileira dá 500 mg (1 bolsa) de 8/8 h sem falar em peso. Aplicar isso pela idade daria 20 mg/kg por dose num adolescente de 25 kg. O cartão mantém 7,5 mg/kg com teto de 500 mg em qualquer idade (o rótulo americano também calcula o adulto por peso) e mostra a regra da bula numa etiqueta. Entrou a etiqueta de menores de 4 meses, com o esquema do rótulo americano nos cuidados.
- **Cefaclor a 20 mg/kg/dia**: o arredondamento da seringa chegava a 10,7% abaixo do mínimo da bula. Só nesse item, a receita passa a usar passos de 0,1 mL quando cairia mais de 5% abaixo do mínimo (resultado: de 5% abaixo a 19% acima do alvo, este só nos volumes abaixo de 1 mL; nunca passa de 40 mg/kg/dia nem de 1 g/dia). Nenhuma outra receita muda (1.412.472 receitas comparadas).
- **Ampicilina + sulbactam**: o texto diz que não há linha abaixo de 1 mês e que o número do cartão não vale para a 1ª semana de vida.
- **Vancomicina**: etiqueta "abaixo de 3 meses", igual ao que a conta faz.
- **Doxiciclina**: duração escrita como a nota do Ministério ("em geral 7 dias; manter até completar 3 dias sem febre").
- **Teste**: 12 alterações propositais passavam na segunda rodada e 1 na terceira; todas viraram linha escrita à mão ou varredura (cefaclor de 3 a 80 kg nas 8 combinações de dose, duração e apresentação).

## Testes

- `testeLote6` (27 verificações): fotografia do conteúdo em `tests/lote6-esperado.json` e dos textos em `tests/lote6-textos.json`; 84 linhas de cartão, conduta e receita escritas por inteiro; tabela de doses escrita à mão e conta refeita de 3 a 150 kg (56.046 contas); varredura sem idade e de 0 a 17 anos em 10 pesos (41.610 casos); degraus de idade; frases dos cuidados; marcas (Pediatria e adulto); busca por marca; receita real; checagens de tela.
- A regra do lote 2 "todo item novo tem nome comercial" ganhou a exceção da amicacina.
- Suíte inteira: 625 verificações.

## Ficou como está

- Amicacina abre na ampola de 250 mg/mL (a da RENAME); a de 50 mg/mL é a segunda apresentação, com o aviso na etiqueta.
- Cefaclor: "1 hora antes ou 2 horas depois das refeições" está nos cuidados, não no texto da receita. Na dose de 40 mg/kg/dia a receita arredonda para baixo (até 10,7%), para não passar do máximo da bula.
- Doxiciclina: corte de 45 kg do Ministério da Saúde; abaixo dele, dar parte do comprimido dissolvido é adaptação (a bula só descreve dissolver o comprimido inteiro). Nos cuidados, a duração segue como "7 dias ou até 3 dias sem febre, o que for mais longo", leitura declarada nas pendências do item.
- Metronidazol: os mg são arredondados para exibição (15 kg: "113 mg", 22,5 mL), como nos demais itens; o volume é o exato. Abaixo de 4 meses o cartão calcula 7,5 mg/kg de 8/8 h (bula brasileira) e avisa do esquema próprio.
- Vancomicina e ampicilina + sulbactam abaixo de 1 mês, e os demais abaixo da idade mínima: o cartão mostra a dose ao lado da etiqueta vermelha, sem linha de conduta, como nos demais itens do app.
- Sulfametoxazol + trimetoprima na opção de 6 mg/kg: a receita pode ficar até cerca de 6% abaixo do mínimo pelo mesmo arredondamento; não foi alterada neste lote.
- O gerador das fotografias não fica no repositório.
- Próximos lotes: antimicrobianos de adulto (ceftazidima, cefotaxima, ertapenem, imipenem, teicoplanina, linezolida, polimixina B, sulfametoxazol + trimetoprima IV, moxifloxacino, cefuroxima IV, amoxicilina + clavulanato IV, rifampicina na profilaxia); infusões contínuas na Pediatria; anticonvulsivantes de manutenção na Pediatria; uso domiciliar; montelucaste no adulto; simeticona da Pediatria; marcas herdadas com registro inativo (Adenocard, Solu-Medrol e outras); itens antigos que ainda citam GINA 2025 e GOLD 2026.

Não verificado em fonte:

- Bulas brasileiras lidas em cópias de sites de farmácia, em geral a versão do paciente; a do profissional não abriu (o Bulário da Anvisa não abre). Algumas são de marcas hoje sem registro ativo (Flagyl injetável, Zovirax injetável, Amicilon), usadas só pela posologia.
- Cefepima: posologia pediátrica na bula brasileira do profissional. Ceftazidima: concentração depois de reconstituída (o cartão não calcula volume). Cefotaxima: teto de 2 g por dose, preferência sobre a ceftriaxona no lactente pequeno e concentração com os 4 mL de diluente.
- Vancomicina: texto integral da diretriz de 2020 (lido o resumo executivo), inclusive o corte de 3 meses para doses acima de 10 mg/kg.
- Amicacina em dose única diária na criança. Aciclovir a 20 mg/kg no herpes neonatal (diretriz não aberta).
- Doxiciclina: uniformidade da dose ao dar parte do comprimido dissolvido.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 7 de medicamentos: antimicrobianos de adulto (20/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 14 antimicrobianos no adulto (que passa de 340 a 354 itens, sem classe nova): 11 injetáveis com botão de conduta e 3 orais com receita. A Pediatria (126) e os tópicos (13) não mudam.

## Medicamentos novos

- **Antibióticos injetáveis (11)**: ceftazidima, cefotaxima, cefuroxima, amoxicilina + clavulanato, ertapenem, imipenem + cilastatina, teicoplanina, linezolida, polimixina B, sulfametoxazol + trimetoprima e moxifloxacino. Cada um com preparo, tempo de infusão, ajuste renal e incompatibilidades nos cuidados.
- **Anti-infecciosos orais (3)**: linezolida 600 mg, moxifloxacino 400 mg e rifampicina para contato de meningite (doença meningocócica e Haemophilus influenzae b), os três com receita de antimicrobiano.
- **Linhas pelo peso**: polimixina B (ataque de 20.000 UI/kg, do consenso internacional de 2019 e fora da bula, arredondado para cima; manutenção de 12.500 UI/kg de 12/12 h, arredondada para baixo; passos de 50.000 UI) e sulfametoxazol + trimetoprima (em meias ampolas; pneumocistose a 15 mg/kg/dia de trimetoprima de 8/8 h, urinária a 9 mg/kg/dia de 12/12 h com teto de 480 mg por dose; glicose 5% a 125 mL por ampola).
- **Nomes comerciais**: só marcas com registro ativo na Anvisa em 20/12/2026 (Fortaz, Claforan, Zinacef e Tienam estão inativos e não entram). Zyvox, Lynoz e Lizbi ficam só na bolsa; Adiloz só no comprimido; Avalox, Praiva, Neumosin e Madun só no comprimido; Moxicris só na bolsa.
- **Avisos em destaque**: ertapenem não cobre Pseudomonas, Acinetobacter, enterococo nem estafilococo resistente à meticilina; linezolida não age contra Gram-negativos; moxifloxacino oral não serve para infecção urinária. Ficam no aviso e fora da indicação, para a busca não trazer o fármaco justamente pelo que ele não cobre.

## Revisão independente

Três revisores sem acesso à conversa (dois de conteúdo contra as fontes, um de código e testes). Nenhum erro de dose, preparo ou contraindicação. Corrigido:

- Ceftazidima: entraram o preparo (10 mL; IV direta em 3 a 5 min ou 50–100 mL em 15 a 30 min), os cortes renais e as incompatibilidades, pela bula profissional do Ceftazidon; saíram os colchetes da linha.
- Cefotaxima: o corte renal de 20 mL/min é do rótulo americano (a bula brasileira só reduz abaixo de 10); "pelo menos 10 mL" por frasco.
- Amoxicilina + clavulanato: a bula do Doclaxin manda reconstituir com 10 mL (a do Clavulin IV, 20 mL); preparo do frasco de 600 mg.
- Ertapenem: espectro conferido no texto europeu (seção 5.1); via IM contraindicada no choque, no bloqueio cardíaco grave e na alergia a anestésico do tipo amida; evitar com ácido valproico.
- Imipenem: redução em proporção ao peso abaixo de 70 kg; esquema renal em frascos inteiros (germe sensível e intermediário); ganciclovir; lactato; linha de 1 g deixa claro que são 200 mL em 40–60 min.
- Teicoplanina: as linhas lembram os 6 mg/kg acima de 85 kg; faixa do texto europeu para osso, articulação e endocardite; marca Teiplan.
- Linezolida: contraindicação com inibidor da MAO; incompatibilidade com ceftriaxona.
- Polimixina B: dose de ataque e tempo de 1 hora, do consenso de 2019 (Tsuji et al., doi 10.1002/phar.2209); a frase renal da bula ganhou a ressalva de que o consenso não reduz.
- Sulfametoxazol + trimetoprima: o aviso da linha passou a dizer "dose da diretriz; o rótulo americano limita a 960 mg/dia", para não induzir a reduzir; hipercalemia, ácido folínico, metilprednisolona IV, durações.
- Moxifloxacino: contraindicações no injetável; marca Moxicris; intervalo de antiácido atribuído ao rótulo americano; saiu a doença inflamatória pélvica, que não tinha indicação nem receita.
- Rifampicina: ceftriaxona 1 g por 2 dias para gestante contato de Haemophilus (nota da SMS-SP); quem recebe no Haemophilus; profissional de saúde.
- Busca: ertapenem aparecia para "pseudomonas" e moxifloxacino para "itu" (a busca lê a indicação); resolvido com os avisos em destaque.
- Teste: 30 alterações propositais passavam (6 de código, 24 de conteúdo regravado junto com a fotografia); viraram trechos escritos à mão, varredura até 300 kg e ponto de milhar obrigatório.

## Segunda revisão independente (das correções)

Um revisor, só do diff das correções: nenhum erro; 7 imprecisões corrigidas (ataque da polimixina arredondado para cima e posto como primeira linha, com "manutenção 12 h depois"; esquema renal do imipenem para germe intermediário; Haemophilus em creche; regra do profissional de saúde é da doença meningocócica; "acompanhar a creatinina" na dose alta de teicoplanina; 14 dias na urinária). 11 alterações propositais ainda passavam com a fotografia regravada e viraram verificação.

## Testes

- `testeLote7` (34 verificações): fotografias em `tests/lote7-esperado.json` e `tests/lote7-textos.json`; via, apresentação, faixas, linhas a 70 kg e marcas escritas à mão para os 14 itens; 106 trechos dos cuidados; receitas dos 3 orais; conta refeita de 30 a 300 kg para polimixina B e sulfametoxazol + trimetoprima; buscas que devem e que não devem achar; telas.
- Quatro verificações antigas mudaram: a busca "amoxicilina clavulanato" agora acha a oral e a injetável; a contagem do adulto passou de 340 a 354 nos testes dos lotes 4, 5 e 6.
- Suíte inteira: 659 verificações.

## Ficou como está

- Pneumocistose: a linha segue a diretriz (15 mg/kg/dia, sem teto) e passa do máximo do rótulo americano (960 mg/dia de trimetoprima) a partir de 65 kg, com aviso na própria linha. O volume de glicose é o do rótulo (70 kg: 575 mL de 8/8 h); a opção de 75 mL por ampola está nos cuidados.
- Sulfametoxazol + trimetoprima urinária: entre 30 e 32 kg nenhuma meia ampola cai dentro de 8–10 mg/kg/dia; a linha mostra o valor real.
- Polimixina B: volume de 500 mL entre colchetes (a bula só dá a proporção de 500.000 UI em 300–500 mL); sem teto absoluto de dose.
- Amoxicilina + clavulanato: a linha usa 20 mL (bula do Clavulin IV); a diferença do Doclaxin está nos cuidados.
- Teicoplanina: o item não pede peso; os 6 mg/kg acima de 85 kg vêm escritos na linha.
- Tiepem, Imicil, Penexil (imipenem) e Moxicris têm registro ativo, mas não aparecem na tabela de preços da Anvisa.
- O gerador das fotografias não fica no repositório.
- Próximos lotes: infusões contínuas na Pediatria; anticonvulsivantes de manutenção na Pediatria; uso domiciliar (sulfato ferroso, polietilenoglicol, aciclovir oral, S. boulardii); montelucaste no adulto; simeticona da Pediatria; marcas herdadas com registro inativo (Adenocard, Solu-Medrol); itens antigos que citam GINA 2025 e GOLD 2026.

Não verificado em fonte:

- Bula brasileira de sulfametoxazol + trimetoprima injetável com a posologia (só cópia resumida, que fala em infusão de 30–60 min; o app usa os 60–90 min do rótulo americano).
- Teto de 50 mg/kg/dia do imipenem na bula brasileira (lido só em cópia de agregador).
- Consenso de polimixinas e diretriz de pneumocistose: lidos por ferramenta que resume a página, não no texto integral.
- Limite de 7 dias para o ertapenem IM na bula brasileira (está só no rótulo americano). Bula profissional vigente do Targocid e do Zyvox.
- Comercialização atual das marcas sem preço na tabela da Anvisa.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 8 de medicamentos: uso domiciliar (21/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 9 itens de prescrição domiciliar: 4 no adulto (de 354 a 358 itens, sem classe nova) e 5 na Pediatria (de 126 a 131). Os tópicos (13) não mudam.

## Medicamentos novos

- **Adulto (4)**: sulfato ferroso (comprimido de 40 mg de ferro; dose única de 80 mg, dias alternados, esquema tradicional e gestante), ácido fólico (comprimido de 5 mg e solução de 0,2 mg/mL), macrogol 3350 (envelope de 14 g; constipação e preparo) e montelucaste 10 mg (a partir de 15 anos).
- **Pediatria (5)**: sulfato ferroso gotas (tratamento a 3–6 mg/kg/dia com teto de 60 mg/dia e receita em gotas, com o volume a partir de 25 gotas; profilaxia da SBP 2026 e do Ministério da Saúde), macrogol 3350 (a partir de 7 anos; dose por kg em envelopes de 7 g; desimpactação), eritromicina (estolato, suspensão de 50 mg/mL), penicilina V (solução de 80.000 UI/mL a partir de 5 anos; comprimido de 500.000 UI a partir de 12 anos) e Saccharomyces boulardii (sachê de 200 mg).
- **Nomes comerciais**: só marcas com registro ativo na Anvisa em 21/12/2026 (FURP-Sulfato Ferroso, Muvinlax, Endofolin, Folin, Afolic, Neo Fólico, Rubromicin, Pen-Ve-Oral). Montelucaste e S. boulardii já tinham marcas no catálogo.
- **Fora do lote**: griseofulvina (sem registro ativo); nitrofurantoína em suspensão (só existe cápsula); aciclovir oral e secnidazol na Pediatria ficam para depois.

## Revisão independente

Dois revisores sem acesso à conversa (um de conteúdo contra as fontes, um de código e testes). Nenhum erro de dose nas fontes; um erro de cálculo. Corrigido:

- Macrogol na Pediatria: abaixo de 8,2 kg o cartão propunha 1 envelope de 7 g, que passa de 0,8 g/kg/dia; agora diz que o peso é baixo para a apresentação e a receita vira aviso. Teto da desimpactação separado por idade (12 envelopes de 7 g = 78,75 g antes dos 12 anos; 8 de 14 g = 105 g depois), como nas bulas europeias; colite tóxica nas contraindicações; a diretriz citada é a ESPGHAN/NASPGHAN de 2014.
- Sulfato ferroso gotas: aviso de que a partir de 12 anos se usa a dose de adulto; volume em mL na receita; a profilaxia por kg deixou de aparecer sem idade acima de 15 kg (60 kg sem idade dava 120 a 240 gotas); leite de vaca (início aos 4 meses).
- Eritromicina: "evitar" em menores de 1 mês, em vez de "contraindicada" (a nota do Ministério ainda a lista nessa idade); tabela de dose por peso da bula; digoxina, anticoagulantes e ergotamina.
- Penicilina V: o comprimido deixou de ser oferecido quando passa do teto da faixa (15,2 a 16,6 kg); alergia a cefalosporinas e interações da bula; frasco de 60 mL com validade de 7 dias.
- Adulto: levotiroxina no ferro; diabetes antes da gestação entre os riscos para 5 mg de ácido fólico; disponibilidade da solução de ácido fólico declarada como não verificada.
- S. boulardii: apresentações de 250 mg; antifúngicos reduzem o efeito.
- Teste: 58 de 149 alterações propositais passavam com a fotografia regravada; viraram contas e trechos escritos à mão.

## Segunda revisão independente (das correções)

Um revisor, só do diff das correções: nenhum erro de dose; 4 imprecisões corrigidas (o "não verificado" do montelucaste dizia o contrário da bula, que manda tomar ao anoitecer, e saiu; a profilaxia de ferro por kg voltou a valer com idade informada em qualquer peso, e só sem idade acima de 15 kg o cartão pede a idade; os cuidados do macrogol passaram a separar os 6 dias da diretriz dos esquemas das bulas europeias; a ressalva de doença cardíaca ou renal é só da bula pediátrica). O volume do ferro passou a "cerca de X mL". 17 alterações propositais ainda passavam com a fotografia regravada e viraram verificação.

## Testes

- `testeLote8` (27 verificações): fotografias em `tests/lote8-esperado.json` e `tests/lote8-textos.json`; 55 contas feitas à mão na Pediatria; 99 trechos dos cuidados; ferro de 2 a 60 kg; macrogol de 3 a 150 kg aos 10 e aos 13 anos; receitas do adulto; buscas; telas.
- As contagens dos testes dos lotes 4 a 7 passaram a 358 (adulto) e 131 (Pediatria).
- Suíte inteira: 686 verificações.

## Ficou como está

- Sulfato ferroso e ácido fólico do adulto estão na classe "Urinário e ginecológico", por falta de classe melhor (uma classe nova estoura o cabeçalho em telas de 1366 px, e "Metabólico e eletrólitos" é de emergência). A busca pelo nome acha os dois.
- Ferro na criança: teto de 60 mg/dia (Ministério da Saúde); acima de 20 kg a dose fica abaixo de 3 mg/kg/dia, e o cartão manda usar a dose de adulto a partir de 12 anos. A receita usa o piso da faixa (3 mg/kg/dia).
- A conta de gotas usa 1 gota = 1 mg de ferro (25 gotas/mL, bula FURP); a receita pede para conferir no frasco. O volume em mL é arredondado a 0,1 mL.
- Profilaxia de ferro antes de 1 mês de vida: a receita remete ao cartão, que nessa idade só diz para iniciar aos 30 dias.
- Macrogol na Pediatria: rótulo "no máximo 6 dias" (diretriz) e, nos cuidados, os esquemas das bulas europeias (até 7 dias de 5 a 11 anos; em geral 3 dias a partir de 12). Sem idade informada vale o teto menor.
- Eritromicina: a receita usa 40 mg/kg/dia, acima da tabela por peso da bula para a faringoamigdalite; teto de 500 mg por tomada.
- Penicilina V: receita a 50.000 UI/kg/dia (meio da faixa de bula) em 3 tomadas.
- Na Pediatria a busca lê o nome e a classe, não a indicação: "anemia" ou "constipação" não acham os itens novos.
- Vitafer e outras marcas de ferro em comprimido não entraram (a bula lida é de 40 mg de ferro, sem conferência do registro por apresentação).
- O gerador das fotografias não fica no repositório.
- Próximos lotes: infusões contínuas na Pediatria; anticonvulsivantes de manutenção na Pediatria; aciclovir oral e secnidazol na Pediatria; simeticona da Pediatria; marcas herdadas com registro inativo (Adenocard, Solu-Medrol); itens antigos que citam GINA 2025 e GOLD 2026.

Não verificado em fonte:

- Texto original da diretriz ESPGHAN/NASPGHAN de 2014 (constipação) e do documento da ESPGHAN de 2023 (probióticos): lidos em revisões que os citam.
- PCDT de anemia por deficiência de ferro de 2014: lido por ferramenta que transcreve o PDF e em memento da SES-SP.
- Bula do envelope de 7 g de macrogol (volume de água e idade mínima usados em proporção ao de 14 g).
- Gotas por mL do sulfato ferroso de outros fabricantes.
- Venda da solução oral de ácido fólico 0,2 mg/mL fora de embalagem hospitalar.
- Dose de ácido fólico na anemia megaloblástica.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 9 de medicamentos: infusão contínua na Pediatria (21/12/2026)

Origem: o mesmo pedido de 20/12 (ampliar o catálogo em lotes). Entram 8 itens na Pediatria (de 131 a 139), na classe nova "Infusão contínua" (14 classes). Adulto (358) e tópicos (13) não mudam.

## Medicamentos novos

- **Adrenalina** (veia periférica: 2 mg em 122 mL, 16,4 mcg/mL; seringa de 50 mL com 1, 4 ou 8 mg conforme o peso), **noradrenalina** (veia periférica: 1 mg em 131 mL, 7,6 mcg/mL; mesmas seringas), **dopamina** (160 mg em 50 mL), **dobutamina** (250 mg em 50 mL), **milrinona** (10 mg em 50 mL, com ataque), **midazolam** (50 mg em 50 mL), **fentanil** (500 mcg em 50 mL até 10 kg; puro acima) e **insulina regular na cetoacidose** (50 U em 50 mL; 10 U em 50 mL abaixo de 5 kg).
- Cada cartão mostra o preparo, a vazão em mL/h da dose inicial e da faixa, a conversão de 1 mL/h em dose e uma linha de conduta pronta, com o peso usado na conta. A vazão tem duas casas abaixo de 1 mL/h e uma acima.
- Avisos calculados: "Vazão alta" quando, no teto da dose, o volume preparado dura menos de 2 horas; "Acima de 40 kg" com a dose de adulto da referência (adrenalina, noradrenalina, midazolam e fentanil).
- **Fontes**: PALS da Cruz Vermelha Americana (choque séptico, 2025); Surviving Sepsis Campaign pediátrica de 2026; protocolo de sepse em pediatria do HC-UFMG (07/2025); padrões de infusão do Birmingham Children's Hospital (2023); guia de infusões da University of North Carolina (2014); ISPAD 2022 (cetoacidose); bulas brasileiras; tabela de preços e registros da Anvisa; RENAME 2024.
- **Nomes comerciais** (registro ativo em 21/12/2026): Adren, Efrinalin, Hyponor, Dopacris, Dobtan, Primacor, Dormonid, Dormire, Dormium, Fentanest, Humulin R, Novolin R.
- A caixa de escolha da linha de conduta, nesses itens, mostra só a vazão e a dose (o começo das linhas é igual e ficava cortado no celular).

## Revisão independente

Dois revisores (conteúdo em fontes; código com teste de mutação). Nenhum erro de conta. Corrigido:

- **Adrenalina**: o cartão não dizia a concentração da ampola, e existe Adren Ped de 0,1 mg/mL (ampola de 5 mL), dez vezes mais fraca. Agora o preparo, uma etiqueta e os cuidados dizem "ampola de 1 mg/mL".
- **Insulina**: faltava adiar a insulina com potássio abaixo de 3,5 mmol/L (repor antes, com monitor cardíaco), a glicemia capilar a cada hora e a restrição ao cateter central.
- Noradrenalina: a ampola (rótulo de 2 mg/mL de hemitartarato = 1 mg/mL de base) não aparecia na tela; entrou nos cuidados e no preparo. Entraram ainda proteção da luz, redução gradual e fentolamina no extravasamento.
- Incompatibilidades com fonte de bula: bicarbonato (adrenalina, dopamina, dobutamina, milrinona, midazolam), furosemida (dopamina, milrinona).
- "Intraósseo" saiu da frase atribuída ao HC-UFMG (o protocolo só fala em acesso central).
- Rótulos com a concentração real (16,4 e 7,6 mcg/mL) e a nota de que o protocolo arredonda para 16 e 8.
- Arredondamento da vazão no meio exato (0,145 dava 0,14; agora 0,15). Peso incluído na linha de conduta. Busca acha "epinefrina" e "norepinefrina".
- Milrinona: o ataque passou a sair em mL da solução preparada (0,25 mL/kg), de seringa à parte.

## Segunda revisão independente (das correções)

Nenhum erro novo. Ajustado: redação da linha "Acima de 40 kg" (lia-se como permissão para passar da dose de adulto); arredondamento duplo do ataque da milrinona em mg; midazolam com a ampola de 1 mg/mL. Três lacunas de teste fechadas (apresentação da adrenalina, limite de 40 kg, folga do arredondamento). De 132 mutações do que mudou, sobram 4 sem efeito observável de 3 a 150 kg.

## Testes

- `testeLote9` (24 verificações): fotografias em `tests/lote9-esperado.json` e `tests/lote9-textos.json`; 36 contas feitas à mão; varredura de 3 a 150 kg com a vazão recalculada a partir de tabela escrita à mão (9.090 contas) e o preparo recalculado a partir da concentração da ampola (3.030 contas); avisos de vazão alta e de adulto; 84 trechos dos cuidados; fonte e não verificado por inteiro; telas.
- As contagens dos testes dos lotes 3 e 5 a 8 passaram a 139 itens e 14 classes na Pediatria.
- Suíte inteira: 710 verificações.

## Ficou como está

- As seringas de 50 mL seguem o padrão de um hospital inglês (Birmingham), com as ampolas brasileiras. O serviço pode ter outro padrão: o cartão manda conferir preparo e vazão com outra pessoa.
- A conta é por kg até 150 kg, sem teto: acima de 40 kg o cartão mostra a dose de adulto da referência, mas a linha de conduta não é limitada por ela (midazolam a 0,12 mg/kg/h passa de 10 mg/h acima de 83 kg).
- A vazão arredondada pode diferir da dose pedida em até cerca de 5% perto de 1 mL/h. Vazões de 0,1 a 0,3 mL/h (lactente pequeno; fentanil puro logo acima de 10 kg) exigem bomba com passo de 0,01 mL/h.
- Fentanil puro acima de 10 kg: o padrão admite a solução de 10 mcg/mL em qualquer peso; o app cita, mas não calcula essa opção.
- Milrinona: o aviso de vazão alta não desconta o volume do ataque (por isso o ataque sai de seringa à parte).
- Midazolam com idade 0 mês: o alerta geral de neonato aparece e a linha de 0,06 mg/kg/h continua sendo oferecida. Sem idade, só 0,06 mg/kg/h.
- "Evitar a mão e as veias distais" é inferência: a diretriz de 2026 descreve que o extravasamento se associou a acesso distal, sobretudo na mão.
- O alerta geral de peso ≥ 40 kg ainda diz que "os tetos por dose já limitam o cálculo", o que não vale para as infusões.
- A conversão de 1 mL/h em dose fica difícil de ler em pesos altos (0,00127 mcg/kg/min).
- Ficaram de fora: terbutalina IV (bula e referências divergem), alprostadil (apresentação brasileira diferente), midazolam no estado de mal refratário, vasopressina, morfina e cetamina em infusão.
- O gerador das fotografias não fica no repositório.
- Próximos lotes: simeticona da Pediatria; marcas herdadas com registro inativo (Adenocard, Solu-Medrol); itens antigos que citam GINA 2025 e GOLD 2026.

Não verificado em fonte:

- ISPAD 2026 de cetoacidose (Glaser e cols., Horm Res Paediatr 2026, doi:10.1159/hrp/adaag078): só o resumo, que não cita mudança na dose da infusão. A edição de 2022 foi lida na tradução francesa oficial.
- PALS da Cruz Vermelha: lido por ferramenta que resume o texto.
- Bulas de adrenalina (Adren), noradrenalina, dopamina, dobutamina, milrinona e fentanil: cópias de agregador, não a bula oficial da Anvisa.
- Estabilidade das soluções, compatibilidade em Y entre as drogas e resolução das bombas de infusão.
- Intervalo de 1 a 2 horas da insulina regular subcutânea na transição.
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 10 de medicamentos: anticonvulsivantes, aciclovir oral e secnidazol na Pediatria (21/12/2026)

Origem: o mesmo pedido de 20/12. Entram 8 itens na Pediatria (de 139 a 147), com a classe nova "Neurologia" (15 classes). Adulto (358) e tópicos (13) não mudam, salvo dois nomes comerciais com registro inativo retirados.

## Medicamentos novos

- **Neurologia** (receita de controle especial, separada da comum, até 3 substâncias por receita): **fenobarbital** (gotas 40 mg/mL e comprimido 100 mg), **valproato** (xarope 50 mg/mL e cápsula 250 mg), **carbamazepina** (suspensão 20 mg/mL), **levetiracetam** (solução 100 mg/mL; dose de adulto a partir de 50 kg) e **oxcarbazepina** (suspensão 60 mg/mL).
- **Outros** (receita comum): **aciclovir na varicela** (20 mg/kg 4x/dia por 5 dias, máx. 800 mg; a partir de 2 anos), **aciclovir na gengivoestomatite herpética** (15 mg/kg 5x/dia por 7 dias, máx. 200 mg por dose) e **secnidazol** (30 mg/kg em dose única, máx. 2 g).
- O cartão mostra a faixa de manutenção; a receita sai com a **dose de início**, com teto: carbamazepina 60 mg/dia abaixo de 4 anos, 100 mg/dia de 4 a 11 anos (ou sem idade) e 200 mg/dia a partir de 12 anos; oxcarbazepina 600 mg/dia; fenobarbital 100 mg/dia.
- Comprimido e cápsula de anticonvulsivante só entram na receita a até 25% da dose escolhida (campo `rx.perto`); fora disso, o cartão manda usar a forma líquida.
- **Código**: `partesReceita` passou a separar os itens da Pediatria por tipo de receita; `porIdade(i, peso)`; `rx.maxAlvo` e `tetoAlvo` (teto da dose da receita, também no arredondamento do volume e das gotas); campo `marcas` no item, para quando a Pediatria e o adulto têm o mesmo nome e formas diferentes.
- **Fontes**: bulas Gardenal, Depakene, Tegretol (inclusive a profissional de 11/2025, comprimidos), Keppra, Trileptal, Secnidazol EMS e aciclovir Sandoz (profissional); PCDT de Epilepsia (Portaria Conjunta nº 17/2018, alterada em 2021; a página oficial ainda mostra esta versão); Guia de Vigilância em Saúde, 6ª edição revisada (2024); rótulo americano do aciclovir suspensão; Amir e cols., BMJ 1997 (doi:10.1136/bmj.314.7097.1800, só o resumo); RENAME 2024; RDC Anvisa nº 999/2025 (listas da Portaria 344/98); registros e tabela de preços da Anvisa.
- **Nomes comerciais** (registro ativo em 21/12/2026): Gardenal, Fenocris; Depakene, Epilenil, Lavie; Tegretol, Uni-Carbamaz; Keppra, Etira; Trileptal, Oxcarb; HPMix (única suspensão de aciclovir), Zovirax (só comprimido). A suspensão de secnidazol só existe como genérico.

## Revisão independente

Dois revisores (conteúdo em fontes; código com 110 mutações). Corrigido:

- **Doses de início acima da bula em peso alto** (carbamazepina até 510 mg/dia, oxcarbazepina até 1.000 mg/dia, fenobarbital até 300 mg/dia no primeiro dia): entraram os tetos acima.
- **Valproato**: a bula do Depakene contraindica abaixo de 10 anos (agora em etiqueta e nos cuidados, com o uso pelo PCDT declarado fora de bula); deficiência de carnitina, carbapenêmicos, trombocitopenia, hiperamonemia.
- **Aciclovir**: bula brasileira só acima de 6 anos e sem a varicela; varicela com idade mínima de 2 anos; frase do Guia citada como está (é ambígua quanto à idade); ajuste renal; o teto de 200 mg da gengivoestomatite passou a citar a bula.
- Carbamazepina: contraindicações e avisos da bula profissional (bloqueio AV, depressão medular, tricíclicos, HLA-B*1502 e HLA-A*3101, agranulocitose, piora de ausência e mioclonia); o comprimido saiu do cartão pediátrico (fica no adulto).
- Fenobarbital (vitamina D nas gotas, etanol, reações cutâneas), levetiracetam (comportamento, ideação suicida; aviso na receita sem idade abaixo de 10 kg), oxcarbazepina (reações cutâneas), secnidazol (gravidez e amamentação).
- Marcas: Tecnid e Valpakine (inativos) saíram, também do adulto; Depakote (divalproato) e Tegretol CR saíram do cartão pediátrico.
- RENAME: o comprimido de aciclovir 200 mg e a cápsula de valproato constam.
- Código: "Dose máxima atingida" acendia por arredondamento no levetiracetam (79 e 82,5 kg); 5 verificações antigas (lotes 3, 5 e 6) não previam a classe nova.

## Segunda revisão independente (das correções)

Nenhum erro de conta; nenhum item antigo mudou além das duas marcas. Ajustado: frase do aciclovir abaixo de 2 anos (lia-se como indicação de venoso para todo lactente); aviso na linha "Unidades" quando o comprimido de fenobarbital fica abaixo da faixa do cartão; teto de 60 mg/dia da carbamazepina abaixo de 4 anos; Lavie e Uni-Carbamaz. Quatro lacunas de teste fechadas (borda dos 12 anos, aviso do levetiracetam, marcas do adulto, frases do "não verificado").

## Testes

- `testeLote10` (33 verificações): fotografias em `tests/lote10-esperado.json` e `tests/lote10-textos.json`; 62 contas feitas à mão; varredura de 3 a 100 kg da receita líquida contra tabela escrita à mão (4.485 contas); forma sólida "se e somente se" (585 contas); levetiracetam sem "Dose máxima" espúria (4.413 pesos); receita com os 8 itens em 3 partes; 123 trechos dos cuidados; fontes; telas em 390 e 1366 px.
- Contagens dos lotes 3, 5, 6, 8 e 9 passaram a 147 itens e 15 classes.
- Suíte inteira: 743 verificações.

## Ficou como está

- Acima de cerca de 33 kg, o cartão do fenobarbital mostra a faixa da criança (3 a 4 mg/kg/dia), maior que a do adulto; a receita fica em 100 mg/dia. O mesmo descompasso (receita abaixo do cartão) vale para carbamazepina e oxcarbazepina, explicado nos cuidados.
- Valproato: a receita segue a dose inicial por kg da bula (15 mg/kg/dia), que em peso alto passa dos 250 mg/dia do PCDT.
- A partir de 50 kg a linha de regra do levetiracetam continua "20–60 mg/kg/dia" (a etiqueta explica a dose de adulto).
- Abaixo de 2 mL o passo de 0,1 mL pode subir a dose em até 20% (carbamazepina em 3 kg).
- A substância, para o limite de 3 por receita de controle especial, é a primeira palavra do nome ("acido" no valproato).
- Ficaram de fora: lamotrigina, topiramato, etossuximida, clobazam e fenitoína oral na Pediatria.
- Próximos lotes: simeticona da Pediatria; marcas herdadas com registro inativo (Adenocard, Solu-Medrol); itens antigos que citam GINA 2025 e GOLD 2026 (os três feitos no lote 11).

Não verificado em fonte:

- Se há PCDT de Epilepsia posterior ao de 2018/2021 em elaboração.
- Texto integral do ensaio da gengivoestomatite (só o resumo; não se sabe se usou teto por dose).
- Bula brasileira da suspensão de aciclovir 40 mg/mL (lida só a do paciente, pelo revisor); bulas profissionais do Trileptal e da suspensão do Tegretol.
- Recomendação americana de origem da frase do Guia sobre varicela (idade de 12 anos).
- Idade mínima do secnidazol (a bula não traz).
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 11 de medicamentos: simeticona por marca, marcas inativas e GINA 2026 / GOLD 2027 (21/12/2026)

Origem: o mesmo pedido de 20/12, mais os lotes devidos do lote 10. Nenhum item novo (Pediatria 147, adulto 358, tópicos 13); mudam itens existentes.

## O que mudou

- **Simeticona da Pediatria**: cartão e receita com as três marcas, pelas bulas. Luftal (25 gotas/mL): 3–5 gotas em lactentes, 5–10 até 12 anos, 13 acima de 12 anos. Flagass (30 gotas/mL): 4–6, 6–12 e 16 gotas (máx. 500 mg/dia). Mylicon (11 a 12 gotas/mL): 2–3 até 2 anos, 3–5 de 2 a 12 anos e 7 acima de 12 anos. A receita dá Luftal 4/8/13, Flagass 5/9/16 e Mylicon 2/4/7 gotas, 3x/dia (a mesma dose em mg).
- **Metilprednisolona** (Pediatria e adulto): o frasco de 40 mg (Solu-Medrol) não tem mais registro ativo. Ficam os de 125 mg (2 mL de diluente) e 500 mg (8 mL), ambos 62,5 mg/mL. Adulto: conduta "40 mg (0,64 mL do fr-amp de 125 mg reconstituído em 2 mL) EV". Pediatria: aviso do álcool benzílico do diluente (tóxico em recém-nascidos e até 3 anos; cerca de 0,3 mg/kg na dose de 2 mg/kg), reconstituição só com o diluente da embalagem (bula) e diluição a 5 mg/mL abaixo de 12,5 mg. Marcas: Unimedrol e Solupren.
- **Adenosina**: Adenocard (inativa) trocada por Lowe (Halex Istar, 3 mg/mL).
- **GINA 2026** (quadros 9-4 e 9-6), que baixou as doses de β2 na crise por causa da acidose lática:
  - Salbutamol do adulto: leve, 4 jatos, repetir 1 vez após 30–60 min; moderada, 4–6 jatos ou 2,5 mg nebulizado; grave, 6–10 jatos ou 5 mg; nas duas, com ipratrópio, até 3 vezes, a cada 20–30 min. Linhas de conduta refeitas.
  - Ipratrópio do adulto: dose da bula (0,5 mg = 40 gotas) e da GINA 2026 (0,25 mg = 20 gotas, ou 4 jatos), as duas com linha de conduta.
  - Pediatria: frequência "até 3x, a cada 20–30 min" no salbutamol e no ipratrópio; teto de 6 jatos de salbutamol e de 2,5 mg na nebulização até 5 anos, com aviso de teto por idade; ipratrópio spray com 4 jatos em todas as idades (fora de bula abaixo de 6 anos, declarado).
- **Citações**: GINA 2025, GOLD 2025 e GOLD 2026 trocadas por GINA 2026 e GOLD 2027 em 12 itens, depois de conferido cada trecho (prednisona 40–50 mg por 5–7 dias, hidrocortisona 200 mg/dia, magnésio 2 g em 20 min, tabela de corticoide inalatório, máximo de 12 inalações de formoterol + budesonida, DPOC 40 mg por 5 dias e β2 a cada 1 h por 2–3 doses).
- **Fontes**: GINA 2026; GOLD 2027; bulas Luftal, Flagass, Mylicon, Atrovent e succinato sódico de metilprednisolona (Blau, 07/2025); registros e tabela de preços da Anvisa.

## Revisão independente

Dois revisores (conteúdo em fontes; código com 43 mutações). Nenhum achado crítico ou alto. Corrigido:

- Metilprednisolona da Pediatria: o texto sugeria reconstituir com água sem conservante, mas a bula manda usar só o diluente da embalagem; entrou a quantidade de álcool por dose e a diluição a 5 mg/mL.
- Salbutamol spray da Pediatria: até 5 anos a conta podia dar 7 a 10 jatos (GINA: 4–6); entrou o teto de 6.
- Ipratrópio spray da Pediatria: 2 jatos abaixo de 5 anos contrariava a GINA (4 jatos).
- Testes: 15 de 42 mutações escapavam com a fotografia regravada; o reforço (listas escritas à mão de cuidados, fontes e coerência da simeticona) pega todas.

## Segunda revisão independente (das correções)

Nenhum erro de conta ou regressão. Ajustado: aviso de fora de bula no ipratrópio spray; teto de 2,5 mg na nebulização até 5 anos (a nota dizia uma coisa e a conta outra); etiqueta de teto por idade no salbutamol; "usar logo e desprezar o resto" na diluição; seis lacunas de teste fechadas (todas as mutações pegas depois).

## Testes

- `testeLote11` (8 verificações): cartão e receita da simeticona por idade e marca, varredura de 3 a 100 kg em 8 idades contra as faixas de bula, metilprednisolona, inalatórios da Pediatria e do adulto, condutas, marcas e nenhuma citação de GINA anterior a 2026 ou GOLD anterior a 2027.
- Fotografias dos lotes 2 e 3 regravadas só nas chaves de simeticona, metilprednisolona e adenosina.
- Suíte inteira: 751 verificações.

## Ficou como está

- Fenoterol (Pediatria e adulto) segue a SBPT 2012, "a cada 20 min, até 3x na 1ª hora"; a GINA 2026 não trata do fenoterol.
- Salbutamol spray da Pediatria a partir de 6 anos segue 1 jato a cada 3 kg (4 a 10), sem separar a crise leve (GINA: 4 jatos).
- Metilprednisolona IV do adulto (40 mg) equivale a cerca de 50 mg de prednisona; a GOLD fala em 40 mg de prednisona.
- Lowe e Solupren têm registro ativo, mas não aparecem vendidos em 2025 na tabela de preços; a adenosina vendida em 2025 é a da Hipolabor.
- O teto de 60 mg da metilprednisolona pediátrica não vem da GINA (declarado no "não verificado").

Não verificado em fonte:

- Datas das bulas do Flagass e do Mylicon (cópias sem data).
- Situação atual de notificação das marcas de simeticona na Anvisa (aparecem como inativas no cadastro; Luftal e Mylicon com preço em 2025).
- Volume exato do frasco reconstituído (62,5 mg/mL é conta: 125 mg em 2 mL).
- Safari e iPhone real (os testes rodam em Chromium).

# Lote 12 de medicamentos: anticonvulsivantes que faltavam na Pediatria, salbutamol e fenoterol (21/12/2026)

Origem: o pedido de 20/12 ("SIGA COM O QUE FALTA" em 21/12): o que ficou de fora dos lotes 10 e 11. Pediatria 147 → 152 itens (classe Neurologia); adulto (358) e tópicos (13) não mudam.

## O que mudou

- **Lamotrigina** (comprimido dispersível 5 mg, Lamictal; 25 mg, Lamictal e Lamitor CD), de 2 anos: cartão com os 3 esquemas da Tabela 3 da bula (com valproato; sem valproato nem indutor; com indutor), semanas 1–2, 3–4 e manutenção. Receita das semanas 1–2 em comprimidos inteiros de 5 mg, arredondada para baixo, nunca acima da dose do adulto na mesma fase (12,5, 25 ou 50 mg/dia). Abaixo de 1 comprimido (com valproato, abaixo de 33,34 kg), a receita manda definir com o neurologista. A partir de 13 anos, esquema do adulto; sem idade, aviso.
- **Topiramato** (comprimido 25 mg, não partir), de 2 anos: adjuvante e monoterapia. Receita só com comprimido inteiro: adjuvante de 8,34 kg; monoterapia 1 comprimido de 25 a 49,5 kg e 2 de 50 a 100 kg; acima disso, mensagem.
- **Clobazam** (comprimido 10 mg), de 3 anos: 5 mg à noite, manutenção 0,3–1 mg/kg/dia. Notificação B (lista B1). Contraindicado de 6 meses a 3 anos.
- **Etossuximida** (Etoxin xarope 50 mg/mL), de 3 anos: 5 mL 1x/dia até 6 anos e 11 meses; 5 mL de 12/12 h de 7 anos em diante.
- **Fenitoína oral** (comprimido 100 mg; não há forma líquida à venda): receita só com comprimidos inteiros a até 25% de 5 mg/kg/dia: de 12/12 h de 32 a 50 kg, de 8/8 h acima de 50 kg; abaixo de 32 kg, mensagem.
- **Salbutamol spray da Pediatria**: linha "Crise leve (GINA 2026): 4 jatos; se preciso, repetir 1 vez após 30–60 min" a partir de 6 anos.
- **Fenoterol** (Pediatria e adulto): a GINA 2026 não recomenda o fenoterol (mais efeitos adversos, inclusive cardiovasculares, e associação com mortes por asma) e alerta que o excesso de β2 pode causar acidose lática. Corrige o "Ficou como está" do lote 11, que dizia que a GINA não tratava do fenoterol. A dose continua a da SBPT 2012.
- **Marcas**: Lamitor (comprimido comum, sem preço na Anvisa) e Dantalin (sem comercialização em 2025) saíram.
- **Fontes**: bulas Lamictal dispersível (GSK, profissional), Topamax, Frisium/Urbanil, Etoxin, Hidantal e Fenital; GINA 2026 (relatório completo); tabela de preços da Anvisa (com a coluna de comercialização em 2025); RENAME 2024.

## Revisão independente

Dois revisores (conteúdo em fontes; código com 38 mutações). Nenhum achado crítico. Corrigido:

- Fenoterol: a frase "a GINA 2026 não trata do fenoterol" estava errada (a GINA não o recomenda).
- Disponibilidade: o comprimido dispersível de 5 mg da lamotrigina e todas as apresentações de clobazam (Frisium, Urbanil; desabastecimento desde o fim de 2024) não tiveram comercialização informada à Anvisa em 2025; aviso nos cuidados e na etiqueta.
- Lamotrigina: criança pesada recebia dose inicial maior que a do adulto (entrou o teto); corte do adulto passou de "mais de 12 anos" (12 anos e 1 mês) para 13 anos, como no ambroxol; aviso de idade também na mensagem abaixo de 1 comprimido; "4,95 mg" aparecia arredondado para "5 mg abaixo de 1 comprimido de 5 mg".
- Topiramato: a faixa da 1ª semana podia passar de 25 mg; acima de 100 kg a monoterapia ficava abaixo de 0,5 mg/kg; regra renal atribuída à bula americana.
- Clobazam à noite, ao deitar (a bula diz); fenitoína com a nota do Fenital (não partir); etossuximida com a faixa limitada a 1,5 g e o corte de idade explicado.
- Testes: 13 de 38 mutações escapavam; entraram cartões completos, cortes de idade, varreduras até 150 kg e a fotografia `tests/lote12-textos.json`.

## Segunda revisão independente (das correções)

Sem erro de conta. Ajustado: cartão do topiramato abaixo de 8,34 kg contradizia a receita; "causa" → "pode causar" acidose lática; clobazam "ou dividida com a maior parte à noite"; nota do corte de idade da lamotrigina (a parte do paciente diz "a partir de 12 anos"); etiqueta de disponibilidade. Com a fotografia regravada junto, 9 de 10 mutações de texto escapavam; entraram verificações à mão dos números e avisos que os cuidados repetem (calculados das regras).

## Testes

- `testeLote12` (10 verificações): idade mínima, receita, marcas e etiquetas; lamotrigina nas 3 opções com varredura de 10 a 150 kg; topiramato de 25 a 150 kg; clobazam; etossuximida; fenitoína de 3 a 100 kg; salbutamol e fenoterol; receita com os 5 (controle especial 3 + 1 e notificação B); fotografia dos textos.
- Contagens da Pediatria nos testes dos lotes 5 a 10 (147 → 152) e ordem da Neurologia no lote 10 atualizadas; fotografia `lote4-textos.json` regravada só no fenoterol do adulto.
- Suíte inteira: 761 verificações.

## Ficou como está

- Fenoterol mantido (dose SBPT 2012), com o aviso da GINA; o salbutamol continua sendo o preferido.
- Clobazam: a dose inicial de 5 mg exige partir o comprimido de 10 mg (tem sulco, mas a bula diz para não partir).
- Topiramato: sem forma para crianças abaixo de 8,34 kg (a solução Toduze 100 mg/mL tem registro, mas sem comercialização em 2025); a bula cita cápsulas com microgrânulos que não aparecem na tabela de preços.
- Lamotrigina sem o comprimido de 5 mg à venda: a titulação fica com o neurologista.

Não verificado em fonte:

- Se o comprimido de fenitoína pode ser partido (a bula do Hidantal não diz).
- Registro ativo das marcas (conferidos só preço e comercialização na tabela da Anvisa).
- Safari e iPhone real (os testes rodam em Chromium).

---

# Revisão geral do app (21/12/2026)

Pedido de Gabriel: revisar o aplicativo inteiro em busca de ajustes. A parte de aparência e navegação corre em outra frente. Lidos os 358 itens do adulto a 70 kg (doses, condutas, infusões, receitas), as 30 escalas (pontos, faixas e fórmulas) e 69 itens de mesmo fármaco na Pediatria e no adulto com dose comparável a 60 kg; na Pediatria, varredura de peso e idade das formas sólidas, gotas e líquidos; no navegador, 4.258 combinações de item, apresentação, peso e idade sem valor quebrado.

## O que mudou

- **Acetilcisteína 40 mg/mL e 600 mg; acebrofilina 10 mg/mL (Pediatria)**: são apresentações de uso adulto, mas saíam com a dose cheia do adulto em qualquer idade, só com um aviso (aos 6 anos, 100 mg de acebrofilina de 12/12 h, o dobro da dose de bula). Agora só a partir de 12 anos; abaixo disso, o cartão e a receita mandam usar a apresentação pediátrica.
- **Gotas em adolescentes**: a receita aplicava o limite de criança em qualquer idade (ibuprofeno 200 mg quando o cartão mostrava 300 a 400 mg; paracetamol 35 gotas). A partir de 12 anos o ibuprofeno segue o teto de 400 mg e o paracetamol vai até 55 gotas, como no adulto, com o mesmo limite no cartão, na linha de conduta e na receita.
- **Comprimidos em adolescentes**: em certos pesos nenhum número de comprimidos cabia na conta por kg, e o app mandava usar forma líquida (paracetamol 500 mg aos 60 kg, claritromicina 250 mg de 40 a 60 kg, cefalexina 500 mg de 48 a 59 kg, metronidazol 250 mg na giardíase aos 40 kg e outros). A partir de 12 anos e do peso mínimo escrito em cada apresentação (campo `adulto`), entra a dose usual do adulto; o cartão diz que ela está fora da faixa por kg.
- **Claritromicina em comprimido (Pediatria)**: a bula contraindica abaixo de 12 anos; o cartão e a receita passam a avisar. Sem idade digitada, a receita de comprimido com idade mínima sai com "[só a partir de ...]", como já saía a de outros itens. A partir daí a dose usual de bula é 250 mg de 12/12 h, e 500 mg nas infecções graves.
- **Glicose na hipoglicemia (Pediatria)**: teto de 25 g por dose (250 mL de SG 10%; 100 mL de SG 25%). Antes, 60 kg davam até 600 mL.
- **Paracetamol**: a frequência passa a dizer "sem passar de 4 g/dia" (5 doses de 1 g dariam 5 g).
- **Expansão volêmica e Plano B**: aviso de que a conta por kg não tem teto em mL e fica grande no adolescente; na expansão, usar o peso ideal (algoritmo pediátrico da Surviving Sepsis Campaign).
- **Aviso de peso ≥ 40 kg**: dizia que os tetos por dose já limitam o cálculo; não vale para infusão contínua nem para volume de soro.
- **Busca por problema clínico**: na Pediatria, "febre", "otite", "convulsão", "vômito", "asma" e outros não achavam o remédio esperado, porque os itens não têm indicação cadastrada; entrou uma lista usada só pela busca (`PROBLEMAS_PED`). Nas duas abas, sinônimos ("epinefrina", "infarto", "parada", "sarna", "piolho") e expressões inteiras ("crise hipertensiva", "pílula do dia seguinte", "dor de garganta", "parada cardíaca"); "de", "do" e semelhantes deixam de contar ("crise de asma"). Com a busca digitada, abre primeiro o item de nome ou marca que começa pelo texto; depois, o item de 1ª escolha do problema, onde ele está escrito: na Pediatria, o primeiro de cada linha de `PROBLEMAS_PED`; no adulto, só em infarto, choque e sepse, anafilaxia, parada, convulsão, meningite, TEP e cetoacidose (`PRIMEIRO_ADU`). Nos demais, abre o primeiro da lista. A ordem da lista não mudou.
- **Cabeçalho**: a data da revisão era 11/12/2026, anterior aos lotes 1 a 12.

Fontes: bulas Fluimucil xarope, Brondilat e acebrofilina xarope 50 mg/5 mL (cópias; esta traz 10 mL de 12/12 h a partir de 12 anos), Tylenol 500 e 750 mg, Tylenol gotas, Alivium, Klaricid/claritromicina comprimido e Zitromax; guia de antídotos do CIUSSS Capitale-Nationale (glicose: 0,5 g/kg, máx. 25 g) e protocolo da Nova Escócia (máx. 25 g).

## Conferido e sem erro

- Zinco (10 mg abaixo de 6 meses, 20 mg de 6 meses a 5 anos) e albendazol de 12 a 23 meses (200 mg em suspensão).
- Resumo do SRO Plano A na lista: segue a idade digitada desde o PR 15.

## Revisão independente

Um revisor (conteúdo em fontes; código com varredura de 90.611 combinações antes e depois e 26 mutações). Nenhum erro crítico de dose. Corrigido:

- Busca: "anafilaxia" na Pediatria passava a abrir a prometazina; "parada cardíaca" abria metoprolol; "infarto" trazia adenosina (casava com "supraventricular"); "crise de asma" não achava salbutamol; "dor de garganta" perdia a benzidamina; faltavam coqueluche, herpes e mordedura.
- Claritromicina 500 mg entrava como "dose usual" aos 40 kg, e a bula diz 250 mg: saiu; comprimidos ganharam a idade mínima de 12 anos.
- Paracetamol em gotas: a linha de conduta passava do limite da receita (75 contra 55 gotas).
- Expansão volêmica: a sugestão de alíquotas de 250 a 500 mL não tinha fonte pediátrica; trocada por peso ideal e reavaliação.
- Segunda revisão, só das correções (cerca de 440 buscas): nenhum erro de dose novo; "tep" abria alteplase de IAM, "dramin" abria difenidramina, "varicela" abria o aciclovir venoso, "diarreia" abria o Plano C; receita de comprimido sem idade saía sem o aviso de 12 anos. Tudo corrigido e com teste.
- Testes: 11 mutações escapavam; entraram receitas inteiras com intervalo e duração, rótulos à mão e o item que abre em cada busca.

## Testes

- `testeRevisaoGeral` (13 verificações): apresentações de adulto mês a mês até 215 meses; 33 receitas inteiras escritas à mão; formas sólidas com dose de adulto de 20 a 150 kg em 5 idades; linha de conduta; teto da glicose de 3 a 150 kg; avisos; busca por problema nas duas abas e o item que ela abre.
- O teste da troca de apresentação da acebrofilina (2 anos) agora espera a mensagem no lugar dos 10 mL.
- `lote8-esperado.json`: uma linha regravada (penicilina V em comprimido sem idade, agora com "[só a partir de 12 anos]").
- Suíte inteira: 774 verificações.

## Ficou como está

- Sólidos abaixo de 12 anos em peso em que nada cabe: continua a mensagem de usar a forma líquida.
- Paracetamol 750 mg até 45 kg: sem dose (750 mg passariam de 15 mg/kg com a tolerância de 10%).
- "Bronquiolite" não acha medicamento: nenhum item do app é indicado de rotina.
- Saltos entre pesos vizinhos no adolescente (cefalexina 500 mg: 1 cápsula aos 59 kg, 2 aos 60 kg; paracetamol 500 mg: 1 comprimido aos 58 kg, 2 aos 59 kg): todos dentro da bula.
- Metronidazol em comprimido sem idade mínima: a bula dá a posologia a partir de 12 anos, mas não contraindica antes.
- "Organofosforado" não acha a atropina na Pediatria: o cartão só tem a dose de bradicardia, menor que a da intoxicação.
- "Gota" no adulto traz 21 itens, por causa das apresentações em gotas (vai para a frente de navegação).

Não verificado em fonte:

- Idade exata para as apresentações de uso adulto da acetilcisteína (a bula só diz "uso adulto"; o app adota 12 anos).
- Safari e iPhone real (os testes rodam em Chromium).

# Nova interface (22/12/2026)

Pedido de Gabriel: explorar melhorias de interface que juntem estética e praticidade. Ele viu a comparação e o protótipo e escolheu "Tudo, com realce suave". Desenho em `docs/superpowers/specs/2026-12-21-nova-interface-design.md`. Nenhuma dose, cálculo ou texto clínico mudou.

## O que mudou

- Cartão: a dose fica num quadro claro logo abaixo do nome; indicação e nomes comerciais vêm depois dos botões.
- Celular: o topo caiu de 289 para 119 px e a dose da ceftriaxona subiu de 715 para 345 px (tela simulada de 440 × 800). Abas embaixo, com a Receita e o número de itens.
- Busca: primeiro o item de 1ª escolha e os que têm o nome digitado; depois, em seção própria, os que só citam o termo. Sugere nomes parecidos e aponta o item que só existe na outra aba.
- Tela inicial com classes em blocos e Fixados. Tecla / e Esc no computador.
- Voltar do navegador desfaz a última navegação.
- Adulto: "gripe" não achava nada e "influenza" abria a rifampicina; agora trazem o oseltamivir. "Ampicilina" abria a associação com sulbactam; agora abre a ampicilina.

## Revisão independente

Três revisões: do protótipo, da implementação e das correções. Corrigido:

- Protótipo: nome parecido abria sozinho; cartão colado ao item errado no celular; a aba Receita trocava Pediatria por Adulto; barra da Ficha sobre os botões.
- Implementação: fechar a receita ou um cartão no celular podia abrir o cartão de outro medicamento, e voltar depois de "Novo" reabria cartão do paciente anterior. O histórico foi reescrito.
- Correções: 4.058 passos sorteados sem cartão errado. Ficou um "voltar" sem efeito no computador e item que só cita o termo abrindo sozinho no celular; os dois foram corrigidos depois dessa revisão e têm teste.

## Testes

- `testeInterface` e `testeVoltar`, 77 verificações. De 12 defeitos plantados de propósito, 11 são pegos; o que escapa (rolagem ao voltar) o navegador já restaura sozinho.
- 701 cartões comparados com a versão anterior em 6 combinações de peso e idade: nenhuma diferença de texto, dose ou botão.
- 2.144 buscas comparadas com a versão anterior: nenhum item perdido; só "ampicilina" e "influenza", no Adulto, abrem outro item, como descrito acima.
- Testes antigos ajustados à tela nova (cliques nas classes em blocos e na aba Receita).
- Suíte inteira: 851 verificações.

## Ficou como está

- "Intubação" no Adulto abre o metaraminol, antes de fentanil e etomidato, como já era. A ordem é decisão médica.
- O desenho da Ficha não mudou.

Não verificado: Safari e iPhone real, inclusive o gesto de voltar (os testes rodam em Chromium).

## Correção de 22/12/2026: fechar um cartão no celular abria outro

- Falha, na versão publicada pelo PR 31: com um só item de nome igual ao digitado, fechar outro cartão da lista abria esse item. Exemplo no Adulto: buscar "desonida", abrir a budesonida e fechar mostrava a desonida. Achada pela revisão automática do PR e reproduzida antes de corrigir.
- Agora, depois que um cartão é fechado, nada abre sozinho até a busca, a classe ou a aba mudar. O cartão que abriu sozinho também fecha ao toque, inclusive em Escalas.
- Revisão independente: mais de 2.500 cartões abertos e fechados pelos dois modos (toque e voltar), nenhum abriu outro; no computador, 2.319 passos iguais à versão anterior. Ela achou o mesmo efeito ao avançar até a receita, corrigido e com teste.
- Ficou como está: em Escalas, abrir a receita e voltar reabre a mesma escala única que estava fechada.
- `testeVoltar` ganhou 9 verificações. Suíte inteira: 860.

# Preparo para compartilhar com colegas (22/12/2026)

Pedido de Gabriel: deixar o app pronto para os colegas de plantão. O app foi percorrido como por quem nunca o usou (cerca de 130 buscas por problema clínico nas abas Pediatria, Adulto e Escalas, receita, ficha, celular e computador), e foram conferidos os itens de navegação N1 a N12 do relatório de 14/12. Nenhuma dose, cálculo ou texto clínico mudou.

## O que mudou

- **Ficha**: os campos "Queixa e duração" (QD) e "História da moléstia atual" (HMA) deram lugar a um só, "Subjetivo", que sai no texto como `S:`. O prompt de organização de anotações acompanha. A ficha continua sem gravar nada no aparelho.
- **Ficha, exame físico**: as frases de exame normal e os rótulos saem por extenso, sem abreviações (pedido de Gabriel): "BEG, CHAAA" virou "BOM ESTADO GERAL, CORADO, HIDRATADO, ACIANÓTICO, ANICTÉRICO" ("afebril" saiu da frase por escolha de Gabriel: a temperatura tem campo próprio, e a frase contradizia uma temperatura febril digitada); ACV, AP e MMII viraram APARELHO CARDIOVASCULAR, APARELHO RESPIRATÓRIO e MEMBROS INFERIORES; os sinais vitais saem com o nome inteiro (na tela, o rótulo curto continua). Oroscopia e otoscopia passam a descrever o exame normal. "RETORNO S/N" virou "RETORNO SE NECESSÁRIO" (era a única ocorrência de "s/n" no app). As frases padrão do prompt passam a ser tiradas da mesma tabela.
- **Busca, Adulto**: "dor torácica", "dor no peito", "dor precordial", "hda" e "corrimento" não achavam nada; "gastrite" caía em "nomes parecidos"; "fibrilação atrial" não trazia amiodarona, metoprolol, verapamil nem deslanosídeo, que escrevem "FA". Entraram como sinônimos (`APELIDOS` e `FRASES`).
- **Escalas**: sigla digitada sem espaço nem hífen ("curb65", "hasbled", "ckdepi") não achava a escala. Vale só quando a busca comum não acha nada, e só a partir do início de uma palavra.
- **Rodapé**: mostra o nome do app e a data da revisão das doses (antes, a data só aparecia em telas de 1500 px ou mais) e traz o link para este registro no GitHub, que antes era citado sem link.

## Itens de navegação do relatório de 14/12

Resolvidos antes desta entrega e conferidos de novo: N1 e N2 (campos de peso e idade legíveis de 980 a 1440 px), N3 (topo do celular), N4 (nenhum campo com letra menor que 16 px), N6 (a busca fica ao trocar de aba), N7 a N9 (sinônimos, erro de digitação, busca por problema na Pediatria, item que abre), N11 (voltar) e N12. N10 fechado nesta entrega. De N5 resta o seletor de anos/meses, com 28 px de altura.

## Ficou como está

- "Alergia" no Adulto lista primeiro os antibióticos indicados "na alergia a penicilina", antes dos anti-histamínicos: a lista segue a ordem das classes.
- "Febre" na Pediatria traz a doxiciclina da febre maculosa em 2º lugar, entre a dipirona e o paracetamol.
- "Gastrite" lista os mesmos itens de "dispepsia", na ordem das classes (bromoprida antes do omeprazol). "Dor torácica" traz só os itens de síndrome coronariana.
- Na Ficha, MUC, HD e S continuam em sigla: o pedido foi sobre o exame físico.
- Sem uso offline: o app precisa de internet para abrir. Sem aviso de versão nova para quem deixa a página aberta por dias. Sem canal para o colega relatar erro. São recursos novos, a decidir.

Não verificado: Safari e iPhone real (os testes rodam em Chromium).

## Testes

- `testeColegas`, 44 verificações. Três testes antigos da Ficha passaram a usar o campo novo. Suíte inteira: 904.

## Revisão independente

Primeira revisão (1.384 buscas comparadas com a versão anterior nas três abas, em 390 e 1366 px; 18 mutações). Corrigido: "fibrilação atrial" perdia varfarina, apixabana e digoxina; "fibrilação ventricular" trazia verapamil; a sigla colada casava no meio de palavras e oferecia escala ao digitar "ator", "dopa" ou "atro", além de tirar a precisão de "ECG-P" e "CHA2DS2-VA". Todos com teste.

Segunda revisão, só das correções (1.384 buscas de novo, 4.094 prefixos digitados, 12 mutações): nenhum defeito grave. Corrigido: "prev" oferecia a escala de Glasgow pediátrica (de "pré-verbal"); a sigla colada agora só vale no atalho quando nenhum medicamento aparece. Apontado: a frase normal do exame geral dizia "AFEBRIL" mesmo com temperatura febril digitada (resolvido, ver acima); um clique em "Normal" na otoscopia registra seis achados.

## Uso no computador

Conferido em 1366 × 768: peso, idade e busca pelo teclado (Tab, setas, Enter, / e Esc), Ficha com o texto ao lado e botão Copiar. O app não tem impressão: receita e ficha são copiadas para o prontuário. No navegador ficam guardados só o tema e os itens fixados; nada do paciente. O código não usa recursos recentes de JavaScript (deve abrir em Chrome e Edge antigos; não testado neles).

## Contato para relatar erro (22/12/2026)

O rodapé ganhou o e-mail que Gabriel indicou para os colegas relatarem erro ou sugestão, com link que abre a mensagem já com o assunto. Ele foi avisado de que o endereço fica público no site. `testeColegas` ganhou 1 verificação. Suíte inteira: 905.

# Identidade visual "Rótulo" (22/12/2026)

Gabriel pediu um desenho próprio para compartilhar o app com os colegas, "sem parecer mais um site criado em um dia por IA". Entre três direções mostradas lado a lado sobre o app real, ele escolheu a "Rótulo": tinta sobre papel, como etiqueta de ampola. Só a aparência mudou. Nenhuma dose, nenhum texto clínico e nenhuma regra de busca ou de navegação foram alterados.

## O que mudou

- Cores: preto sobre branco (e o inverso no tema escuro). A cor ficou só como código: o modo (Adulto azul, Pediatria verde), a via (VO verde, IM e SC laranja, IV roxo) e o aviso (amarelo sólido; perigo em vermelho).
- Letras: Barlow no texto e Barlow Semi Condensed nos títulos, rótulos, botões e números. Vão embutidas no arquivo, num subconjunto só com os caracteres que o app usa (cerca de 90 KB), para o app seguir sendo um arquivo só e abrir sem rede. Licença SIL Open Font License 1.1, texto em `docs/licencas/OFL-Barlow.txt`. O que a Barlow não tem (α, β, ₂, ☆, ✓) cai na letra do sistema.
- Dose calculada: o número é o maior texto da tela (64 px no computador, 56 px no celular), com a unidade menor ao lado. Uma faixa ("7,4 – 11,1 mL", "2,6 a 5,1 mL/h") fica inteira na parte grande. Um parêntese sem número no fim ("5 gotas (dose máxima)") vai no tamanho da unidade. Qualquer outro valor ("31 mg (2,2 mg/kg)", "2,5 mL (1,25 mg)", "22,5 mg, a 45 mL/h", um texto) fica inteiro, num tamanho só, menor quanto mais longo (44, 30 ou 22 px no computador): todo algarismo de um valor tem o mesmo tamanho, e nenhuma quantidade fica menor que outra por engano. Nas linhas de baixo o texto longo também encolhe (19 ou 17 px), para a linha principal continuar sendo a mais forte.
- Cartão: faixa lateral na cor da via; nome do remédio maior; avisos como etiquetas sólidas.
- Rótulos e botões da interface em maiúsculas. Dose, unidade e sigla nunca mudam de caixa: o rótulo só vai em maiúsculas quando tudo o que está fora do parêntese é feito de palavras comuns, e o parêntese fica sempre como foi escrito ("FAIXA (0,05–1 mcg/kg/min)", "COM INDUTOR (carbamazepina), SEM VALPROATO"); "Se 4/4 h", "Dose em mg", "Inibidor do fator Xa", "Bólus (10%) em 1 min" e "ClCr < 30 mL/min" ficam inteiros como foram escritos. Palavra curta com inicial maiúscula só sobe se estiver numa lista fechada (para "Mg", "Na" ou "Hb" nunca virarem "MG", "NA", "HB"), e número só conta como ordinal ("1ª SEMANA"). Botão com texto clínico (atalho com nome de remédio ou de escala, texto rápido da Ficha) também.
- Marca "D/C" no cabeçalho, na tela inicial do celular e no ícone do site (`icone.svg`, `icone-180.png`).
- Cabeçalho em 1024 px e no celular: ajustes de largura para peso, idade e busca continuarem inteiros com a letra nova.
- Na impressão, as etiquetas de aviso e de via saem com a cor de fundo.
- A marca "✓ na receita" da lista passa para a linha de baixo quando não cabe ao lado do nome (antes podia ficar cortada).

## Revisão independente

- Texto igual ao da versão anterior, caractere a caractere, em 10.723 cartões (152 itens da Pediatria em 23 combinações de peso e idade e 358 do Adulto em 11 pesos, com todas as apresentações e pesos fora da faixa), nas linhas de conduta, nos itens de receita, nas 30 escalas e em 570 buscas nas três abas.
- Corrigido depois dela: valor principal que é um texto longo aparecia inteiro em 64 px (a lamotrigina ocupava 9 linhas e empurrava os avisos para fora da tela); a faixa "2,6 a 5,1 mL/h" mostrava o 2,6 grande e o 5,1 pequeno; "qSOFA", "fator Xa" e "tipo b" iam para maiúsculas; a etiqueta vermelha quase sumia na impressão; a marca "na receita" ficava cortada em 5 linhas da lista; com uma letra de reserva mais larga a tela inicial estourava em 320 px.
- Seis defeitos plantados de propósito depois das correções (maiúsculas em alerta, unidade escondida, etiqueta de perigo apagada, texto longo gigante, texto cinza no tema escuro, valor sem quebra de linha): todos pegos por `testeIdentidade`.

## Segunda revisão independente (só das correções)

- Texto igual ao da versão publicada, de novo: 7.741 cartões (2.761 da Pediatria, 4.950 do Adulto e 30 escalas, em 11 combinações de peso e idade), tanto o texto do cartão quanto o texto que a pessoa copia ao selecionar. Só muda a caixa de rótulos, etiquetas de via e botões.
- Achou uma regressão da primeira rodada de correções: na tela inicial do celular a contagem das classes quebrava em duas linhas ("1" em cima, "0" embaixo) e, em 320 px, partia palavras ("Cardiovascul/ar"). Corrigido: a contagem não encolhe nem quebra, e abaixo de 360 px os quadros das classes usam letra e margem menores.
- Ênfase: nas linhas de baixo, a dose do paciente entre parênteses ("0,5–1 mg/kg à noite (7–14 mg)") ficava menor que a regra por kg. Corrigido com a regra de cima: valor com número no parêntese vai inteiro, num tamanho só.
- Caixa de dose vazia (já existia na versão publicada, em 12 itens do Adulto como Sugamadex e Complexo protrombínico): agora some.
- Rótulos irmãos no mesmo cartão em caixas diferentes ("Adjuvante, 1ª semana" ao lado de "ADJUVANTE, MANUTENÇÃO"; "Máx." como escrito): corrigido com o ordinal e a abreviatura com ponto. O botão "‹ Classes" do celular passou a seguir os outros botões da interface.
- Dez defeitos plantados depois destas correções (contagem que encolhe, parêntese com número na parte pequena, caixa vazia à mostra, linha de baixo longa em letra grande, unidade em maiúsculas no rótulo, "Na"/"Hb" em maiúsculas, marca "na receita" atrás da etiqueta da via, quadros das classes sem o ajuste de 320 px, botão fora da lista de maiúsculas, letra de reserva sem quebra): todos pegos por `testeIdentidade`, depois de dois testes refeitos porque deixavam passar.

## Testes

- `testeIdentidade`, 73 verificações: letras embutidas e nada pedido à rede; contraste das cores e de todo texto visível, nos dois temas; divisão do valor sem mudar o texto em 2.040 cartões; nenhuma dose, unidade ou sigla em maiúsculas em nenhum cartão, escala ou tela; lista fechada das regras de CSS que põem texto em maiúsculas; tamanho da dose e do texto longo; impressão; sem estouro lateral de 320 a 1366 px, inclusive com a letra de reserva.
- Os testes passaram a ler o texto como está escrito, sem a caixa que o CSS aplica: com rótulos em maiúsculas só na aparência, uma checagem de ausência passaria sem conferir nada.
- Cores fixadas em `testeRedesenho` e `testeTema` e o ícone em `testeNomeIcone` atualizados.
- Suíte inteira: 979 verificações.

## Ficou como está

- "✓ Na receita" fica vazado e "+ Receita" sólido: o botão sólido é a ação disponível.
- O texto das linhas de conduta ("NORADRENALINA 16 MG DE BASE...") já era escrito em maiúsculas pelo app, como prescrição; não é efeito do desenho.
- A data "revisadas em" não mudou: não houve revisão clínica.
- "1 gotas (0,25 mg)" (Fenoterol em nebulização, 3 kg) já está assim na versão publicada; é texto do app, fora do escopo do desenho.
- Em 320 px, a faixa "1.000.000 – 2.500.000 UI" (penicilina cristalina) ocupa quatro linhas, com o travessão sozinho numa delas. Legível; de 360 px para cima cabe em duas.
- "A termo, peso adequado" e rótulos que começam por letra solta ficam como foram escritos.

Não verificado: Safari, iPhone real e impressora real (os testes rodam em Chromium).

# Segurança e agilidade no plantão — 22/12/2026

A versão 2026.12.22 mantém o arquivo único e a identidade Rótulo. Esta foi uma revisão parcial, com pesquisa automatizada de referências e testes de software em cenários fictícios. Não houve validação clínica independente de todo o catálogo, conferência física da farmácia ou teste no prontuário do serviço.

## O que muda na prática

1. Confira o perfil de atendimento no início do caso. Ele permanece o mesmo ao consultar as outras abas. Use **Novo** quando mudar de paciente. O aplicativo impede gerar itens fora do escopo de idade e peso, inclusive se já estavam selecionados.
2. No cartão, escolha a apresentação e informe o alvo quando necessário. Use **+ Conduta**, **Revisar ficha** e **Copiar**. Corrija ou exclua um item incompatível. Edições manuais ficam para comparação se a origem mudar.
3. O plano e os eventos realizados ficam separados. Registre administrações individualmente, com horário. A Ficha permite guardar novas medidas, corrigir a última escala, reavaliar e preparar um resumo para transferência. A cópia só indica sucesso após a resposta do navegador.
4. Confira a concentração da solução instalada antes da conversão da bomba. O resultado e a comparação com o alvo não programam o equipamento. A autonomia é uma estimativa matemática. A estabilidade do produto e as perdas exigem avaliação separada.
5. Para calcular frascos em receitas líquidas elegíveis, indique o volume útil final e confirme na bula a apresentação, a estabilidade e as condições de conservação. A farmácia local é uma relação manual opcional de apresentações verificadas em uma unidade e data. Ela não consulta estoque.
6. Em **Escalas**, a confirmação de critérios ausentes distingue avaliações incompletas. Os avisos relevantes acompanham o resultado enviado. Escolher um roteiro de emergência não prescreve o conjunto dos itens.

## O que foi conferido nesta versão

O vínculo histórico nos 510 cartões aponta para a seção do registro na qual o item entrou no catálogo. A data de inclusão não prova que cada parâmetro foi conferido novamente. A referência original, os pontos sem confirmação e os links específicos ficam nos detalhes. As recomendações variam por produto, via, paciente e protocolo. Uma ressalva secundária não equivale a erro de dose.

| Assunto | Verificação e limite | Referências |
|---|---|---|
| Adrenalina | Preservar a equivalência de massa e volume na PCR pediátrica. Separar a via IM da anafilaxia. Na PCR adulta, explicitar a diluição para o produto Efrinalin. O manual da SES-DF descreve a ampola sem diluir no adulto, de modo que não se devem intercambiar os volumes. | [AHA/AAP 2025 · algoritmo de PCR pediátrica](https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Algorithms/Algorithm-PALS-CA-250123.pdf?sc_lang=en) · [AHA 2025 · PCR do adulto, dose e intervalos](https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Algorithms/Algorithm-ACLS-CA-250527.pdf#page=1) · [Blau · Efrinalin 1 mg/mL, seção 8, pp. 8–9](https://www.blau.com/media/leaflet/cd27324c-322a-48bd-a903-466a876b13d8-61d502f7-fc82-4111-b52e-2fc1805ccbbe/Efrina_bxw9z8a.pdf#page=8) · [RCUK · seringa de 1 mg em 10 mL](https://www.resus.org.uk/library/quality-standards-cpr/primary-care-equipment-and-drug-lists) · [SES-DF · preparo de epinefrina, p. 103 (esquema diferente)](https://www.saude.df.gov.br/documents/37101/87400/Manual%2Bde%2BOrienta%C3%A7%C3%B5es%2Bpara%2Bo%2Bpreparo%2Be%2Badministra%C3%A7%C3%A3o%2Bde%2Bmedicamentos%2Binjet%C3%A1veis-%2Bpacientes%2Badultos%2Be%2Bpedi%C3%A1tricos.pdf/a09be910-4cae-fac8-331f-a10658c53eff?t=1648646251136#page=103) · [WAO · anafilaxia, via e local de aplicação](https://pmc.ncbi.nlm.nih.gov/articles/PMC7607509/) |
| Dipirona | Uso da apresentação em gotas e bloqueios de idade e peso. | [Novalgina Gotas 500 mg/mL · contraindicações](https://www.novalgina.com.br/produtos/infantil/gotas/bula) |
| Enoxaparina | Diferenciar profilaxia, tratamento e síndromes coronarianas. Confirmar indicação, idade, fase, função renal e método. A faixa usa a ClCr antes do arredondamento. O botão de transferência da escala destina-se à enoxaparina. | [Clexane · bula brasileira, seção 8, pp. 18–19 (cópia)](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Clexane-Profissional-Consulta-Remedios.pdf#page=18) · [HC-UFMG · síndrome coronariana, p. 23](https://www.gov.br/hubrasil/pt-br/hospitais-universitarios/regiao-sudeste/hc-ufmg/saude/protocolos-assistenciais-hc-ufmg-ebserh/PRT_UCO_003_Sindrome_coronariana_aguda_V05.pdf#page=23) · [Lovenox · IAM com supra, seção 2.4 (EUA)](https://products.sanofi.us/lovenox/lovenox.pdf) · [NIDDK · ajuste de dose e escolha do método](https://www.niddk.nih.gov/research-funding/research-programs/kidney-clinical-research-epidemiology/laboratory/ckd-drug-dosing-providers?dkrd=www2.niddk.nih.gov) |
| Magnésio | Separar as indicações. Retirar a opção de PCR genérica. O preparo para torsades recorrente com QT longo e pulso é específico desse cenário. | [AHA · TV polimórfica e PCR, limites de indicação](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support) · [RCUK · taquiarritmia com pulso, TV polimórfica e QT longo](https://www.resus.org.uk/sites/default/files/2026-03/Adult%20tachyarrhythmia%20algorithm%20V3%20March%202026.pdf) · [HC-UFTM · diluição de magnésio com pulso, p. 35](https://www.gov.br/hubrasil/pt-br/hospitais-universitarios/regiao-sudeste/hc-uftm/painel/gas/denf/servico-de-educacao-em-enfermagem/aulas-e-material-didatico/minicursos/minicursos-2017-1/material-suplementar-see-2017.pdf#page=35) · [NHS SPS · concentração e equivalência em mmol](https://sps.nhs.uk/articles/treating-acute-hypomagnesaemia-in-adults/) |
| Vancomicina, ceftriaxona e cefotaxima | Respeitar os tempos e a concentração da apresentação indicada. Conferir a via e a reconstituição para doses fracionadas. A referência de cefotaxima de 95 mg/mL pressupõe o preparo IV especificado. | [Novamicin · reconstituição e tempo de infusão, seção 8, p. 9](https://www.fresenius-kabi.com/content/dam/fresenius-kabi/br/documents/bulas/medicamentos/Novamicin%20%28Cloridrato%20de%20Vancomicina%29%20-%20Bula%20Profissional%20da%20Sa%C3%BAde.pdf.coredownload.inline.pdf#page=9) · [Rocefin IV · dose por peso, tabela 1, p. 18](https://dialogoroche.com.br/content/dam/roche-dialogo/dialogo-brazil-assets/downloadable-assets/produtos/bulas/rocefin/Rocefin_Bula_Pacientes.pdf#page=18) · [ABL · tempo de infusão IV, p. 10](https://www.ablbrasil.com.br/wp-content/uploads/2024/04/Ceftriaxona-Bula-Profissional_IB261023.pdf#page=10) · [Rocefin IM · dose por peso, tabela 1, p. 7](https://dialogoroche.com.br/content/dam/roche-dialogo/dialogo-brazil-assets/downloadable-assets/produtos/bulas/rocefin/Rocefin_Bula_Pacientes.pdf#page=7) · [Eurofarma IM · lidocaína e frações, pp. 12–13](https://eurofarma.com.br/produtos/bulas/healthcare/pt/bula-ceftriaxona-sodica-i-m.pdf#page=12) · [DailyMed · Claforan, preparo de 1 g IV com 10 mL, tabela de reconstituição](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=434fb630-c8d6-4583-b3ee-8e4ba6552c3d) |
| Fenitoína e difenidramina | Suspender a geração automática do ataque adulto de fenitoína pela divergência de esquemas. Especificar a velocidade IV da difenidramina e manter a via IM separada. | [Cristália · Fenital IV, posologia no estado de mal, p. 13](https://cristalia.com.br/produto/191/bula-profissional#page=13) · [Leeds NHS · carga e velocidade de infusão em adultos, p. 1](https://www.leedsformulary.nhs.uk/docs/files/4.08%20Phenytoin%20for%20Status%20Epilepticus%20November%202025%20update%20FINAL%20.pdf#page=1) · [SES-DF · manual de injetáveis, administração IV direta, p. 125](https://www.saude.df.gov.br/documents/37101/0/Formatacao_Manual_Injetaveis_FINAL_ABRIL2025-07-05-25.pdf/cfce3f0e-a8c0-88e8-e71f-9ded9e052835?t=1746619798361#page=125) |
| Manutenção hídrica | A conta de volume não escolhe a solução. Diferenciar o Plano C para diarreia da manutenção hospitalar. | [MS · diarreia, Plano C, manutenção](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/d/dtha/publicacoes/manejo-do-paciente-com-diarreia-cartaz/%40%40download/file) · [NICE NG29 · manutenção, 1.4.1 e 1.4.3](https://www.nice.org.uk/guidance/ng29/resources/intravenous-fluid-therapy-in-children-and-young-people-in-hospital-pdf-1837340295109#page=15) |
| Escalas | Rever as ressalvas de HEART, qSOFA e reposição inicial no queimado. Registrar o tempo decorrido e evitar extrapolar a projeção inicial. | [SBC 2025 · avaliação da dor torácica, baixo risco e alta](https://www.scielo.br/j/abc/a/rLn3RmSgM5Gswg4kWTvm3WJ/?format=html&ilang=pt_BR&lang=pt) · [SSC 2026 · rastreio de sepse](https://www.sccm.org/clinical-resources/guidelines/guidelines/surviving-sepsis-campaign-international-guidelines-for-management-of-sepsis-and-septic-shock-2026) · [ABA · ressuscitação do adulto, ≥ 20% de SCQ](https://pubmed.ncbi.nlm.nih.gov/38051821/) |
| Roteiros e busca | Os atalhos organizam a consulta e os registros. Não substituem o protocolo, a avaliação de contraindicações ou os recursos do serviço. | [SCCM · intubação de sequência rápida em adultos](https://sccm.org/clinical-resources/guidelines/guidelines/guidelines-rapid-sequence-intubation) · [Royal Children’s Hospital · preparo, intubação e cuidados seguintes](https://www.rch.org.au/clinicalguide/guideline_index/Emergency_airway_management/) · [MS · PCDT de AVC isquêmico agudo, seção 4.2](https://www.gov.br/conitec/pt-br/midias/relatorios/2023/rr_pcdt-avci-agudo_722_final.pdf#page=21) · [MS · avaliação inicial da insuficiência cardíaca aguda](https://linhasdecuidado.saude.gov.br/portal/insuficiencia-cardiaca-%28IC%29-no-adulto/unidade-hospitalar/avaliacao-inicial/) · [Consenso de 2024 · critérios, potássio e monitorização](https://pmc.ncbi.nlm.nih.gov/articles/PMC11272983/) · [MS · avaliação de dor torácica na UPA](https://linhasdecuidado.saude.gov.br/portal/dor-toracica/unidade-de-pronto-atendimento/avaliacao-conduta/) |

A comparação de alergias usa nomes e componentes cadastrados, sinônimos conhecidos e o texto da linha. Termos livres não identificados exigem conferência. Não cobre integralmente marcas, excipientes ou reatividade cruzada. Uma busca sem alerta não demonstra ausência de risco.

Mantêm-se restrições em preparos sem confirmação suficiente, como volumes de diluente entre colchetes, infusão de pantoprazol, azul de metileno, sulfametoxazol com trimetoprima injetável e a apresentação pediátrica de macrogol de 7 g. A referência pode ser lida sem inserir automaticamente a linha.

## Dados, versão e desconexão

Os campos do caso ficam na memória da página. A preferência de tema, os favoritos e, se escolhida, a relação da farmácia podem ficar no armazenamento deste navegador. Não digite identificadores. A área de transferência é externa à página. O aplicativo não envia a Ficha, não registra contato ou aceite e não sincroniza atendimentos.

O link no rodapé baixa o HTML publicado. O arquivo não incorpora o conteúdo preenchido e não atualiza sozinho. Confira no site se há publicação mais recente e substitua a cópia antiga antes de usá-la. Os links para as referências exigem internet.

## Verificações reproduzíveis

- `node tests/app.test.js` executa a regressão do projeto com Playwright e Chromium. As expectativas ajustadas cobrem mudanças deliberadas de segurança e interface. Algumas comparações históricas continuam exercitando dados de origem, separadas dos testes que verificam a saída realmente habilitada.
- `node tests/plantao.test.js` e `WEBKIT=1 node tests/plantao.test.js` exercitam os fluxos novos, inclusive download sem dados do atendimento, consulta sem rede, entradas inválidas e troca de paciente.
- Repetição dos cenários de 22/12 em cópia isolada. As 744 vazões adultas e 402 pediátricas conferiram no arredondamento exibido. Nenhuma das 110 combinações de alvo inválido gerou vazão para a prescrição. Nos 3.886 pares extraíveis de massa e volume, desapareceram os quatro desvios de pelo menos 10% observados antes. Esse recorte é um teste de regressão aritmética e não define tolerância clínica.
- Os 220 títulos do ensaio de busca levaram ao cartão correspondente em ambas as consultas. Nos 30 termos de plantão, as duas entradas concordaram no primeiro cartão ou no roteiro que solicita contexto. Consulta e disponibilidade de uma linha de prescrição são verificações distintas.
- A revisão móvel da noradrenalina a partir de um esquema já calculado passou de quatro ações para três. Os ensaios usaram navegadores simulados. WebKit não substitui o teste no Safari do iPhone físico.

## Correções após a revisão integrada

- O cálculo considera o perfil ativo. Ao consultar uma biblioteca incompatível, o cartão explica o conflito e conserva a referência fixa em uma seção recolhida. A apresentação dos números e das unidades segue a tipografia dos outros cartões. A revisão dá acesso ao dado que exige correção e permite retornar sem refazer a busca.
- Desfazer, duplicar ou colar uma linha conhecida não deve quebrar o vínculo com a dose e o preparo. Uma linha recuperada precisa ser conferida. O aplicativo identifica linhas que ele mesmo gerou no atendimento atual. Ele não valida prescrições arbitrárias digitadas à mão. Ao iniciar um novo caso, limpa inclusive títulos de receitas especiais, e solicita confirmação se a única edição estiver na prévia.
- A mudança de peso invalida linhas dependentes dele. Esquemas por etapas distinguem o bólus das infusões seguintes, sem misturar indicações ou registrar administração por conta própria. Cada concentração guarda seu próprio alvo durante o caso. Perto de uma mudança de faixa da depuração de creatinina, a tela e a Ficha mantêm precisão suficiente para identificar o mesmo intervalo.
- A quantidade para dispensação considera o volume das tomadas do esquema antes de arredondar a quantidade de frascos para cima. Um volume de 94,5 mL não vira 95 mL antes da divisão. Só entram as apresentações em que é possível determinar o total, após conferência do volume útil e estabilidade.
- Os tópicos têm regras próprias. O texto de lavagem nasal depende da idade e das escolhas de volume e frequência. O item de inalação com cloreto de sódio a 0,9% fica para consulta enquanto volume e frequência estiverem pendentes. As duas concentrações de permetrina têm limites distintos conforme a bula consultada. O limite de 24 meses usado na automação de neomicina com bacitracina é uma precaução editorial diante da ressalva sobre lactentes no cadastro. Não se atribui esse corte à bula de Nebacetin.
- No zinco, o cartão usa a faixa etária e a divisão do Plano A brasileiro. O texto diferencia a sugestão condicional da OMS para diarreia aquosa aguda ou persistente. Fora da indicação do cartão, não há geração de receita.

### Fontes da revisão de zinco e tópicos em 22/12/2026

| Produto ou assunto | Seção consultada |
|---|---|
| Zinco | [MS · Manejo do paciente com diarreia, Plano A, 5.1 e 5.2](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/d/dtha/publicacoes/manejo-do-paciente-com-diarreia-cartaz#page=1) · [OMS · Diarreia aquosa ou persistente, tabela 2, dose condicional](https://www.ncbi.nlm.nih.gov/books/NBK611549/table/fm-ch2.tab2/?report=objectonly) |
| Permetrina 5% loção | [Kaodine 5% · idade e uso, pp. 9–10](https://www.geolab.com.br/wp-content/uploads/2026/01/bula_1767798815437.pdf#page=9) |
| Permetrina 1% loção | [Kaodine 1% · idade, aplicação e repetição, pp. 2–4](https://www.geolab.com.br/wp-content/uploads/2026/01/bula_1767798815437.pdf#page=2) |
| Nistatina + óxido de zinco pomada (100.000 UI/g + 200 mg/g) | [Medley · aplicação na troca de fraldas, seção 8 (cópia)](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Nistatina-Oxido-de-Zinco-Medley-Profissional-Consulta-Remedios.pdf#page=4) |
| Óxido de zinco + vitaminas A e D pomada | [Hipoglós · componentes da formulação, p. 2 (cópia)](https://uploads.consultaremedios.com.br/drug_leaflet/pro/Bula-Hipoglos-Profissional-Consulta-Remedios.pdf#page=2) |
| Dexpantenol 5% pomada | [Bepantol Baby · uso na troca de fraldas](https://www.bepantol.com.br/nossos-produtos/creme-antiassaduras-bepantol-baby-30g) |
| Miconazol creme 2% | [Cimed · uso dermatológico, frequência e duração, p. 3](https://cimedremedios.com.br/wp-content/uploads/2020/03/NITRATO-DE-MICONAZOL-20-mg-crem.pdf#page=3) |
| Neomicina + bacitracina pomada | [Nebacetin · composição, restrições e aplicação](https://www.nebacetin.com.br/bula) · [MS/ANS · faixa operacional de lactente, puericultura](https://bvsms.saude.gov.br/bvs/publicacoes/rol_procedimentos_eventos_saude_2016.pdf#page=202) |
| Mupirocina 2% pomada | [GSK · Bactroban, aplicação e duração, seção 8](https://br.gsk.com/media/uu5fxs5d/bactroban.pdf#page=3) |
| Sulfadiazina de prata 1% creme | [Anvisa · Formulário Nacional, precauções, p. 150](https://www.gov.br/anvisa/pt-br/assuntos/farmacopeia/formulario-nacional/arquivos/8065json-file-1/%40%40download/file#page=150) |
| Hidrocortisona 1% creme | [União Química · Cortigen, concentração e uso, pp. 1–2](https://www.uniaoquimica.com.br/wp-content/uploads/2020/01/CORTIGEN_bula.pdf#page=1) |
| Dexametasona 0,1% creme | [Vitamedic · Dexamex, acetato, uso pediátrico e frequência](https://www.vitamedic.ind.br/wp-content/uploads/2021/07/Bula-Dexamex-profissional.pdf#page=3) |
| Cloreto de sódio 0,9% — lavagem nasal | [SBP · lavagem com seringa, quadros 3 a 5, p. 10](https://www.sbp.com.br/fileadmin/user_upload/24053f-GPA_ISBN_-_Lavagem_Nasal.pdf#page=10) |

### Testes da revisão integrada

Os casos de perfis diferentes usam **Novo** entre pacientes. Os testes que simulam troca de aba sem trocar de paciente verificam o bloqueio. A faixa geral de peso é testada separadamente do peso mínimo do produto. As verificações visuais abrangem referências recolhidas e cartões com perfis compatíveis e incompatíveis.

Em `node tests/plantao.test.js auditoria`, a referência aritmética usa outra tabela de concentrações e unidades, separada do cálculo da tela. Um mês abaixo do mínimo registrado, nenhuma das 95 apresentações avaliadas liberou inclusão ou cópia. Na idade mínima, 74 ficaram disponíveis para os pesos simulados e 21 mantiveram impedimentos próprios da apresentação, da faixa de peso, da instrução ou do preparo. Esses resultados avaliam o comportamento do aplicativo.

Nos ensaios de layout, a página ficou sem transbordamento horizontal em 7.370 estados. Foram 701 apresentações, 30 escalas, as quatro abas iniciais, a reavaliação e a transferência em dez larguras de 320 a 1.440 px. O ensaio não atesta toda combinação de conteúdo clínico ou de dispositivo.

## Consulta pediátrica na Ficha · versão 2026.12.22-r2

Com o perfil de Pediatria, a busca da Ficha abre o cartão indicado e mantém o nome pesquisado, os dados do atendimento e a evolução. A dose continua sujeita à apresentação, à conferência e à ação de inclusão no cartão. O peso isolado não seleciona o perfil. A busca mantém o filtro de apresentações da unidade e deixa as sugestões por grafia semelhante na biblioteca.

Os testes em Chromium e WebKit compararam o primeiro resultado da Ficha e de Pediatria em 177 buscas, incluindo 152 títulos, 13 tópicos e 12 consultas por marca, problema ou indicação. O teste de download compara a versão no nome do arquivo com a da página, do rodapé e do aviso offline. A revisão r2 não altera as fórmulas ou as referências clínicas da versão 2026.12.22.
