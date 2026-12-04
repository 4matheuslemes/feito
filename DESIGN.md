# Feito: design (Material 3)

Este guia SUBSTITUI o BRAND.md (apague o BRAND.md). O app segue o Material Design 3 do Google, com a sensação de apps como Google Tarefas e Keep: cor tonal, cantos arredondados, camadas de estado e movimento com mola. O nome "Feito" e os ícones já instalados permanecem. Se algum prompt conflitar com este guia, pare e pergunte.

Referências oficiais: m3.material.io (cor, tipografia, forma, movimento, componentes). Não use @material/web (está em modo de manutenção e complica a renderização no servidor): implemente os componentes com Tailwind e CSS, seguindo as medidas abaixo (px = dp).

## 1. Cor (esquema gerado do Material 3 a partir da cor-semente #0B6B4B)

Use SEMPRE os papéis de cor, nunca valores soltos. Tema por `next-themes` com `data-theme`, padrão "Automático" (sistema), sem piscar.

```css
:root {
  --md-primary: #2E6A50;  --md-on-primary: #E6FFEF;
  --md-primary-container: #B2F0CF;  --md-on-primary-container: #1F5C43;
  --md-secondary: #4D6458;  --md-on-secondary: #E6FFEF;
  --md-secondary-container: #CFE9D9;  --md-on-secondary-container: #40574B;
  --md-tertiary: #2D676D;  --md-on-tertiary: #E9FDFF;
  --md-tertiary-container: #B8F2F9;  --md-on-tertiary-container: #215D63;
  --md-error: #A83836;  --md-on-error: #FFF7F6;
  --md-error-container: #FA746F;  --md-on-error-container: #6E0A12;
  --md-surface: #F7FAF5;  --md-on-surface: #2B352F;
  --md-surface-variant: #DBE5DD;  --md-on-surface-variant: #58615B;
  --md-outline: #737D76;  --md-outline-variant: #AAB4AD;
  --md-inverse-surface: #0B0F0D;  --md-inverse-on-surface: #9A9E9A;  --md-inverse-primary: #BFFFDD;
  --md-surface-dim: #D2DDD4;  --md-surface-bright: #F7FAF5;
  --md-surface-container-lowest: #FFFFFF;  --md-surface-container-low: #EFF5EF;
  --md-surface-container: #E8F0E9;  --md-surface-container-high: #E2EAE3;
  --md-surface-container-highest: #DBE5DD;
  --md-scrim: #000000;
}
[data-theme="dark"] {
  --md-primary: #A2D1B8;  --md-on-primary: #1C4835;
  --md-primary-container: #2F5B47;  --md-on-primary-container: #BEEED4;
  --md-secondary: #B4CCBD;  --md-on-secondary: #2F453A;
  --md-secondary-container: #2A4035;  --md-on-secondary-container: #ACC5B6;
  --md-tertiary: #E0FCFF;  --md-on-tertiary: #2B666C;
  --md-tertiary-container: #B8F2F9;  --md-on-tertiary-container: #215D63;
  --md-error: #FA746F;  --md-on-error: #490006;
  --md-error-container: #871F21;  --md-on-error-container: #FF9993;
  --md-surface: #0B0F0D;  --md-on-surface: #DEE8E0;
  --md-surface-variant: #1F2823;  --md-on-surface-variant: #A3AEA6;
  --md-outline: #6E7871;  --md-outline-variant: #414A44;
  --md-inverse-surface: #F7FAF5;  --md-inverse-on-surface: #525653;  --md-inverse-primary: #3C6853;
  --md-surface-dim: #0B0F0D;  --md-surface-bright: #252E29;
  --md-surface-container-lowest: #000000;  --md-surface-container-low: #0F1511;
  --md-surface-container: #141B17;  --md-surface-container-high: #1A211D;
  --md-surface-container-highest: #1F2823;
  --md-scrim: #000000;
}
```

No Tailwind v4, exponha cada papel como cor do tema (`@theme inline { --color-primary: var(--md-primary); --color-on-primary: var(--md-on-primary); ... }`, o mesmo para todos os papéis acima) para usar classes como `bg-primary`, `text-on-surface`, `bg-surface-container-low`.

Regras: hierarquia por TOM (superfícies mais ou menos elevadas), não por sombra. Destaque principal em `primary` e `primary-container`; `secondary-container` para seleção (destino ativo da barra flutuante, segmento ativo); `error` só para erro e exclusão; `tertiary` não é usado.

## 2. Camadas de estado (state layers)

Todo elemento interativo tem uma camada sobreposta na cor do conteúdo: hover 8%, foco 10%, pressionado 10%. Implemente como utilitário CSS reutilizável (`.state-layer`) com pseudo-elemento e `opacity`, sem animar layout. Foco visível por teclado: anel de 3px em `secondary` com 2px de distância. Alvo de toque mínimo de 48x48px.

## 3. Forma (escala de cantos)

extra-small 4px, small 8px, medium 12px, large 16px, extra-large 28px, full (pílula/círculo). Atribuição: botões, barra flutuante, botão Criar e segmentos = full; campos de texto = extra-small no contorno; cartões de grupo = large (16px); folha inferior = extra-large no topo; diálogo = extra-large; aviso (snackbar) = extra-small. Sem outras formas.

## 4. Tipografia

Fonte: Roboto via `next/font/google` (pesos 400, 500, 700), uma única família. Escala (tamanho/linha, peso, espaçamento entre letras):

| Papel | Uso no app | Medida |
|---|---|---|
| headline-medium | Título grande de tela ("Esta semana") | 28/36, 400 |
| headline-small | Título de diálogo, login | 24/32, 400 |
| title-large | Barra superior (nome da tela) | 22/28, 400 |
| title-medium | Título de grupo de dia | 16/24, 500, 0.15px |
| title-small | Subtítulos | 14/20, 500, 0.1px |
| body-large | Título do item da lista | 16/24, 400, 0.5px |
| body-medium | Textos de apoio | 14/20, 400, 0.25px |
| body-small | Avisos, dicas | 12/16, 400, 0.4px |
| label-large | Botões | 14/20, 500, 0.1px |
| label-medium | Chips, rótulos secundários | 12/16, 500, 0.5px |

