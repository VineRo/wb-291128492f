const STORAGE_KEY = "wb_secret_key_v1";
const THEME_KEY = "wb_theme_v1";
const FONT_KEY = "wb_font_v1";
const READ_KEY = "wb_read_v1";
const BOOKMARKS_KEY = "wb_bookmarks_v1";
const LANG_KEY = "wb_lang_v1";
const COLLAPSE_KEY = "wb_collapse_v1";
const SWIPE_KEY = "wb_swipe_v1";

function isSwipeEnabled() {
  return localStorage.getItem(SWIPE_KEY) !== "off";
}

function getCollapsePrefs() {
  try { return JSON.parse(localStorage.getItem(COLLAPSE_KEY) || "{}"); } catch { return {}; }
}
function isBlockOpen(id, defaultOpen = true) {
  const prefs = getCollapsePrefs();
  return Object.prototype.hasOwnProperty.call(prefs, id) ? Boolean(prefs[id]) : defaultOpen;
}
function setBlockOpen(id, open) {
  const prefs = getCollapsePrefs();
  prefs[id] = Boolean(open);
  try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(prefs)); } catch {}
}

function splitToBullets(input) {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : [input];
  const out = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== "string") continue;
    const text = raw.trim();
    if (!text) continue;
    // If author already used newline-separated points, honor them directly
    if (text.includes("\n")) {
      for (const line of text.split(/\n+/)) {
        const clean = line.trim().replace(/^([•\-*▪●]|\d+[.)、])\s*/, "").trim();
        if (clean) out.push(clean);
      }
      continue;
    }
    const hasCjk = /[\u4e00-\u9fff]/.test(text);
    const maxSingle = hasCjk ? 95 : 190;
    if (text.length <= maxSingle) {
      out.push(text);
      continue;
    }
    // Split long prose into scannable sentence bullets
    const parts = hasCjk
      ? text.split(/(?<=[。！？][」』）】]?)(?=\S)/)
      : text.split(/(?<=[.!?]["”)]?)\s+(?=[A-Z0-9"“$])/);
    const refined = [];
    for (const part of parts) {
      const p = part.trim();
      if (!p) continue;
      if (hasCjk && p.length > 130 && p.includes("；")) {
        for (const sub of p.split(/(?<=；)/)) {
          if (sub.trim()) refined.push(sub.trim());
        }
      } else {
        refined.push(p);
      }
    }
    // Merge very short fragments so bullets stay balanced
    const minLen = hasCjk ? 26 : 60;
    for (const seg of refined) {
      if (out.length && out[out.length - 1].length < minLen) {
        out[out.length - 1] += (hasCjk ? "" : " ") + seg;
      } else {
        out.push(seg);
      }
    }
  }
  return out;
}

function formatBulletHtml(str) {
  const s = String(str || "").trim();
  const zhColon = s.indexOf("：");
  if (zhColon > 0 && zhColon <= 26) {
    return `<strong class="lead-in">${esc(s.slice(0, zhColon + 1))}</strong>${esc(s.slice(zhColon + 1))}`;
  }
  const enColon = s.indexOf(": ");
  if (enColon > 0 && enColon <= 38) {
    return `<strong class="lead-in">${esc(s.slice(0, enColon + 1))}</strong>${esc(s.slice(enColon + 1))}`;
  }
  return esc(s);
}

function renderBulletList(input, compact = false) {
  const bullets = splitToBullets(input);
  if (!bullets.length) return "";
  return `<ul class="bullet-list${compact ? " compact" : ""}">${bullets.map((b) => `<li>${formatBulletHtml(b)}</li>`).join("")}</ul>`;
}

function wrapCollapsibleCard(id, title, countText, bodyHtml, { defaultOpen = true, actionHtml = "" } = {}) {
  const openAttr = isBlockOpen(id, defaultOpen) ? " open" : "";
  return `
    <details class="card collapsible-card" data-collapse-id="${esc(id)}"${openAttr}>
      <summary class="card-summary">
        <div class="card-summary-left">
          <div class="card-title">${title}</div>
          ${countText ? `<span class="card-count-pill">${esc(countText)}</span>` : ""}
        </div>
        <div class="card-summary-right">
          ${actionHtml}
          <span class="chevron" aria-hidden="true">▾</span>
        </div>
      </summary>
      <div class="collapsible-body">${bodyHtml}</div>
    </details>
  `;
}

let currentLang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh";
const tr = (zh, en) => (currentLang === "en" ? en : zh);

const SHORT_TAB_NAMES = {
  tw_open: "開盤戰情",
  taiwan: "台灣焦點",
  economy: "國際經濟",
  markets: "金融市場",
  politics: "國際政治",
  finance: "財金企業",
  tech: "科技 AI",
  industry: "產業深水區",
  radar: "前瞻雷達",
  weekly: "本週回顧",
  thesis: "投資核心",
  filings: "一手證據",
  supply_chain: "供應鏈格局",
  risks: "風險與指標",
};
const SHORT_TAB_NAMES_EN = {
  tw_open: "TW Open",
  taiwan: "Taiwan",
  economy: "Economy",
  markets: "Markets",
  politics: "Politics",
  finance: "Finance",
  tech: "Tech & AI",
  industry: "Deep Dive",
  radar: "Radar",
  weekly: "Weekly",
  thesis: "Thesis",
  filings: "Filings",
  supply_chain: "Supply Chain",
  risks: "Risks",
};
function tabShortName(id, fallback) {
  return currentLang === "en"
    ? (SHORT_TAB_NAMES_EN[id] || fallback || id)
    : (SHORT_TAB_NAMES[id] || fallback || id);
}

function getLocalizedReport(report) {
  if (!report || currentLang !== "en") return report;
  const en = report.en;
  if (!en || typeof en !== "object") {
    return { ...report, _missingEn: true };
  }
  const enSecMap = new Map((en.sections || []).map((s) => [s.id, s]));
  const mergedSections = (report.sections || []).map((sec) => {
    const es = enSecMap.get(sec.id);
    if (!es) return sec;
    const mergedItems = (sec.items || []).map((it, idx) => {
      const eit = es.items?.[idx];
      return eit ? { ...it, ...eit, sources: eit.sources || it.sources } : it;
    });
    return { ...sec, ...es, items: mergedItems };
  });
  const mergedWatchlist = (report.watchlist_updates || []).map((w, idx) => {
    const ew = en.watchlist_updates?.[idx];
    if (!ew) return w;
    return {
      ...w,
      ...ew,
      next_earnings: ew.next_earnings ? { ...w.next_earnings, ...ew.next_earnings } : w.next_earnings,
      earnings_recap: ew.earnings_recap
        ? { ...w.earnings_recap, ...ew.earnings_recap, sources: ew.earnings_recap.sources || w.earnings_recap?.sources }
        : w.earnings_recap,
    };
  });
  const mergedSnap = (report.market_snapshot || []).map((m, idx) => {
    const em = en.market_snapshot?.[idx];
    return em ? { ...m, ...em } : m;
  });
  return {
    ...report,
    ...en,
    date: report.date,
    generated_at: report.generated_at,
    audio_file: en.audio_file || "",
    market_snapshot: mergedSnap,
    watchlist_updates: mergedWatchlist,
    sections: mergedSections,
  };
}
const TAB_ORDER = ["tw_open", "taiwan", "economy", "markets", "politics", "finance", "tech", "industry", "radar", "thesis", "filings", "supply_chain", "risks"];
function orderedSections(report) {
  return [...(report?.sections || [])].sort((a, b) => {
    const ia = TAB_ORDER.indexOf(a.id);
    const ib = TAB_ORDER.indexOf(b.id);
    return (ia === -1 ? 50 : ia) - (ib === -1 ? 50 : ib);
  });
}

// Register offline Service Worker
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function updateOnlineBadge() {
  const pill = document.getElementById("offlinePill");
  if (pill) pill.classList.toggle("hidden", navigator.onLine);
}
window.addEventListener("online", updateOnlineBadge);
window.addEventListener("offline", updateOnlineBadge);
updateOnlineBadge();

// Theme, Language, Font & Swipe Settings (v4.0 Settings Sheet)
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0b1120" : "#f4f2ec");
}
const savedTheme = localStorage.getItem(THEME_KEY) ||
  (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
applyTheme(savedTheme);

function applyLangState() {
  document.documentElement.lang = currentLang === "en" ? "en" : "zh-Hant";
}
applyLangState();

function applyFont(sz) {
  document.documentElement.setAttribute("data-font", sz);
}
let currentFont = localStorage.getItem(FONT_KEY) || "md";
applyFont(currentFont);

function syncSettingsUi() {
  const curTheme = document.documentElement.getAttribute("data-theme") || "light";
  const curSwipe = isSwipeEnabled() ? "on" : "off";
  document.querySelectorAll("[data-set-font]").forEach((b) => {
    b.classList.toggle("active", b.dataset.setFont === currentFont);
  });
  document.querySelectorAll("[data-set-theme]").forEach((b) => {
    b.classList.toggle("active", b.dataset.setTheme === curTheme);
  });
  document.querySelectorAll("[data-set-lang]").forEach((b) => {
    b.classList.toggle("active", b.dataset.setLang === currentLang);
  });
  document.querySelectorAll("[data-set-swipe]").forEach((b) => {
    b.classList.toggle("active", b.dataset.setSwipe === curSwipe);
  });
}

document.querySelectorAll("[data-set-font]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.setFont;
    currentFont = next;
    localStorage.setItem(FONT_KEY, next);
    applyFont(next);
    syncSettingsUi();
    showToast(next === "md" ? "字體：標準" : next === "lg" ? "字體：大" : "字體：特大");
  });
});

document.querySelectorAll("[data-set-theme]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.setTheme;
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
    syncSettingsUi();
    showToast(next === "dark" ? "已切換為深色夜讀模式" : "已切換為淺色紙張模式");
  });
});

document.querySelectorAll("[data-set-lang]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.setLang;
    if (next === currentLang) return;
    stopSpeech();
    activeAudioFile = "";
    currentLang = next;
    localStorage.setItem(LANG_KEY, currentLang);
    applyLangState();
    syncSettingsUi();
    if (currentReport) {
      currentTabs = buildTabs(getLocalizedReport(currentReport));
      renderActiveTab();
    }
    showToast(currentLang === "en" ? "Switched to English" : "已切換為繁體中文");
  });
});

document.querySelectorAll("[data-set-swipe]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.setSwipe;
    localStorage.setItem(SWIPE_KEY, next);
    syncSettingsUi();
    showToast(next === "on" ? "已開啟左右滑動切換分頁（表格內自動鎖定）" : "已關閉左右滑動切換分頁");
  });
});

const brandHomeBtn = document.getElementById("brandHomeBtn");
if (brandHomeBtn) {
  brandHomeBtn.addEventListener("click", () => {
    if (currentReport) {
      switchTab("overview");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function updateReadProgress() {
  const bar = document.getElementById("readProgressBar");
  const topBtn = document.getElementById("backToTopBtn");
  const docH = document.documentElement.scrollHeight - window.innerHeight;
  const y = window.scrollY || 0;
  const pct = docH > 20 ? Math.min(100, Math.max(0, (y / docH) * 100)) : 0;
  if (bar) bar.style.width = `${pct.toFixed(1)}%`;
  if (topBtn) topBtn.classList.toggle("hidden", y < 480);
}

let scrollTick = false;
window.addEventListener("scroll", () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    scrollTick = false;
    updateReadProgress();
    syncFloatingAudio();
  });
}, { passive: true });

const backToTopBtn = document.getElementById("backToTopBtn");
if (backToTopBtn) {
  backToTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function syncFloatingAudio() {
  const mini = document.getElementById("miniAudioBtn");
  if (!mini) return;
  if (!isSpeaking) {
    mini.classList.add("hidden");
    return;
  }
  const playBtn = document.getElementById("audioPlayBtn");
  let inlineVisible = false;
  if (playBtn) {
    const r = playBtn.getBoundingClientRect();
    inlineVisible = r.bottom > 70 && r.top < window.innerHeight;
  }
  mini.classList.toggle("hidden", inlineVisible);
  mini.textContent = tr(`🎧 播報中 (${speechRate}x) · ⏸`, `🎧 Playing (${speechRate}x) · ⏸`);
}

const miniAudioBtn = document.getElementById("miniAudioBtn");
if (miniAudioBtn) {
  miniAudioBtn.addEventListener("click", toggleSpeech);
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2000);
}

function b64urlToBytes(str) {
  let s = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function b64ToBytes(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function extractKeyFromInput(raw) {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const hashIdx = trimmed.indexOf("#");
  if (hashIdx !== -1) return trimmed.slice(hashIdx + 1).trim();
  return trimmed;
}

async function importAesKey(keyB64Url) {
  const rawBytes = b64urlToBytes(keyB64Url);
  if (rawBytes.length !== 32) throw new Error("金鑰長度不正確");
  return crypto.subtle.importKey("raw", rawBytes, { name: "AES-GCM" }, false, ["decrypt", "encrypt"]);
}

function bytesToB64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function encryptJsonPayload(obj, cryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(obj));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, plain));
  return JSON.stringify({ v: 1, iv: bytesToB64(iv), ct: bytesToB64(ct) });
}

async function decryptPayload(payload, cryptoKey) {
  const iv = b64ToBytes(payload.iv);
  const ct = b64ToBytes(payload.ct);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, ct);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

// Errors carry a `kind` so the UI can tell a wrong key from being offline:
// "network" | "http" | "key" | "data".
function loadError(kind, message, status) {
  return Object.assign(new Error(message), { kind, status });
}

async function fetchEncryptedJson(relPath, cryptoKey) {
  let res;
  try {
    res = await fetch(`${relPath}?t=${Date.now()}`, { cache: "no-store" });
  } catch {
    throw loadError("network", "network error");
  }
  if (!res.ok) throw loadError("http", `HTTP ${res.status}`, res.status);
  let payload;
  try {
    payload = await res.json();
  } catch {
    throw loadError("data", "invalid payload");
  }
  try {
    return await decryptPayload(payload, cryptoKey);
  } catch (err) {
    // AES-GCM auth failure surfaces as OperationError: the key does not match.
    throw loadError(err?.name === "OperationError" ? "key" : "data", err?.message || "decrypt failed");
  }
}

