/* =====================================================================
   MODE 5: UNIVERSAL FILE & ARCHIVE STUDIO + AUTO .ZIP OUTPUT ENGINE
   Supports: ZIP, RAR (v4/v5), 7Z, TAR, GZ, BZ2, PDF, DOCX, XLSX, CSV,
   JSON, CODE, MARKDOWN, IMAGES, AUDIO & VIDEO
   ===================================================================== */
const fileStudioState = {
    entries: [],          // { path, name, ext, size, kind, text, blob, dataUrl }
    selectedIdx: -1,
    archiveName: 'ultron-workspace',
    libarchiveReady: false,
    activeMediaUrl: null
};

const TEXT_EXTS = new Set([
    'txt','md','json','js','mjs','cjs','ts','tsx','jsx','html','htm','css','scss','less',
    'py','java','c','cpp','cc','h','hpp','cs','go','rs','php','rb','sh','bash','bat','ps1',
    'sql','xml','yaml','yml','toml','ini','env','csv','tsv','svg','log','cfg','gradle','kt',
    'swift','lua','r','dart','vue','svelte','gitignore','webmanifest','dockerfile'
]);

const ARCHIVE_EXTS = new Set(['zip','rar','7z','tar','gz','tgz','bz2','xz']);
const IMAGE_EXTS = new Set(['png','jpg','jpeg','gif','webp','bmp','ico','avif']);
const AUDIO_EXTS = new Set(['mp3','wav','ogg','m4a','flac','aac']);
const VIDEO_EXTS = new Set(['mp4','webm','mov','mkv','ogv']);

function getExt(name = '') {
    const clean = String(name).split('/').pop() || '';
    const idx = clean.lastIndexOf('.');
    return idx >= 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

function classifyFileKind(name, mime = '') {
    const ext = getExt(name);
    if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) return 'image';
    if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) return 'video';
    if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) return 'audio';
    if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
    if (ext === 'docx') return 'docx';
    if (['xlsx','xls','ods'].includes(ext)) return 'xlsx';
    if (ARCHIVE_EXTS.has(ext)) return 'archive';
    if (TEXT_EXTS.has(ext) || mime.startsWith('text/') || mime.includes('json') || mime.includes('javascript') || mime.includes('xml')) return 'text';
    return 'binary';
}

function initFileStudio() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    setupFileStudioDragDrop();
    renderFileStudio();
}

function setupFileStudioDragDrop() {
    const sec = document.getElementById('workspace-files');
    const overlay = document.getElementById('files-drop-overlay');
    if (!sec || !overlay) return;
    let dragDepth = 0;
    sec.addEventListener('dragenter', (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        dragDepth++;
        overlay.classList.remove('hidden');
    });
    sec.addEventListener('dragover', (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
    });
    sec.addEventListener('dragleave', () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) overlay.classList.add('hidden');
    });
    sec.addEventListener('drop', (e) => {
        e.preventDefault();
        dragDepth = 0;
        overlay.classList.add('hidden');
        if (e.dataTransfer?.files?.length) openUniversalFiles(e.dataTransfer.files, false);
    });
}

/* ---------------- UNIVERSAL EXTRACTORS ---------------- */
async function extractZipFile(file) {
    if (typeof window.JSZip !== 'function') {
        throw new Error('JSZip CDN failed to load. Check internet connection.');
    }
    const zip = await window.JSZip.loadAsync(file);
    const out = [];
    const paths = Object.keys(zip.files).sort();
    for (const rawPath of paths) {
        const entry = zip.files[rawPath];
        if (entry.dir) continue;
        const normPath = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
        if (!normPath || normPath.startsWith('__MACOSX/')) continue;
        const blob = await entry.async('blob');
        out.push(await hydrateStudioEntry(normPath, blob));
    }
    return out;
}

async function extractRarOrArchiveFile(file) {
    // Lazy-loads libarchive.js WebAssembly (supports RAR v4/v5, 7z, TAR, GZ, BZ2, XZ)
    const mod = await import('https://cdn.jsdelivr.net/npm/libarchive.js@2.0.2/dist/libarchive.js');
    const Archive = mod.Archive;
    if (!fileStudioState.libarchiveReady) {
        Archive.init({
            workerUrl: 'https://cdn.jsdelivr.net/npm/libarchive.js@2.0.2/dist/worker-bundle.js'
        });
        fileStudioState.libarchiveReady = true;
    }
    const archive = await Archive.open(file);
    const out = [];
    const extracted = await archive.extractFiles();
    async function walkTree(node, prefix = '') {
        if (!node || typeof node !== 'object') return;
        for (const [key, val] of Object.entries(node)) {
            const path = prefix ? `${prefix}/${key}` : key;
            if (val instanceof File || val instanceof Blob) {
                const normPath = path.replace(/\\/g, '/').replace(/^\/+/, '');
                if (!normPath.startsWith('__MACOSX/')) {
                    out.push(await hydrateStudioEntry(normPath, val));
                }
            } else if (val && typeof val === 'object') {
                await walkTree(val, path);
            }
        }
    }
    await walkTree(extracted);
    return out;
}

