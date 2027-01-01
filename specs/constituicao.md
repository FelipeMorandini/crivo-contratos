# Constituição do projeto

Princípios que valem para toda especificação, todo plano e todo código do Crivo. Uma
especificação ou um plano que contrarie um princípio precisa dizer qual e por quê; sem isso,
o princípio vence.

## 1. Nenhum achado sem fonte conferida por código

Um achado só chega ao advogado se o trecho citado existir literalmente no contrato e se a
diretriz citada tiver sido de fato recuperada do manual naquela execução. Quem confere é
código, não outro modelo. O que não passa é descartado, e o descarte fica registrado.

## 2. O advogado decide

O sistema aponta e sugere. Cada achado espera uma decisão humana (aceitar ou rejeitar), e o
relatório mostra essa decisão. O sistema fala do manual do escritório; não afirma o que a lei
diz nem substitui a revisão de um advogado.

## 3. O que vem do modelo é dado não confiável

Toda saída de modelo é validada por esquema e conferida antes de ser usada. Quando a saída é
inválida, o sistema cai para o lado que revisa mais, nunca para o que revisa menos.

## 4. A gravidade vem do manual

Quem define a gravidade de um desvio é o escritório, na diretriz. O modelo não atribui
severidade.

## 5. Especialistas e manual são dados

Acrescentar um especialista ou uma diretriz é criar ou editar um arquivo. O pipeline não muda.

## 6. Confidencialidade

Contratos e manual ficam na máquina do escritório (arquivos, SQLite e Weaviate locais). Os
vetores são calculados localmente. O único destino externo é a API do modelo, que recebe o
texto das cláusulas em análise. Logs e métricas não carregam texto de contrato.

## 7. Observável por padrão

Toda chamada de modelo e de ferramenta deixa rastro com duração, tokens e custo, ligado à
revisão que a originou.

## 8. Testável sem rede

A lógica de negócio é testada com dublês de modelo, de vetores e de banco vetorial. Testes que
precisam do Weaviate ou do modelo real ficam em suítes separadas e declaradas.

## 9. Especificação antes do código

Nenhuma funcionalidade entra sem requisito numerado na especificação. Cada requisito funcional
tem ao menos um teste que cita o seu número, e um script confere isso.

## 10. Simplicidade e custo

Uma dependência só entra se fizer algo que não vale escrever. O modelo padrão é o mais barato
que resolve, e o custo por revisão é medido.

## Convenções

- Documentação, interface e dados em português do Brasil; identificadores de código em inglês.
- TypeScript estrito, módulos ES, Node.js 22.13 ou mais novo.
- Commits pequenos, um por etapa, com mensagem que diz o que mudou e por quê.
