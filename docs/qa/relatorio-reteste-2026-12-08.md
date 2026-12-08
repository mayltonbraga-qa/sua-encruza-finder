# Relatório de Reteste de QA — Sua Encruza Finder (v0.9.0)

**Site testado:** https://sua-encruza-finder.lovable.app
**Versão no ar:** Sua Encruza v0.9.0 · 2026-12-08 (rodapé do site)
**Data do reteste:** 08/12/2026, 13h37–13h57
**Testador:** Luke (Muse) — reteste via navegador
**Escopo:** reteste dos 9 defeitos do relatório de 08/12/2026 (QA-01 a QA-09); teste de mapa com clique em marcador e abertura no Google Maps; busca pelos 3 endereços de Mogi Guaçu, SP; Favoritar e Compartilhar; layout mobile (~500 px).
**Dados usados:** login feito com a conta Google pessoal do usuário (mayltonbraga@gmail.com), autorizada por ele durante o teste. Comentário de teste publicado com essa conta: 5 estrelas, texto exato *"Teste QA - comentário de teste, pode ignorar"*. A conta de teste "Caminhante" (qa.teste.20261208@mailinator.com) não foi usada neste reteste.

## Resumo executivo

As correções principais funcionam: avaliar com usuário logado, Street View, botão "PROCURAR ENCRUZA" e filtros com rótulos foram corrigidos. Mas restam defeitos visíveis ao usuário: duplicatas na lista (QA-04, sem correção), selo "Edit with Lovable" ainda sobrepondo a navegação no mobile (QA-08, parcial) e 7 novos defeitos — entre eles o filtro por tipo que não filtra (N1), a lista que não atualiza após busca por endereço (N2) e o mapa que gira/fica em branco após a busca (N3).

**Veredito: não liberar.** Corrigir QA-04 e os novos defeitos médios N1, N2 e N3 antes de divulgar o site, e retestar.

## Reteste dos defeitos anteriores

| ID | Severidade original | Status no reteste |
|----|---------------------|-------------------|
| QA-01 | Alta | Parcialmente corrigido |
| QA-02 | Alta/Média | Corrigido |
| QA-03 | Média | Parcialmente corrigido |
| QA-04 | Média | Continua |
| QA-05 | Média | Corrigido |
| QA-06 | Baixa | Corrigido |
| QA-07 | Baixa | Corrigido (com ressalva — ver N1) |
| QA-08 | Baixa | Parcialmente corrigido |
| QA-09 | Baixa | Parcialmente corrigido |

### QA-01 — ALTA — Endereço inconsistente entre lista, detalhe e Street View — PARCIALMENTE CORRIGIDO

- **O que melhorou:** a lista agora mostra cruzamentos ("Rua Ângelo Bombo × Rua Henrique Coppi") e o detalhe aberto corresponde ao item clicado (mesmo título, ponto exato -22.36817, -46.94396, bairro "Loteamento Morro do Ouro, Mogi Guaçu - SP"). A rota gerada pelo app resolveu o destino para "Oficial de Registro de Imóveis, R. Henrique Coppi, 125 - Morro do Ouro, Mogi Guaçu - SP, 13840-061".
- **O que resta:** o Street View ainda exibe o número 145 ("145 R. Henrique Coppi"), mas o app agora avisa: "o número de rua que o Street View exibe é aproximado. O ponto exato é o do mapa."
- **Esperado:** lista, detalhe e Street View mostram o mesmo endereço e o mesmo ponto.

### QA-02 — ALTA/MÉDIA — "Entrar para avaliar" exibido mesmo com o usuário logado — CORRIGIDO

- **Evidência:** com a conta Google logada, o formulário aparece de imediato no detalhe (sem "Entrar para avaliar", sem rolar/esperar) e o envio funcionou: 5 estrelas + comentário "Teste QA - comentário de teste, pode ignorar" na encruzilhada Rua Ângelo Bombo × Rua Henrique Coppi, exibindo "Sua avaliação" com botões Remover/Atualizar; a média passou para 5.0 (2).
- **Observação:** além do comentário de teste, permanece nesse mesmo local uma avaliação anônima de 5 estrelas sem comentário, feita na primeira parte desta sessão antes do login.

### QA-03 — MÉDIA — Pós-cadastro confuso — PARCIALMENTE CORRIGIDO

