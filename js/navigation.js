/**
 * LuminUs TV — Navegação Espacial (D-Pad), Marquee de Foco & Teclas Globais
 * Transições de telas, rolagem deslizante de títulos longos no foco (FocusMarquee), motor de navegação espacial 2D (NavManager) e dispatcher global de teclas do controle remoto.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  function triggerViewEnterAnimation(viewEl) {
    if (!viewEl) return;
    viewEl.classList.remove('view--entering');
    requestAnimationFrame(() => {
      viewEl.classList.add('view--entering');
    });
  }

  function switchView(targetView) {
    App.AppState.view = targetView;
    $('app-shell').dataset.view = targetView;

    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === targetView);
    });

    const vHome = $('view-home');
    const vCatalog = $('view-catalog');
    const vEpg = $('view-epg');
    const vSearch = $('view-search');
    const vDetails = $('view-details');

    vHome.hidden = targetView !== 'home';
    vCatalog.hidden = !['live', 'movies', 'series'].includes(targetView);
    vEpg.hidden = targetView !== 'epg';
    vSearch.hidden = targetView !== 'search';
    if (vDetails) vDetails.hidden = targetView !== 'details';

    $('main-content').scrollTop = 0;
    const catCol = $('catalog-main-col');
    if (catCol) catCol.scrollTop = 0;
    $('top-nav').classList.remove('is-scrolled');

    let activeViewEl = vHome;
    if (targetView === 'home') {
      App.renderHero();
      App.renderHomeCarousels();
      activeViewEl = vHome;
    } else if (targetView === 'live' || targetView === 'movies' || targetView === 'series') {
      App.AppState.activeCategoryFilter = 'Todas';
      App.AppState.catalogRenderLimit = App.CATALOG_PAGE_SIZE;
      App.renderCatalogView(targetView);
      activeViewEl = vCatalog;
    } else if (targetView === 'epg') {
      App.renderEpgView();
      activeViewEl = vEpg;
    } else if (targetView === 'search') {
      App.renderSearchResults();
      activeViewEl = vSearch;
    }

    triggerViewEnterAnimation(activeViewEl);
  }

  const FocusMarquee = {
    activeTarget: null,
    activeNodes: [],
    timers: [],

    clear() {
      for (let i = 0; i < this.timers.length; i++) {
        clearTimeout(this.timers[i]);
      }
      this.timers = [];
      for (let i = 0; i < this.activeNodes.length; i++) {
        const entry = this.activeNodes[i];
        if (entry && entry.el) {
          entry.el.classList.remove('is-marquee-active');
          if (typeof entry.origText === 'string') {
            entry.el.textContent = entry.origText;
          }
        }
      }
      this.activeNodes = [];
      this.activeTarget = null;
    },

    attach(focusEl) {
      if (this.activeTarget === focusEl) return;
      this.clear();
      if (!focusEl) return;

      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const selectors = [
        '.media-card__title',
        '.media-card__subtitle',
        '.episode-btn__title',
        '.player-ep-card__title',
        '.live-group-btn__name',
        '.hero-sugg-btn__title'
      ].join(', ');

      const textEls = Array.from(focusEl.querySelectorAll(selectors));
      if (!textEls.length) return;

      this.activeTarget = focusEl;

      const startTimer = setTimeout(() => {
        if (this.activeTarget !== focusEl || !document.contains(focusEl)) return;

        textEls.forEach((textEl) => {
          const overflow = textEl.scrollWidth - textEl.clientWidth;
          if (overflow <= 3) return;

          const origText = textEl.textContent || '';
          if (!origText.trim()) return;

          const inner = document.createElement('span');
          inner.className = 'marquee-inner';
          inner.textContent = origText;

          textEl.classList.add('is-marquee-active');
          textEl.textContent = '';
          textEl.appendChild(inner);

          const distance = Math.ceil(inner.scrollWidth - textEl.clientWidth + 16);
          if (distance <= 4) {
            textEl.classList.remove('is-marquee-active');
            textEl.textContent = origText;
            return;
          }

          const entry = { el: textEl, origText };
          this.activeNodes.push(entry);

          const slideMs = Math.max(1800, Math.min(9000, Math.round((distance / 42) * 1000)));
          const returnMs = Math.max(900, Math.min(2400, Math.round(slideMs * 0.42)));

          const runCycle = () => {
            if (this.activeTarget !== focusEl || !document.contains(inner)) return;
            inner.style.transition = `transform ${slideMs}ms linear`;
            inner.style.transform = `translate3d(-${distance}px, 0, 0)`;

            const tBack = setTimeout(() => {
              if (this.activeTarget !== focusEl || !document.contains(inner)) return;
              inner.style.transition = `transform ${returnMs}ms ease-in-out`;
              inner.style.transform = 'translate3d(0, 0, 0)';

              const tAgain = setTimeout(() => {
                runCycle();
              }, returnMs + 1150);
              this.timers.push(tAgain);
            }, slideMs + 1350);
            this.timers.push(tBack);
          };

          // Força frame inicial em 0 antes de iniciar a transição suave na GPU
          requestAnimationFrame(() => {
            if (this.activeTarget !== focusEl || !document.contains(inner)) return;
            runCycle();
          });
        });
      }, 550);

      this.timers.push(startTimer);
    }
  };

  const NavManager = {
    currentFocusEl: null,

    getFocusableScope() {
      if (App.TVKeyboard.isOpen && !$('tv-keyboard-overlay').hidden) return $('tv-keyboard-overlay');
      if (!$('modal-pin').hidden) return $('modal-pin');
      if (App.MediaPlayer.isOpen) {
        if (!$('player-channels-drawer').hidden) return $('player-channels-drawer');
        if (!$('player-tracks-drawer').hidden) return $('player-tracks-drawer');
        if (!$('player-next-overlay').hidden && !App.MediaPlayer.isOsdVisible()) return $('player-next-overlay');
        return $('player-overlay');
      }
      const modal = App.getActiveModal();
      if (modal) return modal;
      return document;
    },

    getAllFocusables(rootEl) {
      const scope = rootEl || this.getFocusableScope();
      if (!scope) return [];
      const candidates = Array.from(scope.querySelectorAll('.focusable'));
      return candidates.filter((el) => {
        if (el.disabled || el.hidden) return false;
        if (el.closest('[hidden]')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
    },

    getScrollContainer(el) {
      if (!el) return null;
      return el.closest(
        '#catalog-main-col, #live-groups-list, .carousel-track, .filter-strip, .details-episodes-list, .player-episodes-track, .organize-cats-list, .saved-sources-list, #epg-grid-wrapper, .player-drawer__list, .settings-list'
      );
    },

    isVisibleWithinScrollParent(el, curEl) {
      const scrollParent = this.getScrollContainer(el);
      if (!scrollParent) return true;
      // Permite alcançar elementos ainda fora da dobra dentro do MESMO container rolável
      if (curEl && scrollParent.contains(curEl)) return true;
      const pr = scrollParent.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      const tol = 48;
      return (
        er.right > pr.left - tol &&
        er.left < pr.right + tol &&
        er.bottom > pr.top - tol &&
        er.top < pr.bottom + tol
      );
    },

    getSplitPaneInfo(el) {
      if (!el) return null;
      const livePane = el.closest('#live-groups-sidebar, #catalog-main-col');
      if (livePane) return { group: 'catalog-workspace', pane: livePane };
      const sourcesPane = el.closest('.sources-saved, .sources-form-col');
      if (sourcesPane) return { group: 'sources-layout', pane: sourcesPane };
      return null;
    },

    focusElement(el) {
      if (!el || el.hidden || el.closest('[hidden]')) return;

      if (this.currentFocusEl && this.currentFocusEl !== el) {
        this.currentFocusEl.classList.remove('is-focused');
        if (this.currentFocusEl.tagName === 'INPUT') {
          this.currentFocusEl.blur();
        }
      }

      this.currentFocusEl = el;
      el.classList.add('is-focused');
      FocusMarquee.attach(el);

      // Atualiza prévia do Spotlight ao navegar pelas sugestões da Home
      if (el.classList.contains('hero-sugg-btn')) {
        const hIdx = Number(el.dataset.heroIdx);
        if (Number.isFinite(hIdx) && hIdx !== App.AppState.heroIndex && App.AppState.heroItems[hIdx]) {
          App.AppState.heroIndex = hIdx;
          App.renderHero(false);
        }
      }

      // Atualiza painel lateral de IMDb & Sinopse em Filmes e Séries + paginação automática
      const catalogGrid = el.closest('#catalog-grid');
      if (catalogGrid && el.classList.contains('media-card')) {
        if ((App.AppState.view === 'movies' || App.AppState.view === 'series') && el._item) {
          App.updateCatalogInspector(el._item);
        }
        if (typeof catalogGrid._expandNextBatch === 'function') {
          const cards = Array.from(catalogGrid.children);
          if (cards.indexOf(el) >= cards.length - 6) {
            catalogGrid._expandNextBatch();
          }
        }
      }

      // Scroll suave 60fps cancelável (zero travamentos na Smart TV Tizen 5.5)
      const track = el.closest('.carousel-track');
      if (track) {
        if (typeof track._expandSlice === 'function') {
          const cards = Array.from(track.children);
          if (cards.indexOf(el) >= cards.length - 4) {
            track._expandSlice();
          }
        }
        const homeCarousels = $('home-carousels');
        const row = track.closest('.carousel-row');
        if (homeCarousels && row && typeof homeCarousels._expandRows === 'function' && homeCarousels._hasMoreRows && homeCarousels._hasMoreRows()) {
          const rIdx = Number(row.dataset.rowIndex || 0);
          if (rIdx >= homeCarousels.children.length - 2) {
            homeCarousels._expandRows();
          }
        }
        App.SmoothScroller.ensureVisible(track, el, { axis: 'x', inline: 'center', duration: 175 });
        App.SmoothScroller.ensureVisible($('main-content'), row || el, { axis: 'y', padTop: 110, padBottom: 60, duration: 185 });
      } else if (el.closest('#live-groups-list')) {
        App.SmoothScroller.ensureVisible($('live-groups-list'), el, { axis: 'y', padTop: 32, padBottom: 32, duration: 150 });
      } else if (el.closest('#catalog-main-col')) {
        App.SmoothScroller.ensureVisible($('catalog-main-col'), el, { axis: 'y', padTop: 36, padBottom: 48, duration: 165 });
      } else if (el.closest('.filter-strip')) {
        App.SmoothScroller.ensureVisible(el.closest('.filter-strip'), el, { axis: 'x', inline: 'center', duration: 150 });
      } else if (el.classList.contains('player-ep-card')) {
        App.SmoothScroller.ensureVisible($('player-episodes-track'), el, { axis: 'x', inline: 'center', duration: 160 });
      } else if (el.classList.contains('episode-btn')) {
        const epTrack = el.closest('.details-episodes-list');
        if (epTrack) App.SmoothScroller.ensureVisible(epTrack, el, { axis: 'x', inline: 'center', duration: 160 });
        const epBox = $('details-episodes');
        if (epBox) App.SmoothScroller.ensureVisible($('main-content'), epBox, { axis: 'y', padTop: 95, padBottom: 36, duration: 175 });
      } else if (el.classList.contains('epg-block')) {
        App.SmoothScroller.ensureVisible($('epg-grid-wrapper'), el, { inline: 'center', padTop: 80, padBottom: 48, duration: 155 });
        App.updateEpgInspector(el._channel, el._prog);
      } else if (el.closest('.organize-cats-list')) {
        App.SmoothScroller.ensureVisible(el.closest('.organize-cats-list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (el.closest('.saved-sources-list')) {
        App.SmoothScroller.ensureVisible(el.closest('.saved-sources-list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (el.closest('.player-drawer__list')) {
        App.SmoothScroller.ensureVisible(el.closest('.player-drawer__list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (el.closest('.settings-list')) {
        App.SmoothScroller.ensureVisible(el.closest('.settings-list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (!el.closest('.top-nav') && !el.closest('.player-overlay') && !el.closest('.modal-backdrop')) {
        App.SmoothScroller.ensureVisible($('main-content'), el, { axis: 'y', padTop: 110, padBottom: 70, duration: 175 });
      }
    },

    focusFirstInView() {
      const list = this.getAllFocusables();
      if (!list.length) return;
      if (App.AppState.view === 'live' && !App.MediaPlayer.isOpen && !App.isAnyModalOpen()) {
        const activeGroup = $('live-groups-list') && $('live-groups-list').querySelector('.live-group-btn.is-active');
        if (activeGroup) {
          this.focusElement(activeGroup);
          return;
        }
      }
      const preferred = list.find((el) => !el.closest('.top-nav')) || list[0];
      this.focusElement(preferred);
    },

    groupElementsByVisualRow(elements) {
      const rows = [];
      elements.forEach((el) => {
        const r = el.getBoundingClientRect();
        const midY = r.top + r.height / 2;
        let matched = null;
        for (let i = 0; i < rows.length; i++) {
          if (Math.abs(rows[i].midY - midY) < Math.max(22, r.height * 0.45)) {
            matched = rows[i];
            break;
          }
        }
        if (matched) {
          matched.items.push({ el, rect: r });
        } else {
          rows.push({ midY, items: [{ el, rect: r }] });
        }
      });
      rows.sort((a, b) => a.midY - b.midY);
      rows.forEach((row) => {
        row.items.sort((a, b) => a.rect.left - b.rect.left);
      });
      return rows;
    },

    /**
     * Motor Global de Navegação Espacial (Band-First + Borda-a-Borda):
     * - Na vertical (up/down), prioriza SEMPRE a faixa imediatamente adjacente para nunca pular
     *   elementos intermediários (ex: não salta direto das sugestões para a barra superior).
     * - Na horizontal (left/right), prioriza vizinhos na mesma faixa horizontal e faz fallback
     *   suave para vizinhos diagonais próximos (eliminando a necessidade de "contornar" elementos).
     */
    findSpatialCandidate(cur, candidates, direction) {
      if (!candidates || !candidates.length) return null;

      const rawCur = cur.getBoundingClientRect();
      // Pequeno recuo de 2px compensa o leve scale() CSS aplicado em .is-focused
      const insetX = Math.min(3, rawCur.width * 0.04);
      const insetY = Math.min(3, rawCur.height * 0.04);
      const c = {
        left: rawCur.left + insetX,
        right: rawCur.right - insetX,
        top: rawCur.top + insetY,
        bottom: rawCur.bottom - insetY,
        width: Math.max(1, rawCur.width - insetX * 2),
        height: Math.max(1, rawCur.height - insetY * 2)
      };
      const cx = (c.left + c.right) / 2;
      const cy = (c.top + c.bottom) / 2;
      const isVertical = direction === 'up' || direction === 'down';

      const curSplit = this.getSplitPaneInfo(cur);
      const validEntries = [];

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];
        if (cand === cur) continue;

        // Em layouts divididos em 2 colunas lado a lado, Cima/Baixo permanece na própria coluna
        // (mas ainda alcança cabeçalhos compartilhados acima, como #top-nav ou botão Fechar)
        if (isVertical && curSplit) {
          const candSplit = this.getSplitPaneInfo(cand);
          if (candSplit && candSplit.group === curSplit.group && candSplit.pane !== curSplit.pane) {
            continue;
          }
        }

        const r = cand.getBoundingClientRect();
        const tx = r.left + r.width / 2;
        const ty = r.top + r.height / 2;

        let ok = false;
        let dPrimary = 0;
        let overlap = 0;
        let dPerp = 0;
        let dCenterPerp = 0;

        if (direction === 'up') {
          if (ty < cy - 4 && r.top < c.top && (r.bottom <= c.bottom || r.bottom <= c.top + 10)) {
            ok = true;
            dPrimary = Math.max(0, c.top - r.bottom);
            overlap = Math.min(c.right, r.right) - Math.max(c.left, r.left);
            dPerp = overlap > 0 ? 0 : Math.max(c.left - r.right, r.left - c.right, 0);
            dCenterPerp = Math.abs(tx - cx);
          }
        } else if (direction === 'down') {
          if (ty > cy + 4 && r.bottom > c.bottom && (r.top >= c.top || r.top >= c.bottom - 10)) {
            ok = true;
            dPrimary = Math.max(0, r.top - c.bottom);
            overlap = Math.min(c.right, r.right) - Math.max(c.left, r.left);
            dPerp = overlap > 0 ? 0 : Math.max(c.left - r.right, r.left - c.right, 0);
            dCenterPerp = Math.abs(tx - cx);
          }
        } else if (direction === 'left') {
          if (tx < cx - 4 && r.left < c.left && (r.right <= c.right || r.right <= c.left + 10)) {
            ok = true;
            dPrimary = Math.max(0, c.left - r.right);
            overlap = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
            dPerp = overlap > 0 ? 0 : Math.max(c.top - r.bottom, r.top - c.bottom, 0);
            dCenterPerp = Math.abs(ty - cy);
          }
        } else if (direction === 'right') {
          if (tx > cx + 4 && r.right > c.right && (r.left >= c.left || r.left >= c.right - 10)) {
            ok = true;
            dPrimary = Math.max(0, r.left - c.right);
            overlap = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
            dPerp = overlap > 0 ? 0 : Math.max(c.top - r.bottom, r.top - c.bottom, 0);
            dCenterPerp = Math.abs(ty - cy);
          }
        }

        if (ok) {
          validEntries.push({ el: cand, r, dPrimary, overlap, dPerp, dCenterPerp });
        }
      }

      if (!validEntries.length) return null;

      if (isVertical) {
        // 1) Descobre a faixa vertical imediatamente adjacente ao elemento atual
        let minPrimary = Infinity;
        for (let i = 0; i < validEntries.length; i++) {
          if (validEntries[i].dPrimary < minPrimary) {
            minPrimary = validEntries[i].dPrimary;
          }
        }
        const bandTolerance = Math.max(36, Math.min(c.height * 0.5, 56));
        const immediateBand = validEntries.filter((e) => e.dPrimary <= minPrimary + bandTolerance);
        const overlappingInBand = immediateBand.filter((e) => e.overlap > 0);
        const pool = overlappingInBand.length ? overlappingInBand : immediateBand;

        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < pool.length; i++) {
          const e = pool[i];
          const score = e.overlap > 0
            ? e.dPrimary * 1.4 + e.dCenterPerp * 0.25
            : e.dPrimary * 1.2 + e.dPerp * 1.35 + e.dCenterPerp * 0.15;
          if (score < bestScore) {
            bestScore = score;
            best = e.el;
          }
        }
        return best;
      }

      // Horizontal (left / right):
      // Não salta acidentalmente da área de conteúdo para a barra fixa #top-nav usando Esquerda/Direita
      const curInTopNav = Boolean(cur.closest('#top-nav'));
      const horizEntries = curInTopNav
        ? validEntries
        : validEntries.filter((e) => !e.el.closest('#top-nav'));
      if (!horizEntries.length) return null;

      // Passo 1: candidatos na mesma faixa horizontal (alinhados ou com pequeno deslocamento vertical)
      const sameBandTol = Math.min(44, Math.max(24, c.height * 0.35));
      const sameBand = horizEntries.filter((e) => e.overlap > 0 || e.dPerp <= sameBandTol);
      if (sameBand.length) {
        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < sameBand.length; i++) {
          const e = sameBand[i];
          const score = e.dPrimary + e.dPerp * 1.8 + e.dCenterPerp * 0.2;
          if (score < bestScore) {
            bestScore = score;
            best = e.el;
          }
        }
        return best;
      }

      // Passo 2A: em layouts de 2 colunas lado a lado (ex: Grupos <-> Canais, Fontes Salvas <-> Formulário),
      // cruza sempre para o item mais próximo verticalmente na coluna vizinha mesmo se ela tiver menos linhas
      if (curSplit) {
        const crossPane = horizEntries.filter((e) => {
          const cs = this.getSplitPaneInfo(e.el);
          return cs && cs.group === curSplit.group && cs.pane !== curSplit.pane;
        });
        if (crossPane.length) {
          let best = null;
          let bestScore = Infinity;
          for (let i = 0; i < crossPane.length; i++) {
            const e = crossPane[i];
            const score = e.dPerp * 1.6 + e.dPrimary * 0.8 + e.dCenterPerp * 0.2;
            if (score < bestScore) {
              bestScore = score;
              best = e.el;
            }
          }
          return best;
        }
      }

      // Passo 2B: fallback em cone horizontal raso para vizinhos levemente desalinhados
      // (ex: botão Concluir -> botão Fechar no topo direito, sem pular acidentalmente para outra seção abaixo/acima)
      const nearbyCone = horizEntries.filter((e) => e.dPrimary > 0 && e.dPerp <= Math.min(56, e.dPrimary * 0.45));
      if (!nearbyCone.length) return null;

      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < nearbyCone.length; i++) {
        const e = nearbyCone[i];
        const score = e.dPrimary + e.dPerp * 1.5 + e.dCenterPerp * 0.2;
        if (score < bestScore) {
          bestScore = score;
          best = e.el;
        }
      }
      return best;
    },

    move(direction) {
      const cur = this.currentFocusEl;
      if (!cur || !document.contains(cur) || cur.closest('[hidden]')) {
        this.focusFirstInView();
        return;
      }

      // Se um input estiver em edição ativa no teclado físico, permite mover o cursor de texto até as bordas
      if (cur.tagName === 'INPUT' && (direction === 'left' || direction === 'right') && document.activeElement === cur) {
        const valLen = (cur.value || '').length;
        const pos = typeof cur.selectionStart === 'number' ? cur.selectionStart : valLen;
        if ((direction === 'left' && pos > 0) || (direction === 'right' && pos < valLen)) {
          return;
        }
      }

      // A. Barra de progresso do Player VOD: Esquerda/Direita avança ou retrocede 10s
      if (cur.id === 'player-seekbar' && (direction === 'left' || direction === 'right')) {
        App.MediaPlayer.seekBy(direction === 'right' ? 10 : -10);
        return;
      }

      // B. Grade EPG: mantém alinhamento cronológico entre linhas de canais
      if (cur.classList.contains('epg-block')) {
        const row = cur.closest('.epg-row');
        if (direction === 'left' || direction === 'right') {
          const blocks = Array.from(row.querySelectorAll('.epg-block'));
          const idx = blocks.indexOf(cur);
          if (direction === 'right' && idx < blocks.length - 1) {
            this.focusElement(blocks[idx + 1]);
          } else if (direction === 'left' && idx > 0) {
            this.focusElement(blocks[idx - 1]);
          }
          return;
        }

        const allRows = Array.from($('epg-rows').querySelectorAll('.epg-row'));
        const rIdx = allRows.indexOf(row);
        if (direction === 'down' && rIdx < allRows.length - 1) {
          const nextBlocks = Array.from(allRows[rIdx + 1].querySelectorAll('.epg-block'));
          this.focusNearestHorizontal(cur, nextBlocks);
          return;
        }
        if (direction === 'up' && rIdx > 0) {
          const prevBlocks = Array.from(allRows[rIdx - 1].querySelectorAll('.epg-block'));
          this.focusNearestHorizontal(cur, prevBlocks);
          return;
        }
        // Na primeira linha do EPG apertando Cima, cai no solucionador global e alcança #top-nav direto
      }

      // C. Faixas horizontais de largura total (scroll horizontal / barra superior):
      //    passo exato 1-a-1 na horizontal, liberando Cima/Baixo para o solucionador espacial
      const fullWidthStrip = cur.closest(
        '#top-nav, .carousel-track, .filter-strip, .details-episodes-list, .player-episodes-track, .hero__suggestions'
      );
      if (fullWidthStrip && (direction === 'left' || direction === 'right')) {
        const items = this.getAllFocusables(fullWidthStrip).sort(
          (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left
        );
        const idx = items.indexOf(cur);
        if (direction === 'right' && idx >= 0 && idx < items.length - 1) {
          this.focusElement(items[idx + 1]);
        } else if (direction === 'left' && idx > 0) {
          this.focusElement(items[idx - 1]);
        }
        return;
      }

      // D. Grades visuais (.media-grid, #themes-grid e #pin-keypad):
      //    passo exato por linha/coluna DENTRO da grade; nas bordas, cai no solucionador espacial
      //    para alcançar qualquer elemento vizinho diretamente (grupos, abas, botões, fechar, etc.)
      const gridContainer = cur.closest('.media-grid, #themes-grid, #pin-keypad');
      if (gridContainer) {
        const gridItems = this.getAllFocusables(gridContainer);
        const rows = this.groupElementsByVisualRow(gridItems);
        let curRowIdx = -1;
        let curColIdx = -1;
        for (let r = 0; r < rows.length; r++) {
          const cIdx = rows[r].items.findIndex((it) => it.el === cur);
          if (cIdx >= 0) {
            curRowIdx = r;
            curColIdx = cIdx;
            break;
          }
        }

        if (curRowIdx >= 0) {
          if (direction === 'left' && curColIdx > 0) {
            this.focusElement(rows[curRowIdx].items[curColIdx - 1].el);
            return;
          }
          if (direction === 'right' && curColIdx < rows[curRowIdx].items.length - 1) {
            this.focusElement(rows[curRowIdx].items[curColIdx + 1].el);
            return;
          }
          if (direction === 'down' && curRowIdx < rows.length - 1) {
            const nextRow = rows[curRowIdx + 1].items;
            const targetItem = nextRow[Math.min(curColIdx, nextRow.length - 1)];
            if (targetItem) {
              this.focusElement(targetItem.el);
              return;
            }
          }
          if (direction === 'up' && curRowIdx > 0) {
            const prevRow = rows[curRowIdx - 1].items;
            const targetItem = prevRow[Math.min(curColIdx, prevRow.length - 1)];
            if (targetItem) {
              this.focusElement(targetItem.el);
              return;
            }
          }
        }
      }

      // E. Solucionador Espacial Global Unificado (funciona entre quaisquer elementos adjacentes)
      const allCands = this.getAllFocusables().filter((el) => el !== cur);
      const visibleCands = allCands.filter((el) => this.isVisibleWithinScrollParent(el, cur));
      let best = this.findSpatialCandidate(cur, visibleCands, direction);
      if (!best && visibleCands.length !== allCands.length) {
        best = this.findSpatialCandidate(cur, allCands, direction);
      }

      if (best) {
        this.focusElement(best);
      }
    },

    focusNearestHorizontal(refEl, targets) {
      if (!targets || !targets.length) return;
      const refRect = refEl.getBoundingClientRect();
      const refMid = refRect.left + refRect.width / 2;
      let best = targets[0];
      let bestDist = Infinity;
      targets.forEach((t) => {
        const r = t.getBoundingClientRect();
        const overlap = Math.min(refRect.right, r.right) - Math.max(refRect.left, r.left);
        const dist = overlap > 0
          ? Math.abs((r.left + r.width / 2) - refMid) * 0.25
          : Math.abs((r.left + r.width / 2) - refMid) + 120;
        if (dist < bestDist) {
          bestDist = dist;
          best = t;
        }
      });
      this.focusElement(best);
    },

    activateCurrent() {
      const cur = this.currentFocusEl;
      if (!cur) return;
      if (cur.tagName === 'INPUT') {
        if (App.TVKeyboard.shouldUse() && cur.type !== 'file') {
          App.TVKeyboard.open(cur);
          return;
        }
        cur.focus();
        return;
      }
      cur.click();
    }
  };

  function handleGlobalKeyDown(e) {
    const code = e.keyCode;
    const key = e.key;

    // Botão Voltar Tizen (10009) ou Escape
    if (code === 10009 || key === 'Escape') {
      e.preventDefault();
      if (App.PinModal.isOpen && !$('modal-pin').hidden) {
        App.PinModal.cancel();
      } else if (App.TVKeyboard.isOpen) {
        App.TVKeyboard.close(true);
      } else if (App.MediaPlayer.isOpen && App.MediaPlayer.activeDrawer) {
        App.MediaPlayer.closeDrawers(true);
      } else if (App.MediaPlayer.isOpen && !$('player-next-overlay').hidden && !App.MediaPlayer.isOsdVisible()) {
        App.MediaPlayer.cancelNextEpisodeCountdown(true);
      } else if (App.MediaPlayer.isOpen) {
        App.MediaPlayer.close();
      } else if (!$('modal-parental-cats').hidden) {
        $('modal-parental-cats').hidden = true;
        App.renderSettingsModal();
        NavManager.focusElement($('btn-parental-cats'));
      } else if (App.isAnyModalOpen()) {
        App.closeAllModals(true);
      } else if (App.AppState.view === 'details') {
        App.closeDetailsView();
      } else if (App.AppState.view !== 'home') {
        switchView('home');
        NavManager.focusElement(document.querySelector('.nav-link[data-nav="home"]'));
      } else {
        App.openExitModal();
      }
      return;
    }

    // Entrada rápida por teclado/controle numérico quando o modal de PIN está aberto
    if (App.PinModal.isOpen && !$('modal-pin').hidden) {
      if (key === 'Backspace') {
        e.preventDefault();
        App.PinModal.backspace();
        return;
      }
      if (/^[0-9]$/.test(key)) {
        e.preventDefault();
        App.PinModal.pressDigit(key);
        return;
      }
    }

    // Atalhos diretos de dígitos e apagar quando o teclado próprio da TV está aberto
    if (App.TVKeyboard.isOpen) {
      if (key === 'Backspace') {
        e.preventDefault();
        App.TVKeyboard.backspace();
        return;
      }
      if (/^[0-9]$/.test(key)) {
        e.preventDefault();
        App.TVKeyboard.insertText(key);
        return;
      }
    }

    // Teclas dedicadas de mídia e canal do controle Samsung
    if (App.MediaPlayer.isOpen && !App.PinModal.isOpen) {
      if (code === 10252 || code === 415 || code === 19) { // MediaPlayPause / Play / Pause
        e.preventDefault();
        App.MediaPlayer.togglePlayPause();
        return;
      }
      if (code === 413) { // MediaStop
        e.preventDefault();
        App.MediaPlayer.close();
        return;
      }
      if (code === 412) { // MediaRewind
        e.preventDefault();
        App.MediaPlayer.seekBy(-10);
        return;
      }
      if (code === 417) { // MediaFastForward
        e.preventDefault();
        App.MediaPlayer.seekBy(10);
        return;
      }
      if (code === 427) { // ChannelUp
        e.preventDefault();
        App.MediaPlayer.zapChannel(1);
        return;
      }
      if (code === 428) { // ChannelDown
        e.preventDefault();
        App.MediaPlayer.zapChannel(-1);
        return;
      }

      // Troca numérica direta (0–9) para canais ao vivo quando nenhuma gaveta estiver aberta
      if (!App.MediaPlayer.activeDrawer && App.MediaPlayer.currentItem && App.MediaPlayer.currentItem.type === 'live') {
        if (/^[0-9]$/.test(key)) {
          e.preventDefault();
          App.MediaPlayer.handleNumericDigit(key);
          return;
        }
        if ((code === 13 || key === 'Enter') && App.MediaPlayer.numBuffer) {
          e.preventDefault();
          App.MediaPlayer.commitNumericChannel();
          return;
        }
      }

      if (!App.MediaPlayer.activeDrawer) {
        // Se o card de Próximo Episódio estiver visível com OSD oculto, permite interagir direto com ele
        const nextCardActive = !$('player-next-overlay').hidden && !App.MediaPlayer.isOsdVisible();
        if (!App.MediaPlayer.isOsdVisible() && !nextCardActive) {
          if ((key === 'ArrowUp' || key === 'Up' || code === 38) && App.MediaPlayer.currentItem && App.MediaPlayer.currentItem.type === 'live') {
            e.preventDefault();
            App.MediaPlayer.zapChannel(1);
            return;
          }
          if ((key === 'ArrowDown' || key === 'Down' || code === 40) && App.MediaPlayer.currentItem && App.MediaPlayer.currentItem.type === 'live') {
            e.preventDefault();
            App.MediaPlayer.zapChannel(-1);
            return;
          }
          App.MediaPlayer.showOsd();
          if ((key && key.indexOf('Arrow') === 0) || (code >= 37 && code <= 40) || code === 13) {
            e.preventDefault();
            return;
          }
        } else if (App.MediaPlayer.isOsdVisible()) {
          App.MediaPlayer.showOsd();
        }
      }
    }

    // Atalho Botão Amarelo (ColorF2Yellow = 405) ou tecla F para favoritar item focado
    const isTyping = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (!App.TVKeyboard.isOpen && !isTyping && (code === 405 || key === 'f' || key === 'F')) {
      if (App.MediaPlayer.isOpen) {
        e.preventDefault();
        App.MediaPlayer.toggleFavoriteCurrent();
        return;
      }
      if (!App.isAnyModalOpen()) {
        const curEl = NavManager.currentFocusEl;
        let favTarget = null;
        if (App.AppState.view === 'details' && App.AppState.selectedDetailsItem) {
          favTarget = App.AppState.selectedDetailsItem;
        } else if (curEl && curEl._item) {
          favTarget = curEl._item;
        } else if (curEl && curEl.closest('#hero-banner')) {
          favTarget = App.AppState.heroItems[App.AppState.heroIndex] || App.AppState.items[0];
        }
        if (favTarget) {
          e.preventDefault();
          App.toggleFavoriteWithFeedback(favTarget);
          return;
        }
      }
    }

    // Navegação Direcional (compatível com key e keyCode do controle Samsung Tizen)
    if (key === 'ArrowUp' || key === 'Up' || code === 38) {
      e.preventDefault();
      NavManager.move('up');
    } else if (key === 'ArrowDown' || key === 'Down' || code === 40) {
      e.preventDefault();
      NavManager.move('down');
    } else if (key === 'ArrowLeft' || key === 'Left' || code === 37) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        const pos = typeof document.activeElement.selectionStart === 'number' ? document.activeElement.selectionStart : 1;
        if (pos > 0) return;
      }
      e.preventDefault();
      NavManager.move('left');
    } else if (key === 'ArrowRight' || key === 'Right' || code === 39) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        const len = (document.activeElement.value || '').length;
        const pos = typeof document.activeElement.selectionStart === 'number' ? document.activeElement.selectionStart : 0;
        if (pos < len) return;
      }
      e.preventDefault();
      NavManager.move('right');
    } else if (code === 13 || key === 'Enter') {
      // Não bloqueia submit nativo se usuário já estiver digitando e pressionar Enter no botão submit
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        document.activeElement.blur();
        return;
      }
      e.preventDefault();
      NavManager.activateCurrent();
    }
  }

  Object.assign(App, {
    triggerViewEnterAnimation, switchView, FocusMarquee, NavManager,
    handleGlobalKeyDown
  });
})(window.LuminUs = window.LuminUs || {});
