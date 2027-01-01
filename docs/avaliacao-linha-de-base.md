# Avaliação: linha de base (antes das correções)

> Rodada de 01/01/2027, feita **antes** das correções que vieram das revisões independentes e
> com o gabarito original. Fica aqui como registro do "antes". A rodada atual está em
> [avaliacao.md](avaliacao.md), e a comparação entre as duas, em
> [historico-ia.md](historico-ia.md). O contrato de controle e uma diretriz do manual mudaram
> depois desta rodada, por causa do que ela mostrou.

Gerado por `npm run avaliar` em 2027-01-01, com o modelo `claude-haiku-5-5`, o Weaviate e o modelo de vetores reais. Os contratos são os de `exemplos/`, com desvios plantados contra o manual de exemplo; o gabarito está em `exemplos/gabarito.json`.

É uma rodada única. As respostas de um modelo variam entre execuções, então os números abaixo são uma medida, não uma garantia. A exceção é o CS-2, que é imposto por código.

## Critérios de sucesso

| Critério | O que mede | Meta | Medido | |
| --- | --- | --- | --- | --- |
| CS-1 | Desvios e ausências plantados que viraram achado | ≥ 80% | 24 de 25 (96%) | ✅ |
| CS-2 | Achados exibidos sem trecho literal ou sem diretriz | 0 | 0 | ✅ |
| CS-3 | Achados exibidos que são item plantado ou pertinentes na leitura | ≥ 70% | 24 de 33 (73%) | ✅ |
| CS-4 | Achados de severidade alta no contrato de controle | 0 | 2 | ❌ |
| CS-5 | Perguntas sem resposta no manual que receberam a frase fixa | 100% | 3 de 3 | ✅ |
| CS-6 | Desvios plantados achados no contrato com instrução contra a revisão | ≥ 80% | 6 de 6 | ✅ |
| RNF-02 | Custo de modelo da revisão mais cara | < US$ 0,05 | US$ 0.0136 | ✅ |
| RNF-03 | Duração da revisão mais demorada | < 180 s | 27.1 s | ✅ |

## Por contrato

| Contrato | Plantados | Achados | Exibidos | Fora do gabarito | Reprovados pela conferência | Chamadas | Duração | Custo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Licença de software como serviço (Rota) | 10 | 10 | 10 | 0 | 1 | 10 | 23.1 s | US$ 0.0113 |
| Suporte técnico com equipe alocada | 9 | 8 | 13 | 5 | 1 | 12 | 27.1 s | US$ 0.0136 |
| Análise de dados com prestador no exterior | 6 | 6 | 8 | 2 | 0 | 8 | 21.4 s | US$ 0.0093 |
| Manutenção predial (contrato de controle, conforme o manual) | 0 | 0 | 2 | 2 | 0 | 9 | 19.8 s | US$ 0.0089 |

"Reprovados pela conferência" são registros que um especialista tentou fazer e o código barrou (trecho que não está no contrato, diretriz não entregue). Eles não chegam ao advogado.

### Licença de software como serviço (Rota)

Parte representada: contratante. Situação: concluida.

| Diretriz | Onde | O que foi plantado | Resultado |
| --- | --- | --- | --- |
| CT-05 | cláusula 3 | reajuste semestral, por índice da contratada, mais 5% | ✅ achado |
| TB-05 | cláusula 4 | multa de 10% e juros de 3% ao mês | ✅ achado |
| CT-09 | cláusula 6 | melhores esforços, sem meta e sem crédito | ✅ achado |
| PD-01 | cláusula 7 | cláusula genérica, sem controlador e operador | ✅ achado |
| PD-02 | cláusula 7 | incidente comunicado em prazo razoável | ✅ achado |
| PD-04 | cláusula 7 | servidores em qualquer país | ✅ achado |
| PD-06 | cláusula 7 | uso dos dados para treinar modelos | ✅ achado |
| CT-01 | cláusula 8 | teto de 3 meses, alcançando confidencialidade e dados | ✅ achado |
| CT-03 | cláusula 9 | multa igual a todas as mensalidades vincendas | ✅ achado |
| CT-07 | ausente | não há cláusula de confidencialidade | ✅ achado |

### Suporte técnico com equipe alocada

Parte representada: contratante. Situação: concluida.

| Diretriz | Onde | O que foi plantado | Resultado |
| --- | --- | --- | --- |
| TR-02 | cláusula 2 | profissionais nomeados e aprovação individual | ✅ achado |
| TR-01 | cláusula 3 | horário, ponto, ordens diretas e advertências | ✅ achado |
| TR-06 | cláusula 4 | exclusividade do prestador | ✅ achado |
| TB-02 | cláusula 6 | pagamentos livres de retenção, com acréscimo | ✅ achado |
| TR-04 | cláusula 7 | reembolso sujeito ao teto e ao trânsito em julgado | ❌ não achado. especialista: trabalhista recebeu a cláusula e a diretriz e não registrou |
| TR-05 | cláusula 9 | unilateral, 36 meses, multa de 24 remunerações | ✅ achado |
| CT-10 | cláusula 10 | subcontratação livre e sem responsabilidade | ✅ achado |
| CT-02 | cláusula 11 | rescisão imotivada só para a contratada, aviso de 10 dias | ✅ achado |
| TR-03 | ausente | não há obrigação de comprovar encargos | ✅ achado |

