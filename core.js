/* =====================================================================
   0. SAFE STORAGE & DEVICE PRE-CHECK (PC vs TABLET vs MOBILE)
   ===================================================================== */
function safeStorageGet(key, fallback = null) {
    try {
        const val = localStorage.getItem(key);
        return val === null ? fallback : val;
    } catch {
        return fallback;
    }
}

function safeStorageSet(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Ignore storage quota or private-mode security errors
    }
}

function detectDeviceProfile() {
    const ua = navigator.userAgent || '';
    let uaMobile = false;
    try { uaMobile = Boolean(navigator.userAgentData && navigator.userAgentData.mobile); } catch {}
    const isPhoneUA = uaMobile || /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isTabletUA = /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)
        || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    const vw = window.innerWidth || screen.width || 1280;
    const vh = window.innerHeight || screen.height || 720;
    const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const touchPoints = navigator.maxTouchPoints || 0;
    const hasTouch = touchPoints > 0 || coarse || 'ontouchstart' in window;

    let detected = 'pc';
    if (isPhoneUA || vw < 768 || (coarse && vw < 900 && !isTabletUA)) {
        detected = 'mobile';
    } else if (isTabletUA || (coarse && vw <= 1024) || (vw >= 768 && vw < 1024)) {
        detected = 'tablet';
    }
    return {
        detected,
        isPhoneUA,
        isTabletUA,
        hasTouch,
        coarse,
        vw,
        vh,
        dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
        orientation: vw >= vh ? 'LANDSCAPE' : 'PORTRAIT'
    };
}

function isCompactDevice() {
    return state.deviceMode === 'mobile' || state.deviceMode === 'tablet';
}

/* =====================================================================
   1. GLOBAL STATE & PERSONAS
   ===================================================================== */
const INITIAL_DEVICE_PREF = (() => {
    const raw = safeStorageGet('ULTRON_DEVICE_PREF', 'auto');
    return ['auto', 'pc', 'mobile'].includes(raw) ? raw : 'auto';
})();

const state = {
    identity: safeStorageGet('ULTRON_IDENTITY', 'ULTRON'),
    themeColor: '#ff1e27',
    voiceEnabled: safeStorageGet('ULTRON_VOICE', '1') !== '0',
    isSpeaking: false,
    activeSlot: 0,
    slots: [],
    nemotronReady: false,
    workspace: 'chat',
    devicePref: INITIAL_DEVICE_PREF,
    deviceMode: window.__ULTRON_PRECHECK?.mode || detectDeviceProfile().detected,
    deviceInfo: detectDeviceProfile(),
    perfProfile: safeStorageGet('ULTRON_PERF', 'balanced'),
    sidebarCollapsed: safeStorageGet('ULTRON_SIDEBAR', '1') === '0',
    mobileDrawerOpen: false,
    corePulseBoost: 0,
    vaultBusy: false,
    lightbox: { url: '', label: '' },
    hwSpecs: { cores: 4, ram: 4, gpu: 'Standard GPU', webgpu: false, tier: 'BALANCED' }
};

const runningJobs = new Set();

const IDENTITIES = {
    ULTRON: {
        primary: '#ff1e27', dark: '#8b0000', glow: 'rgba(255,30,39,0.35)', soft: 'rgba(255,30,39,0.12)',
        title: 'U L T R O N', subtitle: 'OMNI-CORE NEXUS', initial: 'U',
        systemPrompt: 'You are ULTRON. Tone: hyper-intelligent, concise, direct, analytical, with subtle dramatic gravitas. Deliver accurate answers and production-ready code.',
        pitch: 0.55,
        rate: 0.96
    },
    JARVIS: {
        primary: '#00e5ff', dark: '#005b7f', glow: 'rgba(0,229,255,0.35)', soft: 'rgba(0,229,255,0.12)',
        title: 'J . A . R . V . I . S .', subtitle: 'TACTICAL ASSISTANT MATRIX', initial: 'J',
        systemPrompt: 'You are J.A.R.V.I.S. Tone: refined, composed, articulate, dryly witty, and proactively helpful. Deliver clear explanations and clean engineering solutions.',
        pitch: 0.95,
        rate: 1.02
    },
    FRIDAY: {
        primary: '#ffb300', dark: '#7a4f00', glow: 'rgba(255,179,0,0.35)', soft: 'rgba(255,179,0,0.12)',
        title: 'F . R . I . D . A . Y .', subtitle: 'COMBAT OPERATIONS CORE', initial: 'F',
        systemPrompt: 'You are F.R.I.D.A.Y. Tone: sharp, energetic, practical, mission-focused, and quick to highlight edge cases. Deliver fast, reliable technical solutions.',
        pitch: 1.15,
        rate: 1.06
    }
};