function describeLoadError(err) {
  switch (err?.kind) {
    case "network":
      return "無法連線，且這份資料尚未離線快取。請連上網路後重試。";
    case "http":
      return err.status === 404
        ? "找不到這份資料（404），可能尚未發佈或已被移除。"
        : `伺服器暫時無法提供資料（HTTP ${err.status}），請稍後重試。`;
    case "key":
      return "解密失敗：金鑰不正確或連結不完整。請確認您的專屬加密網址。";
    default:
      return "資料格式異常，無法解密顯示。請重新整理或稍後再試。";
  }
}

// Only http(s) links are rendered as clickable; javascript:, data:, etc. become "#".
function safeUrl(raw) {
  try {
    const u = new URL(String(raw ?? ""), "https://invalid.invalid/");
    if ((u.protocol === "https:" || u.protocol === "http:") && u.hostname !== "invalid.invalid") return u.href;
  } catch {}
  return "#";
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Read state tracking
function getReadMap() {
  try { return JSON.parse(localStorage.getItem(READ_KEY) || "{}"); } catch { return {}; }
}
const READ_KEEP_DAYS = 60;
function markTabRead(date, tabId) {
  if (!date || !tabId) return;
  const map = getReadMap();
  const set = new Set(map[date] || []);
  set.add(tabId);
  map[date] = Array.from(set);
  // Keep only the most recent READ_KEEP_DAYS issue dates.
  const dates = Object.keys(map).sort().reverse();
  for (const d of dates.slice(READ_KEEP_DAYS)) delete map[d];
  localStorage.setItem(READ_KEY, JSON.stringify(map));
}
function isTabRead(date, tabId) {
  const map = getReadMap();
  return (map[date] || []).includes(tabId);
}

// Bookmarks
function getBookmarks() {
  try { return JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "[]"); } catch { return []; }
}
function makeBookmarkId(date, headline) {
  return `${date}::${headline}`;
}
function isBookmarked(date, headline) {
  const id = makeBookmarkId(date, headline);
  return getBookmarks().some((b) => b.id === id);
}
function toggleBookmark(date, secId, secName, item) {
  const id = makeBookmarkId(date, item.headline);
  const list = getBookmarks();
  const idx = list.findIndex((b) => b.id === id);
  if (idx >= 0) {
    list.splice(idx, 1);
    showToast("已取消收藏");
  } else {
    list.unshift({
      id,
      date,
      secId,
      secName,
      headline: item.headline,
      summary: item.summary,
      sources: item.sources || [],
    });
    showToast("已加入本機收藏 ★");
  }
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list.slice(0, 100)));
  renderActiveTab();
}