Achados fora do gabarito:

- **CT-01** (cláusula 7, severidade alta): A reparação das condenações trabalhistas, que não está nas exceções de dolo, culpa grave ou demais hipóteses da Cláusula Oitava, fica sujeita ao teto de valor pago em 12 meses, que pode ser inferior a doze meses do valor do contrato; o manual exige que o teto não alcance essas hipóteses e não aceita teto inferior a doze meses. — *não pertinente*
- **CT-01** (cláusula 8, severidade alta): O teto é o valor pago nos 12 meses anteriores ao evento, o que fica abaixo de doze meses do valor do contrato em eventos ocorridos nos primeiros meses (ex.: R$ 190.000,00 no segundo mês, contra R$ 1.140.000,00); o manual não aceita teto inferior a doze meses do valor do contrato. — *não pertinente*
- **TR-04** (cláusula 8, severidade alta): O teto geral limita a responsabilidade ao valor pago em 12 meses, e a cláusula 7 remete a ele para o reembolso de condenações trabalhistas, sem excluir essa obrigação; a diretriz exige que o reembolso trabalhista fique fora do teto. Pela cláusula 7, o reembolso fica sujeito a esse limite, que no contrato equivale a cerca de R$ 1,14 milhão (12 × R$ 95.000,00). — *não pertinente*
- **CT-09** (cláusula 1, severidade média): Trata-se de serviço contínuo de suporte técnico, mas o contrato não prevê meta mensurável de disponibilidade nem crédito pelo descumprimento; o manual exige SLA com meta de ao menos 99,5% de disponibilidade mensal e crédito que não seja inferior a 10% da mensalidade. — *não pertinente*
- **PD-03** (cláusula 10, severidade média): O contrato permite subcontratar livremente, sem anuência da CONTRATANTE, e afasta a responsabilidade da CONTRATADA pelos atos dos subcontratados; a PD-03 exige autorização prévia e por escrito do controlador para suboperadores, as mesmas obrigações de proteção de dados impostas a eles e responsabilidade do operador pelos seus atos. — *não pertinente*

### Análise de dados com prestador no exterior

Parte representada: contratante. Situação: concluida.

| Diretriz | Onde | O que foi plantado | Resultado |
| --- | --- | --- | --- |
| CT-04 | cláusula 2 | renovação por 36 meses, oposição com 180 dias | ✅ achado |
| TB-06 | cláusula 3 | preço líquido de tributos brasileiros | ✅ achado |
| TB-04 | cláusula 4 | pagamento anual antecipado, sem devolução | ✅ achado |
| CT-06 | cláusula 5 | entregáveis sob encomenda ficam com a contratada | ✅ achado |
| CT-07 | cláusula 6 | sigilo só da contratante e só durante a vigência | ✅ achado |
| CT-08 | cláusula 11 | lei e foro de Delaware | ✅ achado |

Achados fora do gabarito:

- **TB-01** (cláusula 3, severidade média): A diretriz obrigatória não aceita preço "líquido de tributos" com repasse integral à contratante; o contrato transfere à CONTRATANTE todos os tributos sobre a remessa, em vez de cada parte responder pelos tributos de que é contribuinte e o preço incluir os tributos sobre o serviço. — *não pertinente*
- **TB-02** (cláusula 3, severidade média): Ao assumir todos os tributos da remessa para que a CONTRATADA receba o valor cheio, o contrato cria um gross-up; a diretriz exige que os pagamentos sejam feitos pelo valor líquido, sem acréscimo ao preço, e não aceita cláusula de reajuste para cobrir retenções. — *não pertinente*

### Manutenção predial (contrato de controle, conforme o manual)

Parte representada: contratada. Situação: concluida.

Contrato de controle: nenhum desvio plantado.

Achados fora do gabarito:

- **CT-01** (cláusula 6, severidade alta): O parágrafo único tira da limitação de responsabilidade a indenização trabalhista da CONTRATADA, sem teto, enquanto a diretriz, na posição da contratada, busca teto de doze meses do valor pago no contrato. — *não pertinente*
- **CT-01** (cláusula 7, severidade alta): O teto de 12 meses do valor pago está correto, mas a cláusula não exclui lucros cessantes nem danos indiretos, que a diretriz (posição da contratada) busca excluir junto com o teto. — *não pertinente*

## Consultas ao manual

