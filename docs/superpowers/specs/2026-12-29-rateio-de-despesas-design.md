# RateioDeDespesas — Documento de Design

**Data:** 2026-12-29
**Status:** Rascunho para revisão e aprovação

---

## 1. Intenção e Por Quê

O usuário quer um aplicativo *mobile-first* 100% local (sem Supabase e sem Vercel) para organizar e ratear despesas temporárias de grupo — como jantares, festas, churrascos e viagens — combinando:

- A **arquitetura leve e offline** do projeto existente `MeuDiario` (`C:\Projetos\Diário`): Vite + React 19 + TypeScript + Tailwind v4 + `vite-plugin-pwa` + IndexedDB (`idb`) + Vitest + publicação gratuita no GitHub Pages.
- A **identidade visual e os utilitários financeiros** do projeto existente `MinhaGuaiaca` (`C:\Projetos\Finanças`): paleta *Midnight Slate*, *Floating Island Dock*, tipografia *Plus Jakarta Sans* + *JetBrains Mono* (`tabular-nums`), aritmética monetária inteira em centavos (`money.ts`), datas em fuso local (`date.ts`) e lógica de leitura/reconciliação de cupons fiscais.

O objetivo central é eliminar contas em planilhas ou anotações soltas no WhatsApp, permitindo registrar quem participou, quem adiantou dinheiro para quem, quem pagou cada despesa (ou nota fiscal item a item), dividir cada item apenas entre quem realmente consumiu, e gerar um fechamento transparente e compartilhável.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos
1. Gerenciar **múltiplos eventos** independentes (ex.: "Jantar na casa do Márcio", "Viagem Serra Gaúcha"), cada um com nome, data ou período de datas (`data_inicio` e `data_fim` opcional) e status (`ativo` | `encerrado`).
2. Cadastrar **participantes** por evento (ex.: Márcio, João, José, Ana, Maria).
3. Registrar **adiantamentos/transferências** de uma ou mais origens para um destino (ex.: Ricardo e Vagner → Márcio, R$ 20 cada), com **forma de pagamento** (`PIX`, `Dinheiro`, etc.), data e observação opcional.
4. Registrar **despesas** de duas formas:
   - **Avulsa/manual** (ex.: aluguel do local, limpeza, hotel, combustível), com pagador, data, valor, categoria, forma de pagamento e participantes do rateio.
   - **Nota fiscal / cupom fiscal (foto)** com leitura via Google Gemini direto do celular (chave própria do usuário salva localmente nos Ajustes), lançando cada item individualmente com categoria automática, descrição, quantidade, valor unitário/total e reconciliação matemática em centavos.
5. Permitir **rateio desigual por item ou despesa**: por padrão todos os participantes do evento entram na divisão, com toggles rápidos para incluir/excluir quem não consumiu (ex.: quem não bebe não participa dos itens de cerveja/bebida alcoólica).
6. Calcular com precisão em centavos (sem erros IEEE 754):
   - Total geral do evento, total por categoria e total por item/despesa.
   - Resumo por participante: **cota (quanto deveria pagar)**, **quanto pagou em despesas**, **adiantamentos enviados**, **adiantamentos recebidos** e **saldo líquido final**.
   - **Sugestão de acerto mínimo de contas** (*"João faz Pix de R$ X para Márcio"*), minimizando o número de transferências.
7. Entregar múltiplas formas de fechamento e compartilhamento:
   - Texto formatado pronto para copiar/compartilhar no **WhatsApp** (via Web Share API com fallback de clipboard).
   - Exportação em **XLSX** e **CSV** (com sanitização contra formula injection).
   - Exportação/importação de arquivo **`.json` por evento**, permitindo enviar o evento para outro participante abrir e visualizar no próprio app (sem precisar de chave Gemini para consultar).

### Não-Objetivos
- Não haverá backend, login/OAuth, Supabase, Vercel nem sincronização em tempo real entre celulares.
- Não haverá OCR offline via Tesseract.js neste MVP (fica fora do escopo inicial; pode ser avaliado futuramente).
- Não haverá criptografia obrigatória por senha no MVP (decisão do builder: priorizar acesso rápido no celular durante viagem/festa; pode ser adicionado depois nos moldes do `MeuDiario` se o usuário sentir necessidade).
- Não haverá suporte a múltiplas moedas (apenas BRL `R$`).
- Não haverá persistência de fotos de cupons no IndexedDB — a imagem é processada apenas em memória RAM e descartada após a extração dos itens (mesma diretriz de privacidade do `MinhaGuaiaca`).

