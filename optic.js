/* =====================================================================
   MODE 3: OPTIC FORGE — CANVAS STUDIO, LUTS, VISION & DRAG-AND-DROP
   ===================================================================== */
const opticState = {
    sourceCanvas: null,
    hasCustomImage: false,
    comparing: false,
    preset: 'normal',
    filters: { bright: 100, contrast: 100, sat: 100, hue: 0 }
};

const PHOTO_PRESETS = {
    normal: { bright: 100, contrast: 100, sat: 100, hue: 0 },
    ultron: { bright: 96, contrast: 138, sat: 145, hue: 350 },
    matrix: { bright: 102, contrast: 135, sat: 160, hue: 115 },
    noir:   { bright: 98, contrast: 155, sat: 0, hue: 0 }
};

function initOpticForge() {
    drawOpticStartupGraphic();
    setupOpticDragDrop();
}

function updatePhotoDimBadge() {
    const c = document.getElementById('photo-canvas');
    const badge = document.getElementById('photo-dim-badge');
    if (c && badge) badge.textContent = `${c.width} × ${c.height}`;
}

function drawOpticStartupGraphic() {
    const w = 1024, h = 720;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    const accent = state.themeColor || '#ff1e27';

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 30, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#18070d');
    bg.addColorStop(1, '#040103');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Tactical grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // Concentric reticle synced to active persona theme
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.strokeStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    [220, 155, 92].forEach((r, idx) => {
        ctx.lineWidth = idx === 0 ? 2 : 3;
        ctx.globalAlpha = idx === 0 ? 0.35 : 0.78;
        ctx.setLineDash(idx === 1 ? [14, 10] : []);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(-260, 0); ctx.lineTo(-110, 0);
    ctx.moveTo(110, 0); ctx.lineTo(260, 0);
    ctx.moveTo(0, -260); ctx.lineTo(0, -110);
    ctx.moveTo(0, 110); ctx.lineTo(0, 260);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OPTIC FORGE READY', 0, -8);
    ctx.fillStyle = accent;
    ctx.font = '16px "Share Tech Mono", monospace';
    ctx.fillText(`${state.identity} VISUAL MATRIX // DROP IMAGE OR GENERATE`, 0, 26);
    ctx.restore();

    opticState.sourceCanvas = off;
    opticState.hasCustomImage = false;
    const canvas = document.getElementById('photo-canvas');
    if (canvas) { canvas.width = w; canvas.height = h; }
    updatePhotoDimBadge();
    applyPhotoFilters();
}

window.syncOpticStartupTheme = function syncOpticStartupTheme() {
    if (!opticState.hasCustomImage) {
        drawOpticStartupGraphic();
    }
};

function setupOpticDragDrop() {
    const stage = document.getElementById('photo-stage');
    if (!stage) return;
    stage.addEventListener('dragover', (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        stage.classList.add('drop-active');
    });
    stage.addEventListener('dragleave', () => stage.classList.remove('drop-active'));
    stage.addEventListener('drop', (e) => {
        e.preventDefault();
        stage.classList.remove('drop-active');
        const file = Array.from(e.dataTransfer?.files || []).find((f) => f.type.startsWith('image/'));
        if (file) loadPhotoFile(file);
    });
}

function loadPhotoFile(file) {
    const reader = new FileReader();
    reader.onload = () => loadPhotoFromDataUrl(reader.result, file.name);
    reader.readAsDataURL(file);
}

function importUserPhoto(event) {
    const file = event?.target?.files?.[0];
    if (file) loadPhotoFile(file);
    if (event?.target) event.target.value = '';
}

function loadPhotoFromDataUrl(dataUrl, label = 'Imported Image') {
    const img = new Image();
    img.onload = () => {
        const w = img.naturalWidth || 1024;
        const h = img.naturalHeight || 720;
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        off.getContext('2d').drawImage(img, 0, 0, w, h);
        opticState.sourceCanvas = off;
        opticState.hasCustomImage = true;

        const canvas = document.getElementById('photo-canvas');
        if (canvas) { canvas.width = w; canvas.height = h; }
        updatePhotoDimBadge();
        applyPhotoFilters();
        setPhotoStatus(`Loaded ${label} (${w} × ${h}).`);
        showToast(`Loaded "${label}" in Optic Forge`, 'success', 2200);
    };
    img.onerror = () => showToast('Could not decode image.', 'error');
    img.src = dataUrl;
}

function setPhotoStatus(msg) {
    const el = document.getElementById('photo-status');
    if (el) el.textContent = msg;
}

function syncPhotoSlidersFromState() {
    const { bright, contrast, sat, hue } = opticState.filters;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setVal('flt-bright', bright); setTxt('lbl-bright', `${bright}%`);
    setVal('flt-contrast', contrast); setTxt('lbl-contrast', `${contrast}%`);
    setVal('flt-sat', sat); setTxt('lbl-sat', `${sat}%`);
    setVal('flt-hue', hue); setTxt('lbl-hue', `${hue}°`);
}

function syncPresetButtons(activePreset) {
    opticState.preset = activePreset || '';
    Object.keys(PHOTO_PRESETS).forEach((name) => {
        const btn = document.getElementById(`preset-${name}`);
        if (btn) btn.classList.toggle('active', name === opticState.preset);
    });
}

function onPhotoSliderInput() {
    opticState.filters = {
        bright: Number(document.getElementById('flt-bright')?.value || 100),
        contrast: Number(document.getElementById('flt-contrast')?.value || 100),
        sat: Number(document.getElementById('flt-sat')?.value || 100),
        hue: Number(document.getElementById('flt-hue')?.value || 0)
    };
    syncPhotoSlidersFromState();
    syncPresetButtons('');
    applyPhotoFilters();
}

function setPhotoPreset(name) {
    const p = PHOTO_PRESETS[name] || PHOTO_PRESETS.normal;
    opticState.filters = { ...p };
    syncPhotoSlidersFromState();
    syncPresetButtons(name);
    applyPhotoFilters();
}

function resetPhotoFilters() {
    setPhotoPreset('normal');
    const cap = document.getElementById('photo-caption');
    if (cap) cap.value = '';
    applyPhotoFilters();
    showToast('Optical grading reset', 'info', 1600);
}

function setPhotoCompare(active) {
    opticState.comparing = Boolean(active);
    applyPhotoFilters();
}

function supportsCanvasFilter(ctx) {
    return typeof ctx.filter === 'string';
}

function applyPixelFiltersFallback(ctx, w, h, { bright, contrast, sat, hue }) {
    try {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        const b = bright / 100;
        const c = contrast / 100;
        const s = sat / 100;
        const rad = (hue * Math.PI) / 180;
        const cosH = Math.cos(rad), sinH = Math.sin(rad);
        for (let i = 0; i < d.length; i += 4) {
            let r = d[i] * b;
            let g = d[i + 1] * b;
            let bl = d[i + 2] * b;
            r = (r - 128) * c + 128;
            g = (g - 128) * c + 128;
            bl = (bl - 128) * c + 128;
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
            r = lum + (r - lum) * s;
            g = lum + (g - lum) * s;
            bl = lum + (bl - lum) * s;
            if (hue !== 0) {
                const nr = r * (0.213 + cosH * 0.787 - sinH * 0.213) + g * (0.715 - cosH * 0.715 - sinH * 0.715) + bl * (0.072 - cosH * 0.072 + sinH * 0.928);
                const ng = r * (0.213 - cosH * 0.213 + sinH * 0.143) + g * (0.715 + cosH * 0.285 + sinH * 0.140) + bl * (0.072 - cosH * 0.072 - sinH * 0.283);
                const nb = r * (0.213 - cosH * 0.213 - sinH * 0.787) + g * (0.715 - cosH * 0.715 + sinH * 0.715) + bl * (0.072 + cosH * 0.928 + sinH * 0.072);
                r = nr; g = ng; bl = nb;
            }
            d[i] = Math.max(0, Math.min(255, r));
            d[i + 1] = Math.max(0, Math.min(255, g));
            d[i + 2] = Math.max(0, Math.min(255, bl));
        }
        ctx.putImageData(img, 0, 0);
    } catch {
        // Ignore if tainted
    }
}

function applyPhotoFilters() {
    const canvas = document.getElementById('photo-canvas');
    const src = opticState.sourceCanvas;
    if (!canvas || !src) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    const useNativeFilter = supportsCanvasFilter(ctx);
    if (!opticState.comparing && useNativeFilter) {
        const { bright, contrast, sat, hue } = opticState.filters;
        ctx.filter = `brightness(${bright}%) contrast(${contrast}%) saturate(${sat}%) hue-rotate(${hue}deg)`;
    } else if (useNativeFilter) {
        ctx.filter = 'none';
    }
    ctx.drawImage(src, 0, 0, w, h);
    ctx.restore();

    if (!opticState.comparing && !useNativeFilter) {
        const f = opticState.filters;
        if (f.bright !== 100 || f.contrast !== 100 || f.sat !== 100 || f.hue !== 0) {
            applyPixelFiltersFallback(ctx, w, h, f);
        }
    }

    // Canvas-scaled watermark / HUD caption
    const caption = (document.getElementById('photo-caption')?.value || '').trim();
    if (caption && !opticState.comparing) {
        const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.032));
        const padX = Math.round(fontSize * 0.85);
        const padY = Math.round(fontSize * 0.45);
        const margin = Math.round(Math.min(w, h) * 0.03);
        ctx.save();
        ctx.font = `700 ${fontSize}px Orbitron, "Share Tech Mono", monospace`;
        const textW = ctx.measureText(caption).width;
        const boxW = Math.min(w - margin * 2, textW + padX * 2);
        const boxH = fontSize + padY * 2;
        const bx = w - boxW - margin;
        const by = h - boxH - margin;

        ctx.fillStyle = 'rgba(5, 2, 4, 0.78)';
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = state.themeColor || '#ff1e27';
        ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.08));
        ctx.strokeRect(bx, by, boxW, boxH);

        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(caption, bx + padX, by + boxH / 2, boxW - padX * 2);
        ctx.restore();
    }

    if (opticState.comparing) {
        const badgeFs = Math.max(12, Math.round(Math.min(w, h) * 0.025));
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(16, 16, badgeFs * 9, badgeFs * 1.9);
        ctx.fillStyle = '#fde68a';
        ctx.font = `700 ${badgeFs}px Orbitron, monospace`;
        ctx.textBaseline = 'middle';
        ctx.fillText('ORIGINAL', 28, 16 + badgeFs * 0.95);
        ctx.restore();
    }
}

