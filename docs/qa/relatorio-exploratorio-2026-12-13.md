# Sua Encruza — testes exploratórios das cinco áreas

**Execução:** 13/12/2026. **Relatório finalizado:** 15/12/2026, após confirmação do escopo.
**Versão:** 1.10.1. **Revisão explorada:** e7a642b.
**Ambiente:** prévia local em Chromium, desktop 1280×1800 e celular emulado 375×812.
**Sessões:** visitante e usuário conectado com sessão real autorizada do solicitante.

## Resultado

As cinco áreas confirmadas pelo usuário foram exploradas: busca, mapa, detalhe da encruza, favoritos e login. A cobertura é parcial, não uma aprovação geral para publicação.

A busca por Mogi Guaçu exibiu resultados sem um segundo clique; o filtro Cruz funcionou; o detalhe correspondeu ao título da lista, com seções recolhidas e três ações na mesma linha. “Como chegar” abriu o destino para caminhada em nova aba e enviou um evento sem dados do destino. O Perfil reconheceu a sessão conectada; abrir a tela de entrada estando conectado redirecionou ao Perfil.

Foram reproduzidos quatro achados: confirmação falsa ao remover favorito quando a exclusão falha, avisos de chave duplicada nos resultados, perda do filtro após troca de aba e detalhes técnicos na mensagem de falha de busca. Não foi estabelecido quando esses problemas foram introduzidos; alguns já constavam dos relatórios anteriores.

Nenhuma correção no comportamento do aplicativo ou publicação foi feita nesta auditoria.

## Missões e método

1. Explorar busca e filtros, com visitante e conectado em desktop/celular, para descobrir duplicação, atualização incorreta e falhas de integração.
2. Explorar mapa após busca/filtros/detalhes nas quatro condições, para descobrir perda de posição e falhas visuais.
3. Explorar detalhe e ações nas quatro condições, para descobrir divergência de identidade, cortes e interferência da medição na rota.
4. Explorar favoritos como visitante e conectado, com leitura real e falhas isoladas, para descobrir exigência incorreta de login e confirmação falsa de exclusão.
5. Explorar entrada/cadastro/recuperação e redirecionamento de sessão existente nos dois tamanhos, para descobrir confusão de sessão nas integrações com Perfil/Mapa.

Foi uma exploração assistida por verificações automatizadas com missões fornecidas pelo solicitante, não um estudo de usabilidade com participantes humanos. As execuções foram curtas; não houve uma sessão contínua de 45–90 minutos. Correções de seletores nos scripts não alteraram o aplicativo.

## Cobertura

| Área | Visitante, desktop e celular | Conectado, desktop e celular | Limites |
|---|---|---|---|
| Busca | Consentimento curto, alternativa por endereço com foco, busca real, filtro Cruz e limpar | Mesmo fluxo; escritas de histórico interceptadas | Cache aquecido; sem GPS físico, busca fria ou várias cidades |
| Mapa | Capturas após busca e filtros | Capturas após busca e filtros | Google rejeitou localhost: imagens, zoom, arraste e marcadores não aprovados |
| Detalhe | Identidade, seções fechadas, ações juntas, rota, copiar e exigência de login ao favoritar | Identidade, seções fechadas, ações juntas, rota e copiar | Destino externo interceptado; Street View e gravação de avaliações não validados |
| Favoritos | Exigência de conta e acesso à entrada | Leitura real; exclusão com resposta 500 e item fictício | Inclusão/persistência e exclusão reais não testadas |
| Login | Alternância entre entrada, cadastro e recuperação | Perfil reconhece sessão; entrada redireciona ao Perfil | Sessão restaurada, não login digitado; sem OAuth ou envio de e-mails |

O desktop preserva a apresentação mobile-first. Celular significa tamanho emulado em Chromium, não aparelho Android/iPhone físico.

## Achados

### EX-01 — Favoritos confirma exclusão que falhou

**Severidade:** média. **Sessão:** conectada. **Reproduzido:** desktop e celular.