Frases em sentence case (só a primeira letra maiúscula). Números e contagens com `font-variant-numeric: tabular-nums`.

## 5. Elevação

Tonal, por padrão. Só dois casos usam sombra: barra flutuante / botão Criar e aviso (snackbar) → `box-shadow: 0 4px 8px 3px rgba(0,0,0,.15), 0 1px 3px rgba(0,0,0,.30)`. Folha inferior e diálogo: sem sombra, com a cor de superfície mais alta (`surface-container-high`) e o scrim `rgba(0,0,0,.32)` por trás.

## 6. Movimento

Curvas: padrão `cubic-bezier(0.2, 0, 0, 1)` 250ms; entrada `cubic-bezier(0.05, 0.7, 0.1, 1)` 350ms; saída `cubic-bezier(0.3, 0, 0.8, 0.15)` 150ms; seleção com leve mola `cubic-bezier(0.34, 1.56, 0.64, 1)` 300ms (usada em: recolher/expandir a barra flutuante, marcar item, botão flutuante ao pressionar). Só `transform`, `opacity` e troca de cor. Nada acima de 350ms. Com `prefers-reduced-motion`, troca instantânea. Sem animações de entrada ao carregar telas.

## 7. Componentes (medidas)

- **Barra superior (top app bar), tamanho pequeno:** 64px, fundo `surface`, título em title-large, à esquerda o símbolo do Feito (visto, 24px, `primary`) + nome "Feito". À direita, botão de ícone de 48px (engrenagem) que abre uma folha com o tema (Automático, Claro, Escuro, como três opções de lista com marca de seleção) e "Sair".
- **Barra flutuante e botão Criar:** fixos na base, num grupo centralizado na horizontal com 12px entre si (justify-center e gap-3) e 24px (mais a área segura) da borda inferior, altura de 64px (z-index 30). Também no estado recolhido: o círculo e o Criar ficam juntos e centralizados.
  - Barra de destinos (à esquerda): contêiner em pílula, surface-container-high, sombra do item 5, padding de 8px, com dois destinos: Home e Agenda. Destino ativo: pílula de 48px de altura em secondary-container com ícone preenchido de 24px e rótulo em label-large (on-secondary-container). Destino inativo: botão de 48x48px só com ícone de contorno em on-surface-variant. Tocar navega direto (next/link com prefetch).
  - Ao rolar para baixo (mais de 24px acumulados e fora do topo), a barra recolhe para um único círculo de 64px com o ícone preenchido do destino ativo, em secondary-container; o rótulo e o destino inativo somem com opacity e a largura anima em 250ms com a mola de seleção. Ao rolar para cima, ao chegar ao topo ou ao tocar no círculo recolhido, expande de novo.
  - Botão Criar (à direita, separado, sempre visível, nunca recolhe): FAB estendido de 64px de altura, canto full, primary com on-primary, ícone de mais e rótulo "Criar" em label-large, sombra do item 5. Na rota /criar fica no estado ativo (primary-container com on-primary-container), sem navegar, com aria-current="page"; nessa rota, os dois destinos da barra aparecem como inativos (só ícones) e a barra NÃO recolhe.
  - Enquanto um campo de texto estiver em foco (teclado aberto), a barra e o botão ficam ocultos e reaparecem ao sair do campo.
  - Exceção à regra de animação: a largura da barra pode ser animada, pois o elemento é fixo e isolado (contain: layout).
