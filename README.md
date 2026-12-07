# Encruzilhada Espiritual

Crie um aplicativo mobile moderno chamado Sua Encruza.

Objetivo do aplicativo

O Sua Encruza é um aplicativo que ajuda praticantes de religiões de matriz africana a localizar cruzamentos e encruzilhadas em áreas urbanas utilizando dados geográficos e integração com mapas.

O aplicativo deve permitir que o usuário encontre facilmente:

Encruzilhadas de 4 vias (cruz)

Encruzilhadas em T

Cruzamentos com múltiplas saídas

Estradas e vias afastadas da movimentação intensa

Locais próximos à localização atual do usuário

O aplicativo deve utilizar geolocalização e integração com Google Maps para exibir os pontos encontrados.

Público-alvo

Praticantes de:

Umbanda

Quimbanda

Candomblé

Outras tradições espiritualistas que utilizam encruzilhadas em práticas religiosas

Funcionalidades principais

Tela Inicial

Exibir:

Campo de busca por endereço

Botão "Encontrar Encruzilhadas Próximas"

Mapa centralizado na localização do usuário

Lista de encruzilhadas próximas

Mapa Interativo

Exibir:

Marcadores para cada encruzilhada encontrada

Distância em metros

Tempo estimado para chegar

Opção de abrir rota no Google Maps

Filtros

Permitir filtrar por:

Encruzilhada em cruz (4 vias)

Encruzilhada em T

Cruzamentos isolados

Até 500 metros

Até 1 km

Até 5 km

Apenas locais com pouca movimentação

Detalhes do Local

Ao clicar em um marcador mostrar:

Endereço

Tipo de cruzamento

Distância

Visualização no Street View

Botão "Abrir Rota"

Favoritos

Permitir:

Salvar locais favoritos

Criar lista pessoal de locais

Histórico

Registrar:

Locais pesquisados recentemente

Design

Estilo:

Elegante

Espiritual

Moderno

Inspirado em caminhos e encruzilhadas

Paleta de cores:

Preto

Vermelho escuro

Dourado discreto

Cinza grafite

Ícones:

Bússola

Caminhos

Mapa

Localização

Visual limpo e respeitoso com todas as tradições religiosas.

Tecnologias

React Native

Google Maps API

Google Places API

Geolocation API

Supabase para autenticação e favoritos

Estrutura das telas

Splash Screen com logo "Sua Encruza"

Login opcional

Home

Mapa

Detalhes do Local

Favoritos

Perfil

Diferenciais

Detectar automaticamente cruzamentos através dos dados do mapa.

Exibir Street View do local.

Permitir compartilhamento de localização.

Sistema de avaliação dos locais pelos usuários.

Identificação visual do tipo de encruzilhada.

Slogan

"Encontre o caminho certo para sua caminhada espiritual."

Uma observação importante: os dados do Google Maps normalmente não entregam diretamente uma lista de "encruzilhadas". Para funcionar bem, o app provavelmente precisará analisar a malha viária através da API do Google Maps ou da API do OpenStreetMap⁠�, identificando automaticamente os pontos onde três ou mais vias se encontram. O OpenStreetMap costuma ser mais flexível e econômico para esse tipo de projeto.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://sua-encruza-finder.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/11642e56-699b-4fea-9edf-ed77ee3c2b39).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