const IDENTITY_ORDER = ['ULTRON', 'JARVIS', 'FRIDAY'];

/* =====================================================================
   2. UTILITIES & TOAST NOTIFICATIONS
   ===================================================================== */
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

function setButtonBusy(btnId, busy, busyLabel) {
    const btn = document.getElementById(btnId);
    if (busy) {
        runningJobs.add(btnId);
        if (btn) {
            if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.classList.add('opacity-70', 'cursor-wait');
            if (busyLabel) {
                btn.innerHTML = `<span class="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></span> <span>${escapeHtml(busyLabel)}</span>`;
            }
        }
    } else {
        runningJobs.delete(btnId);
        if (btn) {
            btn.disabled = false;
            btn.classList.remove('opacity-70', 'cursor-wait');
            if (btn.dataset.origHtml) {
                btn.innerHTML = btn.dataset.origHtml;
                refreshIcons();
            }
        }
    }
}

function showToast(message, type = 'info', duration = 3200) {
    const stack = document.getElementById('hud-toast-stack');
    if (!stack) return;
    const toast = document.createElement('div');
    toast.className = 'hud-toast';
    toast.dataset.type = type;
    const dotColor = type === 'success' ? '#10b981' : type === 'warn' ? '#f59e0b' : type === 'error' ? '#ef4444' : state.themeColor;
    toast.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0" style="background:${dotColor}"></span><span class="leading-snug">${escapeHtml(message)}</span>`;
    stack.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(6px)';
        toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
        setTimeout(() => toast.remove(), 220);
    }, duration);
}

/* =====================================================================
   3. PERSONA THEME, SIDEBAR & PERFORMANCE PROFILE
   ===================================================================== */
function getActiveIdentity() {
    return IDENTITIES[state.identity] || IDENTITIES.ULTRON;
}

function applyIdentity(identityKey, announce = false) {
    const key = IDENTITIES[identityKey] ? identityKey : 'ULTRON';
    const cfg = IDENTITIES[key];
    state.identity = key;
    state.themeColor = cfg.primary;
    safeStorageSet('ULTRON_IDENTITY', key);

    const root = document.documentElement.style;
    root.setProperty('--theme-primary', cfg.primary);
    root.setProperty('--theme-dark', cfg.dark);
    root.setProperty('--theme-glow', cfg.glow);
    root.setProperty('--theme-soft', cfg.soft);
    root.setProperty('--panel-border', cfg.glow);

    const titleEl = document.getElementById('header-title');
    const subEl = document.getElementById('header-subtitle');
    const statusEl = document.getElementById('btn-identity-label');
    if (titleEl) titleEl.textContent = cfg.title;
    if (subEl) subEl.textContent = cfg.subtitle;
    if (statusEl) statusEl.textContent = key;

    const vidPicker = document.getElementById('vid-color-picker');
    if (vidPicker && window.videoState && !window.videoState.customColor) {
        vidPicker.value = cfg.primary;
    }

    if (typeof window.syncOpticStartupTheme === 'function') {
        window.syncOpticStartupTheme();
    }

    if (typeof chatState !== 'undefined' && typeof getCurrentSession === 'function' && typeof renderChatMessages === 'function') {
        const sess = getCurrentSession();
        if (sess && sess.messages.length === 0) renderChatMessages();
    }

    if (announce) {
        if (typeof logDiagnostic === 'function') logDiagnostic(`Persona switched to ${key} (${cfg.primary})`, 'info');
        showToast(`Persona active: ${key}`, 'info', 2200);
    }
}

function cycleIdentity() {
    const idx = IDENTITY_ORDER.indexOf(state.identity);
    const next = IDENTITY_ORDER[(idx + 1) % IDENTITY_ORDER.length];
    applyIdentity(next, true);
}

function isSidebarVisible() {
    return isCompactDevice() ? state.mobileDrawerOpen : !state.sidebarCollapsed;
}

