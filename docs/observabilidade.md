# Observabilidade

O que o Crivo registra sobre o próprio funcionamento, e como consultar. São três coisas, com
uma fonte em comum: cada chamada de modelo e de ferramenta vira um evento de rastro, e as
métricas de agentes são calculadas a partir desses mesmos eventos.

```mermaid
flowchart LR
    LC[LangChain<br/>callbacks] --> TR[LangChainTracer]
    PI[pipeline<br/>etapas, recuperação, conferência] --> EV
    TR --> EV[evento de rastro]
    EV --> DB[(SQLite<br/>trace_events)]
    EV --> ME[métricas<br/>Prometheus]
    EV --> TO[totais da revisão<br/>tokens e custo]
    HTTP[requisições] --> ME
    HTTP --> LOG[logs JSON]
    SV[serviço de revisão] --> LOG
```

## Rastro por execução

Toda revisão e toda consulta guarda a sequência do que aconteceu. Na interface, abra uma
revisão e expanda "Rastro da execução". Pela API:

```bash
curl -s http://127.0.0.1:3000/api/revisoes/<id>/rastro
```

![Rastro de uma revisão](img/rastro.jpg)

| Tipo | O que registra | Detalhe |
| --- | --- | --- |
| `etapa` | Triagem, especialistas, consolidação, resumo | Duração |
| `modelo` | Cada chamada ao modelo, por agente | Duração, tokens de entrada, de saída, lidos e gravados no cache, custo, ferramentas chamadas, motivo da parada |
| `recuperacao` | A recuperação inicial de cada cláusula | Cláusula e códigos das diretrizes devolvidas |
| `ferramenta` | `buscar_no_manual` e `registrar_achado` | A consulta e os códigos devolvidos; ou a cláusula, a diretriz e o resultado do registro |
| `conferencia` | Distribuição da triagem, cada registro reprovado, o total por especialista, a origem do resumo | O motivo da reprovação |
| `erro` | Falha de modelo, de ferramenta ou de especialista | A mensagem |

As chamadas de modelo e de ferramenta vêm de um `CallbackHandler` do LangChain
([src/observability/trace.ts](../src/observability/trace.ts)), uma instância por agente. O
restante é registrado pelo pipeline.

O custo é calculado por chamada: entrada a preço cheio, leitura de cache a 10%, gravação de
cache a 125% e saída, com os preços de `CRIVO_PRICE_INPUT` e `CRIVO_PRICE_OUTPUT` (o padrão é
o do Claude Haiku 5.5). O custo de uma revisão é a soma das chamadas do rastro dela, e um
teste confere essa igualdade.

O rastro responde às perguntas que aparecem quando um resultado surpreende:

- **Por que esse desvio não foi apontado?** Veja se a triagem mandou a cláusula ao
  especialista, se a diretriz estava entre as entregues e se houve um registro reprovado. A
  avaliação faz esse diagnóstico sozinha para cada item do gabarito que não virou achado.
- **O que a conferência barrou?** Os eventos "achado reprovado" trazem o trecho e o motivo.
- **Onde foi o custo?** A coluna de custo, por agente.

## Métricas

`GET /metrics`, no formato Prometheus ([src/observability/metrics.ts](../src/observability/metrics.ts)).

| Métrica | Rótulos | Para quê |
| --- | --- | --- |
| `crivo_http_requests_total` | `method`, `route`, `status` | Volume e erros por rota |
| `crivo_http_request_duration_seconds` | `method`, `route` | Latência |
| `crivo_reviews_total` | `status` | Revisões concluídas, parciais e falhas |
| `crivo_review_duration_seconds` | | Quanto tempo leva uma revisão |
| `crivo_llm_calls_total` | `agent` | Chamadas ao modelo por agente |
| `crivo_llm_tokens_total` | `agent`, `type` | Tokens de entrada, saída e cache |
| `crivo_llm_cost_usd_total` | `agent` | Custo estimado por agente |
| `crivo_llm_call_duration_seconds` | `agent` | Latência do modelo |
| `crivo_manual_searches_total` | `origin` | Buscas: recuperação inicial, agente ou API |
| `crivo_findings_total` | `specialist`, `result` | Registros aceitos e reprovados pela conferência |
| `crivo_agent_errors_total` | `agent` | Erros em chamadas de modelo, ferramenta ou especialista |
| `crivo_questions_total` | `result` | Consultas respondidas e fora do manual |

O rótulo `route` é o padrão da rota (`/api/revisoes/:id`), não a URL, para não criar uma série
por revisão. Nenhum rótulo recebe texto de contrato.

Depois de uma revisão do contrato de exemplo e de uma consulta:

```
crivo_reviews_total{status="concluida"} 1
crivo_llm_calls_total{agent="contratual"} 2
crivo_llm_calls_total{agent="dados"} 5
crivo_llm_cost_usd_total{agent="contratual"} 0.003612555
crivo_manual_searches_total{origin="inicial"} 19
crivo_manual_searches_total{origin="agente"} 5
crivo_findings_total{specialist="contratual",result="aceito"} 5
crivo_findings_total{specialist="dados",result="aceito"} 4
```

Sinais que valem um alerta:

- `crivo_reviews_total{status="parcial"}` ou `{status="falhou"}` crescendo: um especialista
  ou o modelo está falhando.
- A proporção de `result="reprovado"` em `crivo_findings_total` subindo: o modelo passou a
  citar pior, ou um prompt mudou para pior.
- `crivo_llm_cost_usd_total` por revisão subindo: contratos maiores ou mais voltas do agente.

## Logs

JSON, uma linha por evento, pelo logger do Fastify. O nível vem de `CRIVO_LOG_LEVEL`. As duas
linhas que toda revisão produz têm este formato (os valores abaixo são ilustrativos):

```json
{"level":30,"reqId":"7f08918d-...","reviewId":"af536970-...","clauses":13,"chars":3911,"party":"contratante","msg":"revisão iniciada"}
{"level":30,"reqId":"7f08918d-...","reviewId":"af536970-...","status":"concluida","findings":10,"rejected":0,"failures":[],"modelCalls":11,"costUsd":0.010477,"durationMs":21860,"msg":"revisão encerrada"}
```

- Toda requisição tem um identificador (`reqId`), devolvido no cabeçalho `x-request-id`.
- Os registros de uma revisão, que roda em segundo plano, levam o `reqId` da requisição que a
  criou e o `reviewId`. Com um dos dois se reconstrói a história.
- **Nenhum log leva texto de contrato, trecho, nota ou pergunta.** Levam tamanhos, contagens
  e identificadores. Um teste roda uma revisão e procura pedaços do contrato nos logs; outro
  lê o código e falha se um log receber um campo de conteúdo.

## Saúde

- `GET /health`: o processo responde.
- `GET /ready`: o banco vetorial responde e o manual está indexado. Devolve 503 com o motivo
  quando não está pronto. A interface mostra esse estado no topo da página.

## LangSmith, opcional

Como os agentes são do LangChain, definir `LANGSMITH_TRACING=true` e `LANGSMITH_API_KEY` envia
os rastros ao LangSmith, sem mudança de código. Fica desligado por padrão, porque isso manda
texto de contrato a um terceiro. **Não foi testado neste projeto.**

## O que não tem

- Rastreamento distribuído (OpenTelemetry). O sistema é um processo só.
- Painéis prontos. As métricas estão no formato que o Prometheus e o Grafana leem.
- Retenção do rastro. Os eventos ficam no SQLite até o arquivo ser apagado.
