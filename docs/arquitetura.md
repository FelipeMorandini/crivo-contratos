# Arquitetura

Como o Crivo é organizado e o que cada parte garante. As decisões e a pesquisa que as
sustentou estão em [specs/001-revisao-de-contratos/plano.md](../specs/001-revisao-de-contratos/plano.md).

## Visão geral

```mermaid
flowchart TB
    subgraph DADOS["Dados do escritório (arquivos)"]
        MAN[manual/*.md<br/>diretrizes]
        ESP[especialistas/*.md<br/>definições]
    end

    subgraph NUCLEO["src/"]
        direction TB
        API[api<br/>rotas e serviço]
        REV[review<br/>pipeline, conferência,<br/>consolidação, relatório]
        CON[consult<br/>consulta ao manual]
        AG[agents<br/>modelo, ferramentas,<br/>triagem, especialista]
        KN[knowledge<br/>vetores, índice, busca]
        OBS[observability<br/>rastro e métricas]
        ST[storage<br/>SQLite]
        CT[contracts<br/>extração e cláusulas]
        DOM[domain<br/>tipos e regras puras]
        API --> REV & CON & ST & CT & OBS
        REV --> AG & KN & OBS
        CON --> AG & KN & OBS
        AG --> KN
        REV & CON & AG & KN & OBS & ST & CT --> DOM
    end

    WEB[web/<br/>interface] --> API
    MAN --> KN
    MAN & ESP --> API
    KN --> WV[(Weaviate)]
    AG --> LLM[(API da Anthropic)]
    ST --> DB[(data/crivo.db)]
```

## Módulos

| Módulo | Responsabilidade | O que não faz |
| --- | --- | --- |
| `domain` | Tipos, normalização de texto, identidade de cláusula, códigos citados, evento de rastro | Nenhuma entrada ou saída: não lê arquivo, relógio nem rede |
| `manual` | Ler e validar os arquivos do manual | Não fala com o Weaviate |
| `contracts` | Extrair texto de `.txt`, `.md`, `.docx` e `.pdf`; dividir em cláusulas | Não interpreta o conteúdo |
| `knowledge` | Vetores locais, esquema da coleção, indexação e busca híbrida | Não sabe o que é um achado |
| `agents` | Tudo o que monta prompt ou chama o modelo: modelo, método, ferramentas, triagem, especialista, resumo, roteador | Não grava em banco, não conhece HTTP, não confere achado |
| `review` | Conferência, registro de evidências, consolidação, pipeline e relatório | Não monta prompt |
| `consult` | Consulta ao manual: roteamento, resposta e conferência das citações | Não monta prompt |
| `observability` | Callback de rastro do LangChain, custo, métricas | Não decide nada do fluxo |
| `storage` | Esquema e operações do SQLite | Não conhece agentes |
| `evaluation` | Pontuação dos critérios e relatório da avaliação | Não chama o modelo |
| `api` | Rotas, validação de entrada, serviço que roda a revisão em segundo plano | Nenhuma regra de negócio |
| `cli` | Servidor e comandos: manual, avaliação, rastreabilidade | |

As dependências permitidas entre módulos estão escritas em
[tests/architecture.test.ts](../tests/architecture.test.ts). O teste lê os `import` de cada
arquivo e falha se um módulo depender de outro fora da lista. O mesmo teste confina cada
tecnologia externa ao módulo que a esconde:

| Tecnologia | Só pode ser importada em | Interface que a esconde |
| --- | --- | --- |
| `weaviate-client`, `@langchain/weaviate` | `knowledge` | `GuidelineSearch`, `GuidelineIndex` |
| `@huggingface/transformers` | `knowledge` | `Embeddings` do LangChain |
| `@langchain/anthropic` | `agents` | `ChatModel` |
| `langchain`, `@langchain/core` | `agents`, `knowledge`, `observability` | |
| `node:sqlite` | `storage` | `Store` |
| `fastify` | `api` | |
| `prom-client` | `observability` | `Metrics` |
| `mammoth`, `unpdf` | `contracts` | `readContractText` |