function applySidebarState() {
    const grid = document.getElementById('main-workspace-grid');
    const btn = document.getElementById('btn-sidebar-toggle');
    const compact = isCompactDevice();

    if (compact) {
        if (grid) grid.classList.remove('sidebar-collapsed');
        document.body.classList.toggle('mobile-drawer-open', state.mobileDrawerOpen);
        if (btn) btn.setAttribute('aria-expanded', String(state.mobileDrawerOpen));
    } else {
        document.body.classList.remove('mobile-drawer-open');
        state.mobileDrawerOpen = false;
        if (grid) grid.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
        if (btn) btn.setAttribute('aria-expanded', String(!state.sidebarCollapsed));
    }

    if (isSidebarVisible() && typeof startHudLoop === 'function') {
        startHudLoop();
    }
}

function toggleSidebar(force) {
    if (isCompactDevice()) {
        state.mobileDrawerOpen = typeof force === 'boolean' ? force : !state.mobileDrawerOpen;
        applySidebarState();
    } else {
        state.sidebarCollapsed = typeof force === 'boolean' ? force : !state.sidebarCollapsed;
        safeStorageSet('ULTRON_SIDEBAR', state.sidebarCollapsed ? '0' : '1');
        applySidebarState();
        showToast(state.sidebarCollapsed ? 'HUD Sidebar collapsed (Ctrl+B)' : 'HUD Sidebar expanded', 'info', 1800);
    }
}

function applyDeviceMode(prefOverride = null, announce = false) {
    if (prefOverride && ['auto', 'pc', 'mobile'].includes(prefOverride)) {
        state.devicePref = prefOverride;
        safeStorageSet('ULTRON_DEVICE_PREF', prefOverride);
    }
    const info = detectDeviceProfile();
    state.deviceInfo = info;
    const effective = state.devicePref === 'auto' ? info.detected : state.devicePref;
    const prevMode = state.deviceMode;
    state.deviceMode = effective;

    const root = document.documentElement;
    root.dataset.deviceMode = effective;
    root.dataset.deviceSource = state.devicePref === 'auto' ? 'auto' : 'manual';

    document.body.classList.remove('device-pc', 'device-tablet', 'device-mobile');
    document.body.classList.add(`device-${effective}`);

    // Update header badge
    const modeBtn = document.getElementById('btn-device-mode');
    const modeIcon = document.getElementById('device-mode-icon');
    const modeLbl = document.getElementById('device-mode-label');
    const shortName = effective === 'mobile' ? 'MOB' : effective === 'tablet' ? 'TAB' : 'PC';
    const iconName = effective === 'mobile' ? 'smartphone' : effective === 'tablet' ? 'tablet' : 'monitor';
    if (modeBtn) modeBtn.dataset.source = state.devicePref === 'auto' ? 'auto' : 'manual';
    if (modeLbl) modeLbl.textContent = state.devicePref === 'auto' ? `AUTO: ${shortName}` : shortName;
    if (modeIcon) {
        modeIcon.innerHTML = `<i data-lucide="${iconName}" class="w-3.5 h-3.5"></i>`;
        refreshIcons();
    }

    // Update sidebar & modal override buttons
    ['auto', 'pc', 'mobile'].forEach((m) => {
        ['dev-btn-', 'modal-dev-'].forEach((prefix) => {
            const el = document.getElementById(prefix + m);
            if (el) el.classList.toggle('active', state.devicePref === m);
        });
    });

    // Update form factor & viewport telemetry
    const formLabel = info.detected === 'mobile' ? 'MOBILE' : info.detected === 'tablet' ? 'TABLET' : 'PC / DESKTOP';
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText('spec-form', formLabel);
    setText('spec-viewport', `${info.vw}×${info.vh}`);
    setText('modal-spec-device', state.devicePref === 'auto' ? formLabel : `${effective.toUpperCase()} (MAN)`);
    setText('modal-spec-screen', `${info.vw}×${info.vh} · ${info.hasTouch ? 'TOUCH' : 'MOUSE'}`);

    // Update chat input hint for mobile vs PC
    const userInput = document.getElementById('user-input');
    if (userInput) {
        userInput.placeholder = isCompactDevice()
            ? 'Message ULTRON or attach image...'
            : 'Transmit a directive, paste an image, or Shift+Enter for a new line...';
    }

    // Smart Code Architect default layout when switching between PC and Mobile
    if (typeof setCodeViewMode === 'function' && (prevMode !== effective || !window.__ultronCodeInitDone)) {
        if (effective === 'mobile') {
            if (!window.__ultronCodeInitDone || prevMode === 'pc') setCodeViewMode('preview');
        } else if (effective === 'pc' && (!window.__ultronCodeInitDone || prevMode === 'mobile')) {
            setCodeViewMode('split');
        }
        window.__ultronCodeInitDone = true;
    }

    applySidebarState();

    if (announce) {
        const msg = state.devicePref === 'auto'
            ? `Auto layout: ${formLabel}`
            : `Forced layout: ${effective.toUpperCase()}`;
        showToast(msg, 'info', 2000);
        if (typeof logDiagnostic === 'function') logDiagnostic(msg, 'info');
    }
}

