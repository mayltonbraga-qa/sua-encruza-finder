# Reteste do Sua Encruza v1.11.7

30 de dez. de 2026 · @Maylton

Os 10 testes passaram, com ressalvas nos testes 8 e 10. A nota geral é 4 de 5: tudo funciona, mas uma das três buscas de encruzilhadas só deu certo na segunda tentativa.

- **Versão testada:** v1.11.7 · 2026-12-30, em [suaencruza.lovable.app](https://suaencruza.lovable.app/)
- **Login:** logado, a conta já estava aberta
- **Janela:** Chrome, área da página de 1225 × 870 px
- **Placar:** 10 passaram, 0 falharam, 0 não testados. No teste 10, as telas pequenas foram simuladas.

## Resultado por teste

| Nº | Teste | Resultado | O que foi visto |
| --- | --- | --- | --- |
| 1 | Filtro ativo visível | PASSOU | “Mangue” continuou marcado e visível, sem rolar, ao trocar de aba e ao recarregar (13 lugares, 20 km). |
| 2 | Filtro sem resultado | PASSOU | Apareceram “0 lugares”, “Há 68 lugares de outros tipos” e “Ver todos”. O botão mostrou 68 lugares e marcou “Todos”. |
| 3 | Distância e tempo a pé | PASSOU | Rio Tamanduateí: 629 m, “a partir de \~8 min”. Praça Clóvis Beviláqua × Rua Filipe de Oliveira: 100 m, “a partir de \~1 min”. |
| 4 | Lugares sem nome | PASSOU | Na lista, “Mina de água” com 1,93 km à direita. No detalhe, “Mina de água em Aclimação”. Não apareceu um caso sem bairro para conferir. |
| 5 | Distâncias em pt-BR | PASSOU | Nenhuma distância com ponto. A lista inteira de Lençóis foi conferida por texto; o resto, só nas telas abertas. |
| 6 | Busca de encruzilhadas | PASSOU | Uma das três buscas falhou na primeira tentativa, com a mensagem prevista. |
| 7 | Mapa | PASSOU | O círculo “18” aproximou o mapa e se dividiu em grupos menores e lugares soltos. O botão voltar fechou só o detalhe. |
| 8 | Favoritos | PASSOU, com ressalva | Eram 2 favoritos, foram a 4 e voltaram a 2. Os dois salvos continuaram após recarregar e abriram, sem distância no título. A ressalva é o título que muda (observação 1). |
| 9 | Privacidade | PASSOU | O texto cita overpass-api.de e overpass.private.coffee, diz que a consulta é só pelo servidor e sem o IP, e informa até 90 dias. |
| 10 | Fora do Brasil e telas pequenas | PASSOU, com ressalva | Lisboa: 0 lugares e “cobre só o Brasil”. Em 390 e 320 px, nada cortado nem rolagem lateral, mas em simulação. |

## Tempos da busca de encruzilhadas

Todas as buscas mostraram a lista ou uma mensagem clara em menos de 15 segundos.

| Busca | Resultado | Tempo (s) |
| --- | --- | --- |
| Copacabana, Rio de Janeiro | 130 pontos | 1,4 |
| Garanhuns, PE | “A busca está temporariamente indisponível. Tente novamente em instantes.” | 13,9 |
| Garanhuns, após “Tentar novamente” | 200 pontos | 5,2 |
| Passo Fundo, RS | 200 pontos | 4,3 |

Não apareceu nenhuma chamada do navegador para overpass-api.de, overpass.private.coffee ou maps.mail.ru. O registro de rede do Chrome se limpou algumas vezes, então as chamadas também foram registradas de dentro da página. O console não mostrou erros do app.

## Observações

Nenhum ponto abaixo contraria o resultado esperado dos testes.

1. **O título muda nos favoritos (gravidade baixa, visto em 1 de 1).**
   - **Passos:** no Rio, 20 km, “Mangue”, abrir o primeiro item, favoritar e abrir em “Favoritos”.
   - **No mapa:** “Mangue em Cidade Universitária”.
   - **Nos favoritos:** só “Mangue”, na lista e no detalhe, mesmo com o bairro já carregado logo abaixo.
2. **Garanhuns falhou na primeira tentativa (gravidade média, 1 de 2 tentativas).** É um problema já conhecido em regiões que ninguém buscou ainda.
3. **A página rola sozinha após “Tentar novamente” (gravidade baixa, visto 1 vez).** Ela desce até a lista, e o campo de busca sai da tela.
4. **O tempo a pé some em lugar distante.** O mangue a 6,4 km mostrou só a distância. Pode ser proposital.
5. **O botão de fechar encosta em “Pouca movimentação” em 320 px.** Também já era conhecido.

### Hipóteses, não confirmadas

- **Título nos favoritos:** o favorito guarda o nome original, sem o bairro.
- **Falha em Garanhuns:** o serviço público de mapa não respondeu a tempo. O navegador fez duas consultas de cerca de 6,5 s ao servidor do app antes do erro.

## Limites e efeitos do teste

- **Telas pequenas:** o Chrome não deixou a janela com menos de 500 px. O app foi testado em um quadro de 390 e 320 px dentro da aba, o que não substitui um celular real. Depois a janela voltou ao tamanho original.
- **Histórico de buscas:** as buscas do teste entraram no Perfil da conta usada. O app troca a data das repetidas e guarda só as 30 mais recentes, então alguma antiga pode ter saído.
- **Clique errado durante o teste:** após a rolagem da observação 3, uma encruzilhada de Garanhuns foi aberta sem querer. Ela foi fechada sem alterar nada, e a busca de Passo Fundo foi refeita.
