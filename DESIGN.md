# DESIGN.md

Referência visual do Servus para quem for criar ou alterar telas. A arquitetura e as convenções de código estão no [AGENTS.md](./AGENTS.md).

A fonte da verdade dos tokens é [`apps/web/src/app/globals.css`](./apps/web/src/app/globals.css). Se um valor daqui divergir de lá, vale o CSS, e este arquivo deve ser corrigido.

## 1. Regras inegociáveis

### Sem eyebrow

Não coloque um texto pequeno acima do título para anunciar a seção, seja em maiúsculas ou não. O título se explica sozinho. Se a informação for útil, ela vai no subtítulo, abaixo. Vale também para as imagens exportadas em PNG.

```jsx
// Errado
<p className={styles.eyebrow}>DETALHES DA DEMANDA</p>
<h2>Editar vídeo do culto</h2>

// Certo
<h2>Editar vídeo do culto</h2>
<p>Mídia · até 12/12</p>
```

### Tag é a palavra e a cor dela, sem ponto

Em tags novas, nunca coloque um ponto colorido à esquerda da palavra. A cor indica a categoria, e a palavra diz qual é.

Ícone é permitido quando ajuda a reconhecer a tag, como em `SubstitutionTag`. O contorno animado dela é uma exceção, não um padrão para novas tags.

```jsx
// Errado
<span className={styles.statusPill}>
  <span className={styles.statusDot} aria-hidden="true" />
  Em progresso
</span>

// Certo
<span className={styles.statusPill}>Em progresso</span>
```

Vale também para "Ao vivo": o destaque vem da cor de perigo, não de um ponto pulsando.

A regra trata de tags. Um ponto **sozinho**, sem palavra ao lado, continua válido como indicador: dias com evento no calendário, páginas do carrossel e etapas do onboarding.

### Exceções: tags que já têm ponto

As tags com ponto destes componentes ficam como estão. Não remova o ponto delas nem as use de modelo: tag nova não leva ponto.

`StaffingChip`, `EventStatusTag`, `LiveEventsCarousel`, `DemandsView`, `DemandDetailDrawer`, `SettingsView`, `ProgramListView`, `ProgramView` (conexão) e `LiveProgramDock`.

## 2. Caráter visual

Claro, calmo e direto. Fundo azul-acinzentado, cartões brancos bem arredondados com sombra leve, um único azul para ações e azul-marinho para blocos de destaque. O tema escuro usa superfícies quase neutras e texto levemente quente.

- **Celular primeiro.** O voluntário usa o app no telefone; a liderança também usa no computador.
- **Uma ação principal por tela ou gaveta.**
- **Cor tem significado.** Azul é ação ou seleção; verde, âmbar e vermelho são estados. Não use como enfeite.
- **As fitas da marca** (`components/ribbons`) ficam no fundo do login, da abertura, da área interna e das telas de retorno. Não as repita dentro de cartões.

## 3. Cores

Use sempre `var(--token)`. Valor hexadecimal em CSS Module só em casos sem equivalente, como o palco escuro da tela de retorno. Token novo precisa de valor nos dois temas.

### Superfícies e texto

| Token                 | Claro     | Escuro    | Uso                              |
| :-------------------- | :-------- | :-------- | :------------------------------- |
| `--surface-workspace` | `#eef2f8` | `#121216` | Fundo do aplicativo              |
| `--surface-card`      | `#ffffff` | `#1a1a21` | Cartões, gavetas, campos         |
| `--surface-muted`     | `#f4f6fa` | `#23232c` | Bloco dentro de um cartão        |
| `--surface-callout`   | `#f1f4f9` | `#22222b` | Observações e descrições         |
| `--surface-chip`      | `#eef1f6` | `#262630` | Tag neutra, botão secundário     |
| `--surface-hover`     | `#f0f3f8` | `#282832` | Item sob o cursor                |
| `--ink-primary`       | `#111827` | `#f4f1ec` | Títulos e texto principal        |
| `--ink-secondary`     | `#5d6676` | `#b0aca4` | Texto de apoio                   |
| `--ink-muted`         | `#717a8a` | `#8a867f` | Detalhe secundário               |
| `--ink-placeholder`   | `#9aa2b1` | `#6e6b66` | Somente exemplo dentro de campos |