// Audio Briefing (Encrypted Neural MP3 with Web Speech API fallback)
let speechRate = 1.0;
let isSpeaking = false;
let audioEl = null;
let activeAudioFile = "";
let decryptedAudio = { path: "", url: "" }; // only the current issue's audio stays in memory

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function fetchDecryptedAudioUrl(relPath, cryptoKey) {
  if (decryptedAudio.path === relPath) return decryptedAudio.url;
  const res = await fetch(`${relPath}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`音檔載入失敗 (${res.status})`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const iv = buf.slice(0, 12);
  const ct = buf.slice(12);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, ct);
  const blob = new Blob([plainBuf], { type: "audio/mpeg" });
  const url = URL.createObjectURL(blob);
  if (decryptedAudio.url) URL.revokeObjectURL(decryptedAudio.url);
  decryptedAudio = { path: relPath, url };
  return url;
}

// Fallback for system speech. New issues carry `audio_script` (the exact text
// publish.mjs sent to TTS); the rest mirrors publish.mjs for older issues.
function composeAudioScript(report) {
  if (report.audio_script && String(report.audio_script).trim()) return String(report.audio_script).trim();
  if (report.audio_brief && String(report.audio_brief).trim()) return String(report.audio_brief).trim();
  const parts = [`早安，為您播報 ${report.date} 全球深度日報重點。`];
  if (report.subtitle) parts.push(report.subtitle);
  (report.executive_summary || []).forEach((line, i) => {
    parts.push(`重點 ${i + 1}，${line}`);
  });
  parts.push("以上是今日核心重點播報。");
  return parts.join(" ");
}

function stopSpeech() {
  if (audioEl) {
    audioEl.pause();
    audioEl.currentTime = 0;
  }
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  isSpeaking = false;
  updateAudioUi(tr("點擊開始收聽主播語音摘要", "Tap Play to listen to the audio briefing"));
}

function updateAudioUi(statusText) {
  const btn = document.getElementById("audioPlayBtn");
  const st = document.getElementById("audioStatus");
  if (btn) btn.textContent = isSpeaking ? tr("⏸ 暫停", "⏸ Pause") : tr("▶ 播報", "▶ Play");
  if (st && statusText) st.textContent = statusText;
  syncFloatingAudio();
}

function syncAudioProgress() {
  const range = document.getElementById("audioRange");
  const timeEl = document.getElementById("audioTime");
  if (!audioEl || !range || !timeEl) return;
  const dur = audioEl.duration || 0;
  const cur = audioEl.currentTime || 0;
  range.max = dur ? Math.floor(dur) : 100;
  range.value = Math.floor(cur);
  timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
}

async function toggleSpeech() {
  if (!currentReport) return;
  const activeRep = getLocalizedReport(currentReport);

  // Prefer encrypted Neural MP3 audio
  if (activeRep.audio_file) {
    try {
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.preload = "metadata";
        audioEl.addEventListener("timeupdate", syncAudioProgress);
        audioEl.addEventListener("loadedmetadata", syncAudioProgress);
        audioEl.addEventListener("ended", () => {
          isSpeaking = false;
          updateAudioUi(tr("播報完畢", "Finished"));
        });
        audioEl.addEventListener("pause", () => {
          if (!audioEl.ended) {
            isSpeaking = false;
            updateAudioUi(tr("已暫停", "Paused"));
          }
        });
        audioEl.addEventListener("play", () => {
          isSpeaking = true;
          updateAudioUi(tr(`神經網路主播播報中（${speechRate}x）`, `Neural anchor playing (${speechRate}x)`));
        });
      }

      if (activeAudioFile !== activeRep.audio_file) {
        updateAudioUi(tr("正在本機解密音檔…", "Decrypting audio locally…"));
        const url = await fetchDecryptedAudioUrl(`./data/${activeRep.audio_file}`, currentCryptoKey);
        audioEl.src = url;
        activeAudioFile = activeRep.audio_file;
        if ("mediaSession" in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `${tr("全球深度日報", "Daily World Brief")} · ${activeRep.date}`,
            artist: "Daily World Brief",
            artwork: [{ src: "./icon-512.png?v=4", sizes: "512x512", type: "image/png" }],
          });
        }
      }

      audioEl.playbackRate = speechRate;
      if (audioEl.paused) {
        await audioEl.play();
      } else {
        audioEl.pause();
      }
      return;
    } catch (err) {
      console.error(err);
      showToast(tr("音檔播放失敗，改用系統語音", "Audio file failed; using system voice"));
    }
  }

  // Fallback: browser Web Speech API
  if (!("speechSynthesis" in window)) {
    showToast(tr("此瀏覽器不支援語音播報", "Speech synthesis not supported"));
    return;
  }
  if (isSpeaking) {
    stopSpeech();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(composeAudioScript(activeRep));
  utter.lang = currentLang === "en" ? "en-US" : "zh-TW";
  utter.rate = speechRate;
  const voices = window.speechSynthesis.getVoices();
  const pref = currentLang === "en"
    ? (voices.find((v) => /en[-_]US/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)))
    : (voices.find((v) => /zh[-_]TW/i.test(v.lang)) || voices.find((v) => /zh/i.test(v.lang)));
  if (pref) utter.voice = pref;
  utter.onstart = () => {
    isSpeaking = true;
    updateAudioUi(tr(`正在播報（${speechRate}x）…`, `Playing (${speechRate}x)…`));
  };
  utter.onend = () => {
    isSpeaking = false;
    updateAudioUi(tr("播報結束", "Finished"));
  };
  utter.onerror = () => {
    isSpeaking = false;
    updateAudioUi(tr("語音播報已停止", "Stopped"));
  };
  window.speechSynthesis.speak(utter);
}

let currentKeyStr = "";
let currentCryptoKey = null;
let currentIndex = null;
let currentReport = null;
let currentTabs = [];
let activeTabId = "overview";
const decryptedCache = new Map();

function buildTabs(report) {
  if (report?.issue_type === "research") {
    const tabs = [{ id: "overview", label: tr("報告總覽", "Overview"), count: null }];
    for (const part of report.parts || []) {
      tabs.push({
        id: part.id,
        label: part.short_name || part.name || part.id,
        fullName: part.name || part.id,
        count: (part.chapters || []).length,
      });
    }
    if ((report.all_charts || []).length) {
      tabs.push({ id: "charts", label: tr("圖表集", "Charts"), fullName: tr("高解析度研究圖表集", "Research Chart Gallery"), count: report.all_charts.length });
    }
    return tabs;
  }
  const tabs = [{ id: "overview", label: tr("總覽", "Overview"), count: null }];
  for (const sec of orderedSections(report)) {
    tabs.push({
      id: sec.id,
      label: tabShortName(sec.id, sec.name),
      fullName: sec.name,
      count: (sec.items || []).length,
    });
  }
  if (report.weekly_recap) {
    tabs.push({ id: "weekly", label: tr("本週回顧", "Weekly"), fullName: tr("本週回顧與下週行事曆", "Weekly Recap & Calendar"), count: null });
  }
  return tabs;
}

function renderTabBar() {
  const tabbar = document.getElementById("tabbar");
  const readId = currentReport?.issue_key || currentReport?.date;
  tabbar.innerHTML = currentTabs.map((t) => {
    const read = t.id !== "overview" && isTabRead(readId, t.id);
    return `
      <button
        class="tab-btn ${t.id === activeTabId ? "active" : ""}"
        role="tab"
        aria-selected="${t.id === activeTabId}"
        data-tab="${esc(t.id)}"
      >
        ${esc(t.label)}${t.count !== null ? `<span class="tab-count">${t.count}</span>` : ""}${read ? `<span class="tab-read-dot">✓</span>` : ""}
      </button>
    `;
  }).join("");

  tabbar.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  const activeBtn = tabbar.querySelector(".tab-btn.active");
  if (activeBtn) {
    activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}

function renderPager() {
  const idx = currentTabs.findIndex((t) => t.id === activeTabId);
  const prev = idx > 0 ? currentTabs[idx - 1] : null;
  const next = idx < currentTabs.length - 1 ? currentTabs[idx + 1] : null;
  return `
    <div class="pager-nav">
      <button class="pager-btn prev ${prev ? "" : "invisible"}" data-jump="${prev ? esc(prev.id) : ""}">
        ← ${prev ? esc(prev.label) : ""}
      </button>
      <button class="pager-btn next ${next ? "" : "invisible"}" data-jump="${next ? esc(next.id) : ""}">
        ${next ? esc(next.label) : ""} →
      </button>
    </div>
  `;
}

function renderOverview(report) {
  const missingEnBanner = report._missingEn
    ? `<div class="card" style="padding:11px 14px;border-left:3px solid var(--accent);font-size:13px;color:var(--muted);">
         English edition is available for issues from <strong>2026-11-25</strong> onward. Displaying archived Traditional Chinese text for ${esc(report.date)}.
       </div>`
    : "";
  const audioHtml = `
    <div class="audio-bar">
      <div class="audio-top">
        <div class="audio-info">
          <span class="audio-title">🎧 ${report.issue_type === "deepdive" ? tr("深度專題雙語主播播報", "Deep Dive Audio Podcast") : tr("晨間主播語音重點播報", "Anchor Audio Briefing")}</span>
          <span class="audio-status" id="audioStatus">${isSpeaking ? tr(`神經網路主播播報中（${speechRate}x）`, `Neural anchor playing (${speechRate}x)`) : (report.audio_file ? tr("台灣神經網路主播 · 本機加密解密播放", "Neural Anchor · Decrypted Locally") : tr("本機語音合成", "Local Speech Synthesis"))}</span>
        </div>
        <div class="audio-actions">
          <button id="audioSpeedBtn">${speechRate}x</button>
          <button id="audioPlayBtn" class="btn-accent">${isSpeaking ? tr("⏸ 暫停", "⏸ Pause") : tr("▶ 播報", "▶ Play")}</button>
        </div>
      </div>
      ${report.audio_file ? `
        <div class="audio-progress-row">
          <input type="range" id="audioRange" class="audio-range" min="0" max="100" value="0" />
          <span class="audio-time" id="audioTime">0:00 / 0:00</span>
        </div>` : ""}
    </div>
  `;

  const execHtml = (report.executive_summary || []).length
    ? wrapCollapsibleCard(
        "exec",
        tr("今日核心摘要", "Executive Summary"),
        `${report.executive_summary.length} ${tr("則", "items")}`,
        `<ul class="bullet-list">${report.executive_summary.map((x) => `<li>${formatBulletHtml(x)}</li>`).join("")}</ul>`,
        { defaultOpen: true }
      )
    : "";

  const snapList = report.market_snapshot || [];
  const renderTicker = (m) => `
    <div class="ticker dir-${esc(m.direction || "flat")}">
      <div class="ticker-label">${esc(m.label)}</div>
      <div class="ticker-val">${esc(m.value)}</div>
      <div class="ticker-chg ${esc(m.direction || "flat")}">${esc(m.change || "")}</div>
      ${m.as_of ? `<div class="ticker-asof">${esc(m.as_of)}</div>` : ""}
    </div>`;
  const marketBody = snapList.length <= 8
    ? `<div class="market-grid">${snapList.map(renderTicker).join("")}</div>`
    : `<div class="market-grid">${snapList.slice(0, 8).map(renderTicker).join("")}</div>
       <details class="more-tickers">
         <summary>${tr(`展開其餘 ${snapList.length - 8} 項市場數據 ▾`, `Show ${snapList.length - 8} more indicators ▾`)}</summary>
         <div class="market-grid">${snapList.slice(8).map(renderTicker).join("")}</div>
       </details>`;
  const marketHtml = snapList.length
    ? wrapCollapsibleCard(
        "market",
        tr("關鍵市場數據", "Market Snapshot"),
        `${snapList.length} ${tr("項", "items")}`,
        marketBody,
        { defaultOpen: true }
      )
    : "";

  const manageBtnHtml = `<button id="openWatchlistBtn" style="font-size:11.5px;padding:3px 9px;">${tr("⚙ 管理", "⚙ Manage")}</button>`;
  const watchlistBody = (report.watchlist_updates || []).length
    ? `<div class="watchlist-list">
         ${report.watchlist_updates.map((w) => `
           <div class="watch-row">
             <div class="watch-row-top">
               <span class="watch-name">${esc(w.name)}</span>
               <div style="display:flex;gap:5px;align-items:center;">
                 ${w.type === "stock" ? `<span class="badge badge-watch">${tr("個股", "Stock")}</span>` : ""}
                 ${w.signal === "high" ? `<span class="badge badge-high">${tr("高影響", "High")}</span>` : w.signal === "watch" ? `<span class="badge badge-watch">${tr("觀察", "Watch")}</span>` : ""}
               </div>
             </div>
             <div class="watch-status">${esc(w.status)}</div>
             ${w.note ? `<div class="watch-note">${esc(w.note)}</div>` : ""}
             ${w.next_earnings ? `
               <div class="watch-earnings-row">
                 <span>📅 ${tr("下次法說／財報會議", "Next Earnings")}: ${esc(w.next_earnings.event || "")} · ${esc(w.next_earnings.date || "")}</span>
               </div>` : ""}
             ${w.earnings_recap ? `
               <details class="earnings-recap">
                 <summary>📋 ${esc(w.earnings_recap.event_title || tr("查看最新法說／電話會議重點報告", "Latest Earnings Call Recap"))} ▾</summary>
                 ${(w.earnings_recap.metrics || []).length ? `
                   <div><strong>${tr("關鍵財報數據：", "Key Metrics:")}</strong></div>
                   <ul>${w.earnings_recap.metrics.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}
                 ${w.earnings_recap.guidance ? `<div style="margin-bottom:6px;"><strong>${tr("下季財測指引：", "Guidance:")}</strong>${esc(w.earnings_recap.guidance)}</div>` : ""}
                 ${(w.earnings_recap.highlights || []).length ? `
                   <div><strong>${tr("會議重點摘要：", "Call Highlights:")}</strong></div>
                   <ul>${w.earnings_recap.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
                 ${(w.earnings_recap.sources || []).length ? `
                   <div class="sources" style="margin-top:6px;">
                     ${w.earnings_recap.sources.map((s) => `<a class="source-link" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a>`).join("")}
                   </div>` : ""}
               </details>` : ""}
           </div>
         `).join("")}
       </div>`
    : `<p class="subtitle" style="font-size:13px;margin:0;">${tr("本期沒有自選標的動態。可在這裡新增追蹤的個股或總經指標，明早的日報就會開始追蹤。", "No watchlist updates in this issue. Add stocks or macro indicators here to track them starting next edition.")}</p>`;
  const watchlistHtml = wrapCollapsibleCard(
    "watchlist",
    tr("自選關注清單動態", "Watchlist Updates"),
    (report.watchlist_updates || []).length ? `${report.watchlist_updates.length} ${tr("檔", "items")}` : "",
    watchlistBody,
    { defaultOpen: true, actionHtml: manageBtnHtml }
  );

  const topicsHtml = (report.sections || []).length
    ? wrapCollapsibleCard(
        "topics",
        tr("主題快速切換", "Sections"),
        `${(report.sections || []).length} ${tr("個主題", "tabs")}`,
        `<div class="topic-grid">
           ${orderedSections(report).map((s) => `
             <button class="topic-jump" data-jump="${esc(s.id)}">
               <span class="topic-jump-name">${esc(tabShortName(s.id, s.name))}${isTabRead(report.issue_key || report.date, s.id) ? " ✓" : ""}</span>
               <span class="topic-jump-meta">${(s.items || []).length} ${tr("則深度分析 →", "stories →")}</span>
             </button>
           `).join("")}
           ${report.weekly_recap ? `
             <button class="topic-jump" data-jump="weekly">
               <span class="topic-jump-name">${tr("本週回顧", "Weekly Recap")}${isTabRead(report.issue_key || report.date, "weekly") ? " ✓" : ""}</span>
               <span class="topic-jump-meta">${tr("週日特別整理 →", "Sunday Special →")}</span>
             </button>
           ` : ""}
         </div>`,
        { defaultOpen: true }
      )
    : "";

  const watchHtml = (report.watch_ahead || []).length
    ? wrapCollapsibleCard(
        "watch",
        tr("未來 24–72 小時關注焦點", "Watch Ahead (24–72h)"),
        `${report.watch_ahead.length} ${tr("項", "items")}`,
        `<ul class="bullet-list compact">${report.watch_ahead.map((w) => `<li>${formatBulletHtml(w)}</li>`).join("")}</ul>`,
        { defaultOpen: false }
      )
    : "";

  const correctionsHtml = (report.corrections || []).length
    ? wrapCollapsibleCard(
        "corrections",
        tr("更正紀錄", "Corrections"),
        `${report.corrections.length}`,
        `<div class="watchlist-list">
           ${report.corrections.map((c) => `
             <div class="watch-row">
               <div class="watch-row-top">
                 <span class="watch-name">${esc(c.item_headline || tr("內容更正", "Correction"))}</span>
                 <span class="badge badge-watch">${esc(c.corrected_at || "")}</span>
               </div>
               <div class="watch-note"><strong>${tr("原說法：", "Original: ")}</strong>${esc(c.original_claim)}</div>
               <div class="watch-status"><strong>${tr("修正後：", "Corrected: ")}</strong>${esc(c.corrected_claim)}</div>
               <div class="watch-note"><strong>${tr("更正依據：", "Basis: ")}</strong>${esc(c.basis)}</div>
             </div>
           `).join("")}
         </div>`,
        { defaultOpen: true }
      )
    : "";

  const readId = report.issue_key || report.date;
  const sectionTabs = currentTabs.filter((t) => t.id !== "overview");
  const readCount = sectionTabs.filter((t) => isTabRead(readId, t.id)).length;
  const foldToolbar = `
    <div class="fold-toolbar">
      <span class="read-stats-pill">${tr(`閱讀進度 ${readCount}/${sectionTabs.length} 主題`, `Progress ${readCount}/${sectionTabs.length} tabs`)}</span>
      <div style="display:flex;gap:6px;">
        <button class="fold-btn" data-fold="expand">▾ ${tr("全部展開", "Expand All")}</button>
        <button class="fold-btn" data-fold="collapse">▸ ${tr("全部收合", "Collapse All")}</button>
      </div>
    </div>
  `;

  return `
    ${renderMissingTodayBanner(report)}
    ${missingEnBanner}
    <div class="masthead">
      <div class="issue-meta">${report.issue_type === "deepdive" ? "WEEKLY DEEP DIVE" : "DAILY WORLD BRIEF"} · ${esc(report.date)}</div>
      <h1>${esc(report.title || tr("全球政經財金科技深度日報", "Global Macro, Markets & Tech Daily Brief"))}</h1>
      ${report.subtitle ? `<p class="subtitle">${esc(report.subtitle)}</p>` : ""}
    </div>
    ${renderCatchupCard(report)}
    ${audioHtml}
    ${foldToolbar}
    ${execHtml}
    ${marketHtml}
    ${watchlistHtml}
    ${topicsHtml}
    ${renderEarningsCalendar(report)}
    ${renderWatchReview(report)}
    ${watchHtml}
    ${correctionsHtml}
  `;
}

// ---------- Daily status: missing issue, catch-up, prediction review ----------

const ISSUE_EXPECTED_HOUR = 9; // the schedule runs at 08:00 Asia/Taipei
const CATCHUP_MAX_ISSUES = 7;

function taipeiNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

const shortDate = (d) => String(d || "").slice(5).replace("-", "/");
const dailyIssues = () => (currentIndex?.issues || []).filter((it) => (it.issue_type || "daily") === "daily");
const isLatestIssue = (report) => (report.issue_type || "daily") === "daily" && dailyIssues()[0]?.date === report.date;

// Shown on the newest issue when today's issue should exist but doesn't.
function renderMissingTodayBanner(report) {
  if (!isLatestIssue(report)) return "";
  const now = taipeiNow();
  if (report.date >= now.date || now.hour < ISSUE_EXPECTED_HOUR) return "";
  return `
    <div class="card status-banner" role="status">
      <div class="status-banner-title">⚠ 今日（${esc(shortDate(now.date))}）日報尚未發佈</div>
      <p>早上 6:00 的排程可能失敗，或仍在產生中。目前顯示的是 ${esc(report.date)} 的日報。</p>
      <button data-action="recheck">重新檢查</button>
    </div>`;
}

// Issues published after the last one the reader opened (excluding the newest).
// Nothing counts as missed until at least one earlier issue has been read.
function getMissedIssues() {
  const issues = dailyIssues();
  if (issues.length < 2) return [];
  const latest = issues[0].date;
  const map = getReadMap();
  const readBefore = Object.keys(map).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < latest && (map[d] || []).length).sort();
  if (!readBefore.length) return [];
  const lastRead = readBefore[readBefore.length - 1];
  return issues
    .slice(1)
    .filter((it) => it.date > lastRead && !(map[it.date] || []).length)
    .slice(0, CATCHUP_MAX_ISSUES);
}

function renderCatchupCard(report) {
  if (!isLatestIssue(report)) return "";
  const missed = getMissedIssues();
  if (!missed.length) return "";
  return `
    <div class="card catchup-card">
      <div class="card-title">你錯過了 ${missed.length} 期</div>
      <p class="subtitle" style="font-size:13px;margin:0 0 10px;">${missed.map((m) => esc(shortDate(m.date))).join("、")}：把這幾期的高影響新聞整理在一起，幾分鐘就能補上。</p>
      <div style="display:flex;gap:8px;">
        <button class="btn-accent" data-action="catchup-open" style="flex:1;">看錯過的重點</button>
        <button data-action="catchup-dismiss">全部標為已讀</button>
      </div>
    </div>`;
}

async function openCatchup() {
  const missed = getMissedIssues();
  const box = document.getElementById("catchupList");
  box.innerHTML = `<p class="subtitle">正在本機解密錯過的期數…</p>`;
  setModalOpen("catchupModal", true);
  const loaded = await Promise.all(missed.map((m) => fetchIssueCached(m.file).then((r) => ({ m, r }), () => ({ m, r: null }))));
  box.innerHTML = loaded.map(({ m, r }) => {
    if (!r) return `<div class="catchup-day"><div class="catchup-date">${esc(m.date)}</div><p class="subtitle">這期目前無法載入（可能離線）。</p></div>`;
    const highs = [];
    for (const sec of r.sections || []) {
      (sec.items || []).forEach((item) => { if (item.priority === "high") highs.push({ sec, item }); });
    }
    const rows = highs.length
      ? highs.map(({ sec, item }) => `
          <button class="search-hit" data-catchup-file="${esc(m.file)}" data-catchup-tab="${esc(sec.id)}">
            <div class="search-hit-meta">${esc(SHORT_TAB_NAMES[sec.id] || sec.name)}</div>
            <div class="search-hit-title">${esc(item.headline)}</div>
            ${item.summary ? `<div class="search-hit-snip">${esc(String(item.summary).slice(0, 90))}${String(item.summary).length > 90 ? "…" : ""}</div>` : ""}
          </button>`).join("")
      : `<button class="search-hit" data-catchup-file="${esc(m.file)}" data-catchup-tab="overview">
           <div class="search-hit-title">本期沒有高影響新聞</div>
           ${r.subtitle ? `<div class="search-hit-snip">${esc(r.subtitle)}</div>` : ""}
         </button>`;
    return `<div class="catchup-day"><div class="catchup-date">${esc(m.date)}${r.subtitle && highs.length ? ` · ${esc(r.subtitle)}` : ""}</div>${rows}</div>`;
  }).join("");
  box.querySelectorAll("[data-catchup-file]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setModalOpen("catchupModal", false);
      document.getElementById("issueSelect").value = btn.dataset.catchupFile;
      await loadIssue(btn.dataset.catchupFile, btn.dataset.catchupTab);
    });
  });
}

function dismissCatchup() {
  for (const m of getMissedIssues()) markTabRead(m.date, "overview");
  renderActiveTab();
  showToast("已將錯過的期數標為已讀");
}

const REVIEW_STATUS = {
  happened: ["badge-followup", "✓ 如預期", "✓ Confirmed"],
  partial: ["badge-watch", "◐ 部分發生", "◐ Partial"],
  not_happened: ["badge-high", "✗ 未發生", "✗ Missed"],
  pending: ["badge-pending", "… 待揭曉", "… Pending"],
};

// How earlier "watch ahead" calls actually played out.
function renderWatchReview(report) {
  const rows = report.watch_review || [];
  if (!rows.length) return "";
  const body = `
    <div class="review-list">
      ${rows.map((r) => {
        const [cls, zhL, enL] = REVIEW_STATUS[r.status] || REVIEW_STATUS.pending;
        const label = tr(zhL, enL);
        return `
          <div class="review-row">
            <div class="review-top"><span class="review-item">${esc(r.item)}</span><span class="badge ${cls}">${label}</span></div>
            ${r.outcome ? `<div class="review-outcome">${renderBulletList(r.outcome, true)}</div>` : ""}
            ${(r.sources || []).length ? `<div class="sources">${r.sources.map((s) => `<a class="source-link" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a>`).join("")}</div>` : ""}
          </div>`;
      }).join("")}
    </div>`;
  return wrapCollapsibleCard(
    "review",
    tr("預測回顧：之前說要注意的事", "Watch Review: Prior Calls"),
    `${rows.length} ${tr("則", "items")}`,
    body,
    { defaultOpen: false }
  );
}

document.getElementById("reportView").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  if (btn.dataset.action === "recheck") document.getElementById("refreshBtn").click();
  else if (btn.dataset.action === "catchup-open") openCatchup();
  else if (btn.dataset.action === "catchup-dismiss") dismissCatchup();
  else if (btn.dataset.action === "ics-one") downloadIcs([getEarningsEvents(currentReport).dated[Number(btn.dataset.icsIdx)]]);
  else if (btn.dataset.action === "ics-all") {
    e.preventDefault();
    e.stopPropagation();
    downloadIcs(getEarningsEvents(currentReport).dated);
  }
});

document.getElementById("reportView").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-story]");
  if (btn) openStory(btn.dataset.story, currentReport?.date);
});

function renderSection(sec, report) {
  return `
    <div class="section-banner">
      <div>
        <h2>${esc(sec.name)}</h2>
        <span>${esc(report.date)} · ${(sec.items || []).length} ${tr("則分析", "stories")}</span>
      </div>
      <div class="section-banner-actions">
        ${(sec.items || []).length > 1 ? `
          <button class="fold-btn" data-fold="expand">▾ ${tr("全開", "Open All")}</button>
          <button class="fold-btn" data-fold="collapse">▸ ${tr("全收", "Fold All")}</button>` : ""}
        ${sec.id === "industry" ? `<button id="openIndustryCfgBtn" style="font-size:12px;padding:4px 9px;">${tr("⚙ 客製主題", "⚙ Topics")}</button>` : ""}
      </div>
    </div>
    ${(sec.items || []).map((item, idx) => {
      const origItem = (currentReport?.sections || []).find((s) => s.id === sec.id)?.items?.[idx] || item;
      const saved = isBookmarked(report.date, origItem.headline);
      const sectorBadge = item.sector
        ? `<span class="badge badge-watch">${esc(item.sector)}</span>`
        : "";
      const credBadge = item.credibility === "official"
        ? `<span class="badge badge-followup">${tr("官方證實", "Official")}</span>`
        : item.credibility === "corroborated"
          ? `<span class="badge badge-watch">${tr("多方佐證", "Corroborated")}</span>`
          : item.credibility === "rumor"
            ? `<span class="badge badge-rumor">${tr("供應鏈傳聞・待證實", "Supply-Chain Rumor")}</span>`
            : "";
      const priorityBadge = item.priority === "high"
        ? `<span class="badge badge-high">${tr("高影響", "High Impact")}</span>`
        : item.priority === "watch"
          ? `<span class="badge badge-watch">${tr("中期觀察", "Watch")}</span>`
          : "";
      const followBadge = item.is_followup
        ? `<span class="badge badge-followup">${tr("延續追蹤", "Follow-up")}</span>`
        : "";
      const previewText = (item.key_data && item.key_data[0]) || item.summary || "";
      const analysisParts = [item.analysis, item.impact].filter(Boolean);
      const openByDefault = idx === 0 ? " open" : "";
      return `
        <details class="card news-item collapsible-news"${openByDefault}>
          <summary class="news-summary-head">
            <div class="item-meta-row">
              <div class="item-badges">${sectorBadge}${credBadge}${priorityBadge}${followBadge}</div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button class="star-btn ${saved ? "saved" : ""}" data-star-sec="${esc(sec.id)}" data-star-idx="${idx}" title="${tr("收藏這則分析", "Save story")}">
                  ${saved ? tr("★ 已收藏", "★ Saved") : tr("☆ 收藏", "☆ Save")}
                </button>
                <span class="chevron" aria-hidden="true">▾</span>
              </div>
            </div>
            <h3>${esc(item.headline)}</h3>
            ${previewText ? `<p class="news-preview">${esc(previewText)}</p>` : ""}
          </summary>
          <div class="news-body">
            ${item.followup_note ? `<div class="followup-box"><strong>${tr("延續進展：", "Update: ")}</strong>${esc(item.followup_note)}</div>` : ""}
            ${(item.key_data || []).length ? `
              <div class="key-data-strip">
                <div class="layer-tag">${tr("關鍵數據速覽", "Key Numbers")}</div>
                <ul>${item.key_data.map((d) => `<li>${formatBulletHtml(d)}</li>`).join("")}</ul>
              </div>` : ""}
            <div class="layer-facts">
              <div class="layer-tag">${tr("客觀事實 · 重點條列", "Objective Facts")}</div>
              ${renderBulletList(item.summary)}
            </div>
            ${analysisParts.length ? `
              <div class="layer-analysis">
                <div class="layer-tag analysis">${tr("深度評析 · 結構與市場影響", "Deep Analysis · Market Impact")}</div>
                <div class="analysis-body">${renderBulletList(analysisParts, true)}</div>
              </div>` : ""}
            ${item.verification_note ? `
              <details class="verify-details">
                <summary>✓ ${tr(`查核說明（${(item.sources || []).length} 筆來源，點擊展開）`, `Verification notes (${(item.sources || []).length} sources)`)}</summary>
                <p>${esc(item.verification_note)}</p>
              </details>` : ""}
            <div class="sources">
              ${(item.sources || []).map((src) => `
                <a class="source-link" href="${esc(safeUrl(src.url))}" target="_blank" rel="noopener noreferrer">
                  ${esc(src.name)}${src.date ? ` · ${esc(src.date)}` : ""} ↗
                </a>
              `).join("")}
            </div>
            <div class="item-actions">
              ${item.story_id ? `<button class="story-btn" data-story="${esc(item.story_id)}">🧵 ${tr("事件時間軸", "Timeline")}</button>` : "<span></span>"}
              <div class="vote-group">
                ${[1, -1].map((v) => {
                  const on = getVote(report.date, origItem.headline) === v;
                  return `<button class="vote-btn ${on ? "on" : ""}" data-vote="${v}" data-vote-sec="${esc(sec.id)}" data-vote-idx="${idx}" aria-pressed="${on}" title="${v > 0 ? "多報導這類" : "少報導這類"}">${v > 0 ? "👍" : "👎"}</button>`;
                }).join("")}
              </div>
            </div>
          </div>
        </details>
      `;
    }).join("")}
  `;
}

function renderWeeklyRecap(report) {
  const w = report.weekly_recap;
  if (!w) return renderOverview(report);
  return `
    <div class="section-banner">
      <h2>${tr("本週全球回顧", "Weekly Global Recap")}</h2>
      <span>${esc(w.week_range || report.date)}</span>
    </div>
    ${w.summary ? `<div class="card"><div class="card-title">${tr("一週總結", "Week in Review")}</div><p class="news-summary" style="margin:0;">${esc(w.summary)}</p></div>` : ""}
    ${(w.themes || []).map((t) => `
      <div class="card news-item">
        <h3>${esc(t.title)}</h3>
        <p class="news-summary" style="margin:0;">${esc(t.detail)}</p>
      </div>
    `).join("")}
    ${(w.next_week_calendar || []).length ? `
      <div class="card">
        <div class="card-title">${tr("下週重大財經與政治行事曆", "Next Week's Key Calendar")}</div>
        <ul class="exec-list">${w.next_week_calendar.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      </div>` : ""}
  `;
}

// ---------- Research Report Library: Encrypted Images + Safe Markdown Renderer (v3.5) ----------

const decryptedImgCache = new Map();

async function fetchDecryptedImageUrl(relPath, cryptoKey) {
  if (decryptedImgCache.has(relPath)) return decryptedImgCache.get(relPath);
  const res = await fetch(`${relPath}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const iv = buf.slice(0, 12);
  const ct = buf.slice(12);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, ct);
  const mime = /\.jpe?g\.enc$/i.test(relPath) ? "image/jpeg" : /\.webp\.enc$/i.test(relPath) ? "image/webp" : "image/png";
  const url = URL.createObjectURL(new Blob([plainBuf], { type: mime }));
  decryptedImgCache.set(relPath, url);
  return url;
}

function hydrateEncryptedImages(container) {
  const nodes = container.querySelectorAll("[data-enc-img]");
  nodes.forEach(async (holder) => {
    const encFile = holder.dataset.encImg;
    const cap = holder.dataset.encCap || "";
    if (!encFile || !currentCryptoKey) return;
    try {
      const url = await fetchDecryptedImageUrl(`./data/${encFile}`, currentCryptoKey);
      const img = document.createElement("img");
      img.src = url;
      img.alt = cap || "研究圖表";
      img.loading = "lazy";
      img.addEventListener("click", () => openLightbox(url, cap));
      holder.innerHTML = "";
      holder.appendChild(img);
    } catch {
      holder.innerHTML = `<div class="chart-loading">⚠ 圖表無法解密載入（可能處於離線且尚未快取）</div>`;
    }
  });
}

function openLightbox(url, caption) {
  const lb = document.getElementById("lightboxModal");
  const img = document.getElementById("lightboxImg");
  const cap = document.getElementById("lightboxCap");
  if (!lb || !img) return;
  img.src = url;
  cap.textContent = caption || "";
  lb.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

const lbEl = document.getElementById("lightboxModal");
if (lbEl) {
  lbEl.addEventListener("click", () => {
    lbEl.classList.add("hidden");
    const anyOpen = MODAL_IDS.some((m) => !document.getElementById(m)?.classList.contains("hidden"));
    document.body.style.overflow = anyOpen ? "hidden" : "";
  });
}

function formatMdInline(raw) {
  let s = esc(raw);
  // Inline code first so tags inside backticks stay literal
  const codeSlots = [];
  s = s.replace(/`([^`]+)`/g, (_, inner) => {
    codeSlots.push(`<code>${inner}</code>`);
    return `\u0000CODE${codeSlots.length - 1}\u0000`;
  });
  // Markdown links [label](url) -> safe http(s) links only
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const clean = safeUrl(url.replace(/&amp;/g, "&"));
    return clean === "#"
      ? label
      : `<a class="source-link" style="padding:1px 6px;font-size:0.9em;" href="${esc(clean)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  });
  // Bold & italic
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(（])\*([^*\n]+)\*(?=[\s.,;:!?）)]|$)/g, "$1<em>$2</em>");
  // Institutional fact-checking tag pills
  s = s
    .replace(/【Fact】/g, '<span class="fact-tag fact">Fact</span>')
    .replace(/【Estimate】/g, '<span class="fact-tag est">Estimate</span>')
    .replace(/【Forecast】/g, '<span class="fact-tag fcst">Forecast</span>')
    .replace(/【Inference】/g, '<span class="fact-tag inf">Inference</span>')
    .replace(/【Opinion】/g, '<span class="fact-tag op">Opinion</span>')
    .replace(/【Unverified】/g, '<span class="fact-tag unv">Unverified</span>');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSlots[Number(idx)] || "");
  return s;
}