### Anti-Objetivos (falhas mesmo se funcionar tecnicamente)
- Arredondamento que faça a soma das cotas divergir do total real da despesa ou a soma dos saldos divergir de R$ 0,00.
- Tratar adiantamentos como despesa (inflando o custo total do evento).
- Exigir chave Gemini para usar o app manualmente ou para importar/visualizar um evento `.json` recebido.
- Commitar, embutir ou expor qualquer chave de API no código ou repositório público.

---

## 3. Restrições

- **100% client-side / offline-first** (PWA instalável no celular, hospedável gratuitamente no GitHub Pages com `base: './'`).
- **Sem servidor:** a leitura de nota fiscal por IA depende de conexão com a internet no momento do escaneamento e da chave gratuita do Google AI Studio inserida pelo próprio usuário nos Ajustes (`localStorage` ou IndexedDB).
- **Content Security Policy (CSP):** `connect-src 'self' https://generativelanguage.googleapis.com` (sem outros destinos externos desnecessários).
- **Compatibilidade mobile:** pensado prioritariamente para toque em telas estreitas (Android e iOS Safari), sem scroll horizontal nas listas principais.

---

## 4. Abordagens Consideradas

| Abordagem | O que entrega | Trade-offs | Decisão |
| --- | --- | --- | --- |
| **1. Vite + React 19 + Tailwind v4 + PWA + IndexedDB (`idb`)** | App leve (< 1 MB), mesma base do `MeuDiario`, visual *Midnight Slate* e `money.ts` do `MinhaGuaiaca`, compatível com GitHub Pages e iOS/Android. Toda lógica de rateio em TypeScript puro (testável com Vitest). | Sem queries SQL nativas; relacionamentos mantidos e validados em código. | **Escolhida pelo usuário.** |
| **2. Vite + React 19 + Tailwind v4 + PWA + SQLite WASM** | Banco relacional real com SQL e exportação `.sqlite`. | Adiciona ~1 MB+ de WASM; OPFS rápido exige cabeçalhos `COOP`/`COEP` que o GitHub Pages não permite configurar nativamente, caindo em fallback com dump no IndexedDB — mais complexidade sem ganho real para o volume de dados de um evento. | Descartada. |
| **3. Next.js estático** | Reaproveitaria estrutura de pastas do `MinhaGuaiaca`. | Mais pesado e acoplado a convenções de servidor/Vercel que não serão usadas. | Descartada. |

Para a leitura de nota fiscal:

| Caminho | O que entrega | Trade-offs | Decisão |
| --- | --- | --- | --- |
| **A. Gemini direto do celular (BYOK nos Ajustes)** | Mesma precisão e baixo custo (Free Tier) do `MinhaGuaiaca`, reaproveitando compactação JPEG, prompt compacto e reconciliação em centavos. | Exige internet ao escanear e o usuário colar sua chave uma vez nos Ajustes. | **Escolhido pelo usuário.** |
| **B. OCR 100% offline (`Tesseract.js` + DBNet + parser NFC-e)** | Funciona sem chave e sem internet. | Baixa ~10–15 MB de modelo e exige bem mais revisão manual em cupons térmicos brasileiros. | Descartado para o MVP. |

---

## 5. Modelo de Dados e Regras de Negócio

### Entidades no IndexedDB (`rateio-de-despesas-db`, via `idb`)

1. **`eventos`**
   - `id: string` (UUID)
   - `nome: string`
   - `data_inicio: string` (`YYYY-MM-DD`, fuso local)
   - `data_fim?: string` (`YYYY-MM-DD`, opcional — para viagens de vários dias)
   - `observacoes?: string`
   - `status: 'ativo' | 'encerrado'` *(decisão minha: ao marcar como `encerrado`, o evento entra em modo somente leitura para evitar alterações acidentais após o fechamento, com botão "Reabrir evento" para voltar a editar)*
   - `created_at: string`
   - `updated_at: string`

2. **`participantes`**
   - `id: string` (UUID)
   - `evento_id: string`
   - `nome: string`
   - `chave_pix?: string` *(decisão minha: campo opcional útil para copiar junto no resumo/acerto do WhatsApp)*
   - `created_at: string`

