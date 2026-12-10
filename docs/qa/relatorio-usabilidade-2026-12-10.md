# Relatório de Usabilidade / UX — Sua Encruza

**App:** https://suaencruza.lovable.app/
**Data:** 10/12/2026
**Rodada:** testes como usuário novo, sem login, em desktop e viewport estreita (~655 px; o app usa coluna fixa de ~420 px)
**Cobertura:** buscar endereço → lista → detalhe → mapa → rota no Google Maps; filtros; abas Favoritos/Perfil; primeira impressão e rótulos
**Não testado:** busca por endereço inválido/inexistente; "Usar minha localização" (exigiria permissão de geolocalização); fluxos com login (favoritar, avaliar) — apenas registrados pelo aviso exibido. Nenhum comentário ou avaliação foi publicado.

## Veredito geral

O app está usável e o fluxo principal funciona. Duas correções da rodada anterior se confirmam: o filtro por tipo agora funciona e as duplicatas não se reproduziram. Mas há **3 problemas de severidade alta** que prejudicam a experiência: abrir o painel de Filtros desconfigura o mapa, a busca falha de forma intermitente deixando resultados desatualizados na tela, e a primeira busca é muito lenta sem indicação de progresso. Recomendação: corrigir os itens de severidade Alta antes de considerar a rodada encerrada; os demais são ajustes de polimento.

## O que está bom

- Primeira impressão clara: título "Sua Encruza", subtítulo "Encontre a encruzilhada perfeita para sua oferenda" e botões em português correto; fica óbvio o que o app faz.
- Filtro por tipo funciona instantaneamente e reflete os números (ex.: Mogi Guaçu: Cruz 54, T 140, Múltiplas 6, somando 200; filtro "Cruz" mostrou só itens Cruz). Contadores e selo com nº de filtros ativos ajudam.
- Filtro "Apenas locais com pouca movimentação" funciona (39 de 200 em Mogi Mirim, contagens atualizadas para Cruz 11 / T 27 / Múltiplas 1).
- Marcador do mapa abre o detalhe certo (testado: "Rua Joaquim Firmino × Rua Tuiuti", 83 m, -22.43085,-46.95740) e "Abrir rota no Google Maps" abre o destino correto (R. Chico de Paula, 374, Mogi Guaçu, coordenadas -22.3669804,-46.9430197, modo a pé).
- Detalhe completo e claro: tipo, distância, vias, coordenadas, Street View, Favoritar/Compartilhar/Rota. Favoritar sem login exibe aviso claro ("Entre para salvar favoritos — Toque em Perfil para entrar").
- Favoritos e Perfil sem login: estados vazios limpos ("Entre para salvar favoritos", "Bem-vindo / Entrar ou cadastrar / Login é opcional"), carregamento instantâneo, sem flash de tela de usuário logado.
- Resultados da busca são preservados ao trocar de aba (Mapa → Favoritos → Perfil → Mapa manteve Mogi Mirim).
- Busca exibe feedback de carregamento ("Buscando encruzilhadas…" / "PROCURANDO…").

## Problemas encontrados

### U1 — [ALTA] Abrir o painel "Filtros" faz o mapa saltar para a visão de todo o estado de SP
**Onde:** tela Mapa, com resultados carregados.
**Reproduzir:** buscar "Mogi Mirim, SP" (mapa em nível de rua, 200 pontos) → clicar em "Filtros".
**Resultado:** o mapa passa a exibir o estado inteiro (Ribeirão Preto, Bauru, Franca, Piracicaba visíveis), marcadores somem e o ponto azul fica longe de Mogi Mirim; o zoom errado persiste mesmo após aplicar filtros. É uma regressão na linha do N3 (mapa desconfigurado após interação).
**Sugestão:** preservar centro/zoom ao abrir/fechar o painel e ao redimensionar o contêiner do mapa.