1. Abrir Favoritos com um único item fictício retornado por uma resposta de teste.
2. Interceptar a exclusão e responder HTTP 500, sem alterar dados reais.
3. Tocar em Remover.
4. Observar “Removido” e “Ainda sem favoritos.”.
5. Recarregar: o item reaparece.

**Esperado:** manter o item e comunicar que não foi possível remover.
**Observado:** confirmação de sucesso e remoção local apesar da falha.

Todos os pedidos de favoritos dessa reprodução foram interceptados; nenhum favorito pessoal foi removido. A função `remove` em `src/routes/favoritos.tsx` não verifica o erro retornado antes de atualizar a lista.

**Ideia de regressão:** simular falha de exclusão e exigir item preservado e mensagem de erro. Correção e verificação do teste antes/depois da correção ficaram fora desta auditoria.

### EX-02 — Avisos de chave duplicada nos resultados

**Severidade:** média, por risco de identidade dos itens. **Reproduzido:** quatro combinações.

1. Escolher buscar por endereço numa sessão nova.
2. Buscar Mogi Guaçu SP.
3. Selecionar Cruz, limpar, abrir detalhe e alternar abas.
4. Conferir os erros registrados pelo navegador.

**Observado:** React reportou chave duplicada `2225666333`; a última matriz registrou quatro avisos por sessão visitante e três por sessão conectada. Os 50 rótulos da primeira página não eram repetidos na checagem inicial.

**Limite:** o aviso não comprova que o usuário viu dois lugares iguais; não foi demonstrada omissão visual nem identificada a origem dos registros duplicados. Relaciona-se ao QA-04 histórico, sem prova de introdução recente.

**Ideia de regressão:** verificar unicidade de IDs nas respostas reais/cache e durante atualização da lista; investigar a origem dos dados antes de alterar a apresentação.

### EX-03 — Filtro se perde entre Mapa e Favoritos

**Severidade:** média. **Reproduzido:** visitante em desktop e celular.

1. Buscar Mogi Guaçu SP.
2. Abrir filtros e selecionar Cruz.
3. Ir a Favoritos e voltar a Mapa.
4. Abrir filtros novamente.

**Esperado proposto:** manter a seleção durante ida e volta entre abas.
**Observado:** o centro reaparece, mas Cruz volta a não selecionado.

Problema semelhante já foi documentado como U6 no relatório de 10/12. Não é uma regressão nova atribuída a esta versão.

**Ideia de regressão:** preservar seleção entre abas e conferir lista/contador ao retornar. Confirmar a regra de persistência antes de corrigir.

### EX-04 — Erro de consulta expõe detalhes técnicos

**Severidade:** baixa para clareza da mensagem; risco adicional de interpretação dos resultados anteriores. **Reproduzido:** visitante em desktop e celular, com falha simulada.

1. Fazer uma busca real bem-sucedida.
2. Interceptar a próxima consulta de cruzamentos e o fallback Overpass para simular indisponibilidade total.
3. Tocar em Procurar Encruza.
4. Observar a mensagem e os resultados.

**Observado:** mensagem principal em português, mas descrição com “Servidor: … || Direto: …” e falhas técnicas; os 50 itens anteriores continuam iguais e o contador volta ao estado comum, sem indicação persistente de tentativa malsucedida.

Preservar resultados anteriores pode ser válido; o risco é não diferenciá-los de resultados recém-atualizados. Este teste repetiu a mesma posição, não demonstrou resultados de cidade errada. Depois de remover a simulação, uma nova busca real respondeu nos dois tamanhos.

Relacionado ao U2 anterior, sem prova de introdução recente.

**Ideia de regressão:** limitar detalhes técnicos ao diagnóstico e distinguir a última busca bem-sucedida de uma atualização que falhou.

## Bloqueios e verificações não feitas

