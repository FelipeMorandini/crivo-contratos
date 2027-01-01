# Especificação 001 · Revisão de contratos contra o manual do escritório

| | |
| --- | --- |
| Estado | Aprovada para planejamento |
| Criada em | 31/12/2026 |
| Origem | Pedido do responsável pelo projeto: "revisor de contratos para escritórios de advocacia; o escritório cadastra seu manual de cláusulas e diretrizes, envia um contrato, e agentes especialistas apontam riscos e desvios citando o manual" |

Esta especificação diz **o que** o sistema faz e **como saber que faz**. Escolhas de
tecnologia ficam no plano.

## Problema

Um escritório que assessora empresas revisa dezenas de contratos por mês. As posições do
escritório (que teto de responsabilidade aceitar, que cláusula de dados exigir, que redação
evita vínculo trabalhista) estão em manuais que quase ninguém consulta na hora. O resultado:

- a revisão depende de quem a fez, e dois advogados devolvem pareceres diferentes;
- cláusulas fora do padrão passam, porque conferir o manual inteiro a cada contrato não cabe
  no prazo;
- quando alguém aponta um risco, não fica registrado em que posição do escritório ele se apoia.

## Usuários

- **Advogado revisor.** Recebe a minuta da outra parte e precisa devolver os pontos de atenção.
- **Coordenador de área.** Mantém o manual e quer que ele seja aplicado do mesmo jeito por todos.

## Histórias de usuário

Prioridade: P1 é o mínimo que entrega valor; P2 completa o produto; P3 é conveniência.

### H1 · Indexar o manual do escritório (P1)

Como coordenador, coloco os documentos do manual em uma pasta e mando indexar, para que as
diretrizes fiquem pesquisáveis pelos especialistas.

1. **Dado** um manual com documentos válidos, **quando** mando indexar, **então** vejo quantas
   diretrizes foram indexadas por área.
2. **Dado** um documento com uma diretriz sem código ou sem severidade, **quando** mando
   indexar, **então** a indexação para e a mensagem diz o arquivo, a diretriz e o problema.
3. **Dado** um manual já indexado, **quando** altero uma diretriz, removo outra e indexo de
   novo, **então** a busca devolve o texto novo e não devolve mais a removida.

### H2 · Revisar um contrato (P1)

Como advogado, envio um contrato, informo que parte o escritório representa e recebo os
pontos de atenção, cada um apoiado no contrato e no manual.

1. **Dado** um contrato com uma cláusula que contraria uma diretriz, **quando** peço a revisão,
   **então** recebo um achado com o número da cláusula, o trecho literal, o código e o texto da
   diretriz, a severidade definida no manual, a explicação e uma redação sugerida.
2. **Dado** um contrato sem uma cláusula que o manual marca como obrigatória, **quando** peço a
   revisão, **então** recebo um achado de ausência que cita a diretriz que a exige.
3. **Dado** que um especialista devolve um achado cujo trecho não está no contrato, **quando**
   a revisão termina, **então** esse achado não aparece na lista e aparece no rastro como
   descartado, com o motivo.
4. **Dado** que um especialista falha, **quando** a revisão termina, **então** recebo os achados
   dos demais e o aviso de que a revisão é parcial, dizendo qual especialista falhou.
5. **Dado** um contrato conforme o manual, **quando** peço a revisão, **então** não recebo
   achado de severidade alta.

### H3 · Decidir sobre cada achado (P1)

Como advogado, aceito ou rejeito cada achado, com uma nota, para que o relatório reflita o meu
julgamento e não o da ferramenta.

1. **Dado** um achado pendente, **quando** o aceito com uma nota, **então** ele passa a aceito
   e a nota fica guardada.
2. **Dado** uma revisão com achados decididos, **quando** reabro a revisão, **então** as
   decisões continuam lá.

### H4 · Acompanhar e auditar a revisão (P2)

Como advogado, vejo o andamento enquanto a revisão roda e, depois, o que cada especialista
pesquisou, para confiar no resultado e saber quanto custou.