- **Cartão de grupo (um por dia):** fundo `surface-container-low`, canto large (16px), margem lateral de 16px, 12px entre cartões. O cartão de HOJE usa `primary-container` com texto `on-primary-container`. Cabeçalho do grupo: title-medium + contagem ("1 de 2") em body-small `on-surface-variant`.
- **Item de lista:** altura mínima de 56px, padding 16px, separador de 1px `outline-variant` com recuo de 16px. Esquerda: seleção circular; centro: título (body-large); direita: botão de ícone "mais" de 48px.
- **Seleção circular (estilo Google Tarefas):** círculo de 24px, contorno de 2px `outline`, dentro de um alvo de 48px com state layer circular de 40px. Marcado: preenche com `primary`, ícone de visto `on-primary` desenhado em 200ms (`stroke-dashoffset`) com a mola de seleção; o título passa para `on-surface-variant` com `line-through`. Desmarcar: 100ms.
- **Atrasadas:** primeiro cartão, `error-container` com texto `on-error-container`, data de cada item em body-small.
- **Cabeçalho da Home:** "Esta semana" em headline-medium, intervalo de datas em body-medium `on-surface-variant`, botões de ícone de 48px para semana anterior/próxima e um botão tonal "Hoje". Progresso: indicador linear de 4px (trilho `surface-container-highest`, barra `primary`, pontas arredondadas) com "7 de 12" em label-large.
- **Botões:** preenchido (`primary`/`on-primary`), tonal (`secondary-container`/`on-secondary-container`), contorno (borda 1px `outline`, texto `primary`), texto (sem fundo, texto `primary`). Todos 40px visuais com área de toque de 48px, canto full, label-large. Desabilitado: conteúdo `on-surface` a 38%, fundo `on-surface` a 12%.
- **Botão segmentado "Única | Semanal":** 40px, contorno de 1px `outline`, segmento ativo `secondary-container` com ícone de visto de 18px.
- **Dias da semana (D S T Q Q S S):** sete botões circulares de 40px (alvo de 48px), em fila; selecionado `primary`/`on-primary`, não selecionado com contorno de 1px `outline-variant`.
- **Campos de texto (`components/text-field.tsx`):** contorno (outlined), 56px de altura, canto de 4px, borda de 1px `outline` (hover: `on-surface`; foco: 2px `primary` via `box-shadow: inset` sem deslocar o conteúdo; erro: 2px `error`; desabilitado: borda `on-surface` a 12% e textos a 38%). Texto digitado em body-large `on-surface`, padding horizontal de 16px, cursor em `primary`. Rótulo flutuante: centralizado na vertical (ou no topo em multilinha) em body-large `on-surface-variant` quando vazio e sem foco; ao focar ou ter valor, sobe para a borda superior em 12px (`scale` + `translateY`, 150ms) com fundo igual ao contêiner por trás (`containerClass`, padrão `bg-surface-container-low`) e cor `primary` em foco, `on-surface-variant` fora dele ou `error` em erro; placeholder visível só com o rótulo flutuando. Suporta ícone opcional à esquerda (24px), texto de apoio e contador (`0/500`) abaixo em body-small com recuo de 16px, variante multilinha (`min-h-[120px]`, sem resize) e variante `type="date"` (rótulo sempre flutuante, ícone de calendário de 24px à direita acionando `showPicker()`, indicador nativo transparente cobrindo o campo e `color-scheme` acompanhando o tema).
- **Aviso (snackbar):** fundo `inverse-surface`, texto `inverse-on-surface`, ação (ex.: "Desfazer") em `inverse-primary`, canto de 4px, mínimo de 48px, acima do grupo da barra flutuante e botão Criar (24px + 64px + 12px = 100px mais a área segura), z-index 40, some em 4s.
- **Folha inferior modal (menu do item e ajustes):** renderizada via portal em `document.body` com bloqueio de rolagem do body; fundo escurecido (scrim `rgba(0,0,0,.32)`) cobrindo a tela inteira em z-index 60 (cobre a barra flutuante); folha em z-index 70, `surface-container-low` (menu) ou `surface-container-high` (ajustes), topo de 28px, alça de arrasto de 32x4px `outline-variant`, itens de lista de 56px com ícone à esquerda: "Excluir só esta", "Excluir toda a série" (com a quantidade), ícones e texto em `on-surface`; a opção de exclusão da série em `error`.
- **Diálogo (confirmar exclusão da série):** renderizado via portal em `document.body` com bloqueio de rolagem do body; scrim em z-index 60; diálogo em z-index 70, `surface-container-high`, canto 28px, padding 24px, título em headline-small, texto em body-medium `on-surface-variant`, botões de texto alinhados à direita ("Cancelar", "Excluir" em `error`).
- **Estado de carregamento:** esqueleto com blocos em `surface-container-highest` na mesma geometria dos itens (sem brilho animado); spinner circular de 24px em `primary` dentro de botões.
- **Estado vazio:** ícone de 48px em `outline`, título em title-medium, apoio em body-medium e um botão tonal.
- **Ícones:** Material Symbols, estilo Rounded, peso 400, 24px, como SVG inline (sem fonte de ícones). Obtenha os SVGs oficiais do pacote npm `@material-symbols/svg-400` (instale como devDependency só para copiar os que usa e depois remova), ou, se não for possível, use `lucide-react` com `strokeWidth={2}` e pontas arredondadas.

## 8. Telas

- **Home ("/"):** responde `"o que eu faço agora?"` com uma seção = no máximo um cartão (`surface-container-low`, canto de 16px, sem cartões aninhados e 16px entre seções; seções vazias não aparecem):
  1. **Check-in semanal (`components/checkin-home-card.tsx`):** no topo, exibido apenas no domingo ou na segunda-feira quando pendente.
  2. **Cabeçalho:** título `"Hoje"` em `headline-medium` e data por extenso em pt-BR (`"sexta-feira, 20 de novembro"`) em `body-medium on-surface-variant`.
  3. **Cartão "Agora":** contagem `"X de Y feitos"` (somente itens de hoje) e barra linear de 4px; grupo `"Atrasados"` (subtítulo em `error`, botão `"Adiar para hoje"` com confirmação e desfazer, e itens atrasados com data em `error`); grupo `"Hoje"` com os itens do dia; ou estado vazio `"Nada para hoje."` com botão tonal `"Criar itens"`.
  4. **Hábitos (`components/habits-home-card.tsx`):** exibido quando há hábitos ativos, listando até 3 hábitos (sequência ao lado do título, `"X/Y"` à direita e 7 círculos da semana) e botão `"Ver todos"` apenas quando há mais de 3.
  5. **Cartão "Próximos dias":** exibido quando há ao menos um item pendente nos próximos 6 dias; uma linha recolhida de 56px por dia com itens (`"Sábado, 21"`, `"N itens"` e chevron) que expande os itens no próprio cartão, e botão `"Ver na Agenda"` no rodapé.
  6. **Plano em destaque:** uma linha-cartão para o plano ativo com mais itens com valor (desempate por `data_fim` mais próxima), com nome (`title-small`), `"X de Y"`, contagem regressiva e barra de 4px.
  7. **Resumo dos próximos 7 dias:** exibido quando há itens com valor na janela; linha recolhida de 56px com `"Próximos 7 dias"` e o saldo (`<Money/>`, em `error` se negativo) que abre o `WeekSummary` completo.
- **Agenda:** barra superior; próximos dias nos mesmos cartões; barra flutuante e botão Criar.
- **Criar:** barra superior; cabeçalho com título "Criar" em headline-medium e texto de apoio em body-medium; cartão `surface-container-low` (canto 16px, padding 16px) de entrada com campo de texto de contorno com contador, aviso de privacidade em body-small e botão preenchido "Interpretar"; prévia com um cartão `surface-container-low` por item (campo "Título", botão segmentado, dias da semana ou data, datas inicial e final, resumo e lista de datas recolhível, botão de texto "Remover"), cartão de resumo com o total, botão tonal "Adicionar item", botão de texto "Voltar e editar o texto" e botão preenchido "Confirmar e salvar" no fim do conteúdo; barra flutuante e botão Criar (ocultos enquanto um campo estiver em foco).
- **Login:** centralizado em coluna de 360px: quadrado de 72px com canto 28px em `primary` com o símbolo em `on-primary`, headline-small "Entrar no Feito", body-medium "Enviamos um link para o seu e-mail.", campo de contorno de e-mail, botão preenchido de largura total "Enviar link", avisos com o padrão de aviso (sucesso em `primary-container`, erro em `error-container`).

