# Histórico de versões — Sua Encruza

**Versão atual: v1.13.1** (2026-12-30). Versão em produção.

Esquema: MAIOR.MENOR.CORREÇÃO. A cada entrega sobe o número do meio (nova funcionalidade ou rodada de correções) ou o último (correção pontual).

## Totais desde o começo (v0.1.0 → v1.13.1)

- **134 alterações**: 76 defeitos corrigidos, 22 funcionalidades novas, 36 melhorias.
- 7 pendências conhecidas (abaixo).

| Versão | Data | Defeitos | Novos | Melhorias | Total |
|---|---|---|---|---|---|
| 0.1.0 | — | — | — | — | base recebida do Lovable (sem alterações) |
| 0.2.0 | 2026-12-07 | 5 | 3 | 1 | 9 |
| 0.3.0 | 2026-12-07 | 1 | 1 | 3 | 5 |
| 0.4.0 | 2026-12-07 | 2 | 3 | 2 | 7 |
| 0.5.0 | 2026-12-07 | 2 | 2 | 1 | 5 |
| 0.5.1 | 2026-12-07 | 2 | 0 | 2 | 4 |
| 0.6.0 | 2026-12-08 | 1 | 3 | 0 | 4 |
| 0.7.0 | 2026-12-08 | 5 | 0 | 1 | 6 |
| 0.7.1 | 2026-12-08 | 1 | 0 | 1 | 2 |
| 0.8.0 | 2026-12-08 | 3 | 0 | 1 | 4 |
| 0.9.0 | 2026-12-08 | 2 | 1 | 0 | 3 |
| 0.10.0 | 2026-12-08 | 9 | 2 | 2 | 13 |
| 1.10.0 | 2026-12-11 | 0 | 1 | 5 | 6 |
| 1.10.1 | 2026-12-12 | 4 | 2 | 2 | 8 |
| 1.10.2 | 2026-12-13 | 4 | 0 | 1 | 5 |
| 1.10.3 | 2026-12-17 | 2 | 0 | 1 | 3 |
| 1.10.4 | 2026-12-22 | 1 | 0 | 3 | 4 |
| 1.10.5 | 2026-12-24 | 2 | 0 | 1 | 3 |
| 1.10.6 | 2026-12-24 | 0 | 0 | 1 | 1 |
| 1.10.7 | 2026-12-24 | 1 | 0 | 0 | 1 |
| 1.10.8 | 2026-12-24 | 10 | 0 | 3 | 13 |
| 1.10.9 | 2026-12-24 | 1 | 0 | 0 | 1 |
| 1.11.0 | 2026-12-29 | 0 | 2 | 1 | 3 |
| 1.11.2 | 2026-12-29 | 1 | 0 | 0 | 1 |
| 1.11.3 | 2026-12-29 | 1 | 0 | 0 | 1 |
| 1.11.4 | 2026-12-29 | 6 | 0 | 1 | 7 |
| 1.11.5 | 2026-12-29 | 2 | 0 | 0 | 2 |
| 1.11.6 | 2026-12-30 | 3 | 0 | 1 | 4 |
| 1.11.7 | 2026-12-30 | 2 | 0 | 1 | 3 |
| 1.12.0 | 2026-12-30 | 0 | 1 | 0 | 1 |
| 1.13.0 | 2026-12-30 | 0 | 1 | 0 | 1 |
| 1.13.1 | 2026-12-30 | 3 | 0 | 1 | 4 |
| **Total** | | **68** | **20** | **33** | **121** |

## v1.13.1 — 2026-12-30 — Correções das pedreiras

- [Defeito] Um aterro sanitário (CDR Pedreira) aparecia como pedreira; aterros e locais de resíduos agora ficam fora do filtro
- [Defeito] Pedreira sem nome aberta pelos Favoritos perdia o aviso de que pode ser outro tipo de escavação
- [Defeito] A rota era sempre a pé, até para lugares distantes; agora o modo a pé só é pedido quando o GPS mostra a pessoa a até 3 km, e nos outros casos o Google Maps escolhe
- [Melhoria] Na lista, a pedreira sem nome diz onde fica, como "4,5 km a oeste de Porto Belo"

## v1.13.0 — 2026-12-30 — Pedreiras

- [Novo] Pontos de força ganhou o filtro Pedreira, com ícone próprio, a ligação com Xangô e um aviso de acesso e segurança antes do botão de rota

## v1.12.0 — 2026-12-30 — Cópia própria das encruzilhadas

