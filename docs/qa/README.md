# QA — Sua Encruza Finder

Testes de qualidade do site [Sua Encruza Finder](https://suaencruza.lovable.app), feitos para quem procura encruzilhadas em Mogi Guaçu, SP, para oferendas espirituais.

Os relatórios ficam versionados junto com o código, para que cada defeito possa ser rastreado até a versão testada.

## Relatórios

| Data | Escopo | Veredito |
|------|--------|----------|
| 08/12/2026 | Busca em Mogi Guaçu, SP; cadastro/login; comentário/avaliação; Favoritar e Compartilhar; mobile (~500 px) | **Não liberar sem corrigir o QA-01** (endereço inconsistente) |
| 08/12/2026 | Reteste v0.9.0: QA-01 a QA-09; teste de mapa e Google Maps; busca pelos 3 endereços | **Não liberar** — QA-04 continua; novos N1, N2 e N3 (médios) |
| 10/12/2026 | Usabilidade/UX sem login: rótulos, navegação, busca, filtros, mapa, abas; desktop e viewport estreita (~655 px) | **Corrigir os 3 altos (U1–U3)** — Filtros desconfigura o mapa, busca falha deixando resultado velho, primeira busca 30–40 s sem progresso |
| 13/12/2026 | Exploratório v1.10.1, visitante e conectado: busca, mapa, detalhe, favoritos e login; desktop e celular emulado | **Cobertura parcial, sem aprovação geral** — 4 achados (EX-01 a EX-04); mapa e Street View não validados |
| 30/12/2026 | Reteste v1.11.7, logado: filtros, distâncias, busca de encruzilhadas, mapa, favoritos, privacidade; telas de 390 e 320 px simuladas | **10 de 10 testes passaram**, com ressalvas nos testes 8 e 10; nota 4 de 5 |

- Relatório completo: [relatorio-2026-12-08.md](./relatorio-2026-12-08.md)
- Reteste completo: [relatorio-reteste-2026-12-08.md](./relatorio-reteste-2026-12-08.md)
- Usabilidade/UX completa: [relatorio-usabilidade-2026-12-10.md](./relatorio-usabilidade-2026-12-10.md)
- Exploratório completo: [relatorio-exploratorio-2026-12-13.md](./relatorio-exploratorio-2026-12-13.md)
- Reteste v1.11.7 completo: [relatorio-reteste-2026-12-30.md](./relatorio-reteste-2026-12-30.md)

## Defeitos (resumo)

| ID | Severidade | Defeito |
|----|-----------|---------|
| QA-01 | Alta | Endereço inconsistente entre lista, detalhe e Street View (125 / 85 / 145); item "Rua Ângelo Bombo" abre detalhe de outra rua |
| QA-02 | Alta/Média | "Entrar para avaliar" exibido mesmo com o usuário logado |
| QA-03 | Média | Pós-cadastro confuso: perfil mostra "Entrar ou cadastrar" até confirmar o e-mail |
| QA-04 | Média | Duplicatas na lista de resultados |
| QA-05 | Média | Street View carrega em branco/escuro por vários segundos |
| QA-06 | Baixa | Botão "PROCURAR ENCRUZA" sem efeito visível |
| QA-07 | Baixa | Filtros no topo da lista são só ícones, sem rótulo |
| QA-08 | Baixa | Mobile: selo "Edit with Lovable" sobrepõe conteúdo; e-mail truncado no perfil |
| QA-09 | Baixa | Carregamento inicial longo; abre por padrão na Praça da Sé, não na localização do usuário |

Cada defeito tem o detalhamento completo (passos para reproduzir e comportamento esperado) no relatório e deve virar uma Issue neste repositório — ver [issues-2026-12-08.md](./issues-2026-12-08.md) para os textos prontos.

## Reteste v0.9.0 — 08/12/2026

| ID | Severidade | Status |
|----|-----------|--------|
| QA-01 | Alta | Parcialmente corrigido |
| QA-02 | Alta/Média | Corrigido |
| QA-03 | Média | Parcialmente corrigido |
| QA-04 | Média | Continua |
| QA-05 | Média | Corrigido |
| QA-06 | Baixa | Corrigido |
| QA-07 | Baixa | Corrigido (com ressalva — ver N1) |
| QA-08 | Baixa | Parcialmente corrigido |
| QA-09 | Baixa | Parcialmente corrigido |
| N1 | Média | Novo — filtro por tipo não filtra a lista |
| N2 | Média | Novo — busca por endereço nem sempre atualiza a lista na hora |
| N3 | Média | Novo — mapa fica rotacionado/inclinado e em branco após buscar um endereço |
| N4 | Baixa | Novo — bairro nem sempre resolve ("Região não identificada") |
| N5 | Baixa | Novo — aba Favoritos sem indicador de carregamento |
| N6 | Baixa | Novo — Perfil exibe "Bem-vindo / Entrar ou cadastrar" com sessão válida |
| N7 | Baixa | Novo — itens "via sem nome" e "Cruzamento sem nome" na lista |

Textos prontos para as Issues dos novos defeitos: [issues-reteste-2026-12-08.md](./issues-reteste-2026-12-08.md).

## Usabilidade/UX — 10/12/2026

| ID | Severidade | Status |
|----|-----------|--------|
| QA-04 | Média | Não reproduzido nesta rodada |
| N1 | Média | Corrigido — filtro por tipo filtra corretamente |
| N2 | Média | Persiste (parcial) — virou U2 |
| N3 | Média | Não reproduzido na busca; variante nova em U1 |
| N5 | Baixa | Não reproduzido sem login |
| N6 | Baixa | Não testável sem login |
| N7 | Baixa | Persiste — virou U7 |
| QA-08 | Baixa | Persiste em viewport estreita — virou U4 |
| U1 | Alta | Novo — abrir "Filtros" desconfigura o mapa (zoom para o estado inteiro de SP) |
| U2 | Alta | Novo — busca falha e deixa resultado velho na tela, com detalhe técnico no erro |
| U3 | Alta | Novo — primeira busca leva 30–40 s sem indicação de progresso |
| U4 | Média | Novo — selo "Edit with Lovable" sobrepõe a aba "Perfil" em viewport estreita |
| U5 | Média | Novo — botão "PROCURAR ENCRUZA" engana e desfaz a paginação |
| U6 | Média | Novo — filtro de tipo é perdido ao trocar de aba |
| U7 | Média | Novo — muitos itens "via sem nome" |
| U8 | Baixa | Novo — títulos truncados com "…" e "+1" sem explicação |
| U9 | Baixa | Novo — Street View escurece/apaga ao rolar o detalhe |
| U10 | Baixa | Novo — ícone de "limpar busca" parece sinal de proibido |
| U11 | Baixa | Novo — botão flutuante "Localizar" sobrepõe texto de ajuda e duplica o botão central |
| U12 | Baixa | Novo — flash "Carregando…" no botão de avaliação do detalhe |
| U13 | Baixa | Novo — erros de grafia/inconsistência nos dados ("Rio Grando de Sul", "Itororo" vs "Itororó") |
| U14 | Baixa | Novo — troca de aba mostra brevemente o conteúdo da aba anterior |

Textos prontos para as Issues dos novos defeitos: [issues-usabilidade-2026-12-10.md](./issues-usabilidade-2026-12-10.md).

## Como testar de novo (reteste)

1. Buscar "Mogi Guaçu, SP" e conferir se lista, detalhe e Street View mostram o mesmo endereço.
2. Com usuário logado, abrir um detalhe e verificar se o formulário de avaliação aparece direto.
3. Criar conta nova e verificar se a mensagem de confirmação de e-mail é clara.
4. Repetir o comentário de teste numa localidade e confirmar que persiste após reabrir.

## Evidências

As evidências estão descritas em cada relatório. Não há prints guardados nesta pasta.

Este repositório é público: não inclua e-mails, nomes ou outros dados pessoais nos relatórios.