function classifyTableCell(raw, colIdx) {
  if (colIdx === 0) return "";
  const plain = String(raw || "").replace(/\*\*|`|【[^】]+】/g, "").trim();
  if (!plain || plain.length > 22) return "";
  if (/^[+-]?[$¥€£]*(?:NT\$|US\$)?[\d,]+(?:\.\d+)?(?:\s*(?:%|bps|x|X|B|M|K|T|億|萬|兆|倍|年|月|天|季|元|GW|MW|nm))?(?:[-~–—+][\d,.%xXBMKT億萬年]+)?$/.test(plain)) {
    return ' class="num-cell"';
  }
  if (/^(?:Stage\s*\d(?:\.\d)?|TRL\s*\d(?:\s*[-–]\s*\d)?|Tier\s*\d|[A-Z]{1,6}|[0-9]{4}(?:\.[A-Z]{2,3})?|Strong Buy|Buy|Hold|Watchlist|Sell|Avoid|[SABCDE]|N\/A|[0-9]+\/[0-9]+)$/.test(plain)) {
    return ' class="code-cell"';
  }
  return "";
}

function renderMarkdownSafe(mdText) {
  const lines = String(mdText || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let lastHeading = "完整數據表格檢視";
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { i++; continue; }
    // Code fence
    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push(`<pre data-no-swipe="1"><code>${esc(codeLines.join("\n"))}</code></pre>`);
      continue;
    }
    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      out.push("<hr />");
      i++;
      continue;
    }
    // Headings
    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      const lvl = Math.min(4, Math.max(2, hm[1].length));
      lastHeading = hm[2].replace(/\*\*|`|【[^】]+】/g, "").trim();
      out.push(`<h${lvl}>${formatMdInline(hm[2])}</h${lvl}>`);
      i++;
      continue;
    }
    // Blockquote
    if (trimmed.startsWith("> ")) {
      const q = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        q.push(formatMdInline(lines[i].trim().slice(2)));
        i++;
      }
      out.push(`<blockquote>${q.join("<br />")}</blockquote>`);
      continue;
    }
    // Markdown table
    if (trimmed.startsWith("|") && i + 1 < lines.length && lines[i + 1].includes("|") && /---/.test(lines[i + 1])) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const raw = lines[i].trim().replace(/^\|/, "").replace(/\|$/, "");
        const cells = raw.split("|").map((c) => c.trim());
        const isSep = cells.every((c) => /^[-:\s]*$/.test(c));
        if (!isSep) rows.push(cells);
        i++;
      }
      if (rows.length) {
        const head = rows[0];
        const body = rows.slice(1);
        out.push(
          `<div class="md-table-bar"><span>↔ 左右滑動看完整欄位（共 ${head.length} 欄 · 首欄鎖定）</span><button type="button" class="table-expand-btn" data-expand-table="1" data-table-title="${esc(lastHeading)}">⤢ 放大檢視</button></div>` +
          `<div class="md-table-wrap" data-no-swipe="1"><table class="md-table"><thead><tr>${head.map((c) => `<th>${formatMdInline(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${head.map((_, ci) => `<td${classifyTableCell(r[ci], ci)}>${formatMdInline(r[ci] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
        );
      }
      continue;
    }
    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatMdInline(lines[i].trim().replace(/^[-*+]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatMdInline(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }
    // Paragraph
    const pLines = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|>\s|[-*+]\s|\d+\.\s|\||```|[-*_]{3,}$)/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${formatMdInline(pLines.join(" "))}</p>`);
  }
  return out.join("\n");
}

function renderResearchOverview(report) {
  const meta = report.report_meta || {};
  const latestDaily = dailyIssues()[0];
  const backBar = latestDaily
    ? `<div class="report-back-bar">
         <button class="chapter-pill-btn" data-open-file="${esc(latestDaily.file)}">← 返回最新日報（${esc(latestDaily.date)}）</button>
         <button class="chapter-pill-btn" data-open-library="1">📚 切換其他報告</button>
       </div>`
    : "";

  const audioHtml = (report.audio_file || report.audio_brief)
    ? `<div class="audio-bar">
         <div class="audio-top">
           <div class="audio-info">
             <span class="audio-title">🎧 研究報告核心結論語音播報</span>
             <span class="audio-status" id="audioStatus">${isSpeaking ? `神經網路主播播報中（${speechRate}x）` : (report.audio_file ? "台灣神經網路主播 · 本機加密解密播放" : "本機語音合成")}</span>
           </div>
           <div class="audio-actions">
             <button id="audioSpeedBtn">${speechRate}x</button>
             <button id="audioPlayBtn" class="btn-accent">${isSpeaking ? "⏸ 暫停" : "▶ 播報"}</button>
           </div>
         </div>
         ${report.audio_file ? `
           <div class="audio-progress-row">
             <input type="range" id="audioRange" class="audio-range" min="0" max="100" value="0" />
             <span class="audio-time" id="audioTime">0:00 / 0:00</span>
           </div>` : ""}
       </div>`
    : "";

  const kpiHtml = (report.key_metrics || []).length
    ? wrapCollapsibleCard(
        "res_kpi",
        "報告關鍵基準與核心指標",
        `${report.key_metrics.length} 項`,
        `<div class="market-grid">${report.key_metrics.map((m) => `
          <div class="ticker">
            <div class="ticker-label">${esc(m.label)}</div>
            <div class="ticker-val">${esc(m.value)}</div>
            ${m.note ? `<div class="ticker-asof">${esc(m.note)}</div>` : ""}
          </div>`).join("")}</div>`,
        { defaultOpen: true }
      )
    : "";

  const execHtml = (report.executive_summary || []).length
    ? wrapCollapsibleCard(
        "res_exec",
        "研究核心結論速覽",
        `${report.executive_summary.length} 條`,
        `<ul class="bullet-list">${report.executive_summary.map((x) => `<li>${formatBulletHtml(x)}</li>`).join("")}</ul>`,
        { defaultOpen: true }
      )
    : "";

  const readId = report.issue_key || report.date;
  const tocHtml = (report.parts || []).length
    ? wrapCollapsibleCard(
        "res_toc",
        "完整章節目錄（點選直達）",
        `${meta.chapter_count || (report.parts || []).reduce((a, p) => a + (p.chapters || []).length, 0)} 章`,
        (report.parts || []).map((part) => `
          <div class="toc-group-title">${esc(part.name)}（${(part.chapters || []).length} 章）</div>
          <div class="toc-list">
            ${(part.chapters || []).map((ch) => `
              <button class="toc-btn" data-jump-part="${esc(part.id)}" data-jump-ch="${esc(ch.id)}">
                <span>${esc(ch.title)}</span>
                <span style="font-size:11px;color:var(--muted);flex-shrink:0;">${isTabRead(readId, part.id) ? "✓" : "→"}</span>
              </button>
            `).join("")}
          </div>
        `).join(""),
        { defaultOpen: true }
      )
    : "";

  const statBits = [
    meta.chapter_count ? `📑 ${meta.chapter_count} 章` : "",
    meta.chart_count ? `📊 ${meta.chart_count} 圖表` : "",
    meta.total_chars ? `📝 約 ${Math.round(meta.total_chars / 10000)} 萬字` : "",
    meta.cutoff_date ? `📅 ${meta.cutoff_date}` : "",
  ].filter(Boolean);

  return `
    ${backBar}
    <div class="masthead">
      <div class="issue-meta">RESEARCH REPORT LIBRARY · ${esc(report.date)}</div>
      <h1>${esc(report.title || "專屬研究報告")}</h1>
      ${report.subtitle ? `<p class="subtitle">${esc(report.subtitle)}</p>` : ""}
      ${statBits.length ? `<div class="report-editorial-meta">${statBits.map((b) => `<span>${esc(b)}</span>`).join("<span>·</span>")}</div>` : ""}
      ${(meta.tags || []).length ? `<div class="report-meta-pills" style="margin-top:8px;">${meta.tags.map((tg) => `<span class="meta-pill">#${esc(tg)}</span>`).join("")}</div>` : ""}
    </div>
    ${audioHtml}
    ${kpiHtml}
    ${execHtml}
    ${tocHtml}
  `;
}

function renderResearchPart(part, report) {
  const chs = part.chapters || [];
  const jumpBar = chs.length > 1
    ? `<div class="chapter-jump-strip" data-no-swipe="1">
         ${chs.map((ch) => `<button class="chapter-pill-btn" data-scroll-ch="${esc(ch.id)}">${esc(ch.short_title || ch.title.slice(0, 14))}</button>`).join("")}
       </div>`
    : "";
  return `
    <div class="section-banner">
      <div>
        <h2>${esc(part.name)}</h2>
        <span>${esc(report.date)} · 本篇收錄 ${chs.length} 章</span>
      </div>
      <div class="section-banner-actions">
        ${chs.length > 1 ? `
          <button class="fold-btn" data-fold="expand">▾ 全開</button>
          <button class="fold-btn" data-fold="collapse">▸ 全收</button>` : ""}
      </div>
    </div>
    ${jumpBar}
    ${chs.map((ch, idx) => {
      const saved = isBookmarked(report.date, ch.title);
      const chartsHtml = (ch.charts || []).map((c) => `
        <figure class="chart-figure">
          <div data-enc-img="${esc(c.file)}" data-enc-cap="${esc(c.caption || "")}"><div class="chart-loading">🔐 本機解密高解析圖表中…</div></div>
          ${c.caption ? `<figcaption class="chart-caption">${esc(c.caption)}（點擊放大）</figcaption>` : ""}
        </figure>
      `).join("");
      return `
        <details class="card news-item collapsible-news" id="ch-${esc(ch.id)}"${idx === 0 ? " open" : ""}>
          <summary class="news-summary-head">
            <div class="item-meta-row">
              <div class="item-badges">
                <span class="badge badge-watch">${esc(ch.id)}</span>
                ${(ch.charts || []).length ? `<span class="badge badge-followup">📊 ${ch.charts.length} 圖表</span>` : ""}
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button class="star-btn ${saved ? "saved" : ""}" data-star-ch-part="${esc(part.id)}" data-star-ch-idx="${idx}" title="收藏本章">
                  ${saved ? "★ 已收藏" : "☆ 收藏"}
                </button>
                <span class="chevron" aria-hidden="true">▾</span>
              </div>
            </div>
            <h3>${esc(ch.title)}</h3>
            ${ch.preview ? `<p class="news-preview">${esc(ch.preview)}</p>` : ""}
          </summary>
          <div class="news-body">
            <div class="md-content">${renderMarkdownSafe(ch.markdown)}</div>
            ${chartsHtml}
          </div>
        </details>
      `;
    }).join("")}
  `;
}

function renderResearchGallery(report) {
  const list = report.all_charts || [];
  return `
    <div class="section-banner">
      <div>
        <h2>高解析度研究圖表集</h2>
        <span>共 ${list.length} 張加密圖表 · 點擊任意圖表全螢幕放大檢視</span>
      </div>
    </div>
    ${list.map((c) => `
      <div class="card" style="padding:14px;">
        <div class="card-title" style="margin-bottom:8px;">${esc(c.caption || c.file)}</div>
        <figure class="chart-figure" style="margin:0;">
          <div data-enc-img="${esc(c.file)}" data-enc-cap="${esc(c.caption || "")}"><div class="chart-loading">🔐 本機解密高解析圖表中…</div></div>
        </figure>
      </div>
    `).join("")}
  `;
}

function renderActiveTab() {
  if (!currentReport) return;
  const locReport = getLocalizedReport(currentReport);
  currentTabs = buildTabs(locReport);
  markTabRead(currentReport.issue_key || currentReport.date, activeTabId);
  renderTabBar();
  const view = document.getElementById("reportView");
  let bodyHtml = "";
  try {
    if (locReport.issue_type === "research") {
      if (activeTabId === "overview") {
        bodyHtml = renderResearchOverview(locReport);
      } else if (activeTabId === "charts") {
        bodyHtml = renderResearchGallery(locReport);
      } else {
        const part = (locReport.parts || []).find((p) => p.id === activeTabId);
        bodyHtml = part ? renderResearchPart(part, locReport) : renderResearchOverview(locReport);
      }
    } else if (activeTabId === "overview") {
      bodyHtml = renderOverview(locReport);
    } else if (activeTabId === "weekly") {
      bodyHtml = renderWeeklyRecap(locReport);
    } else {
      const sec = (locReport.sections || []).find((s) => s.id === activeTabId);
      bodyHtml = sec ? renderSection(sec, locReport) : renderOverview(locReport);
    }
  } catch (err) {
    // One malformed field shouldn't blank the whole reader; other tabs still work.
    console.error(err);
    bodyHtml = `<div class="card locked-box"><p class="subtitle">${tr("這個分頁的資料格式異常，無法顯示。其他分頁不受影響，可左右滑動或從上方切換。", "This section could not be rendered due to a data error. Other tabs remain available.")}</p></div>`;
  }

  view.innerHTML = `
    ${bodyHtml}
    ${renderPager()}
    <div class="footer-note">
      v4.0 · ${tr("AES-256-GCM 本機端對端解密 · 支援研究報告館、表格獨立滑動鎖定與離線閱讀", "AES-256-GCM Local Decryption · Research Library, Table Gesture Guard & Offline Ready")} · ${esc(currentReport.generated_at || currentReport.date)}
    </div>
  `;

  // Prevent horizontal scrolling inside tables, code blocks, and chapter rails from triggering tab swipe
  view.querySelectorAll(".md-table-wrap, .chapter-jump-strip, pre").forEach((el) => {
    el.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
    el.addEventListener("touchmove", (e) => e.stopPropagation(), { passive: true });
    el.addEventListener("touchend", (e) => e.stopPropagation(), { passive: true });
  });

  // Fullscreen wide table modal trigger
  view.querySelectorAll("[data-expand-table]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const bar = btn.closest(".md-table-bar");
      const wrap = bar?.nextElementSibling;
      if (!wrap || !wrap.classList.contains("md-table-wrap")) return;
      const titleEl = document.getElementById("tableModalTitle");
      const bodyEl = document.getElementById("tableModalBody");
      if (titleEl) titleEl.textContent = btn.dataset.tableTitle || "完整數據表格檢視";
      if (bodyEl) {
        bodyEl.innerHTML = "";
        bodyEl.appendChild(wrap.cloneNode(true));
        bodyEl.scrollTop = 0;
        bodyEl.scrollLeft = 0;
      }
      setModalOpen("tableModal", true);
    });
  });

  updateReadProgress();
  syncFloatingAudio();

  if (locReport.issue_type === "research") {
    hydrateEncryptedImages(view);
    view.querySelectorAll("[data-jump-part]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.jumpPart;
        const cid = btn.dataset.jumpCh;
        switchTab(pid);
        setTimeout(() => {
          const el = document.getElementById(`ch-${cid}`);
          if (el) {
            el.open = true;
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 40);
      });
    });
    view.querySelectorAll("[data-scroll-ch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = document.getElementById(`ch-${btn.dataset.scrollCh}`);
        if (el) {
          el.open = true;
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
    view.querySelectorAll("[data-open-file]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const f = btn.dataset.openFile;
        document.getElementById("issueSelect").value = f;
        await loadIssue(f, "overview");
      });
    });
    view.querySelectorAll("[data-open-library]").forEach((btn) => {
      btn.addEventListener("click", () => openLibraryModal());
    });
    view.querySelectorAll("[data-star-ch-part]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const part = (currentReport.parts || []).find((p) => p.id === btn.dataset.starChPart);
        const ch = part?.chapters?.[Number(btn.dataset.starChIdx)];
        if (part && ch) {
          toggleBookmark(currentReport.date, part.id, part.name, {
            headline: ch.title,
            summary: ch.preview || String(ch.markdown || "").slice(0, 140),
            sources: [],
          });
        }
      });
    });
  }

  view.querySelectorAll("details[data-collapse-id]").forEach((det) => {
    det.addEventListener("toggle", () => {
      setBlockOpen(det.dataset.collapseId, det.open);
    });
  });

  view.querySelectorAll("[data-fold]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const shouldOpen = btn.dataset.fold === "expand";
      view.querySelectorAll("details.collapsible-card, details.collapsible-news").forEach((det) => {
        det.open = shouldOpen;
        if (det.dataset.collapseId) setBlockOpen(det.dataset.collapseId, shouldOpen);
      });
    });
  });

  view.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.jump) switchTab(btn.dataset.jump);
    });
  });

  view.querySelectorAll("[data-vote-sec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = (currentReport.sections || []).find((s) => s.id === btn.dataset.voteSec);
      const item = sec?.items?.[Number(btn.dataset.voteIdx)];
      if (sec && item) toggleVote(currentReport.date, sec, item, Number(btn.dataset.vote));
    });
  });

  view.querySelectorAll("[data-star-sec]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const sec = (currentReport.sections || []).find((s) => s.id === btn.dataset.starSec);
      const item = sec?.items?.[Number(btn.dataset.starIdx)];
      if (sec && item) toggleBookmark(currentReport.date, sec.id, sec.name, item);
    });
  });

  const openWlBtn = document.getElementById("openWatchlistBtn");
  if (openWlBtn) openWlBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openWatchlistModal(false);
  });
  const openIndBtn = document.getElementById("openIndustryCfgBtn");
  if (openIndBtn) openIndBtn.addEventListener("click", () => openWatchlistModal(true));

  const playBtn = document.getElementById("audioPlayBtn");
  if (playBtn) playBtn.addEventListener("click", toggleSpeech);
  const rangeEl = document.getElementById("audioRange");
  if (rangeEl) {
    syncAudioProgress();
    rangeEl.addEventListener("input", (e) => {
      if (audioEl && Number.isFinite(audioEl.duration)) {
        audioEl.currentTime = Number(e.target.value);
        syncAudioProgress();
      }
    });
  }
  const speedBtn = document.getElementById("audioSpeedBtn");
  if (speedBtn) {
    speedBtn.addEventListener("click", () => {
      const speeds = [1.0, 1.15, 1.25, 1.5];
      speechRate = speeds[(speeds.indexOf(speechRate) + 1) % speeds.length];
      speedBtn.textContent = `${speechRate}x`;
      if (audioEl && !audioEl.paused) {
        audioEl.playbackRate = speechRate;
        updateAudioUi(`神經網路主播播報中（${speechRate}x）`);
      } else if (isSpeaking && !currentReport?.audio_file) {
        stopSpeech();
        toggleSpeech();
      }
    });
  }
}

function switchTab(tabId) {
  if (!currentTabs.some((t) => t.id === tabId)) tabId = "overview";
  activeTabId = tabId;
  renderActiveTab();
  window.scrollTo({ top: 0, behavior: "instant" });
}

// Touch swipe left/right between tabs (with multi-layer horizontal scroll conflict guard)
let touchStartX = 0;
let touchStartY = 0;
let swipeIgnored = false;
const swipeArea = document.getElementById("swipeArea");
const NO_SWIPE_SELECTOR = ".md-table-wrap, .md-table, pre, .tabbar, .chapter-jump-strip, .audio-range, .chart-figure, input, select, textarea, [data-no-swipe]";

function shouldIgnoreSwipe(target) {
  if (!isSwipeEnabled()) return true;
  let el = target instanceof Element ? target : target?.parentElement;
  while (el && el !== swipeArea && el !== document.body) {
    if (el.matches && el.matches(NO_SWIPE_SELECTOR)) return true;
    if (el.scrollWidth > el.clientWidth + 4) {
      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
    el = el.parentElement;
  }
  return false;
}

swipeArea.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) {
    swipeIgnored = true;
    return;
  }
  swipeIgnored = shouldIgnoreSwipe(e.target);
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });
swipeArea.addEventListener("touchend", (e) => {
  if (swipeIgnored || !currentReport || e.changedTouches.length !== 1) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.8) {
    const idx = currentTabs.findIndex((t) => t.id === activeTabId);
    if (dx < 0 && idx < currentTabs.length - 1) switchTab(currentTabs[idx + 1].id);
    if (dx > 0 && idx > 0) switchTab(currentTabs[idx - 1].id);
  }
}, { passive: true });

// Local full-text search across all decrypted issues
const SEARCH_CONCURRENCY = 4;
const SEARCH_MAX_HITS = 100;
const pendingIssueFetches = new Map(); // file -> in-flight promise, shared by overlapping searches
let searchSeq = 0;
let searchDebounce = null;

function fetchIssueCached(file) {
  if (decryptedCache.has(file)) return Promise.resolve(decryptedCache.get(file));
  if (!pendingIssueFetches.has(file)) {
    const p = fetchEncryptedJson(`./data/${file}`, currentCryptoKey)
      .then((rep) => {
        rep = normalizeReport(rep);
        decryptedCache.set(file, rep);
        return rep;
      })
      .finally(() => pendingIssueFetches.delete(file));
    pendingIssueFetches.set(file, p);
  }
  return pendingIssueFetches.get(file);
}

async function loadAllIssuesForSearch() {
  if (!currentIndex?.issues || !currentCryptoKey) return { results: [], failed: 0 };
  const metas = currentIndex.issues;
  const reports = new Array(metas.length);
  let next = 0;
  let failed = 0;
  async function worker() {
    while (next < metas.length) {
      const i = next++;
      try {
        reports[i] = await fetchIssueCached(metas[i].file);
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(SEARCH_CONCURRENCY, metas.length) }, worker));
  const results = metas.map((meta, i) => ({ meta, report: reports[i] })).filter((r) => r.report);
  return { results, failed };
}

const joinText = (...parts) => parts.flat().filter(Boolean).join(" ");

// Flattens one report into searchable entries: news items, weekly recap, watchlist, and research report chapters.
function searchEntries(meta, report) {
  const out = [];
  if (report.issue_type === "research") {
    for (const part of report.parts || []) {
      for (const ch of part.chapters || []) {
        out.push({
          tabId: part.id,
          label: `📚 ${part.short_name || part.name}`,
          title: ch.title,
          snippet: ch.preview || String(ch.markdown || "").replace(/[#|*`>\n]+/g, " ").slice(0, 120),
          hay: joinText(report.title, part.name, ch.title, ch.markdown),
        });
      }
    }
    return out.map((e) => ({ ...e, file: meta.file, date: report.date }));
  }
  for (const sec of report.sections || []) {
    for (const item of sec.items || []) {
      out.push({
        tabId: sec.id,
        label: SHORT_TAB_NAMES[sec.id] || sec.name,
        title: item.headline,
        snippet: item.summary,
        hay: joinText(item.headline, item.summary, item.key_data || [], item.analysis, item.impact, item.followup_note),
      });
    }
  }
  const w = report.weekly_recap;
  if (w) {
    out.push({
      tabId: "weekly",
      label: "本週回顧",
      title: `本週回顧 ${w.week_range || ""}`.trim(),
      snippet: w.summary,
      hay: joinText(w.summary, (w.themes || []).map((t) => [t.title, t.detail]), w.next_week_calendar || []),
    });
  }
  for (const r of report.watch_review || []) {
    out.push({
      tabId: "overview",
      label: "預測回顧",
      title: r.item,
      snippet: r.outcome,
      hay: joinText(r.item, r.outcome),
    });
  }
  for (const wu of report.watchlist_updates || []) {
    const r = wu.earnings_recap || {};
    out.push({
      tabId: "overview",
      label: "自選清單",
      title: wu.name,
      snippet: joinText(wu.status, wu.note),
      hay: joinText(wu.name, wu.symbol, wu.status, wu.note, r.event_title, r.metrics || [], r.guidance, r.highlights || []),
    });
  }
  return out.map((e) => ({ ...e, file: meta.file, date: report.date }));
}