async function extractPdfText(blob) {
    if (!window.pdfjsLib) return '[PDF binary loaded — PDF.js CDN unavailable for text extraction]';
    const buf = await blob.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    const pages = [];
    const maxPages = Math.min(pdf.numPages, 40);
    for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        pages.push(`--- PAGE ${i} ---\n` + tc.items.map((it) => it.str).join(' '));
    }
    if (pdf.numPages > maxPages) pages.push(`\n... [${pdf.numPages - maxPages} additional pages truncated]`);
    return pages.join('\n\n');
}

async function extractDocxText(blob) {
    if (!window.mammoth) return '[DOCX loaded — Mammoth.js CDN unavailable]';
    const buf = await blob.arrayBuffer();
    const res = await window.mammoth.extractRawText({ arrayBuffer: buf });
    return res.value || '';
}

async function extractXlsxText(blob) {
    if (!window.XLSX) return '[Spreadsheet loaded — SheetJS CDN unavailable]';
    const buf = await blob.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: 'array' });
    return wb.SheetNames.map((name) => {
        const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[name]);
        return `### SHEET: ${name}\n${csv}`;
    }).join('\n\n');
}

async function hydrateStudioEntry(path, blob) {
    const cleanPath = String(path || 'untitled').replace(/\\/g, '/');
    const name = cleanPath.split('/').pop() || cleanPath;
    const ext = getExt(name);
    const kind = classifyFileKind(name, blob.type || '');
    const entry = {
        path: cleanPath,
        name,
        ext,
        size: blob.size || 0,
        kind,
        blob,
        text: '',
        dataUrl: ''
    };

    try {
        if (kind === 'text' && blob.size <= 2 * 1024 * 1024) {
            entry.text = await blob.text();
        } else if (kind === 'pdf') {
            entry.text = await extractPdfText(blob);
        } else if (kind === 'docx') {
            entry.text = await extractDocxText(blob);
        } else if (kind === 'xlsx') {
            entry.text = await extractXlsxText(blob);
        } else if (kind === 'image' && blob.size <= 10 * 1024 * 1024) {
            entry.dataUrl = await new Promise((resolve) => {
                const r = new FileReader();
                r.onload = () => resolve(String(r.result || ''));
                r.onerror = () => resolve('');
                r.readAsDataURL(blob);
            });
        }
    } catch (err) {
        entry.text = `[Parse warning: ${err.message}]`;
    }
    return entry;
}

/* ---------------- UNIVERSAL FILE INGESTION ---------------- */
async function openUniversalFiles(fileList, sendSummaryToChat = false) {
    if (!fileList || !fileList.length) return [];
    const added = [];
    const statusEl = document.getElementById('studio-status');
    if (statusEl) statusEl.textContent = `Inspecting ${fileList.length} file(s)...`;
    showToast(`Inspecting ${fileList.length} file(s)...`, 'info', 2000);

    for (const file of Array.from(fileList)) {
        const ext = getExt(file.name);
        try {
            if (ext === 'zip') {
                fileStudioState.archiveName = file.name.replace(/\.zip$/i, '');
                const items = await extractZipFile(file);
                added.push(...items);
                if (typeof logDiagnostic === 'function') logDiagnostic(`ZIP extracted: ${file.name} (${items.length} files)`, 'success');
            } else if (['rar','7z','tar','gz','tgz','bz2','xz'].includes(ext)) {
                fileStudioState.archiveName = file.name.replace(/\.[^.]+$/, '');
                const items = await extractRarOrArchiveFile(file);
                added.push(...items);
                if (typeof logDiagnostic === 'function') logDiagnostic(`${ext.toUpperCase()} extracted via WASM: ${file.name} (${items.length} files)`, 'success');
            } else {
                const item = await hydrateStudioEntry(file.name, file);
                added.push(item);
                if (typeof logDiagnostic === 'function') logDiagnostic(`File mounted: ${file.name} (${formatBytes(file.size)})`, 'info');
            }
        } catch (err) {
            showToast(`Failed to open ${file.name}: ${err.message}`, 'error', 4800);
            if (typeof logDiagnostic === 'function') logDiagnostic(`Archive/File error (${file.name}): ${err.message}`, 'error');
        }
    }

    if (added.length) {
        fileStudioState.entries.push(...added);
        if (fileStudioState.selectedIdx < 0) fileStudioState.selectedIdx = 0;
        renderFileStudio();
        if (statusEl) statusEl.textContent = `Mounted ${added.length} item(s). Ready to inspect, edit, sandbox-run, or export as .ZIP.`;
        showToast(`Loaded ${added.length} item(s) into File Studio`, 'success', 2600);
        if (sendSummaryToChat && typeof queueFileContextInChat === 'function') {
            queueFileContextInChat(added);
        }
    }
    return added;
}

