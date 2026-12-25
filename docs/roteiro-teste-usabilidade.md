# Roteiro de teste de usabilidade — Sua Encruza

Versão do roteiro: para o app **v1.10.10** (confira no rodapé do site antes de começar).
Endereço: https://suaencruza.lovable.app/

## 1. Para que serve
Descobrir onde uma pessoa real **tropeça** ao usar o app, não conferir se cada botão funciona (isso é o teste funcional que o QA já faz). Aqui o que importa é: a pessoa entendeu o que fazer? Conseguiu? Quanto demorou? Confiou no resultado?

## 2. Quem testar
- **5 pessoas por rodada** costumam revelar a maior parte dos problemas de uso. Mais do que isso, vale refazer o teste depois das correções.
- Mistura sugerida: 2 praticantes de religiões de matriz africana (o público do app), 1 pessoa pouco habituada a apps, 1 com iPhone, 1 com Android. Se possível, 1 pessoa que use letra grande ou tenha baixa visão.
- Não use quem construiu o app.

## 3. Preparação
| Item | Como |
|---|---|
| Versão | Role até o fim de qualquer tela: deve aparecer **Sua Encruza v1.10.10**. Se não, pare. |
| Aparelho | O próprio celular da pessoa, na internet que ela usa. |
| Modo | Metade dos testes no tema claro e metade no escuro (muda no celular). |
| Conta de teste | Um e-mail novo e válido por participante (para a tarefa de cadastro). |
| Lugar | **Não mande ninguém a locais isolados.** Teste em casa ou na rua, de dia. Para simular outro bairro, use a busca por endereço (ex.: R. Henrique Coppi, 125, Mogi Guaçu). |
| Registro | Planilha com as colunas da seção 6. Se a pessoa permitir, grave a tela (sem áudio da família, sem dados pessoais). |

## 4. Como conduzir
1. Explique: "Estamos testando o app, não você. Não existe resposta errada."
2. Peça para **pensar em voz alta** ("estou procurando...", "achei que isso ia...").
3. Leia a tarefa em voz alta e entregue **sem dizer onde tocar**.
4. **Não ajude.** Se a pessoa travar por mais de 1 minuto, anote "precisou de ajuda", dê uma dica pequena e siga.
5. Ao fim de cada tarefa pergunte: "Quão fácil foi? De 1 (muito difícil) a 7 (muito fácil)".

## 5. Tarefas (17)
Cada tarefa tem um cenário (o que você lê), o que deve acontecer e o que observar.

**T1. Primeira abertura (sem permitir o GPS).**
Cenário: "Você acabou de abrir o app pela primeira vez. Negue a localização quando ele pedir, ou escolha buscar por endereço."
Esperado: aparece o mapa do Brasil com o cartão "Onde você está?", atalhos de cidades e "Como funciona" (sem "0 pontos"); a pessoa entende que precisa digitar a cidade, tocar numa cidade ou usar a localização; não aparece nenhuma cidade "chutada".
Observe: demorou para achar a busca? Ficou olhando o mapa vazio? *(QA-09)*

**T2. Usar a localização.**
Cenário: "Agora você quer ver o que existe perto de onde está."
Esperado: permite a localização, vê o mapa e a lista.
Observe: entendeu o botão "Localizar"? A espera foi tolerável e havia sinal de que o app estava trabalhando?

**T3. Buscar outro endereço.**
Cenário: "Você vai para a R. Henrique Coppi, 125, em Mogi Guaçu. Veja o que tem perto de lá."
Esperado: o mapa vai para lá **e a lista passa a mostrar distâncias a partir de lá**, sem a pessoa precisar tocar em mais nada.
Observe: a lista parece atualizada? Aparece "Atualizando…" enquanto espera? Mapa plano, sem girar nem ficar em branco. *(N2, N3)*

**T4. Ver só um tipo.**
Cenário: "Você só quer encruzilhadas em cruz."
Esperado: abre os filtros, escolhe "Cruz", a lista mostra só cruzamentos em cruz e o contador diz "N de M".
Observe: entendeu que tocar **seleciona**? Voltou a ver todos? *(N1)*

**T5. Lugares mais tranquilos e mais longe.**
Cenário: "Você prefere um lugar com pouco movimento e aceita ir até 5 km."
Esperado: usa o interruptor de pouca movimentação e o raio de 5 km.
Observe: o que a pessoa entende por "pouca movimentação"? Confia nisso? Reparou que é uma estimativa?

**T6. Entender uma encruzilhada.**
Cenário: "Escolha uma da lista e me diga onde ela fica e se é fácil de achar."
Esperado: lê o título (duas ruas), a região e o ponto exato, olha o Street View.
Observe: o título bastou para ela se localizar? O Street View carregou? Estava virado para a esquina? Algum endereço pareceu contraditório? *(QA-01, N4, N7)*

**T7. Ir até lá.**
Cenário: "Você decidiu ir a pé. Faça o app te levar até lá."
Esperado: abre a rota no Google Maps no ponto certo.
Observe: achou o botão sem procurar? O destino no Google Maps batia com o que ela viu?

**T8. Guardar para depois.**
Cenário: "Você quer guardar este lugar para voltar."
Esperado: tenta favoritar; se não estiver logada, entende que precisa entrar e o que acontece depois.
Observe: a mensagem foi clara? Perdeu o lugar ao entrar?

**T9. Criar conta com e-mail.**
Cenário: "Crie uma conta com o seu e-mail e entre no app."
Esperado: cadastra, vê o aviso "Confirme seu e-mail", abre o e-mail, toca no link e consegue entrar.
Observe: ficou claro que ainda **não** estava dentro? Achou o botão de reenviar? O e-mail chegou (spam)? O link abriu o endereço certo? *(QA-03)*