async function runSearch(query) {
  const seq = ++searchSeq;
  const box = document.getElementById("searchResults");
  const q = (query || "").trim().toLowerCase();
  if (!q) {
    box.innerHTML = `<p class="subtitle">輸入關鍵字，將在本機即時搜尋所有歷史期數（共 ${(currentIndex?.issues || []).length} 期）。</p>`;
    return;
  }
  box.innerHTML = `<p class="subtitle">正在本機解密並搜尋歷史期數…</p>`;
  const { results, failed } = await loadAllIssuesForSearch();
  if (seq !== searchSeq) return; // a newer query started while we were loading

  const hits = [];
  for (const { meta, report } of results) {
    for (const e of searchEntries(meta, report)) {
      if (e.hay.toLowerCase().includes(q)) hits.push(e);
    }
  }
  const failedNote = failed ? `<p class="subtitle" style="font-size:12px;">（另有 ${failed} 期目前無法載入，未納入搜尋）</p>` : "";
  if (hits.length === 0) {
    box.innerHTML = `<p class="subtitle">找不到包含「${esc(query)}」的歷史紀錄。</p>${failedNote}`;
    return;
  }
  const shown = hits.slice(0, SEARCH_MAX_HITS);
  const moreNote = hits.length > shown.length
    ? `<p class="subtitle" style="font-size:12px;">共 ${hits.length} 筆，僅顯示前 ${shown.length} 筆，請輸入更精確的關鍵字。</p>`
    : "";
  box.innerHTML = shown.map((h, i) => {
    const snip = String(h.snippet || "");
    return `
    <button class="search-hit" data-hit-idx="${i}">
      <div class="search-hit-meta">${esc(h.date)} · ${esc(h.label)}</div>
      <div class="search-hit-title">${esc(h.title)}</div>
      ${snip ? `<div class="search-hit-snip">${esc(snip.slice(0, 90))}${snip.length > 90 ? "…" : ""}</div>` : ""}
    </button>`;
  }).join("") + moreNote + failedNote;
  box.querySelectorAll(".search-hit").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const hit = shown[Number(btn.dataset.hitIdx)];
      setModalOpen("searchModal", false);
      document.getElementById("issueSelect").value = hit.file;
      await loadIssue(hit.file, hit.tabId);
    });
  });
}

