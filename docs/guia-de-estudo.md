# Guia de estudo do código

O código deste projeto foi escrito por uma IA. Este guia é para quem precisa entendê-lo a
ponto de explicá-lo, mudá-lo e defender as decisões: por onde ler, em que ordem, e o que
conseguir responder no fim de cada parte.

Reserve cerca de duas horas. Leia com o projeto rodando (`npm run dev`) e os testes à mão
(`npm test`).

## Antes do código: 15 minutos

1. [specs/constituicao.md](../specs/constituicao.md). São dez princípios; os três primeiros e o
   quarto explicam quase todas as decisões do código.
2. [specs/001-revisao-de-contratos/spec.md](../specs/001-revisao-de-contratos/spec.md): só as
   histórias de usuário e a tabela "Decisões sobre pontos em aberto".
3. Rode uma revisão com `exemplos/saas.txt` pela interface e abra o rastro no fim da página.

Você deve conseguir responder:

- Por que a severidade não é decidida pelo modelo?
- O que acontece com um achado cujo trecho não está no contrato?
- Por que a triagem que falha manda tudo a todos, em vez de interromper a revisão?

## Parte 1 · O coração: a conferência (20 minutos)

Leia, nesta ordem:

1. [src/domain/types.ts](../src/domain/types.ts): `Guideline`, `Clause`, `ProposedFinding` e
   `Finding`. Repare que `ProposedFinding` não tem severidade, e `Finding` tem.
2. [src/review/verify.ts](../src/review/verify.ts), inteiro. É o arquivo mais importante do projeto.
3. [tests/verify.test.ts](../tests/verify.test.ts): cada teste é um caso que a função precisa
   tratar.
4. [src/review/ledger.ts](../src/review/ledger.ts): 40 linhas que ligam a conferência ao agente.

Perguntas:

- Por que `canonical()` normaliza espaços e aspas, mas não corrige palavras?
- O que `indexOfWhole` impede? Dê um exemplo em que, sem ela, o sentido se inverte.
- Por que uma omissão com `[...]` precisa pular ao menos 20 caracteres?
- `verifyFinding` é uma função pura. O que isso facilita?
- Onde, no código inteiro, um achado entra na lista de aceitos? Como um teste garante que é só ali?

**Experimente.** Em `verify.ts`, troque `indexOfWhole(text, candidate, from)` por
`text.indexOf(candidate, from)` e rode `npm test`. Veja qual teste falha e leia a mensagem.
Desfaça.

## Parte 2 · Os agentes (30 minutos)

1. [src/agents/method.ts](../src/agents/method.ts): o prompt comum dos especialistas. Leia como
   se fosse você a receber essas instruções.
2. [especialistas/contratual.md](../especialistas/contratual.md): o que muda de um especialista
   para outro.
3. [src/agents/tools.ts](../src/agents/tools.ts): as duas ferramentas. Repare na interface
   `EvidenceLedger`: a ferramenta não sabe conferir, só entrega a quem sabe.
4. [src/agents/specialist-agent.ts](../src/agents/specialist-agent.ts): `retrieveInitial`,
   `buildReviewRequest` e `runSpecialistAgent`. É aqui que o `createAgent` do LangChain aparece.
5. [src/agents/triage.ts](../src/agents/triage.ts): uma chamada com saída estruturada e três
   formas de cair para "tudo a todos".

Perguntas:

- O que é um agente, neste código? Qual é o laço, e quem o executa?
- Por que o achado é registrado por uma ferramenta, e não devolvido em um JSON no fim?
- O que é a "recuperação inicial", e por que ela existe se o agente já tem uma ferramenta de busca?
- Por que o contrato vai entre as marcas `<contrato>`? O que `renderContract` faz com um
  contrato que contenha `</contrato>`?
- Para que serve o `cache_control` na mensagem de abertura? Quanto ele economiza, e por quê?
- Por que a triagem usa `method: 'jsonSchema'`?

**Experimente.** Abra o rastro de uma revisão e conte, para um especialista, quantas chamadas
de modelo houve e quantas buscas ele fez por conta própria. Compare com a recuperação inicial.

## Parte 3 · RAG e busca vetorial (20 minutos)

1. [manual/dados.md](../manual/dados.md): o formato de uma diretriz.
2. [src/manual/parser.ts](../src/manual/parser.ts): `parseManualFile` e `buildManual`.
3. [src/knowledge/embeddings.ts](../src/knowledge/embeddings.ts): os prefixos `query:` e
   `passage:`.
4. [src/knowledge/weaviate-index.ts](../src/knowledge/weaviate-index.ts): `ensureCollection`,
   `index` e `search`.
5. [src/knowledge/search.ts](../src/knowledge/search.ts): `anchoredToManual`.

Perguntas:

- O que é um vetor (embedding), e por que "teto de indenização" acha a diretriz de "limitação
  de responsabilidade"?
- O que é busca híbrida? O que a parte de palavra-chave acha que a vetorial não acha? (Rode
  `npm run manual:buscar -- "CT-02"` e `npm run manual:buscar -- "LGPD"`.)
- Por que o identificador de cada objeto no Weaviate é derivado do código da diretriz?
- Por que os vetores são calculados na máquina, e não por um serviço?
- Se o índice estiver desatualizado, de onde vem o texto que o especialista lê? Por quê?
- O que o Weaviate faz aqui que um `Array.filter` não faria com 29 diretrizes? E com 29 mil?

