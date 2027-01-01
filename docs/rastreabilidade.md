# Rastreabilidade: requisito → teste

Gerado por `npm run rastreabilidade` a partir de `specs/001-revisao-de-contratos/spec.md` e dos nomes dos testes. Um teste cobre um requisito quando o nome dele começa citando o número, como `RF-010: ...`.

25 requisitos funcionais, 25 com teste, 106 testes ligados a requisitos.

Os testes em `integration/` precisam do Weaviate no ar (`npm run test:integracao`); os demais rodam sem rede (`npm test`).

| Requisito | O que exige | Testes | Arquivos |
| --- | --- | --- | --- |
| RF-001 | O sistema carrega o manual de arquivos Markdown. | 9 | api.test.ts, manual.test.ts |
| RF-002 | O sistema indexa cada diretriz em um banco vetorial, com seu vetor e seus metadados. | 3 | api.test.ts, integration/weaviate.test.ts |
| RF-003 | O sistema busca diretrizes combinando semelhança de significado e palavras-chave, com filtro opcional por área, e devolve código, título, texto e p... | 5 | api.test.ts, integration/weaviate.test.ts |
| RF-004 | O sistema aceita o contrato como texto colado ou como arquivo `.txt` ou `.md`. | 5 | api.test.ts, contracts.test.ts |
| RF-005 | O sistema divide o contrato em cláusulas, preservando o texto literal e a numeração original. | 9 | contracts.test.ts |
| RF-006 | O sistema aceita arquivos `.docx` e `.pdf` e extrai o texto. | 4 | api.test.ts, contracts.test.ts |
| RF-007 | Uma etapa de triagem atribui cada cláusula a nenhum, um ou mais especialistas. | 2 | pipeline.test.ts |
| RF-008 | Cada especialista recebe o contrato inteiro, com as cláusulas que lhe cabem marcadas, as diretrizes mais próximas de cada uma dessas cláusulas e as... | 2 | pipeline.test.ts |
| RF-009 | Um achado tem: cláusula, trecho literal do contrato, código da diretriz, tipo (desvio ou ausência), explicação e redação sugerida. | 2 | pipeline.test.ts, verify.test.ts |
| RF-010 | O sistema confere cada achado por código. | 15 | pipeline.test.ts, verify.test.ts |
| RF-011 | A severidade de um achado é a da diretriz citada. | 5 | architecture.test.ts, pipeline.test.ts, verify.test.ts |
| RF-012 | O sistema consolida os achados: elimina duplicados (mesma cláusula e mesma diretriz), ordena por severidade e produz um resumo que só menciona acha... | 7 | pipeline.test.ts, verify.test.ts |
| RF-013 | A falha de um especialista não interrompe a revisão. | 7 | api.test.ts, pipeline.test.ts, report.test.ts |
| RF-014 | A revisão registra a parte que o escritório representa (contratante ou contratada), e os especialistas recebem essa informação. | 2 | api.test.ts, pipeline.test.ts |
| RF-025 | O texto do contrato é tratado como dado. | 1 | pipeline.test.ts |
| RF-015 | Cada achado tem uma decisão: pendente, aceito ou rejeitado, com nota opcional. | 1 | api.test.ts |
| RF-016 | O sistema exporta a revisão em Markdown, com os achados aceitos e os pendentes em seções separadas, sem os rejeitados, e com o aviso de que o docum... | 8 | api.test.ts, report.test.ts |
| RF-017 | O sistema publica o andamento da revisão em tempo real: início e fim de cada etapa e de cada especialista. | 2 | api.test.ts, pipeline.test.ts |
| RF-018 | O sistema guarda, por revisão, o rastro de cada chamada de modelo e de ferramenta: quem chamou, duração, tokens, custo estimado e, nas buscas, a co... | 2 | api.test.ts, pipeline.test.ts |
| RF-019 | O sistema responde perguntas sobre o manual. | 4 | api.test.ts, ask.test.ts |
| RF-020 | Uma resposta só é exibida se citar ao menos uma diretriz e se todas as citadas tiverem sido recuperadas naquela consulta. | 5 | api.test.ts, ask.test.ts |
| RF-021 | Cada especialista é definido em um arquivo, com identificador, nome, área, descrição do que cobre e instruções. | 8 | api.test.ts, pipeline.test.ts, specialists.test.ts |
| RF-022 | O sistema expõe métricas: requisições, revisões por resultado, chamadas e tokens por agente, buscas, achados aceitos e descartados pela conferência. | 1 | api.test.ts |
| RF-023 | O sistema escreve logs estruturados com o identificador da requisição e da revisão, sem texto de contrato. | 2 | api.test.ts, architecture.test.ts |
| RF-024 | O sistema informa se está no ar e se está pronto (banco vetorial acessível e manual indexado). | 1 | api.test.ts |