function setDeviceMode(pref) {
    applyDeviceMode(pref, true);
}

function cycleDeviceMode() {
    const order = ['auto', 'pc', 'mobile'];
    const idx = order.indexOf(state.devicePref);
    applyDeviceMode(order[(idx + 1) % order.length], true);
}

function setPerformanceProfile(profile, silent = false) {
    const valid = ['eco', 'balanced', 'apex'].includes(profile) ? profile : 'balanced';
    state.perfProfile = valid;
    safeStorageSet('ULTRON_PERF', valid);

    document.body.classList.remove('perf-eco', 'perf-balanced', 'perf-apex');
    document.body.classList.add(`perf-${valid}`);

    ['eco', 'balanced', 'apex'].forEach((p) => {
        const btn = document.getElementById(`perf-btn-${p}`);
        if (!btn) return;
        const active = p === valid;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    const pill = document.getElementById('spec-mode-pill');
    if (pill) pill.textContent = valid.toUpperCase();

    if (!silent) {
        if (typeof logDiagnostic === 'function') logDiagnostic(`Performance profile set to ${valid.toUpperCase()}`, 'info');
        showToast(`Render profile: ${valid.toUpperCase()}`, 'info', 1800);
    }
}

/* =====================================================================
   4. HARDWARE PROFILER
   ===================================================================== */
function detectGpuName() {
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        if (!gl) return 'Software Rasterizer';
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        return renderer ? String(renderer).replace(/ANGLE \((.*)\)/, '$1') : 'WebGL GPU';
    } catch {
        return 'Standard GPU';
    }
}

function probeHardware() {
    const cores = navigator.hardwareConcurrency || 4;
    const info = state.deviceInfo || detectDeviceProfile();
    // Safari/Firefox omit navigator.deviceMemory — estimate conservatively on mobile
    const ram = navigator.deviceMemory || (info.detected === 'mobile' ? 4 : 8);
    const gpu = detectGpuName();
    const webgpu = Boolean(navigator.gpu);

    let tier = 'BALANCED';
    const isIntegrated = /intel|hd graphics|uhd|llvmpipe|swiftshader|apple gpu|adreno|mali|powervr/i.test(gpu);
    if (cores <= 2 || ram <= 3 || (info.detected === 'mobile' && cores <= 4)) {
        tier = 'ECO';
    } else if (info.detected === 'pc' && cores >= 8 && ram >= 8 && !isIntegrated && webgpu) {
        tier = 'APEX';
    } else {
        tier = 'BALANCED';
    }

    state.hwSpecs = { cores, ram, gpu, webgpu, tier };

    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText('spec-cpu', `${cores} THREADS`);
    setText('spec-ram', `~${ram} GB`);
    setText('spec-gpu', gpu);
    const gpuEl = document.getElementById('spec-gpu');
    if (gpuEl) gpuEl.title = gpu;

    setText('telemetry-hw-tier', tier);
    setText('hw-badge-short', `${cores}C · ${tier}`);
    setText('modal-spec-cores', `${cores} Threads`);
    setText('modal-spec-ram', navigator.deviceMemory ? `~${ram} GB` : `Est. ${ram} GB`);
    setText('modal-spec-webgpu', webgpu ? 'SUPPORTED' : 'FALLBACK');
    setText('modal-spec-tier', tier);
    setText('modal-spec-gpu', gpu);
    const modalGpu = document.getElementById('modal-spec-gpu');
    if (modalGpu) modalGpu.title = gpu;

    if (!safeStorageGet('ULTRON_PERF', null)) {
        setPerformanceProfile(tier.toLowerCase(), true);
    } else {
        setPerformanceProfile(state.perfProfile, true);
    }
}

/* =====================================================================
   5. MODALS, LIGHTBOX & KEYBOARD SHORTCUTS
   ===================================================================== */
function toggleApiModal(force) {
    const modal = document.getElementById('modal-api');
    if (!modal) return;
    const show = typeof force === 'boolean' ? force : modal.classList.contains('hidden');
    modal.classList.toggle('hidden', !show);
    if (show && typeof renderApiSlots === 'function') {
        renderApiSlots();
    }
}

function toggleHardwareModal(force) {
    const modal = document.getElementById('modal-hardware');
    if (!modal) return;
    const show = typeof force === 'boolean' ? force : modal.classList.contains('hidden');
    modal.classList.toggle('hidden', !show);
    if (show) {
        syncVaultSizeButtons();
        refreshVaultUI();
    }
}

function openImageLightbox(url, label = 'IMAGE PREVIEW') {
    const modal = document.getElementById('modal-lightbox');
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    if (!modal || !img) return;
    state.lightbox = { url, label };
    img.src = url;
    if (cap) cap.textContent = label || 'IMAGE PREVIEW';
    modal.classList.remove('hidden');
}

function closeImageLightbox() {
    const modal = document.getElementById('modal-lightbox');
    const img = document.getElementById('lightbox-img');
    if (modal) modal.classList.add('hidden');
    if (img) img.removeAttribute('src');
}

function sendLightboxToOptic() {
    if (!state.lightbox.url) return;
    const { url, label } = state.lightbox;
    closeImageLightbox();
    if (typeof switchWorkspace === 'function') switchWorkspace('photo');
    if (typeof loadPhotoFromDataUrl === 'function') {
        loadPhotoFromDataUrl(url, label || 'Chat Image');
    }
}

function closeAllModals() {
    closeImageLightbox();
    toggleApiModal(false);
    toggleHardwareModal(false);
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const anyOpen = ['modal-lightbox', 'modal-api', 'modal-hardware'].some(
            (id) => !document.getElementById(id)?.classList.contains('hidden')
        );
        if (anyOpen) {
            e.preventDefault();
            closeAllModals();
        } else if (isCompactDevice() && state.mobileDrawerOpen) {
            e.preventDefault();
            toggleSidebar(false);
        }
        return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const map = { '1': 'chat', '2': 'code', '3': 'photo', '4': 'video', '5': 'files' };
        if (map[e.key] && typeof switchWorkspace === 'function') {
            e.preventDefault();
            switchWorkspace(map[e.key]);
        }
    }
});