3. **`despesas`** (pode ser uma despesa avulsa de 1 item ou uma compra/cupom com vários itens)
   - `id: string` (UUID)
   - `evento_id: string`
   - `pagador_id: string` (quem pagou a conta/cupom)
   - `estabelecimento: string` (ou título da despesa, ex.: "Aluguel do salão")
   - `data_despesa: string` (`YYYY-MM-DD`)
   - `forma_pagamento: FormaPagamento` (`'PIX' | 'Dinheiro' | 'Cartão de Crédito' | 'Cartão de Débito' | 'Vale Refeição / Alimentação' | 'Boleto' | 'Outro'`)
   - `valor_total: number` (reconciliado em centavos com a soma dos itens)
   - `origem: 'manual' | 'cupom_ia'`
   - `observacoes?: string`
   - `itens: ItemDespesa[]` (sempre 1 ou mais itens)
   - `created_at: string`
   - `updated_at: string`

   **`ItemDespesa`:**
   - `id: string` (UUID)
   - `descricao: string`
   - `categoria: string` (reaproveitando categorias amigáveis a eventos/viagens — ex.: `Carnes e Peixes`, `Bebidas`, `Bebidas Alcoólicas`, `Sobremesas`, `Alimentação`, `Hospedagem`, `Combustível`, `Transporte`, `Aluguel / Local`, `Limpeza`, `Lazer`, `Outros` — com auto-categorização adaptada de `MinhaGuaiaca`)
   - `quantidade: number`
   - `unidade: string` (`'UN' | 'KG' | 'LT' | 'PCT' | 'CX'`)
   - `valor_unitario: number`
   - `valor_total: number`
   - `participantes_ids: string[]` (IDs dos participantes que dividem este item; nunca vazio)

4. **`adiantamentos`** (transferência entre participantes — nunca entra no custo total do evento)
   - `id: string` (UUID)
   - `evento_id: string`
   - `origem_id: string` (quem entregou o dinheiro, ex.: Ricardo)
   - `destino_id: string` (sempre um participante real que recebeu o dinheiro — ex.: Márcio ou `fulano3`, que atua como "caixa" da viagem; não há entidade virtual separada de caixa)
   - `valor: number` (em BRL, > 0)
   - `data: string` (`YYYY-MM-DD`)
   - `forma_pagamento: FormaPagamento` (ex.: `PIX`, `Dinheiro`)
   - `observacoes?: string`
   - `created_at: string`

   *Regra:* `origem_id` deve ser diferente de `destino_id` (quando o "caixa" também participa do rateio, a própria parte dele não gera transferência para si mesmo).
   *Facilidade de UI (decisão minha):* no formulário de novo adiantamento, permitir selecionar **uma ou mais origens** de uma vez (ex.: marcar Ricardo e Vagner → Márcio, R$ 20, PIX) e gravar um registro individual por origem com o mesmo valor/data/forma de pagamento (ignorando automaticamente o próprio destino se ele estiver na lista). Isso mantém o modelo simples e agiliza muito o lançamento no celular.

5. **`configuracoes`** (armazenamento local do aparelho, não incluído na exportação de evento `.json`)
   - `gemini_api_key?: string` (chave própria do usuário para leitura de cupons)

### Fórmula de Cálculo (em centavos inteiros)

Para cada participante $p$ do evento:

- **`cota_p`** = soma, sobre todos os itens $i$ em que $p \in i.\text{participantes\_ids}$, da sua parte de $i.\text{valor\_total}$:
  - Se $i.\text{valor\_total}$ em centavos é $C$ e há $n$ participantes, cada um recebe $\lfloor C / n \rfloor$ centavos; os $C \bmod n$ centavos restantes são distribuídos **1 centavo por pessoa** em ordem determinística (ex.: ordem de cadastro ou alfabética dos IDs) *(decisão minha: garante que a soma das cotas seja sempre exatamente igual ao total real da despesa)*.
- **`despesas_pagas_p`** = soma de `valor_total` das despesas em que `pagador_id === p`.
- **`adiantamentos_enviados_p`** = soma de `valor` dos adiantamentos em que `origem_id === p`.
- **`adiantamentos_recebidos_p`** = soma de `valor` dos adiantamentos em que `destino_id === p`.
- **`saldo_liquido_p`** = `(despesas_pagas_p + adiantamentos_enviados_p) - (cota_p + adiantamentos_recebidos_p)`
  - Saldo **positivo (`> 0`)**: tem a **receber**.
  - Saldo **negativo (`< 0`)**: tem a **pagar**.
  - Invariante obrigatória (testada com Vitest): $\sum_p \text{saldo\_liquido}_p = 0$ em centavos.