function createNewStudioFile() {
    const raw = window.prompt('New file path (e.g. src/app.js or index.html):', 'notes.txt');
    if (!raw || !raw.trim()) return;
    const cleanPath = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    const blob = new Blob([''], { type: 'text/plain;charset=utf-8' });
    const entry = {
        path: cleanPath,
        name: cleanPath.split('/').pop() || cleanPath,
        ext: getExt(cleanPath),
        size: 0,
        kind: 'text',
        blob,
        text: '',
        dataUrl: ''
    };
    fileStudioState.entries.push(entry);
    fileStudioState.selectedIdx = fileStudioState.entries.length - 1;
    renderFileStudio();
    showToast(`Created ${cleanPath}`, 'success', 1800);
}

/* ---------------- FILE STUDIO RENDERER & ACTIONS ---------------- */
function renderFileStudio() {
    const listEl = document.getElementById('studio-file-list');
    const countEl = document.getElementById('studio-file-count');
    const filterVal = (document.getElementById('studio-search')?.value || '').trim().toLowerCase();
    if (countEl) countEl.textContent = `${fileStudioState.entries.length} FILE${fileStudioState.entries.length === 1 ? '' : 'S'}`;
    if (!listEl) return;

    if (!fileStudioState.entries.length) {
        listEl.innerHTML = `<div class="p-5 text-[11px] text-gray-500 text-center leading-relaxed">Drop or click <b class="text-white">OPEN FILES / ZIP / RAR</b> to inspect archives, PDFs, DOCX, Excel sheets, code, images, audio, and video.</div>`;
        renderStudioPreview();
        return;
    }

    const rows = fileStudioState.entries
        .map((entry, idx) => ({ entry, idx }))
        .filter(({ entry }) => !filterVal || entry.path.toLowerCase().includes(filterVal) || entry.kind.includes(filterVal));

    if (!rows.length) {
        listEl.innerHTML = `<div class="p-4 text-[11px] text-gray-500 text-center">No files match "${escapeHtml(filterVal)}".</div>`;
        return;
    }

    listEl.innerHTML = rows.map(({ entry, idx }) => {
        const active = idx === fileStudioState.selectedIdx;
        return `
        <div onclick="selectStudioFile(${idx})" class="px-2.5 py-2 border-b border-gray-900 cursor-pointer flex items-center justify-between gap-2 transition ${active ? 'bg-[var(--theme-soft)] border-l-2 theme-border text-white' : 'hover:bg-black/60 text-gray-300'}">
            <div class="min-w-0">
                <div class="text-[11px] font-mono truncate" title="${escapeHtml(entry.path)}">${escapeHtml(entry.path)}</div>
                <div class="text-[9px] text-gray-500 uppercase">${escapeHtml(entry.kind)} · ${formatBytes(entry.size)}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
                <button onclick="event.stopPropagation(); downloadStudioEntry(${idx})" title="Download file" class="px-1.5 py-0.5 text-[9px] bg-black border border-gray-800 hover:border-white rounded">GET</button>
                <button onclick="event.stopPropagation(); removeStudioEntry(${idx})" title="Remove file" class="px-1.5 py-0.5 text-[9px] bg-black border border-gray-800 hover:border-red-500 text-red-300 rounded">×</button>
            </div>
        </div>`;
    }).join('');

    renderStudioPreview();
}

function selectStudioFile(idx) {
    fileStudioState.selectedIdx = idx;
    renderFileStudio();
}