## 9. Texto da interface

Português do Brasil, direto, amigável, sem diminutivos e sem exclamação. Botão diz o que faz ("Salvar", "Excluir só esta", "Enviar link"). Erro explica o que houve e o que fazer.

## 10. Proibido

Degradês, brilho/glow, vidro fosco (blur/backdrop-filter), sombras em cartões, neon, roxo e violeta fora da paleta acima, emojis, caixa alta em rótulos, qualquer cor fora dos papéis do item 1, animações acima de 350ms, hover que "levanta" elementos.

## 11. Layout, PWA e desempenho

Mobile primeiro, margens de 16px, conteúdo centralizado com largura máxima de 600px no desktop, espaçamentos em múltiplos de 4px, áreas seguras (`env(safe-area-inset-*)`). `viewport.themeColor`: claro `#F7FAF5`, escuro `#0B0F0D`. `manifest`: nome e nome curto "Feito", `background_color` `#F7FAF5`, ícones já instalados (192, 512 e maskable). Nenhuma tela faz busca própria ao montar quando houver store de dados; atualizações otimistas permanecem como estão.


## 12. Planos e valores

- **Valor no item (`components/task-item.tsx`):** exibido à direita do título em `label-large` com `tabular-nums`: entradas como `+ R$ 500,00` em `primary`, saídas como `− R$ 350,00` em `on-surface-variant`. Quando não há valor, nada é renderizado.
- **Resumo de semana (`components/week-summary.tsx`):** cartão em `surface-container-low` (canto de 16px, padding `16px × 12px`) exibindo Entradas (`primary`), Saídas (`on-surface-variant`) e Saldo do período (`error` quando negativo, `primary` quando positivo). No detalhe de um plano, mostra também o "Saldo projetado ao fim do período" acumulado até o domingo da semana; na Home e na Agenda, lista o saldo projetado acumulado de cada plano com itens com valor na janela. Oculto quando nenhum item do período possui valor.
- **Telas de planos (`/planos` e `/planos/[id]`):** cartões em `surface-container-low` (canto de 16px) com nome em `title-medium`, contagem `"12 de 46"` em `label-large`, barra linear de 4px (`surface-container-highest` / `primary`), contagem regressiva (`"Faltam N dias"`, `"Termina hoje"` ou `"Encerrado"`) e saldo projetado final. O detalhe agrupa os itens por semana (segunda a domingo, `WEEK_START_DAY = 1`) com a semana atual aberta por padrão e o `DayCard` para cada dia.

## 13. Etiquetas

- **Cores e papéis (Material 3 tonal containers):**
  Cada etiqueta possui uma cor (`verde`, `azul`, `ciano`, `amarelo`, `laranja`, `vermelho`, `rosa`, `roxo`), estruturada como contêiner tonal suave com alto contraste de texto (`--md-tag-<cor>-container` e `--md-on-tag-<cor>-container`). Classes utilitárias `.tag-<cor>` aplicam fundo e cor do texto automaticamente.

| Cor | Claro (Container / On) | Escuro (Container / On) |
|---|---|---|
| verde | `#BEEFBE` / `#002108` | `#25502C` / `#BEEFBE` |
| azul | `#D2E4FF` / `#001C37` | `#0B497C` / `#D2E4FF` |
| ciano | `#A3EFF7` / `#002022` | `#004F55` / `#A3EFF7` |
| amarelo | `#FFE17A` / `#231B00` | `#554500` / `#FFE17A` |
| laranja | `#FFDCC5` / `#301400` | `#703700` / `#FFDCC5` |
| vermelho | `#FFDAD6` / `#410002` | `#7F2923` / `#FFDAD6` |
| rosa | `#FFD8EC` / `#3B002D` | `#712E5C` / `#FFD8EC` |
| roxo | `#E9DDFF` / `#220B4E` | `#4E3B7C` / `#E9DDFF` |

- **Regras de exibição do Chip (`components/tag-chip.tsx`):**
  * **Lista de tarefas (Home e Agenda):** chip pequeno de 24px de altura, cantos arredondados full (`rounded-full`), padding horizontal de 8px (`px-2`), ícone de 16px à esquerda, tipografia em `label-medium` (12/16 500) com truncamento de texto se necessário.
  * **Tela de Etiquetas (`/etiquetas`):** chip maior de 32px de altura, `px-3`, ícone de 20px, tipografia em `title-small` (14/20 500).
  * **Filtro na Agenda (`components/agenda-view.tsx`):** filter chips M3 de 32px de altura com cantos de 8px (`rounded-lg`), em linha horizontal com rolagem suave (`overflow-x-auto no-scrollbar`). Chip inativo: contorno de 1px `outline` e texto em `on-surface`. Chip ativo: sem borda, preenchido com `secondary-container` e texto `on-secondary-container`, com `CheckIcon` (18px) à esquerda do ícone da etiqueta.

- **Ícones suportados (20 ícones oficiais Material Symbols Rounded, 24px, peso 400):**
  `payments`, `savings`, `receipt_long`, `shopping_cart`, `home`, `bolt`, `water_drop`, `wifi`, `directions_car`, `local_gas_station`, `favorite`, `fitness_center`, `work`, `school`, `groups`, `child_care`, `pets`, `restaurant`, `flight`, `build` (com fallback para `label`).

## 14. Agenda enxuta

