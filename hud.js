/* =====================================================================
   HUD TELEMETRY, REACTOR CANVAS, VOICE SYNTH & WORKSPACE ROUTER
   ===================================================================== */
function logDiagnostic(message, level = 'info') {
    const term = document.getElementById('diagnostic-terminal');
    if (!term) return;
    const row = document.createElement('div');
    const color = level === 'error' ? 'text-red-400'
        : level === 'warn' ? 'text-amber-300'
        : level === 'success' ? 'text-emerald-400'
        : 'text-gray-300';
    const stamp = new Date().toLocaleTimeString([], { hour12: false });
    row.className = `leading-snug ${color}`;
    row.innerHTML = `<span class="text-gray-600">[${stamp}]</span> ${escapeHtml(message)}`;
    term.appendChild(row);
    while (term.children.length > 80) term.firstChild.remove();
    term.scrollTop = term.scrollHeight;
}

function clearDiagnosticLog() {
    const term = document.getElementById('diagnostic-terminal');
    if (term) term.innerHTML = '';
    logDiagnostic('Telemetry buffer cleared', 'info');
}

function pulseCore() {
    state.corePulseBoost = 1.0;
}

/* ---------------- VOICE SYNTHESIZER ---------------- */
function updateVoiceUI() {
    const btn = document.getElementById('btn-voice');
    const iconWrap = document.getElementById('voice-icon');
    const txt = document.getElementById('voice-status-text');
    const audioLbl = document.getElementById('audio-state-text');

    if (btn) btn.setAttribute('aria-pressed', String(state.voiceEnabled));
    if (iconWrap) {
        iconWrap.innerHTML = state.voiceEnabled
            ? '<i data-lucide="volume-2" class="w-3.5 h-3.5 theme-text"></i>'
            : '<i data-lucide="volume-x" class="w-3.5 h-3.5 text-gray-500"></i>';
        refreshIcons();
    }
    if (txt) txt.textContent = state.voiceEnabled ? 'VOICE: ON' : 'VOICE: OFF';
    if (audioLbl && !state.isSpeaking) {
        audioLbl.textContent = state.voiceEnabled ? 'STANDBY' : 'MUTED';
    }
}

function toggleVoice() {
    state.voiceEnabled = !state.voiceEnabled;
    safeStorageSet('ULTRON_VOICE', state.voiceEnabled ? '1' : '0');
    if (!state.voiceEnabled && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        state.isSpeaking = false;
    }
    updateVoiceUI();
    showToast(`Vocal synthesizer ${state.voiceEnabled ? 'online' : 'muted'}`, 'info', 1800);
}

