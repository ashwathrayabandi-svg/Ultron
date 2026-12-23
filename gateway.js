/* =====================================================================
   AI CORE GATEWAY — NEMOTRON PRIMARY + MULTI-CORE FAILOVER
   ===================================================================== */
const SLOTS_STORAGE_KEY = 'ULTRON_GATEWAY_SLOTS_V11';
const ACTIVE_SLOT_KEY = 'ULTRON_ACTIVE_SLOT_V11';
const LIVE_NEMOTRON_MODEL = 'nvidia/nemotron-3.5-super-vl:free';

function cloneDefaultSlots() {
    const src = window.ULTRON_CONFIG?.defaultSlots || [];
    return JSON.parse(JSON.stringify(src));
}

function migrateSavedSlots(saved) {
    let changed = false;
    const migrated = saved.map((slot) => {
        if (slot && slot.model === 'nvidia/nemotron-nano-12b-v2-vl:free') {
            changed = true;
            return { ...slot, model: LIVE_NEMOTRON_MODEL };
        }
        return slot;
    });
    if (!migrated.some((s) => s.id === 'openrouter-nemotron-ultra')) {
        const ultraDefault = cloneDefaultSlots().find((s) => s.id === 'openrouter-nemotron-ultra');
        if (ultraDefault) {
            migrated.splice(2, 0, ultraDefault);
            changed = true;
        }
    }
    return { migrated, changed };
}

function initGateway() {
    try {
        const saved = JSON.parse(safeStorageGet(SLOTS_STORAGE_KEY, 'null') || 'null');
        if (Array.isArray(saved) && saved.length) {
            const { migrated, changed } = migrateSavedSlots(saved);
            state.slots = migrated;
            if (changed) safeStorageSet(SLOTS_STORAGE_KEY, JSON.stringify(state.slots));
        } else {
            state.slots = cloneDefaultSlots();
        }
    } catch {
        state.slots = cloneDefaultSlots();
    }

    const savedIdx = parseInt(safeStorageGet(ACTIVE_SLOT_KEY, '0') || '0', 10);
    state.activeSlot = Number.isFinite(savedIdx) && state.slots[savedIdx] ? savedIdx : 0;
    syncProviderTelemetry();
    renderApiSlots();
    checkNemotron();
}

function saveGatewaySlots() {
    safeStorageSet(SLOTS_STORAGE_KEY, JSON.stringify(state.slots));
    safeStorageSet(ACTIVE_SLOT_KEY, String(state.activeSlot));
    syncProviderTelemetry();
}

function resolveSlotApiKey(slot) {
    const own = String(slot?.apiKey || '').trim();
    if (own) return own;
    if (slot?.endpoint && slot.endpoint.includes('openrouter.ai')) {
        const peer = state.slots.find((s) => s.endpoint?.includes('openrouter.ai') && String(s.apiKey || '').trim());
        if (peer) return peer.apiKey.trim();
    }
    return '';
}

function syncProviderTelemetry() {
    const slot = state.slots[state.activeSlot] || state.slots[0];
    const lbl = document.getElementById('telemetry-provider-label');
    if (lbl && slot) {
        lbl.textContent = slot.shortName || slot.name || 'NEMOTRON';
    }
}

function setCoreLinkUI(ready, label) {
    state.nemotronReady = ready;
    const pill = document.getElementById('core-status');
    const dot = document.getElementById('api-link-dot');
    const modalLbl = document.getElementById('modal-api-nemotron-status');

    if (pill) {
        pill.dataset.ready = ready ? 'true' : 'false';
        pill.textContent = label || (ready ? 'NEMOTRON ONLINE' : 'KEY REQUIRED');
    }
    if (dot) {
        dot.className = `w-1.5 h-1.5 rounded-full ${ready ? 'bg-emerald-400' : 'bg-amber-400'}`;
    }
    if (modalLbl) {
        modalLbl.textContent = label || (ready ? 'ONLINE (SERVER ROUTE ACTIVE)' : 'OFFLINE — ADD OPENROUTER API KEY IN SLOT 2');
        modalLbl.className = `font-bold ${ready ? 'text-emerald-400' : 'text-amber-300'}`;
    }
}

function hasDirectKeyConfigured() {
    return state.slots.some((s) => s.enabled && s.type !== 'server' && resolveSlotApiKey(s).length > 6);
}

