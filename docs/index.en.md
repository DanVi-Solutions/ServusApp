---
title: Servus — Schedules, annual calendar, and church ministries in one place
description: Official documentation for Servus, the web application (PWA) for churches to organize ministries, volunteer schedules, annual calendar, demands, and worship repertoires.
hide:
  - navigation
  - toc
---

<div class="svs-landing">

  <!-- HERO -->
  <section class="svs-hero">
    <div class="svs-hero-inner">
      <div class="svs-brand-lockup">
        <img class="svs-only-light" src="../assets/brand/servusLogo-dark.svg" alt="Servus">
        <img class="svs-only-dark" src="../assets/brand/servusLogo.svg" alt="Servus">
      </div>

      <div>
        <span class="svs-pill">Web App (PWA) · Official Documentation</span>
      </div>

      <h1>Schedules, annual calendar, and church ministries in one place.</h1>

      <p class="svs-hero-lead">
        Leadership builds schedules and the yearly calendar, while volunteers confirm attendance,
        request swaps, and check the worship repertoire straight from their phone—without spreadsheets or chat groups.
      </p>

      <div class="svs-actions">
        <a class="svs-btn svs-btn--primary" href="guia-de-uso/primeiros-passos/">Start with the User Guide</a>
        <a class="svs-btn svs-btn--secondary" href="implantacao/docker-compose/">How to deploy the project</a>
        <a class="svs-btn svs-btn--secondary" href="https://github.com/DanVi-Solutions/ServusApp" target="_blank" rel="noopener">View on GitHub</a>
      </div>
    </div>

    <div class="svs-hero-stage" data-hero-stage>
      <div class="svs-stage-deck">
        <div class="svs-stage-card" data-stage-card data-pos="front">
          <img src="../assets/images/preview-login.png" alt="Servus login screen">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="right" aria-hidden="true">
          <img src="../assets/images/preview-schedules.png" alt="Monthly schedule in Servus">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="back" aria-hidden="true">
          <img src="../assets/images/preview-songs.png" alt="Service repertoire in Servus">
        </div>
        <div class="svs-stage-card" data-stage-card data-pos="left" aria-hidden="true">
          <img src="../assets/images/preview-agenda.png" alt="Public annual calendar in Servus">
        </div>
      </div>

      <div class="svs-stage-controls" role="tablist" aria-label="Featured screens">
        <button type="button" class="svs-stage-tab is-active" role="tab" aria-selected="true" aria-label="Login screen" title="Login screen" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Monthly schedule" title="Monthly schedule" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Service repertoire" title="Service repertoire" data-stage-tab></button>
        <button type="button" class="svs-stage-tab" role="tab" aria-selected="false" aria-label="Annual calendar" title="Annual calendar" data-stage-tab></button>
      </div>
    </div>
  </section>

  <!-- 3 PILLARS -->
  <section class="svs-pillars" aria-label="What makes Servus different">
    <article class="svs-pillar">
      <span class="svs-pillar-tag">Passwordless</span>
      <h3>Credential code login</h3>
      <p>
        Every volunteer signs in with their own credential code, with simple onboarding
        and recovery flows guided by ministry leadership.
      </p>
    </article>

    <article class="svs-pillar">
      <span class="svs-pillar-tag">Respects your routine</span>
      <h3>Built around volunteer availability</h3>
      <p>
        Takes weekly shift availability, each person's preferred Sunday service, and registered
        absence periods into account before scheduling.
      </p>
    </article>

    <article class="svs-pillar">
      <span class="svs-pillar-tag">Mobile-first PWA</span>
      <h3>Installable &amp; notification-ready</h3>
      <p>
        Works in the browser and installs to the phone home screen, with Web Push alerts,
        on-site QR Code check-in, and fast desktop login via QR Code.
      </p>
    </article>
  </section>

  <!-- FEATURES -->
  <section class="svs-section" id="recursos">
    <div class="svs-section-head">
      <span class="svs-kicker">What the platform offers</span>
      <h2>Everything ministries need day to day</h2>
      <p>
        Every Servus module is designed to reduce friction between leadership and volunteers, centralizing
        church operations in a clean experience on desktop and mobile.
      </p>
    </div>

    <div class="svs-grid">
      <article class="svs-card">
        <span class="svs-card-badge">01</span>
        <h3>Monthly schedules</h3>
        <p>
          Draft and publish flow, start and end times, multi-day events with daily sub-schedules,
          manual, automatic, or self-signup filling, confirmation and QR Code check-in until
          <code>23:59</code>, and PNG image export.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--amber">02</span>
        <h3>Volunteer swaps</h3>
        <p>
          Unexpected conflict during the week? The volunteer nominates a teammate from the same ministry,
          and the schedule updates automatically once accepted.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--success">03</span>
        <h3>Public annual calendar</h3>
        <p>
          Public church calendar requiring no login, supporting multi-day events, creation from
          recurring service templates, configurable per-ministry lead times, and automatic schedules.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge">04</span>
        <h3>Availability &amp; absences</h3>
        <p>
          Weekly shift grid (morning, afternoon, evening), Sunday service preference, and travel
          or absence blocking with automatic conflict detection.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--worship">05</span>
        <h3>Worship repertoire</h3>
        <p>
          Songs linked to each service and grouped by day, with track search, audio previews, artwork,
          musical key, BPM, notes, and lyrics for the worship team.
        </p>
      </article>

      <article class="svs-card">
        <span class="svs-card-badge svs-card-badge--success">06</span>
        <h3>Demands &amp; notifications</h3>
        <p>
          Internal ministry tasks with due dates and multiple assignees, plus in-app alerts,
          Web Push device notifications, and connected device management.
        </p>
      </article>
    </div>
  </section>

  <!-- PLATFORM SCREENS -->
  <section class="svs-section" id="telas">
    <div class="svs-section-head">
      <span class="svs-kicker">Inside Servus</span>
      <h2>An interface designed for clarity and speed</h2>
      <p>
        From monthly planning to Sunday check-in, every screen follows the same visual system
        with native light and dark mode support. <em>(Note: UI screens are currently in Brazilian Portuguese.)</em>
      </p>
    </div>

    <div class="svs-gallery">
      <figure class="svs-shot svs-shot--featured">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-schedules.png" alt="Monthly schedule screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Monthly schedule</h3>
          <p>
            Highlighted next schedule, multi-day events with sub-schedules, attendance confirmation
            and QR Code check-in open until <code>23:59</code> of the last day, expandable team view,
            and quick ministry filters.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/escalas-e-trocas/">Explore schedules guide →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-login.png" alt="Login screen with credential code and QR Code in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Passwordless login &amp; QR Code</h3>
          <p>
            Sign in with your individual credential code or approve desktop access quickly
            using your primary mobile phone.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/primeiros-passos/">Read getting started →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-agenda.png" alt="Public annual calendar screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Public annual calendar</h3>
          <p>
            Interactive monthly calendar requiring no login so the entire church can follow
            services, multi-day conferences, and yearly events—now creatable from recurring templates.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/agenda-e-recorrentes/">View annual calendar →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-availability.png" alt="My availability screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>My availability</h3>
          <p>
            Weekly shift grid (morning, afternoon, evening, or full day), preferred Sunday
            service selection, and future absence registration.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/disponibilidade-e-ausencias/">View availability →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-songs.png" alt="Worship repertoire screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Worship repertoire</h3>
          <p>
            Complete setlist for each service grouped by day, with catalog search, audio preview,
            musical key, BPM, integrated lyrics, and upcoming setlists.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/musicas-e-demandas/">View repertoire →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-demands.png" alt="Ministry demands screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Ministry demands</h3>
          <p>
            Internal task board with progress filters, multiple assignees,
            due dates, and one-click completion.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/musicas-e-demandas/#demands-ministry-tasks">View demands →</a>
        </figcaption>
      </figure>

      <figure class="svs-shot">
        <div class="svs-shot-media">
          <img src="../assets/images/preview-reports.png" alt="Participation reports screen in Servus" loading="lazy">
        </div>
        <figcaption class="svs-shot-body">
          <h3>Participation reports</h3>
          <p>
            Real leadership metrics (coverage, confirmation, check-in, declines, swaps, no-shows,
            and team health) with 12-month historical snapshots, plus individual volunteer views.
          </p>
          <a class="svs-shot-link" href="guia-de-uso/escalas-e-trocas/#participation-reports">View reports →</a>
        </figcaption>
      </figure>
    </div>
  </section>

  <!-- VIDEO TUTORIALS -->
  <section class="svs-section" id="tutoriais">
    <div class="svs-section-head">
      <span class="svs-kicker">See it in action</span>
      <h2>Learn how to use Servus in minutes</h2>
      <p>
        Watch the official video walkthroughs—a general app tour for volunteers and a dedicated
        guide for ministry leaders. <em>(Audio in Brazilian Portuguese.)</em>
      </p>
    </div>

    <div class="svs-video-grid">
      <article class="svs-video-card">
        <div class="svs-video-player">
          <video controls preload="metadata" playsinline poster="../assets/images/preview-schedules.png">
            <source src="../assets/videos/Servus%20-%20Tutorial%20do%20app.mp4" type="video/mp4">
            Your browser does not support HTML5 video playback.
          </video>
        </div>
        <div class="svs-video-body">
          <div class="svs-video-meta">
            <span class="svs-video-tag">Overview · Volunteers</span>
          </div>
          <h3>App Tutorial</h3>
          <p>
            How to sign in with your credential, follow schedules, confirm attendance, request swaps, and set your routine.
          </p>
        </div>
      </article>

      <article class="svs-video-card">
        <div class="svs-video-player">
          <video controls preload="metadata" playsinline poster="../assets/images/preview-agenda.png">
            <source src="../assets/videos/Servus%20-%20Tutorial%20do%20Lider%20Geral.mp4" type="video/mp4">
            Your browser does not support HTML5 video playback.
          </video>
        </div>
        <div class="svs-video-body">
          <div class="svs-video-meta">
            <span class="svs-video-tag svs-video-tag--leader">Leadership · General Manager</span>
          </div>
          <h3>General Manager Tutorial</h3>
          <p>
            How to oversee multiple ministries, build schedules safely, manage participants, and configure recurring events.
          </p>
        </div>
      </article>
    </div>
  </section>

  <!-- ROLES -->
  <section class="svs-section" id="papeis">
    <div class="svs-section-head">
      <span class="svs-kicker">Access control</span>
      <h2>Tailored to each person's role in the church</h2>
      <p>
        Every credential sees and manages exactly what fits its responsibilities,
        with permissions enforced in both the UI and the API.
      </p>
    </div>

    <div class="svs-roles">
      <article class="svs-role">
        <div class="svs-role-level">LEVEL 01</div>
        <h3>Volunteer</h3>
        <p>Views schedules, confirms attendance, checks in, requests swaps, and updates availability.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">LEVEL 02</div>
        <h3>Scheduler Manager</h3>
        <p>Builds, edits, publishes, and fills schedules for their ministry while tracking confirmations.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">LEVEL 03</div>
        <h3>Department Manager</h3>
        <p>Manages participants, credentials, demands, and repertoires within their ministry.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">LEVEL 04</div>
        <h3>General Manager</h3>
        <p>Oversees multiple ministries, creates recurring events, and coordinates teams together.</p>
      </article>

      <article class="svs-role">
        <div class="svs-role-level">LEVEL 05</div>
        <h3>Administrator</h3>
        <p>Administers ministries, the global annual calendar, overall reports, and platform settings.</p>
      </article>
    </div>
  </section>

  <!-- ARCHITECTURE & LICENSE BAND -->
  <section class="svs-band" id="plataforma">
    <div>
      <span class="svs-kicker">Modern architecture</span>
      <h2>Built as a monorepo, ready to run in containers</h2>
      <p>
        Servus combines a modular REST API with automatic OpenAPI documentation and a fast,
        responsive PWA frontend. Distributed under the <strong>PolyForm Noncommercial 1.0.0</strong> license,
        free for personal use, churches, and nonprofit organizations.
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
        Explore the complete documentation—from the daily volunteer guide to Docker self-hosting,
        internal architecture, and full API reference.
      </p>
      <a class="svs-btn svs-btn--light" href="desenvolvimento/arquitetura/">
        Explore architecture &amp; API
      </a>
      <a class="svs-btn svs-btn--secondary" href="comunidade/como-contribuir/" style="color:#f4f1ec !important; background:rgba(255,255,255,0.08); border-color:rgba(255,255,255,0.18);">
        Contributing guide
      </a>
    </div>
  </section>

</div>