Trocar o banco vetorial, o provedor do modelo ou o banco de dados mexe em um módulo.

## Uma revisão, passo a passo

```mermaid
sequenceDiagram
    participant U as Advogado
    participant A as API
    participant P as Pipeline
    participant T as Triagem (modelo)
    participant W as Weaviate
    participant E as Especialista (agente)
    participant L as Ledger (conferência)
    participant D as SQLite

    U->>A: contrato e parte representada
    A->>D: cria a revisão
    A-->>U: 202, id
    A->>P: roda em segundo plano
    P->>T: cláusulas e descrições dos especialistas
    T-->>P: cláusulas por especialista (ou tudo a todos)
    par cada especialista
        P->>W: 3 diretrizes por cláusula atribuída
        W-->>P: diretrizes (texto lido do manual carregado)
        P->>E: contrato inteiro, cláusulas marcadas, diretrizes
        loop até terminar
            E->>W: buscar_no_manual (se precisar)
            E->>L: registrar_achado
            L-->>E: REGISTRADO, ou REPROVADO com o motivo
        end
    end
    P->>P: consolida, com a severidade do manual
    P->>T: parágrafo de prioridades (as contagens são do código)
    P->>D: achados, resumo, rastro, custo
    U->>A: acompanha pelo fluxo de eventos e depois decide cada achado
```

| Etapa | Quem executa | Se falhar |
| --- | --- | --- |
| Divisão em cláusulas | Código | Contrato sem numeração é dividido por parágrafos |
| Triagem | Modelo, com saída por esquema | Todas as cláusulas vão a todos os especialistas; a cláusula que a triagem não menciona também |
| Recuperação inicial | Código e Weaviate | O especialista falha, e a revisão sai parcial |
| Especialista | Agente do LangChain | Revisão parcial; o que ele já registrou e foi conferido é mantido |
| Conferência | Código, dentro de `registrar_achado` | O registro é reprovado, o agente recebe o motivo e pode tentar de novo |
| Consolidação | Código | |
| Resumo | Código (contagens) e modelo (prioridades) | O resumo fica só com as contagens |

## O que é garantido por código

| Garantia | Como | Teste |
| --- | --- | --- |
| Todo achado exibido tem trecho que existe na cláusula, em palavras inteiras | `verifyFinding` em [src/review/verify.ts](../src/review/verify.ts) | `verify.test.ts`, `pipeline.test.ts` |
| Um recorte com `[...]` não esconde uma negação | Omissão mínima de 20 caracteres; o trecho não começa logo depois de "não" | `verify.test.ts` |
| Toda diretriz citada foi entregue àquele especialista naquela revisão | `ReviewLedger` guarda o que foi entregue | `pipeline.test.ts` |
| Ausência só de diretriz obrigatória | `verifyFinding` | `verify.test.ts` |
| A explicação e a sugestão não citam diretriz que o especialista não recebeu | `foreignCodes` | `verify.test.ts` |
| Só existe um caminho para a lista de achados aceitos | O ledger é o único que chama a conferência | `architecture.test.ts` |
| A severidade vem do manual | Copiada da diretriz na consolidação; o esquema da ferramenta não tem o campo | `pipeline.test.ts`, `architecture.test.ts` |
| A diretriz entregue é a do manual carregado, não a do índice | `anchoredToManual` em [src/knowledge/search.ts](../src/knowledge/search.ts) | `pipeline.test.ts` |
| O contrato não fecha a própria delimitação nem forja um bloco de diretrizes | `renderContract` desfaz as marcas reservadas | `pipeline.test.ts` |
| A falha da triagem não reduz a revisão | Queda para "tudo a todos" | `pipeline.test.ts` |
| Uma revisão em que ninguém terminou não diz "nenhum ponto de atenção" | `completionNote` | `pipeline.test.ts` |
| Resposta de consulta sem fonte não é exibida | `groundedCitations` em [src/consult/ask.ts](../src/consult/ask.ts) | `ask.test.ts` |
| Nenhum log leva texto de contrato | Os logs levam tamanhos e identificadores | `api.test.ts`, `architecture.test.ts` |
| A interface não monta HTML com texto do servidor | Criação de elementos por `h()`, sem `innerHTML` | `architecture.test.ts` |