Há muitos tokens quase idênticos (`--surface-subtle-alt`, `--border-row-soft` etc.). Prefira os desta página e não crie mais variações.

### Bordas

`--border-card` (contorno de cartão), `--border-divider` (linha divisória), `--border-input` (campos), `--border-subtle` (botão com contorno), `--border-strong` (ênfase).

### Ação e destaque

| Token                | Claro     | Escuro                    | Uso                                 |
| :------------------- | :-------- | :------------------------ | :---------------------------------- |
| `--btn-primary-bg`   | `#1570f2` | `#2f80f5`                 | Botão principal                     |
| `--accent`           | `#1570f2` | `#3b87f6`                 | Foco, seleção, ícone ativo          |
| `--accent-ink`       | `#0b50b9` | `#8dbcff`                 | Texto azul                          |
| `--accent-soft`      | `#dbe8fe` | `rgba(59, 135, 246, .18)` | Fundo de tag azul                   |
| `--accent-tint`      | `#eef4ff` | `rgba(59, 135, 246, .12)` | Fundo de item selecionado           |
| `--featured-card-bg` | `#0f1b3d` | `#101a36`                 | Cartão de destaque                  |
| `--sidebar-bg`       | `#0c1631` | `#0b1024`                 | Menu lateral, escuro nos dois temas |

### Estados

Combine sempre fundo e texto do mesmo par.

| Significado                    | Fundo                     | Texto                     | Borda, se houver          |
| :----------------------------- | :------------------------ | :------------------------ | :------------------------ |
| Sucesso, confirmado, livre     | `--status-success-bg`     | `--status-success-ink`    | `--status-success-border` |
| Atenção, pendente              | `--status-amber-bg`       | `--status-amber-ink`      | `--status-amber-border`   |
| Atenção sobre fundo mais forte | `--status-amber-badge`    | `--status-amber-ink-deep` | `--status-amber-border`   |
| Perigo, recusado, ao vivo      | `--status-danger-bg-pill` | `--status-danger-ink`     | `--status-danger-border`  |
| Informação                     | `--status-info-bg`        | `--status-info-ink`       | nenhuma                   |
| Culto                          | `--status-worship-bg`     | `--status-worship-ink`    | nenhuma                   |
| Destaque, em breve             | `--accent-soft`           | `--accent-ink`            | `--accent-border-soft`    |
| Neutro, encerrado, rascunho    | `--surface-chip`          | `--ink-chip`              | `--border-chip`           |

Erro em campo ou formulário: `--status-error` sobre `--status-error-bg`. Botão destrutivo: `--status-danger-solid`.

### Contraste

Texto comum precisa de 4,5:1. Os pares da tabela acima passam nos dois temas. Cuidados medidos:

- `--ink-muted` no tema claro fica em 4,3:1 sobre o cartão e 3,9:1 sobre o fundo do aplicativo. Para informação necessária em texto pequeno, use `--ink-secondary`.
- `--status-amber-ink` sobre `--status-amber-badge` fica em 3,9:1 no claro. Use `--status-amber-ink-deep`.
- O botão principal no tema escuro fica em 3,8:1. Mantenha o texto dele em peso 600 ou mais e não o reduza.

## 4. Tipografia

- **Outfit** (`--font-sans`) para tudo.
- **Geist Mono** (`--font-mono`) para códigos de credencial e afins.
- Números que mudam ou se alinham, como cronômetros e tabelas: `font-variant-numeric: tabular-nums`.

O código usa dezenas de tamanhos muito próximos. Em telas novas, fique nesta escala:

| Papel                       | Tamanho                          | Peso    | Espaçamento |
| :-------------------------- | :------------------------------- | :------ | :---------- |
| Título da página            | `clamp(1.95rem, 2.6vw, 2.4rem)`  | 700     | `-0.035em`  |
| Título de gaveta ou diálogo | `1.3rem`                         | 700     | `-0.02em`   |
| Título de cartão            | `1.05rem`                        | 700     | `-0.02em`   |
| Subtítulo da página         | `0.95rem` (`0.9rem` no celular)  | 400     | normal      |
| Corpo                       | `0.88rem` a `0.92rem`            | 400–550 | normal      |
| Botão                       | `0.86rem` (`0.95rem` em gavetas) | 600–650 | normal      |
| Rótulo de campo             | `0.82rem`                        | 650     | normal      |
| Apoio e dica                | `0.76rem` a `0.8rem`             | 400–550 | normal      |
| Tag                         | `0.7rem` a `0.75rem`             | 600–700 | normal      |

- `0.7rem` é o mínimo.
- Campos de formulário: pelo menos `1rem` em telas de toque, senão o iOS dá zoom ao focar. Use `max(1rem, 1em)` ou `max(var(--field-font-min), …)`.
- Escreva em caixa normal: "Criar demanda", e não "Criar Demanda" nem "CRIAR DEMANDA".

## 5. Espaçamento, forma e elevação

**Espaçamento.** Escala preferida: `0.25`, `0.35`, `0.5`, `0.75`, `1`, `1.35`, `1.5rem`.

| Situação                      | Valor                                       |
| :---------------------------- | :------------------------------------------ |
| Entre blocos da página        | `1.35rem`                                   |
| Entre cartões                 | `1.2rem`                                    |
| Interior do cartão            | `1.1rem` a `1.35rem`                        |
| Interior da gaveta            | `1.35rem 1.5rem`                            |
| Entre campos / rótulo e campo | `1.1rem` / `0.38rem`                        |
| Entre botões ou tags          | `0.5rem` a `0.65rem` / `0.35rem` a `0.4rem` |

O conteúdo tem no máximo `1180px`, com margem lateral `clamp(1rem, 2.8vw, 2.25rem)`. Respeite `env(safe-area-inset-*)` em elementos fixos.

**Raios**

| Elemento                     | Raio                        |
| :--------------------------- | :-------------------------- |
| Cartão                       | `var(--radius-card)`, 20px  |
| Gaveta no celular, diálogo   | `var(--radius-sheet)`, 28px |
| Bloco interno, aviso, toast  | 14px                        |
| Campo                        | 11px                        |
| Botão dentro da página       | 10px ou 999px               |
| Tag, avatar, botão de gaveta | 999px                       |

**Sombras.** `--shadow-card` em cartões, `--shadow-popover` em menus, `--shadow-drawer` e `--shadow-sheet` em gavetas, `--shadow-modal` em diálogos. Cartões usam sombra **ou** borda, não as duas.

**Camadas.** Aviso de alterações não salvas 35, barra superior 40, menu lateral 50. Gavetas e diálogos são `<dialog>` na camada superior do navegador e não precisam de `z-index`.

## 6. Layout responsivo

| Condição                                                                  | Efeito                                        |
| :------------------------------------------------------------------------ | :-------------------------------------------- |
| `(min-width: 960px) and (hover: hover) and (pointer: fine)`               | Menu lateral fixo: 72px, expande para 236px   |
| Demais casos                                                              | Menu em gaveta, aberto pela barra superior    |
| `(max-width: 559px), (max-width: 640px) and (min-height: 501px)`          | Gaveta lateral vira folha inferior, com 88dvh |
| `(max-width: 639px)`                                                      | Ajustes gerais de celular                     |
| `(min-width: 720px)`                                                      | Cabeçalho da página em linha                  |
| `(orientation: landscape) and (max-height: 500px) and (min-width: 560px)` | Celular deitado                               |

- Reaproveite essas condições. Não invente pontos de quebra próximos.
- Grades: `repeat(auto-fill, minmax(min(285px, 100%), 1fr))`.
- Estilos de `:hover` ficam dentro de `@media (hover: hover) and (pointer: fine)`.
- Prefira propriedades lógicas (`margin-block`, `inset-inline-end`), como no restante do código.

## 7. Componentes

Procure aqui antes de criar. Caminhos relativos a `apps/web/src/`.