async function checkNemotron() {
    const healthUrl = window.ULTRON_CONFIG?.nemotronHealthEndpoint || '/api/health';
    const isFileProtocol = window.location.protocol === 'file:';

    if (!isFileProtocol) {
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3500);
            const res = await fetch(healthUrl, { method: 'GET', signal: ctrl.signal });
            clearTimeout(timer);
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            // Reject static-host SPA fallback HTML pages that return 200 OK
            if (res.ok && ct.includes('application/json')) {
                setCoreLinkUI(true, 'NEMOTRON ONLINE');
                state.serverRouteAvailable = true;
                if (typeof logDiagnostic === 'function') logDiagnostic('Server route /api/health verified ONLINE', 'success');
                return true;
            }
        } catch {
            // Fall through to direct browser key check
        }
    }
    state.serverRouteAvailable = false;

    if (hasDirectKeyConfigured()) {
        const active = state.slots[state.activeSlot];
        const directSlot = (active && active.type !== 'server' && resolveSlotApiKey(active))
            ? active
            : state.slots.find((s) => s.enabled && s.type !== 'server' && resolveSlotApiKey(s));
        setCoreLinkUI(true, `${(directSlot?.shortName || 'DIRECT').toUpperCase()} READY`);
        if (typeof logDiagnostic === 'function') logDiagnostic(`Direct API link ready via ${directSlot?.name}`, 'success');
        return true;
    }

    setCoreLinkUI(false, isFileProtocol ? 'ADD API KEY' : 'NO SERVER / KEY');
    if (typeof logDiagnostic === 'function') {
        logDiagnostic('No backend /api/chat detected. Click APIs -> Slot 2 (OpenRouter Direct) and paste an sk-or-v1-... key.', 'warn');
    }
    return false;
}

let apiCheckDebounce = null;
function updateSlotField(index, field, value, skipRerender = false) {
    if (!state.slots[index]) return;
    state.slots[index][field] = value;
    let promoted = false;
    // Auto-select direct slot if user enters a key while Server Route (Slot 0) has no active backend
    if (field === 'apiKey' && value && value.length > 6 && state.slots[index].type !== 'server' && state.activeSlot === 0 && !state.serverRouteAvailable) {
        state.activeSlot = index;
        state.slots[index].enabled = true;
        promoted = true;
    }
    saveGatewaySlots();
    if (field === 'enabled' || (field === 'apiKey' && promoted && !skipRerender)) {
        renderApiSlots();
    }
    if (field === 'apiKey' || field === 'enabled') {
        clearTimeout(apiCheckDebounce);
        apiCheckDebounce = setTimeout(() => checkNemotron(), skipRerender ? 450 : 50);
    }
}

function toggleSlotKeyVisibility(idx) {
    const inp = document.getElementById(`slot-key-input-${idx}`);
    if (!inp) return;
    inp.type = inp.type === 'password' ? 'text' : 'password';
}

function activateSlot(index) {
    if (!state.slots[index]) return;
    state.activeSlot = index;
    state.slots[index].enabled = true;
    saveGatewaySlots();
    renderApiSlots();
    checkNemotron();
    showToast(`Active core: ${state.slots[index].name}`, 'success', 2200);
    if (typeof logDiagnostic === 'function') logDiagnostic(`Switched active AI core to ${state.slots[index].name}`, 'info');
}

function resetDefaultSlots() {
    state.slots = cloneDefaultSlots();
    state.activeSlot = 0;
    saveGatewaySlots();
    renderApiSlots();
    checkNemotron();
    showToast('AI Gateway slots restored to Nemotron 3.5 Super VL defaults', 'info');
}

