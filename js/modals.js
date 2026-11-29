/**
 * LuminUs TV — Tela de Detalhes, Teclado Virtual & Modais
 * Teclado virtual 10-foot UI, modal PIN parental, configurações, categorias protegidas, temas, organizador de categorias ao vivo, favoritos, detalhes/episódios, fontes e saída.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const TVKeyboard = {
    isOpen: false,
    targetInput: null,
    value: '',
    shift: false,
    symbols: false,
    showPassword: false,

    shouldUse() {
      return App.isTizenDeviceEnv();
    },

    getShortcuts(input) {
      const isUrlField = input && (
        input.type === 'url' ||
        /url|host|epg/i.test(input.id || '')
      );
      if (isUrlField) {
        return ['http://', 'https://', ':8080', '.m3u8', '.m3u', '.xml', '.com', '.net', '.tv', '/', ':'];
      }
      return ['http://', 'https://', '.com', '.tv', '_', '-', '.', '@', '/', ':', '?'];
    },

    getRows() {
      if (this.symbols) {
        return [
          ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
          ['!', '@', '#', '$', '%', '&', '*', '(', ')', '='],
          ['?', '/', '\\', ':', ';', '-', '_', '+', '~', ','],
          ['.', '"', "'", '[', ']', '{', '}', '<', '>', '|']
        ];
      }
      const r2 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
      const r3 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '-'];
      const r4 = ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '_', ':'];
      const mapCase = (arr) => arr.map((ch) => (this.shift && /^[a-z]$/.test(ch) ? ch.toUpperCase() : ch));
      return [
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
        mapCase(r2),
        mapCase(r3),
        mapCase(r4)
      ];
    },

    getFieldLabel(input) {
      if (!input) return 'Digitar texto';
      if (input.id) {
        const labelEl = document.querySelector(`label[for="${input.id}"]`);
        if (labelEl && labelEl.textContent) return labelEl.textContent.trim();
      }
      return input.getAttribute('aria-label') || input.placeholder || 'Digitar texto';
    },

    open(input) {
      if (!input || input.type === 'file') return;
      this.targetInput = input;
      this.value = String(input.value || '');
      this.shift = false;
      this.symbols = false;
      this.showPassword = false;
      this.isOpen = true;

      const labelEl = $('tv-kbd-label');
      if (labelEl) labelEl.textContent = this.getFieldLabel(input);

      const passBtn = $('tv-kbd-toggle-pass');
      if (passBtn) {
        const isPass = input.type === 'password';
        passBtn.hidden = !isPass;
        passBtn.textContent = 'Mostrar';
      }

      this.renderShortcuts();
      this.renderGrid();
      this.updateDisplay();

      const overlay = $('tv-keyboard-overlay');
      if (overlay) {
        overlay.hidden = false;
        const firstShortcut = overlay.querySelector('.tv-kbd-key--shortcut');
        const firstKey = overlay.querySelector('.tv-kbd-key');
        App.NavManager.focusElement(firstShortcut || firstKey);
      }
    },

    close(commit = true) {
      if (!this.isOpen) return;
      const input = this.targetInput;
      if (commit && input) {
        this.syncToInput(true);
      }
      this.isOpen = false;
      this.targetInput = null;

      const overlay = $('tv-keyboard-overlay');
      if (overlay) overlay.hidden = true;

      if (input && document.contains(input) && !input.closest('[hidden]')) {
        App.NavManager.focusElement(input);
      }
    },

    syncToInput(dispatchChange = false) {
      if (!this.targetInput) return;
      this.targetInput.value = this.value;
      try {
        this.targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        if (dispatchChange) {
          this.targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } catch (err) {
        // Fallback para ambientes antigos
      }
    },

    updateDisplay() {
      const valueEl = $('tv-kbd-value');
      if (!valueEl) return;
      const isPass = this.targetInput && this.targetInput.type === 'password' && !this.showPassword;
      if (!this.value) {
        const placeholder = this.targetInput && this.targetInput.placeholder ? this.targetInput.placeholder : '';
        valueEl.textContent = placeholder;
        valueEl.classList.add('is-placeholder');
      } else {
        valueEl.textContent = isPass ? '•'.repeat(this.value.length) : this.value;
        valueEl.classList.remove('is-placeholder');
      }
      const displayBox = valueEl.parentElement;
      if (displayBox) {
        displayBox.scrollLeft = displayBox.scrollWidth;
      }
    },

    insertText(text) {
      this.value += String(text || '');
      this.updateDisplay();
      this.syncToInput(false);
    },

    backspace() {
      if (!this.value.length) return;
      this.value = this.value.slice(0, -1);
      this.updateDisplay();
      this.syncToInput(false);
    },

    clearAll() {
      this.value = '';
      this.updateDisplay();
      this.syncToInput(false);
    },

    toggleShift() {
      this.symbols = false;
      this.shift = !this.shift;
      this.renderGrid('action:shift');
    },

    toggleSymbols() {
      this.symbols = !this.symbols;
      this.renderGrid('action:symbols');
    },

    togglePasswordVisibility() {
      this.showPassword = !this.showPassword;
      const passBtn = $('tv-kbd-toggle-pass');
      if (passBtn) {
        passBtn.textContent = this.showPassword ? 'Ocultar' : 'Mostrar';
      }
      this.updateDisplay();
    },

    createKeyButton(label, extraClass, keyId, onClick) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tv-kbd-key focusable ${extraClass || ''}`.trim();
      btn.dataset.focusZone = 'keyboard';
      btn.dataset.kbdId = keyId;
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      return btn;
    },

    renderShortcuts() {
      const wrap = $('tv-kbd-shortcuts');
      if (!wrap) return;
      wrap.innerHTML = '';
      const shortcuts = this.getShortcuts(this.targetInput);
      shortcuts.forEach((token) => {
        const btn = this.createKeyButton(token, 'tv-kbd-key--shortcut', `sc:${token}`, () => {
          this.insertText(token);
        });
        wrap.appendChild(btn);
      });
    },

    renderGrid(preserveFocusId) {
      const grid = $('tv-kbd-grid');
      if (!grid) return;
      grid.innerHTML = '';

      const rows = this.getRows();
      rows.forEach((chars, rowIdx) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'tv-kbd-row';

        if (rowIdx === 3 && !this.symbols) {
          const shiftBtn = this.createKeyButton(
            this.shift ? 'ABC' : 'abc',
            `tv-kbd-key--fn tv-kbd-key--wide${this.shift ? ' is-active' : ''}`,
            'action:shift',
            () => this.toggleShift()
          );
          rowEl.appendChild(shiftBtn);
        }

        chars.forEach((ch) => {
          const btn = this.createKeyButton(ch, '', `ch:${rowIdx}:${ch}`, () => {
            this.insertText(ch);
          });
          rowEl.appendChild(btn);
        });

        grid.appendChild(rowEl);
      });

      // Linha final de ações
      const actionRow = document.createElement('div');
      actionRow.className = 'tv-kbd-row';

      actionRow.appendChild(
        this.createKeyButton(
          this.symbols ? 'ABC' : '#+=',
          `tv-kbd-key--fn tv-kbd-key--wide${this.symbols ? ' is-active' : ''}`,
          'action:symbols',
          () => this.toggleSymbols()
        )
      );
      actionRow.appendChild(
        this.createKeyButton('Espaço', 'tv-kbd-key--space', 'action:space', () => this.insertText(' '))
      );
      actionRow.appendChild(
        this.createKeyButton('Apagar', 'tv-kbd-key--fn tv-kbd-key--wide', 'action:backspace', () => this.backspace())
      );
      actionRow.appendChild(
        this.createKeyButton('Limpar', 'tv-kbd-key--fn tv-kbd-key--wide', 'action:clear', () => this.clearAll())
      );
      actionRow.appendChild(
        this.createKeyButton('Concluir', 'tv-kbd-key--primary', 'action:done', () => this.close(true))
      );

      grid.appendChild(actionRow);

      if (preserveFocusId) {
        const target = grid.querySelector(`[data-kbd-id="${preserveFocusId}"]`);
        if (target) App.NavManager.focusElement(target);
      }
    }
  };

  function isAnyModalOpen() {
    return (
      TVKeyboard.isOpen ||
      !$('modal-pin').hidden ||
      !$('modal-settings').hidden ||
      !$('modal-parental-cats').hidden ||
      !$('modal-sources').hidden ||
      !$('modal-exit').hidden ||
      !$('modal-themes').hidden ||
      !$('modal-organize-cats').hidden
    );
  }

  function getActiveModal() {
    if (TVKeyboard.isOpen && !$('tv-keyboard-overlay').hidden) return $('tv-keyboard-overlay');
    if (!$('modal-pin').hidden) return $('modal-pin');
    if (!$('modal-exit').hidden) return $('modal-exit');
    if (!$('modal-parental-cats').hidden) return $('modal-parental-cats');
    if (!$('modal-settings').hidden) return $('modal-settings');
    if (!$('modal-themes').hidden) return $('modal-themes');
    if (!$('modal-organize-cats').hidden) return $('modal-organize-cats');
    if (!$('modal-sources').hidden) return $('modal-sources');
    return null;
  }

  function refreshViewsAfterParentalChange() {
    const unlockedItems = App.AppState.items.filter((i) => !App.ParentalStore.isItemLocked(i));
    const vodWithArt = unlockedItems.filter((i) => (i.type === 'movie' || i.type === 'series') && (i.logo || i.backdrop));
    const vodFallback = unlockedItems.filter((i) => i.type === 'movie' || i.type === 'series');
    const liveWithArt = unlockedItems.filter((i) => i.type === 'live' && (i.backdrop || i.logo));

    let spotlightPool = [];
    if (vodWithArt.length) {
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

    if (App.AppState.view === 'home') {
      App.renderHero();
      App.renderHomeCarousels();
    } else if (App.AppState.view === 'live' || App.AppState.view === 'movies' || App.AppState.view === 'series') {
      App.renderCatalogView(App.AppState.view);
    } else if (App.AppState.view === 'epg') {
      App.renderEpgView();
    } else if (App.AppState.view === 'search') {
      App.renderSearchResults();
    }
  }

  const PinModal = {
    isOpen: false,
    mode: 'verify',
    digits: '',
    tempPin: '',
    onSuccess: null,
    lastFocus: null,

    open(opts) {
      this.mode = (opts && opts.mode) || 'verify';
      this.digits = '';
      this.tempPin = '';
      this.onSuccess = (opts && opts.onSuccess) || null;
      this.lastFocus = App.NavManager.currentFocusEl;
      this.isOpen = true;

      $('pin-modal-title').textContent = (opts && opts.title) || 'Digite o PIN';
      $('pin-modal-subtitle').textContent = (opts && opts.subtitle) || 'Informe a senha de 4 dígitos para continuar.';
      $('pin-error-text').textContent = '';
      this.renderDots();
      $('modal-pin').hidden = false;

      const firstKey = document.querySelector('#pin-keypad [data-pin-digit="1"]');
      if (firstKey) App.NavManager.focusElement(firstKey);
    },

    openVerify(label, onSuccess) {
      this.open({
        mode: 'verify',
        title: 'Conteúdo Protegido',
        subtitle: `Digite o PIN de 4 dígitos para liberar: ${label}`,
        onSuccess
      });
    },

    openSetup(onSuccess) {
      this.open({
        mode: 'setup-1',
        title: 'Criar PIN Parental',
        subtitle: 'Escolha uma senha numérica de 4 dígitos.',
        onSuccess
      });
    },

    openChange(onSuccess) {
      this.open({
        mode: 'change-old',
        title: 'Alterar PIN Parental',
        subtitle: 'Primeiro, digite o PIN atual de 4 dígitos.',
        onSuccess
      });
    },

    openDisable(onSuccess) {
      this.open({
        mode: 'disable',
        title: 'Desativar Controle Parental',
        subtitle: 'Confirme o PIN atual para desativar o bloqueio.',
        onSuccess
      });
    },

    renderDots() {
      const dots = $('pin-dots').querySelectorAll('.pin-dot');
      for (let i = 0; i < dots.length; i++) {
        dots[i].classList.toggle('is-filled', i < this.digits.length);
      }
    },

    pressDigit(d) {
      if (!this.isOpen || this.digits.length >= 4) return;
      this.digits += String(d);
      $('pin-error-text').textContent = '';
      this.renderDots();
      if (this.digits.length === 4) {
        setTimeout(() => this.submitIfReady(), 90);
      }
    },

    backspace() {
      if (!this.isOpen || !this.digits.length) return;
      this.digits = this.digits.slice(0, -1);
      $('pin-error-text').textContent = '';
      this.renderDots();
    },

    submitIfReady() {
      if (!this.isOpen || this.digits.length !== 4) return;
      const entered = this.digits;

      if (this.mode === 'verify') {
        if (App.ParentalStore.verifyPin(entered)) {
          const cb = this.onSuccess;
          this.close(false);
          if (typeof cb === 'function') cb();
        } else {
          this.digits = '';
          this.renderDots();
          $('pin-error-text').textContent = 'PIN incorreto. Tente novamente.';
        }
        return;
      }

      if (this.mode === 'disable') {
        if (App.ParentalStore.verifyPin(entered)) {
          App.ParentalStore.disable();
          const cb = this.onSuccess;
          this.close(true);
          if (typeof cb === 'function') cb();
        } else {
          this.digits = '';
          this.renderDots();
          $('pin-error-text').textContent = 'PIN incorreto. Tente novamente.';
        }
        return;
      }

      if (this.mode === 'change-old') {
        if (App.ParentalStore.verifyPin(entered)) {
          this.mode = 'setup-1';
          this.digits = '';
          this.tempPin = '';
          $('pin-modal-title').textContent = 'Novo PIN Parental';
          $('pin-modal-subtitle').textContent = 'Digite a nova senha de 4 dígitos.';
          $('pin-error-text').textContent = '';
          this.renderDots();
        } else {
          this.digits = '';
          this.renderDots();
          $('pin-error-text').textContent = 'PIN atual incorreto.';
        }
        return;
      }

      if (this.mode === 'setup-1') {
        this.tempPin = entered;
        this.digits = '';
        this.mode = 'setup-2';
        $('pin-modal-title').textContent = 'Confirmar PIN';
        $('pin-modal-subtitle').textContent = 'Digite novamente os 4 dígitos para confirmar.';
        $('pin-error-text').textContent = '';
        this.renderDots();
        return;
      }

      if (this.mode === 'setup-2') {
        if (entered === this.tempPin) {
          App.ParentalStore.setPin(entered);
          const cb = this.onSuccess;
          this.close(true);
          if (typeof cb === 'function') cb();
        } else {
          this.mode = 'setup-1';
          this.digits = '';
          this.tempPin = '';
          $('pin-modal-title').textContent = 'Criar PIN Parental';
          $('pin-modal-subtitle').textContent = 'Os dígitos não coincidem. Escolha novamente.';
          $('pin-error-text').textContent = 'Os PINs digitados são diferentes.';
          this.renderDots();
        }
      }
    },

    cancel() {
      this.close(true);
    },

    close(restoreFocus) {
      this.isOpen = false;
      this.digits = '';
      this.tempPin = '';
      this.onSuccess = null;
      $('modal-pin').hidden = true;
      $('pin-error-text').textContent = '';
      this.renderDots();
      if (restoreFocus && this.lastFocus && document.contains(this.lastFocus) && !this.lastFocus.closest('[hidden]')) {
        App.NavManager.focusElement(this.lastFocus);
      }
      this.lastFocus = null;
    }
  };

  function renderSettingsModal() {
    const resumeOn = Boolean(App.SettingsStore.get('resumePlayback'));
    const autoNextOn = Boolean(App.SettingsStore.get('autoNextEpisode'));
    const focusFxOn = Boolean(App.SettingsStore.get('focusEffects'));
    const osdMs = Number(App.SettingsStore.get('osdTimeoutMs')) || 5000;
    const fitMode = App.SettingsStore.get('videoFit') || 'contain';
    const subSize = App.SettingsStore.get('subtitleSize') || 'medium';

    const resumeBtn = $('set-resume-toggle');
    if (resumeBtn) {
      resumeBtn.textContent = resumeOn ? 'Ativado' : 'Desativado';
      resumeBtn.classList.toggle('btn--toggle-on', resumeOn);
    }

    const autoNextBtn = $('set-autonext-toggle');
    if (autoNextBtn) {
      autoNextBtn.textContent = autoNextOn ? 'Ativado' : 'Desativado';
      autoNextBtn.classList.toggle('btn--toggle-on', autoNextOn);
    }

    const focusFxBtn = $('set-focus-fx-toggle');
    if (focusFxBtn) {
      focusFxBtn.textContent = focusFxOn ? 'Ativado' : 'Desativado';
      focusFxBtn.classList.toggle('btn--toggle-on', focusFxOn);
    }

    document.querySelectorAll('.js-set-osd').forEach((btn) => {
      btn.classList.toggle('btn--option-active', Number(btn.dataset.osdMs) === osdMs);
    });
    document.querySelectorAll('.js-set-fit').forEach((btn) => {
      btn.classList.toggle('btn--option-active', btn.dataset.fit === fitMode);
    });
    document.querySelectorAll('.js-set-subsize').forEach((btn) => {
      btn.classList.toggle('btn--option-active', btn.dataset.subSize === subSize);
    });

    const pStatus = $('settings-parental-status');
    const pPinBtn = $('btn-parental-pin');
    const pCatsBtn = $('btn-parental-cats');
    const pLockBtn = $('btn-parental-lock-now');
    const pDisableBtn = $('btn-parental-disable');

    if (App.ParentalStore.enabled) {
      const count = App.ParentalStore.lockedCategories.length;
      const sessionState = App.ParentalStore.unlockedSession ? 'desbloqueado nesta sessão' : 'bloqueado';
      if (pStatus) {
        pStatus.textContent = `Ativo (${sessionState}) · ${count} ${count === 1 ? 'categoria protegida' : 'categorias protegidas'}.`;
      }
      if (pPinBtn) pPinBtn.textContent = 'Alterar PIN';
      if (pCatsBtn) pCatsBtn.hidden = false;
      if (pLockBtn) pLockBtn.hidden = !App.ParentalStore.unlockedSession;
      if (pDisableBtn) pDisableBtn.hidden = false;
    } else {
      if (pStatus) pStatus.textContent = 'Desativado — proteja categorias escolhidas com senha de 4 dígitos.';
      if (pPinBtn) pPinBtn.textContent = 'Ativar PIN';
      if (pCatsBtn) pCatsBtn.hidden = true;
      if (pLockBtn) pLockBtn.hidden = true;
      if (pDisableBtn) pDisableBtn.hidden = true;
    }

    const cacheDesc = $('settings-cache-desc');
    if (cacheDesc) {
      const stats = App.LocalCatalogCache.getStats();
      const metaCount = App.MetadataCache.getCount();
      if (stats.itemCount > 0 || metaCount > 0) {
        cacheDesc.textContent = `Cache local ativo: ${stats.itemCount} itens e ${metaCount} metadados salvos (~${stats.approxKB} KB) para abertura instantânea.`;
      } else {
        cacheDesc.textContent = 'Cache local vazio. Suas listas e metadados serão salvos automaticamente ao carregar.';
      }
    }
  }

  function openSettingsModal() {
    App.AppState.lastFocusBeforeModal = App.NavManager.currentFocusEl;
    renderSettingsModal();
    $('modal-settings').hidden = false;
    App.NavManager.focusElement($('set-resume-toggle'));
  }

  function renderParentalCatsList(preserveCat) {
    const listEl = $('parental-cats-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const cats = App.ParentalStore.getAllCatalogCategories();
    if (!cats.length) {
      listEl.innerHTML = '<p class="modal-subtitle">Nenhuma categoria encontrada na lista ativa.</p>';
      return;
    }

    const counts = new Map();
    App.AppState.items.forEach((it) => {
      if (it && it.group) {
        counts.set(it.group, (counts.get(it.group) || 0) + 1);
      }
    });

    const frag = document.createDocumentFragment();
    let targetBtn = null;

    cats.forEach((cat, idx) => {
      const isMarked = App.ParentalStore.isCategoryMarkedLocked(cat);
      const count = counts.get(cat) || 0;
      const row = document.createElement('div');
      row.className = 'org-cat-row';

      row.innerHTML = `
        <div class="org-cat-row__info">
          <span class="org-cat-row__pos">${String(idx + 1).padStart(2, '0')}</span>
          <div class="org-cat-row__text">
            <p class="org-cat-row__name">${isMarked ? '🔒 ' : ''}${App.escapeHtml(cat)}</p>
            <p class="org-cat-row__meta">${count} ${count === 1 ? 'título' : 'títulos'}${isMarked ? ' · Exige PIN' : ' · Acesso livre'}</p>
          </div>
        </div>
        <div class="org-cat-row__actions">
          <button type="button" class="btn btn--glass btn--xs focusable js-parental-toggle ${isMarked ? 'btn--toggle-on' : ''}" data-focus-zone="modal">${isMarked ? 'Protegida' : 'Livre'}</button>
        </div>
      `;

      const toggleBtn = row.querySelector('.js-parental-toggle');
      toggleBtn.addEventListener('click', () => {
        App.ParentalStore.toggleCategory(cat);
        renderSettingsModal();
        refreshViewsAfterParentalChange();
        renderParentalCatsList(cat);
      });

      if (preserveCat && preserveCat === cat) {
        targetBtn = toggleBtn;
      }

      frag.appendChild(row);
    });

    listEl.appendChild(frag);

    if (targetBtn) {
      App.NavManager.focusElement(targetBtn);
    } else if (!preserveCat) {
      const first = listEl.querySelector('.focusable');
      App.NavManager.focusElement(first || $('btn-parental-cats-done'));
    }
  }

  function openParentalCatsModal() {
    $('modal-parental-cats').hidden = false;
    renderParentalCatsList();
  }

  function syncHeroFavButton(item) {
    const btn = $('hero-fav-btn');
    const label = $('hero-fav-label');
    if (!btn || !label || !item) return;
    const isFav = App.FavoritesStore.isFavorite(item);
    btn.classList.toggle('btn--fav-active', isFav);
    label.textContent = isFav ? '★ Favorito' : 'Favoritar';
  }

  function syncDetailsFavButton(item) {
    const btn = $('btn-details-fav');
    const label = $('btn-details-fav-label');
    if (!btn || !label || !item) return;
    const isFav = App.FavoritesStore.isFavorite(item);
    btn.classList.toggle('btn--fav-active', isFav);
    label.textContent = isFav ? '★ Favorito' : 'Favoritar';
  }

  function updateCardFavoriteBadges(targetItem, isFav) {
    const targetKey = App.FavoritesStore.getKey(targetItem);
    document.querySelectorAll('.media-card').forEach((card) => {
      if (!card._item) return;
      if (App.FavoritesStore.getKey(card._item) !== targetKey) return;
      const thumbWrap = card.querySelector('.media-card__thumb-wrap');
      if (!thumbWrap) return;
      const existing = thumbWrap.querySelector('.media-card__fav-badge');
      if (isFav && !existing) {
        const badge = document.createElement('span');
        badge.className = 'media-card__fav-badge';
        badge.setAttribute('aria-label', 'Favorito');
        badge.textContent = '★';
        thumbWrap.insertBefore(badge, thumbWrap.firstChild);
      } else if (!isFav && existing) {
        existing.remove();
      }
    });
  }

  function toggleFavoriteWithFeedback(item) {
    if (!item) return false;
    const isFav = App.FavoritesStore.toggle(item);
    App.showToast(isFav ? `★ "${item.title}" adicionado aos Favoritos` : `"${item.title}" removido dos Favoritos`);
    updateCardFavoriteBadges(item, isFav);

    const heroItem = App.AppState.heroItems[App.AppState.heroIndex];
    if (heroItem && App.FavoritesStore.getKey(heroItem) === App.FavoritesStore.getKey(item)) {
      syncHeroFavButton(heroItem);
    }
    if (App.AppState.selectedDetailsItem && App.FavoritesStore.getKey(App.AppState.selectedDetailsItem) === App.FavoritesStore.getKey(item)) {
      syncDetailsFavButton(App.AppState.selectedDetailsItem);
    }
    if ($('catalog-inspector') && !$('catalog-inspector').hidden) {
      const curFocus = App.NavManager.currentFocusEl;
      if (curFocus && curFocus._item && App.FavoritesStore.getKey(curFocus._item) === App.FavoritesStore.getKey(item)) {
        const favBadgeEl = $('inspector-fav-badge');
        if (favBadgeEl) favBadgeEl.hidden = !isFav;
      }
    }

    // Atualiza contadores e listas de favoritos sem perder o foco
    if (App.AppState.view === 'home') {
      const prevFocused = App.NavManager.currentFocusEl;
      const prevInHero = prevFocused && prevFocused.closest('#hero-banner');
      App.renderHomeCarousels();
      if (prevInHero && document.contains(prevFocused)) {
        App.NavManager.focusElement(prevFocused);
      }
    } else if (App.AppState.view === 'live' || App.AppState.view === 'movies' || App.AppState.view === 'series') {
      const rawAll = App.AppState.items.filter((i) => i.type === (App.AppState.view === 'live' ? 'live' : App.AppState.view === 'movies' ? 'movie' : 'series'));
      const favCount = App.FavoritesStore.getFavoriteItems(rawAll).length;
      const visibleCount = App.AppState.view === 'live'
        ? rawAll.filter((i) => !App.CategoryPrefsStore.isHidden(i.group)).length
        : rawAll.length;
      $('catalog-subtitle').textContent = `${visibleCount} ${visibleCount === 1 ? 'título disponível' : 'títulos disponíveis'} · ${favCount} ${favCount === 1 ? 'favorito' : 'favoritos'}`;

      if (App.AppState.view === 'live') {
        const favGroupCountEl = document.querySelector(`#live-groups-list .live-group-btn[data-cat="${App.FAVORITES_CATEGORY_NAME}"] .live-group-btn__count`);
        if (favGroupCountEl) favGroupCountEl.textContent = String(favCount);
      } else {
        const favTab = document.querySelector(`#catalog-categories .filter-tab[data-cat="${App.FAVORITES_CATEGORY_NAME}"]`);
        if (favTab) favTab.textContent = favCount ? `${App.FAVORITES_CATEGORY_NAME} (${favCount})` : App.FAVORITES_CATEGORY_NAME;
      }

      if (App.AppState.activeCategoryFilter === App.FAVORITES_CATEGORY_NAME) {
        App.renderCatalogView(App.AppState.view);
        App.NavManager.focusFirstInView();
      }
    } else if (App.AppState.view === 'search' && App.AppState.searchFilter === 'favorites') {
      App.renderSearchResults();
    }

    return isFav;
  }

  function openThemesModal() {
    App.AppState.lastFocusBeforeModal = App.NavManager.currentFocusEl;
    $('modal-themes').hidden = false;
    App.ThemeManager.renderModal();
  }

  function renderOrganizeCatsList(preserveFocus) {
    const listEl = $('organize-cats-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const cats = App.CategoryPrefsStore.getAllLiveCategories();
    if (!cats.length) {
      listEl.innerHTML = '<p class="modal-subtitle">Nenhuma categoria de TV ao vivo disponível na lista ativa.</p>';
      return;
    }

    const counts = new Map();
    App.AppState.items.forEach((it) => {
      if (it.type === 'live') {
        counts.set(it.group, (counts.get(it.group) || 0) + 1);
      }
    });

    const frag = document.createDocumentFragment();
    let targetFocusBtn = null;

    cats.forEach((cat, idx) => {
      const isHidden = App.CategoryPrefsStore.isHidden(cat);
      const count = counts.get(cat) || 0;
      const row = document.createElement('div');
      row.className = `org-cat-row${isHidden ? ' is-hidden-cat' : ''}`;

      row.innerHTML = `
        <div class="org-cat-row__info">
          <span class="org-cat-row__pos">${String(idx + 1).padStart(2, '0')}</span>
          <div class="org-cat-row__text">
            <p class="org-cat-row__name">${App.escapeHtml(cat)}</p>
            <p class="org-cat-row__meta">${count} ${count === 1 ? 'canal' : 'canais'}${isHidden ? ' · Oculta' : ''}</p>
          </div>
        </div>
        <div class="org-cat-row__actions">
          <button type="button" class="btn btn--glass btn--xs focusable js-org-up" data-focus-zone="modal" ${idx === 0 ? 'disabled' : ''}>↑ Subir</button>
          <button type="button" class="btn btn--glass btn--xs focusable js-org-down" data-focus-zone="modal" ${idx === cats.length - 1 ? 'disabled' : ''}>↓ Descer</button>
          <button type="button" class="btn btn--glass btn--xs focusable js-org-hide ${isHidden ? '' : 'btn--toggle-on'}" data-focus-zone="modal">${isHidden ? 'Mostrar' : 'Visível'}</button>
        </div>
      `;

      const upBtn = row.querySelector('.js-org-up');
      const downBtn = row.querySelector('.js-org-down');
      const hideBtn = row.querySelector('.js-org-hide');

      upBtn.addEventListener('click', () => {
        if (App.CategoryPrefsStore.moveCategory(cat, -1)) {
          syncAfterCategoryOrganize();
          renderOrganizeCatsList({ cat, action: idx - 1 === 0 ? 'down' : 'up' });
        }
      });

      downBtn.addEventListener('click', () => {
        if (App.CategoryPrefsStore.moveCategory(cat, 1)) {
          syncAfterCategoryOrganize();
          renderOrganizeCatsList({ cat, action: idx + 1 === cats.length - 1 ? 'up' : 'down' });
        }
      });

      hideBtn.addEventListener('click', () => {
        App.CategoryPrefsStore.toggleHidden(cat);
        syncAfterCategoryOrganize();
        renderOrganizeCatsList({ cat, action: 'hide' });
      });

      if (preserveFocus && preserveFocus.cat === cat) {
        if (preserveFocus.action === 'up' && !upBtn.disabled) targetFocusBtn = upBtn;
        else if (preserveFocus.action === 'down' && !downBtn.disabled) targetFocusBtn = downBtn;
        else targetFocusBtn = hideBtn;
      }

      frag.appendChild(row);
    });

    listEl.appendChild(frag);

    if (targetFocusBtn) {
      App.NavManager.focusElement(targetFocusBtn);
    } else if (!preserveFocus) {
      const firstFocusable = listEl.querySelector('.focusable:not([disabled])');
      App.NavManager.focusElement(firstFocusable || $('btn-cats-done'));
    }
  }

  function syncAfterCategoryOrganize() {
    if (App.AppState.view === 'live') {
      App.renderCatalogView('live');
    } else if (App.AppState.view === 'home') {
      App.renderHomeCarousels();
    }
  }

  function openOrganizeCatsModal() {
    App.AppState.lastFocusBeforeModal = App.NavManager.currentFocusEl;
    $('modal-organize-cats').hidden = false;
    renderOrganizeCatsList();
  }

  function syncDetailsPlayButton(item) {
    const playBtn = $('btn-details-play');
    const labelSpan = playBtn ? playBtn.querySelector('span') : null;
    if (!labelSpan || !item) return;

    item._resumeEpisode = null;
    if (item.type === 'live') {
      labelSpan.textContent = 'Assistir Agora';
      return;
    }

    const prog = App.ProgressStore.getItemProgress(item);
    if (!prog) {
      labelSpan.textContent = 'Assistir Agora';
      return;
    }

    if (item.type === 'movie') {
      labelSpan.textContent = `Continuar (${App.formatDurationSeconds(prog.currentTime)})`;
      return;
    }

    if (item.type === 'series') {
      const sLabel = `T${prog.season || '1'}·E${String(prog.episodeNum || 1).padStart(2, '0')}`;
      if (Array.isArray(item.episodes) && item.episodes.length) {
        const matched = item.episodes.find((ep) => {
          if (prog.epId && ep.id && String(ep.id) === String(prog.epId)) return true;
          if (prog.epUrl && ep.url && ep.url === prog.epUrl) return true;
          return String(ep.season || '1') === String(prog.season || '1') &&
            Number(ep.episodeNum || 0) === Number(prog.episodeNum || 0);
        });
        if (matched) {
          item._resumeEpisode = matched;
        }
      }
      labelSpan.textContent = `Continuar ${sLabel}`;
    }
  }

  function renderEpisodesSelector(container, item, episodes) {
    if (!episodes || !episodes.length) {
      container.hidden = true;
      return;
    }

    item._firstEpisodeUrl = episodes[0].url;
    item._firstEpisodeTitle = episodes[0].title;
    container.hidden = false;
    syncDetailsPlayButton(item);

    const seasons = [...new Set(episodes.map((e) => String(e.season || '1')))];
    const resumeSeason = item._resumeEpisode ? String(item._resumeEpisode.season || '1') : '';
    let activeSeason = resumeSeason && seasons.includes(resumeSeason) ? resumeSeason : seasons[0];

    const renderList = () => {
      const filtered = episodes.filter((e) => String(e.season || '1') === activeSeason);
      item._activeSeasonEpisodes = filtered;
      if (filtered.length) {
        item._firstEpisodeUrl = filtered[0].url;
        item._firstEpisodeTitle = filtered[0].title;
      }

      container.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'details-episodes__head';
      const watchedTotal = App.WatchedStore.countWatched(item, filtered);
      head.innerHTML = `
        <span class="details-episodes__summary">Temporada ${App.escapeHtml(activeSeason)} · ${filtered.length} ${filtered.length === 1 ? 'episódio' : 'episódios'}</span>
        <span class="details-episodes__summary">${watchedTotal > 0 ? `${watchedTotal} de ${filtered.length} assistidos` : 'Nenhum episódio assistido ainda'}</span>
      `;
      container.appendChild(head);

      if (seasons.length > 1) {
        const seasonsBar = document.createElement('div');
        seasonsBar.className = 'details-seasons';
        seasons.forEach((s) => {
          const sBtn = document.createElement('button');
          sBtn.type = 'button';
          sBtn.className = `filter-tab focusable ${s === activeSeason ? 'is-active' : ''}`;
          sBtn.dataset.focusZone = 'details';
          sBtn.textContent = `Temporada ${s}`;
          sBtn.addEventListener('click', () => {
            activeSeason = s;
            renderList();
          });
          seasonsBar.appendChild(sBtn);
        });
        container.appendChild(seasonsBar);
      }

      const epList = document.createElement('div');
      epList.className = 'details-episodes-list';
      filtered.forEach((ep, epIdx) => {
        const isWatched = App.WatchedStore.isWatched(item, ep);
        const epProg = App.ProgressStore.getEpisodeProgress(item, ep);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `episode-btn focusable${isWatched ? ' is-watched' : ''}`;
        btn.dataset.focusZone = 'details';
        const thumbSrc = ep.thumb || item.backdrop || item.logo || '';
        const epCode = `T${App.escapeHtml(ep.season)} · E${String(ep.episodeNum).padStart(2, '0')}`;

        btn.innerHTML = `
          <div class="episode-btn__thumb-wrap">
            ${thumbSrc ? `<img class="episode-btn__img" src="${App.escapeHtml(thumbSrc)}" alt="${App.escapeHtml(ep.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <div class="episode-btn__fallback" ${thumbSrc ? 'hidden' : ''}>${epCode}</div>
            ${isWatched ? '<span class="watched-badge">✓ Assistido</span>' : ''}
            ${epProg ? `<div class="ep-progress-bar"><div class="ep-progress-fill" style="width:${epProg.pct}%"></div></div>` : ''}
          </div>
          <div class="episode-btn__body">
            <span class="episode-btn__num">${epCode}</span>
            <span class="episode-btn__title">${App.escapeHtml(ep.title)}</span>
          </div>
        `;

        const imgEl = btn.querySelector('.episode-btn__img');
        const fallbackEl = btn.querySelector('.episode-btn__fallback');
        if (imgEl && fallbackEl) {
          imgEl.addEventListener('error', () => {
            imgEl.hidden = true;
            fallbackEl.hidden = false;
          });
        }

        btn.addEventListener('click', () => {
          App.MediaPlayer.open(
            { ...item, title: `${item.title} — ${ep.title}` },
            ep.url,
            { seriesItem: item, episodes: filtered, episodeIndex: epIdx }
          );
        });
        epList.appendChild(btn);
      });
      container.appendChild(epList);
    };

    renderList();
  }

  function syncDetailsHeaderMeta(item) {
    const typeLabel = item.type === 'live' ? 'Canal Ao Vivo' : item.type === 'movie' ? 'Filme' : 'Série';
    const metaParts = [typeLabel, item.genre || item.group];
    if (item.year) metaParts.push(item.year);
    if (item.duration) metaParts.push(item.duration);
    if (item.resolution) metaParts.push(item.resolution);
    $('details-meta').textContent = metaParts.filter(Boolean).join(' · ');

    const imdbEl = $('details-imdb');
    if (imdbEl) {
      if (item.rating) {
        imdbEl.textContent = `★ IMDb ${item.rating}`;
        imdbEl.hidden = false;
      } else {
        imdbEl.hidden = true;
      }
    }
  }

  async function openDetailsModal(item) {
    if (!item) return;
    if (App.AppState.view !== 'details') {
      App.AppState.previousView = App.AppState.view;
      App.AppState.lastFocusBeforeDetails = App.NavManager.currentFocusEl;
    }
    App.AppState.selectedDetailsItem = item;

    const originEl = $('details-origin-label');
    if (originEl) {
      const typeTitle = item.type === 'series' ? 'Série' : item.type === 'movie' ? 'Filme' : 'Canal Ao Vivo';
      originEl.textContent = item.group ? `${typeTitle} · ${item.group}` : typeTitle;
    }

    const img = $('details-image');
    const posterWrap = $('details-poster-wrap');
    const posterEl = $('details-poster');
    const backdropSrc = item.backdrop || item.logo || '';
    const coverSrc = item.logo || item.backdrop || '';

    if (backdropSrc) {
      img.hidden = false;
      img.onerror = () => {
        img.hidden = true;
      };
      img.src = backdropSrc;
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
    img.alt = item.title;

    if (coverSrc) {
      posterWrap.hidden = false;
      posterEl.classList.toggle('details-poster--logo', Boolean(item.isLogo));
      posterEl.onerror = () => {
        posterWrap.hidden = true;
      };
      posterEl.src = coverSrc;
      posterEl.alt = item.title;
    } else {
      posterWrap.hidden = true;
      posterEl.removeAttribute('src');
    }

    syncDetailsHeaderMeta(item);
    syncDetailsFavButton(item);
    syncDetailsPlayButton(item);
    $('details-title').textContent = item.title;
    $('details-desc').textContent = item.description || 'Sem descrição detalhada.';

    const epgBox = $('details-epg-box');
    const episodesBox = $('details-episodes');
    episodesBox.hidden = true;
    episodesBox.innerHTML = '';

    if (item.type === 'live') {
      const { now, next } = App.EPGStore.getNowAndNext(item);
      epgBox.hidden = false;
      $('details-epg-now').textContent = now ? `${now.title} (${App.formatTimeHM(now.start)} – ${App.formatTimeHM(now.stop)})` : 'Transmissão Ao Vivo';
      $('details-epg-next').textContent = next ? `${next.title} (${App.formatTimeHM(next.start)} – ${App.formatTimeHM(next.stop)})` : 'Sem informação seguinte';
    } else {
      epgBox.hidden = true;
    }

    // Abre janela dedicada em tela cheia (#view-details)
    const detailsPageEl = $('view-details').querySelector('.details-page');
    if (detailsPageEl) {
      detailsPageEl.classList.toggle('details-page--series', item.type === 'series');
    }
    App.AppState.view = 'details';
    $('app-shell').dataset.view = 'details';
    $('view-home').hidden = true;
    $('view-catalog').hidden = true;
    $('view-epg').hidden = true;
    $('view-search').hidden = true;
    $('view-details').hidden = false;
    $('main-content').scrollTop = 0;
    $('top-nav').classList.remove('is-scrolled');
    App.triggerViewEnterAnimation($('view-details'));
    App.NavManager.focusElement($('btn-details-play'));

    const xtreamCfg = item._xtreamConfig || App.AppState.activeXtreamConfig;

    // Se for filme Xtream Codes, busca sinopse completa e IMDb via get_vod_info
    if (item.type === 'movie' && item.streamId && xtreamCfg && !item._metaLoaded) {
      if (!item.hasPlot) {
        $('details-desc').textContent = 'Carregando sinopse do filme...';
      }
      App.enrichItemMetadata(item).then(() => {
        if (App.AppState.selectedDetailsItem !== item || App.AppState.view !== 'details') return;
        syncDetailsHeaderMeta(item);
        $('details-desc').textContent = item.description || 'Sinopse indisponível no servidor para este filme.';
      });
      return;
    }

    // Se a série já possui episódios em cache/catálogo padrão
    if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length) {
      renderEpisodesSelector(episodesBox, item, item.episodes);
      return;
    }

    // Se for série Xtream Codes, busca episódios, sinopse e IMDb dinamicamente
    if (item.type === 'series' && item.seriesId && xtreamCfg) {
      const loadEpisodes = async () => {
        episodesBox.hidden = false;
        episodesBox.innerHTML = '<span class="source-item__meta">Carregando episódios...</span>';
        try {
          const info = await App.XtreamClient.fetchSeriesEpisodes(xtreamCfg, item.seriesId);
          if (App.AppState.selectedDetailsItem !== item || App.AppState.view !== 'details') return;
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
            $('details-desc').textContent = info.plot;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          item._metaLoaded = true;
          App.MetadataCache.put(item);
          syncDetailsHeaderMeta(item);

          if (info.episodes.length) {
            item.episodes = info.episodes;
            renderEpisodesSelector(episodesBox, item, info.episodes);
          } else {
            episodesBox.innerHTML = '<span class="source-item__meta">Nenhum episódio disponível para esta série no servidor.</span>';
          }
        } catch (err) {
          if (App.AppState.selectedDetailsItem !== item || App.AppState.view !== 'details') return;
          const reason = err && err.message ? err.message : 'Erro de conexão';
          episodesBox.innerHTML = `
            <span class="source-item__meta" style="color: #FF6961;">Erro ao carregar episódios: ${App.escapeHtml(reason)}</span>
            <div>
              <button type="button" id="btn-retry-episodes" class="btn btn--glass btn--sm focusable" data-focus-zone="details">Tentar novamente</button>
            </div>
          `;
          const retryBtn = $('btn-retry-episodes');
          if (retryBtn) {
            retryBtn.addEventListener('click', loadEpisodes);
          }
        }
      };
      loadEpisodes();
    }
  }

  function closeDetailsView() {
    if (App.AppState.view !== 'details') return;
    const prev = App.AppState.previousView && App.AppState.previousView !== 'details' ? App.AppState.previousView : 'home';
    App.AppState.view = prev;
    $('app-shell').dataset.view = prev;

    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === prev);
    });

    $('view-details').hidden = true;
    $('view-home').hidden = prev !== 'home';
    $('view-catalog').hidden = !['live', 'movies', 'series'].includes(prev);
    $('view-epg').hidden = prev !== 'epg';
    $('view-search').hidden = prev !== 'search';

    const targetEl = prev === 'home'
      ? $('view-home')
      : prev === 'epg'
        ? $('view-epg')
        : prev === 'search'
          ? $('view-search')
          : $('view-catalog');

    if (prev === 'home') {
      App.renderHomeCarousels();
    }

    App.triggerViewEnterAnimation(targetEl);

    if (App.AppState.lastFocusBeforeDetails && document.contains(App.AppState.lastFocusBeforeDetails) && !App.AppState.lastFocusBeforeDetails.closest('[hidden]')) {
      App.NavManager.focusElement(App.AppState.lastFocusBeforeDetails);
    } else {
      App.NavManager.focusFirstInView();
    }
  }

  function openSourcesModal() {
    App.AppState.lastFocusBeforeModal = App.NavManager.currentFocusEl;
    App.SourceManager.renderSavedList();
    App.SourceManager.setFeedback('');
    $('modal-sources').hidden = false;
    App.NavManager.focusElement($('btn-close-sources'));
  }

  function openExitModal() {
    App.AppState.lastFocusBeforeModal = App.NavManager.currentFocusEl;
    $('modal-exit').hidden = false;
    App.NavManager.focusElement($('btn-exit-cancel'));
  }

  function closeAllModals(restoreFocus = true) {
    if (TVKeyboard.isOpen) {
      TVKeyboard.close(true);
    }
    if (PinModal.isOpen) {
      PinModal.close(false);
    }
    $('modal-sources').hidden = true;
    $('modal-exit').hidden = true;
    $('modal-themes').hidden = true;
    $('modal-organize-cats').hidden = true;
    $('modal-settings').hidden = true;
    $('modal-parental-cats').hidden = true;

    if (restoreFocus && App.AppState.lastFocusBeforeModal && document.contains(App.AppState.lastFocusBeforeModal) && !App.AppState.lastFocusBeforeModal.closest('[hidden]')) {
      App.NavManager.focusElement(App.AppState.lastFocusBeforeModal);
    }
  }

  Object.assign(App, {
    TVKeyboard, isAnyModalOpen, getActiveModal, refreshViewsAfterParentalChange,
    PinModal, renderSettingsModal, openSettingsModal, renderParentalCatsList,
    openParentalCatsModal, syncHeroFavButton, syncDetailsFavButton, updateCardFavoriteBadges,
    toggleFavoriteWithFeedback, openThemesModal, renderOrganizeCatsList, syncAfterCategoryOrganize,
    openOrganizeCatsModal, syncDetailsPlayButton, renderEpisodesSelector, syncDetailsHeaderMeta,
    openDetailsModal, closeDetailsView, openSourcesModal, openExitModal,
    closeAllModals
  });
})(window.LuminUs = window.LuminUs || {});
