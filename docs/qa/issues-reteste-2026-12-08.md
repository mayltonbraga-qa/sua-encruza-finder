# Textos prontos — Issues do reteste de 08/12/2026 (v0.9.0)

Novos defeitos encontrados no reteste de 08/12/2026 da versão v0.9.0. Relatório completo: [relatorio-reteste-2026-12-08.md](./relatorio-reteste-2026-12-08.md).

## N1 — MÉDIA — O filtro por tipo não filtra a lista

Com "Cruz" ativo o contador caiu para 148 e com "Múltiplas" para 194 (de 200 sem filtro — valores incoerentes, pois a soma ultrapassa o total), mas a lista continuou mostrando itens de todos os tipos na mesma ordem.

**Esperado:** com um tipo selecionado, a lista mostra só itens daquele tipo, e o contador reflete a quantidade filtrada.

## N2 — MÉDIA — Busca por endereço nem sempre atualiza a lista na hora

A busca por "R. Henrique Coppi, 125" só passou a valer depois de sair e voltar ao mapa (o item mais próximo mudou de 18 m em Marechal Castelo Branco para 20 m em Ângelo Bombo × Henrique Coppi); a busca por "Rua Ângelo Bombo, 1105" só moveu o mapa, sem recalcular as distâncias até clicar em "PROCURAR ENCRUZA".

**Esperado:** após buscar um endereço, a lista recalcula as distâncias a partir do novo ponto imediatamente.

## N3 — MÉDIA — Mapa fica rotacionado/inclinado e em branco após buscar um endereço

Após buscar um endereço, o mapa ficou rotacionado/inclinado (~30°) com uma faixa branca diagonal sem tiles; ao arrastar, os tiles sumiram e o mapa ficou bege/vazio por mais de 5 s. Só voltou ao normal com recarregamento/navegação.

**Esperado:** após a busca, o mapa centraliza no endereço buscado, sem rotação e com os tiles carregados.

## N4 — BAIXA — O bairro nem sempre resolve

"Região não identificada" apareceu em dois detalhes e depois passou a mostrar "Loteamento Morro do Ouro" para o mesmo ponto.

**Esperado:** o bairro é resolvido de forma consistente para o mesmo ponto.

## N5 — BAIXA — Aba Favoritos sem indicador de carregamento

A aba Favoritos levou ~6 s para exibir os itens, sem nenhum indicador de carregamento (a página parecia vazia).

**Esperado:** exibir um indicador de carregamento enquanto os favoritos não aparecem.

## N6 — BAIXA — Perfil exibe "Bem-vindo / Entrar ou cadastrar" com sessão válida

O Perfil exibe brevemente "Bem-vindo / Entrar ou cadastrar" mesmo com sessão válida, até a sessão terminar de carregar.

**Esperado:** com sessão válida, o Perfil mostra o usuário logado sem passar pelo estado de visitante.

## N7 — BAIXA — Itens "via sem nome" e "Cruzamento sem nome" na lista

Itens "via sem nome" e "Cruzamento sem nome" aparecem na lista.

**Esperado:** pontos sem nome de rua recebem um rótulo útil (ex.: rua mais próxima) ou são filtrados da lista.
