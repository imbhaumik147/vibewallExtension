/**
 * Lock Screen Controller for lock.html
 */

(function () {
  const MAX_ATTEMPTS = 5;
  const COOLDOWN_SECONDS = 15;

  let failedAttempts = 0;
  let cooldownTimer = null;

  const isExtension = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;

  function applyBackground(wallpaper) {
    const bgEl = document.getElementById('lock-bg-blur');
    if (!bgEl) return;
    let url = 'assets/wallpapers/wallpaper1.jpg';
    if (wallpaper) {
      if (wallpaper.type === 'custom' && wallpaper.customData) {
        url = wallpaper.customData;
      } else if (wallpaper.value) {
        url = wallpaper.value;
      }
    }
    bgEl.style.backgroundImage = `url("${url}")`;
  }

  function showError(message) {
    const errEl = document.getElementById('lock-error-msg');
    const card = document.getElementById('lock-card');
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.add('visible');
    }
    if (card) {
      card.classList.remove('shake');
      void card.offsetWidth; // trigger reflow for repeated shake
      card.classList.add('shake');
    }
  }

  function clearError() {
    const errEl = document.getElementById('lock-error-msg');
    if (errEl) {
      errEl.classList.remove('visible');
      errEl.textContent = '';
    }
  }

  function startCooldown() {
    const submitBtn = document.getElementById('lock-submit-btn');
    const input = document.getElementById('lock-password-input');
    let remaining = COOLDOWN_SECONDS;

    if (submitBtn) submitBtn.disabled = true;
    if (input) input.disabled = true;

    const updateText = () => {
      showError(`Too many incorrect attempts. Try again in ${remaining}s.`);
    };
    updateText();

    cooldownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(cooldownTimer);
        cooldownTimer = null;
        failedAttempts = 0;
        if (submitBtn) submitBtn.disabled = false;
        if (input) {
          input.disabled = false;
          input.focus();
        }
        clearError();
      } else {
        updateText();
      }
    }, 1000);
  }

  async function initLockScreen() {
    const passwordInput = document.getElementById('lock-password-input');
    const form = document.getElementById('lock-form');
    const toggleVisBtn = document.getElementById('lock-toggle-visibility');
    const submitBtn = document.getElementById('lock-submit-btn');
    const hintArea = document.getElementById('lock-hint-area');
    const hintToggle = document.getElementById('lock-hint-toggle');
    const hintText = document.getElementById('lock-hint-text');

    if (toggleVisBtn && passwordInput) {
      toggleVisBtn.addEventListener('click', () => {
        const nextType = passwordInput.type === 'password' ? 'text' : 'password';
        passwordInput.type = nextType;
        passwordInput.focus();
      });
    }

    if (hintToggle && hintText) {
      hintToggle.addEventListener('click', () => {
        const isShown = hintText.classList.toggle('visible');
        hintToggle.textContent = isShown ? 'Hide Password Hint' : 'Show Password Hint';
      });
    }

    // Load initial lock status & wallpaper
    if (isExtension) {
      chrome.runtime.sendMessage({ type: 'VIBEWALL_GET_LOCK_STATUS' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          applyBackground(null);
          return;
        }
        if (!res.locked) {
          window.location.replace(chrome.runtime.getURL('newtab.html'));
          return;
        }
        applyBackground(res.wallpaper);
        if (res.hint && hintArea && hintText) {
          hintText.textContent = `Hint: ${res.hint}`;
          hintArea.style.display = 'flex';
        }
      });
    } else if (window.StorageManager && window.LockCrypto) {
      const settings = await window.StorageManager.getSettings();
      applyBackground(settings.wallpaper);
      const locked = window.LockCrypto.isLockConfigured(settings.lock) && !(await window.LockCrypto.isSessionUnlocked(settings.lock));
      if (!locked) {
        window.location.replace('newtab.html');
        return;
      }
      if (settings.lock && settings.lock.hint && hintArea && hintText) {
        hintText.textContent = `Hint: ${settings.lock.hint}`;
        hintArea.style.display = 'flex';
      }
    }

    if (passwordInput) {
      passwordInput.focus();
      passwordInput.addEventListener('input', clearError);
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (cooldownTimer) return;

        const password = passwordInput ? passwordInput.value : '';
        if (!password) {
          showError('Please enter your password.');
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Verifying...';
        }

        try {
          if (isExtension) {
            const resp = await new Promise((resolve) => {
              chrome.runtime.sendMessage({ type: 'VIBEWALL_VERIFY_AND_UNLOCK', password }, (r) => {
                if (chrome.runtime.lastError) {
                  resolve({ ok: false, error: 'Extension error. Please try again.' });
                } else {
                  resolve(r || { ok: false, error: 'Verification failed.' });
                }
              });
            });

            if (resp.ok) {
              window.location.replace(resp.redirectUrl || chrome.runtime.getURL('newtab.html'));
              return;
            }
          } else {
            const settings = await window.StorageManager.getSettings();
            const valid = await window.LockCrypto.verifyPassword(
              password,
              settings.lock.salt,
              settings.lock.passwordHash
            );
            if (valid) {
              await window.LockCrypto.setSessionUnlocked(true, settings.lock);
              window.location.replace('newtab.html');
              return;
            }
          }

          // Incorrect password
          failedAttempts += 1;
          if (passwordInput) {
            passwordInput.value = '';
            passwordInput.focus();
          }

          if (failedAttempts >= MAX_ATTEMPTS) {
            startCooldown();
          } else {
            const left = MAX_ATTEMPTS - failedAttempts;
            showError(`Incorrect password (${left} ${left === 1 ? 'attempt' : 'attempts'} left before cooldown).`);
          }
        } finally {
          if (submitBtn && !cooldownTimer) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Unlock Chrome';
          }
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLockScreen);
  } else {
    initLockScreen();
  }
})();
