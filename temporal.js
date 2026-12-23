/* =====================================================================
   MODE 4: TEMPORAL SYNTH — MOTION SHADERS, WEBM RECORDER & AI DIRECTOR
   ===================================================================== */
const KATAKANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789';

const videoState = {
    mode: 'warp',
    speed: 1.5,
    density: 180,
    paused: false,
    customColor: null,
    backdropImg: null,
    particles: [],
    matrixDrops: [],
    frame: 0,
    rafId: null,
    recording: false,
    recorder: null,
    chunks: [],
    lastBlob: null,
    lastBlobUrl: null,
    recStartMs: 0,
    recTimerInterval: null,
    recStopTimeout: null
};
window.videoState = videoState;

function getVideoColor() {
    return videoState.customColor || state.themeColor || '#ff1e27';
}

function initTemporalSynth() {
    const picker = document.getElementById('vid-color-picker');
    if (picker) picker.value = getVideoColor();
    rebuildParticles();
    rebuildMatrixDrops();
    updateRecordLabel();
    drawTemporalFrame();
}

function rebuildParticles() {
    const canvas = document.getElementById('video-canvas');
    const w = canvas?.width || 960;
    const h = canvas?.height || 540;
    videoState.particles = [];
    for (let i = 0; i < videoState.density; i++) {
        videoState.particles.push({
            // Centered symmetrically on both X and Y axes around (0, 0)
            x: (Math.random() - 0.5) * w,
            y: (Math.random() - 0.5) * h,
            z: Math.random() * w + 1,
            vx: (Math.random() - 0.5) * 1.4,
            vy: (Math.random() - 0.5) * 1.4,
            size: 1 + Math.random() * 2.5
        });
    }
}

function rebuildMatrixDrops() {
    const canvas = document.getElementById('video-canvas');
    const w = canvas?.width || 960;
    const cols = Math.max(24, Math.floor(w / 18));
    videoState.matrixDrops = Array.from({ length: cols }, () => ({
        y: Math.random() * -40,
        speed: 0.45 + Math.random() * 0.9
    }));
}

function startTemporalLoop() {
    if (videoState.rafId !== null) return;
    const tick = () => {
        if (document.hidden || state.workspace !== 'video') {
            videoState.rafId = null;
            return;
        }
        if (!videoState.paused) {
            drawTemporalFrame();
        }
        videoState.rafId = requestAnimationFrame(tick);
    };
    videoState.rafId = requestAnimationFrame(tick);
}

function stopTemporalLoop() {
    if (videoState.rafId !== null) {
        cancelAnimationFrame(videoState.rafId);
        videoState.rafId = null;
    }
}