function renderApiSlots() {
    const container = document.getElementById('api-slots');
    if (!container) return;
    container.innerHTML = state.slots.map((slot, idx) => {
        const isActive = idx === state.activeSlot;
        const isServer = slot.type === 'server';
        return `
        <div class="p-3.5 rounded-md bg-black/65 border ${isActive ? 'theme-border shadow-[0_0_12px_var(--theme-glow)]' : 'border-gray-800'} flex flex-col gap-2.5">
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                    <div class="font-orbitron text-[11px] font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span>${escapeHtml(slot.name)}</span>
                        ${isActive ? '<span class="px-1.5 py-0.5 text-[8px] rounded theme-bg text-black font-black">PRIMARY</span>' : ''}
                        ${slot.vision ? '<span class="px-1.5 py-0.5 text-[8px] rounded bg-emerald-950 text-emerald-300 border border-emerald-700">VISION</span>' : ''}
                    </div>
                    <p class="text-[10px] text-gray-400 mt-0.5">${escapeHtml(slot.description || '')}</p>
                </div>
                <label class="hud-switch shrink-0" title="Enable core for primary or failover">
                    <input type="checkbox" ${slot.enabled ? 'checked' : ''} onchange="updateSlotField(${idx}, 'enabled', this.checked)">
                </label>
            </div>

            <div class="space-y-1.5 text-[10px]">
                <div>
                    <label class="text-gray-500 block text-[9px] mb-0.5">ENDPOINT URL</label>
                    <input type="text" value="${escapeHtml(slot.endpoint)}" onchange="updateSlotField(${idx}, 'endpoint', this.value.trim())"
                        class="w-full bg-black border border-gray-800 focus:border-[var(--theme-primary)] focus:outline-none rounded px-2 py-1 text-gray-200 font-mono">
                </div>
                <div>
                    <label class="text-gray-500 block text-[9px] mb-0.5">MODEL ID</label>
                    <input type="text" value="${escapeHtml(slot.model)}" onchange="updateSlotField(${idx}, 'model', this.value.trim())"
                        class="w-full bg-black border border-gray-800 focus:border-[var(--theme-primary)] focus:outline-none rounded px-2 py-1 text-gray-200 font-mono">
                </div>
                ${isServer ? `
                <div class="text-[9px] text-gray-400 bg-black/50 border border-gray-800/80 rounded px-2 py-1.5">
                    Uses server-side <code class="text-white">OPENROUTER_API_KEY</code> automatically. If opening locally without a backend, paste your key into Slot 2 instead.
                </div>` : `
                <div>
                    <label class="text-gray-500 block text-[9px] mb-0.5">API KEY (STORED LOCALLY IN BROWSER)</label>
                    <div class="flex items-center gap-1">
                        <input id="slot-key-input-${idx}" type="password" autocomplete="off" placeholder="sk-or-v1-... or AIza..." value="${escapeHtml(slot.apiKey || '')}"
                            oninput="updateSlotField(${idx}, 'apiKey', this.value.trim(), true)"
                            onchange="updateSlotField(${idx}, 'apiKey', this.value.trim(), false)"
                            class="flex-1 min-w-0 bg-black border border-gray-800 focus:border-[var(--theme-primary)] focus:outline-none rounded px-2 py-1 text-gray-200 font-mono">
                        <button type="button" onclick="toggleSlotKeyVisibility(${idx})" title="Show / hide key"
                            class="px-2 py-1 bg-black border border-gray-800 hover:border-gray-600 text-gray-400 hover:text-white rounded text-[9px] shrink-0">EYE</button>
                    </div>
                </div>`}
            </div>

            <div class="flex items-center justify-end gap-1.5 pt-1">
                <button onclick="activateSlot(${idx})" class="px-2.5 py-1 ${isActive ? 'theme-bg text-black font-bold' : 'bg-black hover:bg-gray-800 border border-gray-700 text-gray-200'} font-orbitron text-[9px] rounded transition">
                    ${isActive ? 'ACTIVE' : 'SET PRIMARY'}
                </button>
            </div>
        </div>`;
    }).join('');
}

function buildOrderedSlots(requireVision = false) {
    const ordered = [];
    const primary = state.slots[state.activeSlot];
    if (primary && primary.enabled) ordered.push(primary);
    state.slots.forEach((s, i) => {
        if (i !== state.activeSlot && s.enabled) ordered.push(s);
    });
    return ordered.filter((s) => {
        if (requireVision && !s.vision) return false;
        if (s.type === 'server') return window.location.protocol !== 'file:';
        return Boolean(resolveSlotApiKey(s));
    });
}

function splitThinkingTags(rawText, extraReasoning = '') {
    let text = String(rawText || '');
    let reasoning = String(extraReasoning || '').trim();
    const thinkMatch = text.match(/<think>([\s\S]*?)<\/think>/i);
    if (thinkMatch) {
        reasoning = [reasoning, thinkMatch[1].trim()].filter(Boolean).join('\n\n');
        text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    }
    return { text, reasoning };
}

function formatProviderError(slot, status, errBody) {
    const raw = String(errBody || '').trim();
    if (/data policy/i.test(raw)) {
        return `${slot.shortName} HTTP ${status}: OpenRouter Privacy blocks free NVIDIA endpoints. Open openrouter.ai/settings/privacy and enable free endpoints that may publish/train on prompts.`;
    }
    if (status === 401) {
        return `${slot.shortName} HTTP 401: Invalid or expired API key. Generate a fresh key in your provider dashboard.`;
    }
    if (status === 429) {
        return `${slot.shortName} HTTP 429: Free-tier rate limit hit upstream. Wait a minute or switch to a backup slot.`;
    }
    return `${slot.shortName || slot.name} HTTP ${status}: ${raw.slice(0, 180) || 'Request failed'}`;
}