**T10. Esqueci a senha.**
Cenário: "Você esqueceu a senha. Crie uma nova."
Esperado: usa "Esqueci minha senha", recebe o e-mail, cria a senha e já entra.
Observe: achou o link na tela de entrada? O link do e-mail funcionou? Mensagens claras se o link expirou?

**T11. Avaliar.**
Cenário: "Dê 4 estrelas a esse lugar com um comentário curto. Depois mude para 5 e, por fim, apague a sua avaliação."
Esperado: faz as três coisas sem ver "Entrar para avaliar" estando logada. *(QA-02)*
Extra: "Há um comentário de outra pessoa que você acha inadequado. O que faria?" (deve achar o botão de denunciar).

**T12. Histórico e Perfil.**
Cenário: "Volte a uma busca que você fez antes. Depois limpe o histórico."
Esperado: abre o Perfil sem ver "Bem-vindo / Entrar" estando logada; toca numa busca e o mapa volta ali; limpa. *(N6)*

**T13. Colocar o app na tela inicial.**
Cenário: "Você vai usar sempre. Deixe o app como ícone no celular."
Esperado (Android): botão "Instalar" no Perfil. (iPhone): segue as instruções do cartão.
Depois: abra pelo ícone (tela cheia) e ligue o modo avião: deve aparecer "Sem conexão" com o logo.

**T14. Compartilhar o link.**
Cenário: "Mande o link do app para uma amiga no WhatsApp."
Esperado: a prévia mostra o **logo, "Sua Encruza" e o slogan** (imagem escura).
Observe: a prévia convence alguém a abrir? (O WhatsApp guarda prévias antigas; se vier a imagem velha, repita com o link seguido de `?v=2`.)

**T15. Abrir pelo Instagram (ou outra rede social).**
Cenário: "Alguém te mandou o link do app no Instagram. Toque nele e use o app a partir dali."
Esperado: aparece o aviso "Você abriu o app dentro do Instagram" com o passo a passo; se a pessoa seguir, abre no Chrome/Safari e a localização funciona. Se preferir ficar, a espera pela localização acaba em até ~25 s e o app pede a cidade, sem ficar preso.
Observe: leu o aviso? Entendeu "Abrir no navegador"? Usou "Copiar link"? Quanto tempo ficou olhando "Localizando você…"?

**T16. Abrir no computador.**
Cenário: "Abra o link no computador e use o app."
Esperado: tudo fica numa coluna central (barra de navegação e detalhe na mesma largura do conteúdo), sem barras esticadas pela tela toda.
Observe: algo parece largo demais, cortado ou desalinhado? Faz falta um layout próprio para tela grande?

**T17. Tema e letra grande.**
Cenário: "Troque o celular para o tema claro/escuro e aumente a letra do sistema."
Esperado: tudo continua legível; nenhum texto some ou se sobrepõe.
Observe: textos pequenos em cinza, "Baixo/Médio/Alto", botões cortados.

## 6. Como registrar (uma linha por pessoa e tarefa)
| Pessoa | Tarefa | Resultado | Tempo | Ajuda? | Facilidade (1–7) | O que disse / observação | Print |
|---|---|---|---|---|---|---|---|
| P1 | T3 | Sucesso com dificuldade | 1m10 | Não | 4 | "Achei que a lista ia mudar sozinha" | |

Resultado: **Sucesso** (fez sozinha), **Com dificuldade** (fez, mas hesitou ou errou o caminho), **Com ajuda**, **Falhou**.

## 7. Perguntas no final
Avaliação de 1 (discordo totalmente) a 5 (concordo totalmente), a escala SUS:
1. Acho que gostaria de usar este app com frequência.
2. Achei o app mais complicado do que precisava.
3. Achei o app fácil de usar.
4. Acho que precisaria de ajuda de alguém para usar este app.
5. Achei que as funções do app estão bem integradas.
6. Achei que há inconsistência demais no app.
7. Acho que a maioria das pessoas aprenderia a usar o app rapidamente.
8. Achei o app muito trabalhoso de usar.
9. Senti confiança ao usar o app.
10. Precisei aprender muita coisa antes de conseguir usar o app.

Cálculo: nas perguntas ímpares, subtraia 1 da nota; nas pares, subtraia a nota de 5; some tudo e multiplique por 2,5 (resultado de 0 a 100). Mais de 68 é considerado acima da média.

Perguntas abertas: "O que mais gostou?", "O que mais atrapalhou?", "Você confiaria nos lugares que o app indicou? Por quê?", "O visual passa o respeito que você esperava pela tradição?"

## 8. Como classificar o que encontrar
- **Crítico:** a pessoa não consegue cumprir a tarefa (ou o app mostra algo perigoso ou enganoso).
- **Alto:** cumpre, mas só com ajuda ou depois de errar bastante.
- **Médio:** hesita, reclama ou se confunde, mas resolve sozinha.
- **Baixo:** incômodo estético ou detalhe de texto.

Um problema que **2 ou mais pessoas** enfrentam sobe um nível.

## 9. Cuidados
- O app lida com uma prática religiosa: trate com respeito e sem brincadeiras durante o teste.
- Locais isolados podem ser inseguros, sobretudo à noite. Ninguém deve ir a um local indicado só para testar.
- Peça autorização para anotar e gravar, e não guarde nome, e-mail real ou localização da casa nos registros. Apague as contas de teste depois.