function scheduleSearch(query) {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => runSearch(query), 250);
}

const MODAL_IDS = ["searchModal", "bookmarksModal", "watchlistModal", "catchupModal", "storyModal", "libraryModal", "settingsModal", "tableModal"];

function setModalOpen(id, open) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle("hidden", !open);
  const anyOpen = MODAL_IDS.some(
    (m) => {
      const node = document.getElementById(m);
      return node && !node.classList.contains("hidden");
    }
  );
  document.body.style.overflow = anyOpen ? "hidden" : "";
}

MODAL_IDS.forEach((id) => {
  const node = document.getElementById(id);
  if (node) {
    node.addEventListener("click", (e) => {
      if (e.target.id === id) setModalOpen(id, false);
    });
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    MODAL_IDS.forEach((id) => setModalOpen(id, false));
    const lb = document.getElementById("lightboxModal");
    if (lb && !lb.classList.contains("hidden")) {
      lb.classList.add("hidden");
      document.body.style.overflow = "";
    }
  }
});

const settingsBtn = document.getElementById("settingsBtn");
if (settingsBtn) {
  settingsBtn.addEventListener("click", () => {
    syncSettingsUi();
    setModalOpen("settingsModal", true);
  });
}
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
if (closeSettingsBtn) {
  closeSettingsBtn.addEventListener("click", () => setModalOpen("settingsModal", false));
}
const closeTableModalBtn = document.getElementById("closeTableModalBtn");
if (closeTableModalBtn) {
  closeTableModalBtn.addEventListener("click", () => setModalOpen("tableModal", false));
}

document.getElementById("searchBtn").addEventListener("click", () => {
  setModalOpen("searchModal", true);
  const inp = document.getElementById("searchInput");
  runSearch(inp.value);
});
document.getElementById("closeSearchBtn").addEventListener("click", () => {
  setModalOpen("searchModal", false);
});
document.getElementById("searchInput").addEventListener("input", (e) => scheduleSearch(e.target.value));

// Bookmarks modal
function renderBookmarksModal() {
  const box = document.getElementById("bookmarksList");
  const list = getBookmarks();
  if (!list.length) {
    box.innerHTML = `<p class="subtitle">目前尚未收藏文章。閱讀任意主題時，點選右上角「☆ 收藏」即可儲存於本機。</p>`;
    return;
  }
  box.innerHTML = list.map((b, i) => `
    <div class="card" style="padding:14px;">
      <div class="item-meta-row" style="margin-bottom:6px;">
        <span class="search-hit-meta" style="margin:0;">${esc(b.date)} · ${esc(SHORT_TAB_NAMES[b.secId] || b.secName)}</span>
        <button class="star-btn saved" data-rm-bm="${i}">移除</button>
      </div>
      <div class="search-hit-title">${esc(b.headline)}</div>
      <div class="search-hit-snip" style="margin-bottom:8px;">${esc(b.summary)}</div>
      <div class="sources">
        ${(b.sources || []).map((s) => `<a class="source-link" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a>`).join("")}
      </div>
    </div>
  `).join("");
  box.querySelectorAll("[data-rm-bm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const updated = getBookmarks();
      updated.splice(Number(btn.dataset.rmBm), 1);
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
      renderBookmarksModal();
      renderActiveTab();
    });
  });
}
document.getElementById("bookmarksBtn").addEventListener("click", () => {
  renderBookmarksModal();
  setModalOpen("bookmarksModal", true);
});
function researchIssues() {
  return (currentIndex?.issues || []).filter((it) => it.issue_type === "research");
}

function updateLibraryBadge() {
  const btn = document.getElementById("libraryBtn");
  if (!btn) return;
  const cnt = researchIssues().length;
  btn.classList.toggle("has-reports", cnt > 0);
  btn.innerHTML = cnt > 0 ? `📚<span class="lib-count-dot">${cnt}</span>` : "📚";
}

function openLibraryModal() {
  const box = document.getElementById("libraryList");
  const list = researchIssues();
  if (!list.length) {
    box.innerHTML = `<div class="card" style="padding:14px;"><p class="subtitle" style="margin:0;">目前報告館尚未收錄自製研究報告。透過 <code>scripts/publish-report.mjs</code> 即可將任何 Markdown／多章節研究報告加密上架至此處閱讀。</p></div>`;
  } else {
    const curFile = document.getElementById("issueSelect")?.value || "";
    box.innerHTML = list.map((it) => `
      <button class="lib-card ${it.file === curFile ? "active-report" : ""}" data-lib-file="${esc(it.file)}">
        <div class="search-hit-meta">📚 ${esc(it.date)}${it.chapter_count ? ` · ${it.chapter_count} 章` : ""}${it.chart_count ? ` · ${it.chart_count} 圖表` : ""}${it.file === curFile ? " · 目前閱讀中" : ""}</div>
        <div class="search-hit-title">${esc(it.title)}</div>
        ${it.subtitle ? `<div class="search-hit-snip">${esc(it.subtitle)}</div>` : ""}
        ${(it.tags || []).length ? `<div class="report-meta-pills" style="margin-top:7px;">${it.tags.map((tg) => `<span class="meta-pill">#${esc(tg)}</span>`).join("")}</div>` : ""}
      </button>
    `).join("");
    box.querySelectorAll("[data-lib-file]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const f = btn.dataset.libFile;
        setModalOpen("libraryModal", false);
        document.getElementById("issueSelect").value = f;
        await loadIssue(f, "overview");
      });
    });
  }
  setModalOpen("libraryModal", true);
}

