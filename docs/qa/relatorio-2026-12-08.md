# Relatório de Teste de QA — Sua Encruza Finder

**Site testado:** https://sua-encruza-finder.lovable.app
**Data do teste:** 08/12/2026
**Testador:** Luke (Muse) — teste exploratório via navegador
**Escopo:** busca por localidades em Mogi Guaçu, SP; navegação por mapa, lista e detalhes; cadastro e login; publicação de comentário/avaliação; Favoritar e Compartilhar; layout mobile (~500 px).
**Dados usados:** apenas dados de teste. Conta descartável criada para o teste: usuário "Caminhante", e-mail qa.teste.20261208@mailinator.com. Nenhum dado real/pessoal foi utilizado.

## Resumo executivo

O fluxo principal do site funciona: a busca por Mogi Guaçu, SP retornou 200 encruzilhadas, o comentário/avaliação foi publicado e persistiu após reabertura, e Favoritar e Compartilhar funcionaram. Foram encontrados **9 defeitos: 1 alto, 1 alto/médio, 3 médios e 4 baixos**.

**Veredito: não liberar sem corrigir o defeito de alta severidade.** A inconsistência de endereço entre lista, detalhe e Street View atinge justamente o dado central do produto — o local exato da encruzilhada que o usuário vai procurar na rua.

## Localidades reais encontradas em Mogi Guaçu, SP

Busca realizada por "Mogi Guaçu, SP". Todas as ruas abaixo foram confirmadas como ruas reais no Google Maps, no bairro Lot. Morro do Ouro. Os endereços são transcritos exatamente como aparecem no site.

| # | Endereço (como aparece no site) | Tipo | Distância do centro da busca |
|---|----------------------------------|------|------------------------------|
| 1 | R. Henrique Coppi, 125 - Lot. Morro do Ouro, Mogi Guaçu - SP, 13840-061, Brasil | Encruzilhada em T (Rua Ângelo Bombo × Rua Henrique Coppi) | 70 m |
| 2 | Rua Ângelo Bombo, 1105 - Lot. Morro do Ouro, Mogi Guaçu - SP, 13840-062, Brasil | Encruzilhada em T | 70 m |
| 3 | Av. Marechal Castelo Branco, 1210 - Lot. Morro do Ouro, Mogi Guaçu - SP, 13840-060, Brasil | Encruzilhada em X | 340 m |

> **Atenção:** a localidade 2 (Rua Ângelo Bombo, 1105) está comprometida pelo defeito QA-01 — ao clicar nesse item da lista, o detalhe aberto foi o da encruzilhada Rua Ângelo Bombo × Rua Henrique Coppi, com endereço R. Henrique Coppi, 125. Recomenda-se verificar essa localidade presencialmente antes de confiar no endereço exibido.

## Comentário / avaliação — teste

- **Resultado: funcionou e persistiu.**
- Localidade testada: R. Henrique Coppi, 125.
- Avaliação publicada: 4 estrelas, com o texto exato *"Teste QA - comentário de teste, pode ignorar"*.
- Evidências: o site exibiu o toast "Obrigado pela avaliação", passou a mostrar "4,0 (1 avaliação)" e a seção "Sua avaliação" com o texto e os botões Remover/Atualizar. Ao fechar o detalhe e reabri-lo, o comentário continuava lá, com as 4 estrelas marcadas.
- O comentário de teste foi deixado publicado na localidade como evidência do teste.
- **Favoritar:** funcionou (toast "Salvo nos favoritos", botão virou "Salvo").
- **Compartilhar:** funcionou (toast "Link copiado").

## Defeitos encontrados

### QA-01 — ALTA — Endereço inconsistente entre lista, detalhe e Street View

- **Descrição:** a lista traz "R. Henrique Coppi, 125", mas ao abrir esse mesmo item o detalhe já mostrou "R. Henrique Coppi, 85" e o Street View indicou "145 R. Henrique Coppi". Em outra abertura, o detalhe mostrou 125 e o Street View, 145. O item "Rua Ângelo Bombo" da lista abre um detalhe cujo endereço é de outra rua (R. Henrique Coppi, 125).
- **Impacto:** o usuário não consegue confiar no número exato da encruzilhada — o dado central do produto.
- **Passos para reproduzir:** buscar "Mogi Guaçu, SP"; clicar em "R. Henrique Coppi, 125" na lista; comparar o endereço da lista, do detalhe e do Street View. Repetir com o item "Rua Ângelo Bombo".
- **Esperado:** lista, detalhe e Street View mostram o mesmo endereço e o mesmo ponto.