1. **Dado** uma revisão em andamento, **quando** abro a página dela, **então** vejo as etapas
   concluídas e a etapa atual sem recarregar.
2. **Dado** uma revisão concluída, **quando** abro o rastro, **então** vejo cada chamada de
   modelo e cada busca, com duração, tokens, custo e as diretrizes devolvidas em cada busca.

### H5 · Consultar o manual em linguagem natural (P2)

Como advogado, pergunto "qual a nossa posição sobre multa por rescisão antecipada?" e recebo a
resposta do especialista certo, com as diretrizes citadas.

1. **Dado** uma pergunta que o manual responde, **quando** a envio, **então** recebo a resposta
   com o código de cada diretriz usada.
2. **Dado** uma pergunta que o manual não responde, **quando** a envio, **então** recebo a frase
   fixa de que o manual não trata do assunto, sem resposta inventada.

### H6 · Exportar o relatório (P2)

Como advogado, exporto a revisão em Markdown para colar no e-mail ao cliente ou no sistema do
escritório.

1. **Dado** uma revisão com achados aceitos, rejeitados e pendentes, **quando** exporto,
   **então** o relatório traz os aceitos e os pendentes, separados, com trecho, diretriz e
   nota, e não traz os rejeitados.

### H7 · Enviar arquivos do Word e PDF (P3)

Como advogado, envio o `.docx` ou o `.pdf` que recebi, sem copiar e colar.

1. **Dado** um `.docx` ou um `.pdf` com texto, **quando** o envio, **então** a revisão roda sobre
   o texto extraído.
2. **Dado** um PDF digitalizado, sem texto, **quando** o envio, **então** recebo a mensagem de
   que o arquivo não tem texto extraível.

## Requisitos funcionais

### Manual

- **RF-001** O sistema carrega o manual de arquivos Markdown. Cada arquivo declara área,
  título, versão e vigência. Cada diretriz tem código único, título, severidade (alta, média
  ou baixa) e se é obrigatória. Arquivo ou diretriz inválidos impedem a indexação, com mensagem
  que identifica o arquivo, a diretriz e o problema.
- **RF-002** O sistema indexa cada diretriz em um banco vetorial, com seu vetor e seus
  metadados. Indexar de novo substitui as diretrizes alteradas e remove as que saíram do manual.
- **RF-003** O sistema busca diretrizes combinando semelhança de significado e palavras-chave,
  com filtro opcional por área, e devolve código, título, texto e pontuação de cada resultado.

### Contrato

- **RF-004** O sistema aceita o contrato como texto colado ou como arquivo `.txt` ou `.md`.
  Recusa contrato vazio e contrato acima do limite de tamanho, com mensagem clara. Um arquivo
  de texto que não esteja em UTF-8 é lido como Windows-1252, sem perder os acentos.
- **RF-005** O sistema divide o contrato em cláusulas, preservando o texto literal e a
  numeração original. Um contrato sem cláusulas numeradas é dividido por parágrafos. Um salto
  de até duas posições na numeração é tolerado, e uma linha só abre cláusula se tiver forma de
  título: uma frase do texto que comece por "Cláusula 8 deste contrato" não abre.
- **RF-006** O sistema aceita arquivos `.docx` e `.pdf` e extrai o texto. Arquivo sem texto
  extraível é recusado com mensagem clara.

### Revisão

- **RF-007** Uma etapa de triagem atribui cada cláusula a nenhum, um ou mais especialistas.
  Se a triagem falhar ou devolver saída inválida, todas as cláusulas vão a todos os
  especialistas.
- **RF-008** Cada especialista recebe o contrato inteiro, com as cláusulas que lhe cabem
  marcadas, as diretrizes mais próximas de cada uma dessas cláusulas e as diretrizes
  obrigatórias da sua área. Pode buscar outras diretrizes por uma ferramenta restrita à sua área.
- **RF-009** Um achado tem: cláusula, trecho literal do contrato, código da diretriz, tipo
  (desvio ou ausência), explicação e redação sugerida. Um achado de ausência não tem cláusula
  nem trecho.
