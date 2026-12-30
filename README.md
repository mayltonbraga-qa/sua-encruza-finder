# Sua Encruza

**Encontre o caminho certo para sua caminhada espiritual.**

O Sua Encruza é um aplicativo web que ajuda praticantes de religiões de matriz africana a localizar cruzamentos e encruzilhadas em áreas urbanas, utilizando dados geográficos e integração com mapas.

## O que é

O app identifica encruzilhadas próximas à localização do usuário e exibe cada ponto no mapa, com endereço, tipo de cruzamento, distância e visualização no Street View — para que a pessoa encontre o local certo com segurança e praticidade.

## Público-alvo

Praticantes de Umbanda, Quimbanda, Candomblé e outras tradições espiritualistas que utilizam encruzilhadas em suas práticas religiosas.

## Funcionalidades

- **Busca por endereço** — encontre encruzilhadas em qualquer cidade
- **Encruzilhadas próximas** — mapa centralizado na sua localização, com os pontos mais próximos
- **Mapa interativo** — marcadores para cada encruzilhada, com distância, tempo estimado de chegada e rota no Google Maps
- **Filtros** — por tipo de cruzamento (em cruz, em T ou isolado) e por distância (até 500 m, 1 km ou 5 km), incluindo apenas locais com pouca movimentação
- **Cópia própria das ruas** — nas regiões com mais ruas do Brasil, as encruzilhadas vêm de `public/crossings`, sem depender dos servidores públicos do OpenStreetMap; atualize com `python3 scripts/build-crossings.py`. As outras regiões usam a busca ao vivo
- **Pontos de força** — cachoeiras, praias, minas de água, matas, lagos, rios, mangues, cemitérios e pedreiras em até 5, 10 ou 20 km (Brasil; dados do OpenStreetMap guardados em `public/places`, atualizados com `python3 scripts/build-places.py`)
- **Detalhes do local** — endereço, tipo de cruzamento, distância, Street View e botão "Abrir Rota"
- **Avaliação dos locais** — os usuários avaliam e comentam as encruzilhadas
- **Favoritos** — salve seus locais e monte sua lista pessoal
- **Histórico** — locais pesquisados recentemente
- **Compartilhamento** — compartilhe um local com outras pessoas

## Diferenciais

- Detecção automática de cruzamentos a partir dos dados do mapa, identificando os pontos onde três ou mais vias se encontram
- Visualização no Street View antes de ir até o local
- Identificação visual do tipo de cada encruzilhada

## Tecnologias

- React
- Google Maps API
- Google Places API
- Geolocation API
- Supabase (autenticação e favoritos)

> **Nota técnica:** o Google Maps não entrega diretamente uma lista de "encruzilhadas". O app analisa a malha viária para identificar automaticamente os pontos onde três ou mais vias se encontram. O OpenStreetMap é uma alternativa mais flexível e econômica para esse tipo de detecção.

## Acesse

**App:** https://suaencruza.lovable.app

## Qualidade (QA)

Testes de qualidade do app ficam em [`docs/qa/`](docs/qa/) — relatórios, defeitos encontrados e textos das Issues.

## Desenvolvimento

This project was built with [Lovable](https://lovable.dev).

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/11642e56-699b-4fea-9edf-ed77ee3c2b39).

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