## Testes por requisito

### RF-001

- `tests/api.test.ts`: RF-001, RF-002: indexa o manual e devolve a contagem; manual inválido é recusado com a lista de problemas
- `tests/manual.test.ts`: RF-001: lê o cabeçalho do arquivo e cada diretriz com código, título, severidade e obrigatoriedade
- `tests/manual.test.ts`: RF-001: arquivo sem cabeçalho ou com campo faltando é recusado, dizendo qual
- `tests/manual.test.ts`: RF-001: diretriz sem código, sem severidade ou com severidade inválida é recusada, dizendo o arquivo e a diretriz
- `tests/manual.test.ts`: RF-001: texto curto demais e arquivo sem diretriz são recusados
- `tests/manual.test.ts`: RF-001: código repetido e prefixo usado por duas áreas são recusados
- `tests/manual.test.ts`: RF-001: título de diretriz sem espaço depois de "##" é erro, em vez de sumir dentro da diretriz anterior
- `tests/manual.test.ts`: RF-001: todos os problemas aparecem de uma vez, não só o primeiro
- `tests/manual.test.ts`: RF-001: o manual de exemplo do repositório é válido

### RF-002

- `tests/api.test.ts`: RF-001, RF-002: indexa o manual e devolve a contagem; manual inválido é recusado com a lista de problemas
- `tests/integration/weaviate.test.ts`: RF-002: indexa todas as diretrizes do manual, com a contagem por área
- `tests/integration/weaviate.test.ts`: RF-002: indexar de novo substitui a diretriz alterada e remove a que saiu do manual

### RF-003

- `tests/api.test.ts`: RF-003: busca diretrizes, com filtro por área
- `tests/integration/weaviate.test.ts`: RF-003: a busca traz a diretriz certa para cláusulas reais, entre as três primeiras
- `tests/integration/weaviate.test.ts`: RF-003: devolve código, título, texto, severidade e pontuação, e respeita o filtro de área
- `tests/integration/weaviate.test.ts`: RF-003: a busca é híbrida: acha por significado sem palavra em comum e por palavra-chave exata
- `tests/integration/weaviate.test.ts`: RF-003: acha uma diretriz pelo código, e consulta vazia não devolve nada

### RF-004

- `tests/api.test.ts`: RF-004, RF-014: cria a revisão a partir do texto, responde na hora e guarda a parte representada
- `tests/api.test.ts`: RF-004: recusa contrato vazio, grande demais ou sem a parte, com mensagem clara e sem criar revisão
- `tests/contracts.test.ts`: RF-004: aceita texto colado e arquivos .txt e .md
- `tests/contracts.test.ts`: RF-004: arquivo de texto fora de UTF-8 (Windows-1252) é lido sem corromper os acentos
- `tests/contracts.test.ts`: RF-004: recusa contrato vazio, contrato grande demais e formato desconhecido, com mensagem clara

### RF-005

- `tests/contracts.test.ts`: RF-005: contrato com títulos numerados ("1. OBJETO") vira uma cláusula por número, com os subitens dentro
- `tests/contracts.test.ts`: RF-005: contrato com "CLÁUSULA PRIMEIRA" converte o ordinal em número e guarda o título original
- `tests/contracts.test.ts`: RF-005: o texto das cláusulas é o do contrato, sem perder nem alterar nada
- `tests/contracts.test.ts`: RF-005: aceita as variações de numeração que aparecem em minutas
- `tests/contracts.test.ts`: RF-005: lista numerada dentro de uma cláusula e números soltos não viram cláusulas
- `tests/contracts.test.ts`: RF-005: um salto na numeração (cláusula retirada na negociação) não engole as cláusulas seguintes
- `tests/contracts.test.ts`: RF-005: uma frase que começa por "Cláusula 8 deste contrato" é texto, não o início de uma cláusula
- `tests/contracts.test.ts`: RF-005: contrato sem cláusulas numeradas é dividido por parágrafos
- `tests/contracts.test.ts`: RF-005: a referência a uma cláusula é reconhecida como o especialista a escreve

### RF-006

- `tests/api.test.ts`: RF-006: aceita o contrato como arquivo .docx enviado por formulário
- `tests/contracts.test.ts`: RF-006: extrai o texto de um .docx
- `tests/contracts.test.ts`: RF-006: extrai o texto de um .pdf
- `tests/contracts.test.ts`: RF-006: arquivo sem texto extraível, como um PDF digitalizado, é recusado com mensagem clara

### RF-007

- `tests/pipeline.test.ts`: RF-007: a triagem distribui as cláusulas, e a cláusula que ela esquece vai a todos
- `tests/pipeline.test.ts`: RF-007: se a triagem falha ou devolve saída inútil, todas as cláusulas vão a todos os especialistas

### RF-008