function speakText(rawText) {
    if (!state.voiceEnabled || !window.speechSynthesis) return;
    const clean = String(rawText || '')
        .replace(/```[\s\S]*?```/g, ' code block omitted ')
        .replace(/[#*_~`>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 360);
    if (!clean) return;

    try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(clean);
        const cfg = getActiveIdentity();
        utt.pitch = cfg.pitch ?? 0.9;
        utt.rate = cfg.rate ?? 1.0;
        const audioLbl = document.getElementById('audio-state-text');
        utt.onstart = () => {
            state.isSpeaking = true;
            if (audioLbl) audioLbl.textContent = 'SPEAKING';
        };
        utt.onend = utt.onerror = () => {
            state.isSpeaking = false;
            if (audioLbl) audioLbl.textContent = state.voiceEnabled ? 'STANDBY' : 'MUTED';
        };
        window.speechSynthesis.speak(utt);
    } catch {
        state.isSpeaking = false;
    }
}

/* ---------------- WORKSPACE SWITCHER ---------------- */
function switchWorkspace(mode) {
    const modes = ['chat', 'code', 'photo', 'video', 'files'];
    const target = modes.includes(mode) ? mode : 'chat';
    state.workspace = target;

    modes.forEach((m) => {
        const sec = document.getElementById(`workspace-${m}`);
        const tab = document.getElementById(`tab-${m}`);
        const active = m === target;
        if (sec) sec.classList.toggle('hidden', !active);
        if (tab) {
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', String(active));
        }
    });

    if (target === 'video' && typeof startTemporalLoop === 'function') {
        startTemporalLoop();
    } else if (typeof stopTemporalLoop === 'function') {
        stopTemporalLoop();
    }

    if (target === 'code' && typeof updateCodeStats === 'function') {
        updateCodeStats();
    }
    if (target === 'files' && typeof renderFileStudio === 'function') {
        renderFileStudio();
    }
}

/* ---------------- HUD REACTOR & WAVEFORM ANIMATION LOOP ---------------- */
const hudAnim = {
    rafId: null,
    angle: 0,
    lastFrameMs: 0,
    fpsFrames: 0,
    fpsWindowStart: performance.now()
};

function drawHudFrame(now) {
    const visible = typeof isSidebarVisible === 'function' ? isSidebarVisible() : !state.sidebarCollapsed;
    if (document.hidden || !visible) {
        hudAnim.rafId = null;
        return;
    }

    const minDelta = state.perfProfile === 'eco' ? 50 : state.perfProfile === 'balanced' ? 22 : 0;
    if (now - hudAnim.lastFrameMs < minDelta) {
        hudAnim.rafId = requestAnimationFrame(drawHudFrame);
        return;
    }
    hudAnim.lastFrameMs = now;

    // FPS counter
    hudAnim.fpsFrames++;
    if (now - hudAnim.fpsWindowStart >= 800) {
        const fps = Math.round((hudAnim.fpsFrames * 1000) / Math.max(1, now - hudAnim.fpsWindowStart));
        const fpsEl = document.getElementById('fps-counter');
        if (fpsEl) fpsEl.textContent = `${Math.min(120, fps)} FPS`;
        hudAnim.fpsFrames = 0;
        hudAnim.fpsWindowStart = now;
    }

    const color = state.themeColor || '#ff1e27';
    state.corePulseBoost = Math.max(0, state.corePulseBoost * 0.94);
    hudAnim.angle += 0.02 + state.corePulseBoost * 0.09;

    // 1. Reactor canvas
    const rc = document.getElementById('canvas-reactor');
    if (rc) {
        if (rc.width !== 160 || rc.height !== 160) { rc.width = 160; rc.height = 160; }
        const ctx = rc.getContext('2d');
        const cx = 80, cy = 80;
        ctx.clearRect(0, 0, 160, 160);

        ctx.save();
        ctx.translate(cx, cy);

        // Outer ring
        ctx.rotate(hudAnim.angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.85;
        ctx.setLineDash([18, 10]);
        ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.stroke();

        // Inner counter-rotating ring
        ctx.rotate(-hudAnim.angle * 2.1);
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.65;
        ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);

        // Core pulse
        const coreR = 16 + Math.sin(hudAnim.angle * 3) * 2.5 + state.corePulseBoost * 11;
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR * 2.1);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, color);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(0, 0, coreR * 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    // 2. Vocal waveform canvas
    const wc = document.getElementById('canvas-waveform');
    if (wc) {
        if (wc.width !== 240 || wc.height !== 32) { wc.width = 240; wc.height = 32; }
        const wctx = wc.getContext('2d');
        wctx.clearRect(0, 0, 240, 32);
        wctx.strokeStyle = state.voiceEnabled ? color : '#4b5563';
        wctx.lineWidth = 1.6;
        wctx.beginPath();
        const amp = state.isSpeaking ? 11 : state.voiceEnabled ? 2.5 + state.corePulseBoost * 7 : 0.6;
        for (let x = 0; x <= 240; x += 4) {
            const y = 16 + Math.sin(x * 0.09 + hudAnim.angle * 4.5) * amp * Math.sin((x / 240) * Math.PI);
            x === 0 ? wctx.moveTo(x, y) : wctx.lineTo(x, y);
        }
        wctx.stroke();
    }

    hudAnim.rafId = requestAnimationFrame(drawHudFrame);
}

function startHudLoop() {
    const visible = typeof isSidebarVisible === 'function' ? isSidebarVisible() : !state.sidebarCollapsed;
    if (hudAnim.rafId === null && !document.hidden && visible) {
        hudAnim.fpsWindowStart = performance.now();
        hudAnim.fpsFrames = 0;
        hudAnim.rafId = requestAnimationFrame(drawHudFrame);
    }
}

window.addEventListener('error', (e) => {
    if (typeof logDiagnostic === 'function') {
        logDiagnostic(`Runtime error: ${e.message || 'Unknown error'}`, 'error');
    }
});

window.addEventListener('unhandledrejection', (e) => {
    if (typeof logDiagnostic === 'function') {
        const msg = e.reason?.message || String(e.reason || 'Unknown rejection');
        logDiagnostic(`Unhandled rejection: ${msg}`, 'warn');
    }
});

let resizeDebounceTimer = null;
function handleViewportResize() {
    clearTimeout(resizeDebounceTimer);
    resizeDebounceTimer = setTimeout(() => {
        if (typeof applyDeviceMode === 'function') {
            applyDeviceMode(null, false);
        }
    }, 120);
}
window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', handleViewportResize);

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        if (hudAnim.rafId !== null) {
            cancelAnimationFrame(hudAnim.rafId);
            hudAnim.rafId = null;
        }
        if (typeof stopTemporalLoop === 'function') stopTemporalLoop();
    } else {
        startHudLoop();
        if (state.workspace === 'video' && typeof startTemporalLoop === 'function') {
            startTemporalLoop();
        }
    }
});

/* ---------------- BOOT SEQUENCE ---------------- */
document.addEventListener('DOMContentLoaded', () => {
    refreshIcons();
    applyIdentity(state.identity, false);
    initCodeArchitect();
    applyDeviceMode(null, false);
    probeHardware();
    updateVoiceUI();
    syncVaultSizeButtons();

    initGateway();
    initChat();
    initOpticForge();
    initTemporalSynth();
    if (typeof initFileStudio === 'function') initFileStudio();
    refreshVaultUI();
    startHudLoop();

    const modeTag = state.deviceInfo?.detected === 'mobile' ? 'MOBILE' : state.deviceInfo?.detected === 'tablet' ? 'TABLET' : 'PC';
    logDiagnostic(`ULTRON OMNI-CORE NEXUS v${window.ULTRON_CONFIG?.version || '11.1'} initialized`, 'success');
    logDiagnostic(`Pre-check: ${modeTag} (${state.deviceInfo.vw}×${state.deviceInfo.vh}, ${state.deviceInfo.hasTouch ? 'touch' : 'mouse'}) · Layout: ${state.deviceMode.toUpperCase()}`, 'info');
    logDiagnostic(`Hardware matrix: ${state.hwSpecs.cores} threads · ~${state.hwSpecs.ram}GB RAM · Tier ${state.hwSpecs.tier}`, 'info');

    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
        navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }
});
