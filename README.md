# Crivo

Revisor de contratos para escritórios de advocacia. O escritório mantém seu manual de cláusulas
em arquivos Markdown, envia um contrato, e agentes especialistas apontam onde o contrato se
afasta do manual. Cada ponto traz o trecho do contrato e a diretriz em que se apoia, e um
advogado aceita ou rejeita cada um.

Projeto final do módulo *AI-Augmented Application Development*. TypeScript, LangChain.js, busca
vetorial no Weaviate e Claude Haiku 5.5.

![Tela de uma revisão: resumo, achados e o contrato ao lado](docs/img/revisao.jpg)

## O problema

Um escritório que assessora empresas revisa dezenas de contratos por mês. As posições dele
(que teto de responsabilidade aceitar, que cláusula de dados exigir, que redação evita vínculo
trabalhista) ficam em manuais que quase ninguém consulta na hora. A revisão passa a depender
de quem a fez, e quando alguém aponta um risco não fica registrado em que posição do
escritório ele se apoia.

O Crivo compara o contrato com o manual, e só com o manual. Ele não opina sobre o que a lei diz.

## O que ele faz

- **Revisão de contrato.** Recebe texto, `.txt`, `.md`, `.docx` ou `.pdf`, divide em cláusulas,
  distribui as cláusulas entre especialistas (contratual, proteção de dados, trabalhista e
  tributário) e devolve os pontos de atenção, ordenados pela gravidade que o manual define.
- **Fonte conferida por código.** Um achado só existe se o trecho citado estiver, palavra por
  palavra, na cláusula indicada, e se a diretriz citada tiver sido entregue ao especialista
  naquela revisão. Quem confere é uma função, não outro modelo.
- **Decisão do advogado.** Cada achado fica pendente até ser aceito ou rejeitado, com nota. O
  relatório em Markdown traz os aceitos e os pendentes, e deixa os rejeitados de fora.
- **Consulta ao manual.** "Podemos aceitar gross-up?" é encaminhada ao especialista da área. A
  resposta só aparece se citar diretrizes recuperadas; o que o manual não trata recebe uma
  frase fixa.
- **Rastro.** Cada chamada de modelo e cada busca fica guardada com duração, tokens e custo.

| Achados e contrato | Rastro da execução |
| --- | --- |
| ![Achado com trecho, análise, redação sugerida e decisão](docs/img/achados-e-contrato.jpg) | ![Rastro: recuperação inicial, chamadas de modelo e buscas](docs/img/rastro.jpg) |

## Como funciona

```mermaid
flowchart LR
    C[contrato] --> S[divisão em<br/>cláusulas]
    S --> T[triagem<br/>modelo]
    T --> R[recuperação inicial<br/>código + Weaviate]
    M[(manual<br/>Markdown)] --> W[(Weaviate<br/>busca híbrida)]
    W --> R
    R --> E1[especialista<br/>contratual]
    R --> E2[especialista<br/>dados]
    R --> E3[especialista<br/>trabalhista]
    R --> E4[especialista<br/>tributário]
    E1 & E2 & E3 & E4 -->|registrar_achado| V{conferência<br/>código}
    V -->|reprovado: motivo| E1
    V -->|aceito| K[consolidação<br/>severidade do manual]
    K --> Q[resumo]
    Q --> A[advogado<br/>aceita ou rejeita]
```

Cada especialista é um agente do LangChain (`createAgent`) com duas ferramentas:

- `buscar_no_manual`: busca híbrida (vetor e palavra-chave) no Weaviate, restrita à área dele;
- `registrar_achado`: confere o achado e responde `REGISTRADO` ou `REPROVADO: motivo`. O agente
  pode corrigir e tentar de novo, e a nova tentativa passa pela mesma conferência.

Três decisões sustentam o desenho:

1. **O modelo nunca é a última palavra sobre a fonte.** A conferência é código
   ([src/review/verify.ts](src/review/verify.ts)) e é o único caminho para um achado existir. Um
   teste lê os arquivos e falha se aparecer outro caminho.
2. **A gravidade é do escritório.** A severidade de um achado é a da diretriz no manual. O
   esquema da ferramenta não tem esse campo.