function drawTemporalFrame() {
    const canvas = document.getElementById('video-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2;
    const accent = getVideoColor();
    const spd = videoState.speed;
    videoState.frame++;

    if (videoState.mode === 'warp') {
        ctx.fillStyle = 'rgba(4, 1, 6, 0.28)';
        ctx.fillRect(0, 0, w, h);

        if (videoState.backdropImg) {
            ctx.save();
            ctx.globalAlpha = 0.25;
            ctx.drawImage(videoState.backdropImg, 0, 0, w, h);
            ctx.restore();
        }

        ctx.strokeStyle = accent;
        for (const p of videoState.particles) {
            const prevZ = p.z;
            p.z -= spd * 7;
            if (p.z <= 2) {
                p.x = (Math.random() - 0.5) * w;
                p.y = (Math.random() - 0.5) * h;
                p.z = w;
                continue;
            }
            const sx = cx + (p.x / p.z) * 420;
            const sy = cy + (p.y / p.z) * 420;
            const px = cx + (p.x / prevZ) * 420;
            const py = cy + (p.y / prevZ) * 420;
            const alpha = Math.min(1, 1.15 - p.z / w);
            ctx.globalAlpha = Math.max(0.1, alpha);
            ctx.lineWidth = Math.max(1, (1 - p.z / w) * 3.2);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(sx, sy);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    } else if (videoState.mode === 'matrix') {
        ctx.fillStyle = 'rgba(3, 4, 6, 0.16)';
        ctx.fillRect(0, 0, w, h);
        ctx.font = '16px "Share Tech Mono", monospace';
        const colW = w / Math.max(1, videoState.matrixDrops.length);

        videoState.matrixDrops.forEach((drop, i) => {
            const rawIdx = Math.floor(i * 13 + drop.y * 3 + videoState.frame * 0.25);
            // Safe positive modulo — eliminates undefined character glitches
            const charIdx = ((rawIdx % KATAKANA.length) + KATAKANA.length) % KATAKANA.length;
            const ch = KATAKANA[charIdx];
            const x = i * colW + 4;
            const y = drop.y * 18;
            ctx.fillStyle = '#ffffff';
            ctx.fillText(ch, x, y);
            ctx.fillStyle = accent;
            ctx.fillText(ch, x, y - 18);
            drop.y += drop.speed * (0.45 + spd * 0.35);
            if (y > h + 36 && Math.random() > 0.96) {
                drop.y = Math.random() * -12;
            }
        });
    } else if (videoState.mode === 'nebula') {
        ctx.fillStyle = '#050208';
        ctx.fillRect(0, 0, w, h);
        if (videoState.backdropImg) {
            ctx.drawImage(videoState.backdropImg, 0, 0, w, h);
            ctx.fillStyle = 'rgba(5, 2, 8, 0.25)';
            ctx.fillRect(0, 0, w, h);
        } else {
            const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, w * 0.55);
            grad.addColorStop(0, accent + '44');
            grad.addColorStop(1, '#050208');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
        }

        ctx.fillStyle = accent;
        for (const p of videoState.particles) {
            p.x += p.vx * spd;
            p.y += p.vy * spd;
            if (p.x < -cx) p.x = cx;
            if (p.x > cx) p.x = -cx;
            if (p.y < -cy) p.y = cy;
            if (p.y > cy) p.y = -cy;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.arc(cx + p.x, cy + p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    } else {
        // Tactical Frequency Grid
        ctx.fillStyle = '#040207';
        ctx.fillRect(0, 0, w, h);
        const horizon = h * 0.48;
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1;
        for (let i = -12; i <= 12; i++) {
            ctx.beginPath();
            ctx.moveTo(cx + i * 26, horizon);
            ctx.lineTo(cx + i * 115, h);
            ctx.stroke();
        }
        const offset = (videoState.frame * spd * 1.8) % 36;
        for (let y = horizon; y < h; y += 22) {
            const yy = y + (offset * ((y - horizon) / (h - horizon)));
            ctx.beginPath();
            ctx.moveTo(0, yy);
            ctx.lineTo(w, yy);
            ctx.stroke();
        }
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
            const t = videoState.frame * 0.05 * spd;
            const amp = Math.sin(x * 0.015 + t) * 42 + Math.cos(x * 0.037 - t * 1.4) * 22;
            const y = horizon - 35 + amp;
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    // Cinematic subtitle overlay
    const sub = (document.getElementById('vid-subtitle')?.value || '').trim();
    if (sub) {
        ctx.save();
        ctx.fillStyle = 'rgba(5, 2, 4, 0.72)';
        ctx.fillRect(0, h - 46, w, 46);
        ctx.fillStyle = accent;
        ctx.fillRect(0, h - 46, w, 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 15px Orbitron, "Share Tech Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sub, w / 2, h - 22, w - 40);
        ctx.restore();
    }
}

function toggleVideoPause() {
    videoState.paused = !videoState.paused;
    const btn = document.getElementById('btn-video-pause');
    const lbl = document.getElementById('video-pause-label');
    if (btn) btn.classList.toggle('active', videoState.paused);
    if (lbl) lbl.textContent = videoState.paused ? 'RESUME' : 'PAUSE';
}

function changeVideoShader(mode) {
    videoState.mode = mode || 'warp';
    drawTemporalFrame();
}

function updateVideoParams() {
    const rawSpd = Number(document.getElementById('vid-speed')?.value || 15);
    const rawDen = Number(document.getElementById('vid-density')?.value || 180);
    videoState.speed = rawSpd / 10;
    const lblSpd = document.getElementById('lbl-vid-speed');
    const lblDen = document.getElementById('lbl-vid-density');
    if (lblSpd) lblSpd.textContent = `${videoState.speed.toFixed(1)}x`;
    if (lblDen) lblDen.textContent = String(rawDen);

    if (rawDen !== videoState.density) {
        videoState.density = rawDen;
        rebuildParticles();
    }
}

function setVideoAccentColor(hex) {
    videoState.customColor = hex;
    drawTemporalFrame();
}

function resetVideoColor() {
    videoState.customColor = null;
    const picker = document.getElementById('vid-color-picker');
    if (picker) picker.value = state.themeColor || '#ff1e27';
    drawTemporalFrame();
}

function resetVideoScene() {
    videoState.backdropImg = null;
    videoState.customColor = null;
    videoState.mode = 'warp';
    videoState.speed = 1.5;
    videoState.density = 180;
    const sel = document.getElementById('video-shader-mode'); if (sel) sel.value = 'warp';
    const spd = document.getElementById('vid-speed'); if (spd) spd.value = '15';
    const den = document.getElementById('vid-density'); if (den) den.value = '180';
    const sub = document.getElementById('vid-subtitle'); if (sub) sub.value = 'ULTRON NEXUS // TEMPORAL SIMULATION';
    const log = document.getElementById('video-storyboard-text');
    if (log) log.textContent = 'Scene reset to default Quantum Warp parameters.';
    resetVideoColor();
    updateVideoParams();
    rebuildParticles();
}

function updateRecordLabel() {
    const sec = Number(document.getElementById('vid-rec-duration')?.value || 5);
    const lbl = document.getElementById('record-btn-label');
    if (lbl && !videoState.recording) {
        lbl.textContent = `RECORD ${sec}s`;
    }
}

function pickSupportedRecorderMime() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
        return { mime: '', ext: 'webm' };
    }
    const candidates = [
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
        { mime: 'video/mp4', ext: 'mp4' }
    ];
    return candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || { mime: '', ext: 'webm' };
}

function stopRecordingTimers() {
    clearInterval(videoState.recTimerInterval);
    clearTimeout(videoState.recStopTimeout);
    videoState.recTimerInterval = null;
    videoState.recStopTimeout = null;
}

function toggleVideoRecording() {
    if (videoState.recording && videoState.recorder) {
        if (videoState.recorder.state !== 'inactive') {
            videoState.recorder.stop();
        }
        return;
    }

    const canvas = document.getElementById('video-canvas');
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
        showToast('Video recording is not supported in this browser.', 'error');
        return;
    }

    if (videoState.paused) toggleVideoPause();
    const durationSec = Number(document.getElementById('vid-rec-duration')?.value || 5);
    const stream = canvas.captureStream(30);
    const { mime, ext } = pickSupportedRecorderMime();
    const options = mime ? { mimeType: mime, videoBitsPerSecond: 3_000_000 } : { videoBitsPerSecond: 3_000_000 };

    try {
        const rec = new MediaRecorder(stream, options);
        videoState.recorder = rec;
        videoState.chunks = [];
        videoState.recording = true;
        videoState.recExt = ext;
        videoState.recStartMs = performance.now();

        const ind = document.getElementById('video-rec-indicator');
        const timerEl = document.getElementById('video-rec-timer');
        const lbl = document.getElementById('record-btn-label');
        if (ind) ind.classList.remove('hidden');
        if (lbl) lbl.textContent = 'STOP REC';

        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) videoState.chunks.push(e.data); };
        rec.onstop = () => {
            stopRecordingTimers();
            stream.getTracks().forEach((t) => t.stop());
            videoState.recording = false;
            if (ind) ind.classList.add('hidden');
            updateRecordLabel();

            const outMime = mime ? mime.split(';')[0] : `video/${ext}`;
            const blob = new Blob(videoState.chunks, { type: outMime });
            videoState.lastBlob = blob;
            if (videoState.lastBlobUrl) URL.revokeObjectURL(videoState.lastBlobUrl);
            videoState.lastBlobUrl = URL.createObjectURL(blob);

            const dl = document.getElementById('video-download-link');
            const vaultBtn = document.getElementById('btn-save-video-vault');
            if (dl) {
                dl.href = videoState.lastBlobUrl;
                dl.download = `ultron-synth-${durationSec}s-${Date.now()}.${ext}`;
                dl.classList.remove('hidden');
            }
            if (vaultBtn) vaultBtn.classList.remove('hidden');
            showToast(`Recorded ${durationSec}s ${ext.toUpperCase()} clip (${formatBytes(blob.size)})`, 'success');
        };

        rec.start(200);
        videoState.recTimerInterval = setInterval(() => {
            const elapsed = ((performance.now() - videoState.recStartMs) / 1000).toFixed(1);
            if (timerEl) timerEl.textContent = `REC ${elapsed}s / ${durationSec}s`;
        }, 100);
        videoState.recStopTimeout = setTimeout(() => {
            if (videoState.recording && rec.state !== 'inactive') rec.stop();
        }, durationSec * 1000);
    } catch (err) {
        stream.getTracks().forEach((t) => t.stop());
        videoState.recording = false;
        showToast(`Recording error: ${err.message}`, 'error');
    }
}

