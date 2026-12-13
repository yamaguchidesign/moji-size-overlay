function originToMatchPattern(origin) {
  return origin + "/*";
}

// 旧形式（v1.0.2 まで）。英数字以外を全部 _ にするため、example-com.jp と example.com.jp が衝突した。
function legacyScriptIdForOrigin(origin) {
  const base = "fs-" + origin.replace(/[^a-zA-Z0-9]/g, "_");
  return base.length > 200 ? base.slice(0, 200) : base;
}

// 英数字以外は _ + 16進2桁に置き換える（_ 自身も）。1文字ずつ元に戻せるので衝突しない。
function scriptIdForOrigin(origin) {
  const base =
    "fs-" +
    origin.replace(/[^a-zA-Z0-9]/g, function (ch) {
      const h = ch.charCodeAt(0).toString(16);
      return "_" + (h.length < 2 ? "0" + h : h) + (h.length > 2 ? "_" : "");
    });
  if (base.length <= 200) return base;
  // 長すぎるときは先頭＋全体のハッシュ（FNV-1a）で切り詰める
  let hash = 2166136261;
  for (let i = 0; i < origin.length; i++) {
    hash ^= origin.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return base.slice(0, 180) + "_h" + hash.toString(16);
}

function isHttpOrigin(origin) {
  return /^https:\/\//.test(origin) || /^http:\/\//.test(origin);
}

async function registerContentScriptForOrigin(origin) {
  if (!isHttpOrigin(origin)) return;
  const id = scriptIdForOrigin(origin);
  const match = originToMatchPattern(origin);
  const existing = await chrome.scripting.getRegisteredContentScripts();
  if (existing.some(function (x) { return x.id === id; })) return;
  await chrome.scripting.registerContentScripts([
    {
      id: id,
      matches: [match],
      js: ["content.js"],
      css: ["content.css"],
      runAt: "document_idle",
    },
  ]);
}

async function unregisterContentScriptForOrigin(origin) {
  const id = scriptIdForOrigin(origin);
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [id, legacyScriptIdForOrigin(origin)] });
  } catch (e) {
    /* noop */
  }
}

async function syncRegisteredScriptsFromStorage() {
  const data = await chrome.storage.local.get(["siteSettings"]);
  const siteSettings = data.siteSettings || {};
  // 旧 ID で登録されたままのスクリプトを外す。許可中のサイトは下で新 ID で登録し直す。
  try {
    const registered = await chrome.scripting.getRegisteredContentScripts();
    const legacyIds = [];
    for (const origin0 in siteSettings) {
      if (!Object.prototype.hasOwnProperty.call(siteSettings, origin0)) continue;
      if (!isHttpOrigin(origin0)) continue;
      const lid = legacyScriptIdForOrigin(origin0);
      if (lid !== scriptIdForOrigin(origin0) && registered.some(function (x) { return x.id === lid; })) legacyIds.push(lid);
    }
    if (legacyIds.length) await chrome.scripting.unregisterContentScripts({ ids: legacyIds });
  } catch (e) {
    /* noop */
  }
  for (const origin in siteSettings) {
    if (!Object.prototype.hasOwnProperty.call(siteSettings, origin)) continue;
    if (!siteSettings[origin]) continue;
    if (!isHttpOrigin(origin)) continue;
    const ok = await chrome.permissions.contains({ origins: [originToMatchPattern(origin)] });
    if (ok) {
      await registerContentScriptForOrigin(origin);
    }
  }
  for (const origin2 in siteSettings) {
    if (!Object.prototype.hasOwnProperty.call(siteSettings, origin2)) continue;
    if (siteSettings[origin2]) continue;
    if (!isHttpOrigin(origin2)) continue;
    await unregisterContentScriptForOrigin(origin2);
  }
}

async function registerAndInjectTab(origin, tabId) {
  await registerContentScriptForOrigin(origin);
  try {
    await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["content.js"] });
    await chrome.scripting.insertCSS({ target: { tabId: tabId }, files: ["content.css"] });
  } catch (e) {
    /* restricted pages (chrome://, Web Store, etc.) */
  }
}

chrome.runtime.onInstalled.addListener(function () {
  syncRegisteredScriptsFromStorage();
});

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  if (request.action === "registerAndInject") {
    registerAndInjectTab(request.origin, request.tabId).then(function () {
      sendResponse({ success: true });
    });
    return true;
  }
  if (request.action === "unregisterOrigin") {
    unregisterContentScriptForOrigin(request.origin).then(function () {
      sendResponse({ success: true });
    });
    return true;
  }
  if (request.action === "syncRegisteredScripts") {
    syncRegisteredScriptsFromStorage().then(function () {
      sendResponse({ success: true });
    });
    return true;
  }
  return undefined;
});