- Google Maps registrou `RefererNotAllowedMapError`; a captura mostrou “Ops! Algo deu errado.” em localhost. Isso comprova restrição dessa origem, não uma falha no endereço publicado. Mapa e Street View exigem reteste numa origem autorizada.
- “Como chegar” foi verificado pelo destino correto da URL e abertura de nova aba, com destino externo interceptado. Não foi validado o cálculo real da rota nem chegada.
- A sessão conectada foi restaurada e confirmada no Perfil. Não foi feito login por senha, cadastro real, OAuth Google, alteração de senha ou envio de e-mails.
- Não foram gravadas avaliações/comentários nem incluídos/removidos favoritos reais. Escritas do histórico foram interceptadas nas buscas conectadas, mantendo leitura real.
- Não foram feitos testes físicos de GPS, rede móvel, navegador do Instagram, Safari ou instalação PWA.
- Os 17 scripts existentes `tests/*.test.ts` passaram durante a auditoria. Não cobrem todos os achados exploratórios.
- O item usado no cenário de exclusão era explicitamente fictício. Nenhum conteúdo comercial do app foi inventado.
- As capturas e os scripts temporários foram inspecionados durante as execuções; não estão anexados a este relatório após a pausa do ambiente. O registro abaixo resume as saídas verificadas nesta conversa.

## Registro resumido da sessão

Horários UTC em 13/12/2026; subtraia três horas para UTC−3. NOTE = observação verificada; BUG = falha/aviso reproduzido; RISK = limitação ou risco, não garantia de defeito novo.

| UTC | Sessão | Tag | Observação |
|---|---|---|---|
| 14:25:30 | Início da última matriz | NOTE | Quatro combinações: visitante/conectado e desktop/celular |
| 14:25:46 | Conectado desktop | NOTE | Busca real concluída em aproximadamente 1 s; 50 itens na primeira página |
| 14:25:47 | Conectado desktop | NOTE | Cruz selecionado: 50 itens da primeira página, todos com tipo Cruz |
| 14:25:48 | Conectado desktop | NOTE | Detalhe corresponde à lista; ações juntas; rota abre e emite um evento vazio |
| 14:25:50 | Conectado desktop | NOTE | Favoritos reais carregam sem pedido de login |
| 14:25:51 | Conectado desktop | NOTE | Abrir entrada já conectado redireciona ao Perfil |
| 14:25:55 | Conectado celular | NOTE | Busca real e filtro Cruz funcionam |
| 14:25:57 | Conectado celular | NOTE | Rota e reconhecimento de sessão confirmados |
| 14:25:59 | Conectado celular | BUG | Três avisos de chave duplicada; Google bloqueia imagens na origem local |
| 14:26:56 | Falha de favoritos, desktop | BUG | Exclusão 500 simulada aparece como sucesso; item reaparece ao recarregar |
| 14:26:58 | Falha de favoritos, celular | BUG | Mesmo falso sucesso reproduzido |
| 14:27:04 | Falha de busca, desktop | BUG | Mensagem técnica e 50 itens antigos preservados |
| 14:27:05 | Recuperação, desktop | NOTE | Nova busca real responde após retirar a simulação |
| 14:27:08 | Falha de busca, celular | BUG | Mesmo comportamento reproduzido |
| 14:27:09 | Recuperação, celular | NOTE | Nova busca real responde |
| 14:27:15 | Navegação, desktop | BUG | Cruz perde seleção após Favoritos → Mapa |
| 14:27:19 | Navegação, celular | BUG | Mesmo reset de filtro reproduzido |

A última matriz durou aproximadamente 32 segundos; as reproduções dirigidas adicionais ocorreram entre 14:26:56 e 14:27:19. Total: quatro combinações principais e seis sessões dirigidas, quatro achados únicos e um bloqueio de ambiente. O tempo restante foi dedicado à leitura, investigação e documentação, não à navegação de um usuário real.

## Encerramento

Prioridade sugerida: corrigir a confirmação falsa de favoritos; investigar chaves duplicadas; decidir persistência dos filtros; simplificar erro e sinalizar último resultado válido. São recomendações, não alterações executadas.

Retestes pendentes: mapa/Street View em origem autorizada, GPS físico, inclusão/persistência real de favoritos com conta descartável, login por senha/OAuth e e-mails. Não foram agendados automaticamente. As cinco áreas foram confirmadas pelo solicitante em 15/12/2026.