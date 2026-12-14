# Músicas e demandas

Os ministérios de uma igreja têm necessidades diferentes. Por isso, cada ministério (`Department`) pode habilitar individualmente dois módulos extras nas suas configurações:

- **`hasSongs` (Músicas):** ativa o repertório musical vinculado a cada escala de culto.
- **`hasDemands` (Demandas):** ativa o quadro interno de tarefas do ministério.

---

## Repertório musical (Músicas)

Projetado especialmente para equipes de louvor, som e projeção/mídia, o módulo de **Músicas** centraliza o repertório de cada culto em um só lugar.

![Repertório do culto no Servus](../assets/images/preview-songs.png)

### O que você pode fazer no repertório

- **Busca integrada no catálogo:** pesquise músicas pelo nome ou artista diretamente no catálogo **Deezer**, trazendo automaticamente título, artista, álbum, capa e duração.
- **Prévia de áudio de 30 segundos:** ouça um trecho da faixa sem sair do aplicativo para confirmar a versão escolhida.
- **Sugestão de tom e BPM:** obtenha automaticamente sugestões de **tom musical** (`musicalKey`) e **BPM** (via Deezer / ReccoBeats) e ajuste conforme o arranjo da igreja.
- **Letras integradas:** carregue letras automaticamente via **LRCLIB** ou edite manualmente no campo de letra.
- **Observações por música:** registre instruções rápidas (ex.: *"subir meio tom no último refrão"*, *"introdução só no piano"*).
- **Agrupamento por dia:** a aba **Músicas** organiza os repertórios por data, facilitando a consulta em eventos de vários dias ou fins de semana com vários cultos.
- **Ordenação e cópia de setlist:** reordene a sequência do culto ou **copie um set completo** de uma escala anterior para economizar tempo.

### Quem pode editar o repertório

| Papel | Permissão no repertório |
| :---- | :---------------------- |
| **Administrador** | Edita o repertório de qualquer ministério com `hasSongs`. |
| **Líder Geral / Gerente do Ministério** | Edita o repertório de qualquer escala dos seus ministérios com `hasSongs`. |
| **Responsável das Escalas / Voluntário** | Pode editar o repertório das escalas em que estiver **escalado e com presença confirmada** (sem pedido de troca nem recusa). |

---

## Demandas (Tarefas do ministério)

Nem todo serviço na igreja acontece apenas no horário do culto: há artes para criar, equipamentos para revisar, compras para fazer ou visitas para organizar. O módulo de **Demandas** cobre essas tarefas internas.

![Painel de demandas do ministério no Servus](../assets/images/preview-demands.png)

### Como funciona

- **Criação:** qualquer membro vinculado a um ministério com `hasDemands` ativado (ou um Administrador) pode criar demandas naquele ministério.
- **Campos da demanda:** título, descrição detalhada, prazo opcional (`dueAt`), status (`Em progresso` ou `Finalizado`) e **múltiplos responsáveis** (`DemandAssignee`).
- **Filtros rápidos e busca:** o painel permite alternar entre **Todas**, **Em progresso** e **Finalizadas** e pesquisar demandas por título ou responsável.
- **Notificações automáticas:** os responsáveis recebem avisos quando são atribuídos (`DEMAND_ASSIGNED`), removidos (`DEMAND_UNASSIGNED`), quando a demanda é atualizada (`DEMAND_UPDATED`), concluída (`DEMAND_COMPLETED`), reaberta (`DEMAND_REOPENED`) ou excluída (`DEMAND_DELETED`).
- **Permissões de edição e conclusão:**
  - `Gerente do Ministério`, `Líder Geral` e `Administrador` gerenciam qualquer demanda do ministério;
  - o criador ou qualquer responsável atribuído também pode editar e atualizar o status da demanda (desde que respeitadas as regras de responsabilidade).
- **Limpeza automática:** demandas concluídas há mais de **15 dias** são removidas automaticamente em segundo plano para manter o painel sempre leve e focado no que importa.