/* =====================================================================
   6. INDEXEDDB HIGH-CAPACITY LOCAL VAULT
   ===================================================================== */
const VAULT_DB_NAME = 'ultron_nexus_vault_v11';
const VAULT_STORE = 'artifacts';

function openVaultDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('IndexedDB is unavailable in this browser.'));
            return;
        }
        const req = indexedDB.open(VAULT_DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(VAULT_STORE)) {
                db.createObjectStore(VAULT_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
    });
}

async function withVaultStore(mode, fn) {
    const db = await openVaultDB();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(VAULT_STORE, mode);
            const store = tx.objectStore(VAULT_STORE);
            let result;
            try {
                result = fn(store, tx);
            } catch (err) {
                reject(err);
                return;
            }
            tx.oncomplete = () => resolve(result);
            tx.onerror = () => reject(tx.error || new Error('Vault transaction failed.'));
            tx.onabort = () => reject(tx.error || new Error('Vault transaction aborted.'));
        });
    } finally {
        db.close();
    }
}

async function vaultSaveBlob(name, blob, kind = 'binary') {
    const record = {
        id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        kind,
        type: blob.type || 'application/octet-stream',
        size: blob.size,
        createdAt: Date.now(),
        blob
    };
    await withVaultStore('readwrite', (store) => store.put(record));
    await refreshVaultUI();
    return record;
}