| Necessidade                  | Use                                                              |
| :--------------------------- | :--------------------------------------------------------------- |
| Título e subtítulo da página | `composes` de `components/ui/PageHeader.module.css`              |
| Botões de ação no topo       | `components/ui/QuickActions` (viram atalhos redondos no celular) |
| Confirmar uma ação           | `components/ui/ActionDialog`                                     |
| Botão que salva              | `components/ui/SaveButton` e `saveFooterClassName` no rodapé     |
| Salvar em página longa       | `components/ui/FloatingSaveButton`                               |
| Gaveta de formulário         | `components/ui/FormDrawer.module.css` e `lib/rightDrawer.js`     |
| Sucesso ao salvar            | `closeDrawerAfterSave` ou `closeDialogWithSuccess`               |
| Aviso que pede uma ação      | `components/ui/ActionNotice` (`warning` ou `danger`)             |
| Aviso passageiro             | `useToast()`: `success` e `error`                                |
| Carregamento                 | `components/ui/Skeleton`, no formato do conteúdo final           |
| Explicação curta             | `components/ui/HelpHint`                                         |
| Ícones                       | `components/ui/icons.jsx`                                        |
| Barra de rolagem             | `components/ui/AutoHideScrollbar`, já ativo em todo o app        |
| Marca                        | `components/brand/ServusLockup`                                  |
| Marca do Duno, que produz    | `components/brand/DunoLogo`, com a cor `--duno-ink`              |
| Exportação em PNG            | `features/exports/`                                              |

### Botões

- **Principal:** `--btn-primary-bg`, texto `--btn-primary-ink`, altura mínima de 42px.
- **Secundário:** `--surface-card` com borda `--border-subtle`, ou `--surface-chip` sem borda em gavetas.
- **Destrutivo:** `--status-danger-solid`, sempre com confirmação. Ações irreversíveis e amplas pedem confirmação digitada.
- Em gavetas e diálogos, os botões têm 50px de altura e forma de pílula, com "Cancelar" à esquerda e a ação à direita.
- O texto diz o que acontece: "Criar demanda", e não "OK" ou "Enviar".

### Tags

```css
.tag {
  display: inline-flex;
  align-items: center;
  padding: 0.24rem 0.62rem;
  border-radius: 999px;
  background-color: var(--status-success-bg);
  color: var(--status-success-ink);
  font-size: 0.71rem;
  font-weight: 700;
  white-space: nowrap;
}
```

Uma ou duas palavras: "Confirmado", "Em breve", "Rascunho". Não é clicável. Se for, é um filtro ou botão, e precisa parecer um.

### Cartões

Fundo `--surface-card`, `--radius-card`, `--shadow-card`, sem borda. Título primeiro, depois tags e detalhes, ações no rodapé. Não coloque cartão dentro de cartão: use um bloco `--surface-muted`.

### Gavetas

Criação, edição e detalhe abrem em gaveta à direita, que vira folha inferior no celular.

- `<dialog data-side-drawer="right" aria-labelledby={...}>`, com 520px no máximo.
- Botão de fechar no canto e título centralizado, **sem eyebrow**. Corpo rolável e rodapé fixo.
- Abra e feche com `openRightDrawer` e `closeAnimatedRightDrawer`. Chamar `close()` direto quebra a animação e o recolhimento.
- Referência: `features/demands/components/DemandFormDrawer.jsx`.

### Diálogos

`ActionDialog` é para confirmar, não para formulários longos. Escolha `tone` entre `primary`, `danger`, `warning` e `success`, e use `facts` para listar as consequências.

### Formulários

- Rótulo sempre visível acima do campo. O exemplo dentro do campo não o substitui.
- "Obrigatório" e "Opcional" aparecem como tag na linha do rótulo.
- Altura mínima de 44px, borda `--border-input`.
- Erro abaixo do campo, com ícone e texto, ligado por `aria-invalid` e `aria-describedby`. Erro geral antes do rodapé, com `role="alert"`.
- A mensagem diz como resolver: "Informe o título da demanda."

### Vazio, carregando e erro

Toda lista prevê os quatro estados: carregando (esqueleto), vazio (o que é e como começar), erro (o que houve e "Tentar de novo") e com dados.

### Barra de rolagem