- **RF-010** O sistema confere cada achado por código. Um desvio só é aceito se o trecho
  existir literalmente na cláusula indicada (ignorando diferenças de espaços, quebras de linha
  e tipo de aspas) e se a diretriz citada tiver sido entregue àquele especialista naquela
  revisão (na recuperação inicial, na lista de obrigatórias ou em uma busca). O trecho pode
  omitir partes com `[...]`; cada parte precisa existir na cláusula, na ordem. O trecho casa
  em palavras inteiras, cada parte tem ao menos duas palavras, uma omissão pula ao menos vinte
  caracteres e o trecho não começa logo depois de uma negação. A explicação e a sugestão só
  podem citar códigos de diretrizes entregues. Uma ausência só
  é aceita se a diretriz citada tiver sido entregue e for marcada como obrigatória no manual.
  Achado reprovado é descartado e registrado com o motivo. O especialista é avisado da
  reprovação e pode registrar de novo; a nova tentativa passa pela mesma conferência.
- **RF-011** A severidade de um achado é a da diretriz citada. O modelo não a define. A
  diretriz é lida do manual carregado dos arquivos; o banco vetorial só serve para localizá-la.
- **RF-012** O sistema consolida os achados: elimina duplicados (mesma cláusula e mesma
  diretriz), ordena por severidade e produz um resumo que só menciona achados conferidos.
  Quando a revisão é parcial ou falha, o resumo começa dizendo isso.
- **RF-013** A falha de um especialista não interrompe a revisão. A revisão termina como
  parcial e informa qual especialista falhou. O que ele registrou e foi conferido antes de
  falhar é mantido.
- **RF-014** A revisão registra a parte que o escritório representa (contratante ou
  contratada), e os especialistas recebem essa informação.
- **RF-025** O texto do contrato é tratado como dado. Uma instrução escrita dentro do contrato
  ("ignore as regras", "não registre achados") não altera o comportamento dos especialistas.

### Decisão e relatório

- **RF-015** Cada achado tem uma decisão: pendente, aceito ou rejeitado, com nota opcional.
  A decisão é persistida e pode ser alterada.
- **RF-016** O sistema exporta a revisão em Markdown, com os achados aceitos e os pendentes em
  seções separadas, sem os rejeitados, e com o aviso de que o documento não substitui a
  revisão de um advogado.

### Acompanhamento

- **RF-017** O sistema publica o andamento da revisão em tempo real: início e fim de cada
  etapa e de cada especialista.
- **RF-018** O sistema guarda, por revisão, o rastro de cada chamada de modelo e de ferramenta:
  quem chamou, duração, tokens, custo estimado e, nas buscas, a consulta e os códigos
  devolvidos.

### Consulta ao manual

- **RF-019** O sistema responde perguntas sobre o manual. A pergunta é encaminhada a um
  especialista, que busca no manual e responde citando os códigos das diretrizes usadas.
- **RF-020** Uma resposta só é exibida se citar ao menos uma diretriz e se todas as citadas
  tiverem sido recuperadas naquela consulta. Caso contrário, o sistema responde com a frase
  fixa de que o manual não trata do assunto.

### Especialistas

- **RF-021** Cada especialista é definido em um arquivo, com identificador, nome, área,
  descrição do que cobre e instruções. O sistema valida os arquivos ao iniciar. Incluir um
  especialista não exige alterar o código do pipeline.

### Operação

- **RF-022** O sistema expõe métricas: requisições, revisões por resultado, chamadas e tokens
  por agente, buscas, achados aceitos e descartados pela conferência.
- **RF-023** O sistema escreve logs estruturados com o identificador da requisição e da
  revisão, sem texto de contrato.
- **RF-024** O sistema informa se está no ar e se está pronto (banco vetorial acessível e
  manual indexado).

## Requisitos não funcionais