- [Novo] Nas regiões com mais ruas do Brasil, as encruzilhadas vêm de uma cópia guardada no próprio app, sem depender dos servidores públicos; as outras regiões e qualquer falha da cópia continuam na busca ao vivo

## v1.11.7 — 2026-12-30 — Busca de encruzilhadas

- [Defeito] Uma falha passageira dos servidores de mapa já mostrava "A busca está temporariamente indisponível"; agora cada tentativa termina em 6 s e o app tenta de novo uma vez, sozinho
- [Defeito] Quando o nosso servidor falhava, o navegador consultava serviços externos direto e entregava o IP da pessoa; agora a consulta é só pelo servidor, sem o maps.mail.ru, e /privacidade cita os dois serviços usados
- [Melhoria] As regiões já buscadas ficam guardadas por 90 dias em vez de 30

## v1.11.6 — 2026-12-30 — Filtro, distâncias e nomes

- [Defeito] O filtro ativo ficava fora da tela ao voltar para Pontos de força ou recarregar; agora a faixa rola até ele e, se ele não achar nada, a tela diz quantos lugares de outros tipos há e oferece "Ver todos"
- [Defeito] A distância em linha reta e o tempo a pé pareciam os de uma rota; agora a tela diz "em linha reta" e "a partir de", também nas encruzilhadas
- [Defeito] Distâncias apareciam com ponto ("1.13 km"); agora usam vírgula em todo o app
- [Melhoria] Lugar sem nome não repete a distância no título, e o detalhe mostra o bairro quando o endereço traz um

## v1.11.5 — 2026-12-29 — Círculos do mapa

- [Defeito] Quando o mapa demorava a carregar, os círculos não apareciam e os ícones voltavam a ficar uns sobre os outros
- [Defeito] A marca do ponto de partida cobria o número do círculo mais próximo e impedia o toque nele

## v1.11.4 — 2026-12-29 — Correções do QA dos pontos de força

- [Defeito] Com a ficha de um lugar aberta, o botão voltar saía do mapa (ou do app); agora ele só fecha a ficha, também nas encruzilhadas e nos favoritos
- [Defeito] Em 10 e 20 km os ícones do mapa ficavam uns sobre os outros; agora os próximos viram um círculo com a quantidade, e tocar nele aproxima o mapa
- [Defeito] Piscinas, fontes, clubes, áreas verdes de condomínio e partes de cemitério apareciam como pontos de força, e algumas lagoas apareciam como rio
- [Defeito] Recarregar a página voltava para Encruzilhadas; agora o modo, o tipo de lugar e a distância escolhidos continuam
- [Defeito] Tocar em "São Paulo" e digitar "São Paulo" partiam de pontos diferentes, e as distâncias mudavam; agora cada cidade dos botões tem um ponto só, também ao reabrir pelo histórico
- [Defeito] Sem GPS, o ponto azul parecia a posição da pessoa; agora ele só aparece com o GPS, e o lugar buscado tem uma marca própria
- [Melhoria] A tela diz de onde saem as distâncias: sua localização ou o lugar buscado

## v1.11.3 — 2026-12-29 — Busca repetida ao abrir pelo histórico

- [Defeito] Abrir uma busca pelo histórico do Perfil procurava as encruzilhadas duas vezes, gastando à toa a fonte pública; agora procura uma vez

## v1.11.2 — 2026-12-29 — Pontos de força sem depender de servidores de fora

- [Defeito] A busca de pontos de força falhava porque os servidores públicos do mapa não respondiam; agora os lugares do Brasil vêm guardados no próprio app e a lista abre na hora

## v1.11.0 — 2026-12-29 — Pontos de força

- [Novo] Botão "Pontos de força" ao lado de "Encruzilhadas": cachoeiras, praias, minas de água, matas, lagos e lagoas, rios, mangues e cemitérios em até 5, 10 ou 20 km, com filtro por tipo e ícone próprio no mapa e na lista
- [Novo] Ficha do ponto de força com distância, como chegar, ligação mais comum ("Pode variar conforme a tradição") e cuidados no local; cemitério tem texto próprio sobre horário, regras e respeito
- [Melhoria] Favoritos, avaliações e compartilhamento também funcionam para os pontos de força

## v1.10.9 — 2026-12-24 — Raio de 500 m sem depender da fonte

- [Defeito] Com o Overpass fora do ar, o raio de 500 m falhava mesmo com a lista de 1 km já carregada; agora ele sai dessa lista, na hora, sempre que ela cobre os 500 m