- **Foco e propósito:** A Agenda serve exclusivamente para localização rápida e conferência de compromissos ao longo do tempo (sem resumos financeiros nem contagens globais/mensais, que pertencem à Home e aos Planos).
- **Cabeçalho:** Apenas o título "Agenda" em `headline-medium` e três botões de ícone de 48px alinhados à direita:
  * "Ir para hoje" (`today`): abre a semana e o mês correspondentes e rola suavemente até o dia ou próxima semana com itens.
  * "Expandir tudo" / "Recolher tudo" (`unfold_more` / `unfold_less`): alterna entre abrir todos os meses e semanas visíveis ou recolher todas as semanas.
  * "Filtros" (`tune`): indicador visual de ponto de 8px em `primary` quando há filtros ativos, abrindo a folha modal de filtros.
- **Filtros ativos:** Linha sob demanda exibida apenas quando há filtros ativos (status diferente de "Todos" ou etiqueta selecionada) com chips de 32px removíveis (`CloseIcon` de 16px).
- **Folha modal de filtros (`components/agenda-filter-sheet.tsx`):** Botão segmentado para status (Todos | Pendentes | Concluídos), chips de seleção de etiquetas com quebra de linha e botão "Limpar filtros".
- **Estrutura por semana (`components/agenda-week.tsx`):**
  * Cada semana é um cartão único em `surface-container-low` (canto 16px).
  * Cabeçalho de 56px: intervalo ("9 a 15 de novembro" em `title-small`, em `primary` na semana atual) e uma única indicação de status ("N pendentes" em `body-small` ou "Tudo feito" acompanhado de ícone de visto de 16px em `primary`).
  * Semanas começam recolhidas por padrão (corpo `inert` e animação em 200ms).
  * Corpo aberto: agrupa os itens por dia sem cartões aninhados, com subtítulo leve ("Segunda, 9" e badge "Hoje" em `primary-container`) e espaçamento de 16px.
- **Item compacto (`TaskItem compact`):** Linha única contendo checkbox, título, ícone de 16px na cor da etiqueta (sem texto nem chip), valor monetário (se houver) em `body-small tabular-nums` e botão de opções.

## 15. Hábitos

- **Cartão na Home (`components/habits-home-card.tsx`):** Exibido em `surface-container-low` (canto 16px) logo abaixo do cabeçalho de progresso da semana e acima do resumo financeiro, sempre refletindo a semana atual (`today`, segunda a domingo). Lista até 5 hábitos ativos (`ativo = true` e sem `data_fim` ou `data_fim >= today`) com link `"Ver todos"` para `/habitos` (oculto quando não há hábitos ativos).
- **Bloco do hábito na Home:**
  * Topo: título em `title-small` acompanhado do ícone de 16px da etiqueta na cor dela (se houver); à direita, `"X/Y esta semana"` em `label-large tabular-nums` (em `primary` com visto de 16px quando `contagem >= meta_semanal`).
  * Meio: fila dos 7 dias de segunda a domingo (`S T Q Q S S D`), cada um como botão circular de 40px: preenchido em `primary` com visto quando registrado; dia de hoje com borda `primary`; dias futuros (`> today`) ou fora de `[data_inicio, data_fim]` desabilitados (`opacity-38`).
  * Rodapé: sequência de semanas consecutivas cumpridas em `body-small on-surface-variant` com ícone `local_fire_department` (`FireIcon`) de 16px em `primary` quando `>= 1`.
- **Tela `/habitos` (`components/habitos-view.tsx`, `components/habito-sheet.tsx`):** Lista hábitos ativos e arquivados (arquivados/encerrados com `opacity-60`) exibindo título, meta (`"Nx por semana"`), chip de etiqueta, sequência atual, melhor sequência e gráfico `"Últimas 8 semanas"` com 8 barras verticais proporcionais a `contagem / meta` (`primary` quando cumpriu, `on-surface-variant/40` quando não). Folha modal permite criar, editar, arquivar/reativar e excluir (com confirmação de exclusão dos registros).

## 16. Contas mensais

- **Geração automática (`lib/recurrence.ts`, `components/tasks-provider.tsx`):** Ao abrir o app (após a primeira carga da sessão) e logo após criar ou editar uma regra ativa, o provedor gera automaticamente os itens em `public.tarefas` de `max(data_inicio, gerado_ate + 1)` até o último dia do mês de `hoje + 3 meses` (`horizonte(hoje)`), ajustando o `dia_do_mes` ao último dia de cada mês (`diaEfetivo`, ex.: 31 vira 30 em abril e 28/29 em fevereiro). Usa `upsert` com `onConflict: "recorrencia_id,data", ignoreDuplicates: true` e trava em memória (single-flight) antes de atualizar `gerado_ate`.
- **Tela `/contas` (`components/contas-view.tsx`, `components/conta-sheet.tsx`):** Mesmo padrão de cabeçalho de `/planos`, `/etiquetas` e `/habitos` com botão preenchido `"Nova conta mensal"`. Lista cada regra em cartão `surface-container-low` (canto 16px) com título, badge de estado (`"Ativa"`, `"Pausada"`, `"Encerrada"`), valor com `<Money/>` (respeitando o modo discreto), `"Todo dia N"`, próxima ocorrência, plano, chip de etiqueta e chave (`role="switch"`) para pausar/ativar. Tocar no cartão abre a folha de edição (`ContaSheet`) com exclusão em duas opções (`"Excluir só a regra"` ou `"Excluir a regra e os itens futuros pendentes"`).
- **Tela Criar (`components/create-form.tsx`):** O seletor de tipo inclui `"Mensal"` (`Única | Semanal | Hábito | Mensal` em grade 2x2 no celular e 1x4 a partir de `sm`), exibindo resumo `"Todo dia N, a partir de DD/MM"` e salvando via `addRecorrencia`.

## 17. Dívidas e parcelamentos

