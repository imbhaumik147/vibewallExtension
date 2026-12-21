/**
 * Customize Drawer Controller for Aura Tab
 * Manages the right-side sliding panel, live input bindings,
 * section tabs, preset pickers, and settings persistence.
 */

const CustomizeDrawer = {
  drawerEl: null,
  backdropEl: null,
  toggleBtn: null,
  closeBtn: null,
  settings: null,
  onUpdateCallback: null,

  init(settings, onUpdate) {
    this.settings = settings;
    this.onUpdateCallback = onUpdate;

    this.drawerEl = document.getElementById('customize-drawer');
    this.backdropEl = document.getElementById('customize-backdrop');
    this.toggleBtn = document.getElementById('customize-toggle-btn');
    this.closeBtn = document.getElementById('customize-close-btn');

    this.bindDrawerToggles();
    this.populateControls();
    this.bindControlEvents();
  },

  open() {
    if (this.drawerEl) this.drawerEl.classList.add('open');
    if (this.backdropEl) this.backdropEl.classList.add('open');
    if (this.toggleBtn) this.toggleBtn.classList.add('active');
  },

  close() {
    if (this.drawerEl) this.drawerEl.classList.remove('open');
    if (this.backdropEl) this.backdropEl.classList.remove('open');
    if (this.toggleBtn) this.toggleBtn.classList.remove('active');
  },

  toggle() {
    if (this.drawerEl && this.drawerEl.classList.contains('open')) {
      this.close();
    } else {
      this.open();
    }
  },

  bindDrawerToggles() {
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => this.openPage('page-wallpaper'));
    }

    const todoBtn = document.getElementById('trigger-todo-btn');
    if (todoBtn) {
      todoBtn.addEventListener('click', () => this.openPage('page-tasks'));
    }

    const notesBtn = document.getElementById('trigger-notes-btn');
    if (notesBtn) {
      notesBtn.addEventListener('click', () => this.openPage('page-notes'));
    }

    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.close());
    }

    if (this.backdropEl) {
      this.backdropEl.addEventListener('click', () => this.close());
    }

    // ESC to close drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.drawerEl && this.drawerEl.classList.contains('open')) {
        this.close();
      }
    });

    // Navigation section tabs
    const tabBtns = document.querySelectorAll('.drawer-nav-tab');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetSection = btn.getAttribute('data-target');
        this.switchPage(targetSection);
      });
    });
  },

  switchPage(targetSectionId) {
    const tabBtns = document.querySelectorAll('.drawer-nav-tab');
    tabBtns.forEach(b => {
      if (b.getAttribute('data-target') === targetSectionId) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    const sections = document.querySelectorAll('.drawer-section');
    sections.forEach(sec => {
      if (sec.id === targetSectionId) {
        sec.classList.add('active');
      } else {
        sec.classList.remove('active');
      }
    });
  },

  openPage(pageId) {
    this.open();
    this.switchPage(pageId);
  },

  populateControls() {
    const s = this.settings;

    // Wallpaper controls
    const opacitySlider = document.getElementById('setting-overlay-opacity');
    const opacityVal = document.getElementById('val-overlay-opacity');
    if (opacitySlider && opacityVal) {
      opacitySlider.value = Math.round((s.wallpaper.overlayOpacity || 0.35) * 100);
      opacityVal.textContent = `${opacitySlider.value}%`;
    }

    const blurSlider = document.getElementById('setting-wallpaper-blur');
    const blurVal = document.getElementById('val-wallpaper-blur');
    if (blurSlider && blurVal) {
      blurSlider.value = s.wallpaper.blur || 0;
      blurVal.textContent = `${blurSlider.value}px`;
    }

    const fitSelect = document.getElementById('setting-wallpaper-fit');
    if (fitSelect) {
      fitSelect.value = s.wallpaper.fitMode || 'cover';
    }

    this.highlightActiveWallpaperThumbnail();

    // Clock controls
    const clockToggle = document.getElementById('setting-clock-enabled');
    if (clockToggle) clockToggle.checked = s.clock.enabled;

    const clock1224 = document.getElementById('setting-clock-format');
    if (clock1224) clock1224.value = s.clock.format || '12h';

    const clockSec = document.getElementById('setting-clock-seconds');
    if (clockSec) clockSec.checked = !!s.clock.showSeconds;

    const clockDate = document.getElementById('setting-clock-date');
    if (clockDate) clockDate.checked = s.clock.showDate !== false;

    this.highlightActiveClockStyle();

    // Search controls
    const searchToggle = document.getElementById('setting-search-enabled');
    if (searchToggle) searchToggle.checked = s.search.enabled;

    // Shortcut controls
    const shortcutToggle = document.getElementById('setting-shortcuts-enabled');
    if (shortcutToggle) shortcutToggle.checked = s.shortcuts.enabled;

    // Appearance controls
    const glassOpacitySlider = document.getElementById('setting-glass-opacity');
    const glassOpacityVal = document.getElementById('val-glass-opacity');
    if (glassOpacitySlider && glassOpacityVal) {
      glassOpacitySlider.value = Math.round((s.appearance.glassOpacity || 0.12) * 100);
      glassOpacityVal.textContent = `${glassOpacitySlider.value}%`;
    }

    const glassBlurSlider = document.getElementById('setting-glass-blur');
    const glassBlurVal = document.getElementById('val-glass-blur');
    if (glassBlurSlider && glassBlurVal) {
      glassBlurSlider.value = s.appearance.glassBlur || 16;
      glassBlurVal.textContent = `${glassBlurSlider.value}px`;
    }

    const textPrimaryPicker = document.getElementById('setting-text-primary-color');
    if (textPrimaryPicker) {
      textPrimaryPicker.value = s.appearance.textPrimaryColor || '#ffffff';
    }

    const accentPicker = document.getElementById('setting-accent-color');
    if (accentPicker) {
      accentPicker.value = s.appearance.accentColor || '#ffffff';
    }

    // Security / Lock controls
    this.populateSecurityControls();
  },

  populateSecurityControls() {
    const lock = (this.settings && this.settings.lock) || {};
    const isProtected = window.LockCrypto && window.LockCrypto.isLockConfigured(lock);

    const badge = document.getElementById('security-status-badge');
    const desc = document.getElementById('security-status-desc');
    const setupForm = document.getElementById('security-setup-form');
    const activeControls = document.getElementById('security-active-controls');
    const triggerLockBtn = document.getElementById('trigger-lock-btn');
    const lockModeSelect = document.getElementById('setting-lock-mode');
    const lockModeSetupSelect = document.getElementById('setting-lock-mode-setup');
    const autoLockSelect = document.getElementById('setting-lock-autolock');
    const changeHintInput = document.getElementById('security-change-hint');

    const currentMode = (lock.mode === 'session') ? 'session' : 'boot';

    if (badge) {
      badge.textContent = isProtected ? 'Protected' : 'Off';
      badge.className = `security-badge ${isProtected ? 'active' : 'inactive'}`;
    }
    if (desc) {
      if (!isProtected) {
        desc.textContent = 'Require password when Chrome opens';
      } else {
        desc.textContent = currentMode === 'boot'
          ? 'Unlocks once per PC boot (until restart)'
          : 'Password required every time Chrome opens';
      }
    }
    if (setupForm) setupForm.style.display = isProtected ? 'none' : 'flex';
    if (activeControls) activeControls.style.display = isProtected ? 'flex' : 'none';
    if (triggerLockBtn) triggerLockBtn.style.display = isProtected ? 'inline-flex' : 'none';
    if (lockModeSelect) lockModeSelect.value = currentMode;
    if (lockModeSetupSelect) lockModeSetupSelect.value = currentMode;
    if (autoLockSelect) autoLockSelect.value = String(lock.autoLockMinutes || 0);
    if (changeHintInput) changeHintInput.value = lock.hint || '';
  },

  highlightActiveWallpaperThumbnail() {
    const thumbs = document.querySelectorAll('.wallpaper-thumb-option');
    thumbs.forEach(thumb => {
      const path = thumb.getAttribute('data-path');
      if (this.settings.wallpaper.type === 'default' && this.settings.wallpaper.value === path) {
        thumb.classList.add('selected');
      } else {
        thumb.classList.remove('selected');
      }
    });

    const customStatus = document.getElementById('custom-wallpaper-status');
    if (customStatus) {
      if (this.settings.wallpaper.type === 'custom') {
        customStatus.textContent = 'Custom Wallpaper Active';
        customStatus.style.display = 'block';
      } else {
        customStatus.style.display = 'none';
      }
    }
  },

  highlightActiveClockStyle() {
    const styleCards = document.querySelectorAll('.clock-style-option');
    const activeStyle = parseInt(this.settings.clock.style, 10) || 1;
    styleCards.forEach(card => {
      const styleId = parseInt(card.getAttribute('data-style'), 10);
      if (styleId === activeStyle) {
        card.classList.add('selected');
      } else {
        card.classList.remove('selected');
      }
    });
  },

  bindControlEvents() {
    // Wallpaper gallery selection
    const thumbs = document.querySelectorAll('.wallpaper-thumb-option');
    thumbs.forEach(thumb => {
      thumb.addEventListener('click', () => {
        const path = thumb.getAttribute('data-path');
        this.settings.wallpaper.type = 'default';
        this.settings.wallpaper.value = path;
        delete this.settings.wallpaper.customData;
        this.highlightActiveWallpaperThumbnail();
        this.triggerUpdate();
      });
    });

    // Custom Wallpaper Upload
    const uploadInput = document.getElementById('wallpaper-file-input');
    const uploadBtn = document.getElementById('btn-upload-wallpaper');
    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener('click', () => uploadInput.click());

      uploadInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          try {
            uploadBtn.textContent = 'Processing...';
            const base64 = await window.WallpaperManager.processUploadedFile(file);
            this.settings.wallpaper.type = 'custom';
            this.settings.wallpaper.customData = base64;
            this.settings.wallpaper.fitMode = 'stretch'; // Auto-fit full custom image with 0% cutting!
            const fitSelect = document.getElementById('setting-wallpaper-fit');
            if (fitSelect) fitSelect.value = 'stretch';
            this.highlightActiveWallpaperThumbnail();
            this.triggerUpdate();
          } catch (err) {
            alert(err.message || 'Error uploading wallpaper');
          } finally {
            uploadBtn.innerHTML = `
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              Upload Custom Image
            `;
            uploadInput.value = '';
          }
        }
      });
    }

    // Reset Wallpaper Button
    const resetWallpaperBtn = document.getElementById('btn-reset-wallpaper');
    if (resetWallpaperBtn) {
      resetWallpaperBtn.addEventListener('click', async () => {
        this.settings.wallpaper.type = 'default';
        this.settings.wallpaper.value = 'assets/wallpapers/wallpaper1.jpg';
        this.settings.wallpaper.fitMode = 'cover';
        delete this.settings.wallpaper.customData;
        await window.StorageManager.clearCustomWallpaper();
        this.highlightActiveWallpaperThumbnail();
        this.triggerUpdate();
      });
    }

    // Overlay Opacity
    const opacitySlider = document.getElementById('setting-overlay-opacity');
    const opacityVal = document.getElementById('val-overlay-opacity');
    if (opacitySlider) {
      opacitySlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.settings.wallpaper.overlayOpacity = val / 100;
        if (opacityVal) opacityVal.textContent = `${val}%`;
        window.WallpaperManager.apply(this.settings.wallpaper);
      });
      opacitySlider.addEventListener('change', () => this.triggerUpdate());
    }

    // Wallpaper Blur
    const blurSlider = document.getElementById('setting-wallpaper-blur');
    const blurVal = document.getElementById('val-wallpaper-blur');
    if (blurSlider) {
      blurSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.settings.wallpaper.blur = val;
        if (blurVal) blurVal.textContent = `${val}px`;
        window.WallpaperManager.apply(this.settings.wallpaper);
      });
      blurSlider.addEventListener('change', () => this.triggerUpdate());
    }

    const fitSelect = document.getElementById('setting-wallpaper-fit');
    if (fitSelect) {
      fitSelect.addEventListener('change', (e) => {
        this.settings.wallpaper.fitMode = e.target.value;
        window.WallpaperManager.apply(this.settings.wallpaper);
        this.triggerUpdate();
      });
    }

    // Clock Style Selection
    const clockStyles = document.querySelectorAll('.clock-style-option');
    clockStyles.forEach(opt => {
      opt.addEventListener('click', () => {
        const st = parseInt(opt.getAttribute('data-style'), 10);
        this.settings.clock.style = st;
        this.highlightActiveClockStyle();
        window.ClockManager.updateConfig(this.settings.clock);
        this.triggerUpdate();
      });
    });

    // Clock toggles
    const clockToggle = document.getElementById('setting-clock-enabled');
    if (clockToggle) {
      clockToggle.addEventListener('change', (e) => {
        this.settings.clock.enabled = e.target.checked;
        window.ClockManager.updateConfig(this.settings.clock);
        this.triggerUpdate();
      });
    }

    const clock1224 = document.getElementById('setting-clock-format');
    if (clock1224) {
      clock1224.addEventListener('change', (e) => {
        this.settings.clock.format = e.target.value;
        window.ClockManager.updateConfig(this.settings.clock);
        this.triggerUpdate();
      });
    }

    const clockSec = document.getElementById('setting-clock-seconds');
    if (clockSec) {
      clockSec.addEventListener('change', (e) => {
        this.settings.clock.showSeconds = e.target.checked;
        window.ClockManager.updateConfig(this.settings.clock);
        this.triggerUpdate();
      });
    }

    const clockDate = document.getElementById('setting-clock-date');
    if (clockDate) {
      clockDate.addEventListener('change', (e) => {
        this.settings.clock.showDate = e.target.checked;
        window.ClockManager.updateConfig(this.settings.clock);
        this.triggerUpdate();
      });
    }

    // Search Toggle
    const searchToggle = document.getElementById('setting-search-enabled');
    if (searchToggle) {
      searchToggle.addEventListener('change', (e) => {
        this.settings.search.enabled = e.target.checked;
        window.SearchManager.apply(this.settings.search);
        this.triggerUpdate();
      });
    }

    // Shortcuts Toggle
    const shortcutToggle = document.getElementById('setting-shortcuts-enabled');
    if (shortcutToggle) {
      shortcutToggle.addEventListener('change', (e) => {
        this.settings.shortcuts.enabled = e.target.checked;
        window.ShortcutsManager.apply(this.settings.shortcuts);
        this.triggerUpdate();
      });
    }

    // Appearance Controls
    const glassOpacitySlider = document.getElementById('setting-glass-opacity');
    const glassOpacityVal = document.getElementById('val-glass-opacity');
    if (glassOpacitySlider) {
      glassOpacitySlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.settings.appearance.glassOpacity = val / 100;
        if (glassOpacityVal) glassOpacityVal.textContent = `${val}%`;
        this.applyAppearanceVariables();
      });
      glassOpacitySlider.addEventListener('change', () => this.triggerUpdate());
    }

    const glassBlurSlider = document.getElementById('setting-glass-blur');
    const glassBlurVal = document.getElementById('val-glass-blur');
    if (glassBlurSlider) {
      glassBlurSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.settings.appearance.glassBlur = val;
        if (glassBlurVal) glassBlurVal.textContent = `${val}px`;
        this.applyAppearanceVariables();
      });
      glassBlurSlider.addEventListener('change', () => this.triggerUpdate());
    }

    // Text Primary Color Picker
    const textPrimaryPicker = document.getElementById('setting-text-primary-color');
    const resetTextPrimaryBtn = document.getElementById('btn-reset-text-primary');
    if (textPrimaryPicker) {
      textPrimaryPicker.addEventListener('input', (e) => {
        this.settings.appearance.textPrimaryColor = e.target.value;
        this.applyAppearanceVariables();
      });
      textPrimaryPicker.addEventListener('change', () => this.triggerUpdate());
    }
    if (resetTextPrimaryBtn) {
      resetTextPrimaryBtn.addEventListener('click', () => {
        this.settings.appearance.textPrimaryColor = '#ffffff';
        if (textPrimaryPicker) textPrimaryPicker.value = '#ffffff';
        this.applyAppearanceVariables();
        this.triggerUpdate();
      });
    }

    // Main Accent Color Picker
    const accentPicker = document.getElementById('setting-accent-color');
    const resetAccentBtn = document.getElementById('btn-reset-accent-color');
    if (accentPicker) {
      accentPicker.addEventListener('input', (e) => {
        this.settings.appearance.accentColor = e.target.value;
        this.applyAppearanceVariables();
      });
      accentPicker.addEventListener('change', () => this.triggerUpdate());
    }
    if (resetAccentBtn) {
      resetAccentBtn.addEventListener('click', () => {
        this.settings.appearance.accentColor = '#ffffff';
        if (accentPicker) accentPicker.value = '#ffffff';
        this.applyAppearanceVariables();
        this.triggerUpdate();
      });
    }

    // Weather Controls
    const weatherToggle = document.getElementById('setting-weather-enabled');
    if (weatherToggle) {
      weatherToggle.checked = this.settings.weather.enabled !== false;
      weatherToggle.addEventListener('change', (e) => {
        this.settings.weather.enabled = e.target.checked;
        if (window.WeatherManager) window.WeatherManager.apply(this.settings.weather);
        this.triggerUpdate();
      });
    }

    const weatherCityInput = document.getElementById('setting-weather-city-input');
    const saveWeatherCityBtn = document.getElementById('btn-save-weather-city');
    if (weatherCityInput && saveWeatherCityBtn) {
      weatherCityInput.value = this.settings.weather.customCity || '';
      saveWeatherCityBtn.addEventListener('click', async () => {
        const cityVal = weatherCityInput.value.trim();
        saveWeatherCityBtn.textContent = 'Saving...';
        try {
          if (!cityVal) {
            this.settings.weather.customCity = '';
            this.settings.weather.lat = null;
            this.settings.weather.lon = null;
            this.settings.weather.lastFetched = 0;
            if (window.WeatherManager) await window.WeatherManager.fetchWeather();
          } else {
            const geo = await window.WeatherManager.geocodeCity(cityVal);
            this.settings.weather.customCity = cityVal;
            this.settings.weather.city = geo.name;
            this.settings.weather.lat = geo.lat;
            this.settings.weather.lon = geo.lon;
            this.settings.weather.lastFetched = 0;
            if (window.WeatherManager) await window.WeatherManager.fetchWeather();
          }
          this.triggerUpdate();
        } catch (err) {
          alert(err.message || 'Error locating that city');
        } finally {
          saveWeatherCityBtn.textContent = 'Save';
        }
      });
    }

    const weatherUnit = document.getElementById('setting-weather-unit');
    if (weatherUnit) {
      weatherUnit.value = this.settings.weather.unit || 'celsius';
      weatherUnit.addEventListener('change', (e) => {
        this.settings.weather.unit = e.target.value;
        this.settings.weather.lastFetched = 0;
        if (window.WeatherManager) window.WeatherManager.fetchWeather();
        this.triggerUpdate();
      });
    }

    // Toggle on-screen widget buttons
    const toggleScreenTodoBtn = document.getElementById('btn-toggle-screen-todo');
    if (toggleScreenTodoBtn) {
      toggleScreenTodoBtn.addEventListener('click', () => {
        this.settings.todo.showOnScreen = !this.settings.todo.showOnScreen;
        if (window.TodoManager) window.TodoManager.apply(this.settings.todo);
        this.triggerUpdate();
      });
    }

    const toggleScreenNotesBtn = document.getElementById('btn-toggle-screen-notes');
    if (toggleScreenNotesBtn) {
      toggleScreenNotesBtn.addEventListener('click', () => {
        this.settings.notes.showOnScreen = !this.settings.notes.showOnScreen;
        if (window.NotesManager) window.NotesManager.apply(this.settings.notes);
        this.triggerUpdate();
      });
    }

    // Auto-Arrange On-Screen Widgets button
    const arrangeWidgetsBtn = document.getElementById('btn-arrange-widgets');
    if (arrangeWidgetsBtn) {
      arrangeWidgetsBtn.addEventListener('click', () => {
        if (this.settings.todo) {
          delete this.settings.todo.position;
          if (this.settings.todo.goalsWidget) delete this.settings.todo.goalsWidget.position;
          if (Array.isArray(this.settings.todo.items)) {
            this.settings.todo.items.forEach(it => delete it.position);
          }
        }
        if (this.settings.notes) {
          delete this.settings.notes.position;
          if (Array.isArray(this.settings.notes.extraNotes)) {
            this.settings.notes.extraNotes.forEach(n => delete n.position);
          }
        }
        if (window.WidgetLayout) {
          window.WidgetLayout.arrangeWidgets(true);
        }
        this.triggerUpdate();
      });
    }

    // Reset All Settings button
    const resetAllBtn = document.getElementById('btn-reset-all-settings');
    if (resetAllBtn) {
      resetAllBtn.addEventListener('click', async () => {
        if (confirm('Reset all settings to default? (Your password lock setting will be kept.)')) {
          const preservedLock = this.settings.lock ? JSON.parse(JSON.stringify(this.settings.lock)) : undefined;
          this.settings = JSON.parse(JSON.stringify(window.DEFAULT_SETTINGS));
          if (preservedLock) {
            this.settings.lock = preservedLock;
          }
          await window.StorageManager.clearCustomWallpaper();
          this.populateControls();
          this.applyAppearanceVariables();
          this.triggerUpdate();
          location.reload();
        }
      });
    }

    // Security / Chrome Profile Lock Events
    this.bindSecurityEvents();
  },

  setSecurityFeedback(elId, message, type) {
    const el = document.getElementById(elId);
    if (!el) return;
    if (!message) {
      el.className = 'security-feedback';
      el.textContent = '';
      return;
    }
    el.textContent = message;
    el.className = `security-feedback ${type || 'error'}`;
  },

  async lockBrowserNow() {
    if (!window.LockCrypto || !window.LockCrypto.isLockConfigured(this.settings.lock)) {
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      chrome.runtime.sendMessage({ type: 'VIBEWALL_LOCK_NOW' }, (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          window.LockCrypto.setSessionUnlocked(false).then(() => {
            window.location.replace(chrome.runtime.getURL('lock.html'));
          });
        }
      });
    } else {
      await window.LockCrypto.setSessionUnlocked(false);
      window.location.replace('lock.html');
    }
  },

  bindSecurityEvents() {
    // Password eye visibility toggles
    document.querySelectorAll('.security-eye-btn[data-toggle-input]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inputId = btn.getAttribute('data-toggle-input');
        const input = document.getElementById(inputId);
        if (input) {
          input.type = input.type === 'password' ? 'text' : 'password';
        }
      });
    });

    // Quick header Lock button & Security tab Lock Now button
    const headerLockBtn = document.getElementById('trigger-lock-btn');
    if (headerLockBtn) {
      headerLockBtn.addEventListener('click', () => this.lockBrowserNow());
    }
    const panelLockBtn = document.getElementById('btn-lock-browser-now');
    if (panelLockBtn) {
      panelLockBtn.addEventListener('click', () => this.lockBrowserNow());
    }

    // Setup password form
    const setupForm = document.getElementById('security-setup-form');
    if (setupForm) {
      setupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        this.setSecurityFeedback('security-setup-feedback', '');

        const passEl = document.getElementById('security-setup-password');
        const confirmEl = document.getElementById('security-setup-confirm');
        const hintEl = document.getElementById('security-setup-hint');
        const password = passEl ? passEl.value : '';
        const confirmPass = confirmEl ? confirmEl.value : '';
        const hint = hintEl ? hintEl.value.trim() : '';

        if (password.length < 4) {
          this.setSecurityFeedback('security-setup-feedback', 'Password must be at least 4 characters.', 'error');
          return;
        }
        if (password !== confirmPass) {
          this.setSecurityFeedback('security-setup-feedback', 'Passwords do not match.', 'error');
          return;
        }

        try {
          const salt = window.LockCrypto.generateSalt();
          const passwordHash = await window.LockCrypto.hashPassword(password, salt);

          const modeEl = document.getElementById('setting-lock-mode-setup');
          const mode = (modeEl && modeEl.value === 'session') ? 'session' : 'boot';

          this.settings.lock = {
            enabled: true,
            mode,
            passwordHash,
            salt,
            hint,
            autoLockMinutes: (this.settings.lock && this.settings.lock.autoLockMinutes) || 0,
            updatedAt: Date.now()
          };

          // Keep current session unlocked so user isn't immediately kicked out
          await window.LockCrypto.setSessionUnlocked(true, this.settings.lock);
          this.triggerUpdate();

          setupForm.reset();
          this.populateSecurityControls();
          this.setSecurityFeedback('security-change-feedback', 'Password protection is now active.', 'success');
        } catch (err) {
          this.setSecurityFeedback('security-setup-feedback', err.message || 'Failed to enable password lock.', 'error');
        }
      });
    }

    // Lock frequency mode select
    const lockModeSelect = document.getElementById('setting-lock-mode');
    if (lockModeSelect) {
      lockModeSelect.addEventListener('change', async (e) => {
        if (!this.settings.lock) this.settings.lock = {};
        this.settings.lock.mode = e.target.value === 'session' ? 'session' : 'boot';
        this.settings.lock.updatedAt = Date.now();
        await window.LockCrypto.setSessionUnlocked(true, this.settings.lock);
        this.populateSecurityControls();
        this.triggerUpdate();
      });
    }

    // Auto-lock select
    const autoLockSelect = document.getElementById('setting-lock-autolock');
    if (autoLockSelect) {
      autoLockSelect.addEventListener('change', (e) => {
        if (!this.settings.lock) this.settings.lock = {};
        this.settings.lock.autoLockMinutes = parseInt(e.target.value, 10) || 0;
        this.settings.lock.updatedAt = Date.now();
        this.triggerUpdate();
      });
    }

    // Change password form
    const changeForm = document.getElementById('security-change-form');
    if (changeForm) {
      changeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        this.setSecurityFeedback('security-change-feedback', '');

        const currEl = document.getElementById('security-change-current');
        const newEl = document.getElementById('security-change-new');
        const confEl = document.getElementById('security-change-confirm');
        const hintEl = document.getElementById('security-change-hint');

        const currPass = currEl ? currEl.value : '';
        const newPass = newEl ? newEl.value : '';
        const confPass = confEl ? confEl.value : '';
        const hint = hintEl ? hintEl.value.trim() : '';

        const valid = await window.LockCrypto.verifyPassword(
          currPass,
          this.settings.lock.salt,
          this.settings.lock.passwordHash
        );
        if (!valid) {
          this.setSecurityFeedback('security-change-feedback', 'Current password is incorrect.', 'error');
          return;
        }
        if (newPass.length < 4) {
          this.setSecurityFeedback('security-change-feedback', 'New password must be at least 4 characters.', 'error');
          return;
        }
        if (newPass !== confPass) {
          this.setSecurityFeedback('security-change-feedback', 'New passwords do not match.', 'error');
          return;
        }

        try {
          const salt = window.LockCrypto.generateSalt();
          const passwordHash = await window.LockCrypto.hashPassword(newPass, salt);
          this.settings.lock.salt = salt;
          this.settings.lock.passwordHash = passwordHash;
          this.settings.lock.hint = hint;
          this.settings.lock.updatedAt = Date.now();

          this.triggerUpdate();
          if (currEl) currEl.value = '';
          if (newEl) newEl.value = '';
          if (confEl) confEl.value = '';
          this.setSecurityFeedback('security-change-feedback', 'Password updated successfully.', 'success');
        } catch (err) {
          this.setSecurityFeedback('security-change-feedback', err.message || 'Failed to update password.', 'error');
        }
      });
    }

    // Disable password form
    const disableForm = document.getElementById('security-disable-form');
    if (disableForm) {
      disableForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        this.setSecurityFeedback('security-disable-feedback', '');

        const currEl = document.getElementById('security-disable-current');
        const currPass = currEl ? currEl.value : '';

        const valid = await window.LockCrypto.verifyPassword(
          currPass,
          this.settings.lock.salt,
          this.settings.lock.passwordHash
        );
        if (!valid) {
          this.setSecurityFeedback('security-disable-feedback', 'Incorrect password. Cannot turn off lock.', 'error');
          return;
        }

        this.settings.lock = {
          enabled: false,
          mode: 'boot',
          passwordHash: '',
          salt: '',
          hint: '',
          autoLockMinutes: 0,
          updatedAt: Date.now()
        };
        await window.LockCrypto.setSessionUnlocked(false, this.settings.lock);
        this.triggerUpdate();

        if (currEl) currEl.value = '';
        this.setSecurityFeedback('security-change-feedback', '');
        this.setSecurityFeedback('security-disable-feedback', '');
        this.populateSecurityControls();
      });
    }
  },

  applyAppearanceVariables() {
    const root = document.documentElement;
    const a = this.settings.appearance;
    root.style.setProperty('--glass-opacity', a.glassOpacity || 0.12);
    root.style.setProperty('--glass-blur', `${a.glassBlur || 16}px`);
    if (a.textPrimaryColor) {
      root.style.setProperty('--text-primary', a.textPrimaryColor);
    }
    if (a.accentColor) {
      root.style.setProperty('--accent-color', a.accentColor);
    }
  },

  triggerUpdate() {
    if (this.onUpdateCallback) {
      this.onUpdateCallback(this.settings);
    }
  }
};

window.CustomizeDrawer = CustomizeDrawer;