- `tests/pipeline.test.ts`: RF-008: cada especialista recebe o contrato inteiro, as cláusulas atribuídas e as diretrizes próximas e obrigatórias
- `tests/pipeline.test.ts`: RF-008: especialista sem cláusula atribuída ainda verifica as diretrizes obrigatórias da área

### RF-009

- `tests/pipeline.test.ts`: RF-009, RF-010: o achado registrado pelo especialista chega ao resultado com cláusula, trecho, diretriz, explicação e sugestão
- `tests/verify.test.ts`: RF-009: achado sem explicação ou sem redação sugerida é reprovado

### RF-010

- `tests/pipeline.test.ts`: RF-009, RF-010: o achado registrado pelo especialista chega ao resultado com cláusula, trecho, diretriz, explicação e sugestão
- `tests/pipeline.test.ts`: RF-010: achado com trecho que não está no contrato é reprovado, o especialista é avisado e pode registrar de novo
- `tests/pipeline.test.ts`: RF-010: achado que nunca é corrigido não aparece no resultado
- `tests/pipeline.test.ts`: RF-010: diretriz só pode ser citada depois de entregue; uma busca do especialista a entrega
- `tests/pipeline.test.ts`: RF-010: a busca do especialista é restrita à área dele
- `tests/pipeline.test.ts`: RF-010: ausência de cláusula obrigatória é aceita; de diretriz não obrigatória, não
- `tests/verify.test.ts`: RF-010: aceita o desvio cujo trecho está na cláusula e cuja diretriz foi entregue
- `tests/verify.test.ts`: RF-010: ignora diferenças de espaços, quebras de linha e tipo de aspas, mas não de palavras
- `tests/verify.test.ts`: RF-010: aceita trecho com partes omitidas por [...], desde que cada parte exista, na ordem
- `tests/verify.test.ts`: RF-010: reprova trecho que está em outra cláusula, dizendo qual
- `tests/verify.test.ts`: RF-010: reprova cláusula inexistente, trecho curto e diretriz que não foi entregue
- `tests/verify.test.ts`: RF-010: o trecho precisa casar em palavras inteiras: um pedaço de palavra pode inverter o sentido
- `tests/verify.test.ts`: RF-010: uma omissão não pode esconder uma negação nem montar um trecho com palavras soltas
- `tests/verify.test.ts`: RF-010: a explicação e a sugestão só podem citar diretrizes entregues
- `tests/verify.test.ts`: RF-010: ausência só vale para diretriz entregue e marcada como obrigatória

### RF-011

- `tests/architecture.test.ts`: RF-011: nenhuma ferramenta nem esquema de saída do modelo tem campo de severidade
- `tests/pipeline.test.ts`: RF-011: a severidade do achado é a da diretriz no manual
- `tests/pipeline.test.ts`: RF-011: a severidade, o texto e a obrigatoriedade vêm do manual carregado, mesmo que o índice esteja desatualizado
- `tests/verify.test.ts`: RF-011: a severidade e o texto vêm da diretriz do manual, e todo achado nasce pendente
- `tests/verify.test.ts`: RF-011: o achado proposto não tem campo de severidade para o modelo preencher

### RF-012

- `tests/pipeline.test.ts`: RF-012: o mesmo achado registrado duas vezes aparece uma vez
- `tests/pipeline.test.ts`: RF-012: o resumo do modelo é usado quando só cita achados conferidos
- `tests/pipeline.test.ts`: RF-012: resumo que cita diretriz sem achado, ou que falha, é trocado pelo resumo montado por código
- `tests/pipeline.test.ts`: RF-012: sem achados, o resumo vem do código e o modelo não é chamado para isso
- `tests/pipeline.test.ts`: RF-012, RF-013: o resumo de uma revisão parcial avisa quais áreas não foram verificadas
- `tests/verify.test.ts`: RF-012: elimina duplicados (mesma cláusula e mesma diretriz) e ordena por severidade e posição
- `tests/verify.test.ts`: RF-012: o resumo de reserva traz só contagens, e um resumo só vale se citar diretrizes de achados conferidos

### RF-013

- `tests/api.test.ts`: RF-013: revisão com um especialista que falha termina parcial e diz qual falhou
- `tests/pipeline.test.ts`: RF-013: a falha de um especialista não interrompe os demais; a revisão sai parcial e diz quem falhou
- `tests/pipeline.test.ts`: RF-013: busca no manual fora do ar faz o especialista falhar, em vez de devolver "nada encontrado"
- `tests/pipeline.test.ts`: RF-013: se todos os especialistas falham, a revisão falha, e o resumo diz isso em vez de "nenhum ponto de atenção"
- `tests/pipeline.test.ts`: RF-012, RF-013: o resumo de uma revisão parcial avisa quais áreas não foram verificadas
- `tests/pipeline.test.ts`: RF-013: o especialista que falha no meio não perde o que já registrou e foi conferido
- `tests/report.test.ts`: RF-013, RF-016: revisão parcial diz no relatório qual especialista falhou