- **Geração e store (`lib/installments.ts`, `components/tasks-provider.tsx`):** Um parcelamento (`total_parcelas` de 1 a 120; `total_parcelas = 1` representa dívida à vista) gera todas as parcelas de `numero_inicial` até `total_parcelas` como tarefas normais em `public.tarefas` (`"Título (N/total)"` ou apenas `"Título"` quando `total = 1`, `tipo = "saida"`, inseridas em lotes de 200 com `upsert` em `parcelamento_id,parcela_numero`). A parcela `numero_inicial` cai em `data_inicial`; as seguintes caem mês a mês em `dia_do_mes` limitado ao último dia do mês.
- **Tela `/parcelamentos` (`components/parcelamentos-view.tsx`, `components/parcelamento-sheet.tsx`, `components/parcelamento-detail-sheet.tsx`):** Cabeçalho com título `"Dívidas"` em `headline-medium` e botão preenchido `"Novo parcelamento"`. Cartão de topo `"Quanto ainda devo"` com o total devido em `headline-small` (`<Money/>`) e texto de apoio `"em X parcelamentos, Y parcelas restantes"`. Cartões em `surface-container-low` (canto 16px) com ícone de 16px da etiqueta, `"X de Y pagas"`, barra linear de 4px, `"Restam N parcelas, R$ ..."`, `"Última em DD/MM/AAAA"` e `"Próxima: DD/MM, R$ ..."`. Quitados ficam em seção recolhível `"Quitados"`. Tocar abre a folha de detalhe com todas as parcelas (marcáveis como pagas) e ações `"Editar"` e `"Excluir"` (com opções de manter ou apagar parcelas pendentes).
- **Linha na Home (`components/debts-home-card.tsx`):** Exibida abaixo dos cartões de planos apenas quando há ao menos um parcelamento não quitado (`"Dívidas: restam R$ ..."` com `<Money/>`), levando a `/parcelamentos`.

## 18. Previsto x realizado

- **Marcar como feito (`components/tasks-provider.tsx`):** A mesma gravação define `feito = true`, `feito_em` (data local de hoje) e, se o item tiver valor e `valor_pago` nulo, `valor_pago = valor`. Desmarcar zera `feito`, `feito_em` e `valor_pago`. Editar o valor previsto de um item feito não altera `valor_pago`.
- **Aviso ao marcar item com valor (`components/toast.tsx`):** Snackbar de 6 segundos com `"Pago R$ 374,00"` (saída) ou `"Recebido R$ 500,00"` (entrada), seguindo o modo discreto, e ação de texto `"Corrigir"` (botão focável por teclado, `inverse-primary`) que abre a folha de edição já focada em `"Valor pago"` (`components/correct-paid-host.tsx`). Nunca bloqueia: o check continua instantâneo.
- **Folha de edição e item:** Itens feitos com valor mostram o campo `"Valor pago"` (`"Valor recebido"` em entradas) com apoio `"Previsto: R$ ..."` (aceita 0; vazio volta ao previsto). No `TaskItem`, valor pago diferente do previsto aparece no lugar do previsto, com `"previsto R$ ..."` em `body-small` abaixo (somente no modo não compacto).
- **Helpers (`lib/plans.ts`):** `valorEfetivo`, `saldoRealizado`, `projecaoAtualizada`, `economiaTotal` (só saídas com `valor_pago < valor`), `somaRealizada` e `hasFeitoComValor`.
- **Detalhe do plano:** Com ao menos um item feito com valor, exibe `"Realizado até agora"`, `"Projeção atualizada ao fim do plano"` (diferença sobre o projetado original: `primary` se melhor, `error` se pior) e `"Economizado em descontos"` (quando maior que zero); o `WeekSummary` do detalhe ganha a linha `"Realizado"` (prop `showRealized`, sem afetar Home nem Agenda).
- **Dívidas:** `/parcelamentos` mostra `"Economizado em descontos: R$ ..."` sob `"Quanto ainda devo"`. Parcelamento com `quitado_em` é quitado (restante 0), fica em `"Quitados"` com `"Quitado em DD/MM/AAAA"` e `"Pagou R$ X de R$ Y"` quando há economia. A folha de detalhe tem `"Quitar o restante"` (diálogo com valor total pago, data do pagamento e `"Economia"`/`"Acréscimo"` ao vivo) que chama `supabase.rpc("quitar_parcelamento", { p_id, p_valor, p_data })` de forma otimista, com reversão e aviso em caso de erro. Não existe reabrir.

## 19. Check-in semanal

- **Regra da semana (`lib/checkin.ts`):** `semanaDoCheckin(hojeISO, checkins, planoId)` retorna a segunda-feira da semana atual quando hoje é domingo (se ainda não houver check-in daquela semana), a segunda-feira da semana anterior quando hoje é segunda-feira e o check-in anterior não foi feito, e `null` nos demais dias. O plano ativo padrão da Home (`escolherPlanoDoCheckin`) é o plano ativo com mais itens com valor (desempatando por `data_fim` mais próxima).
- **Cartão na Home (`components/checkin-home-card.tsx`):** Exibido abaixo do cabeçalho em `secondary-container` apenas quando `semanaDoCheckin` retorna uma semana para o plano ativo escolhido: `"Check-in de 16 a 22 de novembro"` com botão de texto `"Fazer agora"` apontando para `/checkin?semana=<segunda>&plano=<id>`.
- **Tela `/checkin` (`components/checkin-view.tsx`):** Cabeçalho com título `"Check-in"` e o intervalo da semana, seletor de plano (quando há mais de um plano ativo) e cartões `surface-container-low` (canto 16px, espaçamento 12px):
  * **Pendentes da semana:** itens do plano com `data <= fimSemana` e `feito = false`, com seleção circular para marcar como feito, valor (`<Money/>`) e botão `"Adiar"` (menu com `"Para segunda"` e `"Para amanhã"`). Quando vazio, exibe `"Tudo feito nesta semana."` com ícone de visto.
  * **Saldo na conta:** campo obrigatório `"Quanto você tem hoje?"` (`R$`) com texto de apoio `"Some o que estiver disponível na conta."`.
  * **Comparação ao vivo:** `"Projetado ao fim da semana"`, `"Realizado (itens marcados)"`, `"Informado (sua conta)"` e destaque `"Diferença: informado menos projetado"` (`"R$ X acima do projetado"` em `primary`, `"R$ X abaixo do projetado"` em `error` ou `"Exatamente como projetado"`).
  * **Observação:** campo multilinha opcional (até 300 caracteres).
  * **Ação e Histórico:** botão preenchido `"Salvar check-in"` (ou `"Atualizar check-in"` quando já existe registro para a semana), gravando via `saveCheckin` (upsert otimista) e voltando à Home com o aviso `"Check-in salvo"`. Abaixo, lista os últimos 8 check-ins do plano (tocáveis para abrir aquela semana); também acessível pelo menu de Ajustes e pelo detalhe do plano (`"Fazer check-in"` + histórico).

