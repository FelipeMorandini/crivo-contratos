# Refatoração aplicada

A refatoração foi feita em um commit próprio (`42c821b`), depois de todas as fases estarem
funcionando e testadas, e antes das correções de defeito. Os 98 testes que existiam passavam
antes e continuaram passando depois: nenhuma mudança de comportamento entrou nesse commit.

As oportunidades vieram do agente `refatorador`
([.claude/agents/refatorador.md](../.claude/agents/refatorador.md)), que leu o código sem poder
alterá-lo e devolveu uma lista em ordem de valor, com o teste que protegia cada mudança. Ele
recebeu também seis suspeitas de quem escreveu o código; confirmou três e descartou três.

## O que mudou

### 1. Uma fronteira de módulo estava furada

O plano dizia que `storage` só podia importar `domain`. O código importava de `observability`:

```ts
// antes: src/storage/store.ts
import type { TraceEvent, TraceSink } from '../observability/trace.js';
```

O evento de rastro é produzido por `observability`, gravado por `storage` e lido por
`evaluation`. Ele é um tipo do domínio, e foi para `src/domain/trace.ts`:

```ts
// depois: src/storage/store.ts
import type { TraceEvent, TraceSink } from '../domain/trace.js';
```

O teste de arquitetura, que tinha sido escrito aceitando o desvio, passou a exigir
`storage: ['domain']`.

### 2. Um contrato implícito por strings

O pipeline gravava um evento chamado `'achados conferidos'`. As métricas procuravam esse mesmo
texto para contar achados aceitos e reprovados, e a avaliação procurava `'achado reprovado'`
para diagnosticar. Renomear um deles zeraria uma métrica sem erro de compilação.

```ts
// antes: em três arquivos
deps.sink.record(event({ kind: 'conferencia', agent: specialist.id, name: 'achados conferidos', ... }));
} else if (item.kind === 'conferencia' && item.name === 'achados conferidos') {
const rejection = own.find((row) => row.name === 'achado reprovado' && ...);
```

```ts
// depois: src/domain/trace.ts, usado pelos três
export const TOOL = { search: 'buscar_no_manual', register: 'registrar_achado' } as const;
export const TRACE = {
  initialRetrieval: 'recuperação inicial',
  rejectedFinding: 'achado reprovado',
  checkedFindings: 'achados conferidos',
  specialistFailed: 'especialista falhou',
} as const;
```

De quebra, o rastro tratava como registro de achado qualquer ferramenta que não fosse a busca.
Agora ele confere o nome.

### 3. Uma regra de segurança copiada em dois lugares

"Se a busca no manual falhou, a execução falha" estava escrita no agente especialista e no
agente de consultas, cada um com sua variável de estado. Esquecer a checagem em um terceiro
agente cairia no lado inseguro: o agente diria "nada encontrado".

```ts
// antes: em specialist-agent.ts e em answer-agent.ts
const state: SearchToolState = {};
const agent = createAgent({ ..., tools: [createSearchTool(run.search, run.ledger, { area, state }), ...] });
const result = await agent.invoke(...);
if (state.failure) throw new Error(`busca no manual indisponível: ${state.failure.message}`);
```

```ts
// depois: a ferramenta carrega a própria checagem
const search = createSearchTool(run.search, run.ledger, { area });
const agent = createAgent({ ..., tools: [search.tool, ...] });
const result = await agent.invoke(...);
search.assertAvailable();
```

### 4. Menores

- `'geral'`, o nome do generalista das consultas, estava escrito em dois módulos. Virou uma
  constante exportada.
- O rastro contava como entregue qualquer código de diretriz que aparecesse no resultado de
  uma busca, inclusive um citado no meio do texto de outra diretriz. Agora conta só o código
  que abre cada bloco.
- Código morto removido: `isGuidelineCode`, a constante `CODE` e a interface `Contract`.
- Na interface, `reviewView` tinha cerca de 90 linhas. O painel do contrato e o do rastro
  foram extraídos em `contractPane` e `tracePanel`.

## O que ficou como estava, e por quê

O mesmo agente recomendou não mexer em quatro pontos, e a recomendação foi seguida:

| Ponto | Por que ficou |
| --- | --- |
| A consulta ao manual dentro de `review-service.ts` | São cerca de 20 linhas de cola, com as mesmas dependências. Separar criaria um arquivo para quase nada |
| Leitura de pasta parecida em `manual/parser.ts` e `agents/specialists.ts` | O cabeçalho já é compartilhado em `domain/frontmatter`. O que sobra tem formatos de erro diferentes, e um utilitário de arquivo não pode morar em `domain` |
| Dividir `observability/trace.ts` | São menos de 200 linhas em torno de um assunto só |
| O tamanho de `reviewContract` | É longa, mas lê na ordem em que as coisas acontecem e é a função mais testada do projeto |

## O que não era refatoração

O mesmo relatório apontou dois defeitos e um erro engolido. Eles mudam comportamento, então
não entraram nesse commit. Foram corrigidos no seguinte (`8943ca8`), cada um com um teste que
falhava antes:

- a falha de uma consulta virava resposta 502 sem ir para o log;
- a tela de andamento reabria o fluxo de eventos em laço quando a conexão caía;
- um especialista com o identificador `geral` colidiria com o generalista. O nome passou a ser
  reservado.

## Medida

| | Antes | Depois |
| --- | --- | --- |
| Testes | 98 passando | 98 passando |
| Arquivos alterados | | 15 (153 linhas acrescentadas, 120 removidas) |
| Módulos que `storage` importa | `domain`, `observability` | `domain` |
| Arquivos de `src/` que escrevem o nome de uma ferramenta ou de um evento compartilhado | 5 | 1 (a interface, que não tem build, mantém os textos) |
| Lugares com a regra da busca indisponível | 2 | 1 |