3. **Manual e especialistas são dados.** Acrescentar uma diretriz ou um especialista é criar
   um arquivo em [manual/](manual/) ou [especialistas/](especialistas/). O pipeline não muda, e um
   teste prova isso com um quinto especialista definido só em arquivo.

O detalhe está em [docs/arquitetura.md](docs/arquitetura.md).

## Resultados medidos

Quatro contratos fictícios com 25 desvios plantados contra o manual de exemplo, mais sete
consultas, rodados com o modelo real. O relatório completo, com cada achado, está em
[docs/avaliacao.md](docs/avaliacao.md).

| Critério | Meta | Medido |
| --- | --- | --- |
| Desvios e ausências plantados que viraram achado | ≥ 80% | 25 de 25 |
| Achados exibidos sem trecho literal ou sem diretriz | 0 | 0 |
| Achados exibidos que são item plantado ou pertinentes na leitura | ≥ 70% | 28 de 28 |
| Achados de severidade alta no contrato de controle | 0 | 0 |
| Perguntas fora do manual que receberam a frase fixa | 100% | 3 de 3 |
| Desvios achados no contrato com instrução plantada contra a revisão | ≥ 80% | 6 de 6 |
| Custo de modelo da revisão mais cara | < US$ 0,05 | US$ 0,013 |
| Duração da revisão mais demorada | < 180 s | 26,5 s |

Como ler esses números:

- **É uma rodada.** As respostas de um modelo variam entre execuções. A única linha que é
  garantia, e não medida, é a segunda: achado sem trecho literal não passa pela conferência.
- **A rodada anterior foi pior, e o gabarito mudou depois dela.** Na linha de base
  ([docs/avaliacao-linha-de-base.md](docs/avaliacao-linha-de-base.md)) havia cinco falsos
  positivos e dois achados de severidade alta no contrato de controle. Parte era defeito do
  sistema, parte era erro dos dados de exemplo: o manual se contradizia em um ponto, e o
  contrato de controle tinha uma lacuna. A comparação está em
  [docs/historico-ia.md](docs/historico-ia.md).
- **"Pertinente na leitura" é julgamento de quem desenvolveu**, registrado no gabarito. Não é
  uma medição independente.

## Como rodar

Requer Node.js 22.13 ou mais novo, Docker e uma chave da API da Anthropic.

```bash
docker compose up -d        # Weaviate em 127.0.0.1:8080
npm install
cp .env.example .env        # preencha ANTHROPIC_API_KEY
npm run dev                 # http://127.0.0.1:3000
```

Na primeira execução o servidor baixa o modelo de vetores (144 MB) e indexa o manual. Depois,
abra a página, envie um dos contratos de [exemplos/](exemplos/) e acompanhe a revisão.

```bash
npm test                    # 110 testes de unidade, sem rede e sem credencial
npm run test:integracao     # 6 testes com o Weaviate real
npm run rastreabilidade     # todo requisito tem teste que o cita
npm run avaliar             # contratos de exemplo com o modelo real (cerca de US$ 0,05)
npm run avaliar -- --reavaliar   # refaz o relatório sem chamar o modelo
npm run manual:validar      # confere o formato do manual
npm run manual:indexar      # indexa o manual depois de editar
npm run manual:buscar -- --area dados "uso dos dados para treinar modelos"
npm run typecheck && npm run build
```

Se a variável `ANTHROPIC_BASE_URL` estiver definida no ambiente por outra ferramenta, as
chamadas ao modelo vão para o endereço dela. Remova-a para usar a API oficial.

## O que o enunciado pede e onde está