function renderStudioPreview() {
    const titleEl = document.getElementById('studio-preview-title');
    const bodyEl = document.getElementById('studio-preview-body');
    if (!bodyEl) return;

    if (fileStudioState.activeMediaUrl) {
        URL.revokeObjectURL(fileStudioState.activeMediaUrl);
        fileStudioState.activeMediaUrl = null;
    }

    const entry = fileStudioState.entries[fileStudioState.selectedIdx];
    if (!entry) {
        if (titleEl) titleEl.textContent = 'NO FILE SELECTED';
        bodyEl.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-gray-500 p-6 text-center">Select a file from the explorer to inspect, edit, sandbox-run, send to Neural Chat, or repackage as .ZIP.</div>`;
        return;
    }
    if (titleEl) titleEl.textContent = `${entry.path} · ${formatBytes(entry.size)}`;

    if (entry.kind === 'image' && entry.dataUrl) {
        bodyEl.innerHTML = `<div class="p-4 flex flex-col items-center justify-center h-full gap-3">
            <img src="${entry.dataUrl}" alt="${escapeHtml(entry.name)}" class="max-w-full max-h-[58dvh] rounded border border-gray-800">
            <button onclick="sendSelectedStudioImageToOptic()" class="px-3 py-1.5 bg-black border theme-border theme-text font-orbitron text-[10px] rounded hover:bg-gray-900">EDIT IN OPTIC FORGE →</button>
        </div>`;
    } else if (entry.kind === 'audio' || entry.kind === 'video') {
        const url = URL.createObjectURL(entry.blob);
        fileStudioState.activeMediaUrl = url;
        const tag = entry.kind === 'video'
            ? `<video src="${url}" controls class="max-w-full max-h-[60dvh] rounded border border-gray-800"></video>`
            : `<audio src="${url}" controls class="w-full max-w-md"></audio>`;
        bodyEl.innerHTML = `<div class="p-6 flex items-center justify-center h-full">${tag}</div>`;
    } else if (['text','pdf','docx','xlsx'].includes(entry.kind)) {
        bodyEl.innerHTML = `<textarea id="studio-text-editor" spellcheck="false" oninput="updateStudioEntryText(this.value)" class="w-full h-full min-h-[300px] p-3 bg-transparent text-emerald-300 font-mono text-xs focus:outline-none resize-none leading-relaxed select-text">${escapeHtml(entry.text || '')}</textarea>`;
    } else {
        bodyEl.innerHTML = `<div class="p-6 text-xs text-gray-400 font-mono leading-relaxed">Binary file: <b class="text-white">${escapeHtml(entry.name)}</b> (${formatBytes(entry.size)}).<br><br>Click <b>GET</b> to download individually or <b>EXPORT .ZIP</b> to repackage the entire workspace.</div>`;
    }
}

function sendSelectedStudioImageToOptic() {
    const entry = fileStudioState.entries[fileStudioState.selectedIdx];
    if (!entry || !entry.dataUrl) return;
    if (typeof switchWorkspace === 'function') switchWorkspace('photo');
    if (typeof loadPhotoFromDataUrl === 'function') loadPhotoFromDataUrl(entry.dataUrl, entry.name);
}

function updateStudioEntryText(val) {
    const entry = fileStudioState.entries[fileStudioState.selectedIdx];
    if (!entry) return;
    entry.text = val;
    entry.blob = new Blob([val], { type: 'text/plain;charset=utf-8' });
    entry.size = entry.blob.size;
}

function downloadStudioEntry(idx) {
    const entry = fileStudioState.entries[idx];
    if (entry?.blob) downloadBlob(entry.blob, entry.name);
}

function removeStudioEntry(idx) {
    fileStudioState.entries.splice(idx, 1);
    if (fileStudioState.selectedIdx >= fileStudioState.entries.length) {
        fileStudioState.selectedIdx = fileStudioState.entries.length - 1;
    }
    renderFileStudio();
}

function clearStudioFiles() {
    fileStudioState.entries = [];
    fileStudioState.selectedIdx = -1;
    renderFileStudio();
    showToast('File Studio cleared', 'info', 1800);
}

function sendSelectedStudioFileToArchitect() {
    const entry = fileStudioState.entries[fileStudioState.selectedIdx];
    if (!entry || !entry.text) {
        showToast('Select a text, HTML, or code file first.', 'warn');
        return;
    }
    if (typeof switchWorkspace === 'function') switchWorkspace('code');
    if (typeof loadCodeIntoEditor === 'function') loadCodeIntoEditor(entry.text, true);
    showToast(`Opened ${entry.name} in Code Architect Sandbox`, 'success');
}