## 20. Gráfico do saldo

- **Série e resumo (`lib/saldo-series.ts`):** `serieDeSaldo(plano, tarefas, hojeISO)` gera um ponto inicial (`saldo_inicial`) e um ponto acumulado por data com itens com valor do plano, com as séries `"Previsto"` (`valor` previsto de todos os itens) e `"Atualizado"` (`valorEfetivo` nos feitos e `valor` nos pendentes). `resumoDaSerie(serie)` calcula o menor saldo (valor e data), quantidade de datas com saldo atualizado abaixo de zero e o saldo final de cada série.
- **Componente (`components/saldo-chart.tsx`):** SVG responsivo (`viewBox="0 0 640 240"`, `touch-action: pan-y`) posicionado no detalhe do plano em um cartão `surface-container-low` (canto 16px) com título `"Saldo ao longo do plano"`. Desenha curvas em degraus (`"Atualizado"` sólida de 2px em `primary`, `"Previsto"` tracejada de 2px em `on-surface-variant` a 70%), área negativa de `"Atualizado"` preenchida em `error` a 20%, linha vertical de `"hoje"`, marcador circular no menor saldo atualizado (`"menor: DD/MM"`), leitura por toque/ponteiro em cartão `surface-container-high` e resumo textual abaixo do gráfico. No modo discreto, oculta os números do eixo Y (mantendo apenas a linha do zero) e mascara os valores com `<Money/>`.

## 21. Gastos e limites

- **Cálculo e store (`lib/gastos.ts`, `components/tasks-provider.tsx`):** `mesDoItem(tarefa)` define o mês (`YYYY-MM`) em que cada item conta: o mês de `feito_em` (ou `data` se nulo) quando feito, e o mês de `data` quando pendente. `gastosDoMes(tarefas, etiquetas, mesISO)` agrupa somente itens de saída (`tipo === "saida"`) com valor por etiqueta (e `"Sem etiqueta"`, `etiqueta_id = null`), somando `pago` (`valor_pago ?? valor` dos feitos), `previsto` (`valor` dos pendentes) e `total`, ordenado por `total` decrescente com `"Sem etiqueta"` por último. O provedor carrega `public.limites` e expõe `setLimite(etiquetaId, valor)` (upsert otimista por `user_id,etiqueta_id`) e `removeLimite(etiquetaId)`.
- **Tela `/gastos` (`components/gastos-view.tsx`, `components/gasto-etiqueta-sheet.tsx`):** Cabeçalho `"Gastos"` em `headline-medium`, seletor de mês com botões de 48px e botão `"Este mês"` quando fora do mês atual, e cartão de totais (`"Pago no mês"` e `"Previsto a pagar"` com `<Money/>`). Cada etiqueta é exibida em cartão `surface-container-low` (canto 16px) com chip, total e barra horizontal de 12px (`rounded-full`, `role="img"` e `aria-label` respeitando o modo discreto): parte preenchida para `pago` na cor da etiqueta (`--md-on-tag-<cor>-container`) e parte clara a 35% para `previsto`, acrescida de traço vertical de 2px na posição do limite quando houver (`"Restam R$ X"`, `"Previsto passa R$ X do limite"` ou `"Limite estourado em R$ X"` em `error`). Tocar abre a folha com `"Definir limite mensal"` e a lista de itens do mês (`TaskItem compact`).

## 22. Adiar, desfazer exclusão, busca na Agenda e exportação

- **Adiar (`components/delete-sheet.tsx`, `components/home-view.tsx`, `components/tasks-provider.tsx`):** No menu `"mais"` do item, a opção `"Adiar"` abre uma folha com `"Amanhã"`, `"Próxima segunda"` (`nextMondayISO(hoje)`) e `"Escolher data"` (`TextField type="date"`), aplicando `postponeTask` de forma otimista com o aviso `"Item adiado para DD/MM"` e ação `"Desfazer"` (ou revertendo com `"Já existe um item dessa conta nessa data."` em erro `23505`). Na Home, o cartão `"Atrasadas"` exibe `"Adiar para hoje"`, abrindo o diálogo `"Mover N itens atrasados para hoje?"` e atualizando todos em uma requisição com `"Desfazer"`.
- **Desfazer exclusão (`components/tasks-provider.tsx`):** `"Excluir só esta"` remove o item e grava no banco na hora, exibindo `"Item excluído"` por 6 segundos com `"Desfazer"` (guardado apenas em memória, reinserindo o mesmo `id` e todos os campos originais).
- **Busca na Agenda (`components/agenda-view.tsx`):** Botão `"Buscar"` (lupa 48px) abre o campo `"Buscar itens"` com foco automático, botões limpar e fechar, busca sem diferenciar maiúsculas ou acentos (`normalize("NFD")`) combinada aos filtros, abertura automática de meses e semanas com resultados, contagem `"N resultados"`/`"Nenhum resultado"` e restauração do estado anterior de meses e semanas ao limpar ou fechar.
- **Exportar dados (`lib/export.ts`, `components/export-sheet.tsx`, `components/app-header.tsx`):** Item `"Exportar dados"` nos Ajustes abre folha com `"Exportar tudo (JSON)"` (`feito-AAAA-MM-DD.json`, versão 1, indentação 2) e `"Exportar itens (CSV)"` (`feito-AAAA-MM-DD.csv`, BOM UTF-8, `;`, aspas duplas com escape, decimais com vírgula, ordenado por data), entregues via `navigator.share` no iOS ou download por `Blob` com aviso `"Arquivo gerado"`.

