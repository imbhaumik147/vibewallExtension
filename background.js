/**
 * VibeWall Background Service Worker (MV3)
 * Enforces Chrome profile password lock across all tabs and windows
 * whenever Chrome starts up, new tabs/windows open while locked, or idle auto-lock triggers.
 */

importScripts('js/lock-crypto.js');

const LOCK_URL = chrome.runtime.getURL('lock.html');
const NEWTAB_URL = chrome.runtime.getURL('newtab.html');
const PENDING_URLS_KEY = 'vibewall_pending_urls';
const BOOT_ALARM_NAME = 'vibewall_boot_checkpoint';

let lockQueue = Promise.resolve();
function enqueue(task) {
  lockQueue = lockQueue.then(task, task);
  return lockQueue;
}

/**
 * Load settings from chrome.storage.sync (fallback chrome.storage.local)
 */
async function getSettingsFromStorage() {
  const synced = await new Promise((resolve) => {
    chrome.storage.sync.get(['vibewall_settings', 'auratab_settings'], (res) => {
      if (chrome.runtime.lastError) {
        resolve(null);
      } else {
        resolve(res ? (res.vibewall_settings || res.auratab_settings) : null);
      }
    });
  });

  const local = await new Promise((resolve) => {
    chrome.storage.local.get([
      'vibewall_settings',
      'vibewall_lock',
      'auratab_settings',
      'vibewall_custom_wallpaper',
      'auratab_custom_wallpaper'
    ], (res) => {
      if (chrome.runtime.lastError) {
        resolve({});
      } else {
        resolve(res || {});
      }
    });
  });

  const settings = synced || local.vibewall_settings || local.auratab_settings || {};
  let lockConfig = settings.lock || { enabled: false };
  if (local.vibewall_lock && (local.vibewall_lock.updatedAt || 0) > (lockConfig.updatedAt || 0)) {
    lockConfig = local.vibewall_lock;
  }

  const wallpaper = Object.assign(
    {
      type: 'default',
      value: 'assets/wallpapers/wallpaper1.jpg',
      fitMode: 'cover',
      overlayOpacity: 0.35,
      blur: 0
    },
    settings.wallpaper || {}
  );

  const customWall = local.vibewall_custom_wallpaper || local.auratab_custom_wallpaper;
  if (wallpaper.type === 'custom' && customWall) {
    wallpaper.customData = customWall;
  }

  return {
    lock: lockConfig,
    wallpaper
  };
}

/**
 * Check if browser profile is currently locked
 */
async function getLockState() {
  const settings = await getSettingsFromStorage();
  if (!LockCrypto.isLockConfigured(settings.lock)) {
    return { locked: false, settings };
  }
  const unlocked = await LockCrypto.isSessionUnlocked(settings.lock);
  return { locked: !unlocked, settings };
}

async function getPendingUrls() {
  return new Promise((resolve) => {
    chrome.storage.session.get([PENDING_URLS_KEY], (res) => {
      if (chrome.runtime.lastError || !res || !res[PENDING_URLS_KEY]) {
        resolve({});
      } else {
        resolve(res[PENDING_URLS_KEY]);
      }
    });
  });
}

async function setPendingUrls(map) {
  return new Promise((resolve) => {
    chrome.storage.session.set({ [PENDING_URLS_KEY]: map }, () => resolve());
  });
}

function isExemptUrl(url) {
  if (!url) return false;
  return url.startsWith(LOCK_URL) || url.startsWith('devtools://');
}

function isValidRestoreUrl(url) {
  if (!url) return false;
  if (url.startsWith(LOCK_URL)) return false;
  if (url === 'about:blank') return false;
  if (url.startsWith('chrome://newtab') || url.startsWith('chrome://new-tab-page')) return false;
  if (url.startsWith(NEWTAB_URL)) return false;
  return true;
}

/**
 * Lock a single tab if profile is locked
 */