## v1.10.8 — 2026-12-24 — Correções do relatório de QA

- [Defeito] O raio de 5 km sempre falhava: o app pedia ao Overpass todas as ruas de 80 km² para mostrar só as 200 encruzilhadas mais próximas; agora pede 1 km primeiro e só amplia quando faltam resultados. Sem resposta em 13 s, avisa
- [Defeito] Trocar o raio apagava a lista; agora ela fica na tela até a nova chegar e, se a busca falhar, o seletor volta ao raio que está sendo mostrado
- [Defeito] Voltar à aba Mapa refazia a busca; agora a lista volta na hora, e buscas já feitas abrem do aparelho enquanto atualizam
- [Defeito] "Limpar" não zerava pouca movimentação nem raio, e às vezes nem aparecia
- [Defeito] O botão "Localizar" cobria o "Diminuir zoom" do mapa
- [Defeito] Quem escrevia uma avaliação sem estar logado perdia o texto ao entrar; agora volta à mesma encruzilhada com o rascunho
- [Defeito] No tema escuro, botões com o mouse em cima ficavam com texto claro em fundo claro
- [Defeito] Os filtros se perdiam ao trocar de aba
- [Defeito] Detalhe aberto pelos Favoritos mostrava "—" em Distância e Tempo a pé; agora calcula pelo último local, ou esconde os dois
- [Defeito] Nome longo era cortado em Favoritos
- [Melhoria] Remover favorito ou avaliação mostra "Desfazer" por 5 s, e um toque duplo não remove dois
- [Melhoria] O aviso para entrar na conta tem o botão "Entrar" e volta à mesma encruzilhada
- [Melhoria] Leitores de tela: raio selecionado anunciado, botão "Fechar" em português e descrição no detalhe

## v1.10.7 — 2026-12-24 — Mapa em branco

- [Defeito] O mapa às vezes ficava em branco, com a lista funcionando, porque o app tentava desenhá-lo antes de o Google Maps terminar de carregar; agora espera o carregamento completo

## v1.10.6 — 2026-12-24 — Street View sem custo

- [Melhoria] O Street View passa a usar a versão incorporada do Google, que não é cobrada; continua virado para a esquina e avisando quando não há imagem, mas volta a mostrar um número de rua, que é aproximado (a legenda avisa)

## v1.10.5 — 2026-12-24 — Busca de endereço: falha do provedor não é mais "não encontrado"

- [Defeito] Quando o serviço de endereços falhava, o app dizia "Endereço não encontrado"; agora diz "Busca indisponível, tente de novo", e "não encontrado" só aparece quando o endereço realmente não existe
- [Defeito] Os botões de cidade dependiam do serviço de endereços e paravam junto com ele; agora usam posições fixas
- [Melhoria] O servidor registra no log o status e a mensagem de erro do serviço de endereços, sem a chave e sem o endereço buscado

## v1.10.4 — 2026-12-22 — Página inicial mais rápida

- [Defeito] O mapa do Google só começava a carregar depois da tela de abertura, e era ele o conteúdo principal que demorava; agora, para quem já tem uma posição, ele carrega junto com o app
- [Melhoria] Sem posição, o mapa parado do Brasil passa a ser um desenho leve do próprio app (claro e escuro); o Google Maps só é carregado quando há um lugar para mostrar
- [Melhoria] A tela de abertura conta o tempo desde o carregamento da página e não aparece de novo ao voltar para a aba Mapa; com o GPS permitido, o mapa já abre na última posição enquanto localiza
- [Melhoria] Digitar na busca, abrir filtros ou tocar em uma encruzilhada não redesenha mais todos os marcadores do mapa

## v1.10.3 — 2026-12-17 — Overpass fora do ar: timeout, mensagem de erro e dados salvos

- [Defeito] O tempo limite por servidor subiu de 20 s para 30 s: o maps.mail.ru respondeu uma consulta em 21 s e o app abortava antes de receber — a consulta permite 25 s, então o cliente tem que esperar mais que isso
- [Defeito] A mensagem de erro mostrava o texto de licença do OpenStreetMap em vez da causa real (o banco de dados do overpass.private.coffee estava fora do ar) e era cortada no meio; agora mostra o erro real, resumido por servidor
- [Melhoria] Quando o Overpass cai, o app mostra os últimos dados salvos no aparelho para áreas já buscadas, avisando que podem estar desatualizados, em vez de mostrar só o erro

## v1.10.2 — 2026-12-13 — Primeira impressão, desktop, contato e dados das ruas

