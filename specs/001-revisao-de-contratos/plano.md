# Plano técnico 001 · Revisão de contratos

Como a [especificação](spec.md) será construída. Cada escolha cita o requisito ou o princípio
da [constituição](../constituicao.md) que a motiva.

## Pesquisa

Antes de decidir, três pontos foram testados com código descartável (não versionado).

| Pergunta | Teste | Resultado |
| --- | --- | --- |
| O pacote do LangChain para o Weaviate faz busca híbrida com filtro e aceita vetores próprios? | Coleção criada com esquema próprio, 4 documentos, `hybridSearch` com filtro por área, regravação com o mesmo id, exclusão por id | Sim. Regravar com o mesmo UUID substitui o objeto. A busca pelo código exato ("CT-02") acha a diretriz pela parte de palavra-chave |
| Dá para calcular vetores em português localmente, sem serviço extra? | `Xenova/multilingual-e5-small` quantizado, rodando no próprio processo Node | Sim. 384 dimensões, 8 ms por consulta. O primeiro uso baixa 144 MB. A versão não quantizada tem 470 MB e foi descartada |
| O agente do LangChain funciona com o Claude Haiku 5.5, com ferramentas e raciocínio ligado? | `createAgent` com duas ferramentas; saída estruturada com `withStructuredOutput` | Sim. O laço de ferramentas levou 3,7 s. A saída estruturada precisa de `method: "jsonSchema"`: o modo padrão força a chamada de ferramenta, o que não combina com o raciocínio ligado |

Duas conclusões mudaram a especificação (registradas no histórico dela):

- **O contrato vai inteiro para cada especialista.** Um contrato de 30 cláusulas tem cerca de
  8 mil tokens. Quatro especialistas lendo tudo custam menos de meio centavo. Uma ferramenta
  para "consultar o contrato" seria mais código e mais chances de o modelo não olhar.
- **A recuperação inicial é feita por código.** Para cada cláusula atribuída, o sistema busca
  as diretrizes mais próximas e as entrega junto. O especialista ainda tem a ferramenta de
  busca, mas a cobertura mínima não depende de ele decidir usá-la.

## Pilha

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Linguagem | TypeScript estrito, módulos ES, Node.js ≥ 22.13 | Convenção do projeto; `node:sqlite` e `node:test` nativos |
| Agentes | LangChain.js 1.x (`createAgent`, `tool`) | Exigência do projeto; laço de ferramentas pronto e rastreável por callbacks |
| Modelo | Claude Haiku 5.5 via `@langchain/anthropic` | Princípio 10: o mais barato que resolve. Configurável por variável de ambiente |
| Banco vetorial | Weaviate 1.41 em Docker, via `@langchain/weaviate` | Exigência do projeto; busca híbrida nativa. Portas presas a 127.0.0.1 (princípio 6) |
| Vetores | `multilingual-e5-small` local, via `@huggingface/transformers` | Princípio 6: texto do manual e das cláusulas não sai da máquina para virar vetor |
| API | Fastify 5 | Logs estruturados (pino) e injeção de requisição para testes já incluídos |
| Validação | Zod 4 | Já é dependência do LangChain; um esquema serve à API e às ferramentas |
| Persistência | SQLite pelo `node:sqlite` | Sem dependência nativa para compilar; um arquivo, fácil de apagar e de copiar |
| Métricas | `prom-client` | Formato Prometheus, o padrão para coleta |
| Interface | HTML, CSS e módulos JavaScript servidos pela própria API | Um processo só para rodar; nenhum passo de build |
| Arquivos | `mammoth` (.docx) e `unpdf` (.pdf) | Extração de texto sem binário externo |
| Testes | `node:test` com `tsx` | Convenção do projeto, sem dependência extra |

## Arquitetura

```
manual/ (Markdown)          especialistas/ (Markdown)         contrato (texto, .docx, .pdf)
      │                            │                                   │
      ▼                            ▼                                   ▼
  manual/parser             agents/specialists                 contracts/extract
      │                            │                           contracts/segment
      ▼                            │                                   │
 knowledge/index ──► Weaviate      │                                   │
      ▲                            ▼                                   ▼
      │                  ┌──────────────────── review/pipeline ────────────────────┐
 knowledge/search ◄──────┤ triagem → recuperação inicial → especialistas (paralelo) │
                         │        → conferência (código) → consolidação → resumo    │
                         └───────────────┬──────────────────────────┬───────────────┘
                                         ▼                          ▼
                                  storage (SQLite)        observability (rastro, métricas, logs)
                                         ▲
                                         │
                                   api (Fastify) ◄── web/ (interface)
```