function sendAllStudioFilesToChat() {
    if (!fileStudioState.entries.length) {
        showToast('Open a ZIP, RAR, PDF, or file first.', 'warn');
        return;
    }
    if (typeof queueFileContextInChat === 'function') {
        queueFileContextInChat(fileStudioState.entries);
    }
    if (typeof switchWorkspace === 'function') switchWorkspace('chat');
}

async function exportStudioAsZip() {
    if (!fileStudioState.entries.length) {
        showToast('No files in studio to zip.', 'warn');
        return;
    }
    if (typeof window.JSZip !== 'function') {
        showToast('JSZip library not loaded.', 'error');
        return;
    }
    const zip = new window.JSZip();
    for (const entry of fileStudioState.entries) {
        const cleanPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
        if (entry.kind === 'text' && typeof entry.text === 'string') {
            zip.file(cleanPath, entry.text);
        } else if (entry.blob) {
            zip.file(cleanPath, entry.blob);
        }
    }
    const outBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const name = `${fileStudioState.archiveName || 'ultron-export'}-${Date.now()}.zip`;
    downloadBlob(outBlob, name);
    if (typeof vaultSaveBlob === 'function') {
        await vaultSaveBlob(name, outBlob, 'zip').catch(() => {});
    }
    showToast(`Exported ${name} (${formatBytes(outBlob.size)})`, 'success');
}

/* ---------------- AUTOMATIC AI RESPONSE -> .ZIP BUILDER ---------------- */
function extractFilesFromMarkdown(markdownText) {
    const files = [];
    const text = String(markdownText || '');
    const regex = /```([a-zA-Z0-9_+-]*)(?:[:\s]+(?:file(?:name)?=)?["']?([^\s"'`\r\n]+)["']?)?\r?\n([\s\S]*?)```/g;
    let match;
    let idx = 1;
    const extMap = {
        html: 'html', css: 'css', js: 'js', javascript: 'js', ts: 'ts', tsx: 'tsx', jsx: 'jsx',
        py: 'py', python: 'py', json: 'json', md: 'md', sh: 'sh', bash: 'sh', cpp: 'cpp',
        c: 'c', java: 'java', sql: 'sql', xml: 'xml', yaml: 'yml', yml: 'yml', toml: 'toml', svg: 'svg'
    };

    while ((match = regex.exec(text)) !== null) {
        const lang = (match[1] || 'txt').toLowerCase();
        let path = (match[2] || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
        const content = match[3].replace(/\n$/, '');
        if (!path || path.includes('..')) {
            const firstLine = content.split('\n')[0] || '';
            const hint = firstLine.match(/(?:\/\/|#|<!--|\/\*)\s*(?:file(?:name)?:\s*)?([a-zA-Z0-9._\/-]+\.[a-zA-Z0-9]{1,8})/i);
            if (hint && !hint[1].includes('..')) {
                path = hint[1].replace(/^\/+/, '');
            } else {
                const ext = extMap[lang] || 'txt';
                path = (ext === 'html' && !files.some((f) => f.path === 'index.html'))
                    ? 'index.html'
                    : `file-${idx}.${ext}`;
            }
        }
        files.push({ path, content });
        idx++;
    }
    return files;
}

async function exportMarkdownResponseAsZip(rawMarkdown, baseName = 'ultron-ai-output') {
    if (typeof window.JSZip !== 'function') {
        showToast('JSZip library not loaded.', 'error');
        return;
    }
    const zip = new window.JSZip();
    const extracted = extractFilesFromMarkdown(rawMarkdown);
    if (extracted.length) {
        extracted.forEach((f) => zip.file(f.path, f.content));
        zip.file('RESPONSE.md', rawMarkdown);
    } else {
        zip.file('output.md', rawMarkdown);
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const filename = `${baseName}-${Date.now()}.zip`;
    downloadBlob(blob, filename);
    if (typeof vaultSaveBlob === 'function') {
        await vaultSaveBlob(filename, blob, 'zip').catch(() => {});
    }
    if (typeof logDiagnostic === 'function') {
        logDiagnostic(`Auto-ZIP built: ${filename} (${extracted.length || 1} file(s), ${formatBytes(blob.size)})`, 'success');
    }
    showToast(`Downloaded ${filename} (${extracted.length || 1} file(s))`, 'success', 3200);
}