async function saveLastVideoToVault() {
    if (!videoState.lastBlob) {
        showToast('Record a clip first.', 'warn');
        return;
    }
    try {
        const ext = videoState.recExt || 'webm';
        const name = `ultron-synth-${Date.now()}.${ext}`;
        await vaultSaveBlob(name, videoState.lastBlob, 'video');
        showToast(`Saved ${name} to Local Vault`, 'success');
    } catch (err) {
        showToast(`Vault save failed: ${err.message}`, 'error');
    }
}

async function synthesizeVideoScene() {
    if (runningJobs.has('btn-video-gen')) return;
    const prompt = (document.getElementById('video-prompt')?.value || '').trim();
    const log = document.getElementById('video-storyboard-text');
    if (!prompt) { showToast('Describe a motion scene first.', 'warn'); return; }

    setButtonBusy('btn-video-gen', true, 'DIRECTING...');
    if (log) log.textContent = 'Nemotron is directing shader mode, pacing, palette, and storyboard...';

    try {
        const res = await callAI({
            messages: [{
                role: 'user',
                content: `Direct a real-time canvas animation for: "${prompt}". Return ONLY valid JSON with these keys:
{"mode":"warp|matrix|nebula|waveform","speed":2-40,"density":40-400,"color":"#hexcolor","subtitle":"SHORT CINEMATIC OVERLAY","storyboard":"3-sentence director's breakdown"}`
            }],
            systemPrompt: 'You are a motion graphics director. Return strictly valid JSON.',
            temperature: 0.6,
            maxTokens: 512
        });

        const match = res.text.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('Director response was not valid JSON.');
        const plan = JSON.parse(match[0]);

        const mode = ['warp', 'matrix', 'nebula', 'waveform'].includes(plan.mode) ? plan.mode : 'warp';
        const spdVal = Math.min(40, Math.max(2, Math.round(Number(plan.speed) || 18)));
        const denVal = Math.min(400, Math.max(40, Math.round(Number(plan.density) || 200)));

        const sel = document.getElementById('video-shader-mode'); if (sel) sel.value = mode;
        const spdEl = document.getElementById('vid-speed'); if (spdEl) spdEl.value = String(spdVal);
        const denEl = document.getElementById('vid-density'); if (denEl) denEl.value = String(denVal);
        const subEl = document.getElementById('vid-subtitle'); if (subEl && plan.subtitle) subEl.value = String(plan.subtitle).slice(0, 72);
        if (/^#[0-9a-f]{6}$/i.test(plan.color || '')) {
            videoState.customColor = plan.color;
            const picker = document.getElementById('vid-color-picker');
            if (picker) picker.value = plan.color;
        }

        videoState.mode = mode;
        updateVideoParams();
        if (log) log.textContent = plan.storyboard || 'Scene parameters synchronized.';
        showToast(`Scene directed: ${mode.toUpperCase()}`, 'success');
    } catch (err) {
        if (log) log.textContent = `Direction failed: ${err.message}`;
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-video-gen', false);
    }
}