### Módulos e responsabilidades

| Módulo | Responsabilidade | Não faz |
| --- | --- | --- |
| `domain` | Tipos e regras puras: severidade, normalização de texto, identidade de cláusula, códigos citados | Nenhuma entrada ou saída |
| `manual` | Ler e validar os arquivos do manual (RF-001) | Não fala com o Weaviate |
| `contracts` | Extrair texto de arquivos e dividir em cláusulas (RF-004 a RF-006) | Não interpreta o conteúdo |
| `knowledge` | Vetores, esquema da coleção, indexação e busca (RF-002, RF-003) | Não sabe o que é um achado |
| `agents` | Modelo, definição dos especialistas, ferramentas, triagem, execução de um especialista, resumo, consulta | Não grava em banco nem conhece HTTP |
| `review` | Conferência, registro de evidências, consolidação, relatório e o pipeline que encadeia tudo | Não monta prompt |
| `consult` | Consulta ao manual: roteamento, resposta e conferência das citações | Não monta prompt |
| `observability` | Rastro por execução, métricas, preço, logs | Não decide nada do fluxo |
| `storage` | Esquema e repositórios do SQLite | Não conhece agentes |
| `api` | Rotas, validação de entrada, fluxo de eventos | Nenhuma regra de negócio |
| `cli` | Indexar o manual, validar, avaliar, rastreabilidade | |

Dependências permitidas: `domain` não importa ninguém. `manual`, `contracts`, `knowledge`,
`observability` e `storage` importam só `domain` (o tipo do evento de rastro, que `storage`
grava e `observability` produz, fica em `domain/trace`). `agents` importa `domain` e `knowledge`.
`review` e `consult` importam `domain`, `agents`, `knowledge` e `observability`. `evaluation`
importa `domain` e `review`. `api` e `cli` importam todos. Um teste lê os `import` e falha se isso for violado.

A conferência (`review/verify`) é usada pela ferramenta de registro, que vive em `agents`.
Para `agents` não depender de `review`, a ferramenta recebe um `EvidenceLedger` (interface
definida em `agents/tools`), e `review/ledger` a implementa chamando a conferência.

### Portas (interfaces) que permitem testar sem rede

| Interface | Implementação real | Dublê de teste |
| --- | --- | --- |
| `GuidelineSearch` | Weaviate, busca híbrida | Busca em memória por palavras |
| `ChatModel` do LangChain | `ChatAnthropic` | Modelo roteirizado, que devolve as chamadas de ferramenta que o teste definir |
| `Embeddings` do LangChain | E5 local | Vetor determinístico derivado do texto |
| `ReviewStore` | SQLite em arquivo | SQLite em memória |

## O manual como dado

Um arquivo Markdown por área, em `manual/`:

```markdown
---
area: contratual
titulo: Manual de contratos de prestação de serviços
versao: 3
vigencia: 2026-08-01
---

## CT-01 · Limitação de responsabilidade

- Severidade: alta
- Obrigatória: não

Texto da diretriz: posição do escritório, o que é aceitável, o que não é, redação sugerida.
```

Cada seção `##` é uma diretriz e vira um objeto no Weaviate: `codigo`, `area`, `titulo`,
`texto`, `severidade`, `obrigatoria`, `documento`, `versao`. O vetor é calculado sobre título e
texto juntos. O identificador do objeto é um UUID derivado do código, o que torna a indexação
idempotente: indexar de novo regrava as diretrizes e apaga os objetos cujo código saiu do
manual (RF-002).

A busca é híbrida, metade vetor e metade palavra-chave, com o título pesando o dobro do texto
na parte de palavra-chave, e filtro por área quando quem busca é um especialista (RF-003).

## Especialistas como dado

Um arquivo por especialista em `especialistas/`, com identificador, nome, área, descrição
(usada pela triagem) e instruções (RF-021). O prompt de sistema de cada um é montado assim:

1. método comum a todos (como ler o contrato, quando registrar, como citar);
2. instruções do arquivo do especialista.

## O pipeline de revisão

| Etapa | Quem executa | Entrada → saída | Falha |
| --- | --- | --- | --- |
| 1. Segmentação | Código | Texto → cláusulas numeradas | Contrato sem numeração: parágrafos |
| 2. Triagem | Modelo, saída por esquema | Cláusulas e descrições dos especialistas → cláusulas por especialista | Tudo para todos (RF-007) |
| 3. Recuperação inicial | Código + Weaviate | Cada cláusula atribuída → 3 diretrizes mais próximas da área, com o texto lido do manual carregado | O especialista falha: sem o manual ele não tem como trabalhar (RF-013) |
| 4. Especialistas, em paralelo | Agente LangChain por especialista | Contrato, cláusulas marcadas, diretrizes → chamadas a `registrar_achado` | Revisão parcial; o que já foi conferido é mantido (RF-013) |
| 5. Conferência | Código, dentro de `registrar_achado` | Achado proposto → aceito ou reprovado com motivo (RF-010) | Reprovado fica no rastro |
| 6. Consolidação | Código | Achados aceitos → sem duplicados, ordenados, com severidade do manual (RF-011, RF-012) | |
| 7. Resumo | Modelo | Achados consolidados → um parágrafo | Resumo montado por código |

### Ferramentas do especialista

- `buscar_no_manual(consulta)`: busca híbrida restrita à área do especialista. Toda diretriz
  devolvida entra no conjunto de diretrizes entregues àquele especialista.
- `registrar_achado(tipo, clausula, trecho, diretriz, explicacao, sugestao)`: confere o achado
  e responde `REGISTRADO` ou `REPROVADO: motivo`. O especialista pode corrigir e tentar de novo.

A conferência é uma função pura em `review/verify`, usada pela ferramenta. O modelo nunca
recebe um caminho para registrar um achado sem passar por ela (princípio 1).

### Resumo

O resumo tem duas partes. As contagens por severidade são sempre montadas por código. O
modelo escreve só o parágrafo de prioridades, e o código confere que todo código de diretriz
mencionado nele pertence a um achado conferido. Se não pertencer, ou se a chamada falhar, o
resumo fica só com as contagens. (Na primeira execução real o modelo contou 10 achados onde
havia 11; por isso a contagem deixou de ser pedida a ele.)

## Consulta ao manual

1. Um roteador (modelo, saída por esquema) escolhe o especialista pela descrição. Se falhar,
   a consulta vai a um generalista que busca em todas as áreas.
2. O especialista responde usando `buscar_no_manual`, citando códigos entre colchetes.
3. O código confere: ao menos um código citado, e todos entregues naquela consulta (RF-020).
   Se não, devolve a frase fixa.

## Dados persistidos (SQLite)

| Tabela | Conteúdo |
| --- | --- |
| `reviews` | O contrato (nome, parte representada, texto, cláusulas em JSON), o estado (em andamento, concluída, parcial, falhou), resumo, falhas, totais de tokens e custo. Revisar de novo o mesmo contrato cria outra revisão |
| `findings` | Revisão, especialista, tipo, cláusula, trecho, diretriz (código, título e texto copiados no momento), severidade, explicação, sugestão, decisão, nota |
| `questions` | Pergunta, resposta, especialista, diretrizes citadas |
| `trace_events` | Execução (revisão ou consulta), sequência, tipo, agente, duração, tokens, custo, detalhe (JSON) |

O texto da diretriz é copiado para o achado: o manual pode mudar depois, e o achado precisa
continuar mostrando em que se apoiou.

## API

