/**
 * LuminUs TV — Inicialização, Eventos da Interface & Bootstrap
 * Vinculação modular dos listeners de interface, relógio da TV, escala de viewport 16:9 e ciclo DOMContentLoaded.
 */
(function (App) {
  'use strict';

  const $ = App.$;

  function bindTopNavAndModalsChrome() {
    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.switchView(btn.dataset.nav);
        App.NavManager.focusElement(btn);
      });
    });

    $('btn-open-themes').addEventListener('click', App.openThemesModal);
    $('btn-close-themes').addEventListener('click', () => App.closeAllModals(true));
    $('btn-open-sources').addEventListener('click', App.openSourcesModal);
    $('btn-close-sources').addEventListener('click', () => App.closeAllModals(true));
    $('btn-open-settings').addEventListener('click', App.openSettingsModal);
    $('btn-close-settings').addEventListener('click', () => App.closeAllModals(true));
    $('btn-details-back-top').addEventListener('click', App.closeDetailsView);
    $('btn-details-back').addEventListener('click', App.closeDetailsView);
    $('btn-exit-cancel').addEventListener('click', () => App.closeAllModals(true));
    $('btn-exit-confirm').addEventListener('click', App.exitTizenApp);
  }

  function bindSettingsAndParentalEvents() {
    $('set-resume-toggle').addEventListener('click', () => {
      const next = !App.SettingsStore.get('resumePlayback');
      App.SettingsStore.set('resumePlayback', next);
      App.renderSettingsModal();
      App.showToast(next ? 'Retomar de onde parou ativado.' : 'Retomar de onde parou desativado.');
    });

    $('set-autonext-toggle').addEventListener('click', () => {
      const next = !App.SettingsStore.get('autoNextEpisode');
      App.SettingsStore.set('autoNextEpisode', next);
      App.renderSettingsModal();
      App.showToast(next ? 'Próximo episódio automático ativado.' : 'Próximo episódio automático desativado.');
    });

    $('set-focus-fx-toggle').addEventListener('click', () => {
      const next = !App.SettingsStore.get('focusEffects');
      App.SettingsStore.set('focusEffects', next);
      App.renderSettingsModal();
      App.showToast(next ? 'Efeitos visuais de foco ativados.' : 'Efeitos visuais de foco desativados (modo leve).');
    });

    document.querySelectorAll('.js-set-osd').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ms = Number(btn.dataset.osdMs) || 5000;
        App.SettingsStore.set('osdTimeoutMs', ms);
        App.renderSettingsModal();
        App.showToast(`Controles do player ocultam após ${Math.round(ms / 1000)}s.`);
      });
    });

    document.querySelectorAll('.js-set-fit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fit = btn.dataset.fit || 'contain';
        App.SettingsStore.set('videoFit', fit);
        App.renderSettingsModal();
        App.MediaPlayer.applyVideoFit(fit, true);
      });
    });

    document.querySelectorAll('.js-set-subsize').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.dataset.subSize || 'medium';
        App.SettingsStore.set('subtitleSize', size);
        App.renderSettingsModal();
        const map = { small: 'Pequena', medium: 'Média', large: 'Grande' };
        App.showToast(`Tamanho das legendas: ${map[size] || 'Média'}`);
      });
    });

    $('btn-parental-pin').addEventListener('click', () => {
      if (App.ParentalStore.enabled) {
        App.PinModal.openChange(() => {
          App.renderSettingsModal();
          App.showToast('PIN parental alterado com sucesso.');
        });
      } else {
        App.PinModal.openSetup(() => {
          const autoAdded = App.ParentalStore.lockAdultCategories();
          App.renderSettingsModal();
          App.refreshViewsAfterParentalChange();
          App.showToast(
            autoAdded > 0
              ? `PIN criado e ${autoAdded} categoria(s) +18 protegida(s).`
              : 'PIN criado! Escolha as categorias protegidas em Categorias.'
          );
        });
      }
    });

    $('btn-parental-cats').addEventListener('click', () => {
      App.ParentalStore.requireAccess('Gerenciar Categorias Protegidas', () => {
        App.renderSettingsModal();
        App.openParentalCatsModal();
      });
    });

    $('btn-parental-lock-now').addEventListener('click', () => {
      App.ParentalStore.lockSession();
      App.renderSettingsModal();
      App.refreshViewsAfterParentalChange();
      App.showToast('Controle Parental bloqueado novamente.');
      App.NavManager.focusElement($('btn-parental-pin'));
    });

    $('btn-parental-disable').addEventListener('click', () => {
      App.PinModal.openDisable(() => {
        App.renderSettingsModal();
        App.refreshViewsAfterParentalChange();
        App.showToast('Controle Parental desativado.');
        App.NavManager.focusElement($('btn-parental-pin'));
      });
    });

    $('btn-settings-reload-all').addEventListener('click', () => {
      App.SourceManager.reloadAllSources().then(() => App.renderSettingsModal()).catch(() => {});
    });

    $('btn-settings-clear-cache').addEventListener('click', () => {
      App.SourceManager.clearAllCaches();
      App.renderSettingsModal();
      App.showToast('Cache local de listas, metadados e EPG limpo.');
    });

    $('btn-settings-clear-progress').addEventListener('click', () => {
      App.ProgressStore.clearAll();
      if (App.AppState.view === 'home') App.renderHomeCarousels();
      else if (App.AppState.view === 'movies' || App.AppState.view === 'series') App.renderCatalogView(App.AppState.view);
      App.showToast('Histórico de progresso de reprodução limpo.');
    });

    const closeParentalCats = () => {
      $('modal-parental-cats').hidden = true;
      App.renderSettingsModal();
      App.NavManager.focusElement($('btn-parental-cats'));
    };
    $('btn-close-parental-cats').addEventListener('click', closeParentalCats);
    $('btn-parental-cats-done').addEventListener('click', closeParentalCats);

    $('btn-parental-auto-adult').addEventListener('click', () => {
      const added = App.ParentalStore.lockAdultCategories();
      App.renderSettingsModal();
      App.refreshViewsAfterParentalChange();
      App.renderParentalCatsList();
      App.showToast(
        added > 0
          ? `${added} categoria(s) adulta(s) bloqueada(s).`
          : 'Nenhuma nova categoria adulta (+18) detectada.'
      );
    });

    $('btn-parental-unlock-all').addEventListener('click', () => {
      App.ParentalStore.unlockAllCategories();
      App.renderSettingsModal();
      App.refreshViewsAfterParentalChange();
      App.renderParentalCatsList();
      App.showToast('Todas as categorias foram liberadas.');
    });

    document.querySelectorAll('#pin-keypad [data-pin-digit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.PinModal.pressDigit(btn.dataset.pinDigit);
      });
    });
    $('btn-pin-cancel').addEventListener('click', () => App.PinModal.cancel());
    $('btn-pin-back').addEventListener('click', () => App.PinModal.backspace());
  }

  function bindCategoryOrganizerEvents() {
    $('btn-organize-live-cats').addEventListener('click', App.openOrganizeCatsModal);
    $('btn-close-organize').addEventListener('click', () => App.closeAllModals(true));
    $('btn-cats-done').addEventListener('click', () => App.closeAllModals(true));

    $('btn-cats-sort-az').addEventListener('click', () => {
      App.CategoryPrefsStore.sortAlphabetical();
      App.syncAfterCategoryOrganize();
      App.renderOrganizeCatsList();
      App.showToast('Categorias ordenadas de A a Z.');
    });

    $('btn-cats-show-all').addEventListener('click', () => {
      App.CategoryPrefsStore.showAll();
      App.syncAfterCategoryOrganize();
      App.renderOrganizeCatsList();
      App.showToast('Todas as categorias estão visíveis.');
    });

    $('btn-cats-reset').addEventListener('click', () => {
      App.CategoryPrefsStore.reset();
      App.syncAfterCategoryOrganize();
      App.renderOrganizeCatsList();
      App.showToast('Ordem padrão de categorias restaurada.');
    });
  }

  function bindHeroAndDetailsEvents() {
    $('hero-play-btn').addEventListener('click', () => {
      const heroItem = App.AppState.heroItems[App.AppState.heroIndex] || App.AppState.items[0];
      if (!heroItem) {
        App.openSourcesModal();
        return;
      }
      if (App.ParentalStore.isItemLocked(heroItem)) {
        App.handleCardActivate(heroItem);
        return;
      }
      if (heroItem.type === 'series') {
        if (Array.isArray(heroItem.episodes) && heroItem.episodes.length) {
          const ep0 = heroItem.episodes[0];
          App.MediaPlayer.open(
            { ...heroItem, title: `${heroItem.title} — ${ep0.title}` },
            ep0.url,
            { seriesItem: heroItem, episodes: heroItem.episodes, episodeIndex: 0 }
          );
        } else {
          App.openDetailsModal(heroItem);
        }
      } else {
        App.MediaPlayer.open(heroItem);
      }
    });

    $('hero-details-btn').addEventListener('click', () => {
      const heroItem = App.AppState.heroItems[App.AppState.heroIndex] || App.AppState.items[0];
      if (heroItem) App.handleCardActivate(heroItem);
    });

    $('hero-fav-btn').addEventListener('click', () => {
      const heroItem = App.AppState.heroItems[App.AppState.heroIndex] || App.AppState.items[0];
      if (heroItem) App.toggleFavoriteWithFeedback(heroItem);
    });

    $('btn-details-play').addEventListener('click', () => {
      const item = App.AppState.selectedDetailsItem;
      if (!item) return;

      if (item.type === 'series' && item._resumeEpisode && item._resumeEpisode.url) {
        const resEp = item._resumeEpisode;
        const allEps = Array.isArray(item.episodes) ? item.episodes : [];
        const resSeason = String(resEp.season || '1');
        const seasonEps = allEps.filter((e) => String(e.season || '1') === resSeason);
        const listToUse = seasonEps.length ? seasonEps : allEps;
        let epIdx = listToUse.indexOf(resEp);
        if (epIdx < 0) epIdx = 0;
        App.MediaPlayer.open(
          { ...item, title: `${item.title} — ${resEp.title}` },
          resEp.url,
          { seriesItem: item, episodes: listToUse, episodeIndex: epIdx }
        );
        return;
      }

      const playUrl = item._firstEpisodeUrl || item.url;
      if (!playUrl) {
        App.showToast('Selecione um episódio abaixo ou aguarde o carregamento.');
        return;
      }
      const playTitle = item._firstEpisodeTitle ? `${item.title} — ${item._firstEpisodeTitle}` : item.title;
      const seasonEps = Array.isArray(item._activeSeasonEpisodes) && item._activeSeasonEpisodes.length
        ? item._activeSeasonEpisodes
        : (Array.isArray(item.episodes) ? item.episodes : null);
      const seriesCtx = item.type === 'series' && seasonEps && seasonEps.length
        ? { seriesItem: item, episodes: seasonEps, episodeIndex: 0 }
        : null;
      App.MediaPlayer.open({ ...item, title: playTitle }, playUrl, seriesCtx);
    });

    $('btn-details-fav').addEventListener('click', () => {
      const item = App.AppState.selectedDetailsItem;
      if (item) App.toggleFavoriteWithFeedback(item);
    });
  }

  function bindCatalogAndSearchEvents() {
    $('btn-catalog-more').addEventListener('click', () => {
      const grid = $('catalog-grid');
      if (grid && typeof grid._expandNextBatch === 'function') {
        const prevCount = grid.children.length;
        grid._expandNextBatch();
        const nextCard = grid.children[prevCount];
        if (nextCard) App.NavManager.focusElement(nextCard);
        return;
      }
      App.AppState.catalogRenderLimit += App.CATALOG_PAGE_SIZE;
      App.renderCatalogView(App.AppState.view);
    });

    $('search-input').addEventListener('input', (e) => {
      App.AppState.searchQuery = e.target.value;
      App.renderSearchResults();
    });

    $('search-clear-btn').addEventListener('click', () => {
      App.AppState.searchQuery = '';
      $('search-input').value = '';
      App.renderSearchResults();
      App.NavManager.focusElement($('search-input'));
    });

    document.querySelectorAll('[data-search-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.AppState.searchFilter = btn.dataset.searchFilter;
        document.querySelectorAll('[data-search-filter]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        App.renderSearchResults();
      });
    });
  }

  function bindSourcesModalEvents() {
    document.querySelectorAll('[data-source-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.sourceTab;
        document.querySelectorAll('[data-source-tab]').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
        document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
          panel.hidden = panel.dataset.tabPanel !== target;
        });
        App.SourceManager.setFeedback('');
      });
    });

    $('btn-reload-all-sources').addEventListener('click', () => {
      App.SourceManager.reloadAllSources().catch(() => {});
    });

    $('btn-toggle-all-sources').addEventListener('click', () => {
      App.SourceManager.toggleAllSources().catch(() => {});
    });

    $('btn-restore-demo').addEventListener('click', () => {
      App.SourceManager.activateDefaultDemo();
      App.SourceManager.setFeedback(`Catálogo demonstrativo padrão ativado. Total ativo: ${App.AppState.items.length} itens.`, 'success');
      App.showToast('Catálogo padrão ativado.');
    });

    $('saved-sources-list').addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('.js-source-toggle');
      const reloadBtn = e.target.closest('.js-source-reload');
      const deleteBtn = e.target.closest('.js-source-delete');

      if (toggleBtn) {
        App.SourceManager.toggleSource(toggleBtn.dataset.id).catch(() => {});
      } else if (reloadBtn) {
        App.SourceManager.reloadSource(reloadBtn.dataset.id).catch(() => {});
      } else if (deleteBtn) {
        App.SourceManager.removeSource(deleteBtn.dataset.id);
      }
    });

    $('form-m3u-url').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('m3u-name').value.trim();
      const m3uUrl = $('m3u-url').value.trim();
      const epgUrl = $('epg-url').value.trim();
      if (!name || !m3uUrl) return;

      const source = {
        id: 'src-' + Date.now(),
        kind: 'm3u-url',
        name,
        m3uUrl,
        epgUrl,
        enabled: true
      };
      try {
        await App.SourceManager.addAndActivateSource(source, true);
      } catch (err) {}
    });

    let pendingLocalContent = '';
    $('btn-pick-file').addEventListener('click', () => {
      $('local-file-input').click();
    });

    $('local-file-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      $('local-file-name').textContent = file.name;
      if (!$('local-name').value.trim()) {
        $('local-name').value = file.name.replace(/\.(m3u8?|txt)$/i, '');
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        pendingLocalContent = String(ev.target.result || '');
        App.SourceManager.setFeedback(`Arquivo "${file.name}" pronto para importar.`, 'success');
      };
      reader.onerror = () => {
        App.SourceManager.setFeedback('Erro ao ler arquivo local.', 'error');
      };
      reader.readAsText(file);
    });

    $('form-m3u-file').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pendingLocalContent) {
        App.SourceManager.setFeedback('Selecione primeiro um arquivo .m3u ou .m3u8.', 'error');
        return;
      }
      const name = $('local-name').value.trim() || 'Lista Local';
      const epgUrl = $('local-epg-url').value.trim();
      const source = {
        id: 'src-' + Date.now(),
        kind: 'm3u-file',
        name,
        rawContent: pendingLocalContent,
        epgUrl,
        enabled: true
      };
      try {
        const persistInStorage = pendingLocalContent.length < 2000000;
        const added = await App.SourceManager.addAndActivateSource(source, persistInStorage);
        if (!persistInStorage && added) {
          const cached = App.AppState.sourceCache.get(added.id);
          const count = cached && cached.items ? cached.items.length : App.AppState.items.length;
          App.SourceManager.setFeedback(`Lista "${name}" carregada com ${count} itens (arquivo grande mantido na sessão atual).`, 'success');
        }
      } catch (err) {}
    });

    $('form-xtream').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('xtream-name').value.trim();
      const host = $('xtream-host').value.trim();
      const username = $('xtream-user').value.trim();
      const password = $('xtream-pass').value.trim();
      if (!name || !host || !username || !password) return;

      const source = {
        id: 'src-' + Date.now(),
        kind: 'xtream',
        name,
        host,
        username,
        password,
        enabled: true
      };
      try {
        await App.SourceManager.addAndActivateSource(source, true);
      } catch (err) {}
    });
  }

  function bindPlayerEvents() {
    $('player-back-btn').addEventListener('click', () => App.MediaPlayer.close());
    $('player-playpause-btn').addEventListener('click', () => App.MediaPlayer.togglePlayPause());
    $('player-rw-btn').addEventListener('click', () => App.MediaPlayer.seekBy(-10));
    $('player-ff-btn').addEventListener('click', () => App.MediaPlayer.seekBy(10));
    $('player-ch-prev').addEventListener('click', () => App.MediaPlayer.zapChannel(-1));
    $('player-ch-next').addEventListener('click', () => App.MediaPlayer.zapChannel(1));
    $('player-channels-btn').addEventListener('click', () => App.MediaPlayer.openChannelsDrawer());
    $('player-tracks-btn').addEventListener('click', () => App.MediaPlayer.openTracksDrawer());
    $('player-aspect-btn').addEventListener('click', () => App.MediaPlayer.cycleVideoFit());
    $('player-fav-btn').addEventListener('click', () => App.MediaPlayer.toggleFavoriteCurrent());
    $('player-mute-btn').addEventListener('click', () => App.MediaPlayer.toggleMute());

    $('btn-player-ch-scope').addEventListener('click', () => App.MediaPlayer.toggleChannelsDrawerScope());
    $('btn-close-player-channels').addEventListener('click', () => App.MediaPlayer.closeDrawers(true));
    $('btn-close-player-tracks').addEventListener('click', () => App.MediaPlayer.closeDrawers(true));

    document.querySelectorAll('.js-player-subsize').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.dataset.subSize || 'medium';
        App.SettingsStore.set('subtitleSize', size);
        App.MediaPlayer.renderTracksDrawer(false);
        const map = { small: 'Pequena', medium: 'Média', large: 'Grande' };
        App.showToast(`Legendas: ${map[size] || 'Média'}`);
      });
    });

    $('player-next-play-btn').addEventListener('click', () => App.MediaPlayer.playNextEpisodeNow());
    $('player-next-cancel-btn').addEventListener('click', () => App.MediaPlayer.cancelNextEpisodeCountdown(true));

    $('player-seekbar').addEventListener('click', (e) => {
      const video = $('video-element');
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      video.currentTime = ratio * video.duration;
      App.MediaPlayer.updateVodProgress();
      App.MediaPlayer.showOsd();
    });

    $('player-overlay').addEventListener('mousemove', () => {
      if (App.MediaPlayer.isOpen) App.MediaPlayer.showOsd();
    });
  }

  function bindVirtualKeyboardAndGlobalEvents() {
    $('tv-kbd-done-top').addEventListener('click', () => App.TVKeyboard.close(true));
    $('tv-kbd-toggle-pass').addEventListener('click', () => App.TVKeyboard.togglePasswordVisibility());

    if (App.TVKeyboard.shouldUse()) {
      document.querySelectorAll('input.focusable').forEach((input) => {
        if (input.type === 'file') return;
        input.setAttribute('inputmode', 'none');
        input.addEventListener('click', (e) => {
          e.preventDefault();
          input.blur();
          App.TVKeyboard.open(input);
        });
        input.addEventListener('focus', () => {
          input.blur();
        });
      });
    }

    $('main-content').addEventListener('scroll', () => {
      const mainEl = $('main-content');
      $('top-nav').classList.toggle('is-scrolled', mainEl.scrollTop > 32);
      if (App.AppState.view === 'home') {
        const homeCarousels = $('home-carousels');
        if (homeCarousels && typeof homeCarousels._expandRows === 'function' && homeCarousels._hasMoreRows && homeCarousels._hasMoreRows()) {
          if (mainEl.scrollTop + mainEl.clientHeight >= mainEl.scrollHeight - 700) {
            homeCarousels._expandRows();
          }
        }
      }
    });

    document.addEventListener('pointerover', (e) => {
      const focusable = e.target.closest('.focusable');
      if (focusable && !focusable.closest('[hidden]') && e.pointerType === 'mouse') {
        App.NavManager.focusElement(focusable);
      }
    });

    document.addEventListener('focusout', (e) => {
      if (e.target && e.target.tagName === 'INPUT') {
        window.scrollTo(0, 0);
        document.documentElement.scrollLeft = 0;
        document.body.scrollLeft = 0;
      }
    });

    window.addEventListener('keydown', App.handleGlobalKeyDown);
  }

  function bindUIEvents() {
    bindTopNavAndModalsChrome();
    bindSettingsAndParentalEvents();
    bindCategoryOrganizerEvents();
    bindHeroAndDetailsEvents();
    bindCatalogAndSearchEvents();
    bindSourcesModalEvents();
    bindPlayerEvents();
    bindVirtualKeyboardAndGlobalEvents();
  }

  function startClock() {
    const update = () => {
      const now = new Date();
      $('tv-clock').textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    };
    update();
    setInterval(update, 15000);
  }

  function updateTvViewportScale() {
    const shell = $('app-shell');
    if (!shell) return;
    const vw = window.innerWidth || 1920;
    const vh = window.innerHeight || 1080;
    const scale = Math.min(vw / 1920, vh / 1080);
    shell.style.transform = Math.abs(scale - 1) < 0.005 ? 'none' : `scale(${scale})`;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    App.SettingsStore.init();
    App.ProgressStore.init();
    App.ParentalStore.init();
    App.ThemeManager.init();
    App.FavoritesStore.init();
    App.CategoryPrefsStore.init();
    App.WatchedStore.init();
    App.RecentStore.init();
    App.MetadataCache.init();
    updateTvViewportScale();
    window.addEventListener('resize', updateTvViewportScale);
    App.registerTizenKeys();
    startClock();
    bindUIEvents();
    App.SourceManager.init();

    // Fase 0 síncrona: renderiza listas de canais, metadados e EPG do LocalStorage no 1º frame (0ms de espera de rede)
    const syncBoot = App.SourceManager.hydrateSyncFromLocalStorage();

    // Foco imediato no botão principal para interação sem tela travada no boot
    App.NavManager.focusElement($('hero-play-btn'));

    // Detecção de proxy e revalidação/promoção em segundo plano sem bloquear a tela inicial
    await App.detectBackendProxy();
    if (syncBoot.needsAsync) {
      await App.SourceManager.loadActiveSources(syncBoot);
    }

    if (!App.NavManager.currentFocusEl || !document.contains(App.NavManager.currentFocusEl) || App.NavManager.currentFocusEl.closest('[hidden]')) {
      App.NavManager.focusElement($('hero-play-btn'));
    }

    // Pré-aquece o motor HLS silenciosamente após a interface já estar pronta
    setTimeout(() => {
      App.StreamEngineLoader.ensure('hls', 10000).catch(() => {});
    }, 2200);
  });

  Object.assign(App, {
    bindUIEvents, startClock, updateTvViewportScale
  });
})(window.LuminUs = window.LuminUs || {});
