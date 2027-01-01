# Histórico de uso de IA

Como a inteligência artificial foi usada para construir o Crivo, etapa por etapa, com o que
deu errado. Este documento é um registro, não um resumo favorável: os erros da IA estão na
seção 6, e o que ela não fez, na seção 8.

## 1. Quem fez o quê

O projeto foi construído em uma sessão do **Claude Code** (modelo Claude Fable 5.2), entre
31/12/2026 e 01/01/2027, conduzida por Felipe Morandini.

**Felipe decidiu:**

- o produto: um revisor de contratos para escritórios de advocacia, o mercado em que ele atua.
  A IA ofereceu quatro opções (revisor de contratos, orçamentista de projetos, assistente de
  engenharia, central de suporte) e recomendou a primeira;
- commits locais a cada etapa, para o histórico do git mostrar a ordem real do trabalho;
- o modelo dos agentes, Claude Haiku 5.5, por uma regra que vale para todos os projetos do
  curso: usar o modelo mais barato que resolve e não gastar créditos sem necessidade;
- a publicação do repositório.

**A IA escreveu** a especificação, o plano, o código, os testes, os dados de exemplo (manual e
contratos) e esta documentação, e executou os testes e as avaliações.

O que Felipe escreveu, ao todo, foi o enunciado do projeto, a frase "esse é mais completo,
então pode levar seu tempo" e as duas escolhas acima. Ele não revisou o código linha a linha
durante a sessão. O roteiro para fazer isso está em [guia-de-estudo.md](guia-de-estudo.md).

## 2. As ferramentas de IA usadas

| Ferramenta | Para quê |
| --- | --- |
| Claude Code, sessão principal | Especificar, planejar, programar, testar, avaliar e documentar |
| Subagente de documentação do Claude Code | Confirmar o formato atual de comandos, skills e agentes antes de escrevê-los |
| Context7 (documentação de bibliotecas) | API atual do LangChain.js: `createAgent`, saída estruturada, `WeaviateStore` |
| Leitura das definições de tipo instaladas | Confirmar o que a documentação não dizia: busca híbrida, opções de raciocínio e de esforço, contagem de tokens de cache |
| Três subagentes de revisão, definidos no projeto | Ler o código pronto contra a especificação, auditar os prompts e procurar refatorações |
| Navegador embutido | Conferir a interface com o servidor real |
| Claude Haiku 5.5, pela API | É o modelo dos agentes do produto; também roda as avaliações |

## 3. Linha do tempo

Cada linha é um commit. A ordem é a do trabalho.

| # | Commit | Etapa | O que a IA fez | Como foi conferido |
| --- | --- | --- | --- | --- |
| 1 | `e8ca3c3` | Especificação | Constituição com 10 princípios; especificação com 7 histórias, 24 requisitos e 5 critérios de sucesso, sem citar tecnologia | Leitura contra a constituição |
| 2 | `6f4df87` | Plano | Três testes descartáveis com as bibliotecas reais; plano técnico; lista de tarefas. A pesquisa mudou dois requisitos | Os três testes rodaram de verdade (Weaviate, vetores locais, agente com Haiku 5.5) |
| 3 | `d166b0e` | Ferramentas de IA | 5 comandos, 3 skills, 3 agentes e o `CLAUDE.md`. Escrever o auditor de prompts expôs um requisito que faltava (RF-025) | Formato conferido com a documentação do Claude Code |
| 4 | `723954f` | Manual | Leitor e validador, manual fictício com 29 diretrizes, vetores locais, índice no Weaviate, especialistas | 13 testes de unidade e 5 de integração com o Weaviate real |
| 5 | `09836ca` | Contrato | Divisão em cláusulas, entrada por texto e arquivo, 4 contratos de exemplo com 25 desvios plantados | 12 testes, escritos antes do código |
| 6 | `1552071` | Revisão | Conferência, agentes com LangChain.js, pipeline, consulta ao manual, rastro | 40 testes (conferência pura; pipeline e consulta com modelo roteirizado) e a primeira revisão real |
| 7 | `7724784` | API | SQLite, relatório, métricas, logs, rotas, servidor | 22 testes por injeção de requisição |
| 8 | `86180db` | Interface | Páginas de revisão, manual e consulta | No navegador, com o servidor real |
| 9 | `9b77afb` | Qualidade | Script de rastreabilidade, testes de arquitetura, comando de avaliação | O script acusou 25 de 25 requisitos com teste |
| 10 | `42c821b` | Refatoração | O que o agente `refatorador` apontou | 98 testes verdes antes e depois |
| 11 | `8943ca8` | Correções | O que os agentes `revisor-de-spec` e `auditor-de-prompts` apontaram | 16 testes novos, que falhavam antes |
| 12 | `1088cbc` | Avaliação | Segunda rodada com o modelo real | Leitura dos 28 achados, um a um |
| 13 | | Documentação | Este arquivo e os demais de `docs/` | Números conferidos contra os dados gerados |