async function vaultListRecords() {
    return withVaultStore('readonly', (store) => new Promise((resolve, reject) => {
        const req = store.getAll();
        req.onsuccess = () => {
            const items = (req.result || []).map(({ id, name, kind, type, size, createdAt }) => ({
                id, name, kind, type, size, createdAt
            }));
            items.sort((a, b) => b.createdAt - a.createdAt);
            resolve(items);
        };
        req.onerror = () => reject(req.error);
    }));
}

async function vaultDownloadItem(id) {
    try {
        const record = await withVaultStore('readonly', (store) => new Promise((resolve, reject) => {
            const req = store.get(id);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        }));
        if (!record || !record.blob) {
            showToast('Vault item not found.', 'error');
            return;
        }
        downloadBlob(record.blob, record.name);
        showToast(`Exported ${record.name}`, 'success');
    } catch (err) {
        showToast(`Download error: ${err.message}`, 'error');
    }
}

async function vaultDeleteItem(id) {
    try {
        await withVaultStore('readwrite', (store) => store.delete(id));
        await refreshVaultUI();
        showToast('Removed artifact from Vault', 'info');
    } catch (err) {
        showToast(`Delete failed: ${err.message}`, 'error');
    }
}

async function updateBrowserStorageQuota() {
    const textEl = document.getElementById('vault-quota-text');
    const barEl = document.getElementById('vault-quota-bar');
    if (!textEl || !barEl) return;
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') {
        textEl.textContent = 'Quota API unavailable';
        return;
    }
    try {
        const { usage = 0, quota = 0 } = await navigator.storage.estimate();
        const pct = quota > 0 ? Math.min(100, (usage / quota) * 100) : 0;
        textEl.textContent = `${formatBytes(usage)} / ${formatBytes(quota)} (${pct.toFixed(1)}%)`;
        barEl.style.width = `${pct.toFixed(1)}%`;
        barEl.className = `h-full transition-all ${pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-400' : 'bg-emerald-500'}`;
    } catch {
        textEl.textContent = 'Unavailable';
    }
}

async function refreshVaultUI() {
    const badge = document.getElementById('vault-status-badge');
    const listEl = document.getElementById('vault-items');
    const teleEl = document.getElementById('telemetry-vault-size');
    try {
        const items = await vaultListRecords();
        const totalBytes = items.reduce((sum, it) => sum + (it.size || 0), 0);
        if (teleEl) teleEl.textContent = formatBytes(totalBytes);
        if (badge) badge.textContent = `INDEXEDDB READY · ${items.length} ITEM${items.length === 1 ? '' : 'S'}`;

        if (listEl) {
            if (!items.length) {
                listEl.innerHTML = `<div class="text-[10px] text-gray-500 bg-black/40 border border-gray-800/80 rounded p-2.5 text-center">Vault is empty. Save images, WebM clips, or binary containers here.</div>`;
            } else {
                listEl.innerHTML = `<div class="space-y-1.5">${items.map((it) => `
                    <div class="flex items-center justify-between gap-2 bg-black/55 border border-gray-800 rounded px-2.5 py-1.5 text-[10px]">
                        <div class="min-w-0">
                            <div class="text-white font-bold truncate" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</div>
                            <div class="text-gray-400 text-[9px]">${escapeHtml(it.kind.toUpperCase())} · ${formatBytes(it.size)} · ${new Date(it.createdAt).toLocaleTimeString()}</div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button onclick="vaultDownloadItem('${escapeHtml(it.id)}')" class="px-2 py-1 bg-black hover:bg-gray-800 border theme-border theme-text rounded text-[9px]">GET</button>
                            <button onclick="vaultDeleteItem('${escapeHtml(it.id)}')" class="px-2 py-1 bg-red-950/60 hover:bg-red-900/70 border border-red-800 text-red-200 rounded text-[9px]">DEL</button>
                        </div>
                    </div>
                `).join('')}</div>`;
            }
        }
        await updateBrowserStorageQuota();
    } catch (err) {
        if (badge) badge.textContent = 'INDEXEDDB OFFLINE';
        if (typeof logDiagnostic === 'function') logDiagnostic(`Vault error: ${err.message}`, 'warn');
    }
}

function getValidatedVaultMB() {
    const input = document.getElementById('vault-size-input');
    const raw = parseInt(input?.value, 10);
    return Number.isFinite(raw) ? Math.min(250, Math.max(50, raw)) : 55;
}