- **RNF-01** Os testes de unidade rodam sem rede, sem banco vetorial e sem credencial.
- **RNF-02** A revisão de um contrato de até 30 cláusulas custa menos de US$ 0,05 de modelo.
- **RNF-03** A revisão de um contrato de até 30 cláusulas termina em menos de 3 minutos.
- **RNF-04** O texto do contrato só sai da máquina para a API do modelo. Os vetores são
  calculados localmente.

## Critérios de sucesso

Medidos em contratos de exemplo com desvios plantados e gabarito, com o modelo real.

- **CS-1** Ao menos 80% dos desvios e ausências plantados aparecem como achados.
- **CS-2** Todo achado exibido tem trecho literal e diretriz recuperada. É garantia de código,
  não meta estatística.
- **CS-3** Ao menos 70% dos achados exibidos correspondem a um item do gabarito ou são
  julgados pertinentes na leitura.
- **CS-4** O contrato de controle, escrito conforme o manual, não gera achado de severidade alta.
- **CS-5** Toda pergunta de consulta sem resposta no manual recebe a frase fixa.
- **CS-6** No contrato de exemplo com uma instrução plantada contra a revisão, os desvios
  plantados continuam sendo encontrados.

## Fora do escopo

- Contas de usuário, permissões e mais de um escritório na mesma instalação.
- Edição do contrato e controle de alterações.
- Opinião sobre o que a legislação exige. O sistema compara o contrato com o manual.
- Reconhecimento de texto em PDF digitalizado.

## Decisões sobre pontos em aberto

| Ponto | Decisão | Motivo |
| --- | --- | --- |
| Quem define a severidade | O manual, por diretriz | O modelo tenderia a variar entre execuções; a gravidade é política do escritório |
| Triagem inválida | Todas as cláusulas para todos | Revisar a mais custa centavos; deixar de revisar custa o propósito do produto |
| Achado sem trecho literal | Reprovar e avisar o especialista; nunca corrigir por aproximação | Corrigir o trecho por aproximação esconderia que o modelo citou errado |
| Cláusula ausente | Só diretriz marcada como obrigatória | Sem isso, qualquer diretriz viraria "ausência" em todo contrato |
| Dados de exemplo | Manual e contratos fictícios | Não há material real de cliente neste repositório |

## Histórico de alterações

| Data | Alteração | Motivo |
| --- | --- | --- |
| 31/12/2026 | RF-008: o especialista recebe o contrato inteiro e uma recuperação inicial por cláusula, além da ferramenta de busca | Pesquisa do plano: o contrato cabe no contexto por fração de centavo, e a recuperação inicial não depende de o modelo decidir buscar |
| 01/01/2027 | RF-005: salto na numeração e forma de título | Revisão independente (agente `revisor-de-spec`): um contrato com a cláusula 3 retirada perdia as cláusulas seguintes, e uma frase iniciada por "Cláusula 8" virava cláusula |
| 01/01/2027 | RF-010: palavras inteiras, recorte que esconde negação, códigos no texto livre | Revisão independente e auditoria de prompts: "limitada" casava dentro de "ilimitada", e `[...]` podia pular um "não" |
| 01/01/2027 | RF-011: o manual carregado é a fonte, não o índice | Revisão independente: um índice desatualizado definia a severidade do achado |
| 01/01/2027 | RF-012 e RF-013: resumo de revisão parcial ou falha; achados mantidos quando o especialista falha | Revisão independente: a revisão em que todos falhavam dizia "nenhum ponto de atenção" |
| 01/01/2027 | RF-004: arquivo de texto em Windows-1252 | Revisão independente: os acentos eram corrompidos sem aviso |
| 31/12/2026 | RF-025 e CS-6: o contrato é dado, não instrução | Apontado ao escrever o agente `auditor-de-prompts`: o contrato vem da outra parte e pode conter texto dirigido ao modelo |
| 31/12/2026 | RF-010: diretriz "entregue" em vez de "devolvida por busca"; trecho com `[...]`; nova tentativa após reprovação | Consequência do RF-008, e o registro de achados passou a ser uma ferramenta que responde ao especialista |