- [Defeito] A política de privacidade publicava "[defina um e-mail de contato]"; agora mostra o e-mail real (suaencruza@gmail.com) como link, e um teste impede texto de modelo em qualquer página pública
- [Defeito] Sem posição (por exemplo, ao escolher "Buscar por endereço") a tela parecia quebrada: fundo vazio, "0 pontos" e botão apagado; agora mostra o mapa do Brasil, atalhos de cidades e "Como funciona", sem "0 pontos"
- [Defeito] No computador, a barra de navegação e o detalhe da encruzilhada ocupavam a tela toda e o conteúdo só 448 px; agora tudo fica no mesmo quadro centralizado
- [Defeito] Entradas de shopping, garagens e vias de acesso (como "Access to Shopping…") apareciam como encruzilhadas e como ruas; agora ficam de fora
- [Melhoria] Nomes de rua tratados (MAIÚSCULAS e espaços extras) e "via sem nome" passa a dizer o tipo da via ("via de serviço", "estrada de terra", "rua sem nome")

## v1.10.1 — 2026-12-12 — Localização no Instagram e compartilhamento

- [Defeito] A localização podia ficar até 70 s "Localizando…" sem nenhum erro quando o link era aberto no navegador do Instagram, Facebook ou TikTok (eles nunca respondem ao pedido); agora há um limite de cerca de 22 s que vale mesmo se o navegador nunca responder
- [Novo] Aviso quando o app abre dentro do Instagram, Facebook, Messenger, TikTok, Snapchat, LinkedIn ou Line: explica como abrir no Chrome ou no Safari e tem o botão "Copiar link"
- [Defeito] O pedido de permissão de localização continuava na frente da tela durante a espera e voltava depois de uma falha, escondendo o progresso e a busca; agora some enquanto procura e não reaparece
- [Melhoria] Sem localização, a tela mostra uma mensagem fixa com o motivo e o botão "Digitar o endereço", em vez de um aviso que some em poucos segundos
- [Defeito] A prévia do link no WhatsApp e em outros apps saía sem imagem; agora mostra o logo, o nome e o slogan (imagem 1200×630) em cartão grande, mantendo o título e o texto novos
- [Defeito] Contraste no modo claro: "Baixo", "Médio" e "Alto" (3,0 a 3,1:1) e o cinza secundário sobre cartões (4,3:1) ficavam abaixo do mínimo de 4,5:1; agora todos passam, nos dois temas
- [Melhoria] A página inicial ganha um título principal (h1) para leitores de tela e buscadores
- [Novo] Roteiro de teste de usabilidade para o QA (16 tarefas, notas de facilidade, escala SUS e critérios de gravidade), em docs/

## v1.10.0 — 2026-12-11 — Primeira versão em produção

- [Novo] Buscar por endereço direto no pedido de localização, sem precisar ativar o GPS
- [Melhoria] Pedido de localização mais curto: logo no topo, uma frase só e apenas o link da política de privacidade
- [Melhoria] Botão de permitir localização em vermelho, aviso de que o celular vai pedir permissão e logo animado enquanto procura
- [Melhoria] Botão "Filtros" agora fica logo abaixo do título "Encruzilhadas próximas", mais fácil de achar
- [Melhoria] Título e texto de compartilhamento do app atualizados
- [Melhoria] Versão 1.10.0 marca a entrada em produção

## v0.10.0 — 2026-12-08 — Reteste de QA + novo logo e animação