### U2 — [ALTA] Busca falha de forma intermitente e deixa a lista desatualizada (N2 persiste)
**Onde:** busca por endereço.
**Reproduzir:** buscar "Mogi Guaçu, SP" (funciona, 200 pontos) → trocar o campo para "Mogi Mirim, SP" → Buscar. Na primeira tentativa, após ~25 s, apareceu o erro "Erro ao consultar o mapa. Tente novamente em instantes. Servidor: Overpass indisponível (overpass-api.de: HTTP 521; overpass.private.coffee: servidor devolveu erro (OSM3S Response…); Direto: e is not iterable" — e a lista/mapa continuaram exibindo os resultados antigos de Mogi Guaçu enquanto o campo já mostrava Mogi Mirim, sem nenhuma marca de "resultado desatualizado". A segunda tentativa funcionou (200 pontos em Mogi Mirim).
**Sugestão:** em caso de erro, invalidar/marcar os resultados antigos, mostrar mensagem em linguagem simples com botão "Tentar novamente" e esconder detalhes técnicos (Overpass, HTTP 521, "e is not iterable").

### U3 — [ALTA] Primeira busca muito lenta, sem indicação de progresso
**Onde:** busca por endereço.
**Resultado:** a primeira busca ("Mogi Guaçu, SP") levou cerca de 30–40 s até exibir a lista, mostrando apenas "Buscando…" e um spinner, sem progresso ou estimativa.
**Sugestão:** reduzir o tempo (cache, endpoint mais rápido) ou mostrar progresso/etapas ("Localizando endereço… consultando vias…").

### U4 — [MÉDIA] Selo "Edit with Lovable" sobrepõe a aba "Perfil" em viewport estreita (QA-08 persiste)
**Onde:** barra inferior de navegação.
**Resultado:** em viewport de ~655 px o selo cobre o rótulo "Perfil"; em ~926 px ele fica colado ao lado do rótulo, sem sobrepor.
**Sugestão:** remover o selo em produção (configuração do Lovable) ou reposicioná-lo para não cobrir a navegação.

### U5 — [MÉDIA] Botão "PROCURAR ENCRUZA" é enganoso e desfaz a paginação
**Onde:** abaixo do contador "200 pontos" na lista.
**Resultado:** o botão não busca nada: apenas rola a página até a lista — e, ao clicar, a lista expandida ("Mostrar mais", 150 itens carregados) voltou para 50 itens ("Mostrar mais (150 restantes)").
**Sugestão:** renomear para "Ver lista" (ou remover, pois a lista já está logo abaixo) e preservar a quantidade já carregada.

### U6 — [MÉDIA] Filtro de tipo é perdido ao trocar de aba
**Onde:** Mapa → Favoritos/Perfil → Mapa.
**Resultado:** com o filtro "Cruz" ativo, ao sair e voltar, os resultados de Mogi Mirim foram mantidos, mas o filtro voltou para "todos os tipos".
**Sugestão:** preservar o estado dos filtros na navegação entre abas.

### U7 — [MÉDIA] Muitos itens "via sem nome" (N7 persiste)
**Onde:** lista e detalhe.
**Exemplos em Mogi Mirim:** "Rua Coronel Leitão × via sem nome", "Rua Angelino Mariotoni × via sem nome", "Rua Venezia × via sem nome" (vários). O usuário não consegue identificar o local pelo nome.
**Sugestão:** substituir por uma referência útil (ex.: "via sem nome — próximo à Rua X" ou "ver no Street View") ou agrupar/ocultar vias sem nome.

### U8 — [BAIXA] Títulos truncados com "…" e "+1"/"+2" sem explicação
**Onde:** lista e detalhe.
**Exemplos:** "Rua Albertina da Rocha Campos × Rua Al…", "Praça Rui Barbosa × Rua Riachuelo +1", "Rua Caiapo × Rua Joaquim Firmino +1". O "+1" (via adicional?) não é explicado em lugar nenhum.
**Sugestão:** quebrar o título em duas linhas ou mostrar todas as vias no detalhe e trocar "+1" por "+1 via" com tooltip.