### QA-02 — ALTA/MÉDIA — "Entrar para avaliar" exibido mesmo com o usuário logado

- **Descrição:** ao abrir um detalhe, o formulário de avaliação aparece inicialmente como botão de login, embora o cabeçalho já mostre o usuário "Caminhante" logado. Só depois de rolar a página ou aguardar ele vira o formulário com o botão "Enviar".
- **Impacto:** o usuário logado pode achar que precisa entrar novamente e desistir de avaliar.
- **Esperado:** com sessão ativa, o formulário de avaliação aparece direto, sem o botão de login.

### QA-03 — MÉDIA — Pós-cadastro confuso

- **Descrição:** após criar a conta, o toast diz "Conta criada", mas o perfil ainda exibia "Entrar ou cadastrar" até a confirmação do e-mail. A primeira tentativa de login retornou "Email not confirmed" — a confirmação por e-mail é exigida antes do login.
- **Impacto:** o usuário pode achar que o cadastro falhou ou que já está logado, quando não está.
- **Esperado:** após o cadastro, informar claramente que é preciso confirmar o e-mail antes de entrar, e não exibir o estado "logado" antes disso.

### QA-04 — MÉDIA — Duplicatas na lista de resultados

- **Descrição:** as mesmas ruas aparecem várias vezes como itens distintos (ex.: Rua Henrique Coppi e Av. Marechal Castelo Branco repetidas com distâncias diferentes), entre os 200 resultados gerados, sem distinção clara entre os pontos.
- **Impacto:** lista poluída; o usuário não sabe qual item é o ponto correto.
- **Esperado:** cada encruzilhada aparece uma única vez, ou os itens duplicados trazem uma distinção visível (ex.: cruzamento diferente).

### QA-05 — MÉDIA — Street View carrega em branco/escuro por vários segundos

- **Descrição:** o Street View fica em branco/escuro por vários segundos antes de exibir a imagem, dando a impressão de área vazia ou quebrada.
- **Impacto:** o usuário pode achar que a localidade não tem imagem ou que o recurso está quebrado.
- **Esperado:** exibir um indicador de carregamento (spinner) enquanto a imagem não aparece.

### QA-06 — BAIXA — Botão "PROCURAR ENCRUZA" sem efeito visível

- **Descrição:** ao clicar no botão "PROCURAR ENCRUZA", nenhum efeito visível foi observado.
- **Impacto:** o usuário pode achar que o botão está quebrado.
- **Esperado:** o botão executa a busca ou exibe feedback (ex.: rola até os resultados).

### QA-07 — BAIXA — Filtros no topo da lista são apenas ícones, sem rótulo

- **Descrição:** os botões de filtro no topo da lista são apenas ícones, sem texto explicativo.
- **Impacto:** o usuário não sabe o que cada filtro faz sem clicar.
- **Esperado:** rótulos ou tooltips nos botões de filtro.

### QA-08 — BAIXA — Layout mobile: selo "Edit with Lovable" sobrepõe conteúdo

- **Descrição:** em janela de ~500 px de largura, o selo "Edit with Lovable" sobrepõe as estrelas de avaliação e parte da navegação inferior. No perfil, o e-mail aparece truncado ("qa.teste...@mailinator.c...").
- **Impacto:** conteúdo importante fica escondido ou ilegível no celular.
- **Esperado:** o selo não cobre elementos interativos; o e-mail é exibido por completo ou com quebra adequada.

### QA-09 — BAIXA — Carregamento inicial longo e localização padrão

- **Descrição:** a tela inicial "Preparando o mapa..." é longa, e a busca pode demorar alguns segundos exibindo "Buscando encruzilhadas…". O site abre por padrão na Praça da Sé, São Paulo, e não na localização do usuário.
- **Impacto:** primeira impressão lenta; o usuário precisa buscar a própria cidade manualmente.
- **Esperado:** carregamento mais rápido (ou com feedback claro) e, quando permitido, abrir na localização do usuário.

## Observações

- O cadastro bloqueia e-mails de exemplo: qa.teste.20261208@example.com foi rejeitado com "Não use emails de exemplo como example.com. Use um email válido." — validação correta; o teste precisou de um e-mail descartável real (Mailinator).
- O mapa é Google Maps com Street View.
- Limitações do teste: não foram testados envio de novas localidades, edição/exclusão de avaliações, recuperação de senha, nem o comportamento com a conta em outros navegadores.

## Recomendação

Corrigir o QA-01 (endereço inconsistente) e o QA-02 ("Entrar para avaliar" com usuário logado) antes de divulgar o site, e retestar. Os demais defeitos podem entrar em uma segunda rodada de correções.
