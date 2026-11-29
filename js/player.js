/**
 * LuminUs TV — Player Universal de Vídeo (MediaPlayer)
 * Reprodução adaptativa (Nativo, HLS.js, dash.js, mpegts.js), OSD com auto-hide, faixas de áudio/legenda, proporção de tela, mini-guia de canais, zapping numérico e próximo episódio.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const MediaPlayer = {
    isOpen: false,
    currentItem: null,
    seriesContext: null, // { seriesItem, episodes, episodeIndex }
    watchedMarkedForCurrent: false,
    hlsInstance: null,
    dashInstance: null,
    mpegtsInstance: null,
    osdTimer: null,
    progressTimer: null,
    loadTimeout: null,
    reconnectTimer: null,
    stallTimer: null,
    streamSessionId: 0,
    lastProgressSavedAt: 0,
    resumeApplied: false,
    pendingResumeTime: 0,
    nextCountdownTimer: null,
    nextCountdownSec: 0,
    nextDismissedForCurrent: false,
    numBuffer: '',
    numTimer: null,
    channelDrawerScope: 'group',
    activeDrawer: null, // null | 'channels' | 'tracks'
    lastFocusBeforeDrawer: null,
    aspectModes: ['contain', 'cover', 'fill'],
    aspectLabels: { contain: 'Ajustar', cover: 'Preencher', fill: 'Esticar' },

    open(item, overrideUrl, seriesContext) {
      if (!item) return;
      const streamUrl = overrideUrl || item.url;
      if (!streamUrl) {
        App.showToast('Nenhuma URL de reprodução disponível para este título.');
        return;
      }

      if (this.isOpen) {
        this.saveCurrentProgress(true);
      } else {
        App.AppState.lastFocusBeforePlayer = App.NavManager.currentFocusEl;
      }

      this.cancelNextEpisodeCountdown(false);
      this.closeDrawers(false);
      this.clearNumericBuffer();
      this.destroyEngines();

      this.currentItem = item;
      this.seriesContext = seriesContext || null;
      this.watchedMarkedForCurrent = false;
      this.lastProgressSavedAt = 0;
      this.resumeApplied = false;
      this.nextDismissedForCurrent = false;
      this.isOpen = true;
      App.RecentStore.record(item, seriesContext);

      const savedResume = App.ProgressStore.getForPlayback(item, seriesContext);
      this.pendingResumeTime = savedResume ? Math.max(0, savedResume.currentTime - 2) : 0;

      const overlay = $('player-overlay');
      const video = $('video-element');
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;

      $('player-title').textContent = item.title;
      $('player-meta').textContent = `${item.group} · ${item.resolution || 'HD'}`;

      const isLive = item.type === 'live';
      $('player-live-indicator').hidden = !isLive;
      $('player-epg-panel').hidden = !isLive;
      $('player-vod-bar').hidden = isLive;
      $('player-rw-btn').hidden = isLive;
      $('player-ff-btn').hidden = isLive;
      $('player-ch-prev').hidden = !isLive;
      $('player-ch-next').hidden = !isLive;
      const channelsBtn = $('player-channels-btn');
      if (channelsBtn) channelsBtn.hidden = !isLive;

      this.applyVideoFit(App.SettingsStore.get('videoFit') || 'contain', false);
      this.renderEpisodesStrip();
      this.syncFavButton();

      overlay.hidden = false;
      buffering.hidden = false;
      statusText.textContent = isLive ? 'Conectando ao canal...' : 'Carregando vídeo...';

      this.updateLiveEpgOsd();
      this.loadStream(video, App.getPlayableStreamUrl(streamUrl), streamUrl);
      this.showOsd();

      clearInterval(this.progressTimer);
      this.progressTimer = setInterval(() => {
        if (this.currentItem && this.currentItem.type === 'live') {
          this.updateLiveEpgOsd();
        } else {
          this.updateVodProgress();
        }
      }, 1000);

      // Foca botão Play/Pause ao abrir
      App.NavManager.focusElement($('player-playpause-btn'));
    },

    renderEpisodesStrip() {
      const strip = $('player-episodes-strip');
      const track = $('player-episodes-track');
      const labelEl = $('player-episodes-label');
      if (!strip || !track) return;

      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes) || ctx.episodes.length <= 1) {
        strip.hidden = true;
        track.innerHTML = '';
        return;
      }

      const curEp = ctx.episodes[ctx.episodeIndex];
      const seasonLabel = curEp && curEp.season ? `Temporada ${curEp.season}` : 'Episódios';
      if (labelEl) {
        labelEl.textContent = `${seasonLabel} · ${ctx.episodes.length} episódios`;
      }

      track.innerHTML = '';
      const frag = document.createDocumentFragment();
      let currentBtn = null;

      ctx.episodes.forEach((ep, idx) => {
        const isCurrent = idx === ctx.episodeIndex;
        const isWatched = App.WatchedStore.isWatched(ctx.seriesItem, ep);
        const epProg = !isWatched ? App.ProgressStore.getEpisodeProgress(ctx.seriesItem, ep) : null;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `player-ep-card focusable${isCurrent ? ' is-current' : ''}${isWatched ? ' is-watched' : ''}`;
        btn.dataset.focusZone = 'player';
        btn.dataset.epIndex = String(idx);

        const thumbSrc = ep.thumb || (ctx.seriesItem && (ctx.seriesItem.backdrop || ctx.seriesItem.logo)) || '';
        const epCode = `T${App.escapeHtml(ep.season || '1')} · E${String(ep.episodeNum || idx + 1).padStart(2, '0')}`;

        btn.innerHTML = `
          <div class="player-ep-card__thumb-wrap">
            ${thumbSrc ? `<img class="player-ep-card__img" src="${App.escapeHtml(thumbSrc)}" alt="${App.escapeHtml(ep.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <div class="player-ep-card__fallback" ${thumbSrc ? 'hidden' : ''}>${epCode}</div>
            ${isCurrent ? '<span class="player-ep-card__tag">Assistindo</span>' : ''}
            ${isWatched ? '<span class="watched-badge">✓ Assistido</span>' : ''}
            ${epProg ? `<div class="ep-progress-bar"><div class="ep-progress-fill" style="width: ${epProg.pct}%"></div></div>` : ''}
          </div>
          <div class="player-ep-card__body">
            <span class="player-ep-card__num">${epCode}</span>
            <span class="player-ep-card__title">${App.escapeHtml(ep.title)}</span>
          </div>
        `;

        const imgEl = btn.querySelector('.player-ep-card__img');
        const fallbackEl = btn.querySelector('.player-ep-card__fallback');
        if (imgEl && fallbackEl) {
          imgEl.addEventListener('error', () => {
            imgEl.hidden = true;
            fallbackEl.hidden = false;
          });
        }

        btn.addEventListener('click', () => {
          this.switchEpisode(idx);
        });

        if (isCurrent) currentBtn = btn;
        frag.appendChild(btn);
      });

      track.appendChild(frag);
      strip.hidden = false;

      // Centraliza a faixa no episódio atual para exibir anteriores e próximos logo acima
      if (currentBtn) {
        setTimeout(() => {
          try {
            currentBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
          } catch (e) {}
        }, 0);
      }
    },

    switchEpisode(epIdx) {
      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes) || !ctx.episodes[epIdx]) return;
      const ep = ctx.episodes[epIdx];
      if (!ep.url) {
        App.showToast('URL deste episódio indisponível.');
        return;
      }
      const nextCtx = {
        seriesItem: ctx.seriesItem,
        episodes: ctx.episodes,
        episodeIndex: epIdx
      };
      App.showToast(`Reproduzindo: ${ep.title}`);
      this.open(
        {
          ...ctx.seriesItem,
          title: `${ctx.seriesItem.title} — ${ep.title}`
        },
        ep.url,
        nextCtx
      );
    },

    markCurrentEpisodeWatched() {
      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes)) return;
      const ep = ctx.episodes[ctx.episodeIndex];
      if (!ep) return;
      this.watchedMarkedForCurrent = true;
      const changed = App.WatchedStore.markWatched(ctx.seriesItem, ep);
      if (changed) {
        const card = document.querySelector(`#player-episodes-track .player-ep-card[data-ep-index="${ctx.episodeIndex}"]`);
        if (card) {
          card.classList.add('is-watched');
          const thumbWrap = card.querySelector('.player-ep-card__thumb-wrap');
          if (thumbWrap && !thumbWrap.querySelector('.watched-badge')) {
            const badge = document.createElement('span');
            badge.className = 'watched-badge';
            badge.textContent = '✓ Assistido';
            thumbWrap.appendChild(badge);
          }
        }
      }
    },

    showErrorState(message) {
      clearTimeout(this.loadTimeout);
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = true;
      buffering.hidden = false;
      statusText.textContent = message;
    },

    hideBuffering() {
      clearTimeout(this.loadTimeout);
      const buffering = $('player-buffering');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;
      buffering.hidden = true;
    },

    attemptPlay(video) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            video.muted = true;
            $('player-mute-label').textContent = 'Sem Áudio (Clique para ativar)';
            video.play().catch(() => {
              this.hideBuffering();
              this.syncPlayPauseIcons();
            });
          }
        });
      }
    },

    async loadStream(video, url, rawOriginalUrl = url, opts = {}) {
      const {
        retriedViaProxy = false,
        forceHls = false,
        triedHlsFallback = false,
        triedMp4Fallback = false,
        reconnectAttempt = 0
      } = typeof opts === 'boolean' ? { retriedViaProxy: opts } : opts;

      const sessionId = ++this.streamSessionId;
      const isStale = () => !this.isOpen || this.streamSessionId !== sessionId;

      const lower = rawOriginalUrl.toLowerCase();
      const isLive = Boolean(this.currentItem && this.currentItem.type === 'live');
      const mediaNoun = isLive ? 'canal' : (this.seriesContext ? 'episódio' : 'filme');
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;

      if (!App.isTizenDeviceEnv() && /^(rtmp|rtsp|udp|mms):\/\//i.test(rawOriginalUrl)) {
        this.destroyEngines();
        this.showErrorState('Protocolo RTMP/RTSP/UDP não é reproduzível no navegador (suportado diretamente na Smart TV Samsung).');
        return;
      }

      const MAX_RECONNECT_ATTEMPTS = isLive ? 4 : 2;
      const RECONNECT_DELAYS = [1200, 2500, 3500, 5000];
      let hasStartedPlayback = false;
      let activeReconnectAttempt = reconnectAttempt;
      let healthySecondsSince = 0;
      let lastKnownTime = 0;

      const clearStallTimer = () => {
        clearTimeout(this.stallTimer);
        this.stallTimer = null;
      };

      const scheduleFreshReconnect = (reasonText, nextAttempt) => {
        if (isStale()) return false;
        if (nextAttempt > MAX_RECONNECT_ATTEMPTS) return false;
        const delayMs = RECONNECT_DELAYS[Math.min(nextAttempt - 1, RECONNECT_DELAYS.length - 1)];
        clearTimeout(this.loadTimeout);
        clearStallTimer();
        clearTimeout(this.reconnectTimer);
        if (spinner) spinner.hidden = false;
        buffering.hidden = false;
        statusText.textContent = `${reasonText} (${nextAttempt}/${MAX_RECONNECT_ATTEMPTS})...`;

        this.reconnectTimer = setTimeout(() => {
          if (isStale()) return;
          this.destroyEngines();
          this.loadStream(video, App.getPlayableStreamUrl(rawOriginalUrl), rawOriginalUrl, {
            retriedViaProxy,
            forceHls,
            triedHlsFallback,
            triedMp4Fallback,
            reconnectAttempt: nextAttempt
          });
        }, delayMs);
        return true;
      };

      const timeoutMs = isLive ? 22000 : 38000;
      clearTimeout(this.loadTimeout);
      this.loadTimeout = setTimeout(() => {
        if (isStale() || buffering.hidden) return;
        if (video.readyState >= 2 || (video.currentTime && video.currentTime > 0)) {
          this.hideBuffering();
          this.syncPlayPauseIcons();
          return;
        }
        if (isLive && activeReconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
          scheduleFreshReconnect('Reconectando ao canal', activeReconnectAttempt + 1);
          return;
        }
        this.destroyEngines();
        this.showErrorState(
          App.isBrowserPreviewEnv()
            ? `Tempo esgotado ao conectar ao ${mediaNoun}. O servidor pode estar lento ou bloqueando conexões em nuvem.`
            : `Tempo esgotado ao carregar o ${mediaNoun}. Verifique a rede ou tente outro título.`
        );
      }, timeoutMs);

      const onPlaybackReady = () => {
        if (isStale()) return;
        hasStartedPlayback = true;
        clearStallTimer();
        this.hideBuffering();
        this.syncPlayPauseIcons();
      };

      const tryApplyResume = () => {
        if (isStale() || isLive || this.resumeApplied || this.pendingResumeTime < 10) return;
        const dur = Number.isFinite(video.duration) && video.duration > 30 ? video.duration : 0;
        if (dur > 0 && this.pendingResumeTime < dur - 12) {
          this.resumeApplied = true;
          const targetSec = this.pendingResumeTime;
          this.pendingResumeTime = 0;
          try {
            video.currentTime = targetSec;
            App.showToast(`Retomando de ${App.formatDurationSeconds(targetSec)}`);
          } catch (e) {}
        }
      };

      video.preload = 'auto';
      video.onplaying = () => {
        tryApplyResume();
        onPlaybackReady();
      };
      video.onloadedmetadata = () => {
        if (!isLive) {
          tryApplyResume();
          this.updateVodProgress();
        }
        if (this.activeDrawer === 'tracks') {
          this.renderTracksDrawer();
        }
      };
      video.onloadeddata = () => {
        tryApplyResume();
        if (video.readyState >= 2 && !video.paused) {
          onPlaybackReady();
        }
      };
      video.oncanplay = () => {
        tryApplyResume();
        if (!video.paused) {
          onPlaybackReady();
        } else {
          this.attemptPlay(video);
        }
      };
      video.oncanplaythrough = () => {
        if (!video.paused) {
          onPlaybackReady();
        }
      };
      video.ontimeupdate = () => {
        if (isStale()) return;
        const cur = video.currentTime || 0;
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        if (cur > lastKnownTime + 0.15) {
          lastKnownTime = cur;
          clearStallTimer();
          if (activeReconnectAttempt > 0) {
            if (!healthySecondsSince) {
              healthySecondsSince = Date.now();
            } else if (Date.now() - healthySecondsSince >= 6000) {
              activeReconnectAttempt = 0;
              healthySecondsSince = 0;
            }
          }
        }
        if (!buffering.hidden && (cur > 0.05 || (video.readyState >= 2 && !video.paused))) {
          onPlaybackReady();
        }
        if (!isLive && dur > 30 && cur >= 8) {
          this.saveCurrentProgress(false);
        }
        if (this.seriesContext && !this.watchedMarkedForCurrent && cur > 0) {
          if (cur >= 15 || (dur > 0 && cur / dur >= 0.7)) {
            this.markCurrentEpisodeWatched();
          }
        }
        // Aviso automático de próximo episódio nos últimos 12s
        if (
          this.seriesContext &&
          App.SettingsStore.get('autoNextEpisode') &&
          !this.nextDismissedForCurrent &&
          !this.nextCountdownTimer &&
          dur > 90 &&
          (dur - cur) <= 12 &&
          (dur - cur) > 1 &&
          this.seriesContext.episodeIndex + 1 < this.seriesContext.episodes.length
        ) {
          this.startNextEpisodeCountdown(Math.max(5, Math.ceil(dur - cur)));
        }
      };
      video.onended = () => {
        if (!isLive) {
          App.ProgressStore.clearPlayback(this.currentItem, this.seriesContext);
        }
        if (this.seriesContext) {
          this.markCurrentEpisodeWatched();
          const nextIdx = this.seriesContext.episodeIndex + 1;
          if (nextIdx < this.seriesContext.episodes.length) {
            if (App.SettingsStore.get('autoNextEpisode') && !this.nextDismissedForCurrent) {
              this.startNextEpisodeCountdown(6);
            } else {
              this.showOsd();
              App.showToast('Episódio concluído! Selecione o próximo acima.');
            }
          }
        }
      };
      video.onwaiting = () => {
        if (isStale()) return;
        if (spinner) spinner.hidden = false;
        buffering.hidden = false;
        statusText.textContent = 'Carregando buffer...';
        if (isLive && hasStartedPlayback && !this.stallTimer) {
          const stalledAtTime = video.currentTime || 0;
          this.stallTimer = setTimeout(() => {
            this.stallTimer = null;
            if (isStale() || video.paused) return;
            if ((video.currentTime || 0) > stalledAtTime + 0.2) return;
            if (this.hlsInstance) {
              statusText.textContent = 'Restabelecendo sinal...';
              try {
                this.hlsInstance.startLoad();
                return;
              } catch (e) {}
            }
            scheduleFreshReconnect('Restabelecendo sinal', activeReconnectAttempt + 1);
          }, 14000);
        }
      };

      const tryProxyOrFallback = (fallbackMessage) => {
        if (isStale()) return false;
        if (!retriedViaProxy && App.isBrowserPreviewEnv() && !url.startsWith('/api/stream')) {
          this.destroyEngines();
          this.loadStream(video, `/api/stream?url=${encodeURIComponent(rawOriginalUrl)}`, rawOriginalUrl, {
            retriedViaProxy: true,
            forceHls,
            triedHlsFallback,
            triedMp4Fallback,
            reconnectAttempt: activeReconnectAttempt
          });
          return true;
        }
        if (!isLive && !triedMp4Fallback && /\.(mkv|avi|mov)(\?|$)/i.test(rawOriginalUrl)) {
          const mp4Url = rawOriginalUrl.replace(/\.(mkv|avi|mov)(\?|$)/i, '.mp4$2');
          this.destroyEngines();
          this.loadStream(video, App.getPlayableStreamUrl(mp4Url), mp4Url, {
            retriedViaProxy: mp4Url.startsWith('/api/stream'),
            forceHls: false,
            triedHlsFallback,
            triedMp4Fallback: true
          });
          return true;
        }
        if (!triedHlsFallback) {
          if (/\.ts(\?|$)/i.test(rawOriginalUrl) || /[?&]output=(ts|mpegts)\b/i.test(rawOriginalUrl)) {
            const m3u8Url = rawOriginalUrl
              .replace(/\.ts(\?|$)/i, '.m3u8$1')
              .replace(/([?&]output=)(ts|mpegts)\b/i, '$1m3u8');
            this.destroyEngines();
            this.loadStream(video, App.getPlayableStreamUrl(m3u8Url), m3u8Url, {
              retriedViaProxy: m3u8Url.startsWith('/api/stream'),
              forceHls: true,
              triedHlsFallback: true,
              triedMp4Fallback
            });
            return true;
          }
          if (!forceHls && isLive) {
            this.destroyEngines();
            this.loadStream(video, App.getPlayableStreamUrl(rawOriginalUrl), rawOriginalUrl, {
              retriedViaProxy,
              forceHls: true,
              triedHlsFallback: true,
              triedMp4Fallback
            });
            return true;
          }
        }
        if (isLive && activeReconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
          return scheduleFreshReconnect('Reconectando ao canal', activeReconnectAttempt + 1);
        }
        this.destroyEngines();
        this.showErrorState(fallbackMessage);
        return false;
      };

      video.onerror = () => {
        if (isStale()) return;
        const errCode = video.error ? video.error.code : 0;
        if (isLive && (hasStartedPlayback || errCode === 2) && activeReconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
          if (scheduleFreshReconnect('Reconectando ao canal', activeReconnectAttempt + 1)) return;
        }
        let msg = `Não foi possível reproduzir este ${mediaNoun} (formato não suportado ou servidor indisponível).`;
        if (errCode === 2) {
          msg = `Erro de rede ao conectar ao ${mediaNoun}. Verifique sua conexão.`;
        } else if (errCode === 3 || errCode === 4) {
          msg = `Formato de vídeo/áudio deste ${mediaNoun} não suportado pelo reprodutor HTML5 da TV.`;
        }
        tryProxyOrFallback(msg);
      };

      const isHlsHint = forceHls || lower.includes('.m3u8') || /[?&]output=(m3u8|hls)\b/i.test(lower);
      const isDashHint = lower.includes('.mpd');
      const isExplicitVod = /\.(mp4|mkv|webm|mov|avi|m4v)(\?|$)/i.test(lower);
      const isTsOrUnknownLive = !isHlsHint && !isDashHint && !isExplicitVod && (
        /\.ts(\?|$)/i.test(lower) ||
        /[?&]output=(ts|mpegts)\b/i.test(lower) ||
        isLive
      );

      if (isHlsHint) {
        if (!window.Hls) {
          await App.StreamEngineLoader.ensure('hls', 9000);
          if (isStale()) return;
        }
        if (window.Hls && window.Hls.isSupported()) {
          let softNetworkRetries = 0;
          let mediaRecoveryCount = 0;
          let healthyFragStreak = 0;

          this.hlsInstance = new window.Hls({
            enableWorker: !App.isTizenDeviceEnv(),
            lowLatencyMode: false,
            backBufferLength: 20,
            maxBufferLength: 24,
            maxMaxBufferLength: 45,
            manifestLoadingTimeOut: 15000,
            manifestLoadingMaxRetry: 4,
            manifestLoadingRetryDelay: 1200,
            manifestLoadingMaxRetryTimeout: 12000,
            levelLoadingTimeOut: 15000,
            levelLoadingMaxRetry: 4,
            levelLoadingRetryDelay: 1200,
            levelLoadingMaxRetryTimeout: 12000,
            fragLoadingTimeOut: 18000,
            fragLoadingMaxRetry: 5,
            fragLoadingRetryDelay: 1200,
            fragLoadingMaxRetryTimeout: 12000
          });
          this.hlsInstance.loadSource(url);
          this.hlsInstance.attachMedia(video);
          this.hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
            if (!isStale()) {
              this.attemptPlay(video);
              if (this.activeDrawer === 'tracks') this.renderTracksDrawer();
            }
          });
          if (window.Hls.Events.AUDIO_TRACKS_UPDATED) {
            this.hlsInstance.on(window.Hls.Events.AUDIO_TRACKS_UPDATED, () => {
              if (!isStale() && this.activeDrawer === 'tracks') this.renderTracksDrawer();
            });
          }
          if (window.Hls.Events.SUBTITLE_TRACKS_UPDATED) {
            this.hlsInstance.on(window.Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
              if (!isStale() && this.activeDrawer === 'tracks') this.renderTracksDrawer();
            });
          }
          this.hlsInstance.on(window.Hls.Events.FRAG_BUFFERED, () => {
            if (isStale()) return;
            healthyFragStreak++;
            if (healthyFragStreak >= 2) {
              softNetworkRetries = 0;
              mediaRecoveryCount = 0;
              activeReconnectAttempt = 0;
            }
            if (!video.paused && video.readyState >= 2) {
              onPlaybackReady();
            }
          });
          this.hlsInstance.on(window.Hls.Events.ERROR, (_event, data) => {
            if (isStale() || !data || !data.fatal) return;
            healthyFragStreak = 0;

            if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
              if (!retriedViaProxy && App.isBrowserPreviewEnv() && !url.startsWith('/api/stream')) {
                this.destroyEngines();
                this.loadStream(video, `/api/stream?url=${encodeURIComponent(rawOriginalUrl)}`, rawOriginalUrl, {
                  retriedViaProxy: true,
                  forceHls: true,
                  triedHlsFallback,
                  triedMp4Fallback,
                  reconnectAttempt: activeReconnectAttempt
                });
                return;
              }

              // Tentativas 1 e 2: retomada rápida com pequeno intervalo sem destruir o player
              if (softNetworkRetries < 2) {
                softNetworkRetries++;
                const step = Math.min(MAX_RECONNECT_ATTEMPTS, activeReconnectAttempt + softNetworkRetries);
                const retryWait = softNetworkRetries === 1 ? 1200 : 2400;
                if (spinner) spinner.hidden = false;
                buffering.hidden = false;
                statusText.textContent = `Reconectando ao ${mediaNoun} (${step}/${MAX_RECONNECT_ATTEMPTS})...`;
                clearTimeout(this.reconnectTimer);
                this.reconnectTimer = setTimeout(() => {
                  if (isStale() || !this.hlsInstance) return;
                  try {
                    this.hlsInstance.startLoad();
                  } catch (e) {
                    scheduleFreshReconnect(`Reconectando ao ${mediaNoun}`, activeReconnectAttempt + 1);
                  }
                }, retryWait);
                return;
              }

              // Tentativas 3 e 4: recarrega a URL original do stream do zero (renova token/redirecionamento)
              const nextFullAttempt = activeReconnectAttempt + 1;
              if (scheduleFreshReconnect(`Reconectando ao ${mediaNoun}`, nextFullAttempt)) {
                return;
              }

              this.destroyEngines();
              this.showErrorState(`Servidor indisponível ao carregar este ${mediaNoun}.`);
            } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCount < 3) {
              mediaRecoveryCount++;
              if (mediaRecoveryCount === 2 && typeof this.hlsInstance.swapAudioCodec === 'function') {
                try { this.hlsInstance.swapAudioCodec(); } catch (e) {}
              }
              this.hlsInstance.recoverMediaError();
            } else {
              const nextFullAttempt = activeReconnectAttempt + 1;
              if (isLive && scheduleFreshReconnect(`Restabelecendo ${mediaNoun}`, nextFullAttempt)) {
                return;
              }
              this.destroyEngines();
              this.showErrorState('Erro ao decodificar o stream HLS.');
            }
          });
          return;
        }
        // Fallback nativo (Tizen WebKit / Safari)
        video.src = url;
        video.load();
        this.attemptPlay(video);
        return;
      }

      if (isDashHint) {
        if (!window.dashjs) {
          await App.StreamEngineLoader.ensure('dash', 10000);
          if (isStale()) return;
        }
        if (window.dashjs) {
          this.dashInstance = window.dashjs.MediaPlayer().create();
          this.dashInstance.on(window.dashjs.MediaPlayer.events.ERROR, () => {
            tryProxyOrFallback('Não foi possível carregar o stream MPEG-DASH.');
          });
          this.dashInstance.on(window.dashjs.MediaPlayer.events.CAN_PLAY, () => {
            this.attemptPlay(video);
          });
          this.dashInstance.initialize(video, url, true);
          return;
        }
        this.showErrorState('Motor MPEG-DASH indisponível offline.');
        return;
      }

      // Streams MPEG-TS (.ts) ou canais ao vivo sem extensão explícita
      if (isTsOrUnknownLive) {
        if (!window.mpegts) {
          await App.StreamEngineLoader.ensure('mpegts', 9000);
          if (isStale()) return;
        }
        if (window.mpegts && window.mpegts.isSupported()) {
          const absoluteStreamUrl = url.startsWith('/') ? new URL(url, location.origin).toString() : url;
          this.mpegtsInstance = window.mpegts.createPlayer(
            {
              type: 'mpegts',
              isLive: true,
              url: absoluteStreamUrl
            },
            {
              enableWorker: false,
              liveBufferLatencyChasing: false,
              autoCleanupSourceBuffer: true
            }
          );
          this.mpegtsInstance.on(window.mpegts.Events.ERROR, () => {
            if (isStale()) return;
            if (hasStartedPlayback && scheduleFreshReconnect('Reconectando ao canal', activeReconnectAttempt + 1)) {
              return;
            }
            tryProxyOrFallback('Canal indisponível ou formato incompatível no reprodutor.');
          });
          this.mpegtsInstance.attachMediaElement(video);
          this.mpegtsInstance.load();
          this.attemptPlay(video);
          return;
        }
      }

      // MP4, WebM, MKV, ou reprodução direta na Smart TV Tizen
      video.src = url;
      video.load();
      this.attemptPlay(video);
    },

    updateLiveEpgOsd() {
      if (!this.currentItem || this.currentItem.type !== 'live') return;
      const { now, next, progress } = App.EPGStore.getNowAndNext(this.currentItem);

      $('player-epg-now-title').textContent = now ? now.title : 'Programação Ao Vivo';
      const nowDescEl = $('player-epg-now-desc');
      if (nowDescEl) {
        const nowDesc = now && now.desc ? String(now.desc).trim() : '';
        nowDescEl.textContent = nowDesc;
        nowDescEl.hidden = !nowDesc;
      }
      $('player-epg-now-time').textContent = now ? `${App.formatTimeHM(now.start)} — ${App.formatTimeHM(now.stop)}` : 'Transmissão contínua';
      $('player-epg-now-pct').textContent = `${progress}%`;
      $('player-epg-progress').style.width = `${progress}%`;

      $('player-epg-next-title').textContent = next ? next.title : 'Sem informação seguinte';
      const nextDescEl = $('player-epg-next-desc');
      if (nextDescEl) {
        const nextDesc = next && next.desc ? String(next.desc).trim() : '';
        nextDescEl.textContent = nextDesc;
        nextDescEl.hidden = !nextDesc;
      }
      $('player-epg-next-time').textContent = next ? `${App.formatTimeHM(next.start)} — ${App.formatTimeHM(next.stop)}` : '--:--';
    },

    updateVodProgress() {
      const video = $('video-element');
      const cur = video.currentTime || 0;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      $('player-current-time').textContent = App.formatDurationSeconds(cur);
      $('player-duration').textContent = App.formatDurationSeconds(dur);
      const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
      $('player-seekbar-fill').style.width = `${pct}%`;
    },

    togglePlayPause() {
      const video = $('video-element');
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
        this.saveCurrentProgress(true);
      }
      this.syncPlayPauseIcons();
      this.showOsd();
    },

    syncPlayPauseIcons() {
      const video = $('video-element');
      const paused = video.paused;
      $('player-icon-pause').hidden = paused;
      $('player-icon-play').hidden = !paused;
      $('player-playpause-label').textContent = paused ? 'Reproduzir' : 'Pausar';
    },

    seekBy(deltaSeconds) {
      const video = $('video-element');
      if (!this.currentItem || this.currentItem.type === 'live') return;
      const target = Math.max(0, Math.min(video.duration || Infinity, (video.currentTime || 0) + deltaSeconds));
      video.currentTime = target;
      this.updateVodProgress();
      this.saveCurrentProgress(true);
      this.showOsd();
    },

    toggleMute() {
      const video = $('video-element');
      video.muted = !video.muted;
      $('player-mute-label').textContent = video.muted ? 'Sem Áudio' : 'Áudio Ativo';
      this.showOsd();
    },

    saveCurrentProgress(force = false) {
      if (!this.isOpen || !this.currentItem || this.currentItem.type === 'live') return;
      const now = Date.now();
      if (!force && now - this.lastProgressSavedAt < 5000) return;
      const video = $('video-element');
      if (!video) return;
      const cur = video.currentTime || 0;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      if (dur > 30 && cur >= 8) {
        this.lastProgressSavedAt = now;
        App.ProgressStore.record(this.currentItem, this.seriesContext, cur, dur);
      }
    },

    applyVideoFit(mode, notify = true) {
      const valid = this.aspectModes.indexOf(mode) !== -1 ? mode : 'contain';
      const video = $('video-element');
      if (video) {
        video.classList.remove('player-video--contain', 'player-video--cover', 'player-video--fill');
        video.classList.add(`player-video--${valid}`);
      }
      const labelEl = $('player-aspect-label');
      if (labelEl) {
        labelEl.textContent = `Tela: ${this.aspectLabels[valid]}`;
      }
      App.SettingsStore.set('videoFit', valid);
      if (notify) {
        App.showToast(`Proporção da tela: ${this.aspectLabels[valid]}`);
      }
    },

    cycleVideoFit() {
      const cur = App.SettingsStore.get('videoFit') || 'contain';
      const idx = this.aspectModes.indexOf(cur);
      const next = this.aspectModes[(idx + 1) % this.aspectModes.length];
      this.applyVideoFit(next, true);
      this.showOsd();
    },

    startNextEpisodeCountdown(seconds) {
      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes)) return;
      const nextIdx = ctx.episodeIndex + 1;
      const nextEp = ctx.episodes[nextIdx];
      if (!nextEp) return;

      clearInterval(this.nextCountdownTimer);
      this.nextCountdownSec = Math.max(3, seconds || 10);

      const overlay = $('player-next-overlay');
      const titleEl = $('player-next-title');
      const labelEl = $('player-next-play-label');
      if (!overlay) return;

      const epCode = `T${nextEp.season || '1'} · E${String(nextEp.episodeNum || nextIdx + 1).padStart(2, '0')}`;
      if (titleEl) titleEl.textContent = `${epCode} — ${nextEp.title}`;

      const updateLabel = () => {
        if (labelEl) labelEl.textContent = `Assistir Agora (${this.nextCountdownSec}s)`;
      };
      updateLabel();
      overlay.hidden = false;

      if (!this.activeDrawer && !this.isOsdVisible()) {
        App.NavManager.focusElement($('player-next-play-btn'));
      }

      this.nextCountdownTimer = setInterval(() => {
        if (!this.isOpen) {
          this.cancelNextEpisodeCountdown(false);
          return;
        }
        const video = $('video-element');
        if (video && video.paused && !video.ended) return;
        this.nextCountdownSec--;
        if (this.nextCountdownSec <= 0) {
          this.playNextEpisodeNow();
        } else {
          updateLabel();
        }
      }, 1000);
    },

    cancelNextEpisodeCountdown(dismiss = true) {
      clearInterval(this.nextCountdownTimer);
      this.nextCountdownTimer = null;
      if (dismiss) this.nextDismissedForCurrent = true;
      const overlay = $('player-next-overlay');
      if (overlay) overlay.hidden = true;
      if (dismiss && this.isOpen && !this.activeDrawer) {
        App.NavManager.focusElement($('player-playpause-btn'));
      }
    },

    playNextEpisodeNow() {
      const ctx = this.seriesContext;
      this.cancelNextEpisodeCountdown(false);
      if (!ctx || !Array.isArray(ctx.episodes)) return;
      const nextIdx = ctx.episodeIndex + 1;
      if (nextIdx < ctx.episodes.length) {
        this.switchEpisode(nextIdx);
      }
    },

    getVisibleLiveChannels() {
      return App.AppState.items.filter(
        (i) => i.type === 'live' && !App.CategoryPrefsStore.isHidden(i.group) && !App.ParentalStore.isItemLocked(i)
      );
    },

    openChannelsDrawer() {
      if (!this.isOpen || !this.currentItem || this.currentItem.type !== 'live') return;
      if (this.activeDrawer === 'channels') {
        this.closeDrawers(true);
        return;
      }
      this.closeDrawers(false);
      this.lastFocusBeforeDrawer = App.NavManager.currentFocusEl || $('player-channels-btn');
      this.activeDrawer = 'channels';
      this.channelDrawerScope = 'group';
      $('player-channels-drawer').hidden = false;
      clearTimeout(this.osdTimer);
      this.renderChannelsDrawer();
    },

    toggleChannelsDrawerScope() {
      this.channelDrawerScope = this.channelDrawerScope === 'group' ? 'all' : 'group';
      this.renderChannelsDrawer();
      App.NavManager.focusElement($('btn-player-ch-scope'));
    },

    renderChannelsDrawer() {
      const listEl = $('player-channels-list');
      const titleEl = $('player-channels-title');
      const subEl = $('player-channels-sub');
      const scopeBtn = $('btn-player-ch-scope');
      if (!listEl || !this.currentItem) return;

      const allLive = this.getVisibleLiveChannels();
      const groupName = this.currentItem.group || 'Ao Vivo';
      const channels = this.channelDrawerScope === 'group'
        ? allLive.filter((ch) => ch.group === groupName)
        : allLive;

      if (titleEl) titleEl.textContent = this.channelDrawerScope === 'group' ? groupName : 'Todos os Canais';
      if (subEl) subEl.textContent = `${channels.length} ${channels.length === 1 ? 'canal' : 'canais'}`;
      if (scopeBtn) scopeBtn.textContent = this.channelDrawerScope === 'group' ? 'Ver Todos' : 'Grupo Atual';

      listEl.innerHTML = '';
      const frag = document.createDocumentFragment();
      let currentFocusTarget = null;
      const limit = Math.min(channels.length, 160);

      for (let i = 0; i < limit; i++) {
        const ch = channels[i];
        const isCurrent = ch.id === this.currentItem.id;
        const epg = App.EPGStore.getNowAndNext(ch);
        const chNum = ch.number || (allLive.indexOf(ch) + 1);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `player-ch-item focusable${isCurrent ? ' is-current' : ''}`;
        btn.dataset.focusZone = 'player-drawer';
        btn.innerHTML = `
          <span class="player-ch-item__num">${String(chNum).padStart(2, '0')}</span>
          <div class="player-ch-item__info">
            <span class="player-ch-item__name">${App.escapeHtml(ch.title)}</span>
            <span class="player-ch-item__epg">${App.escapeHtml(epg.now ? epg.now.title : ch.group)}</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.closeDrawers(false);
          if (ch.id !== this.currentItem.id) {
            App.showToast(`Sintonizando: ${ch.title}`);
            this.open(ch);
          } else {
            this.showOsd();
            App.NavManager.focusElement($('player-playpause-btn'));
          }
        });
        if (isCurrent) currentFocusTarget = btn;
        frag.appendChild(btn);
      }

      listEl.appendChild(frag);
      const target = currentFocusTarget || listEl.querySelector('.player-ch-item') || $('btn-close-player-channels');
      if (target) {
        App.NavManager.focusElement(target);
      }
    },

    formatTrackLang(rawLang, fallbackName) {
      const code = String(rawLang || '').toLowerCase().trim();
      const map = {
        pt: 'Português',
        por: 'Português',
        'pt-br': 'Português (BR)',
        'pt-pt': 'Português (PT)',
        en: 'Inglês',
        eng: 'Inglês',
        es: 'Espanhol',
        spa: 'Espanhol',
        fr: 'Francês',
        fre: 'Francês',
        fra: 'Francês',
        it: 'Italiano',
        ita: 'Italiano',
        de: 'Alemão',
        ger: 'Alemão',
        deu: 'Alemão',
        ja: 'Japonês',
        jpn: 'Japonês',
        ko: 'Coreano',
        kor: 'Coreano'
      };
      if (fallbackName && fallbackName.trim()) {
        const clean = fallbackName.trim();
        if (map[clean.toLowerCase()]) return map[clean.toLowerCase()];
        return map[code] && clean.toLowerCase().indexOf(map[code].toLowerCase()) === -1
          ? `${clean} (${map[code]})`
          : clean;
      }
      return map[code] || (code ? code.toUpperCase() : '');
    },

    getAvailableAudioTracks() {
      const tracks = [];
      if (this.hlsInstance && Array.isArray(this.hlsInstance.audioTracks) && this.hlsInstance.audioTracks.length) {
        const activeId = this.hlsInstance.audioTrack;
        this.hlsInstance.audioTracks.forEach((t, idx) => {
          const label = this.formatTrackLang(t.lang, t.name) || `Faixa de Áudio ${idx + 1}`;
          tracks.push({ engine: 'hls', index: idx, label, active: idx === activeId });
        });
        return tracks;
      }
      if (this.dashInstance && typeof this.dashInstance.getTracksFor === 'function') {
        const dTracks = this.dashInstance.getTracksFor('audio') || [];
        const cur = typeof this.dashInstance.getCurrentTrackFor === 'function' ? this.dashInstance.getCurrentTrackFor('audio') : null;
        dTracks.forEach((t, idx) => {
          const label = this.formatTrackLang(t.lang, t.labels && t.labels[0] && t.labels[0].text) || `Faixa de Áudio ${idx + 1}`;
          tracks.push({ engine: 'dash', index: idx, raw: t, label, active: Boolean(cur && t && cur.id === t.id) });
        });
        return tracks;
      }
      const video = $('video-element');
      if (video && video.audioTracks && video.audioTracks.length) {
        for (let i = 0; i < video.audioTracks.length; i++) {
          const t = video.audioTracks[i];
          const label = this.formatTrackLang(t.language, t.label) || `Faixa de Áudio ${i + 1}`;
          tracks.push({ engine: 'native', index: i, label, active: Boolean(t.enabled) });
        }
      }
      return tracks;
    },

    selectAudioTrack(track) {
      if (!track) return;
      if (track.engine === 'hls' && this.hlsInstance) {
        this.hlsInstance.audioTrack = track.index;
      } else if (track.engine === 'dash' && this.dashInstance && track.raw) {
        this.dashInstance.setCurrentTrack(track.raw);
      } else if (track.engine === 'native') {
        const video = $('video-element');
        if (video && video.audioTracks) {
          for (let i = 0; i < video.audioTracks.length; i++) {
            video.audioTracks[i].enabled = i === track.index;
          }
        }
      }
      App.showToast(`Áudio: ${track.label}`);
      this.renderTracksDrawer();
    },

    getAvailableSubtitleTracks() {
      const tracks = [];
      if (this.hlsInstance && Array.isArray(this.hlsInstance.subtitleTracks) && this.hlsInstance.subtitleTracks.length) {
        const activeId = this.hlsInstance.subtitleTrack;
        tracks.push({ engine: 'hls', index: -1, label: 'Desativadas', active: activeId === -1 });
        this.hlsInstance.subtitleTracks.forEach((t, idx) => {
          const label = this.formatTrackLang(t.lang, t.name) || `Legenda ${idx + 1}`;
          tracks.push({ engine: 'hls', index: idx, label, active: idx === activeId });
        });
        return tracks;
      }
      if (this.dashInstance && typeof this.dashInstance.getTracksFor === 'function') {
        const dTracks = this.dashInstance.getTracksFor('text') || [];
        if (dTracks.length) {
          const cur = typeof this.dashInstance.getCurrentTrackFor === 'function' ? this.dashInstance.getCurrentTrackFor('text') : null;
          tracks.push({ engine: 'dash', index: -1, label: 'Desativadas', active: !cur });
          dTracks.forEach((t, idx) => {
            const label = this.formatTrackLang(t.lang, t.labels && t.labels[0] && t.labels[0].text) || `Legenda ${idx + 1}`;
            tracks.push({ engine: 'dash', index: idx, raw: t, label, active: Boolean(cur && t && cur.id === t.id) });
          });
          return tracks;
        }
      }
      const video = $('video-element');
      if (video && video.textTracks && video.textTracks.length) {
        let anyShowing = false;
        const nativeList = [];
        for (let i = 0; i < video.textTracks.length; i++) {
          const t = video.textTracks[i];
          if (t.kind === 'metadata') continue;
          const active = t.mode === 'showing';
          if (active) anyShowing = true;
          const label = this.formatTrackLang(t.language, t.label) || `Legenda ${nativeList.length + 1}`;
          nativeList.push({ engine: 'native', index: i, label, active });
        }
        if (nativeList.length) {
          tracks.push({ engine: 'native', index: -1, label: 'Desativadas', active: !anyShowing });
          nativeList.forEach((item) => tracks.push(item));
        }
      }
      return tracks;
    },

    selectSubtitleTrack(track) {
      if (!track) return;
      if (track.engine === 'hls' && this.hlsInstance) {
        this.hlsInstance.subtitleTrack = track.index;
        this.hlsInstance.subtitleDisplay = track.index >= 0;
      } else if (track.engine === 'dash' && this.dashInstance) {
        if (typeof this.dashInstance.setTextTrack === 'function') {
          this.dashInstance.setTextTrack(track.index);
        }
      } else if (track.engine === 'native') {
        const video = $('video-element');
        if (video && video.textTracks) {
          for (let i = 0; i < video.textTracks.length; i++) {
            video.textTracks[i].mode = i === track.index ? 'showing' : 'disabled';
          }
        }
      }
      App.showToast(track.index < 0 ? 'Legendas desativadas' : `Legenda: ${track.label}`);
      this.renderTracksDrawer();
    },

    openTracksDrawer() {
      if (!this.isOpen) return;
      if (this.activeDrawer === 'tracks') {
        this.closeDrawers(true);
        return;
      }
      this.closeDrawers(false);
      this.lastFocusBeforeDrawer = App.NavManager.currentFocusEl || $('player-tracks-btn');
      this.activeDrawer = 'tracks';
      $('player-tracks-drawer').hidden = false;
      clearTimeout(this.osdTimer);
      this.renderTracksDrawer(true);
    },

    renderTracksDrawer(setInitialFocus = false) {
      const audioList = $('player-audio-list');
      const subList = $('player-subtitle-list');
      if (!audioList || !subList) return;

      const audioTracks = this.getAvailableAudioTracks();
      audioList.innerHTML = '';
      if (!audioTracks.length) {
        audioList.innerHTML = '<p class="player-track-empty">Áudio padrão (única faixa reportada por este stream).</p>';
      } else {
        audioTracks.forEach((tr) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `player-track-opt focusable${tr.active ? ' is-active' : ''}`;
          btn.dataset.focusZone = 'player-drawer';
          btn.innerHTML = `<span>${App.escapeHtml(tr.label)}</span><span>${tr.active ? '✓' : ''}</span>`;
          btn.addEventListener('click', () => this.selectAudioTrack(tr));
          audioList.appendChild(btn);
        });
      }

      const subTracks = this.getAvailableSubtitleTracks();
      subList.innerHTML = '';
      if (!subTracks.length) {
        subList.innerHTML = '<p class="player-track-empty">Nenhuma legenda embutida disponível neste vídeo.</p>';
      } else {
        subTracks.forEach((tr) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `player-track-opt focusable${tr.active ? ' is-active' : ''}`;
          btn.dataset.focusZone = 'player-drawer';
          btn.innerHTML = `<span>${App.escapeHtml(tr.label)}</span><span>${tr.active ? '✓' : ''}</span>`;
          btn.addEventListener('click', () => this.selectSubtitleTrack(tr));
          subList.appendChild(btn);
        });
      }

      const curSubSize = App.SettingsStore.get('subtitleSize') || 'medium';
      document.querySelectorAll('.js-player-subsize').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.subSize === curSubSize);
      });

      if (setInitialFocus) {
        const firstOpt = $('player-tracks-drawer').querySelector('.player-track-opt, .js-player-subsize, #btn-close-player-tracks');
        if (firstOpt) App.NavManager.focusElement(firstOpt);
      }
    },

    closeDrawers(restoreFocus = true) {
      const wasOpen = Boolean(this.activeDrawer);
      this.activeDrawer = null;
      const chDrawer = $('player-channels-drawer');
      const trDrawer = $('player-tracks-drawer');
      if (chDrawer) chDrawer.hidden = true;
      if (trDrawer) trDrawer.hidden = true;
      if (wasOpen && restoreFocus && this.isOpen) {
        this.showOsd();
        const target = this.lastFocusBeforeDrawer && document.contains(this.lastFocusBeforeDrawer) && !this.lastFocusBeforeDrawer.closest('[hidden]')
          ? this.lastFocusBeforeDrawer
          : $('player-playpause-btn');
        App.NavManager.focusElement(target);
      }
    },

    findLiveChannelByNumber(numVal) {
      const channels = this.getVisibleLiveChannels();
      if (!channels.length || !Number.isFinite(numVal) || numVal <= 0) return null;
      const byExplicit = channels.find((c) => Number(c.number) === numVal);
      if (byExplicit) return byExplicit;
      return channels[numVal - 1] || null;
    },

    handleNumericDigit(digit) {
      if (!this.isOpen || !this.currentItem || this.currentItem.type !== 'live') return;
      if (this.numBuffer.length >= 4) this.numBuffer = '';
      this.numBuffer += String(digit);

      const numVal = parseInt(this.numBuffer, 10);
      const match = this.findLiveChannelByNumber(numVal);

      const hud = $('player-num-osd');
      const digitsEl = $('player-num-digits');
      const previewEl = $('player-num-preview');
      if (hud) hud.hidden = false;
      if (digitsEl) digitsEl.textContent = this.numBuffer;
      if (previewEl) previewEl.textContent = match ? match.title : 'Canal não encontrado';

      clearTimeout(this.numTimer);
      this.numTimer = setTimeout(() => {
        this.commitNumericChannel();
      }, 1500);
    },

    commitNumericChannel() {
      clearTimeout(this.numTimer);
      this.numTimer = null;
      if (!this.numBuffer) return;
      const numVal = parseInt(this.numBuffer, 10);
      const rawBuf = this.numBuffer;
      this.clearNumericBuffer();

      const match = this.findLiveChannelByNumber(numVal);
      if (match) {
        if (!this.currentItem || match.id !== this.currentItem.id) {
          App.showToast(`Canal ${rawBuf}: ${match.title}`);
          this.open(match);
        }
      } else {
        App.showToast(`Canal ${rawBuf} não encontrado.`);
      }
    },

    clearNumericBuffer() {
      clearTimeout(this.numTimer);
      this.numTimer = null;
      this.numBuffer = '';
      const hud = $('player-num-osd');
      if (hud) hud.hidden = true;
    },

    getFavoriteTargetItem() {
      if (this.seriesContext && this.seriesContext.seriesItem) {
        return this.seriesContext.seriesItem;
      }
      return this.currentItem;
    },

    syncFavButton() {
      const btn = $('player-fav-btn');
      const label = $('player-fav-label');
      const target = this.getFavoriteTargetItem();
      if (!btn || !label || !target) return;
      const isFav = App.FavoritesStore.isFavorite(target);
      btn.classList.toggle('btn--fav-active', isFav);
      label.textContent = isFav ? '★ Favorito' : '☆ Favoritar';
    },

    toggleFavoriteCurrent() {
      const target = this.getFavoriteTargetItem();
      if (!target) return;
      App.toggleFavoriteWithFeedback(target);
      this.syncFavButton();
      this.showOsd();
    },

    zapChannel(step) {
      const liveChannels = this.getVisibleLiveChannels();
      if (liveChannels.length <= 1 || !this.currentItem) return;
      const idx = liveChannels.findIndex((c) => c.id === this.currentItem.id);
      const baseIdx = idx >= 0 ? idx : 0;
      const nextIdx = (baseIdx + step + liveChannels.length) % liveChannels.length;
      const nextChannel = liveChannels[nextIdx];
      App.showToast(`Sintonizando: ${nextChannel.title}`);
      this.open(nextChannel);
    },

    showOsd() {
      if (!this.isOpen) return;
      const osd = $('player-osd');
      osd.classList.remove('is-hidden');
      clearTimeout(this.osdTimer);
      if (this.activeDrawer) return;
      const configuredMs = Number(App.SettingsStore.get('osdTimeoutMs')) || 5000;
      const hideDelay = this.seriesContext ? Math.max(configuredMs, 5000) : configuredMs;
      this.osdTimer = setTimeout(() => {
        if (this.isOpen && !this.activeDrawer) {
          osd.classList.add('is-hidden');
        }
      }, hideDelay);
    },

    isOsdVisible() {
      return !$('player-osd').classList.contains('is-hidden');
    },

    destroyEngines() {
      this.streamSessionId++;
      clearTimeout(this.loadTimeout);
      clearTimeout(this.reconnectTimer);
      clearTimeout(this.stallTimer);
      this.reconnectTimer = null;
      this.stallTimer = null;
      if (this.hlsInstance) {
        try { this.hlsInstance.destroy(); } catch (e) {}
        this.hlsInstance = null;
      }
      if (this.dashInstance) {
        try { this.dashInstance.reset(); } catch (e) {}
        this.dashInstance = null;
      }
      if (this.mpegtsInstance) {
        try {
          this.mpegtsInstance.pause();
          this.mpegtsInstance.unload();
          this.mpegtsInstance.detachMediaElement();
          this.mpegtsInstance.destroy();
        } catch (e) {}
        this.mpegtsInstance = null;
      }
      const video = $('video-element');
      if (video) {
        video.pause();
        video.onplaying = null;
        video.onloadedmetadata = null;
        video.onloadeddata = null;
        video.oncanplay = null;
        video.oncanplaythrough = null;
        video.ontimeupdate = null;
        video.onended = null;
        video.onwaiting = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      }
    },

    close() {
      if (!this.isOpen) return;
      this.saveCurrentProgress(true);
      this.cancelNextEpisodeCountdown(false);
      this.closeDrawers(false);
      this.clearNumericBuffer();
      this.isOpen = false;
      this.seriesContext = null;
      clearTimeout(this.osdTimer);
      clearInterval(this.progressTimer);
      this.destroyEngines();
      $('player-overlay').hidden = true;
      $('player-buffering').hidden = true;
      const strip = $('player-episodes-strip');
      if (strip) strip.hidden = true;

      if (App.AppState.view === 'home') {
        App.renderHomeCarousels();
      } else if (
        App.AppState.view === 'details' &&
        App.AppState.selectedDetailsItem
      ) {
        App.syncDetailsPlayButton(App.AppState.selectedDetailsItem);
        if (
          App.AppState.selectedDetailsItem.type === 'series' &&
          Array.isArray(App.AppState.selectedDetailsItem.episodes) &&
          App.AppState.selectedDetailsItem.episodes.length
        ) {
          App.renderEpisodesSelector($('details-episodes'), App.AppState.selectedDetailsItem, App.AppState.selectedDetailsItem.episodes);
        }
      }

      if (App.AppState.lastFocusBeforePlayer && document.contains(App.AppState.lastFocusBeforePlayer) && !App.AppState.lastFocusBeforePlayer.closest('[hidden]')) {
        App.NavManager.focusElement(App.AppState.lastFocusBeforePlayer);
      } else {
        App.NavManager.focusFirstInView();
      }
    }
  };

  Object.assign(App, {
    MediaPlayer
  });
})(window.LuminUs = window.LuminUs || {});