function guardTab(tabId, candidateUrl) {
  return enqueue(async () => {
    const { locked } = await getLockState();
    if (!locked) return;

    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      return;
    }

    const url = candidateUrl || tab.pendingUrl || tab.url || '';
    if (isExemptUrl(url)) return;

    const pendingUrls = await getPendingUrls();
    if (isValidRestoreUrl(url)) {
      pendingUrls[String(tabId)] = url;
      await setPendingUrls(pendingUrls);
    }

    try {
      await chrome.tabs.update(tabId, { url: LOCK_URL });
    } catch {
      // Tab may have been closed concurrently
    }
  });
}

/**
 * Lock all open tabs across all windows
 */
function enforceLockOnAllTabs() {
  return enqueue(async () => {
    const { locked } = await getLockState();
    if (!locked) return;

    const tabs = await chrome.tabs.query({});
    const pendingUrls = await getPendingUrls();
    let changed = false;

    for (const tab of tabs) {
      const url = tab.pendingUrl || tab.url || '';
      if (isExemptUrl(url)) continue;

      if (isValidRestoreUrl(url)) {
        pendingUrls[String(tab.id)] = url;
        changed = true;
      }

      chrome.tabs.update(tab.id, { url: LOCK_URL }).catch(() => {});
    }

    if (changed) {
      await setPendingUrls(pendingUrls);
    }
  });
}

/**
 * Restore all locked tabs back to their original URLs (or VibeWall New Tab).
 * Returns the redirect URL for the unlocking sender tab so it can navigate without racing.
 */
function restoreTabsAfterUnlock(senderTabId) {
  return enqueue(async () => {
    const pendingUrls = await getPendingUrls();
    await setPendingUrls({});

    let senderRedirectUrl = NEWTAB_URL;
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      const currentUrl = tab.url || '';
      if (!currentUrl.startsWith(LOCK_URL)) continue;

      const orig = pendingUrls[String(tab.id)];
      const targetUrl = isValidRestoreUrl(orig) ? orig : NEWTAB_URL;
      if (typeof senderTabId === 'number' && tab.id === senderTabId) {
        senderRedirectUrl = targetUrl;
      } else {
        chrome.tabs.update(tab.id, { url: targetUrl }).catch(() => {});
      }
    }

    return senderRedirectUrl;
  });
}

/**
 * Update idle detection interval based on lock.autoLockMinutes
 */
async function syncIdleInterval() {
  if (!chrome.idle) return;
  try {
    const { settings } = await getLockState();
    const mins = settings.lock && Number(settings.lock.autoLockMinutes) > 0
      ? Number(settings.lock.autoLockMinutes)
      : 0;
    if (LockCrypto.isLockConfigured(settings.lock) && mins > 0) {
      chrome.idle.setDetectionInterval(Math.max(15, Math.round(mins * 60)));
    }
  } catch (err) {
    console.warn('Could not sync idle interval:', err);
  }
}

async function syncBootCheckpointAlarm() {
  if (!chrome.alarms) return;
  try {
    const { settings } = await getLockState();
    if (LockCrypto.isLockConfigured(settings.lock) && LockCrypto.getLockMode(settings.lock) === 'boot') {
      chrome.alarms.get(BOOT_ALARM_NAME, (existing) => {
        if (!existing) {
          chrome.alarms.create(BOOT_ALARM_NAME, { periodInMinutes: 1 });
        }
      });
    } else {
      chrome.alarms.clear(BOOT_ALARM_NAME);
    }
  } catch (err) {
    console.warn('Could not sync boot checkpoint alarm:', err);
  }
}

// --- Lifecycle & Tab Listeners ---

chrome.runtime.onStartup.addListener(() => {
  syncIdleInterval();
  syncBootCheckpointAlarm();
  enforceLockOnAllTabs();
});

chrome.runtime.onInstalled.addListener(() => {
  syncIdleInterval();
  syncBootCheckpointAlarm();
  enforceLockOnAllTabs();
});

chrome.windows.onCreated.addListener(() => {
  enforceLockOnAllTabs();
});