Pílula fina na cor `--scrollbar-thumb`, que aparece ao rolar e some 0,9s depois da última rolagem. Vale sozinha para a página, gavetas e listas: não estilize a barra em CSS Module. Use `scrollbar-width: none` só quando outro elemento já indicar que há mais conteúdo, como os pontos de um carrossel.

### Ícones

Traço de 1,75, área de 24×24, `currentColor`, com 14 a 18px na interface. Ícone novo segue esse padrão em `icons.jsx`. Não use emoji nem outra biblioteca. Botão só com ícone precisa de `aria-label`.

## 8. Movimento

| Token             | Uso                         |
| :---------------- | :-------------------------- |
| `--ease-sheet`    | Entrada de gavetas e folhas |
| `--ease-out-expo` | Entrada de conteúdo         |
| `--ease-spring`   | Resposta ao toque, diálogos |

- Cor e fundo: cerca de `0.15s`. Toque: `0.18s`, com `scale(0.96)`. Gaveta: 520ms para abrir, 320ms para fechar.
- Anime `transform` e `opacity`; evite animar tamanho e posição.
- Toda animação respeita `prefers-reduced-motion`.
- Pulsação é permitida em avisos que pedem uma ação da liderança (substituições, conflitos de escala e planejamento da agenda) e no contorno de `SubstitutionTag`. Fora disso, reserve a animação contínua para carregamentos.

## 9. Acessibilidade

- Foco visível: `outline: 2px solid var(--accent)` com `outline-offset: 2px`.
- Área de toque de 44px sempre que possível, nunca abaixo de 36px.
- A cor nunca é a única pista: a palavra da tag já resolve isso.
- Use elementos nativos: `<button>`, `<dialog>`, `<label>`, `<fieldset>`.
- Texto só para leitor de tela usa a classe global `visually-hidden`. Mudanças dinâmicas usam `role="status"` ou `aria-live`.
- Decoração recebe `aria-hidden="true"`.

## 10. Texto da interface

- Português do Brasil, tratando a pessoa por "você".
- Frases curtas e verbos concretos. Sem jargão técnico: "ministério", e não "departamento"; "código", e não "credencial inválida (401)".
- Horário em 24 horas (`18:00`) e datas como `12/12` ou "domingo, 13 de dezembro".
- Use os nomes de papéis de `ROLE_LABELS`, nunca o código do papel.

## 11. Telas com regras próprias

- **Tela de retorno** (`/retorno/[token]`): vista de longe, no palco. Fundo escuro fixo, números enormes em unidades relativas à tela e o mínimo de elementos. Não segue a escala tipográfica acima.
- **Controle ao vivo:** botões grandes e estados inconfundíveis, porque um erro de toque afeta o culto.
- **Agenda anual** (`/agenda-anual`): pública e sem login. Precisa fazer sentido para quem não conhece o app.
- **Política de Privacidade e Termos** (`/privacidade`, `/termos`): públicas e só de leitura. Use os blocos de `features/legal/components/LegalPage.jsx`, seções numeradas e listas curtas, com o assunto em negrito no início do item. Escreva para o voluntário, não para um advogado.
- **Imagens exportadas:** desenhadas em canvas e têm as cores fixas no código. Se a paleta mudar, ajuste também `features/exports/` e os `utils/export*.js` das features.

## 12. Limites

- Sem Tailwind, CSS-in-JS ou biblioteca de componentes: CSS Modules e tokens.
- Sem fontes, gradientes decorativos ou sombras fora desta página.
- `composes` a partir do CSS de outra feature já é comum aqui, mas cria dependência escondida: alterar `RecurringEventsView.module.css` ou `MonthlyScheduleView.module.css` afeta muitas telas. Ao criar algo reutilizável, coloque em `components/ui/`.

### Antes de entregar uma tela

- [ ] Nenhum eyebrow e nenhuma tag nova com ponto.
- [ ] Temas claro e escuro.
- [ ] Celular em pé, celular deitado e computador.
- [ ] Estados de carregando, vazio e erro.
- [ ] Navegação por teclado, com foco visível.
- [ ] Movimento reduzido.
- [ ] Só tokens, sem cores soltas.
