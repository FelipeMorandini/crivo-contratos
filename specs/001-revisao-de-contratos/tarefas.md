# Tarefas 001 · Revisão de contratos

Derivadas do [plano](plano.md). Cada tarefa cita os requisitos que atende. `[T]` marca as
tarefas em que o teste é escrito antes do código. Uma tarefa só é marcada como feita com os
testes dela passando.

## Fase 0 · Fundação

- [x] T001 Projeto: `tsconfig`, scripts do `package.json`, `.env.example`, `CLAUDE.md`
- [x] T002 Configuração por variáveis de ambiente, validada
- [x] T003 Tipos do domínio e normalização de texto

## Fase 1 · Manual (H1)

- [x] T010 `[T]` Leitor e validador do manual — RF-001
- [x] T011 Manual de exemplo: quatro áreas (contratual, dados, trabalhista, tributária)
- [x] T012 Vetores locais (E5) atrás da interface `Embeddings`
- [x] T013 Esquema da coleção, indexação idempotente e busca híbrida — RF-002, RF-003
- [x] T014 Comandos `manual:validar` e `manual:indexar`

## Fase 2 · Contrato

- [x] T020 `[T]` Segmentação em cláusulas — RF-005
- [x] T021 `[T]` Entrada por texto, `.txt` e `.md`, com limites — RF-004
- [x] T022 Extração de `.docx` e `.pdf` — RF-006

## Fase 3 · Revisão (H2)

- [x] T030 `[T]` Definição dos especialistas em arquivos, com validação — RF-021
- [x] T031 Quatro especialistas de exemplo
- [x] T032 `[T]` Conferência de achados — RF-009, RF-010
- [x] T033 Ferramentas `buscar_no_manual` e `registrar_achado` — RF-008, RF-010
- [x] T034 Triagem com queda para "todos" — RF-007
- [x] T035 Execução de um especialista: recuperação inicial, prompt e agente — RF-008, RF-014, RF-025
- [x] T036 `[T]` Consolidação e severidade do manual — RF-011, RF-012
- [x] T037 Resumo conferido, com queda para resumo por código — RF-012
- [x] T038 Pipeline com eventos de andamento e revisão parcial — RF-013, RF-017

## Fase 4 · Persistência, decisão e relatório (H3, H6)

- [x] T040 Esquema SQLite e repositórios
- [x] T041 Decisão por achado — RF-015
- [x] T042 `[T]` Relatório em Markdown — RF-016

## Fase 5 · Observabilidade (H4)

- [x] T050 Rastro por execução via callbacks do LangChain, com custo — RF-018
- [x] T051 Métricas Prometheus — RF-022
- [x] T052 Logs estruturados sem texto de contrato — RF-023
- [x] T053 `/health` e `/ready` — RF-024

## Fase 6 · Consulta ao manual (H5)

- [x] T060 Roteador, resposta do especialista e conferência das citações — RF-019, RF-020

## Fase 7 · API e interface

- [x] T070 Rotas da API com validação de entrada
- [x] T071 Andamento em tempo real (SSE) — RF-017
- [x] T072 Interface: revisões, detalhe com achados e decisões, rastro, manual, consulta

## Fase 8 · Qualidade e entrega

- [x] T080 Contratos de exemplo com desvios plantados e gabarito
- [x] T081 Testes de integração com o Weaviate real
- [x] T082 Avaliação com o modelo real — CS-1 a CS-6, RNF-02, RNF-03
- [x] T083 Script de rastreabilidade requisito → teste
- [x] T084 Teste das dependências entre módulos
- [x] T085 Revisão independente contra a especificação e refatoração
- [x] T086 Documentação: README, arquitetura, observabilidade, histórico de uso de IA

## Ferramentas de IA do projeto (em paralelo)

- [x] T090 Comandos do fluxo de especificação: `/especificar`, `/planejar`, `/tarefas`, `/implementar`, `/registrar-ia`
- [x] T091 Skills: `novo-especialista`, `nova-diretriz`, `avaliar-revisor`
- [x] T092 Agentes: `revisor-de-spec`, `auditor-de-prompts`, `refatorador`