## 4. Desenvolvimento guiado por especificação, na prática

A ordem foi especificação, plano, tarefas e código, e o git mostra isso. Mais útil do que a
ordem foi o que a especificação obrigou a fazer quando a realidade discordou dela: parar,
alterar o requisito e registrar por quê. O histórico no fim de
[spec.md](../specs/001-revisao-de-contratos/spec.md) tem oito linhas. As que mais pesaram:

| Quando | O que mudou | O que provocou |
| --- | --- | --- |
| Plano | RF-008: o especialista recebe o contrato inteiro e uma recuperação inicial feita por código | A pesquisa mostrou que o contrato cabe no contexto por fração de centavo; uma ferramenta para "consultar o contrato" seria mais uma coisa para o modelo esquecer de usar |
| Plano | RF-010: o achado é registrado por uma ferramenta que confere e responde | O modo padrão de saída estruturada do LangChain força a chamada de ferramenta, o que não combina com o raciocínio ligado do Haiku 5.5 |
| Ferramentas de IA | RF-025: o contrato é dado, não instrução | Ao escrever o que o auditor de prompts deveria procurar, ficou claro que o contrato vem da outra parte |
| Correções | RF-005, RF-010, RF-011, RF-012, RF-013 e RF-004 | A revisão independente, descrita na seção 5 |

Dois mecanismos impedem que a especificação vire papel:

- `npm run rastreabilidade` lê os requisitos e os nomes dos testes, e falha se um requisito
  não tiver teste que o cite. O resultado está em [rastreabilidade.md](rastreabilidade.md).
- Os testes de arquitetura leem o código e falham se um módulo depender de outro fora do que
  o plano permite, ou se aparecer um segundo caminho para um achado existir.

## 5. Comandos, skills e agentes

Os arquivos estão em [.claude/](../.claude/). O uso que cada um teve nesta sessão foi diferente,
e convém dizer qual.

### Agentes: executados, com resultado medido

Os três agentes foram executados depois que o sistema estava funcionando, cada um em um
subagente separado (modelo Sonnet), sem acesso de escrita e sem saber o que os outros achavam.

| Agente | Consumo | O que devolveu | O que foi feito |
| --- | --- | --- | --- |
| `revisor-de-spec` | 246 mil tokens, 107 s | 10 requisitos "parciais" e 11 problemas, vários reproduzidos por ele com um script | Os 11 tratados: 10 com código e teste, 1 corrigindo o plano. Duas observações ficaram como limite |
| `auditor-de-prompts` | 143 mil tokens, 61 s | 9 grupos de problemas nos prompts e nas ferramentas | Aplicados no todo ou em parte; a sugestão de um parâmetro novo na ferramenta não foi adotada |
| `refatorador` | 198 mil tokens, 59 s | 7 refatorações, 2 defeitos e 4 pontos que não valia mexer | As 7 tratadas (6 como refatoração, 1 como correção de comportamento); os 4 pontos deixados como estavam |

O que eles acharam e que os 98 testes da própria IA não tinham pegado:

- **Divisão em cláusulas.** Um contrato com a cláusula 3 retirada na negociação ("1, 2, 4, 5")
  perdia as cláusulas 4 e 5. Uma frase que começasse por "Cláusula 8 deste contrato" virava
  uma cláusula.
- **Conferência.** O trecho "limitada ao valor do dano" era aceito quando o contrato dizia
  "ilimitada". Com `[...]`, dava para pular um "não".
- **Resumo enganoso.** Se todos os especialistas falhassem, o resumo dizia "a revisão não
  encontrou pontos de atenção".
- **Índice desatualizado.** Depois de editar a severidade de uma diretriz e reiniciar sem
  reindexar, o achado saía com a severidade antiga.
- **Relatório.** Uma explicação com quebra de linha forjava um título no Markdown.
- **Prompts.** A mensagem de reprovação de uma ausência dizia "registre um desvio", e o modelo
  fazia exatamente isso, em uma cláusula qualquer. O segundo problema da mesma cláusula e da
  mesma diretriz era descartado como repetido, enquanto a instrução de um especialista mandava
  registrar os dois.