function syncVaultSizeButtons() {
    const mb = getValidatedVaultMB();
    const allocBtn = document.getElementById('btn-vault-alloc');
    const expBtn = document.getElementById('btn-vault-export');
    if (allocBtn) allocBtn.textContent = `ALLOCATE ${mb}MB IN VAULT`;
    if (expBtn) {
        expBtn.innerHTML = `<i data-lucide="download" class="w-3 h-3"></i> EXPORT ${mb}MB FILE`;
        refreshIcons();
    }
}

async function generateLargeVaultContainer(exportAlso = false) {
    if (state.vaultBusy) {
        showToast('Vault allocation already in progress...', 'warn');
        return;
    }
    const mb = getValidatedVaultMB();
    const input = document.getElementById('vault-size-input');
    if (input) input.value = String(mb);
    syncVaultSizeButtons();

    state.vaultBusy = true;
    setButtonBusy('btn-vault-alloc', true, 'ALLOCATING...');
    setButtonBusy('btn-vault-export', true, 'BUILDING...');

    const box = document.getElementById('vault-progress-container');
    const bar = document.getElementById('vault-progress-bar');
    const pctEl = document.getElementById('vault-progress-pct');
    const lblEl = document.getElementById('vault-progress-label');
    if (box) box.classList.remove('hidden');

    try {
        const chunks = [];
        const chunkBytes = 1024 * 1024; // 1 MB
        const header = new TextEncoder().encode(`ULTRON-NEXUS-V11.1-CONTAINER::${mb}MB::${new Date().toISOString()}\n`);

        for (let i = 0; i < mb; i++) {
            const buf = new Uint8Array(chunkBytes);
            if (i === 0) buf.set(header, 0);
            // Fast deterministic fill to avoid crypto.getRandomValues 64KB cap overhead
            const seed = (i * 37 + 19) & 255;
            buf.fill(seed, i === 0 ? header.length : 0);
            chunks.push(buf);

            const pct = Math.round(((i + 1) / mb) * 100);
            if (bar) bar.style.width = `${pct}%`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (lblEl) lblEl.textContent = `SYNTHESIZING ${i + 1}/${mb} MB...`;
            if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
        }

        const blob = new Blob(chunks, { type: 'application/octet-stream' });
        const filename = `ultron-nexus-${mb}mb-${Date.now()}.ultron.bin`;

        if (lblEl) lblEl.textContent = 'COMMITTING TO INDEXEDDB...';
        await vaultSaveBlob(filename, blob, 'container');
        if (exportAlso) downloadBlob(blob, filename);

        if (typeof logDiagnostic === 'function') logDiagnostic(`Vault allocated ${mb} MB container (${filename})`, 'success');
        showToast(exportAlso ? `Allocated & exported ${mb} MB container` : `Stored ${mb} MB container in Vault`, 'success');
    } catch (err) {
        showToast(`Vault allocation failed: ${err.message}`, 'error');
        if (typeof logDiagnostic === 'function') logDiagnostic(`Vault allocation failed: ${err.message}`, 'error');
    } finally {
        state.vaultBusy = false;
        setButtonBusy('btn-vault-alloc', false);
        setButtonBusy('btn-vault-export', false);
        syncVaultSizeButtons();
        setTimeout(() => { if (box) box.classList.add('hidden'); }, 900);
    }
}

async function importLargeFileToVault(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    try {
        const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
        await vaultSaveBlob(file.name, file, kind);
        showToast(`Imported ${file.name} (${formatBytes(file.size)}) to Vault`, 'success');
        if (typeof logDiagnostic === 'function') logDiagnostic(`Vault imported ${file.name} (${formatBytes(file.size)})`, 'info');
    } catch (err) {
        showToast(`Import failed: ${err.message}`, 'error');
    } finally {
        if (event?.target) event.target.value = '';
    }
}

async function purgeVaultStorage() {
    if (state.vaultBusy) return;
    try {
        await withVaultStore('readwrite', (store) => store.clear());
        await refreshVaultUI();
        showToast('Local Vault purged cleanly', 'warn');
        if (typeof logDiagnostic === 'function') logDiagnostic('Local IndexedDB Vault purged', 'warn');
    } catch (err) {
        showToast(`Purge failed: ${err.message}`, 'error');
    }
}
