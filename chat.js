/* =====================================================================
   MODE 1: NEURAL CHAT — SESSIONS, VISION ATTACHMENTS & RICH MARKDOWN
   ===================================================================== */
const CHAT_STORAGE_KEY = 'ULTRON_CHAT_SESSIONS_V11';
const MAX_ATTACHMENTS = 4;

const chatState = {
    sessions: [],
    currentId: null,
    attachments: [],
    fileContexts: [],
    thinkingEnabled: safeStorageGet('ULTRON_THINKING', '0') === '1',
    codeBlockStore: [],
    streamRafId: null
};

function createSessionObj(title) {
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    return {
        id,
        title: title || `Session ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        createdAt: Date.now(),
        messages: []
    };
}

function getCurrentSession() {
    let sess = chatState.sessions.find((s) => s.id === chatState.currentId);
    if (!sess) {
        sess = createSessionObj('Primary Directive');
        chatState.sessions.unshift(sess);
        chatState.currentId = sess.id;
        saveChatSessions();
    }
    return sess;
}

function saveChatSessions() {
    try {
        // Trim oversized image dataURLs if localStorage approaches quota
        const serialized = JSON.stringify({
            currentId: chatState.currentId,
            sessions: chatState.sessions.slice(0, 25)
        });
        safeStorageSet(CHAT_STORAGE_KEY, serialized);
    } catch {
        const light = chatState.sessions.slice(0, 10).map((s) => ({
            ...s,
            messages: s.messages.map((m) => ({ ...m, images: [] }))
        }));
        safeStorageSet(CHAT_STORAGE_KEY, JSON.stringify({ currentId: chatState.currentId, sessions: light }));
    }
}

function initChat() {
    try {
        const raw = JSON.parse(safeStorageGet(CHAT_STORAGE_KEY, 'null') || 'null');
        if (raw && Array.isArray(raw.sessions) && raw.sessions.length) {
            chatState.sessions = raw.sessions;
            chatState.currentId = raw.currentId || raw.sessions[0].id;
        }
    } catch {
        chatState.sessions = [];
    }

    if (!chatState.sessions.length) {
        const initial = createSessionObj('Primary Directive');
        chatState.sessions.push(initial);
        chatState.currentId = initial.id;
        saveChatSessions();
    }

    syncThinkingUI();
    renderSessionSelect();
    renderChatMessages();
    setupChatDragDropAndPaste();
}

function syncThinkingUI() {
    const btn = document.getElementById('btn-think');
    const lblFull = document.getElementById('think-label-full');
    const lblShort = document.getElementById('think-label-short');
    const status = chatState.thinkingEnabled ? 'ON' : 'OFF';
    if (btn) btn.setAttribute('aria-pressed', String(chatState.thinkingEnabled));
    if (lblFull) lblFull.textContent = `DEEP THINK: ${status}`;
    if (lblShort) lblShort.textContent = `THINK: ${status}`;
}

function toggleThinking() {
    chatState.thinkingEnabled = !chatState.thinkingEnabled;
    safeStorageSet('ULTRON_THINKING', chatState.thinkingEnabled ? '1' : '0');
    syncThinkingUI();
    showToast(`Deep Think reasoning ${chatState.thinkingEnabled ? 'enabled' : 'disabled'}`, 'info', 1800);
}

function renderSessionSelect() {
    const sel = document.getElementById('chat-session-select');
    if (!sel) return;
    sel.innerHTML = chatState.sessions.map((s) =>
        `<option value="${escapeHtml(s.id)}" ${s.id === chatState.currentId ? 'selected' : ''}>${escapeHtml(s.title)}</option>`
    ).join('');
}

function openChatSession(id) {
    if (!chatState.sessions.some((s) => s.id === id)) return;
    chatState.currentId = id;
    saveChatSessions();
    renderSessionSelect();
    renderChatMessages();
}

function newChatSession() {
    const sess = createSessionObj(`Directive #${chatState.sessions.length + 1}`);
    chatState.sessions.unshift(sess);
    chatState.currentId = sess.id;
    saveChatSessions();
    renderSessionSelect();
    renderChatMessages();
    showToast('Started new Neural Chat session', 'info', 1800);
}

function renameChatSession() {
    const sess = getCurrentSession();
    const next = window.prompt('Rename Neural Chat session:', sess.title);
    if (next && next.trim()) {
        sess.title = next.trim().slice(0, 64);
        saveChatSessions();
        renderSessionSelect();
        showToast(`Renamed session to "${sess.title}"`, 'success', 2000);
    }
}

function deleteChatSession() {
    if (chatState.sessions.length <= 1) {
        chatState.sessions[0].messages = [];
        chatState.sessions[0].title = 'Primary Directive';
        saveChatSessions();
        renderSessionSelect();
        renderChatMessages();
        showToast('Cleared active chat session', 'warn', 2000);
        return;
    }
    chatState.sessions = chatState.sessions.filter((s) => s.id !== chatState.currentId);
    chatState.currentId = chatState.sessions[0].id;
    saveChatSessions();
    renderSessionSelect();
    renderChatMessages();
    showToast('Session deleted', 'warn', 2000);
}

function exportChatTranscript() {
    const sess = getCurrentSession();
    const lines = [
        `# ${sess.title}`,
        `_Exported from ULTRON OMNI-CORE NEXUS v12.0 on ${new Date().toLocaleString()}_`,
        ''
    ];
    sess.messages.forEach((m) => {
        const speaker = m.role === 'user' ? 'OPERATOR' : state.identity;
        lines.push(`## ${speaker}`);
        if (m.reasoning) {
            lines.push('<details><summary>Reasoning</summary>\n');
            lines.push(m.reasoning);
            lines.push('\n</details>\n');
        }
        lines.push(m.content || '');
        lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const safeName = sess.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'transcript';
    downloadBlob(blob, `${safeName}.md`);
    showToast('Exported Markdown transcript', 'success');
}

function autoResizeChatInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(144, Math.max(38, el.scrollHeight))}px`;
}

function handleKeyDown(event) {
    // On mobile phones/tablets, let Enter create a new line safely; user taps TRANSMIT
    if (typeof isCompactDevice === 'function' && isCompactDevice()) {
        return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        if (!runningJobs.has('btn-submit')) submitDirective();
    }
}

function quickPrompt(text) {
    const input = document.getElementById('user-input');
    if (!input) return;
    input.value = text;
    autoResizeChatInput(input);
    submitDirective();
}

/* ---------------- ATTACHMENTS (IMAGES & VIDEO KEYFRAMES) ---------------- */
function setAttachStatus(msg) {
    const el = document.getElementById('attach-status');
    if (el) el.textContent = msg || '';
}

function openAttachmentLightbox(idx) {
    const att = chatState.attachments[idx];
    if (att) openImageLightbox(att.url, att.name || 'Visual Frame');
}

function openMessageImageLightbox(msgIdx, imgIdx) {
    const sess = getCurrentSession();
    const img = sess?.messages?.[msgIdx]?.images?.[imgIdx];
    if (img) openImageLightbox(img.url, img.name || 'Visual Frame');
}

function renderAttachTray() {
    const tray = document.getElementById('attach-tray');
    if (!tray) return;
    if (!chatState.attachments.length && !chatState.fileContexts.length) {
        tray.innerHTML = '';
        return;
    }
    const imgHtml = chatState.attachments.map((att, idx) => `
        <div class="relative group shrink-0 bg-black/80 border theme-border rounded p-1 flex items-center gap-1.5">
            <img src="${att.url}" alt="${escapeHtml(att.name)}" onclick="openAttachmentLightbox(${idx})"
                class="w-11 h-11 object-cover rounded cursor-zoom-in">
            <div class="max-w-[90px] pr-4">
                <div class="text-[9px] text-white truncate">${escapeHtml(att.name)}</div>
                <div class="text-[8px] text-gray-400">VISION FRAME</div>
            </div>
            <button onclick="removeAttachment(${idx})" aria-label="Remove attachment"
                class="absolute top-0.5 right-0.5 w-4 h-4 rounded bg-black/80 text-gray-300 hover:text-red-400 text-[10px] leading-none flex items-center justify-center">×</button>
        </div>
    `).join('');
    const docHtml = chatState.fileContexts.map((fc, idx) => `
        <div class="relative group shrink-0 bg-black/80 border border-emerald-700/80 rounded px-2 py-1.5 flex items-center gap-1.5">
            <div class="max-w-[145px] pr-4">
                <div class="text-[9px] text-emerald-300 font-bold truncate" title="${escapeHtml(fc.label)}">${escapeHtml(fc.label)}</div>
                <div class="text-[8px] text-gray-400">${fc.count} FILE(S) CONTEXT</div>
            </div>
            <button onclick="removeFileContext(${idx})" aria-label="Remove file context"
                class="absolute top-0.5 right-0.5 w-4 h-4 rounded bg-black/80 text-gray-300 hover:text-red-400 text-[10px] leading-none flex items-center justify-center">×</button>
        </div>
    `).join('');
    tray.innerHTML = imgHtml + docHtml;
}

function removeAttachment(idx) {
    chatState.attachments.splice(idx, 1);
    renderAttachTray();
    if (!chatState.attachments.length && !chatState.fileContexts.length) setAttachStatus('');
}

function removeFileContext(idx) {
    chatState.fileContexts.splice(idx, 1);
    renderAttachTray();
    if (!chatState.attachments.length && !chatState.fileContexts.length) setAttachStatus('');
}

function queueFileContextInChat(entries) {
    if (!Array.isArray(entries) || !entries.length) return;
    const parts = [];
    let textCount = 0;
    for (const e of entries.slice(0, 24)) {
        if (e.kind === 'image' && e.dataUrl && chatState.attachments.length < MAX_ATTACHMENTS) {
            addImageAttachment(e.dataUrl, e.name);
        } else if (e.text) {
            parts.push(`--- FILE: ${e.path} (${formatBytes(e.size)}) ---\n${e.text.slice(0, 12000)}`);
            textCount++;
        } else {
            parts.push(`--- BINARY FILE: ${e.path} (${formatBytes(e.size)}) ---`);
            textCount++;
        }
    }
    if (parts.length) {
        const label = entries.length === 1 ? entries[0].name : `${entries[0].name} +${entries.length - 1} more`;
        chatState.fileContexts.push({ label, count: textCount || entries.length, text: parts.join('\n\n') });
        renderAttachTray();
        setAttachStatus(`Attached ${entries.length} file/archive item(s) to AI context.`);
    }
}

function addImageAttachment(dataUrl, name = 'image.png') {
    if (chatState.attachments.length >= MAX_ATTACHMENTS) {
        setAttachStatus(`Maximum ${MAX_ATTACHMENTS} visual frames attached.`);
        return false;
    }
    chatState.attachments.push({ url: dataUrl, name });
    renderAttachTray();
    return true;
}

function compressImageFile(file, maxSide = 1280) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                let w = img.naturalWidth || 1024;
                let h = img.naturalHeight || 720;
                if (Math.max(w, h) > maxSide) {
                    const scale = maxSide / Math.max(w, h);
                    w = Math.round(w * scale);
                    h = Math.round(h * scale);
                }
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                c.getContext('2d').drawImage(img, 0, 0, w, h);
                resolve(c.toDataURL('image/jpeg', 0.86));
            };
            img.onerror = () => reject(new Error('Invalid image file.'));
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

function extractVideoFrames(file, maxFrames) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.src = url;

        video.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Could not decode video file.'));
        };

        video.onloadedmetadata = async () => {
            if (!video.videoWidth || !video.videoHeight) {
                URL.revokeObjectURL(url);
                reject(new Error('Video stream has no visual track.'));
                return;
            }
            const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
            const count = Math.min(maxFrames, Math.max(1, Math.min(4, Math.ceil(duration / 3))));
            const frames = [];
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.max(160, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(90, Math.round(video.videoHeight * scale));
            const ctx = canvas.getContext('2d');

            for (let i = 0; i < count; i++) {
                const t = Math.min(Math.max(0, duration - 0.05), (duration * (i + 0.5)) / count);
                await new Promise((r) => {
                    let done = false;
                    const finish = () => { if (!done) { done = true; clearTimeout(tm); r(); } };
                    const tm = setTimeout(finish, 2500);
                    video.onseeked = finish;
                    video.onerror = finish;
                    try { video.currentTime = t; } catch { finish(); }
                });
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                frames.push({
                    url: canvas.toDataURL('image/jpeg', 0.82),
                    name: `${file.name} @ ${t.toFixed(1)}s`
                });
            }
            URL.revokeObjectURL(url);
            resolve(frames);
        };
    });
}

async function attachFiles(fileList) {
    if (!fileList || !fileList.length) return;
    setAttachStatus('Processing media attachments...');
    try {
        for (const file of Array.from(fileList)) {
            if (chatState.attachments.length >= MAX_ATTACHMENTS) {
                setAttachStatus(`Limit reached (${MAX_ATTACHMENTS} visual frames max).`);
                break;
            }
            if (file.type.startsWith('image/')) {
                const dataUrl = await compressImageFile(file);
                addImageAttachment(dataUrl, file.name);
            } else if (file.type.startsWith('video/')) {
                const slotsLeft = MAX_ATTACHMENTS - chatState.attachments.length;
                const frames = await extractVideoFrames(file, slotsLeft);
                frames.forEach((f) => addImageAttachment(f.url, f.name));
            } else if (typeof openUniversalFiles === 'function') {
                await openUniversalFiles([file], true);
            } else {
                showToast(`Unsupported file: ${file.name}`, 'warn');
            }
        }
        if (chatState.attachments.length || chatState.fileContexts.length) {
            setAttachStatus(`${chatState.attachments.length} vision frame(s) · ${chatState.fileContexts.length} file/archive bundle(s) queued.`);
        } else {
            setAttachStatus('');
        }
    } catch (err) {
        setAttachStatus(`Attachment error: ${err.message}`);
        showToast(err.message, 'error');
    }
}

function setupChatDragDropAndPaste() {
    const section = document.getElementById('workspace-chat');
    const overlay = document.getElementById('chat-drop-overlay');
    const input = document.getElementById('user-input');
    if (section && overlay) {
        let dragDepth = 0;
        section.addEventListener('dragenter', (e) => {
            if (!e.dataTransfer?.types?.includes('Files')) return;
            e.preventDefault();
            dragDepth++;
            overlay.classList.remove('hidden');
        });
        section.addEventListener('dragover', (e) => {
            if (!e.dataTransfer?.types?.includes('Files')) return;
            e.preventDefault();
        });
        section.addEventListener('dragleave', (e) => {
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) overlay.classList.add('hidden');
        });
        section.addEventListener('drop', (e) => {
            e.preventDefault();
            dragDepth = 0;
            overlay.classList.add('hidden');
            if (e.dataTransfer?.files?.length) attachFiles(e.dataTransfer.files);
        });
    }
    if (input) {
        input.addEventListener('paste', (e) => {
            const items = Array.from(e.clipboardData?.items || []);
            const files = items.filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
            if (files.length) {
                e.preventDefault();
                attachFiles(files);
            }
        });
    }
}

/* ---------------- RICH MARKDOWN RENDERER ---------------- */
function copyChatCodeBlock(idx) {
    const code = chatState.codeBlockStore[idx] || '';
    navigator.clipboard?.writeText(code)
        .then(() => showToast('Code copied to clipboard', 'success', 1800))
        .catch(() => showToast('Clipboard write blocked', 'warn'));
}

function sendChatCodeToArchitect(idx) {
    const code = chatState.codeBlockStore[idx] || '';
    if (!code) return;
    if (typeof switchWorkspace === 'function') switchWorkspace('code');
    if (typeof loadCodeIntoEditor === 'function') {
        loadCodeIntoEditor(code, true);
        showToast('Loaded HTML snippet into Code Architect', 'success');
    }
}

function renderInlineMarkdown(escaped) {
    // Tokenize inline code first so asterisks/tildes inside backticks aren't corrupted
    const inlineCodes = [];
    let out = escaped.replace(/`([^`]+)`/g, (_, code) => {
        const token = `@@INLINECODE_${inlineCodes.length}@@`;
        inlineCodes.push(`<code class="px-1 py-0.5 rounded bg-black/80 border border-gray-800 text-emerald-300 text-[0.92em]">${code}</code>`);
        return token;
    });
    out = out
        .replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-bold">$1</strong>')
        .replace(/~~([^~]+)~~/g, '<del class="text-gray-400">$1</del>')
        .replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, '$1<em class="italic text-gray-200">$2</em>');
    inlineCodes.forEach((html, i) => {
        out = out.replace(`@@INLINECODE_${i}@@`, html);
    });
    return out;
}

function renderMarkdown(rawText) {
    const text = String(rawText || '');
    const codePlaceholders = [];
    const withCodeTokens = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, body) => {
        const idx = chatState.codeBlockStore.length;
        const cleanBody = body.replace(/\n$/, '');
        chatState.codeBlockStore.push(cleanBody);
        const safeLang = (lang || 'code').toLowerCase();
        const isHtml = safeLang === 'html' || /<!doctype html>|<html[\s>]/i.test(cleanBody);
        const blockHtml = `
            <div class="my-2 rounded border border-gray-800 bg-[#050204] overflow-hidden">
                <div class="px-2.5 py-1 bg-black/90 border-b border-gray-800 flex items-center justify-between text-[10px] text-gray-400 select-none">
                    <span class="uppercase font-orbitron">${escapeHtml(safeLang)}</span>
                    <div class="flex items-center gap-1.5">
                        ${isHtml ? `<button onclick="sendChatCodeToArchitect(${idx})" class="px-1.5 py-0.5 rounded bg-black border theme-border theme-text hover:brightness-125 text-[9px]">RUN IN ARCHITECT</button>` : ''}
                        <button onclick="copyChatCodeBlock(${idx})" class="px-1.5 py-0.5 rounded bg-black border border-gray-700 hover:border-white text-gray-200 text-[9px]">COPY</button>
                    </div>
                </div>
                <pre class="p-2.5 overflow-x-auto text-[11px] text-emerald-300 leading-relaxed"><code>${escapeHtml(cleanBody)}</code></pre>
            </div>`;
        const token = `@@CODEBLOCK_${codePlaceholders.length}@@`;
        codePlaceholders.push(blockHtml);
        return token;
    });

    const lines = withCodeTokens.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (inOl) { out.push('</ol>'); inOl = false; }
    };

    for (const line of lines) {
        const trimmed = line.trim();
        if (/^@@CODEBLOCK_\d+@@$/.test(trimmed)) {
            closeLists();
            out.push(trimmed);
            continue;
        }
        if (/^>\s?/.test(trimmed)) {
            closeLists();
            out.push(`<blockquote>${renderInlineMarkdown(escapeHtml(trimmed.replace(/^>\s?/, '')))}</blockquote>`);
            continue;
        }
        const hMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (hMatch) {
            closeLists();
            const level = hMatch[1].length;
            const cls = level === 1 ? 'text-sm font-orbitron font-bold text-white mt-2 mb-1'
                : level === 2 ? 'text-xs font-orbitron font-bold theme-text mt-2 mb-1'
                : 'text-xs font-bold text-gray-100 mt-1.5 mb-0.5';
            out.push(`<div class="${cls}">${renderInlineMarkdown(escapeHtml(hMatch[2]))}</div>`);
            continue;
        }
        const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (ulMatch) {
            if (inOl) { out.push('</ol>'); inOl = false; }
            if (!inUl) { out.push('<ul class="list-disc pl-5 space-y-1 my-1">'); inUl = true; }
            out.push(`<li>${renderInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
            continue;
        }
        const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
        if (olMatch) {
            if (inUl) { out.push('</ul>'); inUl = false; }
            if (!inOl) { out.push('<ol class="list-decimal pl-5 space-y-1 my-1">'); inOl = true; }
            out.push(`<li>${renderInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
            continue;
        }
        closeLists();
        if (!trimmed) {
            out.push('<div class="h-1.5"></div>');
        } else {
            out.push(`<p class="leading-relaxed">${renderInlineMarkdown(escapeHtml(line))}</p>`);
        }
    }
    closeLists();

    let html = out.join('\n');
    codePlaceholders.forEach((block, i) => {
        html = html.replace(`@@CODEBLOCK_${i}@@`, block);
    });
    return html;
}

function renderChatMessages() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    const sess = getCurrentSession();
    chatState.codeBlockStore = [];

    if (!sess.messages.length) {
        const idCfg = getActiveIdentity();
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-center p-6 opacity-90 select-none">
                <div class="w-12 h-12 rounded-md border theme-border bg-black/75 flex items-center justify-center mb-3 shadow-[0_0_16px_var(--theme-glow)]">
                    <span class="font-orbitron font-black text-xl theme-text">${idCfg.initial}</span>
                </div>
                <div class="font-orbitron text-sm font-bold text-white tracking-widest">${idCfg.title} ONLINE</div>
                <p class="text-[11px] text-gray-400 max-w-md mt-1.5 leading-relaxed">
                    Transmit a directive, drop or paste images/video clips for Nemotron Vision, or switch to Code Architect, Optic Forge, and Temporal Synth above.
                </p>
            </div>`;
        return;
    }

    container.innerHTML = sess.messages.map((msg, msgIdx) => {
        const isUser = msg.role === 'user';
        const imgs = Array.isArray(msg.images) && msg.images.length
            ? `<div class="flex flex-wrap gap-2 mb-2">${msg.images.map((im, imgIdx) => `
                <img src="${im.url}" alt="${escapeHtml(im.name || 'Attachment')}"
                    onclick="openMessageImageLightbox(${msgIdx}, ${imgIdx})"
                    class="w-24 h-24 object-cover rounded border border-gray-700 hover:border-[var(--theme-primary)] cursor-zoom-in transition">
              `).join('')}</div>`
            : '';
        const reasoningBlock = msg.reasoning
            ? `<details data-role="reasoning-box" class="mb-2 bg-black/60 border border-gray-800 rounded px-2.5 py-1.5 text-[11px] text-gray-400">
                   <summary class="cursor-pointer font-orbitron text-[9px] theme-text select-none">REASONING TRACE</summary>
                   <div data-role="reasoning-body" class="mt-1.5 whitespace-pre-wrap leading-relaxed">${escapeHtml(msg.reasoning)}</div>
               </details>`
            : '';

        return `
        <div class="flex ${isUser ? 'justify-end' : 'justify-start'}" data-msg-idx="${msgIdx}">
            <div class="max-w-[92%] sm:max-w-[85%] rounded-md p-2.5 sm:p-3 border ${isUser
                ? 'bg-black/70 border-gray-700 text-gray-100'
                : 'bg-[var(--panel-elevated)] theme-border text-gray-200'}">
                <div class="flex items-center justify-between gap-3 text-[9px] font-orbitron mb-1.5 select-none">
                    <span class="${isUser ? 'text-gray-400' : 'theme-text font-bold'}">${isUser ? 'OPERATOR' : escapeHtml(msg.persona || state.identity)}</span>
                    <div class="flex items-center gap-1.5">
                        ${!isUser ? `<button onclick="exportMessageAsZip(${msgIdx})" title="Export this reply & code blocks as .ZIP" class="px-1.5 py-0.5 rounded bg-black/75 border border-gray-700 hover:border-[var(--theme-primary)] text-[8px] theme-text">EXPORT .ZIP</button>` : ''}
                        <span class="text-gray-500 font-mono">${new Date(msg.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                </div>
                ${imgs}
                ${reasoningBlock}
                <div data-role="prose" class="chat-prose space-y-1 break-words">${isUser ? `<p class="whitespace-pre-wrap leading-relaxed">${escapeHtml(msg.content)}</p>` : renderMarkdown(msg.content)}</div>
            </div>
        </div>`;
    }).join('');

    container.scrollTop = container.scrollHeight;
}

function exportMessageAsZip(msgIdx) {
    const msg = getCurrentSession()?.messages?.[msgIdx];
    if (msg?.content && typeof exportMarkdownResponseAsZip === 'function') {
        exportMarkdownResponseAsZip(msg.content, `ultron-reply-${msgIdx + 1}`);
    }
}

function updateStreamingMessageNode(msgIdx, msg) {
    const container = document.getElementById('chat-messages');
    const row = container?.querySelector(`[data-msg-idx="${msgIdx}"]`);
    if (!row) {
        renderChatMessages();
        return;
    }
    const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    const prose = row.querySelector('[data-role="prose"]');
    if (prose) {
        if (typeof msg._codeStartIdx !== 'number') {
            msg._codeStartIdx = chatState.codeBlockStore.length;
        }
        chatState.codeBlockStore.length = msg._codeStartIdx;
        prose.innerHTML = renderMarkdown(msg.content);
    }
    if (msg.reasoning) {
        let box = row.querySelector('[data-role="reasoning-box"]');
        if (!box) {
            box = document.createElement('details');
            box.dataset.role = 'reasoning-box';
            box.className = 'mb-2 bg-black/60 border border-gray-800 rounded px-2.5 py-1.5 text-[11px] text-gray-400';
            box.innerHTML = `<summary class="cursor-pointer font-orbitron text-[9px] theme-text select-none">REASONING TRACE</summary><div data-role="reasoning-body" class="mt-1.5 whitespace-pre-wrap leading-relaxed"></div>`;
            prose?.parentElement?.insertBefore(box, prose);
        }
        const body = box.querySelector('[data-role="reasoning-body"]');
        if (body) body.textContent = msg.reasoning;
    }
    if (nearBottom) {
        container.scrollTop = container.scrollHeight;
    }
}

async function submitDirective() {
    if (runningJobs.has('btn-submit')) return;
    const input = document.getElementById('user-input');
    const text = (input?.value || '').trim();
    const attached = chatState.attachments.slice();
    const fileBundles = chatState.fileContexts.slice();
    if (!text && !attached.length && !fileBundles.length) return;

    const wantsZipOutput = /\b(zip|\.zip)\b/i.test(text);
    const sess = getCurrentSession();
    if (sess.messages.length === 0 && text) {
        sess.title = text.slice(0, 42) + (text.length > 42 ? '…' : '');
        renderSessionSelect();
    }

    const bundleSummary = fileBundles.length
        ? `\n\n[Attached Files: ${fileBundles.map((b) => b.label).join(', ')}]`
        : '';
    const fullContextPayload = fileBundles.length
        ? `${text || 'Analyze the attached files/archive.'}\n\n=== ATTACHED FILES ===\n${fileBundles.map((b) => b.text).join('\n\n')}`
        : (text || 'Analyze the attached visual frame(s).');

    const userMsg = {
        role: 'user',
        content: (text || 'Analyze the attached media/files.') + bundleSummary,
        apiContent: fullContextPayload,
        images: attached,
        ts: Date.now()
    };
    sess.messages.push(userMsg);

    if (input) {
        input.value = '';
        autoResizeChatInput(input);
    }
    chatState.attachments = [];
    chatState.fileContexts = [];
    renderAttachTray();
    setAttachStatus('');

    const assistantMsg = {
        role: 'assistant',
        persona: state.identity,
        content: '_Linking with neural core..._',
        reasoning: '',
        ts: Date.now()
    };
    sess.messages.push(assistantMsg);
    renderChatMessages();

    setButtonBusy('btn-submit', true, 'LINKING');
    if (typeof pulseCore === 'function') pulseCore();

    try {
        const apiMessages = sess.messages.slice(0, -1).slice(-14).map((m) => {
            const payloadText = m.apiContent || m.content;
            if (m.role === 'user' && Array.isArray(m.images) && m.images.length) {
                return {
                    role: 'user',
                    content: [
                        { type: 'text', text: payloadText },
                        ...m.images.map((im) => ({ type: 'image_url', image_url: { url: im.url } }))
                    ]
                };
            }
            return { role: m.role, content: payloadText };
        });

        const assistantIdx = sess.messages.length - 1;
        const identityCfg = getActiveIdentity();
        const zipDirective = wantsZipOutput
            ? '\n\nIMPORTANT: The user requested a .zip deliverable. Format EVERY file using fenced code blocks labeled with its relative path like ```html:index.html or ```js:app.js so the workspace can automatically package them into a downloadable .zip archive.'
            : '';
        const res = await callAI({
            messages: apiMessages,
            systemPrompt: identityCfg.systemPrompt + zipDirective,
            thinking: chatState.thinkingEnabled,
            requireVision: attached.length > 0,
            onToken: (partialText, partialReason) => {
                assistantMsg.content = partialText || '_Thinking..._';
                assistantMsg.reasoning = partialReason || '';
                if (chatState.streamRafId === null) {
                    chatState.streamRafId = requestAnimationFrame(() => {
                        chatState.streamRafId = null;
                        updateStreamingMessageNode(assistantIdx, assistantMsg);
                    });
                }
            }
        });

        if (chatState.streamRafId !== null) {
            cancelAnimationFrame(chatState.streamRafId);
            chatState.streamRafId = null;
        }
        delete assistantMsg._codeStartIdx;
        assistantMsg.content = res.text || 'Transmission received with empty payload.';
        assistantMsg.reasoning = res.reasoning || '';
        saveChatSessions();
        renderChatMessages();

        if (wantsZipOutput && typeof exportMarkdownResponseAsZip === 'function') {
            await exportMarkdownResponseAsZip(assistantMsg.content, 'ultron-output');
        }

        if (typeof speakText === 'function' && state.voiceEnabled) {
            speakText(assistantMsg.content);
        }
    } catch (err) {
        assistantMsg.content = `**Transmission Error:** ${err.message}\n\n> Tip: Click **APIs** in the top header to configure an OpenRouter, Gemini, or Groq key.`;
        saveChatSessions();
        renderChatMessages();
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-submit', false);
    }
}