**Experimente.** Edite o título de uma diretriz em `manual/`, rode `npm run manual:validar`,
`npm run manual:indexar` e uma busca. Desfaça com `git checkout manual/`.

## Parte 4 · O pipeline (20 minutos)

1. [src/review/pipeline.ts](../src/review/pipeline.ts): `reviewContract`, de cima a baixo.
2. [src/review/consolidate.ts](../src/review/consolidate.ts).
3. [tests/helpers.ts](../tests/helpers.ts): `ScriptedChatModel` e `MemorySearch`.
4. [tests/pipeline.test.ts](../tests/pipeline.test.ts): leia três testes, os de RF-010,
   RF-013 e RF-021.

Perguntas:

- Em que ordem as etapas rodam? Quais são código e quais são modelo?
- O que acontece se um especialista falha? E se todos falham? O que o resumo diz em cada caso?
- De onde vêm as contagens do resumo, e por que não do modelo?
- Como os testes rodam o pipeline sem rede? O `ScriptedChatModel` substitui o quê, exatamente?
  O laço de ferramentas que roda no teste é real ou simulado?
- O que o teste de RF-021 prova?

## Parte 5 · API, persistência e observabilidade (20 minutos)

1. [src/api/review-service.ts](../src/api/review-service.ts): `start`, `run` e `subscribe`.
2. [src/api/app.ts](../src/api/app.ts): as rotas de revisão e o tratador de erros.
3. [src/storage/store.ts](../src/storage/store.ts): o esquema, no começo do arquivo.
4. [src/observability/trace.ts](../src/observability/trace.ts): `LangChainTracer` e `costOf`.
5. [src/observability/metrics.ts](../src/observability/metrics.ts).

Perguntas:

- Por que `POST /api/revisoes` responde 202, e não 200?
- Como a página sabe do andamento? O que acontece com quem abre a página depois que a revisão
  terminou?
- Por que o texto da diretriz é copiado para o achado, se ele já está no manual?
- Como o custo de uma chamada é calculado? O que muda com o cache?
- Por que `awaitHandlers = true` no callback de rastro?
- O que um log de revisão contém, e o que ele nunca contém? Qual teste garante isso?

## Parte 6 · O processo (15 minutos)

1. `git log --reverse --format='%h %s'` e depois `git show --stat` em três commits: a
   especificação, a refatoração e as correções.
2. [docs/historico-ia.md](historico-ia.md), seções 5 a 7.
3. [tests/architecture.test.ts](../tests/architecture.test.ts).
4. [.claude/agents/revisor-de-spec.md](../.claude/agents/revisor-de-spec.md).

Perguntas:

- O que foi escrito antes do código? Como você provaria isso a alguém?
- Dê dois exemplos de requisito que mudou depois de escrito, e o que provocou a mudança.
- O que os agentes de revisão acharam que os testes não tinham pegado? Por que um leitor sem
  o contexto de quem escreveu acha coisas diferentes?
- Qual foi o resultado da avaliação antes e depois das correções? Que parte da melhora veio do
  sistema e que parte veio de corrigir os dados de exemplo?
- O que a avaliação mede, e o que ela não garante?

## Para mudar o código com segurança

| Quero | Onde | O que rodar |
| --- | --- | --- |
| Mudar uma posição do escritório | `manual/*.md` | `npm run manual:validar`, `npm run manual:indexar` |
| Acrescentar uma área | `especialistas/` e `manual/`, pela skill `novo-especialista` | `npm test`, `npm run manual:validar` |
| Mudar o que os especialistas fazem | `src/agents/method.ts` | `npm test` e `npm run avaliar -- --contrato <id>` |
| Mudar uma regra da conferência | Comece pelo teste, em `tests/verify.test.ts` | `npm test` |
| Acrescentar um requisito | `specs/.../spec.md` primeiro, com uma linha no histórico dela | `npm run rastreabilidade` |
| Trocar de modelo | `CRIVO_MODEL` no `.env` | `npm run avaliar` |

## Perguntas que um avaliador pode fazer

1. *Onde está o RAG?* A recuperação inicial e a ferramenta `buscar_no_manual` trazem diretrizes
   do Weaviate por busca híbrida; o agente só pode citar o que recebeu.
2. *Como você sabe que o modelo não inventou uma cláusula?* O trecho citado é procurado no
   contrato por código. Se não está lá, o achado não existe.
3. *E se o modelo inventar uma regra do escritório?* A diretriz citada precisa ter sido
   entregue àquele agente naquela revisão.
4. *O que é "agente especialista", aqui?* Um agente do LangChain com um prompt de área, uma
   busca restrita à área e uma ferramenta de registro. A definição é um arquivo Markdown.
5. *O que os testes não cobrem?* O julgamento do modelo e a interface. O primeiro é medido na
   avaliação; a segunda foi conferida no navegador.
6. *Qual foi o maior erro da IA neste projeto?* Ler o próprio código com as suposições com que
   o escreveu. Os defeitos mais sérios foram achados por agentes de revisão independentes, não
   pelos 98 testes que ela mesma tinha escrito.
