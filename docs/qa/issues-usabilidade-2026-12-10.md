# Textos prontos — Issues da rodada de usabilidade/UX de 10/12/2026

Novos defeitos encontrados na rodada de usabilidade/UX de 10/12/2026, testada como usuário novo, sem login, no link novo https://suaencruza.lovable.app/ (desktop e viewport estreita ~655 px). Relatório completo: [relatorio-usabilidade-2026-12-10.md](./relatorio-usabilidade-2026-12-10.md).

## U1 — ALTA — Abrir o painel "Filtros" faz o mapa saltar para a visão de todo o estado de SP

Buscar "Mogi Mirim, SP" (mapa em nível de rua, 200 pontos) e clicar em "Filtros": o mapa passa a exibir o estado inteiro (Ribeirão Preto, Bauru, Franca, Piracicaba visíveis), os marcadores somem e o ponto azul fica longe de Mogi Mirim. O zoom errado persiste mesmo após aplicar os filtros. É uma regressão na linha do N3 (mapa desconfigurado após interação).

**Esperado:** preservar centro e zoom ao abrir/fechar o painel e ao redimensionar o contêiner do mapa.

## U2 — ALTA — Busca falha de forma intermitente e deixa a lista desatualizada (N2 persiste)

Buscar "Mogi Guaçu, SP" (funciona, 200 pontos), trocar o campo para "Mogi Mirim, SP" e buscar. Na primeira tentativa, após ~25 s, apareceu o erro "Erro ao consultar o mapa. Tente novamente em instantes. Servidor: Overpass indisponível (overpass-api.de: HTTP 521; overpass.private.coffee: servidor devolveu erro (OSM3S Response…); Direto: e is not iterable" — e a lista/mapa continuaram exibindo os resultados antigos de Mogi Guaçu enquanto o campo já mostrava Mogi Mirim, sem nenhuma marca de "resultado desatualizado". A segunda tentativa funcionou (200 pontos em Mogi Mirim).

**Esperado:** em caso de erro, invalidar/marcar os resultados antigos, mostrar mensagem em linguagem simples com botão "Tentar novamente" e esconder detalhes técnicos (Overpass, HTTP 521, "e is not iterable").

## U3 — ALTA — Primeira busca muito lenta, sem indicação de progresso

A primeira busca ("Mogi Guaçu, SP") levou cerca de 30–40 s até exibir a lista, mostrando apenas "Buscando…" e um spinner, sem progresso ou estimativa.

**Esperado:** reduzir o tempo (cache, endpoint mais rápido) ou mostrar progresso/etapas ("Localizando endereço… consultando vias…").

## U4 — MÉDIA — Selo "Edit with Lovable" sobrepõe a aba "Perfil" em viewport estreita (QA-08 persiste)

Em viewport de ~655 px o selo cobre o rótulo "Perfil" na barra inferior de navegação; em ~926 px ele fica colado ao lado do rótulo, sem sobrepor.

**Esperado:** remover o selo em produção (configuração do Lovable) ou reposicioná-lo para não cobrir a navegação.

## U5 — MÉDIA — Botão "PROCURAR ENCRUZA" é enganoso e desfaz a paginação

O botão, abaixo do contador "200 pontos" na lista, não busca nada: apenas rola a página até a lista — e, ao clicar, a lista expandida ("Mostrar mais", 150 itens carregados) voltou para 50 itens ("Mostrar mais (150 restantes)").

**Esperado:** renomear para "Ver lista" (ou remover, pois a lista já está logo abaixo) e preservar a quantidade já carregada.

## U6 — MÉDIA — Filtro de tipo é perdido ao trocar de aba

Com o filtro "Cruz" ativo, ao sair do Mapa para Favoritos/Perfil e voltar, os resultados de Mogi Mirim foram mantidos, mas o filtro voltou para "todos os tipos".

**Esperado:** preservar o estado dos filtros na navegação entre abas.

## U7 — MÉDIA — Muitos itens "via sem nome" (N7 persiste)

Exemplos em Mogi Mirim: "Rua Coronel Leitão × via sem nome", "Rua Angelino Mariotoni × via sem nome", "Rua Venezia × via sem nome" (vários). O usuário não consegue identificar o local pelo nome.

**Esperado:** substituir por uma referência útil (ex.: "via sem nome — próximo à Rua X" ou "ver no Street View") ou agrupar/ocultar vias sem nome.

## U8 — BAIXA — Títulos truncados com "…" e "+1"/"+2" sem explicação

Exemplos: "Rua Albertina da Rocha Campos × Rua Al…", "Praça Rui Barbosa × Rua Riachuelo +1", "Rua Caiapo × Rua Joaquim Firmino +1". O "+1" (via adicional?) não é explicado em lugar nenhum.

**Esperado:** quebrar o título em duas linhas ou mostrar todas as vias no detalhe e trocar "+1" por "+1 via" com tooltip.

## U9 — BAIXA — Street View escurece/apaga ao rolar o detalhe

No detalhe da encruzilhada, seção "Visualização da rua": o panorama carregou, mas ao rolar a folha do detalhe a área ficou preta (só restaram as setas de navegação).

**Esperado:** corrigir o re-render/redimensionamento do panorama ao rolar.

## U10 — BAIXA — Ícone de "limpar busca" parece um sinal de proibido

Após a pesquisa, o ícone à esquerda do campo de busca muda de bússola para um círculo vermelho com barra (ⓧ), que se lê como erro/proibição.

**Esperado:** usar um "×" neutro de limpar.

## U11 — BAIXA — Botão flutuante "Localizar" sobrepõe o texto de ajuda e duplica o botão central

Há dois botões "Usar minha localização" (um central e um flutuante "Localizar"), e o flutuante cobre parte do texto "Digite sua cidade… ou use a localização do aparelho".

**Esperado:** manter só um botão na tela vazia e posicionar o flutuante sem cobrir textos.

## U12 — BAIXA — Flash "Carregando…" no botão de avaliação do detalhe

Ao abrir o detalhe, o botão exibe "Carregando…" (desabilitado) e só depois vira "Entrar para avaliar". É transitório, mas é um micro-flash de estado de carregamento.

**Esperado:** exibir "Entrar para avaliar" direto quando não há sessão.

## U13 — BAIXA — Dados com erros de grafia/inconsistência

Exemplos: "Rua Rio Grando de Sul" (deveria ser "Grande") e "Rua Itororo" vs "Rua Itororó" (mesma rua com e sem acento, a 731 m uma da outra, parecendo duplicata). Provêm da base de vias (OSM).

**Esperado:** normalizar ou sinalizar para correção na fonte.

## U14 — BAIXA — Troca de aba mostra brevemente o conteúdo da aba anterior

De Favoritos para Perfil: a URL mudou para /perfil e o título ainda era "Favoritos" por ~1 s, com o conteúdo antigo visível.

**Esperado:** mostrar esqueleto/loading na transição.
