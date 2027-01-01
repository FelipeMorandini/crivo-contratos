# Revisão de contrato: Licença de software como serviço (Rota)

- Parte representada: contratante
- Data da revisão: 01/01/2027
- Situação: concluída
- Pontos de atenção: 1 aceito, 9 pendentes de decisão

> Este relatório foi produzido com apoio de uma ferramenta automatizada, que compara o contrato com o manual do escritório. Ele não substitui a revisão de um advogado, e cada ponto foi ou deve ser decidido por um.

## Resumo

A revisão encontrou 10 pontos de atenção em relação ao manual: 5 de severidade alta e 5 de severidade média. Há 2 cláusulas obrigatórias ausentes. Pedem decisão primeiro os pontos de severidade alta da cláusula 7, que tratam dos dados dos clientes da contratante. A transferência para servidores de qualquer país, sem autorização prévia nem indicação dos destinos [PD-04], e o uso dos dados, ainda que anonimizados, para treinar modelos próprios [PD-06] são os mais graves, porque permitem que os dados saiam do controle da contratante. Em seguida vêm o prazo indefinido para comunicar incidentes [PD-02], a ausência de definição de controlador e operador [PD-01] e o teto de responsabilidade de três meses, que inclui violações de dados [CT-01].

## Pontos aceitos

### 1. Comunicação de incidentes de segurança · severidade alta

- Cláusula: 7
- Trecho do contrato: "7.2. Em caso de incidente de segurança envolvendo os dados dos clientes da CONTRATANTE, a CONTRATADA informará a CONTRATANTE em prazo razoável."
- Diretriz do manual: PD-02 · Comunicação de incidentes de segurança
- Análise: O item 7.2 fixa o prazo de comunicação de incidentes em "prazo razoável", que é prazo indefinido; a diretriz exige comunicação em até 48 horas da ciência, com a natureza do incidente, os dados afetados e as medidas adotadas.
- Redação sugerida: Substituir o item 7.2 por: "A CONTRATADA comunicará à CONTRATANTE, em até quarenta e oito horas da ciência, qualquer incidente de segurança envolvendo dados pessoais, informando a natureza do incidente, os dados afetados e as medidas adotadas."
- Nota do advogado: Pedir 48 horas, como no manual.

## Pontos pendentes de decisão

### 1. Transferência internacional de dados · severidade alta

- Cláusula: 7
- Trecho do contrato: "7.3. Os dados poderão ser armazenados em servidores localizados em qualquer país, a critério da CONTRATADA."
- Diretriz do manual: PD-04 · Transferência internacional de dados
- Análise: O item 7.3 permite armazenar os dados em servidores de qualquer país, a critério da CONTRATADA, sem autorização prévia da CONTRATANTE e sem indicação dos países de destino, o que a diretriz considera não aceitável.
- Redação sugerida: Substituir o item 7.3 por: "A CONTRATADA não transferirá dados pessoais para fora do território brasileiro sem autorização prévia e por escrito da CONTRATANTE, que indicará os países de destino admitidos."

### 2. Uso dos dados para finalidade própria · severidade alta

- Cláusula: 7
- Trecho do contrato: "7.4. A CONTRATADA poderá utilizar os dados inseridos na plataforma, de forma anonimizada, para aprimorar seus produtos e treinar seus modelos."
- Diretriz do manual: PD-06 · Uso dos dados para finalidade própria
- Análise: O item 7.4 autoriza a CONTRATADA a usar os dados, ainda que anonimizados, para aprimorar produtos e treinar modelos próprios, uso para finalidade própria que a diretriz veda salvo autorização expressa e específica da CONTRATANTE.
- Redação sugerida: Substituir o item 7.4 por: "A CONTRATADA não utilizará os dados pessoais para finalidade diversa da execução deste contrato, inclusive para treinamento de modelos ou aprimoramento de produtos, ainda que de forma anonimizada."

### 3. Limitação de responsabilidade · severidade alta

- Cláusula: 8
- Trecho do contrato: "A responsabilidade total da CONTRATADA, por qualquer causa, inclusive violação de confidencialidade e de dados pessoais, fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses anteriores ao evento."
- Diretriz do manual: CT-01 · Limitação de responsabilidade
- Análise: O teto equivale a 3 meses do valor pago (cerca de R$ 54.000,00), e inclui violação de confidencialidade e de dados pessoais sem exceção. O manual exige teto de ao menos 12 meses e deixa fora do teto dolo, culpa grave, violação de confidencialidade, de proteção de dados pessoais e de propriedade intelectual.
- Redação sugerida: "A responsabilidade total de cada parte fica limitada ao valor pago nos doze meses anteriores ao evento, exceto nos casos de dolo, culpa grave, violação de confidencialidade, de proteção de dados pessoais ou de propriedade intelectual."