| Método e rota | Função | Requisitos |
| --- | --- | --- |
| `GET /health`, `GET /ready` | No ar; pronto | RF-024 |
| `GET /metrics` | Métricas Prometheus | RF-022 |
| `GET /api/manual` | Diretrizes por área e estado do índice | RF-001 |
| `POST /api/manual/indexar` | Valida e indexa o manual | RF-001, RF-002 |
| `GET /api/manual/busca?q=&area=` | Busca de diretrizes | RF-003 |
| `GET /api/especialistas` | Especialistas carregados | RF-021 |
| `POST /api/revisoes` | Cria a revisão (texto ou arquivo) e a inicia | RF-004, RF-006, RF-014 |
| `GET /api/revisoes`, `GET /api/revisoes/:id` | Lista; detalhe com cláusulas e achados | |
| `GET /api/revisoes/:id/eventos` | Andamento em tempo real (SSE) | RF-017 |
| `GET /api/revisoes/:id/rastro` | Rastro da execução | RF-018 |
| `PATCH /api/revisoes/:id/achados/:achado` | Decisão e nota | RF-015 |
| `GET /api/revisoes/:id/relatorio.md` | Relatório em Markdown | RF-016 |
| `POST /api/consultas`, `GET /api/consultas` | Pergunta ao manual; histórico | RF-019, RF-020 |

## Observabilidade

- **Rastro.** Um `CallbackHandler` do LangChain recebe o início e o fim de cada chamada de
  modelo e de ferramenta, calcula duração, tokens e custo, e grava em `trace_events` com o
  identificador da execução e o nome do agente (RF-018).
- **Métricas.** Contadores e histogramas atualizados pelo mesmo handler e pelas rotas (RF-022).
- **Logs.** Logger do Fastify, em JSON, com o identificador da requisição e da revisão. Nenhum
  campo recebe texto de contrato (RF-023); um teste confere isso.
- **LangSmith, opcional.** Como tudo passa pelo LangChain, definir `LANGSMITH_TRACING=true` e
  `LANGSMITH_API_KEY` envia os rastros para lá sem mudar código. Fica desligado por padrão
  (princípio 6: isso manda texto de contrato a um terceiro).

## Estratégia de testes

| Suíte | Comando | O que cobre | Precisa de |
| --- | --- | --- | --- |
| Unidade | `npm test` | Toda a lógica, o pipeline com modelo roteirizado, a API com injeção de requisição | Nada (RNF-01) |
| Integração | `npm run test:integracao` | Indexação e busca no Weaviate real, com o modelo de vetores real | Docker |
| Avaliação | `npm run avaliar` | Critérios de sucesso CS-1 a CS-5 nos contratos de exemplo | Docker e credencial |
| Rastreabilidade | `npm run rastreabilidade` | Todo RF tem teste que o cita | Nada |

Os testes de lógica pura (parser do manual, segmentação, conferência, consolidação, relatório)
são escritos antes da implementação.

## Verificação da constituição

| Princípio | Como o plano atende |
| --- | --- |
| 1. Fonte conferida por código | `review/verify`, único caminho para um achado existir |
| 2. O advogado decide | Decisão por achado; relatório separa aceitos e pendentes |
| 3. Saída de modelo é dado | Triagem e roteador por esquema, com queda para "todos"; achados pela ferramenta |
| 4. Gravidade vem do manual | Severidade copiada da diretriz na consolidação; não existe no esquema da ferramenta |
| 5. Especialistas e manual são dados | Pastas `especialistas/` e `manual/` |
| 6. Confidencialidade | Vetores locais; Weaviate em 127.0.0.1; LangSmith desligado por padrão; logs sem texto |
| 7. Observável | Handler único de rastro e métricas |
| 8. Testável sem rede | Quatro portas com dublês |
| 9. Especificação antes do código | Este plano e a lista de tarefas; script de rastreabilidade |
| 10. Simplicidade e custo | Sem framework de interface, sem ORM, sem fila; custo por revisão medido na avaliação |

## Riscos

| Risco | Mitigação |
| --- | --- |
| O modelo de vetores pequeno erra a recuperação em português jurídico | Busca híbrida; teste de integração com consultas de exemplo e diretriz esperada; a ferramenta de busca como segunda chance |
| O especialista não registra um desvio que existe | Recuperação inicial por código; medição de cobertura na avaliação (CS-1) |
| Primeiro uso lento (download do modelo de vetores) | Comando `npm run preparar`, documentado, que baixa o modelo antes |
| Trecho citado com pequenas diferenças reprova achados bons | Normalização de espaços e aspas; aviso ao especialista para tentar de novo; taxa de reprovação no rastro e nas métricas |