Dependem do julgamento do modelo: distribuir as cláusulas, perceber que uma cláusula contraria
uma diretriz, decidir se uma diretriz obrigatória se aplica ao contrato, escrever a explicação,
a sugestão e o parágrafo de prioridades. A avaliação mede isso; os testes, não.

## Os dados do escritório

**Manual.** Um arquivo Markdown por área em [manual/](../manual/). O cabeçalho traz área,
título, versão e vigência. Cada seção `##` é uma diretriz, com código único, severidade e se é
obrigatória. O leitor devolve todos os problemas de uma vez, com arquivo e diretriz.

**Especialistas.** Um arquivo por especialista em [especialistas/](../especialistas/), com
identificador, nome, área, descrição (lida pela triagem e pelo roteador) e instruções. O prompt
de sistema é o método comum ([src/agents/method.ts](../src/agents/method.ts)) seguido das
instruções do arquivo.

**Índice.** Cada diretriz vira um objeto no Weaviate, com UUID derivado do código. Indexar de
novo substitui o que mudou e apaga o que saiu. O vetor é calculado na própria máquina, sobre
título e texto. A busca combina vetor e palavra-chave em partes iguais, com o título pesando o
dobro.

O índice serve para achar. O texto, a severidade e a obrigatoriedade que chegam a um
especialista vêm sempre do manual carregado dos arquivos.

## Testar sem rede

| Interface | Implementação real | Dublê nos testes |
| --- | --- | --- |
| `GuidelineSearch` | Weaviate, busca híbrida | `MemorySearch`: palavras em comum, em memória |
| `ChatModel` | `ChatAnthropic` | `ScriptedChatModel`: o teste escreve a função que responde |
| `Embeddings` | E5 multilíngue local | Não é necessário: a busca é trocada inteira |
| `Store` | SQLite em arquivo | SQLite em memória |

O modelo roteirizado entra no lugar do `ChatAnthropic` dentro do `createAgent` real. O laço de
ferramentas que roda nos testes é o do LangChain, não uma simulação dele.

## Decisões que vieram de medição

| Decisão | O que foi observado |
| --- | --- |
| O contrato vai inteiro a cada especialista | 30 cláusulas são cerca de 8 mil tokens; com cache, uma revisão custa cerca de US$ 0,01 |
| Recuperação inicial por código, além da ferramenta | A cobertura mínima não depende de o modelo decidir buscar. Na avaliação, os agentes fizeram de 0 a 8 buscas por contrato |
| O achado é registrado por ferramenta, não em uma resposta estruturada final | O agente recebe o motivo da reprovação e corrige. Nas duas rodadas de avaliação, 3 registros foram reprovados; em 2 o agente corrigiu o trecho e registrou de novo |
| As contagens do resumo são do código | Na primeira execução real o modelo escreveu "10 pontos" onde havia 11 |
| Vetores com o modelo quantizado | A versão completa tem 470 MB; a quantizada, 144 MB, trouxe a diretriz certa entre as três primeiras para as 13 cláusulas do teste de integração |

## Como estender

- **Nova diretriz ou nova área:** skills `nova-diretriz` e `novo-especialista`, em `.claude/skills/`.
- **Outro modelo:** `CRIVO_MODEL`. Outro provedor: trocar `createChatModel` em `src/agents/model.ts`.
- **Outro banco vetorial:** implementar `GuidelineIndex`.
- **Mais de um escritório:** o Weaviate e o `WeaviateStore` têm multilocação por `tenant`; o
  banco SQLite precisaria de uma coluna de escritório em cada tabela. Está fora do escopo.