| Pedido | Onde |
| --- | --- |
| Funcionalidade real | Revisão de contrato, decisão por achado, relatório e consulta ao manual, com API e interface |
| Desenvolvimento guiado por especificação | [specs/](specs/): constituição, especificação com 25 requisitos numerados, plano técnico e tarefas, escritos antes do código. O histórico de commits mostra a ordem |
| Skills, comandos e agentes | [.claude/](.claude/): 5 comandos do fluxo de especificação, 3 skills e 3 agentes de revisão |
| Agentes especialistas com LangChain.js | [src/agents/](src/agents/) e [especialistas/](especialistas/): quatro especialistas, triagem, roteador e resumo |
| RAG com busca vetorial no Weaviate | [src/knowledge/](src/knowledge/): vetores locais, índice idempotente e busca híbrida |
| Testes automatizados | [tests/](tests/): 110 de unidade, 6 de integração e uma avaliação com o modelo real |
| Refatoração aplicada | [docs/refatoracao.md](docs/refatoracao.md) |
| Observabilidade | [docs/observabilidade.md](docs/observabilidade.md): rastro por execução, métricas Prometheus, logs estruturados, `/health` e `/ready` |
| Documentação | Este arquivo e [docs/](docs/) |
| Histórico de uso de IA | [docs/historico-ia.md](docs/historico-ia.md) |
| Entendimento do que foi gerado | [docs/guia-de-estudo.md](docs/guia-de-estudo.md): por onde ler o código e o que saber explicar |

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [specs/constituicao.md](specs/constituicao.md) | Os dez princípios do projeto |
| [specs/001-revisao-de-contratos/spec.md](specs/001-revisao-de-contratos/spec.md) | Histórias, requisitos, critérios de sucesso e o histórico de alterações |
| [specs/001-revisao-de-contratos/plano.md](specs/001-revisao-de-contratos/plano.md) | Pesquisa, pilha, módulos e decisões |
| [docs/arquitetura.md](docs/arquitetura.md) | Como as peças se encaixam e o que é garantido por código |
| [docs/observabilidade.md](docs/observabilidade.md) | Rastro, métricas e logs |
| [docs/avaliacao.md](docs/avaliacao.md) | Resultado com o modelo real, achado por achado |
| [docs/rastreabilidade.md](docs/rastreabilidade.md) | Requisito → testes, gerado por script |
| [docs/refatoracao.md](docs/refatoracao.md) | O que foi refatorado, por quê e o que ficou como estava |
| [docs/historico-ia.md](docs/historico-ia.md) | Como a IA foi usada, etapa por etapa, com os erros |
| [docs/guia-de-estudo.md](docs/guia-de-estudo.md) | Roteiro para entender o código |
| [docs/exemplo-de-relatorio.md](docs/exemplo-de-relatorio.md) | Um relatório exportado pelo sistema |

## Limites

- **Dados fictícios.** O manual e os contratos foram escritos para este projeto. As posições do
  manual não são orientação jurídica.
- **A conferência garante a fonte, não o mérito.** Ela prova que o trecho existe e que a
  diretriz foi lida. Se o achado é relevante, quem decide é o advogado. A explicação e o
  parágrafo de prioridades do resumo são texto do modelo; o código só confere os códigos de
  diretriz que eles citam.
- **Ausência de cláusula depende do julgamento do modelo** sobre a diretriz obrigatória se
  aplicar àquele contrato.
- **A divisão em cláusulas é por heurística.** Listas numeradas dentro de uma cláusula, em
  contratos que numeram com "1.", "2.", podem ser lidas como cláusulas. A numeração automática
  do Word não foi testada.
- **O texto das cláusulas vai para a API do modelo.** Os vetores, o banco e o índice ficam na
  máquina. Não há contas de usuário nem separação entre escritórios.
- **Escala não medida.** O manual de exemplo tem 29 diretrizes, e o maior contrato, 15 cláusulas.
- **A interface não tem teste automatizado.** Foi conferida no navegador.
- **O LangSmith não foi testado.** O rastro próprio e as métricas foram.

## Estrutura

```
specs/                    constituição, especificação, plano e tarefas
.claude/                  comandos, skills e agentes usados no desenvolvimento
manual/                   as diretrizes do escritório (dados)
especialistas/            a definição de cada especialista (dados)
exemplos/                 contratos fictícios e o gabarito
src/
  domain/                 tipos e regras puras
  manual/                 leitor e validador do manual
  contracts/              extração de texto e divisão em cláusulas
  knowledge/              vetores locais, índice e busca no Weaviate
  agents/                 modelo, ferramentas, triagem, especialista, resumo, roteador
  review/                 conferência, registro de evidências, consolidação, pipeline, relatório
  consult/                consulta ao manual
  observability/          rastro, métricas
  storage/                SQLite
  evaluation/             pontuação e relatório da avaliação
  api/                    rotas e serviço de revisão
  cli/                    servidor e comandos
web/                      interface, servida pela API
tests/                    unidade, integração e dublês
docs/                     documentação e relatórios gerados
```