- [Novo] Novo logo (dois tridentes cruzados) em todo o app, nos ícones do app instalável, no favicon e na tela sem conexão
- [Novo] Animação de carregamento (o vídeo do logo, em loop e sem som) na abertura, nos Favoritos e no Perfil; sem animação para quem pede menos movimento no celular
- [Defeito] QA-04: a mesma esquina ainda aparecia duas vezes (T e Cruz da mesma avenida, versões com e sem "+1"); agora ruas em comum a até 90 m viram uma esquina só, e as sem nome a até 20 m
- [Defeito] N1: o filtro por tipo parecia quebrado (os três botões começavam marcados e tocar DESLIGAVA o tipo); agora tocar mostra só aquele tipo, os botões mostram quantos há de cada, e o contador diz "N de M"
- [Defeito] N2: depois de buscar um endereço a lista mantinha as distâncias antigas (uma busca antiga terminava depois e sobrescrevia a nova); agora só a busca mais recente vale e a lista mostra "Atualizando…"
- [Defeito] N3: mapa girado, inclinado e em branco depois de buscar um endereço; o mapa agora é plano e travado (sem girar nem inclinar) e se reajusta quando muda de tamanho (correção preventiva: não consegui reproduzir o defeito)
- [Defeito] N4: o bairro às vezes ficava "Região não identificada"; agora tenta de novo, lembra o resultado e tem o botão "Tentar de novo"
- [Defeito] N5: a aba Favoritos ficava vazia por segundos, sem indicador; agora mostra a animação de carregamento e lê a sessão salva, que é instantânea
- [Defeito] N6 e QA-03: o Perfil mostrava "Bem-vindo / Entrar ou cadastrar" mesmo com a pessoa logada; agora espera a sessão salva antes de decidir
- [Defeito] N7: "Cruzamento sem nome" não ajudava; agora diz "perto de Rua X" (rua com nome até 120 m)
- [Defeito] QA-01: o Street View mostrava um número de rua diferente do app; agora é um Street View próprio, sem o rótulo de endereço e virado para a esquina, que avisa quando não há imagem (com o modelo antigo como plano B)
- [Melhoria] QA-08: e-mail longo quebra a linha em @ e ponto, e não no meio de uma palavra
- [Melhoria] QA-09: o app começa a baixar o mapa do Google durante a tela de abertura e conecta cedo aos servidores do Google

## v0.9.0 — 2026-12-08 — Senha, e-mail cortado e abertura (QA-08, QA-09)

- [Novo] Recuperação de senha: "Esqueci minha senha" envia um link por e-mail e leva a uma tela para criar a nova senha, com aviso claro quando o link expirou
- [Defeito] QA-08: e-mail ou nome longo ficava cortado no Perfil; agora quebra a linha
- [Defeito] QA-09: a tela de abertura durava 1,4 s fixos; agora termina quando o mapa está pronto (no mínimo 0,6 s, no máximo 2,5 s)

## v0.8.0 — 2026-12-08 — QA rodada 2 (QA-03, QA-06, QA-07)

- [Defeito] QA-03: depois de cadastrar, o app ia ao Perfil como se estivesse tudo certo; agora fica na tela, avisa que é preciso confirmar o e-mail e oferece reenviar
- [Melhoria] QA-03: mensagens de login em português (e-mail ou senha incorretos, e-mail não confirmado, muitas tentativas) e aviso quando o e-mail já tem cadastro
- [Defeito] QA-06: o botão PROCURAR ENCRUZA não dava sinal de vida; agora mostra "Procurando…", avisa quantas encontrou e leva até a lista
- [Defeito] QA-07: os botões do mapa eram só ícones; agora têm texto (Localizar, Filtros), número de filtros ativos e descrição para leitores de tela

## v0.7.1 — 2026-12-08 — Mapa não assume mais São Paulo

- [Defeito] QA-09 (parte): sem GPS (permissão negada, "agora não", falha, sem HTTPS) o mapa abria em São Paulo e já procurava encruzilhadas lá; agora usa a última posição do aparelho ou pergunta a cidade
- [Melhoria] A última posição (GPS ou endereço buscado) fica guardada só no aparelho, sem ir ao servidor

## v0.7.0 — 2026-12-08 — QA rodada 1 (QA-01, QA-02, QA-04, QA-05)

- [Defeito] QA-01: endereço inconsistente. A esquina agora se identifica por "Rua A × Rua B", com bairro e cidade em vez de número de casa, e coordenadas exatas
- [Defeito] QA-01: a resposta atrasada do endereço sobrescrevia outro local aberto antes
- [Defeito] QA-02: "Entrar para avaliar" aparecia para usuário já logado
- [Defeito] QA-04: a lista mostrava só uma rua por item (parecia duplicado) e havia duplicatas reais da mesma esquina
- [Defeito] A lista mostrava 200 no contador mas só 50 itens: agora tem "Mostrar mais"
- [Melhoria] QA-05: indicador de carregamento do Street View e aviso de que o número de rua dele é aproximado

## v0.6.0 — 2026-12-08 — App instalável (PWA)

- [Novo] App instalável: manifesto, ícones (incluindo Android adaptável e iPhone) e atalhos
- [Novo] Tela "Sem conexão" (serviço que só atua quando está offline)
- [Novo] Cartão "Instalar na tela inicial" no Perfil, para Android e iPhone
- [Defeito] Tema escuro forçado no HTML e nas notificações, ignorando o tema do aparelho