### Algoritmo de Acerto Mínimo
- Separar participantes em `credores` (`saldo > 0`, ordenados do maior para o menor) e `devedores` (`saldo < 0`, ordenados do maior débito para o menor).
- Algoritmo guloso em centavos: casa o maior devedor com o maior credor transferindo `min(débito, crédito)`, atualiza os saldos e repete até todos zerarem.
- Gera lista legível de transferências: `{ de_id, para_id, valor }`.

---

## 6. Navegação e Telas Principais (Mobile-First)

Visual *Midnight Slate* (`#080d14` → `#0c131f` → `#0e1726`), *Plus Jakarta Sans* + *JetBrains Mono* (`tabular-nums`), *Floating Island Dock* no rodapé mobile.

1. **Lista / Seletor de Eventos** (tela inicial ou modal de troca rápida no topo)
   - Criar novo evento (nome, data início, data fim opcional, observações).
   - Cards dos eventos com nome, período, número de participantes, total gasto e status (`Ativo` / `Encerrado`).
   - Botão de **Importar Evento (.json)** para abrir um rateio recebido de outra pessoa.
   - Excluir ou duplicar/encerrar evento (com confirmação).

2. **Painel / Resumo (aba `Resumo`)**
   - Hero card com **Total do Evento**, número de participantes e **média por pessoa** (referência informativa, já que itens podem ser desiguais).
   - **Gastos por Categoria** (barras proporcionais + valor + %).
   - **Saldo por Participante** (cota, pagou, adiantou, recebeu, saldo líquido colorido em esmeralda/âmbar/rosa).
   - **Acerto de Contas** (*"João → Márcio: R$ X,XX"*), com botão de copiar chave Pix (se cadastrada).
   - Ações rápidas de fechamento: **Compartilhar WhatsApp**, **Exportar XLSX**, **Exportar CSV**, **Exportar Evento (.json)**.

3. **Despesas (aba `Despesas`)**
   - Lista cronológica das despesas do evento (exibindo pagador, data, forma de pagamento, quantidade de itens e total).
   - Filtro opcional por pagador ou categoria.
   - Botão para **Nova Despesa Manual** (avulsa) e botão central no dock para **Ler Cupom**.
   - Edição/exclusão de despesa ou de itens individuais (inclusive alterar quem participa de cada item sem precisar relançar tudo).

4. **Ler Cupom (botão central destacado no dock)**
   - Escolhe o **Pagador** da nota, **Data** e **Forma de pagamento**.
   - Tira foto ou seleciona imagem da galeria → compactação JPEG em RAM → chamada direta ao **Gemini Flash** usando a chave configurada nos Ajustes.
   - Se não houver chave configurada, exibe aviso claro com atalho para Ajustes (e opção de lançar manualmente).
   - Tela de revisão antes de salvar: editar itens, categorias, quantidades, valores e **toggle de participantes** por item (além de ação rápida *"aplicar mesmos participantes a todos os itens"* e *"aplicar a categoria selecionada"*).
   - Reconciliação matemática exibida claramente (soma dos itens vs. total lido na nota). *(Decisão minha: `despesas.valor_total` sempre adota a **soma em centavos dos itens**. Quando houver diferença em relação ao total lido na nota — como desconto global ou taxa de serviço —, a tela exibe um aviso com o valor da diferença e um botão rápido **"Adicionar ajuste/desconto"** que cria um item explícito, podendo ter valor negativo no caso de desconto, mantendo os cálculos sempre consistentes.)*

5. **Pessoas & Adiantamentos (aba `Pessoas`)**
   - Cadastro/edição/remoção de participantes (nome + chave Pix opcional). Não permitir remover participante que já esteja vinculado a despesas/adiantamentos sem aviso/remoção prévia dos vínculos.
   - Lista de **Adiantamentos** (`origem → destino`, valor, forma de pagamento, data).
   - Botão **Registrar Adiantamento** com seleção de **múltiplas origens**, destino único, valor (por pessoa ou total), forma de pagamento (`PIX`, `Dinheiro`, etc.) e data.

6. **Ajustes (aba `Ajustes`)**
   - Configuração da **chave da API Gemini** (campo tipo password com botão mostrar/ocultar, link informativo para o Google AI Studio e botão de limpar/testar chave).
   - Aviso explícito de que a chave fica armazenada apenas localmente no dispositivo e nunca é incluída em arquivos `.json` exportados.
   - Backup completo (exportar/importar todos os eventos em JSON).