const libBtn = document.getElementById("libraryBtn");
if (libBtn) libBtn.addEventListener("click", openLibraryModal);
const closeLibBtn = document.getElementById("closeLibraryBtn");
if (closeLibBtn) closeLibBtn.addEventListener("click", () => setModalOpen("libraryModal", false));

document.getElementById("closeStoryBtn").addEventListener("click", () => setModalOpen("storyModal", false));
document.getElementById("closeCatchupBtn").addEventListener("click", () => setModalOpen("catchupModal", false));
document.getElementById("closeBookmarksBtn").addEventListener("click", () => {
  setModalOpen("bookmarksModal", false);
});

// Watchlist Manager Modal (Local edit + optional encrypted GitHub Sync)
const WL_LOCAL_KEY = "wb_watchlist_local_v1";
const GH_TOKEN_KEY = "wb_gh_sync_token_v1";
const GH_SYNC_REPO_KEY = "wb_gh_sync_repo_v1";
// Legacy target: the Pages repo itself. A token for it can also rewrite this app,
// so prefer a separate private sync repo (set in the watchlist settings panel).
const PAGES_REPO = "VineRo/wb-291128492f";
const WL_MAX_ITEMS = 50;
const IND_MAX_TOPICS = 20;
const DEFAULT_INDUSTRY_TOPICS = [
  { name: "CoWoS／先進封裝", focus: "台積電、日月光、矽品、精材、CoWoS-L 產能與外包" },
  { name: "HBM 記憶體", focus: "SK 海力士、美光、三星、HBM4 驗證與設備訂單" },
  { name: "AI 伺服器 ODM", focus: "鴻海、廣達、緯創、緯穎、GB300 與 Vera Rubin 機櫃出貨" },
  { name: "矽光子", focus: "台積電 COUPE、CPO 交換器、博通、輝達、光電測試與 InP 基板" },
  { name: "生技", focus: "FDA 藥證審查、臨床試驗數據、大藥廠併購與授權" },
  { name: "航運", focus: "Drewry／SCFI 運價、紅海繞道、荷姆茲海峽通行量與貨櫃航商" },
];
let editableWatchlist = { updated_at: new Date().toISOString(), items: [], industry_topics: DEFAULT_INDUSTRY_TOPICS };

// Files the phone writes: in the separate sync repo at its root, or (legacy) under data/ in the Pages repo.
function getSyncTarget(name = "watchlist.enc") {
  const repo = localStorage.getItem(GH_SYNC_REPO_KEY) || PAGES_REPO;
  return { repo, path: repo === PAGES_REPO ? `data/${name}` : name };
}

// Encrypts obj and writes it to the sync repo via the GitHub Contents API.
async function putEncryptedToGitHub(name, obj, message) {
  const token = localStorage.getItem(GH_TOKEN_KEY);
  if (!token) throw Object.assign(new Error("no token"), { noToken: true });
  const encStr = await encryptJsonPayload(obj, currentCryptoKey);
  const contentB64 = btoa(unescape(encodeURIComponent(encStr)));
  const target = getSyncTarget(name);
  const apiUrl = `https://api.github.com/repos/${target.repo}/contents/${target.path}`;
  const auth = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" };
  let sha;
  const getRes = await fetch(apiUrl, { headers: auth });
  if (getRes.ok) {
    sha = (await getRes.json()).sha;
  } else if (getRes.status !== 404) {
    throw new Error(getRes.status === 401 || getRes.status === 403 ? "Token 無效或沒有此 repo 權限" : `GitHub HTTP ${getRes.status}`);
  }
  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: contentB64, ...(sha ? { sha } : {}) }),
  });
  if (!putRes.ok) throw new Error(`GitHub HTTP ${putRes.status}`);
}

function renderWatchlistModalItems() {
  const box = document.getElementById("wlItemsList");
  const items = editableWatchlist.items || [];
  if (!items.length) {
    box.innerHTML = `<p class="subtitle">目前清單為空，請於下方新增標的。</p>`;
    return;
  }
  box.innerHTML = items.map((it, i) => `
    <div class="wl-item-row">
      <div>
        <div style="font-weight:800;font-size:14px;">${esc(it.name)} <span style="font-weight:600;color:var(--muted);font-size:12px;">${esc(it.symbol || "")}</span></div>
        <div style="font-size:11.5px;color:var(--accent);">${it.type === "stock" ? "📈 個股（追蹤法說／財報會議）" : "🌐 總經／指數／商品"}</div>
      </div>
      <button data-rm-wl="${i}" style="color:var(--signal);border-color:var(--border);">移除</button>
    </div>
  `).join("");
  box.querySelectorAll("[data-rm-wl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editableWatchlist.items.splice(Number(btn.dataset.rmWl), 1);
      editableWatchlist.updated_at = new Date().toISOString();
      localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(editableWatchlist));
      renderWatchlistModalItems();
    });
  });
}

function renderIndustryTopicsModal() {
  const box = document.getElementById("indTopicsList");
  if (!box) return;
  const topics = editableWatchlist.industry_topics || [];
  if (!topics.length) {
    box.innerHTML = `<p class="subtitle">目前未設定產業主題，請於下方新增。</p>`;
    return;
  }
  box.innerHTML = topics.map((t, i) => `
    <div class="wl-item-row">
      <div>
        <div style="font-weight:800;font-size:14px;">${esc(t.name)}</div>
        ${t.focus ? `<div style="font-size:11.5px;color:var(--muted);">${esc(t.focus)}</div>` : ""}
      </div>
      <button data-rm-ind="${i}" style="color:var(--signal);border-color:var(--border);">移除</button>
    </div>
  `).join("");
  box.querySelectorAll("[data-rm-ind]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editableWatchlist.industry_topics.splice(Number(btn.dataset.rmInd), 1);
      editableWatchlist.updated_at = new Date().toISOString();
      localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(editableWatchlist));
      renderIndustryTopicsModal();
    });
  });
}

async function openWatchlistModal(scrollToIndustry = false) {
  setModalOpen("watchlistModal", true);
  document.getElementById("ghTokenInput").value = localStorage.getItem(GH_TOKEN_KEY) || "";
  document.getElementById("ghRepoInput").value = localStorage.getItem(GH_SYNC_REPO_KEY) || "";
  try {
    const remote = await fetchEncryptedJson("./data/watchlist.enc", currentCryptoKey);
    const localRaw = localStorage.getItem(WL_LOCAL_KEY);
    const local = localRaw ? JSON.parse(localRaw) : null;
    const rTs = Date.parse(remote.updated_at || 0) || 0;
    const lTs = local ? (Date.parse(local.updated_at || 0) || 0) : 0;
    editableWatchlist = lTs > rTs ? local : remote;
  } catch {
    const localRaw = localStorage.getItem(WL_LOCAL_KEY);
    editableWatchlist = localRaw
      ? JSON.parse(localRaw)
      : {
          updated_at: new Date().toISOString(),
          items: (currentReport?.watchlist_updates || []).map((w) => ({
            name: w.name,
            symbol: w.symbol || "",
            type: w.type || "macro",
          })),
          industry_topics: DEFAULT_INDUSTRY_TOPICS,
        };
  }
  if (!Array.isArray(editableWatchlist.industry_topics)) {
    editableWatchlist.industry_topics = [...DEFAULT_INDUSTRY_TOPICS];
  }
  renderWatchlistModalItems();
  renderIndustryTopicsModal();
  if (scrollToIndustry) {
    const sec = document.getElementById("industryTopicsSection");
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

document.getElementById("closeWatchlistBtn").addEventListener("click", () => {
  setModalOpen("watchlistModal", false);
});

document.getElementById("wlAddBtn").addEventListener("click", () => {
  const name = document.getElementById("wlNameInput").value.trim();
  const symbol = document.getElementById("wlSymbolInput").value.trim();
  const type = document.getElementById("wlTypeSelect").value;
  if (!name) {
    showToast("請輸入標的名稱");
    return;
  }
  editableWatchlist.items = editableWatchlist.items || [];
  if (editableWatchlist.items.length >= WL_MAX_ITEMS) {
    showToast(`清單最多 ${WL_MAX_ITEMS} 項`);
    return;
  }
  editableWatchlist.items.push({ name, symbol, type });
  editableWatchlist.updated_at = new Date().toISOString();
  localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(editableWatchlist));
  document.getElementById("wlNameInput").value = "";
  document.getElementById("wlSymbolInput").value = "";
  renderWatchlistModalItems();
  showToast(`已加入 ${name}`);
});

document.getElementById("indAddBtn").addEventListener("click", () => {
  const name = document.getElementById("indNameInput").value.trim();
  const focus = document.getElementById("indFocusInput").value.trim();
  if (!name) {
    showToast("請輸入產業主題名稱");
    return;
  }
  editableWatchlist.industry_topics = editableWatchlist.industry_topics || [];
  if (editableWatchlist.industry_topics.length >= IND_MAX_TOPICS) {
    showToast(`產業主題最多 ${IND_MAX_TOPICS} 項`);
    return;
  }
  editableWatchlist.industry_topics.push(focus ? { name, focus } : { name });
  editableWatchlist.updated_at = new Date().toISOString();
  localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(editableWatchlist));
  document.getElementById("indNameInput").value = "";
  document.getElementById("indFocusInput").value = "";
  renderIndustryTopicsModal();
  showToast(`已加入產業主題：${name}`);
});

document.getElementById("saveGhTokenBtn").addEventListener("click", () => {
  const tok = document.getElementById("ghTokenInput").value.trim();
  const repo = document.getElementById("ghRepoInput").value.trim();
  if (repo && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    showToast("同步 repo 格式應為 owner/name");
    return;
  }
  if (repo) localStorage.setItem(GH_SYNC_REPO_KEY, repo);
  else localStorage.removeItem(GH_SYNC_REPO_KEY);
  if (!tok) {
    localStorage.removeItem(GH_TOKEN_KEY);
    showToast("已清除本機同步 Token");
  } else {
    localStorage.setItem(GH_TOKEN_KEY, tok);
    showToast("已儲存同步 Token 至本機");
  }
});