## v0.5.1 — 2026-12-07 — Resiliência da busca (Overpass)

- [Defeito] Todas as buscas falhavam quando o servidor do app era barrado pelo Overpass (regressão do item 2): plano B direto do celular
- [Defeito] A lista de servidores tinha um duplicado (kumi e private.coffee são o mesmo serviço)
- [Melhoria] Erros do Overpass em XML viram mensagem legível, com o motivo de cada servidor
- [Melhoria] O servidor se identifica (User-Agent) nas chamadas ao Overpass

## v0.5.0 — 2026-12-07 — Movimento e privacidade (item 4)

- [Melhoria] "Pouca movimentação" em 3 níveis (baixo, médio, alto) por tipo de via, faixas, velocidade e proximidade de via movimentada
- [Novo] Distância até a via movimentada mais próxima e aviso de segurança em locais isolados
- [Defeito] O IP do usuário era enviado a um terceiro (ipapi.co) sem aviso, contradizendo o texto de privacidade
- [Defeito] O texto do pedido de localização não refletia o que o app faz
- [Novo] Página de política de privacidade (/privacidade), em rascunho para revisão

## v0.4.0 — 2026-12-07 — Avaliações, histórico e GPS (item 3)

- [Novo] Avaliação por estrelas com comentário (até 280 caracteres) na tela de detalhes
- [Novo] Denúncia de comentário e moderação (ocultar avaliação), exigência da Play Store para conteúdo de usuário
- [Melhoria] Banco endurecido: usuário só altera nota e comentário, limite de 280 caracteres, índice por local
- [Melhoria] Comentários anônimos: o identificador do autor não é exposto
- [Defeito] O histórico nunca era gravado (faltava aguardar a chamada ao banco)
- [Novo] Histórico sem repetições, com as 30 últimas, reabrir busca, remover item e limpar tudo
- [Defeito] Loop de GPS: a localização era pedida sem parar e sobrescrevia buscas por endereço

## v0.3.0 — 2026-12-07 — Cache no servidor (item 2)

- [Novo] Busca movida para o servidor, com cache no Supabase (tabela crossing_cache)
- [Melhoria] Cache por área de ~275 m + raio; a distância é recalculada para cada usuário
- [Melhoria] Se o Overpass cair, serve o último resultado guardado; se o banco cair, a busca continua
- [Defeito] Resposta incompleta do Overpass (HTTP 200 com aviso de erro) era tratada como "sem resultados"
- [Melhoria] Raio (500 m, 1 km, 5 km) e coordenadas validados no servidor

## v0.2.0 — 2026-12-07 — Detecção de encruzilhadas + cores (item 1)

- [Defeito] Detecção contava vias do mapa em vez de direções: cruzamentos em cruz e em T com rua contínua não eram encontrados
- [Defeito] Pontos fora do raio escolhido apareciam na lista
- [Defeito] Garagens, estacionamentos, vias privadas e rampas entravam como encruzilhadas
- [Defeito] A mesma esquina aparecia 2 ou mais vezes em avenidas com canteiro e rotatórias
- [Defeito] O nome da rua aparecia como tipo de via ("residential")
- [Melhoria] Consulta ao Overpass mais leve (coordenadas já na resposta) e com limite de tempo por servidor
- [Novo] Paleta "Pedra quente" com tema claro e escuro automáticos em todo o app
- [Novo] Mapa do Google com estilo claro e escuro e marcadores na nova paleta
- [Novo] Arquivo de tema reutilizável para a versão nativa (theme.ts)

## v0.1.0 — base

- Projeto recebido do Lovable (React + TanStack Start + Supabase), sem alterações.

## Pendências conhecidas

- Selo "Edit with Lovable" cobrindo a tela no celular: some nas configurações do projeto no Lovable (depende do plano), não é código
- Testar de ponta a ponta o e-mail de redefinição de senha no app publicado (depende do envio de e-mails e das URLs permitidas do login no projeto)
- Excluir a própria conta dentro do app (só é exigido na Play Store; fica para depois, já que o app segue na web)
- Revisar a política de privacidade com alguém que conheça a LGPD (o e-mail de contato já está definido)
- Retestar no navegador real: N3 (mapa plano após buscar endereço) e QA-01 (Street View sem rótulo de endereço), que não pude reproduzir nem ver funcionando aqui
- Limite do Overpass público: com muitos usuários, precisa de cache próprio ou dados próprios
- Retestar a localização dentro do Instagram, Facebook e TikTok em celular real: não pude abrir esses navegadores aqui
