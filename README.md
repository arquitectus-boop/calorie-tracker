# Contador de Calorias

PWA (Progressive Web App) para registo pessoal de calorias no iPhone.
Interface em português (Portugal), tema escuro com verde profundo inspirado no Google Keep, funcionamento offline-first.

## Requisitos

- Node.js 18+ (recomendado 20+)
- npm 9+

## Instalação

```bash
cd calorie-tracker
npm install
```

## Desenvolvimento

```bash
npm run dev
```

Abre o URL indicado no terminal (normalmente `http://localhost:5173`).
No iPhone, usa o IP da máquina na mesma rede Wi‑Fi, por exemplo `http://192.168.1.10:5173`.

## Build de produção

```bash
npm run build
npm run preview
```

Os ficheiros ficam em `dist/`. Podes servir esta pasta com qualquer servidor HTTPS estático.

## Adicionar ao ecrã inicial (iPhone Safari)

Para instalar como app (modo standalone):

1. Abre a app no **Safari** (não no Chrome).
2. Toca no botão **Partilhar** (□↑).
3. Escolhe **Adicionar ao Ecrã Principal**.
4. Confirma o nome (**Calorias**) e toca em **Adicionar**.

A app abre sem barra do Safari, com ícone próprio e tema verde escuro.
**Cópias de segurança:** em **Definições → Cópia de segurança**, exporta o JSON e escolhe **Guardar em Ficheiros** (idealmente iCloud Drive). O Safari pode apagar dados locais ao limpar a cache; importa o ficheiro apenas quando quiseres substituir os dados atuais.
**Nota:** o Safari exige HTTPS (ou `localhost`) para service workers / instalação completa. Em rede local, usa um túnel (ex. `npx vite --host`) com HTTPS, ou faz deploy num hosting estático.

## Funcionalidades

- Adicionar registo: kcal, proteína opcional (g), alimento, quantidade (predefinida 1), data (hoje por omissão)
- Dois modos de porção: **Unidade** (kcal × quantidade; proteína × quantidade) ou **Por 100 g** (kcal/100 g × gramas ÷ 100; proteína/100 g × gramas ÷ 100), com pré-visualização do total. Registos antigos sem `portionType` contam como unidade; sem proteína continuam válidos
- Vista do dia com total automático de kcal e proteína
- Histórico de dias anteriores com totais (incluindo proteína da semana e de cada dia, quando registada)
- Estatísticas: média e total de proteína só com base nos dias em que a proteína foi registada
- Editar e apagar registos
- Foto opcional ao adicionar/editar registo (câmara/galeria); sincroniza com a Lista
- Offline: dados em IndexedDB (com cópia em `localStorage`)
- Importar texto no estilo Google Keep (cabeçalhos de data + linhas de calorias)
- Cópia de segurança: exportar/importar registos (incluindo proteína), calorias gastas, definições e a Lista de alimentos em JSON. Cópias antigas sem proteína importam na mesma
- Lista de alimentos: pesquisar, ordenar (frequência, A→Z, kcal), adicionar manualmente (com proteína opcional), editar e remover; ao escolher um alimento, kcal e proteína são pré-preenchidas; foto opcional (câmara/galeria, redimensionada para máx. 512px JPEG ~0.7, IndexedDB) — a mesma UI de foto está no ecrã Adicionar e sincroniza com o catálogo. A Lista junta o histórico com um catálogo local (`localStorage`, chave `calorie-tracker-foods-v1`); remover ou editar na Lista não altera os registos dos dias (a menos que escolhas "Aplicar também aos registos anteriores" ao editar)
- Miniaturas nos registos do dia (Hoje e Histórico): foto da Lista quando existe, senão o mesmo ícone 🍽 da Lista; tocar numa foto real abre em ecrã inteiro. No Adicionar, o campo de foto usa o mesmo placeholder 🍽 quando ainda não há imagem

### Formato Keep suportado

```
21/09/26
79 iogurte
726 sandes frango ESSO
138 actimel (2x)

20/09/2026 1431 kcal
2x 126 pão pequeno branco
```

## Stack

- Vite + React + TypeScript
- `vite-plugin-pwa` (manifest + service worker)
- IndexedDB via `idb`
- `date-fns` (locale `pt`)

## Estrutura

```
src/
  components/   UI (dia, histórico, formulário, importação, navegação)
  hooks/        estado dos registos
  lib/          storage, datas, parser Keep
```
