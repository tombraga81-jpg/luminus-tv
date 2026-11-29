/**
 * LuminUs TV — Gerenciador de Fontes & Listas (SourceManager)
 * Hidratação síncrona no primeiro frame via LocalStorage, carregamento paralelo multi-fonte, revalidação em segundo plano e gestão de playlists.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const SourceManager = {
    epgBuildToken: 0,

    init() {
      try {
        const storedRaw = localStorage.getItem(App.STORAGE_SOURCES_KEY);
        const raw = storedRaw !== null ? storedRaw : localStorage.getItem(App.LEGACY_STORAGE_SOURCES_KEY);
        const legacyActive =
          localStorage.getItem(App.STORAGE_ACTIVE_KEY) ||
          localStorage.getItem(App.LEGACY_STORAGE_ACTIVE_KEY) ||
          'default-demo';
        const storedDemoFlag = localStorage.getItem(App.STORAGE_DEMO_ENABLED_KEY);
        const demoFlag = storedDemoFlag !== null
          ? storedDemoFlag
          : localStorage.getItem(App.LEGACY_STORAGE_DEMO_ENABLED_KEY);

        const parsed = raw ? JSON.parse(raw) : [];
        App.AppState.sources = Array.isArray(parsed)
          ? parsed.map((src) => ({
            ...src,
            enabled: typeof src.enabled === 'boolean' ? src.enabled : src.id === legacyActive
          }))
          : [];

        if (demoFlag === 'true' || demoFlag === 'false') {
          App.AppState.demoEnabled = demoFlag === 'true';
        } else {
          const hasAnyEnabledSource = App.AppState.sources.some((s) => s.enabled);
          App.AppState.demoEnabled = !hasAnyEnabledSource || legacyActive === 'default-demo';
        }
      } catch (e) {
        App.AppState.sources = [];
        App.AppState.demoEnabled = true;
      }
    },

    saveToStorage() {
      try {
        const persistableSources = App.AppState.sources.filter((s) => !s.ephemeral);
        localStorage.setItem(App.STORAGE_SOURCES_KEY, JSON.stringify(persistableSources));
        localStorage.setItem(App.STORAGE_DEMO_ENABLED_KEY, String(Boolean(App.AppState.demoEnabled)));
        const firstEnabled = persistableSources.find((s) => s.enabled);
        App.AppState.activeSourceId = firstEnabled ? firstEnabled.id : (App.AppState.demoEnabled ? 'default-demo' : '');
        localStorage.setItem(App.STORAGE_ACTIVE_KEY, App.AppState.activeSourceId);
      } catch (e) {
        App.showToast('Espaço de armazenamento local cheio para salvar lista completa.');
      }
    },

    setFeedback(msg, type) {
      const el = $('sources-feedback');
      if (!el) return;
      el.textContent = msg || '';
      el.classList.remove('is-error', 'is-success');
      if (type === 'error') el.classList.add('is-error');
      if (type === 'success') el.classList.add('is-success');
    },

    formatLoadError(sourceName, err) {
      const msg = err && err.message ? err.message : 'Erro desconhecido';
      let hint = '';
      if (err && err.name === 'TypeError') {
        hint = ' (No navegador, o servidor pode bloquear CORS; na Smart TV Samsung o acesso direto é liberado).';
      } else if (/404|403/.test(msg) && App.isBrowserPreviewEnv()) {
        hint = ' — Verifique URL/porta e credenciais, ou se o servidor IPTV bloqueia acessos via proxy em nuvem (na TV Samsung o acesso usa o IP da sua rede).';
      }
      return `Falha ao carregar "${sourceName}": ${msg}${hint}`;
    },

    stampSourceItems(source, items, xtreamConfig = null) {
      return items.map((item) => ({
        ...item,
        id: `${source.id}::${item.id}`,
        _sourceId: source.id,
        _sourceName: source.name,
        _xtreamConfig: xtreamConfig
      }));
    },

    async fetchSourcePayload(source) {
      let rawItems = [];
      let epgUrl = '';
      let xtreamConfig = null;

      if (source.kind === 'm3u-url') {
        const resp = await App.smartFetch(source.m3uUrl);
        if (!resp.ok) throw new Error(`Erro HTTP ${resp.status} ao baixar playlist.`);
        const text = await resp.text();
        const parsed = App.M3UParser.parse(text);
        if (!parsed.items.length) throw new Error('Nenhum canal ou mídia válida encontrada na lista M3U.');
        rawItems = parsed.items;
        epgUrl = source.epgUrl || parsed.epgUrl || '';
      } else if (source.kind === 'm3u-file') {
        const parsed = App.M3UParser.parse(source.rawContent || '');
        if (!parsed.items.length) throw new Error('Arquivo M3U sem itens válidos.');
        rawItems = parsed.items;
        epgUrl = source.epgUrl || parsed.epgUrl || '';
      } else if (source.kind === 'xtream') {
        const result = await App.XtreamClient.loadCatalog(source);
        if (!result.items.length) throw new Error('Servidor Xtream retornou catálogo vazio.');
        rawItems = result.items;
        epgUrl = result.xmltvUrl || '';
        xtreamConfig = {
          host: result.resolvedHost || source.host,
          username: source.username,
          password: source.password
        };
      } else {
        throw new Error('Tipo de fonte não suportado.');
      }

      const payload = {
        items: this.stampSourceItems(source, rawItems, xtreamConfig),
        epgUrl,
        xtreamConfig
      };
      source.lastUpdatedAt = Date.now();
      App.AppState.sourceCache.set(source.id, payload);
      if (!source.ephemeral) {
        App.LocalCatalogCache.set(source, payload);
        App.CatalogDiskCache.set(source.id, payload).catch(() => {});
      }
      return payload;
    },

    refreshVisibleEpgViews() {
      if (App.AppState.view === 'home') {
        App.renderHero();
        App.renderHomeCarousels();
      } else if (App.AppState.view === 'epg') {
        App.renderEpgView();
      } else if (App.AppState.view === 'live') {
        App.renderCatalogView('live');
      } else if (App.AppState.view === 'search') {
        App.renderSearchResults();
      }
    },

    async rebuildCombinedCatalog({ reloadEpg = true, epgDelayMs = 0, preserveEpgSnapshot = false } = {}) {
      const enabledSources = App.AppState.sources.filter((s) => s.enabled);
      const combinedItems = [];
      const epgUrls = [];
      let fallbackXtream = null;

      enabledSources.forEach((src) => {
        const cached = App.AppState.sourceCache.get(src.id);
        if (cached && Array.isArray(cached.items)) {
          for (let i = 0; i < cached.items.length; i++) {
            combinedItems.push(cached.items[i]);
          }
          if (cached.epgUrl && !epgUrls.includes(cached.epgUrl)) {
            epgUrls.push(cached.epgUrl);
          }
          if (!fallbackXtream && cached.xtreamConfig) {
            fallbackXtream = cached.xtreamConfig;
          }
        }
      });

      let demoEpgMap = null;
      if (App.AppState.demoEnabled) {
        const demo = App.DefaultCatalog.build();
        for (let i = 0; i < demo.items.length; i++) {
          combinedItems.push({
            ...demo.items[i],
            _sourceId: 'default-demo',
            _sourceName: 'Catálogo Demonstração Padrão'
          });
        }
        demoEpgMap = demo.programmesByChannel;
      }

      App.AppState.activeXtreamConfig = fallbackXtream;

      if (reloadEpg) {
        const token = ++this.epgBuildToken;
        if (!preserveEpgSnapshot) {
          App.EPGStore.clear();
        }
        if (demoEpgMap) {
          App.EPGStore.loadPrebuilt(demoEpgMap, true);
        }
        if (epgUrls.length) {
          const triggerEpgFetch = () => {
            if (token !== this.epgBuildToken) return;
            App.promiseAllSettled(epgUrls.map((u) => App.EPGStore.fetchAndParse(u, true))).then((results) => {
              if (token !== this.epgBuildToken) return;
              const loadedAny = results.some((r) => r.status === 'fulfilled' && r.value > 0);
              if (loadedAny) {
                App.EPGLocalCache.saveFromEpgStore();
                this.refreshVisibleEpgViews();
              }
            });
          };
          if (epgDelayMs > 0) {
            setTimeout(triggerEpgFetch, epgDelayMs);
          } else {
            triggerEpgFetch();
          }
        }
      } else if (demoEpgMap) {
        App.EPGStore.loadPrebuilt(demoEpgMap, true);
      }

      App.applyCatalog(combinedItems);
      this.renderSavedList();
    },

    /* Fase 0 (Síncrona no 1º frame do boot): hidrata listas, metadados e EPG direto do LocalStorage */
    hydrateSyncFromLocalStorage() {
      const enabledSources = App.AppState.sources.filter((s) => s.enabled);
      const cachedIds = new Set();
      const partialIds = new Set();
      const staleIds = new Set();
      const missingIds = new Set();

      if (!enabledSources.length) {
        this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 0 });
        return { hydrated: true, needsAsync: false, cachedIds, partialIds, staleIds, missingIds };
      }

      // Restaura snapshot de EPG salvo para preencher grade e cards imediatamente
      App.EPGLocalCache.restoreToEpgStore();

      const now = Date.now();
      let hydratedAny = false;

      for (let i = 0; i < enabledSources.length; i++) {
        const src = enabledSources[i];
        const hit = App.LocalCatalogCache.get(src);
        if (hit && Array.isArray(hit.items) && hit.items.length) {
          App.AppState.sourceCache.set(src.id, {
            items: hit.items,
            epgUrl: hit.epgUrl || '',
            xtreamConfig: hit.xtreamConfig || null
          });
          if (hit.savedAt && !src.lastUpdatedAt) {
            src.lastUpdatedAt = hit.savedAt;
          }
          cachedIds.add(src.id);
          hydratedAny = true;
          if (hit.partial) {
            partialIds.add(src.id);
          }
          if (!hit.savedAt || now - hit.savedAt > App.LocalCatalogCache.staleMs) {
            staleIds.add(src.id);
          }
        } else {
          missingIds.add(src.id);
        }
      }

      if (hydratedAny) {
        this.rebuildCombinedCatalog({ reloadEpg: false });
      }

      return {
        hydrated: hydratedAny,
        needsAsync: true,
        cachedIds,
        partialIds,
        staleIds,
        missingIds
      };
    },

    async loadActiveSources(syncInfo = null) {
      const enabledSources = App.AppState.sources.filter((s) => s.enabled);
      if (!enabledSources.length) {
        if (!syncInfo || !syncInfo.hydrated) {
          this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 0 });
        }
        return;
      }

      const cachedSourceIds = syncInfo ? new Set(syncInfo.cachedIds) : new Set();
      const staleOrMissing = [];
      let hydratedFromCache = Boolean(syncInfo && syncInfo.hydrated);
      let promotedFromDisk = false;
      const now = Date.now();

      // Fase 1: consulta IndexedDB apenas para fontes ausentes ou salvas como snapshot parcial no LocalStorage
      const needDiskCheck = enabledSources.filter((src) => {
        if (!syncInfo) return true;
        return syncInfo.missingIds.has(src.id) || syncInfo.partialIds.has(src.id);
      });

      const diskMap = new Map();
      if (needDiskCheck.length) {
        const diskHits = await App.promiseAllSettled(
          needDiskCheck.map((src) => App.CatalogDiskCache.get(src.id))
        );
        needDiskCheck.forEach((src, idx) => {
          const hit = diskHits[idx] && diskHits[idx].status === 'fulfilled' ? diskHits[idx].value : null;
          if (hit && Array.isArray(hit.items) && hit.items.length) {
            diskMap.set(src.id, hit);
          }
        });
      }

      enabledSources.forEach((src) => {
        const diskHit = diskMap.get(src.id);
        if (diskHit) {
          const currentMem = App.AppState.sourceCache.get(src.id);
          if (!currentMem || diskHit.items.length > currentMem.items.length) {
            const payload = {
              items: diskHit.items,
              epgUrl: diskHit.epgUrl || '',
              xtreamConfig: diskHit.xtreamConfig || null
            };
            App.AppState.sourceCache.set(src.id, payload);
            // Promove/atualiza snapshot compacto em LocalStorage para o próximo boot ser instantâneo
            App.LocalCatalogCache.set(src, payload);
            promotedFromDisk = true;
          }
          cachedSourceIds.add(src.id);
          hydratedFromCache = true;
          if (!diskHit.savedAt || now - diskHit.savedAt > App.CatalogDiskCache.staleMs) {
            staleOrMissing.push(src);
          }
        } else if (cachedSourceIds.has(src.id)) {
          if (syncInfo && syncInfo.staleIds.has(src.id)) {
            staleOrMissing.push(src);
          }
        } else {
          staleOrMissing.push(src);
        }
      });

      if (promotedFromDisk) {
        this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 1200, preserveEpgSnapshot: true });
      } else if (hydratedFromCache) {
        // Catálogo já renderizado no 1º frame: agenda atualização silenciosa de EPG sem apagar snapshot atual
        this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 1400, preserveEpgSnapshot: true });
      }

      if (!staleOrMissing.length) {
        return;
      }

      // Fase 2: atualização de rede (Stale-While-Revalidate em segundo plano se o cache já exibiu o catálogo)
      const refreshInBackground = async () => {
        const results = await App.promiseAllSettled(
          staleOrMissing.map((src) => this.fetchSourcePayload(src))
        );
        const failedHardNames = [];
        let updatedAny = false;

        results.forEach((res, idx) => {
          const src = staleOrMissing[idx];
          if (res.status === 'fulfilled') {
            updatedAny = true;
          } else if (!cachedSourceIds.has(src.id)) {
            src.enabled = false;
            failedHardNames.push(src.name);
          }
        });

        if (failedHardNames.length) {
          const stillHasEnabled = App.AppState.sources.some((s) => s.enabled);
          if (!stillHasEnabled && !App.AppState.demoEnabled) {
            App.AppState.demoEnabled = true;
          }
          this.saveToStorage();
          App.showToast(`Não foi possível carregar: ${failedHardNames.join(', ')}`);
        } else if (updatedAny) {
          this.saveToStorage();
        }

        if (updatedAny || !hydratedFromCache) {
          this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 1000, preserveEpgSnapshot: true });
        }
      };

      if (hydratedFromCache) {
        setTimeout(() => {
          refreshInBackground().catch(() => {});
        }, 600);
      } else {
        await refreshInBackground();
      }
    },

    clearAllCaches() {
      App.LocalCatalogCache.clearAll();
      App.MetadataCache.clear();
      App.EPGLocalCache.clear();
      App.CatalogDiskCache.clearAll().catch(() => {});
    },

    activateDefaultDemo() {
      App.AppState.demoEnabled = true;
      this.saveToStorage();
      this.rebuildCombinedCatalog();
    },

    async toggleSource(id) {
      if (id === 'default-demo') {
        App.AppState.demoEnabled = !App.AppState.demoEnabled;
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        const stateText = App.AppState.demoEnabled ? 'ativado' : 'desativado';
        this.setFeedback(`Catálogo Demonstração Padrão ${stateText}. Total ativo: ${App.AppState.items.length} itens.`, 'success');
        App.showToast(`Catálogo Padrão ${stateText}`);
        return;
      }

      const source = App.AppState.sources.find((s) => s.id === id);
      if (!source) return;

      const nextState = !source.enabled;
      if (nextState && !App.AppState.sourceCache.has(source.id)) {
        // Tenta restaurar do cache local antes de ir à rede
        const lsHit = App.LocalCatalogCache.get(source);
        if (lsHit && !lsHit.partial && lsHit.items.length) {
          App.AppState.sourceCache.set(source.id, {
            items: lsHit.items,
            epgUrl: lsHit.epgUrl || '',
            xtreamConfig: lsHit.xtreamConfig || null
          });
        } else {
          const diskHit = await App.CatalogDiskCache.get(source.id);
          if (diskHit && Array.isArray(diskHit.items) && diskHit.items.length) {
            App.AppState.sourceCache.set(source.id, {
              items: diskHit.items,
              epgUrl: diskHit.epgUrl || '',
              xtreamConfig: diskHit.xtreamConfig || null
            });
          } else {
            this.setFeedback(`Carregando "${source.name}"...`);
            try {
              await this.fetchSourcePayload(source);
            } catch (err) {
              source.enabled = false;
              this.saveToStorage();
              this.renderSavedList();
              this.setFeedback(this.formatLoadError(source.name, err), 'error');
              return;
            }
          }
        }
      }

      source.enabled = nextState;
      this.saveToStorage();
      await this.rebuildCombinedCatalog();

      const label = nextState ? 'ativada' : 'desativada';
      this.setFeedback(`Lista "${source.name}" ${label}. Total ativo: ${App.AppState.items.length} itens.`, 'success');
      App.showToast(`${source.name}: ${label}`);
    },

    async reloadSource(id) {
      const source = App.AppState.sources.find((s) => s.id === id);
      if (!source) return;
      this.setFeedback(`Atualizando "${source.name}"...`);
      try {
        await this.fetchSourcePayload(source);
        source.enabled = true;
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        const cached = App.AppState.sourceCache.get(source.id);
        const count = cached && cached.items ? cached.items.length : 0;
        this.setFeedback(`Lista "${source.name}" atualizada (${count} itens). Total ativo: ${App.AppState.items.length} itens.`, 'success');
        App.showToast(`Atualizada: ${source.name}`);
      } catch (err) {
        this.setFeedback(this.formatLoadError(source.name, err), 'error');
      }
    },

    async reloadAllSources() {
      const targets = App.AppState.sources.filter((s) => !s.ephemeral && s.enabled);
      const list = targets.length ? targets : App.AppState.sources.filter((s) => !s.ephemeral);
      if (!list.length) {
        await this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 0 });
        App.showToast('Catálogo atualizado.');
        return;
      }
      this.setFeedback(`Atualizando ${list.length} ${list.length === 1 ? 'lista' : 'listas'}...`);
      App.showToast('Atualizando listas...');
      const results = await App.promiseAllSettled(list.map((s) => this.fetchSourcePayload(s)));
      const failed = [];
      let okCount = 0;
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') okCount++;
        else failed.push(list[idx].name);
      });
      this.saveToStorage();
      await this.rebuildCombinedCatalog({ reloadEpg: true, epgDelayMs: 0 });
      if (failed.length) {
        const msg = `Atualizadas ${okCount}/${list.length}. Falha em: ${failed.join(', ')}.`;
        this.setFeedback(msg, 'error');
        App.showToast(msg);
      } else {
        const msg = `${okCount} ${okCount === 1 ? 'lista atualizada' : 'listas atualizadas'} (${App.AppState.items.length} itens).`;
        this.setFeedback(msg, 'success');
        App.showToast(msg);
      }
    },

    async toggleAllSources() {
      if (!App.AppState.sources.length) return;
      const allEnabled = App.AppState.sources.every((s) => s.enabled);
      const targetState = !allEnabled;

      if (targetState) {
        this.setFeedback('Ativando todas as listas salvas...');
        const uncached = App.AppState.sources.filter((s) => !App.AppState.sourceCache.has(s.id));
        const results = await App.promiseAllSettled(uncached.map((s) => this.fetchSourcePayload(s)));
        const failed = [];
        App.AppState.sources.forEach((s) => {
          const uIdx = uncached.indexOf(s);
          if (uIdx >= 0 && results[uIdx].status === 'rejected') {
            s.enabled = false;
            failed.push(s.name);
          } else {
            s.enabled = true;
          }
        });
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        if (failed.length) {
          this.setFeedback(`Listas ativadas, exceto: ${failed.join(', ')}.`, 'error');
        } else {
          this.setFeedback(`Todas as listas ativadas (${App.AppState.items.length} itens no total).`, 'success');
        }
      } else {
        App.AppState.sources.forEach((s) => {
          s.enabled = false;
        });
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        this.setFeedback('Todas as listas personalizadas foram desativadas.', 'success');
      }
    },

    async addAndActivateSource(source, persistInStorage = true) {
      this.setFeedback(`Carregando "${source.name}"...`);
      try {
        const newSource = {
          ...source,
          enabled: true,
          ephemeral: !persistInStorage
        };
        const payload = await this.fetchSourcePayload(newSource);
        if (newSource.ephemeral) {
          newSource.rawContent = '';
        }
        if (persistInStorage) {
          this.addOrUpdateSource(newSource);
        } else {
          App.AppState.sources.unshift(newSource);
          this.saveToStorage();
        }
        await this.rebuildCombinedCatalog();
        this.setFeedback(
          `Lista "${newSource.name}" adicionada e ativada (${payload.items.length} itens). Total ativo: ${App.AppState.items.length} itens.`,
          'success'
        );
        App.showToast(`Lista ativada: ${newSource.name}`);
        return newSource;
      } catch (err) {
        this.setFeedback(this.formatLoadError(source.name, err), 'error');
        throw err;
      }
    },

    addOrUpdateSource(source) {
      const idx = App.AppState.sources.findIndex((s) => s.id === source.id);
      if (idx >= 0) {
        App.AppState.sources[idx] = source;
      } else {
        App.AppState.sources.unshift(source);
      }
      this.saveToStorage();
      this.renderSavedList();
    },

    removeSource(id) {
      App.AppState.sources = App.AppState.sources.filter((s) => s.id !== id);
      App.AppState.sourceCache.delete(id);
      App.LocalCatalogCache.remove(id);
      App.CatalogDiskCache.remove(id).catch(() => {});
      this.saveToStorage();
      this.rebuildCombinedCatalog();
      this.setFeedback('Fonte removida.', 'success');
    },

    renderSavedList() {
      const container = $('saved-sources-list');
      if (!container) return;

      const activeEl = App.NavManager && App.NavManager.currentFocusEl;
      let restoreAction = null;
      if (activeEl && container.contains(activeEl)) {
        const id = activeEl.dataset.id || '';
        const cls = activeEl.classList.contains('js-source-reload')
          ? 'js-source-reload'
          : activeEl.classList.contains('js-source-delete')
            ? 'js-source-delete'
            : 'js-source-toggle';
        restoreAction = { id, cls };
      }

      const enabledUserCount = App.AppState.sources.filter((s) => s.enabled).length;
      const totalActive = enabledUserCount + (App.AppState.demoEnabled ? 1 : 0);
      const totalSaved = App.AppState.sources.length + 1;

      const summaryEl = $('sources-active-summary');
      if (summaryEl) {
        summaryEl.textContent = totalActive === 0
          ? 'Nenhuma lista ativa no momento'
          : `${totalActive} ${totalActive === 1 ? 'fonte ativa' : 'fontes ativas'} de ${totalSaved} · ${App.AppState.items.length} itens`;
      }

      const reloadAllBtn = $('btn-reload-all-sources');
      if (reloadAllBtn) {
        reloadAllBtn.hidden = App.AppState.sources.filter((s) => !s.ephemeral).length === 0;
      }

      const toggleAllBtn = $('btn-toggle-all-sources');
      if (toggleAllBtn) {
        toggleAllBtn.hidden = App.AppState.sources.length === 0;
        const allUserEnabled = App.AppState.sources.length > 0 && App.AppState.sources.every((s) => s.enabled);
        toggleAllBtn.textContent = allUserEnabled ? 'Desativar Todas' : 'Ativar Todas';
      }

      const userCardsHtml = App.AppState.sources.map((src) => {
        const isEnabled = Boolean(src.enabled);
        const cached = App.AppState.sourceCache.get(src.id);
        const countLabel = cached && cached.items ? ` · ${cached.items.length} itens` : '';
        const kindLabel = src.kind === 'xtream' ? 'Xtream Codes API' : src.kind === 'm3u-file' ? 'Arquivo Local M3U' : 'URL M3U / M3U8';
        const updatedLabel = src.lastUpdatedAt ? ` · Atualizada ${App.formatTimeHM(src.lastUpdatedAt)}` : '';
        const sessionLabel = src.ephemeral ? ' · Apenas sessão' : '';
        return `
          <div class="source-item ${isEnabled ? 'is-active' : 'is-disabled'}" data-source-id="${App.escapeHtml(src.id)}">
            <div class="source-item__top">
              <span class="source-item__name">${App.escapeHtml(src.name)}</span>
              <span class="source-item__status">${isEnabled ? 'Ativa' : 'Desativada'}</span>
            </div>
            <p class="source-item__meta">${App.escapeHtml(kindLabel)}${src.epgUrl ? ' · Com EPG XMLTV' : ''}${countLabel}${updatedLabel}${sessionLabel}</p>
            <div class="source-item__actions">
              <button type="button" class="btn btn--glass btn--sm focusable js-source-toggle ${isEnabled ? 'btn--toggle-on' : ''}" data-id="${App.escapeHtml(src.id)}" data-focus-zone="modal" aria-pressed="${isEnabled ? 'true' : 'false'}">
                ${isEnabled ? 'Desativar' : 'Ativar'}
              </button>
              ${src.ephemeral ? '' : `<button type="button" class="btn btn--glass btn--sm focusable js-source-reload" data-id="${App.escapeHtml(src.id)}" data-focus-zone="modal">Atualizar</button>`}
              <button type="button" class="btn btn--glass btn--sm focusable js-source-delete" data-id="${App.escapeHtml(src.id)}" data-focus-zone="modal">
                Remover
              </button>
            </div>
          </div>
        `;
      }).join('');

      const demoActive = Boolean(App.AppState.demoEnabled);
      const demoCardHtml = `
        <div class="source-item ${demoActive ? 'is-active' : 'is-disabled'}" data-source-id="default-demo">
          <div class="source-item__top">
            <span class="source-item__name">Catálogo Demonstração Padrão</span>
            <span class="source-item__status">${demoActive ? 'Ativa' : 'Desativada'}</span>
          </div>
          <p class="source-item__meta">Streams públicos HLS / MPEG-DASH / MP4 · EPG ativo</p>
          <div class="source-item__actions">
            <button type="button" class="btn btn--glass btn--sm focusable js-source-toggle ${demoActive ? 'btn--toggle-on' : ''}" data-id="default-demo" data-focus-zone="modal" aria-pressed="${demoActive ? 'true' : 'false'}">
              ${demoActive ? 'Desativar' : 'Ativar'}
            </button>
          </div>
        </div>
      `;

      container.innerHTML = userCardsHtml + demoCardHtml;

      if (restoreAction && !$('modal-sources').hidden) {
        const targetBtn = Array.from(container.querySelectorAll(`.${restoreAction.cls}`))
          .find((el) => el.dataset.id === restoreAction.id)
          || container.querySelector('.focusable');
        if (targetBtn) {
          App.NavManager.focusElement(targetBtn);
        }
      }
    }
  };

  Object.assign(App, {
    SourceManager
  });
})(window.LuminUs = window.LuminUs || {});
