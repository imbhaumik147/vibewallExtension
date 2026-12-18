/**
 * Cryptographic & Session/Boot Lock Helper for VibeWall
 * Usable in both Extension pages (newtab.html, lock.html) and MV3 Service Worker (background.js).
 * Uses PBKDF2-SHA256 (100,000 iterations) with a per-password 16-byte random salt.
 */

const LockCrypto = {
  PBKDF2_ITERATIONS: 100000,
  SESSION_KEY: 'vibewall_unlocked',
  BOOT_STATE_KEY: 'vibewall_boot_state',

  /**
   * Generate a cryptographically random 16-byte hex salt
   */
  generateSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  },

  /**
   * Hash password with salt using Web Crypto PBKDF2-SHA256
   */
  async hashPassword(password, salt) {
    if (typeof password !== 'string' || !password.length) {
      throw new Error('Password cannot be empty.');
    }

    const encoder = new TextEncoder();
    const passwordBytes = encoder.encode(password);
    const saltBytes = encoder.encode(String(salt || ''));

    if (crypto && crypto.subtle) {
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        passwordBytes,
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );

      const derivedBits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes,
          iterations: this.PBKDF2_ITERATIONS,
          hash: 'SHA-256'
        },
        keyMaterial,
        256
      );

      const hashArray = Array.from(new Uint8Array(derivedBits));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    throw new Error('Secure Web Crypto API is unavailable in this context.');
  },

  /**
   * Constant-time string comparison to avoid timing leaks
   */
  safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
      return false;
    }
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  },

  /**
   * Verify candidate password against stored salt + hash
   */
  async verifyPassword(password, salt, expectedHash) {
    if (!password || !salt || !expectedHash) return false;
    try {
      const candidateHash = await this.hashPassword(password, salt);
      return this.safeEqual(candidateHash, expectedHash);
    } catch (err) {
      console.error('Password verification failed:', err);
      return false;
    }
  },

  /**
   * Check whether password lock is configured and enabled
   */
  isLockConfigured(lockConfig) {
    return Boolean(
      lockConfig &&
      lockConfig.enabled === true &&
      typeof lockConfig.passwordHash === 'string' &&
      lockConfig.passwordHash.length > 0 &&
      typeof lockConfig.salt === 'string' &&
      lockConfig.salt.length > 0
    );
  },

  getLockMode(lockConfig) {
    return lockConfig && lockConfig.mode === 'session' ? 'session' : 'boot';
  },

  /**
   * Query cumulative CPU usage counter across all logical processors.
   * Resets to 0 when the OS restarts / cold-boots.
   */
  async getCpuTotal() {
    if (typeof chrome !== 'undefined' && chrome.system && chrome.system.cpu && chrome.system.cpu.getInfo) {
      return new Promise((resolve) => {
        chrome.system.cpu.getInfo((info) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          if (!info || !Array.isArray(info.processors) || info.processors.length === 0) {
            resolve(null);
            return;
          }
          let sum = 0;
          for (const proc of info.processors) {
            if (proc && proc.usage && typeof proc.usage.total === 'number') {
              sum += proc.usage.total;
            }
          }
          resolve(sum);
        });
      });
    }
    return null;
  },

  async getSessionFlag() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) {
      return new Promise((resolve) => {
        chrome.storage.session.get([this.SESSION_KEY], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(false);
          } else {
            resolve(Boolean(res && res[this.SESSION_KEY] === true));
          }
        });
      });
    }
    try {
      return sessionStorage.getItem(this.SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  },

  async setSessionFlag(unlocked) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) {
      return new Promise((resolve) => {
        if (unlocked) {
          chrome.storage.session.set({ [this.SESSION_KEY]: true }, () => resolve(true));
        } else {
          chrome.storage.session.remove([this.SESSION_KEY], () => resolve(true));
        }
      });
    }
    try {
      if (unlocked) {
        sessionStorage.setItem(this.SESSION_KEY, 'true');
      } else {
        sessionStorage.removeItem(this.SESSION_KEY);
      }
      return true;
    } catch {
      return false;
    }
  },

  async getBootState() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([this.BOOT_STATE_KEY], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(null);
          } else {
            resolve((res && res[this.BOOT_STATE_KEY]) || null);
          }
        });
      });
    }
    return null;
  },

  async setBootState(state) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [this.BOOT_STATE_KEY]: state }, () => resolve(true));
      });
    }
    return false;
  },

  /**
   * Check whether the current browser session/boot is unlocked.
   * - 'session' mode: unlocked only until Chrome closes & reopens.
   * - 'boot' mode: unlocked across Chrome close/reopen until OS restart/shutdown (CPU counter reset) or manual lock.
   */
  async isSessionUnlocked(lockConfig) {
    const mode = this.getLockMode(lockConfig);
    const sessionUnlocked = await this.getSessionFlag();

    if (mode === 'session') {
      return sessionUnlocked;
    }

    // Fast path: already verified during this Chrome run
    if (sessionUnlocked) {
      return true;
    }

    // Boot mode: check persistent boot state across Chrome relaunches
    const bootState = await this.getBootState();
    if (!bootState || bootState.unlocked !== true) {
      return false;
    }

    const currentCpuTotal = await this.getCpuTotal();
    if (currentCpuTotal === null) {
      // Non-extension fallback
      return false;
    }

    // If OS rebooted, cumulative CPU counter reset below the previously recorded value
    if (typeof bootState.cpuTotal === 'number' && currentCpuTotal < bootState.cpuTotal) {
      await this.setBootState({ unlocked: false, cpuTotal: currentCpuTotal, updatedAt: Date.now() });
      return false;
    }

    // Same OS boot: cache in session storage and refresh CPU baseline
    await this.setSessionFlag(true);
    await this.setBootState({
      unlocked: true,
      cpuTotal: currentCpuTotal,
      updatedAt: Date.now()
    });
    return true;
  },

  /**
   * Mark current browser session (and boot state) as unlocked or locked
   */
  async setSessionUnlocked(unlocked, lockConfig) {
    await this.setSessionFlag(unlocked);
    const cpuTotal = await this.getCpuTotal();
    if (unlocked) {
      await this.setBootState({
        unlocked: true,
        cpuTotal: typeof cpuTotal === 'number' ? cpuTotal : 0,
        updatedAt: Date.now()
      });
    } else {
      await this.setBootState({
        unlocked: false,
        cpuTotal: typeof cpuTotal === 'number' ? cpuTotal : 0,
        updatedAt: Date.now()
      });
    }
    return true;
  },

  /**
   * Periodically update saved CPU total while unlocked so restart detection stays accurate
   */
  async refreshBootCheckpoint(lockConfig) {
    if (!this.isLockConfigured(lockConfig) || this.getLockMode(lockConfig) !== 'boot') {
      return;
    }
    const unlocked = await this.getSessionFlag();
    if (!unlocked) return;
    const currentCpuTotal = await this.getCpuTotal();
    if (typeof currentCpuTotal !== 'number') return;
    await this.setBootState({
      unlocked: true,
      cpuTotal: currentCpuTotal,
      updatedAt: Date.now()
    });
  }
};

globalThis.LockCrypto = LockCrypto;