- **O que melhorou:** login com Google entrou sem erro de "Email not confirmed"; o Perfil mostra nome "Màylton Bragà", e-mail e botão "Sair", com histórico de buscas.
- **O que resta:** persiste um flash breve de "Bem-vindo / Entrar ou cadastrar" enquanto a sessão carrega (visto 2 vezes). O fluxo de cadastro por e-mail/confirmação não foi retestado (não foi criada conta nova).

### QA-04 — MÉDIA — Duplicatas na lista de resultados — CONTINUA

- **Descrição:** o mesmo cruzamento aparece duas vezes com distâncias diferentes, mesmo com os sufixos "+1"/"+2": "Avenida Nove de Abril × Rua Dorival Bueno +1" 234 m e sem sufixo 236 m; "Avenida Marechal Castelo Branco × Avenida Nove de Abril" 247 m (T) e "+1" 311 m (Cruz — até o tipo difere); "Praça Padre Armani × Rua Chico de Paula" e "+1"; "Cruzamento sem nome" 334 m e 341 m.
- **Impacto:** lista poluída; o usuário não sabe qual item é o ponto correto.

### QA-05 — MÉDIA — Street View carrega em branco/escuro por vários segundos — CORRIGIDO

- **Evidência:** carregou em ~5 s nas duas aberturas de detalhe (foto da rua visível; breve "Carregando Street View…" antes).

### QA-06 — BAIXA — Botão "PROCURAR ENCRUZA" sem efeito visível — CORRIGIDO

- **Evidência:** agora refaz a busca com feedback visível ("PROCURANDO…" e aviso "93 encruzilhadas encontradas em até 500 m").

### QA-07 — BAIXA — Filtros no topo da lista são apenas ícones, sem rótulo — CORRIGIDO (com ressalva)

- **Evidência:** o painel tem rótulos: "Cruz", "T", "Múltiplas"; raio "500 m", "1 km", "5 km"; e "Apenas locais com pouca movimentação". O raio funciona (1 km = 200 pontos; 500 m = 96/93).
- **Ressalva:** o filtro por tipo não filtra a lista — ver defeito novo N1.

### QA-08 — BAIXA — Layout mobile: selo "Edit with Lovable" sobrepõe conteúdo — PARCIALMENTE CORRIGIDO

- **O que melhorou:** em desktop (1920 px) o selo não sobrepõe nada e pode ser fechado (tem X). O e-mail no Perfil com a conta Google coube inteiro em uma linha em 500 px.
- **O que resta:** em ~500 px o selo CONTINUA sobrepondo o ícone "Perfil" da navegação inferior e o botão "Compartilhar" dentro do detalhe (também cobre parte do texto do formulário de avaliação). Com o e-mail mais longo da conta de teste, ele quebrava no meio da palavra em desktop ("...mailinator.co / m").

### QA-09 — BAIXA — Carregamento inicial longo e localização padrão — PARCIALMENTE CORRIGIDO

- **O que melhorou:** o app não abre mais na Praça da Sé: pede a localização ("Onde você está?") antes de mostrar o mapa.
- **O que resta:** a tela inicial "Preparando o mapa..." durou ~5 s; as buscas levam 5–13 s, mas mostram progresso. "Usar minha localização" com a permissão negada neste navegador exibiu aviso claro: "Permissão de localização negada — Ative no cadeado ao lado do endereço e tente novamente." (o caminho de sucesso da geolocalização não pôde ser verificado aqui porque o navegador negou a permissão).

## Teste de mapa — PASSOU

- Marcador clicado diretamente no mapa abriu o detalhe correto ("Rua João Persinotti × Rua Nestor Armani +1", ponto -22.36570, -46.94479).
- "Ver no Google Maps" abriu o Google Maps em nova aba no Street View correto: "145 R. Henrique Coppi, Mogi Guaçu, São Paulo", coordenadas @-22.3682259,-46.9439922.
- "Abrir rota no Google Maps" abriu a rota a pé até o destino -22.3681729,-46.9439644 (o mesmo ponto do app).

## Busca pelos 3 endereços (Mogi Guaçu, Lot. Morro do Ouro) — TODOS EXISTEM