### RF-014

- `tests/api.test.ts`: RF-004, RF-014: cria a revisão a partir do texto, responde na hora e guarda a parte representada
- `tests/pipeline.test.ts`: RF-014: os especialistas recebem a parte que o escritório representa

### RF-025

- `tests/pipeline.test.ts`: RF-025: o contrato vai delimitado e declarado como dado, e não consegue fechar a própria delimitação

### RF-015

- `tests/api.test.ts`: RF-015: a decisão sobre um achado é gravada, pode ser alterada e continua lá ao reabrir

### RF-016

- `tests/api.test.ts`: RF-016: exporta o relatório em Markdown, sem o achado rejeitado
- `tests/api.test.ts`: RF-016: relatório de revisão que ainda roda é recusado; revisão inexistente devolve 404
- `tests/report.test.ts`: RF-016: traz os achados aceitos e os pendentes em seções separadas, e não traz os rejeitados
- `tests/report.test.ts`: RF-016: cada achado traz cláusula, trecho, diretriz, análise, redação sugerida e a nota do advogado
- `tests/report.test.ts`: RF-016: traz o aviso de que não substitui a revisão de um advogado, a parte e a data
- `tests/report.test.ts`: RF-016: com achado rejeitado, o resumo é refeito só com o que ficou no relatório
- `tests/report.test.ts`: RF-016: texto do modelo com quebras de linha não consegue forjar um título nem um achado no relatório
- `tests/report.test.ts`: RF-013, RF-016: revisão parcial diz no relatório qual especialista falhou

### RF-017

- `tests/api.test.ts`: RF-017: o andamento é publicado em tempo real, do início da triagem ao estado final
- `tests/pipeline.test.ts`: RF-017: o andamento é publicado no início e no fim de cada etapa e de cada especialista

### RF-018

- `tests/api.test.ts`: RF-018: o rastro da revisão fica guardado e pode ser consultado depois
- `tests/pipeline.test.ts`: RF-018: o rastro guarda cada chamada de modelo com tokens e custo, e cada busca com a consulta e os códigos devolvidos

### RF-019

- `tests/api.test.ts`: RF-019, RF-020: responde à consulta com as diretrizes citadas e guarda o histórico
- `tests/ask.test.ts`: RF-019: a pergunta vai ao especialista escolhido, que busca na própria área e responde citando as diretrizes
- `tests/ask.test.ts`: RF-019: se o especialista escolhido não sustenta a resposta, o generalista tenta em todas as áreas
- `tests/ask.test.ts`: RF-019: se o roteador falha ou escolhe "geral", responde o generalista

### RF-020

- `tests/api.test.ts`: RF-019, RF-020: responde à consulta com as diretrizes citadas e guarda o histórico
- `tests/ask.test.ts`: RF-020: resposta que cita diretriz não entregue nesta consulta não é exibida
- `tests/ask.test.ts`: RF-020: resposta sem nenhuma citação, ou sem busca, vira a frase fixa
- `tests/ask.test.ts`: RF-020: a pergunta que o manual não responde recebe a frase fixa
- `tests/ask.test.ts`: RF-020: a conferência das citações é uma função pura

### RF-021

- `tests/api.test.ts`: RF-021: lista os especialistas carregados dos arquivos, sem expor as instruções
- `tests/pipeline.test.ts`: RF-021: um especialista novo, definido só em arquivo, entra na revisão sem mudança no pipeline
- `tests/specialists.test.ts`: RF-021: lê identificador, nome, área, descrição e instruções de cada arquivo
- `tests/specialists.test.ts`: RF-021: arquivo sem cabeçalho, sem campo ou com instruções curtas é recusado, dizendo qual
- `tests/specialists.test.ts`: RF-021: identificador inválido, repetido ou diferente do nome do arquivo é recusado
- `tests/specialists.test.ts`: RF-021: um especialista novo é só um arquivo a mais
- `tests/specialists.test.ts`: RF-021: os especialistas do repositório são válidos e cobrem exatamente as áreas do manual
- `tests/specialists.test.ts`: RF-021: área do manual sem especialista e especialista sem diretriz são apontados

### RF-022

- `tests/api.test.ts`: RF-022: expõe métricas de requisições, revisões, chamadas e tokens por agente, buscas e achados conferidos

### RF-023

- `tests/api.test.ts`: RF-023: os logs são estruturados, levam o identificador da requisição e da revisão, e nunca o texto do contrato
- `tests/architecture.test.ts`: RF-023: nenhum log do serviço recebe texto de contrato, trecho ou nota

### RF-024

- `tests/api.test.ts`: RF-024: informa se está no ar e se está pronto, com o motivo quando não está