---

## 7. Exportação e Compartilhamento

- **WhatsApp:** gera texto limpo com nome/período do evento, total geral, resumo por categoria (opcional), resumo individual de cada pessoa e lista final de **quem paga quanto para quem** (com chave Pix se cadastrada). Usa `navigator.share` quando disponível e fallback para `navigator.clipboard`.
- **XLSX e CSV:** reaproveita a lógica de geração XLSX/CSV segura (`xlsx-generator.ts` do `MinhaGuaiaca`, com proteção contra formula injection), contendo abas/linhas detalhadas de itens, adiantamentos e resumo por participante (compatível com Excel/Power BI).
- **JSON do Evento (`rateio-<slug>-<data>.json`):** formato versionado (`versao: 1`) contendo evento, participantes, despesas (com itens) e adiantamentos. Ao importar, se já existir evento com o mesmo `id`, pergunta se deseja **substituir** ou **importar como cópia** (com novos IDs).

---

## 8. Testes Automatizados (Vitest)

Cobertura prioritária para regras de negócio puras (sem precisar de DOM pesado):
- Aritmética em centavos (`money.ts`).
- Rateio igual e desigual por item, incluindo distribuição determinística de centavos restantes (ex.: R$ 100,00 ÷ 3).
- Invariante $\sum \text{saldo\_liquido} = 0$ em cenários com adiantamentos para o "caixa", adiantamentos para pagadores diretos, e despesas com subgrupos de participantes.
- Os dois cenários reais descritos pelo usuário com valores concretos de fixture:
  - **Cenário 1 — Jantar (5 pessoas):** Márcio, João, José, Ana e Maria. Os outros 4 adiantam R$ 20 cada para Márcio (total recebido por Márcio: R$ 80). Márcio paga carne (R$ 150), João paga bebida (R$ 80), Maria paga sobremesa (R$ 50), aluguel/limpeza pago por José (R$ 120). Total real = R$ 400 (cota igual = R$ 80 cada). Saldos esperados: Márcio = `(150 + 0) - (80 + 80) = -R$ 10`, João = `(80 + 20) - (80 + 0) = +R$ 20`, José = `(120 + 20) - (80 + 0) = +R$ 60`, Ana = `(0 + 20) - (80 + 0) = -R$ 60`, Maria = `(50 + 20) - (80 + 0) = -R$ 10`. Soma = R$ 0,00.
  - **Cenário 2 — Viagem (5 pessoas com "caixa"):** Fulano1..5. Fulano3 atua como caixa (participante real) e recebe R$ 200 dos outros 4 (R$ 800 recebidos). Fulano1 paga hotel (R$ 500), Fulano2 paga combustível (R$ 300), Fulano3 paga alimentação usando o caixa (R$ 700). Total real = R$ 1.500 (cota igual = R$ 300 cada). Saldos esperados: Fulano1 = `500 + 200 - 300 = +R$ 400`, Fulano2 = `300 + 200 - 300 = +R$ 200`, Fulano3 = `700 - (300 + 800) = -R$ 400`, Fulano4 = `200 - 300 = -R$ 100`, Fulano5 = `200 - 300 = -R$ 100`. Soma = R$ 0,00.
- Algoritmo de acerto mínimo (número mínimo de transferências e saldo final zerado).
- Serialização/validação de importação JSON do evento e geração do texto do WhatsApp.
- Parser/reconciliação da resposta JSON do Gemini.

---

## 9. O Que Fica a Cargo do Construtor

- Escolha exata do formato do schema/versão do IndexedDB e índices no `idb`.
- Reaproveitamento e adaptação limpa de `money.ts`, `date.ts`, `xlsx-generator.ts`, `CurrencyInput` e estilos de `MinhaGuaiaca`, sem puxar dependências de Supabase/Next.js.
- Lista de modelos Gemini fallback (ex.: `gemini-2.5-flash`, `gemini-2.5-flash-lite`) e tratamento de erros HTTP/quota da API.
- Layout fino dos modais e componentes reutilizáveis (botões, cards, chips de participantes), mantendo boa usabilidade no celular.
- Workflow de deploy no GitHub Pages (`.github/workflows/deploy.yml`) nos moldes do `MeuDiario`.
- Testes de UI opcionais além da suíte obrigatória de regras de negócio no Vitest.
