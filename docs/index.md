---
title: Servus — Escalas, agenda e ministérios da sua igreja em um só lugar
description: Documentação oficial do Servus, o aplicativo web (PWA) para igrejas organizarem ministérios, escalas de voluntários, agenda anual, demandas e repertórios.
hide:
  - navigation
  - toc
---

<div class="svs-landing">

  <!-- HERO -->
  <section class="svs-hero">
    <div class="svs-hero-inner">
      <div class="svs-brand-lockup">
        <img class="svs-only-light" src="assets/brand/servusLogo-dark.svg" alt="Servus">
        <img class="svs-only-dark" src="assets/brand/servusLogo.svg" alt="Servus">
      </div>

      <div>
        <span class="svs-pill">Aplicativo Web (PWA) · Documentação Oficial</span>
      </div>

      <h1>Escalas, agenda e ministérios da sua igreja em um só lugar.</h1>

      <p class="svs-hero-lead">
        A liderança monta as escalas e a agenda do ano, enquanto os voluntários confirmam presença,
        pedem trocas e consultam o repertório direto pelo celular — sem planilhas nem grupos de mensagem.
      </p>

      <div class="svs-actions">
        <a class="svs-btn svs-btn--primary" href="guia-de-uso/primeiros-passos/">Começar pelo Guia de Uso</a>
        <a class="svs-btn svs-btn--secondary" href="implantacao/docker-compose/">Como implantar o projeto</a>
        <a class="svs-btn svs-btn--secondary" href="https://github.com/DanVi-Solutions/ServusApp" target="_blank" rel="noopener">Ver no GitHub</a>
      </div>
    </div>

    <div class="svs-hero-stage" data-hero-stage>
      <div class="svs-stage-deck">
        <div class="svs-stage-card" data-stage-card data-pos="front">
          <img src="assets/images/preview-login.png" alt="Tela de login no Servus">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="right" aria-hidden="true">
          <img src="assets/images/preview-schedules.png" alt="Escala do mês no Servus">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="back" aria-hidden="true">
          <img src="assets/images/preview-songs.png" alt="Repertório do culto no Servus">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="left" aria-hidden="true">
          <img src="assets/images/preview-agenda.png" alt="Agenda anual pública no Servus">
        </div>
      </div>

      <div class="svs-stage-controls" role="tablist" aria-label="Telas em destaque">
        <button type="button" class="svs-stage-tab is-active" role="tab" aria-selected="true" aria-label="Tela de login" title="Tela de login" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Escala do mês" title="Escala do mês" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Repertório do culto" title="Repertório do culto" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Agenda anual" title="Agenda anual" data-stage-tab></button>
      </div>
    </div>
  </section>

  <!-- 3 PILARES -->
  <section class="svs-pillars" aria-label="Diferenciais do Servus">
    <article class="svs-pillar">
      <span class="svs-pillar-tag">Sem senha</span>
      <h3>Entrada por código de credencial</h3>
      <p>
        Cada voluntário acessa com seu próprio código de credencial, com fluxos simples de primeiro acesso
        e recuperação conduzidos pela liderança.
      </p>
    </article>

    <article class="svs-pillar">
      <span class="svs-pillar-tag">No ritmo de cada pessoa</span>
      <h3>Respeita a rotina dos voluntários</h3>
      <p>
        Considera disponibilidade semanal por turno, o culto de domingo que a pessoa frequenta e períodos
        de ausência cadastrados antes de escalar.
      </p>
    </article>

    <article class="svs-pillar">
      <span class="svs-pillar-tag">Mobile-first PWA</span>
      <h3>Instalável e com notificações</h3>
      <p>
        Funciona no navegador e pode ser instalado na tela inicial do celular, com avisos via Web Push,
        check-in presencial por QR Code e acesso rápido por QR Code no computador.
      </p>
    </article>
  </section>

  <!-- RECURSOS -->
  <section class="svs-section" id="recursos">
    <div class="svs-section-head">
      <span class="svs-kicker">O que a plataforma oferece</span>
      <h2>Tudo o que os ministérios precisam no dia a dia</h2>
      <p>
        Cada módulo do Servus foi desenhado para reduzir atrito entre liderança e equipe, centralizando
        a operação da igreja em uma experiência clara no desktop e no celular.
      </p>
    </div>

    <div class="svs-grid">
      <article class="svs-card">
        <span class="svs-card-badge">01</span>
        <h3>Escalas do mês</h3>
        <p>
          Rascunho e publicação, início e término, eventos de vários dias com subescalas diárias,
          preenchimento manual, automático ou voluntário, confirmação, check-in por QR Code até as
          <code>23:59</code> e exportação em imagem.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--amber">02</span>
        <h3>Trocas entre voluntários</h3>
        <p>
          Imprevisto na semana? O voluntário indica um substituto do próprio ministério e a escala é
          atualizada automaticamente assim que o colega aceita.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--success">03</span>
        <h3>Agenda anual pública</h3>
        <p>
          Calendário público sem necessidade de login, com eventos de vários dias, criação a partir de
          cultos modelo, antecedência configurável por ministério e geração automática de escalas.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge">04</span>
        <h3>Disponibilidade e ausências</h3>
        <p>
          Grade semanal por turno (manhã, tarde e noite), preferência de culto de domingo e bloqueios
          de períodos de viagem ou ausência com detecção de conflitos.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--worship">05</span>
        <h3>Repertório musical</h3>
        <p>
          Músicas vinculadas a cada culto e agrupadas por dia, com busca de faixas, prévia de áudio,
          capa, tom, BPM, observações e letras para a equipe de louvor.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--success">06</span>
        <h3>Demandas e notificações</h3>
        <p>
          Tarefas internas por ministério com prazo e múltiplos responsáveis, além de notificações
          no app, Web Push no dispositivo e gestão de aparelhos conectados.
        </p>
      </article>
    </div>
  </section>

  <!-- TELAS DA PLATAFORMA -->
  <section class="svs-section" id="telas">
    <div class="svs-section-head">
      <span class="svs-kicker">Por dentro do Servus</span>
      <h2>Interface pensada para clareza e agilidade</h2>
      <p>
        Do planejamento mensal ao check-in no dia do culto, todas as telas seguem o mesmo sistema visual
        com suporte nativo a modo claro e modo escuro.
      </p>
    </div>

    <div class="svs-gallery">
      <figure class="svs-shot svs-shot--featured">
        <div class="svs-shot-media">
          <img src="assets/images/preview-schedules.png" alt="Tela de escala do mês no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Escala do mês</h3>
          <p>
            Próxima escala em destaque, eventos de vários dias com subescalas, confirmação e check-in
            por QR Code liberados até as <code>23:59</code> do último dia, equipe expansível e filtros rápidos.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/escalas-e-trocas/">Explorar guia de escalas →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-login.png" alt="Tela de entrada com código de credencial e QR Code no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Entrada sem senha e QR Code</h3>
          <p>
            Acesso por código de credencial individual ou aprovação rápida pelo celular principal
            diretamente na tela de login do computador.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/primeiros-passos/">Ver primeiros passos →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-agenda.png" alt="Tela de agenda anual pública no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Agenda anual pública</h3>
          <p>
            Calendário mensal interativo sem login para toda a igreja acompanhar cultos, conferências de
            vários dias e eventos do ano — agora com criação a partir de cultos modelo.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/agenda-e-recorrentes/">Ver agenda anual →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-availability.png" alt="Tela de minha disponibilidade no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Minha disponibilidade</h3>
          <p>
            Grade semanal por turno (manhã, tarde, noite ou dia inteiro), escolha do culto de domingo
            preferido e registro de ausências futuras.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/disponibilidade-e-ausencias/">Ver disponibilidade →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-songs.png" alt="Tela de repertório do culto no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Repertório musical</h3>
          <p>
            Setlist completo de cada culto agrupado por dia, com busca no catálogo, prévia de áudio, tom,
            BPM, letras integradas e consulta aos próximos setlists.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/musicas-e-demandas/">Ver repertório →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-demands.png" alt="Tela de demandas do ministério no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Demandas do ministério</h3>
          <p>
            Painel de tarefas internas com filtros por andamento, responsáveis atribuídos,
            prazos de entrega e conclusão em um clique.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/musicas-e-demandas/#demandas-tarefas-do-ministerio">Ver demandas →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="assets/images/preview-reports.png" alt="Tela de relatórios de participação no Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Relatórios de participação</h3>
          <p>
            Indicadores reais para liderança (cobertura, confirmação, check-in, recusas, trocas, faltas e
            saúde da equipe) com snapshots mensais de 12 meses, além da visão individual.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/escalas-e-trocas/#relatorios-de-participacao">Ver relatórios →</a>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- TUTORIAIS EM VÍDEO -->
  <section class="svs-section" id="tutoriais">
    <div class="svs-section-head">
      <span class="svs-kicker">Veja na prática</span>
      <h2>Aprenda a usar o Servus em poucos minutos</h2>
      <p>
        Assista aos tutoriais oficiais em vídeo — um tour geral pelo aplicativo para voluntários e um guia
        dedicado para quem lidera ministérios.
      </p>
    </div>

    <div class="svs-video-grid">
      <article class="svs-video-card">
        <div class="svs-video-player">
          <video controls preload="metadata" playsinline poster="assets/images/preview-schedules.png">
            <source src="assets/videos/Servus%20-%20Tutorial%20do%20app.mp4" type="video/mp4">
            Seu navegador não suporta a reprodução de vídeo HTML5.
          </video>
        </div>
        <div class="svs-video-body">
          <div class="svs-video-meta">
            <span class="svs-video-tag">Visão geral · Voluntários</span>
          </div>
          <h3>Tutorial do aplicativo</h3>
          <p>
            Como entrar com sua credencial, acompanhar escalas, confirmar presença, pedir trocas e configurar sua rotina.
          </p>
        </div>
      </article>

      <article class="svs-video-card">
        <div class="svs-video-player">
          <video controls preload="metadata" playsinline poster="assets/images/preview-agenda.png">
            <source src="assets/videos/Servus%20-%20Tutorial%20do%20Lider%20Geral.mp4" type="video/mp4">
            Seu navegador não suporta a reprodução de vídeo HTML5.
          </video>
        </div>
        <div class="svs-video-body">
          <div class="svs-video-meta">
            <span class="svs-video-tag svs-video-tag--leader">Liderança · Líder Geral</span>
          </div>
          <h3>Tutorial do Líder Geral</h3>
          <p>
            Como coordenar múltiplos ministérios, montar escalas com segurança, gerenciar participantes e eventos recorrentes.
          </p>
        </div>
      </article>
    </div>
  </section>

  <!-- PAPÉIS -->
  <section class="svs-section" id="papeis">
    <div class="svs-section-head">
      <span class="svs-kicker">Controle de acesso</span>
      <h2>Adaptado ao papel de cada pessoa na igreja</h2>
      <p>
        Cada credencial vê e gerencia exatamente o que faz sentido para sua responsabilidade,
        com permissões validadas tanto na interface quanto na API.
      </p>
    </div>

    <div class="svs-roles">
      <article class="svs-role">
        <div class="svs-role-level">NÍVEL 01</div>
        <h3>Voluntário</h3>
        <p>Consulta escalas, confirma presença, faz check-in, solicita trocas e mantém sua disponibilidade.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">NÍVEL 02</div>
        <h3>Responsável das Escalas</h3>
        <p>Monta, edita, publica e preenche escalas do seu ministério, acompanhando confirmações.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">NÍVEL 03</div>
        <h3>Gerente do Ministério</h3>
        <p>Gerencia participantes, credenciais, demandas e repertórios dentro do seu ministério.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">NÍVEL 04</div>
        <h3>Líder Geral</h3>
        <p>Atua em múltiplos ministérios, cria eventos recorrentes e coordena equipes de forma integrada.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">NÍVEL 05</div>
        <h3>Administrador</h3>
        <p>Administra ministérios, agenda anual global, relatórios gerais e configurações da plataforma.</p>
      </article>
    </div>
  </section>

  <!-- FAIXA ARQUITETURA & LICENÇA -->
  <section class="svs-band" id="plataforma">
    <div>
      <span class="svs-kicker">Arquitetura moderna</span>
      <h2>Construído em monorepo, pronto para rodar em containers</h2>
      <p>
        O Servus combina uma API REST modular com documentação OpenAPI automática e um frontend PWA
        rápido e responsivo. Distribuído sob a licença <strong>PolyForm Noncommercial 1.0.0</strong>,
        gratuito para uso pessoal, igrejas e organizações sem fins lucrativos.
      </p>
      <div class="svs-band-chips">
        <span class="svs-chip">Next.js 16 · React 19</span>
        <span class="svs-chip">Node.js · Express 5</span>
        <span class="svs-chip">Prisma 7 · PostgreSQL 16</span>
        <span class="svs-chip">Zod · OpenAPI</span>
        <span class="svs-chip">Web Push · QR Code</span>
        <span class="svs-chip">Docker · Turborepo</span>
      </div>
    </div>

    <div class="svs-band-cta">
      <p>
        Explore a documentação completa — do guia diário para voluntários até o self-hosting em Docker,
        arquitetura interna e referência da API.
      </p>
      <a class="svs-btn svs-btn--light" href="desenvolvimento/arquitetura/">
        Explorar arquitetura e API
      </a>
      <a class="svs-btn svs-btn--secondary" href="comunidade/como-contribuir/" style="color:#f4f1ec !important; background:rgba(255,255,255,0.08); border-color:rgba(255,255,255,0.18);">
        Guia de contribuição
      </a>
    </div>
  </section>

</div>