### 4. Papéis das partes no tratamento de dados · severidade alta

- Cláusula: não existe no contrato (cláusula obrigatória ausente)
- Diretriz do manual: PD-01 · Papéis das partes no tratamento de dados
- Análise: A CONTRATADA hospeda na plataforma os dados dos clientes da CONTRATANTE, logo trata dados pessoais em nome dela, e a cláusula 7 se limita a dizer, no item 7.1, que "as partes cumprirão a legislação de proteção de dados aplicável", sem definir quem é controlador e quem é operador nem que o operador trata os dados somente conforme instruções documentadas.
- Redação sugerida: Acrescentar à cláusula 7: "Para os fins deste contrato, a CONTRATANTE é a controladora e a CONTRATADA é a operadora dos dados pessoais. A CONTRATADA tratará os dados exclusivamente conforme as instruções documentadas da CONTRATANTE."

### 5. Reajuste de preço · severidade média

- Cláusula: 3
- Trecho do contrato: "Os valores serão reajustados a cada 6 (seis) meses pelo índice que a CONTRATADA indicar, acrescido de 5% (cinco por cento)."
- Diretriz do manual: CT-05 · Reajuste de preço
- Análise: O contrato prevê reajuste a cada 6 meses, por índice escolhido pela CONTRATADA, somado a 5% adicionais. O manual exige reajuste anual pelo IPCA, sem escolha unilateral e sem percentual adicional.
- Redação sugerida: "Os valores serão reajustados a cada doze meses, contados da assinatura, pela variação positiva do IPCA no período."

### 6. Encargos por atraso no pagamento · severidade média

- Cláusula: 4
- Trecho do contrato: "O atraso no pagamento sujeitará a CONTRATANTE a multa de 10% (dez por cento) e juros de 3% (três por cento) ao mês sobre o valor em atraso."
- Diretriz do manual: TB-05 · Encargos por atraso no pagamento
- Análise: O contrato prevê multa de 10% e juros de 3% ao mês sobre o valor em atraso; a diretriz limita a multa moratória a 2% e os juros de mora a 1% ao mês, com correção monetária pelo IPCA.
- Redação sugerida: "O atraso no pagamento sujeita a parte inadimplente a multa de dois por cento, juros de um por cento ao mês e correção monetária pelo IPCA, calculados sobre o valor em atraso."

### 7. Níveis de serviço e penalidades · severidade média

- Cláusula: 6
- Trecho do contrato: "A CONTRATADA envidará seus melhores esforços para manter a plataforma disponível, sem garantia de disponibilidade mínima e sem direito da CONTRATANTE a créditos ou descontos por indisponibilidade."
- Diretriz do manual: CT-09 · Níveis de serviço e penalidades
- Análise: O contrato prevê apenas "melhores esforços", sem meta de disponibilidade e sem crédito por indisponibilidade. O manual, quando representamos a contratante, exige meta mensal mínima de 99,5% e crédito pelo descumprimento, e rejeita compromisso de melhores esforços sem meta.
- Redação sugerida: "A CONTRATADA garante disponibilidade mensal de 99,5%. Abaixo da meta, a CONTRATANTE terá direito a crédito de cinco por cento da mensalidade para cada meio ponto percentual, limitado a vinte por cento."

### 8. Multa por rescisão antecipada · severidade média

- Cláusula: 9
- Trecho do contrato: "Se a CONTRATANTE rescindir este contrato antes do fim da vigência, pagará à CONTRATADA todas as mensalidades vincendas até o término do prazo contratado."
- Diretriz do manual: CT-03 · Multa por rescisão antecipada
- Análise: Na rescisão antecipada pela CONTRATANTE, o contrato obriga ao pagamento de todas as mensalidades a vencer, que é a totalidade das parcelas restantes e devida por uma só parte. O manual não aceita multa acima de três mensalidades nem acima de 20% do saldo remanescente, o que for menor, nem multa a só uma das partes.
- Redação sugerida: "A parte que der causa à rescisão antecipada pagará multa equivalente a três mensalidades, limitada a vinte por cento do saldo remanescente."

### 9. Confidencialidade · severidade média

- Cláusula: não existe no contrato (cláusula obrigatória ausente)
- Diretriz do manual: CT-07 · Confidencialidade
- Análise: A diretriz obrigatória de confidencialidade se aplica a todo contrato, e este não tem cláusula de sigilo: lendo o contrato inteiro, só a cláusula 8 menciona "violação de confidencialidade", sem que nenhuma obrigação de sigilo seja estabelecida. O manual exige sigilo para as duas partes por pelo menos cinco anos após o término.
- Redação sugerida: Incluir nova cláusula: "As partes manterão em sigilo as informações confidenciais recebidas uma da outra durante a vigência deste contrato e por cinco anos após o seu término."