## 23. Sonhos

- **Domínio e store (`lib/sonhos.ts`, `components/tasks-store/actions-sonhos.ts`):** Cada sonho (`public.sonhos`) tem título obrigatório e campos opcionais de nota/descrição, valor estimado, prazo (`YYYY-MM-DD`), etiqueta e lista de passos checáveis em `jsonb` (`{ id, titulo, feito }`). A ordenação coloca sonhos em andamento primeiro (com prazo mais próximo primeiro, depois sem prazo por `criado_em` decrescente) e realizados por `realizado_em` decrescente. Concluir todos os passos não marca o sonho como realizado automaticamente.
- **Tela `/sonhos` (`components/sonhos-view.tsx`):** Cabeçalho `"Sonhos"` em `headline-medium` com botão preenchido `"Novo sonho"`, cartão superior enxuto com contagem de em andamento, realizados e soma de valor estimado dos em andamento (`<Money/>`), lista de cartões em andamento (`surface-container-low`, canto de 16px) com seleção circular direta, chip `.tag-<cor>`, prazo, `<Money/>` e barra linear de 4px com contagem de passos (`"X de Y passos"`), além de seção recolhível `"Realizados"`.
- **Folhas (`components/sonho-sheet.tsx`, `components/sonho-detail-sheet.tsx`):** Renderizadas via portal com bloqueio de rolagem e fechamento por `Escape`. `SonhoSheet` cria/edita título, nota, valor estimado, prazo, etiqueta e passos. `SonhoDetailSheet` exibe os metadados, permite marcar/adicionar/remover passos inline, destaca `"Marcar como realizado"` quando todos os passos estão concluídos (ou `"Reabrir sonho"` quando realizado), e oferece `"Editar"` e `"Excluir"` (com diálogo de confirmação).
- **Acesso:** Item `"Sonhos"` no menu de Ajustes (`components/app-header.tsx`) com `StarIcon` inline e cartão-atalho compacto `min-h-14` na Home (`components/home-view.tsx`) levando a `/sonhos`.

## 24. Módulo Financeiro independente (`/financeiro`)

- **Isolamento completo (`lib/financeiro.ts`, `components/financeiro/use-financeiro.tsx`):** Módulo 100% separado de tarefas, planos, check-ins, hábitos e sonhos. Possui tabelas próprias (`fin_config`, `fin_contas_fixas`, `fin_financiamentos`, `fin_lancamentos`) e store próprio com cache local em `localStorage` (`feito:financeiro:v1:<userId>`) e mutações otimistas com reversão e aviso.
- **Largura expandida exclusiva no desktop (`components/app-shell.tsx`):** Apenas em `/financeiro` (e subrotas) o container principal e o cabeçalho (`AppHeader`) expandem no desktop para `md:max-w-4xl lg:max-w-6xl` (`1152px`), enquanto todas as demais rotas permanecem estritamente em `max-w-[600px]`. A barra flutuante não recolhe em `/financeiro`.
- **Dashboard (`components/financeiro/financeiro-view.tsx`):** Cabeçalho com título `"Financeiro"`, seletor de mês (`"Dezembro de 2026"` + `"Mês atual"`), ajuste de `"Saldo inicial"`, botão preenchido `"Novo lançamento"` e 4 abas internas responsivas (`"Visão geral"`, `"Lançamentos"`, `"Contas fixas"`, `"Financiamentos"`).
  * **Visão geral (`lg:grid-cols-12`):** 4 KPIs no topo (`"Saldo após tudo"` em `primary-container` ou `error-container` quando negativo com `"Saldo pago hoje"`, `"Entradas do mês"`, `"Saídas do mês"` e `"Resultado do mês"`), gráfico SVG inline de barras de 6 meses (`components/financeiro/financeiro-chart.tsx`), lista `"Próximos pendentes do mês"` com baixa em 1 clique, barras `"Gastos por categoria"`, `"Resumo de saldo"` estilo planilha e cartão `"Compromissos fixos e financiamentos"` com atalhos diretos para as respectivas abas.
  * **Lançamentos:** busca NFD sem acento e filtros por tipo/status; selos sutis `"Fixa"` e `"Parcela"` nos lançamentos gerados por regras; tabela limpa no desktop e lista compacta `min-h-12` no mobile, com rodapé de totais e confirmação de exclusão via portal.
  * **Contas fixas (`components/financeiro/conta-fixa-sheet.tsx`):** geração automática idempotente em `public.fin_lancamentos` (`mesAtual` até `+3 meses` no carregamento e até `+12 meses` ao navegar para meses futuros), resumo mensal de entradas/saídas fixas ativas, lista com chave `role="switch"` de ativar/pausar, próximo vencimento, edição e exclusão com escolha sobre pendentes futuros.
  * **Financiamentos (`components/financeiro/financiamento-sheet.tsx`, `components/financeiro/financiamento-detail-sheet.tsx`):** cobre financiamentos longos (até 420 parcelas) e parcelamentos, com geração em lotes de 200, resumo de saldo restante/compromisso mensal/economia em descontos, lista `"Em andamento"` com barra de progresso M3, seção recolhível `"Quitados"` e folha de detalhe com baixa direta por parcela, edição rápida via `LancamentoSheet` e `"Quitação antecipada"` via RPC `fin_quitar_financiamento`.
  * **Folhas e privacidade (`components/financeiro/lancamento-sheet.tsx`, `saldo-inicial-sheet.tsx`, `conta-fixa-sheet.tsx`, `financiamento-sheet.tsx`, `financiamento-detail-sheet.tsx`):** modais via `createPortal` com travamento de rolagem e `Escape`; todos os valores monetários (incluindo eixos e painéis do gráfico e avisos) usam `<Money />` e `formatMoney(..., { discreet })`. O menu de Ajustes (`components/app-header.tsx`) concentra o acesso financeiro na entrada única `"Financeiro"` (`/financeiro`).