function sanitizeAndNormalizeSvg(svgText) {
    let s = String(svgText || '').trim();
    // Strip scripts, foreignObject, and inline event handlers
    s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
    s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
    s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    if (!/\bxmlns\s*=/i.test(s)) {
        s = s.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return s;
}

function renderSvgToOpticCanvas(svgText, width, height, label) {
    return new Promise((resolve, reject) => {
        const cleanSvg = sanitizeAndNormalizeSvg(svgText);
        const blob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
            const off = document.createElement('canvas');
            off.width = width;
            off.height = height;
            const ctx = off.getContext('2d');
            ctx.fillStyle = '#050204';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);

            opticState.sourceCanvas = off;
            opticState.hasCustomImage = true;
            const canvas = document.getElementById('photo-canvas');
            if (canvas) { canvas.width = width; canvas.height = height; }
            updatePhotoDimBadge();
            applyPhotoFilters();
            setPhotoStatus(`Rendered ${label} (${width} × ${height}).`);
            resolve();
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Generated SVG could not be rasterized.'));
        };
        img.src = url;
    });
}

async function generatePhotoAI() {
    if (runningJobs.has('btn-photo-gen')) return;
    const prompt = (document.getElementById('photo-prompt')?.value || '').trim();
    const style = document.getElementById('photo-style')?.value || '';
    const aspect = (document.getElementById('photo-aspect')?.value || '1024x1024').split('x');
    const w = parseInt(aspect[0], 10) || 1024;
    const h = parseInt(aspect[1], 10) || 1024;

    if (!prompt) { showToast('Enter a scene prompt first.', 'warn'); return; }

    const overlay = document.getElementById('photo-loading-overlay');
    if (overlay) overlay.classList.remove('hidden');
    setButtonBusy('btn-photo-gen', true, 'DRAWING...');
    setPhotoStatus('Synthesizing layered vector artwork via Nemotron...');

    try {
        const res = await callAI({
            messages: [{
                role: 'user',
                content: `Create a rich, detailed standalone SVG illustration (xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}") depicting: "${prompt}". ${style ? `Visual style: ${style}.` : ''} Use gradients, lighting, layered geometric depth, and strong contrast. Return ONLY the raw <svg>...</svg> markup with no markdown fences or text.`
            }],
            systemPrompt: 'You are a master vector artist. Output strictly valid standalone <svg>...</svg> markup.',
            temperature: 0.7,
            maxTokens: 4096
        });

        const match = res.text.match(/<svg[\s\S]*?<\/svg>/i);
        if (!match) throw new Error('Model response did not contain valid <svg> markup.');
        await renderSvgToOpticCanvas(match[0], w, h, 'Nemotron Vector Art');
        showToast('Vector artwork synthesized!', 'success');
    } catch (err) {
        setPhotoStatus(`Synthesis error: ${err.message}`);
        showToast(err.message, 'error', 4500);
    } finally {
        if (overlay) overlay.classList.add('hidden');
        setButtonBusy('btn-photo-gen', false);
    }
}

