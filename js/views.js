/**
 * LuminUs TV — Renderização de Telas Principais (Início, Catálogo, Guia TV & Busca)
 * Enriquecimento de metadados, aplicação de catálogo, Hero Spotlight, criação de cards, carrosséis da Home, grade e inspetor de catálogo, grade EPG e busca rápida.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  async function enrichItemMetadata(item) {
    if (!item) return item;
    // Hidrata metadados já salvos no LocalStorage antes de consultar a rede
    App.MetadataCache.applyToItem(item);
    if (item._metaLoaded) return item;

    const xtreamCfg = item._xtreamConfig || App.AppState.activeXtreamConfig;
    if (!xtreamCfg) {
      item._metaLoaded = true;
      return item;
    }

    try {
      if (item.type === 'movie' && item.streamId) {
        const info = await App.XtreamClient.fetchVodInfo(xtreamCfg, item.streamId);
        if (info) {
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          if (info.duration) item.duration = info.duration;
          if (info.backdrop && !item.backdrop) item.backdrop = info.backdrop;
          App.MetadataCache.put(item);
        }
      } else if (item.type === 'series' && item.seriesId) {
        const info = await App.XtreamClient.fetchSeriesEpisodes(xtreamCfg, item.seriesId);
        if (info) {
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          if (Array.isArray(info.episodes) && info.episodes.length) {
            item.episodes = info.episodes;
          }
          App.MetadataCache.put(item);
        }
      }
    } catch (err) {
      // Mantém metadados básicos em caso de falha de rede
    }

    item._metaLoaded = true;
    return item;
  }

  function applyCatalog(items) {
    items.forEach((item) => {
      item.group = App.sanitizeCategoryName(item.group || 'Outros');
    });
    App.MetadataCache.applyToItems(items);
    App.AppState.items = items;
    App.AppState.categories = new Map();

    items.forEach((item) => {
      const group = item.group || 'Outros';
      if (!App.AppState.categories.has(group)) {
        App.AppState.categories.set(group, []);
      }
      App.AppState.categories.get(group).push(item);
    });

    // Prioriza sugestões de Filmes e Séries (com pôster) para o Spotlight da tela inicial, ocultando bloqueados
    const unlockedItems = items.filter((i) => !App.ParentalStore.isItemLocked(i));
    const vodWithArt = unlockedItems.filter((i) => (i.type === 'movie' || i.type === 'series') && (i.logo || i.backdrop));
    const vodFallback = unlockedItems.filter((i) => i.type === 'movie' || i.type === 'series');
    const liveWithArt = unlockedItems.filter((i) => i.type === 'live' && (i.backdrop || i.logo));

    let spotlightPool = [];
    if (vodWithArt.length) {
      // Mistura filmes e séries para sugestões variadas na Home
      const movies = vodWithArt.filter((i) => i.type === 'movie');
      const series = vodWithArt.filter((i) => i.type === 'series');
      let mi = 0;
      let si = 0;
      while (spotlightPool.length < 5 && (mi < movies.length || si < series.length)) {
        if (mi < movies.length) spotlightPool.push(movies[mi++]);
        if (spotlightPool.length < 5 && si < series.length) spotlightPool.push(series[si++]);
      }
    } else if (vodFallback.length) {
      spotlightPool = vodFallback.slice(0, 5);
    } else if (liveWithArt.length) {
      spotlightPool = liveWithArt.slice(0, 5);
    } else {
      spotlightPool = unlockedItems.slice(0, 5);
    }

    App.AppState.heroItems = spotlightPool;
    App.AppState.heroIndex = 0;

    renderHero();
    startHeroRotation();
    renderHomeCarousels();

    if (App.AppState.view === 'live' || App.AppState.view === 'movies' || App.AppState.view === 'series') {
      renderCatalogView(App.AppState.view);
    } else if (App.AppState.view === 'epg') {
      renderEpgView();
    } else if (App.AppState.view === 'search') {
      renderSearchResults();
    }
  }

  let heroMetaToken = 0;

  function renderHero(rebuildSuggestions = true) {
    const heroItem = App.AppState.heroItems[App.AppState.heroIndex] || App.AppState.items[0];
    const posterImg = $('hero-poster');
    const posterFallback = $('hero-poster-fallback');
    const posterInitials = $('hero-poster-initials');
    const kickerEl = $('hero-kicker');
    const ratingEl = $('hero-rating');
    const playBtnLabel = $('hero-play-btn').querySelector('span');
    const detailsBtn = $('hero-details-btn');
    const favBtn = $('hero-fav-btn');
    const heroMain = $('hero-main');
    const suggWrap = $('hero-suggestions-wrap');
    const suggList = $('hero-suggestions');

    if (!heroItem) {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
      if (posterInitials) posterInitials.textContent = 'TV';
      if (kickerEl) kickerEl.textContent = 'LuminUs TV';
      if (ratingEl) ratingEl.hidden = true;
      $('hero-meta').textContent = 'Catálogo vazio';
      $('hero-title').textContent = 'Nenhuma lista ativa';
      $('hero-epg').hidden = true;
      $('hero-desc').textContent = 'Ative uma ou mais listas em Minhas Listas para assistir a canais ao vivo, filmes e séries.';
      if (playBtnLabel) playBtnLabel.textContent = 'Abrir Minhas Listas';
      if (detailsBtn) detailsBtn.hidden = true;
      if (favBtn) favBtn.hidden = true;
      if (suggWrap) suggWrap.hidden = true;
      $('hero-dots').innerHTML = '';
      return;
    }

    if (playBtnLabel) playBtnLabel.textContent = 'Assistir Agora';
    if (detailsBtn) detailsBtn.hidden = false;
    if (favBtn) favBtn.hidden = false;
    App.syncHeroFavButton(heroItem);

    if (heroMain && !rebuildSuggestions) {
      heroMain.classList.remove('is-swapping');
      requestAnimationFrame(() => {
        heroMain.classList.add('is-swapping');
      });
    }

    const posterSrc = heroItem.logo || heroItem.backdrop || '';
    if (posterInitials) posterInitials.textContent = App.getInitials(heroItem.title);

    if (posterImg && posterSrc) {
      posterImg.hidden = false;
      if (posterFallback) posterFallback.hidden = true;
      posterImg.onerror = () => {
        posterImg.hidden = true;
        if (posterFallback) posterFallback.hidden = false;
      };
      posterImg.src = posterSrc;
      posterImg.alt = heroItem.title;
    } else {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
    }

    const { now } = heroItem.type === 'live' ? App.EPGStore.getNowAndNext(heroItem) : { now: null };
    const typeLabel = heroItem.type === 'live' ? 'Ao Vivo' : heroItem.type === 'movie' ? 'Filme' : 'Série';
    const kickerText = heroItem.type === 'movie'
      ? 'Sugestão de Filme'
      : heroItem.type === 'series'
        ? 'Sugestão de Série'
        : 'Ao Vivo Agora';

    if (kickerEl) kickerEl.textContent = kickerText;
    if (ratingEl) {
      if (heroItem.rating) {
        ratingEl.textContent = `★ IMDb ${heroItem.rating}`;
        ratingEl.hidden = false;
      } else {
        ratingEl.hidden = true;
      }
    }

    const metaParts = [typeLabel, heroItem.group];
    if (heroItem.year) metaParts.push(heroItem.year);
    if (heroItem.resolution) metaParts.push(heroItem.resolution);
    $('hero-meta').textContent = metaParts.join(' · ');
    $('hero-title').textContent = heroItem.title;
    $('hero-epg').textContent = now ? `No ar agora: ${now.title} (${App.formatTimeHM(now.start)} – ${App.formatTimeHM(now.stop)})` : '';
    $('hero-epg').hidden = !now;
    $('hero-desc').textContent = now && now.desc ? now.desc : heroItem.description || 'Pressione Assistir Agora para começar a reprodução.';

    // Busca sinopse/IMDb completa em segundo plano se for item Xtream sem sinopse ainda
    const token = ++heroMetaToken;
    if ((heroItem.type === 'movie' || heroItem.type === 'series') && !heroItem._metaLoaded && (heroItem._xtreamConfig || App.AppState.activeXtreamConfig)) {
      enrichItemMetadata(heroItem).then(() => {
        if (token !== heroMetaToken) return;
        const currentHero = App.AppState.heroItems[App.AppState.heroIndex];
        if (!currentHero || currentHero.id !== heroItem.id) return;
        if (heroItem.rating && ratingEl) {
          ratingEl.textContent = `★ IMDb ${heroItem.rating}`;
          ratingEl.hidden = false;
        }
        if (heroItem.description) {
          $('hero-desc').textContent = heroItem.description;
        }
      });
    }

    const dotsWrap = $('hero-dots');
    dotsWrap.innerHTML = App.AppState.heroItems
      .map((_, idx) => `<span class="hero__dot ${idx === App.AppState.heroIndex ? 'is-active' : ''}"></span>`)
      .join('');

    if (suggWrap && suggList) {
      if (App.AppState.heroItems.length <= 1) {
        suggWrap.hidden = true;
      } else {
        suggWrap.hidden = false;
        if (rebuildSuggestions || suggList.children.length !== App.AppState.heroItems.length) {
          suggList.innerHTML = '';
          const frag = document.createDocumentFragment();
          App.AppState.heroItems.forEach((sItem, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `hero-sugg-btn focusable${idx === App.AppState.heroIndex ? ' is-active' : ''}`;
            btn.dataset.focusZone = 'hero';
            btn.dataset.heroIdx = String(idx);
            const sType = sItem.type === 'live' ? 'Ao Vivo' : sItem.type === 'movie' ? 'Filme' : 'Série';
            const sSub = sItem.rating ? `${sType} · ★ ${sItem.rating}` : `${sType} · ${sItem.group}`;
            const sImg = sItem.logo || sItem.backdrop || '';
            btn.innerHTML = `
              ${sImg ? `<img class="hero-sugg-btn__thumb" src="${App.escapeHtml(sImg)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
              <div class="hero-sugg-btn__info">
                <p class="hero-sugg-btn__title">${App.escapeHtml(sItem.title)}</p>
                <p class="hero-sugg-btn__sub">${App.escapeHtml(sSub)}</p>
              </div>
            `;
            const tImg = btn.querySelector('.hero-sugg-btn__thumb');
            if (tImg) {
              tImg.addEventListener('error', () => {
                tImg.hidden = true;
              });
            }
            btn.addEventListener('click', () => {
              if (App.AppState.heroIndex !== idx) {
                App.AppState.heroIndex = idx;
                renderHero(false);
              } else {
                handleCardActivate(sItem);
              }
            });
            frag.appendChild(btn);
          });
          suggList.appendChild(frag);
        } else {
          Array.from(suggList.children).forEach((el, idx) => {
            el.classList.toggle('is-active', idx === App.AppState.heroIndex);
          });
        }
      }
    }
  }

  function startHeroRotation() {
    clearInterval(App.AppState.heroTimer);
    if (App.AppState.heroItems.length <= 1) return;
    App.AppState.heroTimer = setInterval(() => {
      const focusInsideHero = App.NavManager.currentFocusEl && App.NavManager.currentFocusEl.closest('#hero-banner');
      if (App.AppState.view === 'home' && !App.MediaPlayer.isOpen && !App.isAnyModalOpen() && !focusInsideHero) {
        App.AppState.heroIndex = (App.AppState.heroIndex + 1) % App.AppState.heroItems.length;
        renderHero(false);
      }
    }, 11000);
  }

  function createCardElement(item, usePosterCard = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isPosterItem = item.type === 'movie' || item.type === 'series';
    const variantClass = item.isLogo
      ? 'media-card--logo'
      : (usePosterCard ? 'media-card--poster' : (isPosterItem ? 'media-card--contain' : ''));
    btn.className = `media-card focusable ${variantClass}`.trim();
    btn.dataset.itemId = item.id;
    btn.dataset.focusZone = App.AppState.view === 'home' ? 'carousel' : App.AppState.view;
    btn._item = item;

    const isLive = item.type === 'live';
    const epgInfo = isLive ? App.EPGStore.getNowAndNext(item) : { now: null, progress: 0 };
    const vodProg = !isLive ? App.ProgressStore.getItemProgress(item) : null;

    let subtitle;
    if (isLive) {
      subtitle = epgInfo.now ? epgInfo.now.title : item.group;
    } else if (vodProg) {
      if (item.type === 'series') {
        const sLabel = `T${vodProg.season || '1'}·E${String(vodProg.episodeNum || 1).padStart(2, '0')}`;
        subtitle = `Continuar ${sLabel} · ${vodProg.pct}%`;
      } else {
        subtitle = `Continuar · ${App.formatDurationSeconds(vodProg.currentTime)}`;
      }
    } else {
      subtitle = item.rating
        ? `★ ${item.rating} · ${item.group}`
        : `${item.group}${item.resolution ? ' · ' + item.resolution : ''}`;
    }

    const imgSrc = item.logo || item.backdrop || '';
    const isFav = App.FavoritesStore.isFavorite(item);
    const barPct = isLive && epgInfo.now ? epgInfo.progress : (vodProg ? vodProg.pct : null);

    btn.innerHTML = `
      <div class="media-card__thumb-wrap">
        ${isFav ? '<span class="media-card__fav-badge" aria-label="Favorito">★</span>' : ''}
        ${imgSrc ? `<img class="media-card__img" src="${App.escapeHtml(imgSrc)}" alt="${App.escapeHtml(item.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
        <div class="media-card__fallback" ${imgSrc ? 'hidden' : ''}>
          <span class="media-card__fallback-initials">${App.escapeHtml(App.getInitials(item.title))}</span>
          <span class="media-card__fallback-sub">${App.escapeHtml(item.title)}</span>
        </div>
        ${barPct !== null ? `
          <div class="media-card__progress-bar">
            <div class="media-card__progress-fill" style="width: ${barPct}%"></div>
          </div>` : ''}
      </div>
      <div class="media-card__info">
        <p class="media-card__title">${App.escapeHtml(item.title)}</p>
        <p class="media-card__subtitle">${App.escapeHtml(subtitle)}</p>
      </div>
    `;

    // Política Zero-Broken-Image leve (sem imagens duplicadas com blur para máxima fluidez na TV)
    const imgEl = btn.querySelector('.media-card__img');
    const fallbackEl = btn.querySelector('.media-card__fallback');
    if (imgEl && fallbackEl) {
      imgEl.addEventListener('error', () => {
        imgEl.hidden = true;
        fallbackEl.hidden = false;
      });
    }

    btn.addEventListener('click', () => {
      handleCardActivate(item);
    });

    return btn;
  }

  function handleCardActivate(item) {
    if (!item) return;
    const launch = () => {
      if (item.type === 'live') {
        App.MediaPlayer.open(item);
      } else {
        App.openDetailsModal(item);
      }
    };
    if (App.ParentalStore.isItemLocked(item)) {
      App.ParentalStore.requireAccess(item.group || item.title, () => {
        App.refreshViewsAfterParentalChange();
        launch();
      });
      return;
    }
    launch();
  }

  function renderHomeCarousels() {
    const container = $('home-carousels');
    container.innerHTML = '';

    if (!App.AppState.categories.size) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-catalog-state';
      emptyBox.innerHTML = `
        <div>
          <h2 class="empty-catalog-state__title">Nenhuma lista de reprodução ativa</h2>
          <p class="empty-catalog-state__desc">Ative uma lista salva ou adicione uma nova playlist M3U, arquivo local ou Xtream Codes.</p>
        </div>
        <button type="button" id="btn-empty-open-sources" class="btn btn--primary focusable" data-focus-zone="carousel">
          Abrir Minhas Listas
        </button>
      `;
      emptyBox.querySelector('#btn-empty-open-sources').addEventListener('click', App.openSourcesModal);
      container.appendChild(emptyBox);
      return;
    }

    const recentItems = App.RecentStore.getRecentItems(App.AppState.items).filter((i) => !App.ParentalStore.isItemLocked(i));
    const favItems = App.FavoritesStore.getFavoriteItems(App.AppState.items).filter((i) => !App.ParentalStore.isItemLocked(i));
    const entries = [];

    if (recentItems.length) {
      entries.push(['Assistidos Recentemente', recentItems, true]);
    }
    if (favItems.length) {
      entries.push(['★ Meus Favoritos', favItems, false]);
    }

    if (!recentItems.length) {
      const recentEmpty = document.createElement('div');
      recentEmpty.className = 'empty-catalog-state';
      recentEmpty.innerHTML = `
        <div>
          <h2 class="empty-catalog-state__title">Assistidos Recentemente</h2>
          <p class="empty-catalog-state__desc">Você ainda não assistiu a nenhum título. Canais, filmes e séries reproduzidos aparecerão aqui para acesso rápido.</p>
        </div>
        <div class="empty-catalog-state__actions">
          <button type="button" class="btn btn--primary btn--sm focusable" data-quick-nav="live" data-focus-zone="carousel">Ao Vivo</button>
          <button type="button" class="btn btn--glass btn--sm focusable" data-quick-nav="movies" data-focus-zone="carousel">Filmes</button>
          <button type="button" class="btn btn--glass btn--sm focusable" data-quick-nav="series" data-focus-zone="carousel">Séries</button>
        </div>
      `;
      recentEmpty.querySelectorAll('[data-quick-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dest = btn.dataset.quickNav;
          App.switchView(dest);
          App.NavManager.focusFirstInView();
        });
      });
      container.appendChild(recentEmpty);
    }

    if (!entries.length) {
      container._expandRows = null;
      container._hasMoreRows = () => false;
      return;
    }

    const frag = document.createDocumentFragment();
    for (let r = 0; r < entries.length; r++) {
      const [groupName, groupItems, isRecentRow] = entries[r];
      const row = document.createElement('section');
      row.className = 'carousel-row';
      row.dataset.rowIndex = String(r);

      row.innerHTML = `
        <div class="carousel-row__header">
          <h2 class="carousel-row__title">${App.escapeHtml(groupName)}</h2>
          <span class="carousel-row__count">${groupItems.length} ${groupItems.length === 1 ? 'título' : 'títulos'}</span>
        </div>
        <div class="carousel-track" data-group="${App.escapeHtml(groupName)}"></div>
      `;

      const track = row.querySelector('.carousel-track');
      const isPosterRow = groupItems.length > 0 && groupItems.every((it) => it.type === 'movie' || it.type === 'series');
      let renderedCount = Math.min(App.CAROUSEL_INITIAL_SLICE, groupItems.length);
      for (let i = 0; i < renderedCount; i++) {
        const card = createCardElement(groupItems[i], isPosterRow);
        if (isRecentRow && groupItems[i].type === 'series') {
          const epTitle = App.RecentStore.getLastEpisodeTitle(groupItems[i]);
          const subEl = card.querySelector('.media-card__subtitle');
          if (epTitle && subEl) {
            subEl.textContent = `Último: ${epTitle}`;
          }
        }
        track.appendChild(card);
      }

      const expandSliceIfNeeded = () => {
        if (renderedCount >= groupItems.length) return;
        const nextEnd = Math.min(groupItems.length, renderedCount + App.CAROUSEL_STEP_SLICE);
        const cardFrag = document.createDocumentFragment();
        for (let i = renderedCount; i < nextEnd; i++) {
          const card = createCardElement(groupItems[i], isPosterRow);
          if (isRecentRow && groupItems[i].type === 'series') {
            const epTitle = App.RecentStore.getLastEpisodeTitle(groupItems[i]);
            const subEl = card.querySelector('.media-card__subtitle');
            if (epTitle && subEl) {
              subEl.textContent = `Último: ${epTitle}`;
            }
          }
          cardFrag.appendChild(card);
        }
        track.appendChild(cardFrag);
        renderedCount = nextEnd;
      };

      track._expandSlice = expandSliceIfNeeded;
      track.addEventListener('scroll', () => {
        if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 450) {
          expandSliceIfNeeded();
        }
      });

      frag.appendChild(row);
    }

    container.appendChild(frag);
    container._expandRows = null;
    container._hasMoreRows = () => false;
  }

  let catalogInspectorTimer = null;

  let catalogInspectorToken = 0;

  function renderCatalogInspectorFields(item, loadingSynopsis) {
    const posterImg = $('inspector-poster');
    const posterFallback = $('inspector-poster-fallback');
    const imdbEl = $('inspector-imdb');
    const yearEl = $('inspector-year');
    const favBadgeEl = $('inspector-fav-badge');
    const metaEl = $('inspector-meta');
    const titleEl = $('inspector-title');
    const descEl = $('inspector-desc');

    if (!item) {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) {
        posterFallback.hidden = false;
        posterFallback.textContent = 'TV';
      }
      if (imdbEl) imdbEl.textContent = '★ IMDb —';
      if (yearEl) yearEl.hidden = true;
      if (favBadgeEl) favBadgeEl.hidden = true;
      if (metaEl) metaEl.textContent = '';
      if (titleEl) titleEl.textContent = 'Nenhum título selecionado';
      if (descEl) descEl.textContent = 'Passe o indicador sobre um filme ou série para ver a nota IMDb e a sinopse.';
      return;
    }

    const posterSrc = item.logo || item.backdrop || '';
    if (posterFallback) posterFallback.textContent = App.getInitials(item.title);
    if (posterImg && posterSrc) {
      posterImg.hidden = false;
      if (posterFallback) posterFallback.hidden = true;
      posterImg.onerror = () => {
        posterImg.hidden = true;
        if (posterFallback) posterFallback.hidden = false;
      };
      posterImg.src = posterSrc;
      posterImg.alt = item.title;
    } else {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
    }

    if (imdbEl) {
      imdbEl.textContent = item.rating ? `★ IMDb ${item.rating}` : '★ IMDb —';
    }
    if (yearEl) {
      if (item.year) {
        yearEl.textContent = item.year;
        yearEl.hidden = false;
      } else {
        yearEl.hidden = true;
      }
    }
    if (favBadgeEl) {
      favBadgeEl.hidden = !App.FavoritesStore.isFavorite(item);
    }

    const typeLabel = item.type === 'movie' ? 'Filme' : 'Série';
    const metaParts = [typeLabel, item.genre || item.group];
    if (item.duration) metaParts.push(item.duration);
    if (metaEl) metaEl.textContent = metaParts.filter(Boolean).join(' · ');
    if (titleEl) titleEl.textContent = item.title;

    if (descEl) {
      if (loadingSynopsis) {
        descEl.textContent = 'Carregando sinopse e nota IMDb...';
      } else {
        descEl.textContent = item.description || 'Sinopse indisponível na fonte atual.';
      }
    }
  }

  function updateCatalogInspector(item) {
    const inspector = $('catalog-inspector');
    if (!inspector || inspector.hidden) return;

    clearTimeout(catalogInspectorTimer);
    const token = ++catalogInspectorToken;

    if (!item) {
      renderCatalogInspectorFields(null, false);
      return;
    }

    const needsFetch = !item._metaLoaded
      && (item.type === 'movie' || item.type === 'series')
      && Boolean(item._xtreamConfig || App.AppState.activeXtreamConfig)
      && Boolean(item.streamId || item.seriesId);

    renderCatalogInspectorFields(item, needsFetch && !item.hasPlot);

    if (needsFetch) {
      catalogInspectorTimer = setTimeout(() => {
        enrichItemMetadata(item).then(() => {
          if (token !== catalogInspectorToken) return;
          if ($('catalog-inspector') && !$('catalog-inspector').hidden) {
            renderCatalogInspectorFields(item, false);
          }
        });
      }, 220);
    }
  }

  function renderCatalogGridItems(viewType, visibleItems, isPosterGrid) {
    const grid = $('catalog-grid');
    grid.classList.toggle('media-grid--posters', isPosterGrid);
    grid.innerHTML = '';

    const mainCol = $('catalog-main-col');
    if (mainCol) mainCol.scrollTop = 0;

    const slice = visibleItems.slice(0, App.AppState.catalogRenderLimit);
    if (!slice.length) {
      const emptyMsg = App.AppState.activeCategoryFilter === App.FAVORITES_CATEGORY_NAME
        ? 'Nenhum favorito salvo nesta aba ainda. Pressione o botão Amarelo ou use Favoritar nos detalhes.'
        : 'Nenhum item encontrado nesta categoria.';
      grid.innerHTML = `<p class="search-count">${emptyMsg}</p>`;
      if (isPosterGrid) updateCatalogInspector(null);
    } else {
      const frag = document.createDocumentFragment();
      slice.forEach((item) => frag.appendChild(createCardElement(item, isPosterGrid)));
      grid.appendChild(frag);
      if (isPosterGrid) updateCatalogInspector(slice[0]);
    }

    grid._catalogViewType = viewType;
    grid._catalogAllItems = visibleItems;
    grid._catalogIsPoster = isPosterGrid;
    grid._expandNextBatch = () => {
      const currentLen = grid.children.length;
      if (currentLen >= visibleItems.length) return;
      const nextEnd = Math.min(visibleItems.length, currentLen + App.CATALOG_PAGE_SIZE);
      App.AppState.catalogRenderLimit = nextEnd;
      const frag = document.createDocumentFragment();
      for (let i = currentLen; i < nextEnd; i++) {
        frag.appendChild(createCardElement(visibleItems[i], isPosterGrid));
      }
      grid.appendChild(frag);
      const moreWrapEl = $('catalog-more-wrap');
      if (moreWrapEl) moreWrapEl.hidden = nextEnd >= visibleItems.length;
    };

    const moreWrap = $('catalog-more-wrap');
    moreWrap.hidden = slice.length >= visibleItems.length;
  }

  function renderCatalogView(viewType) {
    const mapType = { live: 'live', movies: 'movie', series: 'series' };
    const titleMap = { live: 'TV Ao Vivo', movies: 'Filmes', series: 'Séries' };
    const targetType = mapType[viewType];
    const isLiveView = viewType === 'live';
    const isPosterGrid = viewType === 'movies' || viewType === 'series';

    const rawAll = App.AppState.items.filter((i) => i.type === targetType);
    const filteredAll = isLiveView
      ? rawAll.filter((i) => !App.CategoryPrefsStore.isHidden(i.group))
      : rawAll;
    const unlockedAll = filteredAll.filter((i) => !App.ParentalStore.isItemLocked(i));
    const favItems = App.FavoritesStore.getFavoriteItems(rawAll, targetType).filter((i) => !App.ParentalStore.isItemLocked(i));

    const dynamicCats = isLiveView
      ? App.CategoryPrefsStore.getVisibleLiveCategories()
      : [...new Set(filteredAll.map((i) => i.group))];

    const categories = isLiveView
      ? [App.FAVORITES_CATEGORY_NAME, 'Todas', ...dynamicCats]
      : ['Todas', App.FAVORITES_CATEGORY_NAME, ...dynamicCats];

    if (!categories.includes(App.AppState.activeCategoryFilter) || App.ParentalStore.isCategoryLocked(App.AppState.activeCategoryFilter)) {
      App.AppState.activeCategoryFilter = 'Todas';
    }

    $('catalog-title').textContent = titleMap[viewType];
    $('catalog-subtitle').textContent = `${unlockedAll.length} ${unlockedAll.length === 1 ? 'título disponível' : 'títulos disponíveis'} · ${favItems.length} ${favItems.length === 1 ? 'favorito' : 'favoritos'}`;

    const hintEl = $('catalog-hint');
    if (hintEl) {
      hintEl.textContent = isLiveView
        ? 'OK: Assistir · Botão Amarelo: Favoritar'
        : 'OK: Detalhes · Botão Amarelo: Favoritar';
    }

    const catBar = $('catalog-categories');
    const liveSidebar = $('live-groups-sidebar');
    const liveGroupsList = $('live-groups-list');
    const inspector = $('catalog-inspector');

    if (inspector) {
      inspector.hidden = !isPosterGrid;
    }

    const getVisibleItemsForCat = (cat) => {
      if (cat === App.FAVORITES_CATEGORY_NAME) return favItems;
      if (cat === 'Todas') return unlockedAll;
      if (App.ParentalStore.isCategoryLocked(cat)) return [];
      return filteredAll.filter((i) => i.group === cat);
    };

    if (isLiveView) {
      catBar.hidden = true;
      catBar.innerHTML = '';
      if (liveSidebar && liveGroupsList) {
        liveSidebar.hidden = false;
        liveGroupsList.innerHTML = '';

        // Conta canais por categoria de forma rápida
        const counts = new Map();
        filteredAll.forEach((ch) => {
          counts.set(ch.group, (counts.get(ch.group) || 0) + 1);
        });

        const frag = document.createDocumentFragment();
        categories.forEach((cat) => {
          const isLockedCat = App.ParentalStore.isCategoryLocked(cat);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `live-group-btn focusable${App.AppState.activeCategoryFilter === cat ? ' is-active' : ''}`;
          btn.dataset.focusZone = 'live-groups';
          btn.dataset.cat = cat;
          const cnt = cat === App.FAVORITES_CATEGORY_NAME
            ? favItems.length
            : cat === 'Todas'
              ? unlockedAll.length
              : (counts.get(cat) || 0);

          btn.innerHTML = `
            <span class="live-group-btn__name">${isLockedCat ? '<span class="lock-mark" aria-hidden="true">🔒</span>' : ''}${App.escapeHtml(cat)}</span>
            <span class="live-group-btn__count">${cnt}</span>
          `;
          btn.addEventListener('click', () => {
            if (App.ParentalStore.isCategoryLocked(cat)) {
              App.ParentalStore.requireAccess(cat, () => {
                App.AppState.activeCategoryFilter = cat;
                App.AppState.catalogRenderLimit = App.CATALOG_PAGE_SIZE;
                App.refreshViewsAfterParentalChange();
                const updatedBtn = Array.from($('live-groups-list').children).find((el) => el.dataset.cat === cat);
                if (updatedBtn) App.NavManager.focusElement(updatedBtn);
              });
              return;
            }
            App.AppState.activeCategoryFilter = cat;
            App.AppState.catalogRenderLimit = App.CATALOG_PAGE_SIZE;
            Array.from(liveGroupsList.children).forEach((el) => {
              el.classList.toggle('is-active', el.dataset.cat === cat);
            });
            renderCatalogGridItems(viewType, getVisibleItemsForCat(cat), false);
            App.NavManager.focusElement(btn);
          });
          frag.appendChild(btn);
        });
        liveGroupsList.appendChild(frag);
      }
    } else {
      if (liveSidebar) liveSidebar.hidden = true;
      if (liveGroupsList) liveGroupsList.innerHTML = '';
      catBar.hidden = false;
      catBar.innerHTML = '';
      const frag = document.createDocumentFragment();
      categories.forEach((cat) => {
        const isLockedCat = App.ParentalStore.isCategoryLocked(cat);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `filter-tab focusable${App.AppState.activeCategoryFilter === cat ? ' is-active' : ''}`;
        btn.dataset.focusZone = 'catalog';
        btn.dataset.cat = cat;
        const label = cat === App.FAVORITES_CATEGORY_NAME && favItems.length ? `${cat} (${favItems.length})` : cat;
        btn.innerHTML = `${isLockedCat ? '<span class="lock-mark" aria-hidden="true">🔒</span>' : ''}${App.escapeHtml(label)}`;
        btn.addEventListener('click', () => {
          if (App.ParentalStore.isCategoryLocked(cat)) {
            App.ParentalStore.requireAccess(cat, () => {
              App.AppState.activeCategoryFilter = cat;
              App.AppState.catalogRenderLimit = App.CATALOG_PAGE_SIZE;
              App.refreshViewsAfterParentalChange();
              const updatedTab = Array.from($('catalog-categories').children).find((el) => el.dataset.cat === cat);
              if (updatedTab) App.NavManager.focusElement(updatedTab);
            });
            return;
          }
          App.AppState.activeCategoryFilter = cat;
          App.AppState.catalogRenderLimit = App.CATALOG_PAGE_SIZE;
          Array.from(catBar.children).forEach((el) => {
            el.classList.toggle('is-active', el.dataset.cat === cat);
          });
          renderCatalogGridItems(viewType, getVisibleItemsForCat(cat), isPosterGrid);
          App.NavManager.focusElement(btn);
        });
        frag.appendChild(btn);
      });
      catBar.appendChild(frag);
    }

    renderCatalogGridItems(viewType, getVisibleItemsForCat(App.AppState.activeCategoryFilter), isPosterGrid);
  }

  function renderEpgView() {
    const header = $('epg-timeline-header');
    const rowsContainer = $('epg-rows');
    const liveChannels = App.AppState.items
      .filter((i) => i.type === 'live' && !App.CategoryPrefsStore.isHidden(i.group) && !App.ParentalStore.isItemLocked(i))
      .slice(0, 60);

    if (!liveChannels.length) {
      header.innerHTML = '';
      rowsContainer.innerHTML = '<p style="padding: 2rem; color: var(--text-secondary);">Nenhum canal ao vivo na lista ativa.</p>';
      return;
    }

    const now = Date.now();
    const halfHour = 30 * 60 * 1000;
    const windowStart = Math.floor((now - halfHour) / halfHour) * halfHour;
    const slotCount = 12; // 6 horas de grade (12 blocos de 30 min)
    const windowEnd = windowStart + slotCount * halfHour;
    const remPerMinute = 14 / 30; // 14rem por 30 minutos

    let slotsHtml = '';
    for (let i = 0; i < slotCount; i++) {
      slotsHtml += `<div class="epg-time-slot">${App.formatTimeHM(windowStart + i * halfHour)}</div>`;
    }

    header.innerHTML = `
      <div class="epg-corner-cell">Canais (${liveChannels.length})</div>
      <div class="epg-time-slots">${slotsHtml}</div>
    `;

    rowsContainer.innerHTML = '';

    // Linha vertical do horário atual
    const nowOffsetMin = (now - windowStart) / 60000;
    if (nowOffsetMin >= 0 && nowOffsetMin <= slotCount * 30) {
      const nowLine = document.createElement('div');
      nowLine.className = 'epg-now-line';
      nowLine.style.left = `calc(16.5rem + ${nowOffsetMin * remPerMinute}rem)`;
      rowsContainer.appendChild(nowLine);
    }

    liveChannels.forEach((channel, idx) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'epg-row';
      rowEl.dataset.epgRow = String(idx);

      const channelLogo = channel.logo || channel.backdrop || App.makeSvgLogoDataUri(channel.title, '#60A5FA');
      const chNum = channel.number || idx + 1;

      rowEl.innerHTML = `
        <div class="epg-channel-cell">
          <span class="epg-channel-num">${chNum}</span>
          <img class="epg-channel-logo" src="${App.escapeHtml(channelLogo)}" alt="" referrerpolicy="no-referrer" />
          <span class="epg-channel-name">${App.escapeHtml(channel.title)}</span>
        </div>
        <div class="epg-programmes-track"></div>
      `;

      const track = rowEl.querySelector('.epg-programmes-track');
      let progs = App.EPGStore.getProgrammes(channel).filter((p) => p.stop > windowStart && p.start < windowEnd);

      if (!progs.length) {
        progs = [{
          title: `${channel.title} — Programação Ao Vivo`,
          desc: channel.description || 'Transmissão contínua sem grade XMLTV detalhada.',
          start: windowStart,
          stop: windowEnd
        }];
      }

      // Preenche lacunas ou ajusta bordas ao windowStart/windowEnd
      let cursor = windowStart;
      progs.forEach((p) => {
        const clampedStart = Math.max(windowStart, p.start);
        const clampedStop = Math.min(windowEnd, p.stop);
        if (clampedStart > cursor + 60000) {
          const gapMins = (clampedStart - cursor) / 60000;
          track.appendChild(createEpgBlock(channel, {
            title: 'Programação Local',
            desc: 'Grade não informada neste intervalo.',
            start: cursor,
            stop: clampedStart
          }, gapMins * remPerMinute, now));
        }
        const durMins = Math.max(15, (clampedStop - clampedStart) / 60000);
        track.appendChild(createEpgBlock(channel, p, durMins * remPerMinute, now));
        cursor = Math.max(cursor, clampedStop);
      });

      if (cursor < windowEnd - 60000) {
        const tailMins = (windowEnd - cursor) / 60000;
        track.appendChild(createEpgBlock(channel, {
          title: `${channel.title} — Programação Contínua`,
          desc: channel.description || 'Transmissão ao vivo.',
          start: cursor,
          stop: windowEnd
        }, tailMins * remPerMinute, now));
      }

      rowsContainer.appendChild(rowEl);
    });

    const firstBlock = rowsContainer.querySelector('.epg-block');
    if (firstBlock) {
      updateEpgInspector(firstBlock._channel, firstBlock._prog);
    }
  }

  function createEpgBlock(channel, prog, widthRem, nowMs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isAiring = nowMs >= prog.start && nowMs < prog.stop;
    btn.className = `epg-block focusable ${isAiring ? 'is-airing' : ''}`;
    btn.style.width = `${Math.max(8, widthRem - 0.35)}rem`;
    btn.dataset.focusZone = 'epg';
    btn._channel = channel;
    btn._prog = prog;

    btn.innerHTML = `
      <span class="epg-block__title">${App.escapeHtml(prog.title)}</span>
      <span class="epg-block__time">${App.formatTimeHM(prog.start)} – ${App.formatTimeHM(prog.stop)}</span>
    `;

    btn.addEventListener('click', () => {
      handleCardActivate(channel);
    });

    return btn;
  }

  function updateEpgInspector(channel, prog) {
    if (!channel || !prog) return;
    const now = Date.now();
    const total = Math.max(1, prog.stop - prog.start);
    const pct = now >= prog.start && now <= prog.stop
      ? Math.min(100, Math.max(0, Math.round(((now - prog.start) / total) * 100)))
      : now > prog.stop ? 100 : 0;

    $('epg-inspector-channel').textContent = `${channel.title} · ${channel.group}`;
    $('epg-inspector-title').textContent = prog.title;
    $('epg-inspector-desc').textContent = prog.desc || 'Sem sinopse disponível para este horário.';
    $('epg-inspector-time').textContent = `${App.formatTimeHM(prog.start)} — ${App.formatTimeHM(prog.stop)}`;
    $('epg-inspector-duration').textContent = `${Math.round(total / 60000)} min`;
    $('epg-inspector-progress').style.width = `${pct}%`;
  }

  function renderSearchResults() {
    const q = App.normalizeKey(App.AppState.searchQuery);
    const filter = App.AppState.searchFilter;
    const grid = $('search-results');
    const clearBtn = $('search-clear-btn');
    clearBtn.hidden = !App.AppState.searchQuery;

    // Sem termo pesquisado: exibe apenas os elementos de busca (sem listar canais)
    if (!q) {
      grid.classList.remove('media-grid--posters');
      grid.innerHTML = '';
      $('search-count').textContent = '';
      return;
    }

    const matches = App.AppState.items.filter((item) => {
      if (App.ParentalStore.isItemLocked(item)) return false;
      if (filter === 'favorites' && !App.FavoritesStore.isFavorite(item)) return false;
      if (filter === 'live' && item.type !== 'live') return false;
      if (filter === 'movie' && item.type !== 'movie') return false;
      if (filter === 'series' && item.type !== 'series') return false;

      const epg = item.type === 'live' ? App.EPGStore.getNowAndNext(item) : { now: null };
      if (filter === 'epg' && (!epg.now || item.type !== 'live')) return false;

      const titleMatch = App.normalizeKey(item.title).includes(q);
      const groupMatch = App.normalizeKey(item.group).includes(q);
      const epgMatch = epg.now && (App.normalizeKey(epg.now.title).includes(q) || App.normalizeKey(epg.now.desc).includes(q));
      return titleMatch || groupMatch || epgMatch;
    });

    const isPosterSearch = filter === 'movie' || filter === 'series';
    const limited = matches.slice(0, 60);
    $('search-count').textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? 'resultado encontrado' : 'resultados encontrados'} para "${App.AppState.searchQuery}"`
      : `Nenhum resultado encontrado para "${App.AppState.searchQuery}"`;

    grid.classList.toggle('media-grid--posters', isPosterSearch);
    grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    limited.forEach((item) => frag.appendChild(createCardElement(item, isPosterSearch)));
    grid.appendChild(frag);
  }

  Object.assign(App, {
    enrichItemMetadata, applyCatalog, renderHero, startHeroRotation,
    createCardElement, handleCardActivate, renderHomeCarousels, renderCatalogInspectorFields,
    updateCatalogInspector, renderCatalogGridItems, renderCatalogView, renderEpgView,
    createEpgBlock, updateEpgInspector, renderSearchResults
  });
})(window.LuminUs = window.LuminUs || {});