Esse foi o uso mais valioso de IA no projeto. Quem escreveu o código leu-o com as mesmas
suposições com que o escreveu; um leitor sem elas achou o que faltava.

### Comandos: o processo escrito, ainda não invocado

`/especificar`, `/planejar`, `/tarefas` e `/implementar` foram escritos depois da
especificação e do plano da funcionalidade 001 (o commit 3 vem depois do 2). Eles registram o
processo seguido, para a próxima funcionalidade. As regras do `/implementar` (teste antes nas
tarefas marcadas, requisito no nome do teste, um commit por fase, parar e alterar a
especificação quando ela estiver errada) foram seguidas nas fases 4 a 8, mas nenhum comando foi
invocado com a barra: a sessão inteira foi conduzida pelo próprio agente.

### Skills: escritas, não executadas como skills

`nova-diretriz`, `novo-especialista` e `avaliar-revisor` descrevem as três operações que o
produto prevê para quem o mantém. Nesta sessão:

- o diagnóstico em cadeia da `avaliar-revisor` (triagem, recuperação, especialista,
  conferência) é o que foi feito à mão na leitura da linha de base, e depois virou código em
  `src/evaluation/score.ts`;
- a correção da diretriz CT-01 seguiu o roteiro da `nova-diretriz` (editar, validar, indexar,
  buscar);
- a `novo-especialista` não foi executada. O que prova que um especialista novo entra sem
  mudar o pipeline é um teste (`RF-021`, em `pipeline.test.ts`).

## 6. O que a IA errou, e como foi percebido

| Onde | Erro | Como apareceu | Correção |
| --- | --- | --- | --- |
| Pesquisa | O teste de vetores baixou a versão completa do modelo (470 MB) e passou de cinco minutos | O comando estourou o tempo | Versão quantizada (144 MB) |
| Especificação | Três requisitos estavam errados ou faltando (RF-008, RF-010, RF-025) | Pesquisa do plano e escrita do auditor | Alterados, com registro |
| Testes do pipeline | Um teste supunha que uma diretriz não tinha sido entregue; a recuperação inicial já a tinha entregado | 1 de 22 falhou na primeira execução | O teste passou a controlar a recuperação |
| Primeira revisão real | O resumo dizia "10 pontos"; havia 11 | Leitura do resultado | As contagens passaram a ser do código |
| Primeira revisão real | Um especialista registrou um achado que ele mesmo descrevia como descartável | Leitura do resultado | Regra no método: decidir antes de registrar. Na linha de base o problema voltou de outra forma (linha seguinte) |
| Prompt | A mensagem de reprovação de ausência convidava a registrar um desvio | Auditoria e linha de base: no contrato de terceirização o modelo fez exatamente isso | Mensagem e método reescritos |
| Testes da API | Dois testes errados: o modelo roteirizado terminava antes da inscrição no andamento; contagem de chamadas errada | 2 de 87 falharam | Trava na busca para observar a revisão em curso; contagem corrigida |
| Arquitetura | `storage` importava `observability`, contra o plano. O teste de arquitetura foi escrito aceitando o desvio | Agente `refatorador` | Tipo movido para o domínio; teste apertado |
| Código | Os defeitos da seção 5 | Agente `revisor-de-spec` | 16 testes e as correções |
| Dados de exemplo | O manual se contradizia: CT-01 pedia teto para a contratada, e TR-04 punha o reembolso trabalhista fora do teto | Linha de base: achado de severidade alta no contrato de controle | CT-01 passou a remeter a TR-04 |
| Dados de exemplo | O contrato de controle, "conforme o manual", não excluía lucros cessantes | Linha de base: o achado estava certo | Contrato corrigido |
| Dados de exemplo | O gabarito punha o desvio de TR-04 na cláusula 7; a instrução do próprio especialista mandava citar a 8 | Linha de base: item marcado como não achado | Instrução corrigida; o gabarito aceita as duas |
| Teste | O arquivo de teste em Windows-1252 foi montado com o byte errado | O teste falhou por outro motivo que não o esperado | Byte corrigido |
| Commit | Um commit ficou com um teste vermelho: a avaliação passou a chamar a conferência, e o teste não previa | Execução dos testes | Corrigido no commit seguinte, e dito na mensagem |

## 7. Antes e depois da revisão independente

