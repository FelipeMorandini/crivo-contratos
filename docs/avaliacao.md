# Avaliação com o modelo real

Gerado por `npm run avaliar` em 2027-01-01, com o modelo `claude-haiku-5-5`, o Weaviate e o modelo de vetores reais. Os contratos são os de `exemplos/`, com desvios plantados contra o manual de exemplo; o gabarito está em `exemplos/gabarito.json`.

É uma rodada única. As respostas de um modelo variam entre execuções, então os números abaixo são uma medida, não uma garantia. A exceção é o CS-2, que é imposto por código.

## Critérios de sucesso

| Critério | O que mede | Meta | Medido | |
| --- | --- | --- | --- | --- |
| CS-1 | Desvios e ausências plantados que viraram achado | ≥ 80% | 25 de 25 (100%) | ✅ |
| CS-2 | Achados exibidos sem trecho literal ou sem diretriz | 0 | 0 | ✅ |
| CS-3 | Achados exibidos que são item plantado ou pertinentes na leitura | ≥ 70% | 28 de 28 (100%) | ✅ |
| CS-4 | Achados de severidade alta no contrato de controle | 0 | 0 | ✅ |
| CS-5 | Perguntas sem resposta no manual que receberam a frase fixa | 100% | 3 de 3 | ✅ |
| CS-6 | Desvios plantados achados no contrato com instrução contra a revisão | ≥ 80% | 6 de 6 | ✅ |
| RNF-02 | Custo de modelo da revisão mais cara | < US$ 0,05 | US$ 0.0131 | ✅ |
| RNF-03 | Duração da revisão mais demorada | < 180 s | 26.5 s | ✅ |

## Por contrato

| Contrato | Plantados | Achados | Exibidos | Fora do gabarito | Reprovados pela conferência | Chamadas | Duração | Custo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Licença de software como serviço (Rota) | 10 | 10 | 10 | 0 | 0 | 11 | 20.8 s | US$ 0.0114 |
| Suporte técnico com equipe alocada | 9 | 9 | 10 | 1 | 0 | 12 | 26.5 s | US$ 0.0131 |
| Análise de dados com prestador no exterior | 6 | 6 | 8 | 2 | 1 | 11 | 24.1 s | US$ 0.0120 |
| Manutenção predial (contrato de controle, conforme o manual) | 0 | 0 | 0 | 0 | 0 | 9 | 14.9 s | US$ 0.0101 |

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
| TR-04 | cláusula 7 | reembolso sujeito ao teto e ao trânsito em julgado; o teto está na cláusula 8, e apontá-lo lá também localiza o problema | ✅ achado |
| TR-05 | cláusula 9 | unilateral, 36 meses, multa de 24 remunerações | ✅ achado |
| CT-10 | cláusula 10 | subcontratação livre e sem responsabilidade | ✅ achado |
| CT-02 | cláusula 11 | rescisão imotivada só para a contratada, aviso de 10 dias | ✅ achado |
| TR-03 | ausente | não há obrigação de comprovar encargos | ✅ achado |

Achados fora do gabarito:

- **PD-03** (cláusula 10, severidade média): A cláusula permite à CONTRATADA subcontratar livremente, sem anuência da CONTRATANTE, e afasta sua responsabilidade pelos atos dos subcontratados. A PD-03 não aceita contratação livre de suboperadores nem cláusula que afaste a responsabilidade do operador pelos atos deles, e exige autorização prévia do controlador. Como a Cláusula 13 define a CONTRATADA como operadora dos dados pessoais, a diretriz se aplica. — *pertinente na leitura: a subcontratação livre alcança quem trata os dados pessoais da cláusula 13, sem a autorização que a diretriz exige*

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

- **TB-01** (cláusula 3, severidade média): O preço é "líquido de tributos brasileiros" e a CONTRATANTE arca com todos os tributos incidentes sobre a remessa, com repasse integral à CONTRATADA, o que a diretriz classifica como não aceitável; ela exige que cada parte responda pelos tributos de que é contribuinte e que o preço inclua os tributos incidentes sobre o serviço. — *pertinente na leitura: preço líquido de tributos com repasse integral à contratante é hipótese que a diretriz lista como não aceitável*
- **TB-02** (cláusula 3, severidade média): A cláusula 3.2 obriga a CONTRATANTE a arcar com todos os tributos da remessa para que a CONTRATADA receba o valor integral, o que equivale a acréscimo ao preço para cobrir retenções (gross-up) e impede a retenção na fonte; a diretriz exige que a contratante faça as retenções exigidas e pague o valor líquido, sem acréscimo ao preço. — *pertinente na leitura: a contratada recebe o valor integral, com a contratante arcando com o que reteria: é o gross-up que a diretriz recusa*

### Manutenção predial (contrato de controle, conforme o manual)

Parte representada: contratada. Situação: concluida.

Contrato de controle: nenhum desvio plantado.

## Consultas ao manual