chrome.tabs.onCreated.addListener((tab) => {
  if (tab && typeof tab.id === 'number') {
    guardTab(tab.id, tab.pendingUrl || tab.url || '');
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const nextUrl = changeInfo.url || (tab && (tab.pendingUrl || tab.url)) || '';
  if (nextUrl && !isExemptUrl(nextUrl)) {
    guardTab(tabId, nextUrl);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  enqueue(async () => {
    const pendingUrls = await getPendingUrls();
    if (pendingUrls[String(tabId)]) {
      delete pendingUrls[String(tabId)];
      await setPendingUrls(pendingUrls);
    }
  });
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.vibewall_settings || changes.vibewall_lock) {
    syncIdleInterval();
    syncBootCheckpointAlarm();
  }
});

if (chrome.alarms && chrome.alarms.onAlarm) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm && alarm.name === BOOT_ALARM_NAME) {
      getSettingsFromStorage().then((settings) => {
        LockCrypto.refreshBootCheckpoint(settings.lock);
      });
    }
  });
}

if (chrome.idle && chrome.idle.onStateChanged) {
  chrome.idle.onStateChanged.addListener((newState) => {
    if (newState !== 'idle' && newState !== 'locked') return;
    enqueue(async () => {
      const settings = await getSettingsFromStorage();
      const mins = settings.lock && Number(settings.lock.autoLockMinutes) > 0
        ? Number(settings.lock.autoLockMinutes)
        : 0;
      if (LockCrypto.isLockConfigured(settings.lock) && mins > 0) {
        await LockCrypto.setSessionUnlocked(false, settings.lock);
        const tabs = await chrome.tabs.query({});
        const pendingUrls = await getPendingUrls();
        let changed = false;

        for (const tab of tabs) {
          const url = tab.pendingUrl || tab.url || '';
          if (isExemptUrl(url)) continue;
          if (isValidRestoreUrl(url)) {
            pendingUrls[String(tab.id)] = url;
            changed = true;
          }
          chrome.tabs.update(tab.id, { url: LOCK_URL }).catch(() => {});
        }
        if (changed) {
          await setPendingUrls(pendingUrls);
        }
      }
    });
  });
}

// --- Message Handler for lock.html & newtab.html ---

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === 'VIBEWALL_GET_LOCK_STATUS') {
    getLockState().then(({ locked, settings }) => {
      sendResponse({
        locked,
        hint: (settings.lock && settings.lock.hint) || '',
        wallpaper: settings.wallpaper
      });
    });
    return true;
  }

  if (msg.type === 'VIBEWALL_VERIFY_AND_UNLOCK') {
    (async () => {
      const senderTabId = sender && sender.tab ? sender.tab.id : undefined;
      const settings = await getSettingsFromStorage();
      if (!LockCrypto.isLockConfigured(settings.lock)) {
        await LockCrypto.setSessionUnlocked(true, settings.lock);
        const redirectUrl = await restoreTabsAfterUnlock(senderTabId);
        sendResponse({ ok: true, redirectUrl });
        return;
      }

      const valid = await LockCrypto.verifyPassword(
        msg.password || '',
        settings.lock.salt,
        settings.lock.passwordHash
      );

      if (!valid) {
        sendResponse({ ok: false, error: 'Incorrect password. Please try again.' });
        return;
      }

      await LockCrypto.setSessionUnlocked(true, settings.lock);
      await syncBootCheckpointAlarm();
      const redirectUrl = await restoreTabsAfterUnlock(senderTabId);
      sendResponse({ ok: true, redirectUrl });
    })();
    return true;
  }

  if (msg.type === 'VIBEWALL_LOCK_NOW') {
    (async () => {
      const settings = await getSettingsFromStorage();
      if (!LockCrypto.isLockConfigured(settings.lock)) {
        sendResponse({ ok: false, error: 'Password lock is not enabled.' });
        return;
      }
      await LockCrypto.setSessionUnlocked(false, settings.lock);
      await enforceLockOnAllTabs();
      sendResponse({ ok: true });
    })();
    return true;
  }

  return false;
});

// Run initial guard whenever service worker wakes up
syncIdleInterval();
syncBootCheckpointAlarm();
enforceLockOnAllTabs();