document.getElementById("wlCopyBtn").addEventListener("click", async () => {
  const summary = (editableWatchlist.items || [])
    .map((it) => `- ${it.name}${it.symbol ? ` (${it.symbol})` : ""} [${it.type === "stock" ? "個股" : "總經"}]`)
    .join("\n");
  const indSummary = (editableWatchlist.industry_topics || [])
    .map((t) => `- ${t.name}${t.focus ? `（${t.focus}）` : ""}`)
    .join("\n");
  const text = `請幫我更新 Daily World Brief 的自選清單為：\n${summary}\n\n產業深水區主題：\n${indSummary}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast("已複製清單，可直接貼給 Antigravity 更新");
  } catch {
    prompt("請複製以下清單：", text);
  }
});

document.getElementById("wlSyncBtn").addEventListener("click", async () => {
  editableWatchlist.updated_at = new Date().toISOString();
  localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(editableWatchlist));
  const token = localStorage.getItem(GH_TOKEN_KEY);
  if (!token) {
    showToast("已存於本機；請設定下方 Token 或點「複製清單」同步回排程");
    return;
  }
  try {
    showToast("正在加密並同步至排程…");
    await putEncryptedToGitHub("watchlist.enc", editableWatchlist, "Sync encrypted watchlist from mobile");
    showToast("✓ 已加密同步！明早 8:00 自動生效");
  } catch (err) {
    console.error(err);
    showToast(`同步失敗：${err.message}`);
  }
});

// ---------- Story timeline (items sharing a story_id across issues) ----------

async function openStory(storyId, fromDate) {
  const box = document.getElementById("storyList");
  box.innerHTML = `<p class="subtitle">正在本機整理這個事件的發展…</p>`;
  setModalOpen("storyModal", true);
  // Index entries list their story ids (new issues); older issues without the list are skipped.
  const metas = (currentIndex?.issues || []).filter((m) => (m.stories || []).includes(storyId));
  const loaded = await Promise.all(metas.map((m) => fetchIssueCached(m.file).then((r) => ({ m, r }), () => ({ m, r: null }))));
  const entries = [];
  let failed = 0;
  for (const { m, r } of loaded) {
    if (!r) { failed++; continue; }
    for (const sec of r.sections || []) {
      for (const item of sec.items || []) {
        if (item.story_id === storyId) entries.push({ file: m.file, date: r.date, sec, item });
      }
    }
  }
  entries.sort((a, b) => a.date.localeCompare(b.date));
  const note = entries.length <= 1
    ? `<p class="subtitle" style="font-size:12.5px;">這是這個事件目前唯一的一則報導，之後的發展會自動串在這裡。</p>`
    : `<p class="subtitle" style="font-size:12.5px;">共 ${entries.length} 則，從 ${esc(shortDate(entries[0].date))} 到 ${esc(shortDate(entries[entries.length - 1].date))}。</p>`;
  box.innerHTML = note + `<div class="timeline">${entries.map((e, i) => `
      <button class="timeline-item ${e.date === fromDate ? "current" : ""}" data-story-file="${esc(e.file)}" data-story-tab="${esc(e.sec.id)}">
        <div class="timeline-date">${esc(e.date)} · ${esc(SHORT_TAB_NAMES[e.sec.id] || e.sec.name)}${e.date === fromDate ? " · 目前這則" : ""}</div>
        <div class="search-hit-title">${esc(e.item.headline)}</div>
        <div class="search-hit-snip">${esc(String((i > 0 && e.item.followup_note) || e.item.summary || "").slice(0, 110))}</div>
      </button>`).join("")}</div>` +
    (failed ? `<p class="subtitle" style="font-size:12px;">（另有 ${failed} 期目前無法載入）</p>` : "");
  box.querySelectorAll("[data-story-file]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setModalOpen("storyModal", false);
      document.getElementById("issueSelect").value = btn.dataset.storyFile;
      await loadIssue(btn.dataset.storyFile, btn.dataset.storyTab);
    });
  });
}

// ---------- Earnings calendar (+ .ics export, generated on device) ----------

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function getEarningsEvents(report) {
  const today = taipeiNow().date;
  const dated = [];
  const undated = [];
  for (const w of report.watchlist_updates || []) {
    const ne = w.next_earnings;
    if (!ne) continue;
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(ne.date_iso || "") ? ne.date_iso : (String(ne.date || "").match(/^\d{4}-\d{2}-\d{2}/) || [])[0];
    const ev = { name: w.name, symbol: w.symbol || "", event: ne.event || "法說會", dateText: ne.date || "", confirmed: Boolean(ne.confirmed), iso };
    if (iso && iso >= today) dated.push(ev);
    else if (!iso) undated.push(ev);
  }
  dated.sort((a, b) => a.iso.localeCompare(b.iso));
  return { dated, undated, today };
}

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

function renderEarningsCalendar(report) {
  const { dated, undated, today } = getEarningsEvents(report);
  if (!dated.length && !undated.length) return "";
  const rows = dated.map((e, i) => {
    const d = daysBetween(today, e.iso);
    const wd = WEEKDAYS[new Date(`${e.iso}T00:00:00Z`).getUTCDay()];
    return `
      <div class="earn-row">
        <div class="earn-when"><div class="earn-d">${d === 0 ? "今天" : `D-${d}`}</div><div class="earn-date">${esc(shortDate(e.iso))}（${wd}）</div></div>
        <div class="earn-what">
          <div class="earn-name">${esc(e.name)}</div>
          <div class="earn-event">${esc(e.event)} <span class="badge ${e.confirmed ? "badge-followup" : "badge-pending"}">${e.confirmed ? "已公告" : "預估"}</span></div>
        </div>
        <button class="earn-ics" data-action="ics-one" data-ics-idx="${i}" title="加入行事曆">📅</button>
      </div>`;
  }).join("");
  const undatedRows = undated.map((e) => `
      <div class="earn-row muted">
        <div class="earn-when"><div class="earn-d">未定</div></div>
        <div class="earn-what"><div class="earn-name">${esc(e.name)}</div><div class="earn-event">${esc(e.event)} · ${esc(e.dateText)}</div></div>
      </div>`).join("");
  return wrapCollapsibleCard(
    "earnings",
    tr("近期法說會／財報會議", "Upcoming Earnings Calls"),
    `${dated.length + undated.length} ${tr("場", "events")}`,
    `<div class="earn-list">${rows}${undatedRows}</div>`,
    {
      defaultOpen: false,
      actionHtml: dated.length > 1 ? `<button data-action="ics-all" style="font-size:11.5px;padding:3px 9px;">📅 ${tr("全部加入", "Add All")}</button>` : "",
    }
  );
}

function icsEscape(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// RFC 5545 line folding at 75 octets, without splitting a UTF-8 character.
function icsFold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

function stableHash(s) {
  let h = 5381;
  for (const ch of s) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(16);
}

function buildIcs(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Daily World Brief//Earnings//ZH-TW", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    const start = e.iso.replace(/-/g, "");
    const end = new Date(Date.parse(`${e.iso}T00:00:00Z`) + 86400000).toISOString().slice(0, 10).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      // Same UID for the same company + event, so re-importing updates instead of duplicating.
      `UID:wb-${stableHash(`${e.symbol || e.name}|${e.event}`)}@world-brief`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      icsFold(`SUMMARY:${icsEscape(`${e.name} ${e.event}${e.confirmed ? "" : "（預估）"}`)}`),
      icsFold(`DESCRIPTION:${icsEscape(`${e.dateText || e.iso}｜來源：Daily World Brief`)}`),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:法說會提醒", "TRIGGER:-P1D", "END:VALARM",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function downloadIcs(events) {
  const list = (events || []).filter(Boolean);
  if (!list.length) return;
  const blob = new Blob([buildIcs(list)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = list.length === 1 ? `${list[0].symbol || list[0].name}-earnings.ics`.replace(/[\\/:*?"<>|\s]+/g, "_") : "watchlist-earnings.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  showToast(list.length === 1 ? "已產生行事曆檔案" : `已產生 ${list.length} 個法說會行事曆事件`);
}

// ---------- Reader feedback (👍/👎) → encrypted sync → agent reads feedback.json ----------

const FEEDBACK_KEY = "wb_feedback_v1";
const FEEDBACK_MAX = 300;
const FEEDBACK_SYNC_DELAY = 4000;
let feedbackSyncTimer = null;

function getFeedback() {
  try {
    const f = JSON.parse(localStorage.getItem(FEEDBACK_KEY) || "null");
    if (f && Array.isArray(f.items)) return f;
  } catch {}
  return { updated_at: new Date().toISOString(), items: [] };
}

function getVote(date, headline) {
  return getFeedback().items.find((x) => x.date === date && x.headline === String(headline).slice(0, 150))?.vote || 0;
}

function toggleVote(date, sec, item, vote) {
  const fb = getFeedback();
  const headline = String(item.headline).slice(0, 150);
  const prev = fb.items.find((x) => x.date === date && x.headline === headline);
  fb.items = fb.items.filter((x) => x !== prev);
  if (!prev || prev.vote !== vote) {
    const entry = { date, section: sec.id, headline, vote };
    if (item.sector) entry.sector = String(item.sector).slice(0, 40);
    fb.items.unshift(entry);
  }
  fb.items = fb.items.slice(0, FEEDBACK_MAX);
  fb.updated_at = new Date().toISOString();
  localStorage.setItem(FEEDBACK_KEY, JSON.stringify(fb));
  renderActiveTab();
  const removed = prev && prev.vote === vote;
  showToast(removed ? "已取消回饋" : vote > 0 ? "👍 之後會多報導這類" : "👎 之後會少報導這類");
  clearTimeout(feedbackSyncTimer);
  feedbackSyncTimer = setTimeout(syncFeedback, FEEDBACK_SYNC_DELAY);
}

// This device's list is authoritative (last writer wins across devices).
async function syncFeedback() {
  try {
    await putEncryptedToGitHub("feedback.enc", getFeedback(), "Sync encrypted reader feedback");
  } catch (err) {
    if (err.noToken) {
      try {
        if (!localStorage.getItem("wb_feedback_hint_v1")) {
          localStorage.setItem("wb_feedback_hint_v1", "1");
          showToast("回饋已存在本機；在「管理清單」設定同步 Token 後會自動送回排程");
        }
      } catch {}
      return;
    }
    console.error(err);
    showToast(`回饋同步失敗：${err.message}`);
  }
}

let loadIssueSeq = 0;

async function loadIssue(file, targetTab = "overview") {
  const seq = ++loadIssueSeq; // only the most recent selection may touch the view
  stopSpeech();
  document.getElementById("loadingView").classList.remove("hidden");
  const view = document.getElementById("reportView");
  view.classList.add("hidden");
  try {
    const rep = normalizeReport(await fetchEncryptedJson(`./data/${file}`, currentCryptoKey));
    if (seq !== loadIssueSeq) return;
    decryptedCache.set(file, rep);
    currentReport = rep;
    currentTabs = buildTabs(currentReport);
    activeTabId = currentTabs.some((t) => t.id === targetTab) ? targetTab : "overview";
    renderActiveTab();
  } catch (err) {
    if (seq !== loadIssueSeq) return;
    console.error(err);
    // Clear the previous issue so tabs/swipes don't show it under the new selection.
    currentReport = null;
    currentTabs = [];
    renderTabBar();
    view.innerHTML = `
      <div class="card locked-box">
        <p class="subtitle">${esc(describeLoadError(err))}</p>
        <button id="retryIssueBtn" class="btn-primary">重試</button>
      </div>`;
    document.getElementById("retryIssueBtn").addEventListener("click", () => loadIssue(file, targetTab));
  } finally {
    if (seq === loadIssueSeq) {
      document.getElementById("loadingView").classList.add("hidden");
      view.classList.remove("hidden");
    }
  }
}

// Older issues may predate the publish-time type checks: coerce list fields so a
// stray string renders as one bullet instead of breaking the tab.
function normalizeReport(rep) {
  const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);
  if (!rep || typeof rep !== "object") return rep;
  for (const k of ["executive_summary", "watch_ahead", "market_snapshot", "watchlist_updates", "sections", "watch_review", "corrections"]) {
    if (rep[k] !== undefined) rep[k] = asList(rep[k]);
  }
  for (const sec of rep.sections || []) {
    if (!sec || typeof sec !== "object") continue;
    sec.items = asList(sec.items);
    for (const it of sec.items) {
      if (!it || typeof it !== "object") continue;
      for (const k of ["key_data", "sources"]) if (it[k] !== undefined) it[k] = asList(it[k]);
    }
  }
  for (const w of rep.watchlist_updates || []) {
    const r = w?.earnings_recap;
    if (r && typeof r === "object") for (const k of ["metrics", "highlights", "sources"]) if (r[k] !== undefined) r[k] = asList(r[k]);
  }
  const wr = rep.weekly_recap;
  if (wr && typeof wr === "object") for (const k of ["themes", "next_week_calendar"]) if (wr[k] !== undefined) wr[k] = asList(wr[k]);
  return rep;
}

async function boot(rawKey) {
  const lockedView = document.getElementById("lockedView");
  const loadingView = document.getElementById("loadingView");
  const reportView = document.getElementById("reportView");
  const stickyHeader = document.getElementById("stickyHeader");

  if (!rawKey) {
    loadingView.classList.add("hidden");
    lockedView.classList.remove("hidden");
    return;
  }

  try {
    lockedView.classList.add("hidden");
    loadingView.classList.remove("hidden");

    currentCryptoKey = await importAesKey(rawKey);
    currentIndex = await fetchEncryptedJson("./data/index.enc", currentCryptoKey);
    currentKeyStr = rawKey;
    localStorage.setItem(STORAGE_KEY, rawKey);
    if (window.location.hash !== `#${rawKey}`) {
      history.replaceState(null, "", `#${rawKey}`);
    }

    const select = document.getElementById("issueSelect");
    const allIssues = currentIndex.issues || [];
    const briefs = allIssues.filter((it) => it.issue_type !== "research");
    const researches = allIssues.filter((it) => it.issue_type === "research");
    const optHtml = (it) => {
      if (it.issue_type === "research") {
        const shortT = String(it.title || "研究報告").slice(0, 14);
        return `<option value="${esc(it.file)}">📚 ${esc(it.date)} ${esc(shortT)}</option>`;
      }
      return `<option value="${esc(it.file)}">${esc(it.date)}${it.issue_type === "deepdive" ? " 專題" : it.has_weekly_recap ? " 週報" : ""}</option>`;
    };
    if (researches.length && briefs.length) {
      select.innerHTML =
        `<optgroup label="每日日報與專題">${briefs.map(optHtml).join("")}</optgroup>` +
        `<optgroup label="📚 專屬研究報告館">${researches.map(optHtml).join("")}</optgroup>`;
    } else {
      select.innerHTML = allIssues.map(optHtml).join("");
    }
    updateLibraryBadge();

    stickyHeader.classList.remove("hidden");
    const initialIssue = briefs[0] || allIssues[0];
    if (initialIssue) {
      select.value = initialIssue.file;
      let restoreTab = "overview";
      try {
        restoreTab = sessionStorage.getItem("wb_restore_tab") || "overview";
        sessionStorage.removeItem("wb_restore_tab");
      } catch {}
      await loadIssue(initialIssue.file, restoreTab);
    } else {
      loadingView.classList.add("hidden");
      reportView.innerHTML = `<div class="card"><p>目前尚無已發佈的日報。</p></div>`;
      reportView.classList.remove("hidden");
    }
  } catch (err) {
    console.error(err);
    loadingView.classList.add("hidden");
    reportView.classList.add("hidden");
    stickyHeader.classList.add("hidden");
    // importAesKey throws a plain Error for a malformed key, so no kind means "key".
    document.getElementById("lockedMsg").textContent = describeLoadError(err.kind ? err : { kind: "key" });
    lockedView.classList.remove("hidden");
  }
}

document.getElementById("issueSelect").addEventListener("change", (e) => {
  if (e.target.value) loadIssue(e.target.value);
});

const DATA_CACHE_NAME = "world-brief-data-v1"; // must match DATA_CACHE in sw.js
document.getElementById("refreshBtn").addEventListener("click", async () => {
  decryptedCache.clear();
  if ("caches" in window) {
    try {
      // Drop only this app's shell caches. Keep downloaded issues for offline reading,
      // and never touch caches of other apps on the same github.io origin.
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("world-brief-") && k !== DATA_CACHE_NAME).map((k) => caches.delete(k)));
    } catch {}
  }
  if ("serviceWorker" in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {}
  }
  try { sessionStorage.setItem("wb_restore_tab", activeTabId); } catch {}
  showToast("正在重新載入最新版本…");
  const hash = currentKeyStr ? `#${currentKeyStr}` : window.location.hash;
  window.location.replace(`${window.location.pathname}?r=${Date.now()}${hash}`);
});

document.getElementById("unlockBtn").addEventListener("click", () => {
  const k = extractKeyFromInput(document.getElementById("manualKeyInput").value);
  boot(k);
});

const hashKey = extractKeyFromInput(window.location.hash);
const initialKey = hashKey || localStorage.getItem(STORAGE_KEY) || "";
boot(initialKey);