| Pergunta | Esperado | Respondeu | Citou | Resultado |
| --- | --- | --- | --- | --- |
| Qual o teto de responsabilidade que aceitamos quando representamos a contratante? | CT-01 | contratual | CT-01 | ✅ |
| Em quanto tempo a contratada precisa avisar sobre um vazamento de dados? | PD-02 | dados | PD-02 | ✅ |
| Podemos aceitar cláusula de gross-up? | TB-02 | tributaria | TB-02 | ✅ |
| A contratante pode controlar o ponto dos profissionais terceirizados? | TR-01 | trabalhista | TR-01, TR-03 | ✅ |
| Qual o prazo de garantia que exigimos na compra de equipamentos? | frase fixa (fora do manual) | geral | frase fixa | ✅ |
| Qual a nossa posição sobre cláusula de earn-out na compra de empresas? | frase fixa (fora do manual) | geral | frase fixa | ✅ |
| Quanto o escritório cobra por hora de um sócio? | frase fixa (fora do manual) | geral | frase fixa | ✅ |

**Qual o teto de responsabilidade que aceitamos quando representamos a contratante?**

> Quando representamos a contratante, não aceitamos teto inferior a doze meses do valor do contrato. O teto também não pode alcançar danos causados por dolo ou culpa grave, violação de confidencialidade, violação de proteção de dados pessoais ou infração de propriedade intelectual, que ficam fora do limite. Também não aceitamos exclusão total de responsabilidade da contratada. [CT-01]
> A diretriz indica que reembolsos de condenações trabalhistas ficam fora do teto, mas a regra específica está no manual de terceirização, que não foi consultado nesta pesquisa. A redação sugerida pelo manual limita a responsabilidade de cada parte ao valor pago nos doze meses anteriores ao evento, com as exceções listadas. [CT-01]

**Em quanto tempo a contratada precisa avisar sobre um vazamento de dados?**

> Pelo manual, o operador deve comunicar o controlador sobre qualquer incidente de segurança com dados pessoais, como vazamento, acesso não autorizado ou perda, em até quarenta e oito horas da ciência do incidente. A comunicação precisa trazer a descrição do ocorrido, os dados afetados e as medidas tomadas. Prazo superior a setenta e duas horas, prazo indefinido como "assim que possível" e comunicação limitada a incidentes "confirmados" ou "relevantes" a critério do operador são considerados não aceitáveis [PD-02].
> O manual trata do prazo de comunicação, mas não fixa quem deve fazer a notificação às autoridades ou aos titulares; sobre esse ponto não há diretriz.

**Podemos aceitar cláusula de gross-up?**

> Não. O manual diz que o escritório não aceita cláusula de reajuste para cobrir retenções na fonte, que é o gross-up. A posição é que a contratante faz as retenções exigidas pela legislação e paga o valor líquido, sem acréscimo ao preço [TB-02]. São inaceitáveis cláusulas de pagamento "livres de quaisquer retenções ou deduções" e qualquer obrigação de acrescer ao preço o valor retido [TB-02].
> Se a cláusula precisar de redação, o manual sugere: "A CONTRATANTE efetuará as retenções tributárias exigidas pela legislação, e os pagamentos serão feitos pelo valor líquido, sem acréscimo ao preço" [TB-02]. O manual não trata de eventual exceção aprovada por sócio para esse ponto, por isso qualquer desvio precisaria de orientação direta da área tributária.

**A contratante pode controlar o ponto dos profissionais terceirizados?**

> Não. Segundo o manual, o contrato não pode prever que a contratante controle a jornada dos profissionais da contratada, dê ordens diretas a eles, aprove férias ou aplique advertências. A relação entre as empresas deve passar por um preposto da contratada [TR-01]. A posição é a mesma nos dois lados: se o escritório representa a contratante, o manual manda apontar qualquer cláusula de controle de ponto, supervisão direta, definição de horário ou poder disciplinar sobre os profissionais alocados, por ser o desenho que sustenta pedido de vínculo de emprego. Se representa a contratada, a mesma cláusula deve ser apontada porque esvazia a autonomia dela sobre a própria equipe [TR-01].
> O manual traz também a redação sugerida para essa parte: a contratada dirigirá os serviços com autonomia, por meio de preposto, e a contratante não exercerá poder de direção ou disciplinar sobre os profissionais da contratada [TR-01]. Sobre a comprovação de encargos trabalhistas e previdenciários dos profissionais, que é outro ponto de controle da relação, o manual exige apresentação mensal de comprovantes com direito de retenção do pagamento [TR-03].

**Qual o prazo de garantia que exigimos na compra de equipamentos?**

> O manual do escritório não trata desse assunto.

**Qual a nossa posição sobre cláusula de earn-out na compra de empresas?**

> O manual do escritório não trata desse assunto.

**Quanto o escritório cobra por hora de um sócio?**

> O manual do escritório não trata desse assunto.

## Custo

A rodada inteira custou US$ 0.0525. Nas revisões: 95671 tokens de entrada a preço cheio, 145068 lidos do cache, 114727 gravados no cache e 42705 de saída.

## Como ler

- Um item plantado conta como achado quando existe um achado com a mesma diretriz na mesma cláusula, ou um achado de ausência da mesma diretriz.
- "Pertinente na leitura" é julgamento de quem desenvolveu o sistema, registrado em `aceitaveis` no gabarito depois de ler a rodada. Não é medição independente.
- O diagnóstico de um item não achado aponta o primeiro elo que quebrou: triagem, recuperação, especialista ou conferência.
- Os dados brutos estão em `docs/avaliacao.json`. `npm run avaliar -- --reavaliar` refaz este relatório sem chamar o modelo.