### U9 — [BAIXA] Street View escurece/apaga ao rolar o detalhe
**Onde:** detalhe da encruzilhada, seção "Visualização da rua".
**Resultado:** o panorama carregou, mas ao rolar a folha do detalhe a área ficou preta (só restaram as setas de navegação).
**Sugestão:** corrigir o re-render/redimensionamento do panorama ao rolar.

### U10 — [BAIXA] Ícone de "limpar busca" parece um sinal de proibido
**Onde:** campo de busca após a pesquisa.
**Resultado:** o ícone à esquerda do campo muda de bússola para um círculo vermelho com barra (ⓧ), que se lê como erro/proibição.
**Sugestão:** usar um "×" neutro de limpar.

### U11 — [BAIXA] Botão flutuante "Localizar" sobrepõe o texto de ajuda e duplica o botão central
**Onde:** tela inicial vazia e mapa.
**Resultado:** há dois botões "Usar minha localização" (um central e um flutuante "Localizar"), e o flutuante cobre parte do texto "Digite sua cidade… ou use a localização do aparelho".
**Sugestão:** manter só um botão na tela vazia e posicionar o flutuante sem cobrir textos.

### U12 — [BAIXA] Flash "Carregando…" no botão de avaliação do detalhe
**Onde:** detalhe, seção "Avaliações".
**Resultado:** ao abrir, o botão exibe "Carregando…" (desabilitado) e só depois vira "Entrar para avaliar". É transitório, mas é um micro-flash de estado de carregamento.
**Sugestão:** exibir "Entrar para avaliar" direto quando não há sessão.

### U13 — [BAIXA] Dados com erros de grafia/inconsistência
**Onde:** lista.
**Exemplos:** "Rua Rio Grando de Sul" (deveria ser "Grande") e "Rua Itororo" vs "Rua Itororó" (mesma rua com e sem acento, a 731 m uma da outra, parecendo duplicata). Provêm da base de vias (OSM).
**Sugestão:** normalizar ou sinalizar para correção na fonte.

### U14 — [BAIXA] Troca de aba mostra brevemente o conteúdo da aba anterior
**Onde:** Favoritos → Perfil.
**Resultado:** a URL mudou para /perfil e o título ainda era "Favoritos" por ~1 s, com o conteúdo antigo visível.
**Sugestão:** mostrar esqueleto/loading na transição.

## Status dos problemas conhecidos da rodada de 08/12

| Defeito | Status nesta rodada |
|---|---|
| QA-04 duplicatas | Não reproduzido — nenhum título duplicado nos 150 primeiros itens de Mogi Mirim nem nos 50 primeiros de Mogi Guaçu |
| N1 filtro por tipo | Corrigido — filtra corretamente e atualiza contagens |
| N2 busca nem sempre atualiza a lista | Persiste (parcial) — funciona na maioria das vezes, mas na falha do servidor a lista fica desatualizada (U2) |
| N3 mapa girado/em branco após busca | Não reproduzido na busca — o mapa centralizou corretamente nas duas cidades; porém há variante nova: abrir Filtros desconfigura o zoom (U1) |
| N5 Favoritos lenta sem indicador | Não reproduzido sem login — a aba abre instantaneamente com estado vazio; não foi possível testar com favoritos salvos (rodada sem login) |
| N6 perfil piscando com sessão válida | Não testável nesta rodada (sem login); sem login a tela de Perfil é estável, sem flash |
| N7 "via sem nome" | Persiste (U7) |
| QA-08 selo Lovable sobrepondo botões no mobile | Persiste em viewport estreita (U4) |

## Resumo

- **14 problemas:** 3 de severidade alta (U1, U2, U3), 4 médios (U4–U7), 7 baixos (U8–U14).
- **Corrigidos desde 08/12:** QA-04 (duplicatas), N1 (filtro por tipo).
- **Persistem:** N2 (parcial), N7, QA-08.
- **Novos:** U1 (mapa desconfigura ao abrir Filtros), U3 (primeira busca lenta), U5, U6, U8–U14.
- Nenhum login foi feito e nenhum comentário ou avaliação foi publicado nesta rodada.