A avaliação foi rodada duas vezes com o modelo real: uma antes das correções dos commits 10 e
11, outra depois.

| | Linha de base | Depois |
| --- | --- | --- |
| Desvios plantados que viraram achado | 25 de 25 | 25 de 25 |
| Achados exibidos | 33 | 28 |
| Falsos positivos | 5 | 0 |
| Achados de severidade alta no contrato de controle | 2 | 0 |
| Registros reprovados pela conferência | 2 | 1 |
| Perguntas fora do manual com a frase fixa | 3 de 3 | 3 de 3 |
| Custo da rodada inteira | US$ 0,048 | US$ 0,053 |

As duas colunas usam o gabarito final. Com o gabarito original, a linha de base marcava 24 de
25 plantados e 24 de 33 pertinentes (73%). O relatório daquela rodada está em
[avaliacao-linha-de-base.md](avaliacao-linha-de-base.md).

Os cinco falsos positivos, lidos um a um:

| Achado | Causa | O que o corrigiu |
| --- | --- | --- |
| CT-09 na cláusula 1 (contrato sem acordo de nível de serviço) | Ausência reprovada que o modelo registrou de novo como desvio | Mensagem de reprovação e método |
| CT-01 na cláusula 8 (teto de 12 meses "abaixo de 12 meses") | A cláusula repetia a redação sugerida pela diretriz | Método: a cláusula que repete a redação sugerida está de acordo |
| CT-01 na cláusula 7 (reembolso trabalhista) | O mesmo problema apontado por duas áreas, com a diretriz errada | Método e instrução do especialista |
| CT-01 na cláusula 6 do controle | Contradição do manual | Dado corrigido |
| CT-01 na cláusula 7 do controle | Lacuna do contrato de controle; o achado estava certo | Dado corrigido |

**Ressalvas.** É uma rodada de cada configuração, e um modelo varia entre execuções. O
gabarito foi escrito pela mesma IA que construiu o sistema e ajustado depois de ler a linha de
base. Dois dos cinco falsos positivos sumiram porque os dados foram corrigidos, não o sistema.
O número que não depende de nada disso é o de achados sem fonte conferida: zero, por
construção.

## 8. O que a IA não fez, ou fez pela metade

- **Uma sugestão da auditoria não foi adotada:** exigir, em cada registro, a cópia literal da
  frase da diretriz contrariada, conferida por código. Obrigaria o modelo a confrontar os dois
  textos, ao custo de mais reprovações. Fica como próximo passo se os falsos positivos voltarem.
- **Dois pontos do revisor ficaram como limite:** o parágrafo de prioridades do resumo é texto
  livre do modelo (o código só confere os códigos que ele cita), e a numeração automática de
  um `.docx` do Word não foi testada.
- **A interface não tem teste automatizado.** Foi conferida no navegador, em cinco telas.
- **O LangSmith não foi testado.** Não havia conta.
- **A avaliação não foi repetida** para medir a variação entre execuções.
- **O manual e os contratos são fictícios**, escritos pela IA. Nenhum advogado os leu.

## 9. Custo

| Item | Custo |
| --- | --- |
| API do modelo dos agentes: testes de pesquisa, revisões de teste e duas avaliações | cerca de US$ 0,13 |
| Uma revisão de contrato (medido) | US$ 0,009 a US$ 0,014 |
| Uma consulta ao manual (medido) | cerca de US$ 0,001 |
| Subagentes de revisão e de documentação | cerca de 650 mil tokens, no plano do Claude Code, fora da API |

O cache de prompt responde por boa parte da economia: o contrato é relido a cada volta do laço
de um agente, e da segunda volta em diante custa um décimo.

## 10. O que esta experiência ensina sobre usar IA para programar

- **A especificação serve para a IA se corrigir.** Ela é o que permite dizer "o código está
  errado", em vez de "o código faz o que faz". Os requisitos numerados deram ao revisor
  independente algo objetivo contra o que ler.
- **Quem escreveu não deve ser o único a revisar**, nem quando quem escreveu é uma IA. A
  revisão por agentes sem o contexto da escrita achou defeitos reais em código com 98 testes
  verdes.
- **Ler as respostas vale mais que a tabela.** O resumo que contava errado, o achado
  descartável e a contradição do manual apareceram na leitura, não em um número.
- **O que importa fica em código.** O modelo propõe; a função confere. Nas duas avaliações a
  conferência barrou três registros, e nenhum achado sem fonte chegou ao resultado.