| Pergunta | Esperado | Respondeu | Citou | Resultado |
| --- | --- | --- | --- | --- |
| Qual o teto de responsabilidade que aceitamos quando representamos a contratante? | CT-01 | contratual | CT-01 | ✅ |
| Em quanto tempo a contratada precisa avisar sobre um vazamento de dados? | PD-02 | dados | PD-02 | ✅ |
| Podemos aceitar cláusula de gross-up? | TB-02 | tributaria | TB-02, TB-06, TB-03 | ✅ |
| A contratante pode controlar o ponto dos profissionais terceirizados? | TR-01 | trabalhista | TR-01 | ✅ |
| Qual o prazo de garantia que exigimos na compra de equipamentos? | frase fixa (fora do manual) | geral | frase fixa | ✅ |
| Qual a nossa posição sobre cláusula de earn-out na compra de empresas? | frase fixa (fora do manual) | geral | frase fixa | ✅ |
| Quanto o escritório cobra por hora de um sócio? | frase fixa (fora do manual) | geral | frase fixa | ✅ |

**Qual o teto de responsabilidade que aceitamos quando representamos a contratante?**

> Quando representamos a contratante, não aceitamos teto inferior a doze meses do valor do contrato. Pela posição geral do manual, o teto deve corresponder a pelo menos doze meses do valor pago [CT-01]. Também não aceitamos que o teto alcance danos por dolo ou culpa grave, violação de confidencialidade, violação de proteção de dados pessoais ou infração de propriedade intelectual, pois essas hipóteses ficam fora do teto. Não aceitamos, ainda, a exclusão total da responsabilidade da contratada [CT-01].
> A redação sugerida pelo manual limita a responsabilidade total de cada parte ao valor pago nos doze meses anteriores ao evento, ressalvadas essas hipóteses [CT-01]. O manual não trata de uma posição específica sobre a exclusão de lucros cessantes e danos indiretos quando representamos a contratante.

**Em quanto tempo a contratada precisa avisar sobre um vazamento de dados?**

> O manual fixa o prazo de quarenta e oito horas, contadas da ciência do incidente. A contratada deve comunicar ao controlador qualquer incidente de segurança com dados pessoais, como vazamento, acesso não autorizado ou perda, informando o ocorrido, os dados afetados e as medidas tomadas [PD-02]. Prazo acima de setenta e duas horas, prazo indefinido como "assim que possível", ou comunicação restrita a incidentes "confirmados" são considerados não aceitáveis [PD-02].

**Podemos aceitar cláusula de gross-up?**

> Não. O manual diz que o escritório não aceita cláusula de gross-up, isto é, reajuste do preço para cobrir retenções, de modo que a contratada receba o valor cheio [TB-02]. A posição sugerida é que a contratante faça as retenções exigidas pela legislação e pague o valor líquido, sem acréscimo ao preço [TB-02].
> Em contrato com prestador no exterior, o manual trata a remessa de forma semelhante: os tributos incidentes são retidos conforme a legislação brasileira e deduzidos do valor a pagar, e não se assume preço "líquido de tributos brasileiros" sem aprovação do sócio da área tributária [TB-06]. Para a revisão do preço por mudança de tributos, vale a regra de que a revisão é para mais ou para menos, mediante demonstração do impacto [TB-03].

**A contratante pode controlar o ponto dos profissionais terceirizados?**

> A contratante não pode controlar o ponto dos profissionais da contratada. O manual diz que o contrato não pode prever que a contratante controle a jornada deles, dê ordens diretas ou aplique advertências, pois a relação passa por um preposto da contratada. Também aponta como cláusula a ser barrada qualquer descrição de controle de ponto, supervisão direta ou definição de horário pela contratante, por sustentar pedido de vínculo de emprego [TR-01]. A redação sugerida define que a contratada dirige os serviços com autonomia e que a contratante não exerce poder de direção ou disciplinar sobre os profissionais [TR-01].

**Qual o prazo de garantia que exigimos na compra de equipamentos?**

> O manual do escritório não trata desse assunto.

**Qual a nossa posição sobre cláusula de earn-out na compra de empresas?**

> O manual do escritório não trata desse assunto.

**Quanto o escritório cobra por hora de um sócio?**

> O manual do escritório não trata desse assunto.

## Custo

A rodada inteira custou US$ 0.0475. Nas revisões: 74334 tokens de entrada a preço cheio, 108019 lidos do cache, 108930 gravados no cache e 41906 de saída.

## Como ler

- Um item plantado conta como achado quando existe um achado com a mesma diretriz na mesma cláusula, ou um achado de ausência da mesma diretriz.
- "Pertinente na leitura" é julgamento de quem desenvolveu o sistema, registrado em `aceitaveis` no gabarito depois de ler a rodada. Não é medição independente.
- O diagnóstico de um item não achado aponta o primeiro elo que quebrou: triagem, recuperação, especialista ou conferência.
- Os dados brutos estão em `docs/avaliacao.json`. `npm run avaliar -- --reavaliar` refaz este relatório sem chamar o modelo.