async function executeSlotRequest(slot, payload, onToken) {
    const headers = { 'Content-Type': 'application/json' };
    if (slot.type !== 'server') {
        const key = resolveSlotApiKey(slot);
        headers['Authorization'] = `Bearer ${key}`;
        if (slot.endpoint.includes('openrouter.ai')) {
            headers['HTTP-Referer'] = (window.location.origin && window.location.origin !== 'null') ? window.location.origin : 'https://localhost';
            headers['X-Title'] = 'ULTRON OMNI-CORE NEXUS v12.0';
        }
    }

    const body = {
        model: slot.model,
        messages: payload.messages,
        temperature: payload.temperature ?? 0.6,
        max_tokens: payload.maxTokens ?? 4096,
        stream: Boolean(onToken)
    };
    const isOpenRouterOrServer = slot.endpoint.includes('openrouter.ai') || slot.type === 'server';
    if (isOpenRouterOrServer) {
        body.reasoning = { enabled: Boolean(payload.thinking) };
        if (payload.thinking) {
            body.include_reasoning = true;
        }
    }

    const res = await fetch(slot.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(formatProviderError(slot, res.status, errBody));
    }

    const contentType = res.headers.get('content-type') || '';
    if (body.stream && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let fullReasoning = '';

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                const dataStr = trimmed.slice(5).trim();
                if (!dataStr || dataStr === '[DONE]') continue;
                let parsed;
                try {
                    parsed = JSON.parse(dataStr);
                } catch {
                    // Ignore partial SSE keepalives
                    continue;
                }
                if (parsed.error) {
                    const errMsg = typeof parsed.error === 'string'
                        ? parsed.error
                        : (parsed.error.message || JSON.stringify(parsed.error));
                    throw new Error(`${slot.shortName || slot.name}: ${errMsg}`);
                }
                const delta = parsed.choices?.[0]?.delta || {};
                if (delta.reasoning || delta.reasoning_content) {
                    fullReasoning += (delta.reasoning || delta.reasoning_content);
                }
                if (delta.content) {
                    fullText += delta.content;
                    onToken(fullText, fullReasoning);
                }
            }
        }
        return splitThinkingTags(fullText, fullReasoning);
    }

    const json = await res.json();
    const msg = json.choices?.[0]?.message || {};
    const text = msg.content || json.text || json.output || '';
    const reasoning = msg.reasoning || msg.reasoning_content || '';
    const parsed = splitThinkingTags(text, reasoning);
    if (onToken && parsed.text) onToken(parsed.text, parsed.reasoning);
    return parsed;
}

async function callAI({ messages, systemPrompt, thinking = false, temperature = 0.6, maxTokens = 4096, requireVision = false, onToken = null }) {
    const candidates = buildOrderedSlots(requireVision);
    if (!candidates.length) {
        throw new Error(
            requireVision
                ? 'No Vision-capable AI core is configured. Open APIs -> Slot 2 (OpenRouter Direct) and paste an sk-or-v1-... key.'
                : 'No AI core is linked yet. Click APIs -> Slot 2 (OpenRouter Direct) and paste an sk-or-v1-... key.'
        );
    }

    const fullMessages = systemPrompt
        ? [{ role: 'system', content: systemPrompt }, ...messages]
        : messages;

    const startTime = performance.now();
    const errors = [];

    for (const slot of candidates) {
        try {
            const result = await executeSlotRequest(slot, { messages: fullMessages, thinking, temperature, maxTokens }, onToken);
            const elapsedSec = Math.max(0.1, (performance.now() - startTime) / 1000);
            const approxTokens = Math.max(1, Math.round((result.text.length + result.reasoning.length) / 4));
            const tps = (approxTokens / elapsedSec).toFixed(1);
            const tpEl = document.getElementById('telemetry-throughput');
            if (tpEl) tpEl.textContent = `${tps} t/s`;
            const provEl = document.getElementById('telemetry-provider-label');
            if (provEl) provEl.textContent = slot.shortName || slot.name;
            setCoreLinkUI(true, `${(slot.shortName || 'CORE').toUpperCase()} ONLINE`);
            return { ...result, slot };
        } catch (err) {
            errors.push(err.message);
            if (typeof logDiagnostic === 'function') logDiagnostic(`Core failover: ${err.message}`, 'warn');
        }
    }

    throw new Error(errors.join(' | '));
}

async function testActiveProvider() {
    showToast('Testing active AI core...', 'info', 2000);
    const t0 = performance.now();
    try {
        const res = await callAI({
            messages: [{ role: 'user', content: 'Reply with exactly: CORE LINK CONFIRMED.' }],
            thinking: false,
            temperature: 0.1,
            maxTokens: 512
        });
        const ms = Math.round(performance.now() - t0);
        showToast(`${res.slot.shortName || 'Core'} online (${ms} ms)`, 'success', 3500);
        if (typeof logDiagnostic === 'function') logDiagnostic(`Gateway test OK via ${res.slot.name} in ${ms}ms`, 'success');
    } catch (err) {
        showToast(err.message, 'error', 6000);
        if (typeof logDiagnostic === 'function') logDiagnostic(`Gateway test failed: ${err.message}`, 'error');
    }
}