- "Rua Ângelo Bombo, 1105": o mapa centralizou na R. Ângelo Bombo (o geocodificador retornou a rua sem o número; cruzamento mais próximo a 55 m).
- "Av. Marechal Castelo Branco, 1210": cruzamento mais próximo a 18 m ("Av. Marechal Castelo Branco × Av. Nove de Abril +1").
- "R. Henrique Coppi, 125": resolvido a 20 m do cruzamento Ângelo Bombo × Henrique Coppi (ver N2 sobre o atraso na atualização da lista).
- Favoritar e Compartilhar funcionam com e sem login ("Salvo nos favoritos", "Link copiado"); o favorito salvo com a conta Google aparece na aba Favoritos (junto a um favorito pré-existente do usuário em Itaim Bibi, São Paulo).

## Novos defeitos encontrados

### N1 — MÉDIA — O filtro por tipo não filtra a lista

- **Descrição:** com "Cruz" ativo o contador caiu para 148 e com "Múltiplas" para 194 (de 200 sem filtro — valores incoerentes, pois a soma ultrapassa o total), mas a lista continuou mostrando itens de todos os tipos na mesma ordem.
- **Impacto:** o usuário aplica um filtro e nada muda na lista — parece quebrado.
- **Esperado:** com um tipo selecionado, a lista mostra só itens daquele tipo, e o contador reflete a quantidade filtrada.

### N2 — MÉDIA — Busca por endereço nem sempre atualiza a lista na hora

- **Descrição:** a busca por "R. Henrique Coppi, 125" só passou a valer depois de sair e voltar ao mapa (o item mais próximo mudou de 18 m em Marechal Castelo Branco para 20 m em Ângelo Bombo × Henrique Coppi); a busca por "Rua Ângelo Bombo, 1105" só moveu o mapa, sem recalcular as distâncias até clicar em "PROCURAR ENCRUZA".
- **Impacto:** a lista mostra distâncias do ponto anterior, não do endereço buscado.
- **Esperado:** após buscar um endereço, a lista recalcula as distâncias a partir do novo ponto imediatamente.

### N3 — MÉDIA — Mapa fica rotacionado/inclinado e em branco após buscar um endereço

- **Descrição:** após buscar um endereço, o mapa ficou rotacionado/inclinado (~30°) com uma faixa branca diagonal sem tiles; ao arrastar, os tiles sumiram e o mapa ficou bege/vazio por mais de 5 s. Só voltou ao normal com recarregamento/navegação.
- **Impacto:** o mapa — a tela principal do app — fica inutilizável logo após uma busca.
- **Esperado:** após a busca, o mapa centraliza no endereço buscado, sem rotação e com os tiles carregados.

### N4 — BAIXA — O bairro nem sempre resolve

- **Descrição:** "Região não identificada" apareceu em dois detalhes e depois passou a mostrar "Loteamento Morro do Ouro" para o mesmo ponto.
- **Esperado:** o bairro é resolvido de forma consistente para o mesmo ponto.

### N5 — BAIXA — Aba Favoritos sem indicador de carregamento

- **Descrição:** a aba Favoritos levou ~6 s para exibir os itens, sem nenhum indicador de carregamento (a página parecia vazia).
- **Esperado:** exibir um indicador de carregamento enquanto os favoritos não aparecem.

### N6 — BAIXA — Perfil exibe "Bem-vindo / Entrar ou cadastrar" com sessão válida

- **Descrição:** o Perfil exibe brevemente "Bem-vindo / Entrar ou cadastrar" mesmo com sessão válida, até a sessão terminar de carregar.
- **Esperado:** com sessão válida, o Perfil mostra o usuário logado sem passar pelo estado de visitante.

### N7 — BAIXA — Itens "via sem nome" e "Cruzamento sem nome" na lista

- **Descrição:** itens "via sem nome" e "Cruzamento sem nome" aparecem na lista.
- **Impacto:** qualidade dos dados do mapa; o usuário não sabe onde é o ponto.
- **Esperado:** pontos sem nome de rua recebem um rótulo útil (ex.: rua mais próxima) ou são filtrados da lista.

## Recomendação

Corrigir o QA-04 (duplicatas) e os novos defeitos médios N1 (filtro por tipo), N2 (lista desatualizada após busca) e N3 (mapa rotacionado/em branco) antes de divulgar o site, e retestar. QA-01, QA-03, QA-08 e QA-09 estão parcialmente corrigidos e podem entrar na mesma rodada.