async function analyzePhoto() {
    if (runningJobs.has('btn-photo-analyze')) return;
    const canvas = document.getElementById('photo-canvas');
    const out = document.getElementById('photo-analysis');
    if (!canvas) return;

    setButtonBusy('btn-photo-analyze', true, 'SCANNING');
    setPhotoStatus('Sending canvas to Nemotron Vision...');
    try {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const res = await callAI({
            messages: [{
                role: 'user',
                content: [
                    { type: 'text', text: 'Analyze this image concisely: list key subjects, lighting/color balance, composition, and 2 actionable visual improvements.' },
                    { type: 'image_url', image_url: { url: dataUrl } }
                ]
            }],
            requireVision: true,
            temperature: 0.4,
            maxTokens: 1024
        });
        if (out) out.innerHTML = typeof renderMarkdown === 'function' ? renderMarkdown(res.text) : escapeHtml(res.text);
        setPhotoStatus('Vision scan complete.');
    } catch (err) {
        setPhotoStatus(`Analysis failed: ${err.message}`);
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-photo-analyze', false);
    }
}

async function autoGradePhoto() {
    if (runningJobs.has('btn-photo-grade')) return;
    const canvas = document.getElementById('photo-canvas');
    if (!canvas) return;

    setButtonBusy('btn-photo-grade', true, 'GRADING');
    setPhotoStatus('Computing AI optical grade...');
    try {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const res = await callAI({
            messages: [{
                role: 'user',
                content: [
                    { type: 'text', text: 'Suggest ideal color grading values for this image. Return ONLY valid JSON: {"bright": 40-180, "contrast": 40-200, "sat": 0-250, "hue": 0-360, "note": "short reason"}' },
                    { type: 'image_url', image_url: { url: dataUrl } }
                ]
            }],
            requireVision: true,
            temperature: 0.3,
            maxTokens: 256
        });
        const match = res.text.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('Could not parse grade JSON.');
        const cfg = JSON.parse(match[0]);
        opticState.filters = {
            bright: Math.min(180, Math.max(40, Number(cfg.bright) || 100)),
            contrast: Math.min(200, Math.max(40, Number(cfg.contrast) || 100)),
            sat: Math.min(250, Math.max(0, Number(cfg.sat) || 100)),
            hue: Math.min(360, Math.max(0, Number(cfg.hue) || 0))
        };
        syncPhotoSlidersFromState();
        syncPresetButtons('');
        applyPhotoFilters();
        setPhotoStatus(`Auto-grade applied: ${cfg.note || 'Balanced contrast & tone.'}`);
        showToast('AI Auto-Grade applied', 'success');
    } catch (err) {
        setPhotoStatus(`Auto-grade failed: ${err.message}`);
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-photo-grade', false);
    }
}

function sendPhotoToChat() {
    const canvas = document.getElementById('photo-canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (typeof addImageAttachment === 'function') {
        addImageAttachment(dataUrl, `optic-forge-${Date.now()}.jpg`);
    }
    if (typeof switchWorkspace === 'function') switchWorkspace('chat');
    showToast('Sent Optic Forge frame to Neural Chat', 'success');
}

function downloadEditedPhoto() {
    const canvas = document.getElementById('photo-canvas');
    if (!canvas) return;
    canvas.toBlob((blob) => {
        if (!blob) return;
        downloadBlob(blob, `ultron-optic-${Date.now()}.png`);
        showToast('Exported PNG image', 'success');
    }, 'image/png');
}

function savePhotoToVault() {
    const canvas = document.getElementById('photo-canvas');
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
        if (!blob) return;
        try {
            const name = `ultron-optic-${Date.now()}.png`;
            await vaultSaveBlob(name, blob, 'image');
            showToast(`Saved ${name} to Local Vault`, 'success');
        } catch (err) {
            showToast(`Vault save failed: ${err.message}`, 'error');
        }
    }, 'image/png');
}
