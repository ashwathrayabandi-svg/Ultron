/* =====================================================================
   MODE 2: CODE ARCHITECT — LIVE SANDBOX, UNDO/REDO & FIXED TEMPLATES
   ===================================================================== */
const codeState = {
    undoStack: [],
    redoStack: [],
    screenshotDataUrl: '',
    screenshotName: '',
    viewMode: 'split',
    deviceMode: 'full',
    lastError: ''
};

const CODE_TEMPLATES = {
    synth: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cyberpunk Audio Synth Pad</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#050208;color:#f3f4f6;font-family:monospace;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;gap:16px}
  h1{letter-spacing:4px;color:#ff1e27;text-shadow:0 0 12px rgba(255,30,39,.55);font-size:1.25rem}
  canvas{width:100%;max-width:560px;height:90px;background:#0b0410;border:1px solid #ff1e2755;border-radius:8px}
  .controls{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;font-size:12px;color:#cbd5e1}
  .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%;max-width:560px}
  .pad{padding:18px 4px;border-radius:8px;border:1px solid #ff1e2788;background:linear-gradient(145deg,#180710,#09030a);color:#fff;font-weight:700;cursor:pointer;transition:.12s;user-select:none}
  .pad:active,.pad.hit{transform:scale(.95);background:#ff1e27;color:#050208;box-shadow:0 0 22px #ff1e27}
</style>
</head>
<body>
  <h1>CYBERPUNK SYNTH PAD</h1>
  <canvas id="scope" width="560" height="90"></canvas>
  <div class="controls">
    <label>WAVE <select id="wave"><option value="sawtooth">Sawtooth</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="sine">Sine</option></select></label>
    <label>FILTER <input id="cutoff" type="range" min="250" max="4200" value="1800"></label>
    <label>GAIN <input id="gain" type="range" min="5" max="60" value="28"></label>
  </div>
  <div class="grid" id="pads"></div>
<script>
const NOTES = [
  ['C3',130.81,'A'],['D#3',155.56,'S'],['F3',174.61,'D'],['G3',196.00,'F'],
  ['A#3',233.08,'J'],['C4',261.63,'K'],['D#4',311.13,'L'],['G4',392.00,';']
];
let ctx = null, analyser = null;
async function ensureAudio(){
  if(!ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.connect(ctx.destination);
    drawScope();
  }
  if(ctx.state === 'suspended') await ctx.resume();
}
async function playNote(freq, el){
  await ensureAudio();
  el.classList.add('hit');
  setTimeout(()=>el.classList.remove('hit'), 160);
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const flt = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  osc.type = document.getElementById('wave').value;
  osc.frequency.setValueAtTime(freq, now);
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(Number(document.getElementById('cutoff').value), now);
  const g = Number(document.getElementById('gain').value) / 100;
  amp.gain.setValueAtTime(0.001, now);
  amp.gain.exponentialRampToValueAtTime(g, now + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
  osc.connect(flt); flt.connect(amp); amp.connect(analyser);
  osc.start(now); osc.stop(now + 0.58);
}
const padWrap = document.getElementById('pads');
const keyMap = {};
NOTES.forEach(([name, freq, key])=>{
  const b = document.createElement('button');
  b.className = 'pad';
  b.innerHTML = name + '<br><small style="opacity:.65">['+key+']</small>';
  b.addEventListener('pointerdown', ()=>playNote(freq, b));
  padWrap.appendChild(b);
  keyMap[key.toLowerCase()] = ()=>playNote(freq, b);
});
window.addEventListener('keydown', (e)=>{ const fn = keyMap[e.key.toLowerCase()]; if(fn && !e.repeat) fn(); });
function drawScope(){
  const c = document.getElementById('scope'), g = c.getContext('2d');
  const buf = new Uint8Array(analyser.frequencyBinCount);
  (function loop(){
    requestAnimationFrame(loop);
    analyser.getByteTimeDomainData(buf);
    g.fillStyle = '#0b0410'; g.fillRect(0,0,c.width,c.height);
    g.strokeStyle = '#ff1e27'; g.lineWidth = 2; g.beginPath();
    buf.forEach((v,i)=>{
      const x = (i/(buf.length-1))*c.width, y = (v/255)*c.height;
      i===0 ? g.moveTo(x,y) : g.lineTo(x,y);
    });
    g.stroke();
  })();
}
</script>
</body>
</html>`,

    game: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<title>Neon Asteroid Dodger</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#050208;color:#fff;font-family:monospace;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;gap:10px}
  .hud{width:100%;max-width:600px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
  canvas{width:100%;max-width:600px;aspect-ratio:16/10;background:#08030e;border:1px solid #ff1e2788;border-radius:8px;touch-action:none;cursor:crosshair}
  button{background:#ff1e27;color:#050208;border:0;padding:6px 14px;border-radius:5px;font-weight:800;cursor:pointer}
</style>
</head>
<body>
  <div class="hud">
    <span>SCORE: <b id="score">0</b> · BEST: <b id="best">0</b></span>
    <button id="restart">RESTART</button>
  </div>
  <canvas id="c" width="600" height="375"></canvas>
  <small style="opacity:.7">Drag with touch/mouse or use Arrow / A-D keys to dodge incoming meteors.</small>
<script>
const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
let ship = { x: 300, y: 325, r: 14 }, rocks = [], sparks = [], keys = {};
let score = 0, best = 0, alive = true, spawnT = 0;

function reset(){
  ship = { x: 300, y: 325, r: 14 }; rocks = []; sparks = [];
  score = 0; alive = true; spawnT = 0;
}
document.getElementById('restart').onclick = reset;

function mapPointer(e){
  const rect = canvas.getBoundingClientRect();
  const sx = canvas.width / rect.width;
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  ship.x = Math.max(20, Math.min(canvas.width - 20, (clientX - rect.left) * sx));
}
canvas.addEventListener('pointermove', (e)=>{ if(e.buttons || e.pointerType==='touch') mapPointer(e); });
canvas.addEventListener('pointerdown', mapPointer);
canvas.addEventListener('touchmove', (e)=>{ e.preventDefault(); mapPointer(e); }, { passive: false });
window.addEventListener('keydown', (e)=>{ keys[e.key.toLowerCase()] = true; if(e.key===' ' && !alive) reset(); });
window.addEventListener('keyup', (e)=>{ keys[e.key.toLowerCase()] = false; });

function loop(){
  requestAnimationFrame(loop);
  ctx.fillStyle = 'rgba(8,3,14,0.35)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if(alive){
    if(keys['arrowleft'] || keys['a']) ship.x = Math.max(20, ship.x - 5.5);
    if(keys['arrowright'] || keys['d']) ship.x = Math.min(canvas.width - 20, ship.x + 5.5);
    score++;
    if(score > best) best = score;
    document.getElementById('score').textContent = score;
    document.getElementById('best').textContent = best;

    if(++spawnT >= Math.max(12, 34 - Math.floor(score / 180))){
      spawnT = 0;
      rocks.push({ x: 20 + Math.random()*(canvas.width-40), y: -20, r: 10 + Math.random()*16, vy: 2.5 + Math.random()*3.2 + score/900 });
    }
    for(let i=rocks.length-1; i>=0; i--){
      const rk = rocks[i]; rk.y += rk.vy;
      ctx.strokeStyle = '#ff6b70'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rk.x, rk.y, rk.r, 0, Math.PI*2); ctx.stroke();
      if(Math.hypot(rk.x - ship.x, rk.y - ship.y) < rk.r + ship.r - 3){
        alive = false;
        for(let k=0;k<28;k++) sparks.push({x:ship.x,y:ship.y,vx:(Math.random()-.5)*8,vy:(Math.random()-.5)*8,life:30});
      }
      if(rk.y > canvas.height + 30) rocks.splice(i, 1);
    }
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y - 16); ctx.lineTo(ship.x - 13, ship.y + 12); ctx.lineTo(ship.x + 13, ship.y + 12);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#ff1e27'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
    ctx.fillText('HULL BREACHED — PRESS RESTART', canvas.width/2, canvas.height/2);
  }
  for(let i=sparks.length-1;i>=0;i--){
    const p=sparks[i]; p.x+=p.vx; p.y+=p.vy; p.life--;
    ctx.fillStyle='#ffb300'; ctx.fillRect(p.x,p.y,3,3);
    if(p.life<=0) sparks.splice(i,1);
  }
}
loop();
</script>
</body>
</html>`,

    dashboard: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Orbital Telemetry Dashboard</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#050208;color:#e5e7eb;font-family:monospace;padding:18px}
  .top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ff1e2755;padding-bottom:10px;margin-bottom:14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
  .card{background:#0f060c;border:1px solid #ff1e2744;border-radius:8px;padding:12px}
  .val{font-size:1.35rem;font-weight:800;color:#ff1e27;margin-top:4px}
  canvas{width:100%;height:210px;background:#09030a;border:1px solid #374151;border-radius:8px}
</style>
</head>
<body>
  <div class="top"><b style="color:#ff1e27;letter-spacing:2px">ORBITAL TELEMETRY // LEO-09</b><span id="clk">--:--:--</span></div>
  <div class="grid">
    <div class="card"><div>ALTITUDE</div><div class="val" id="alt">418.4 km</div></div>
    <div class="card"><div>VELOCITY</div><div class="val" id="vel">7.66 km/s</div></div>
    <div class="card"><div>REACTOR TEMP</div><div class="val" id="tmp">312 K</div></div>
    <div class="card"><div>LINK QUALITY</div><div class="val" style="color:#10b981">99.4%</div></div>
  </div>
  <canvas id="orb" width="700" height="210"></canvas>
<script>
const c = document.getElementById('orb'), g = c.getContext('2d');
let a = 0;
setInterval(()=>{
  document.getElementById('clk').textContent = new Date().toLocaleTimeString();
  document.getElementById('alt').textContent = (418 + Math.sin(a)*1.6).toFixed(2) + ' km';
  document.getElementById('tmp').textContent = Math.round(310 + Math.cos(a*2)*4) + ' K';
}, 500);
(function draw(){
  requestAnimationFrame(draw);
  a += 0.015;
  g.fillStyle = '#09030a'; g.fillRect(0,0,c.width,c.height);
  const cx = c.width/2, cy = c.height/2;
  g.strokeStyle = 'rgba(255,30,39,0.28)'; g.lineWidth = 1.5;
  g.beginPath(); g.ellipse(cx, cy, 240, 72, 0, 0, Math.PI*2); g.stroke();
  g.fillStyle = '#1f2937'; g.beginPath(); g.arc(cx, cy, 28, 0, Math.PI*2); g.fill();
  const sx = cx + Math.cos(a)*240, sy = cy + Math.sin(a)*72;
  g.fillStyle = '#ff1e27'; g.beginPath(); g.arc(sx, sy, 6, 0, Math.PI*2); g.fill();
})();
</script>
</body>
</html>`
};

function initCodeArchitect() {
    window.addEventListener('message', (event) => {
        const d = event.data;
        if (!d) return;
        if (d.__ultronPreviewError) {
            showPreviewError(d.__ultronPreviewError);
        }
        if (d.__ultronSandbox) {
            if (d.type === 'runtime_error') {
                showPreviewError(d.message);
            } else if (typeof logDiagnostic === 'function') {
                logDiagnostic(`[SANDBOX ${String(d.type || 'log').toUpperCase()}] ${d.message}`,
                    d.type === 'error' ? 'error' : d.type === 'warn' ? 'warn' : 'info');
            }
        }
    });
    loadCodeTemplate('dashboard', true);
}

function setCodeStatus(msg) {
    const el = document.getElementById('code-status');
    if (el) el.textContent = msg;
}

function showPreviewError(msg) {
    codeState.lastError = String(msg || '');
    const box = document.getElementById('preview-error');
    const txt = document.getElementById('preview-error-text');
    if (txt) txt.textContent = codeState.lastError;
    if (box) box.classList.toggle('hidden', !codeState.lastError);
}

function setCodeViewMode(mode) {
    const valid = ['split', 'code', 'preview'].includes(mode) ? mode : 'split';
    codeState.viewMode = valid;
    const split = document.getElementById('code-split');
    if (split) split.dataset.view = valid;
    ['split', 'code', 'preview'].forEach((m) => {
        const btn = document.getElementById(`view-btn-${m}`);
        if (btn) btn.classList.toggle('active', m === valid);
    });
}

function setPreviewDevice(device) {
    const valid = ['full', 'tablet', 'mobile'].includes(device) ? device : 'full';
    codeState.deviceMode = valid;
    const stage = document.getElementById('code-preview-stage');
    if (stage) stage.dataset.device = valid;
    ['full', 'tablet', 'mobile'].forEach((d) => {
        const btn = document.getElementById(`device-btn-${d}`);
        if (btn) btn.classList.toggle('active', d === valid);
    });
}

function updateCodeStats() {
    const editor = document.getElementById('code-editor');
    const linesEl = document.getElementById('code-line-count');
    const bytesEl = document.getElementById('code-byte-count');
    if (!editor) return;
    const val = editor.value;
    const lineCount = val ? val.split('\n').length : 0;
    const byteCount = new Blob([val]).size;
    if (linesEl) linesEl.textContent = `${lineCount} LINE${lineCount === 1 ? '' : 'S'}`;
    if (bytesEl) bytesEl.textContent = formatBytes(byteCount);
}

function syncHistoryButtons() {
    const undoBtn = document.getElementById('btn-code-undo');
    const redoBtn = document.getElementById('btn-code-redo');
    const countEl = document.getElementById('undo-count');
    if (undoBtn) undoBtn.disabled = codeState.undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = codeState.redoStack.length === 0;
    if (countEl) countEl.textContent = codeState.undoStack.length ? `(${codeState.undoStack.length})` : '';
}

function pushUndoSnapshot(code) {
    if (typeof code !== 'string') return;
    const last = codeState.undoStack[codeState.undoStack.length - 1];
    if (last === code) return;
    codeState.undoStack.push(code);
    if (codeState.undoStack.length > 30) codeState.undoStack.shift();
    codeState.redoStack = [];
    syncHistoryButtons();
}

function loadCodeIntoEditor(newCode, recordUndo = true) {
    const editor = document.getElementById('code-editor');
    if (!editor) return;
    if (recordUndo && editor.value) pushUndoSnapshot(editor.value);
    editor.value = newCode;
    updateCodeStats();
    runCodePreview();
}

function undoCode() {
    const editor = document.getElementById('code-editor');
    if (!editor || !codeState.undoStack.length) return;
    codeState.redoStack.push(editor.value);
    editor.value = codeState.undoStack.pop();
    syncHistoryButtons();
    updateCodeStats();
    runCodePreview();
    showToast('Reverted to previous snapshot', 'info', 1800);
}

function redoCode() {
    const editor = document.getElementById('code-editor');
    if (!editor || !codeState.redoStack.length) return;
    codeState.undoStack.push(editor.value);
    editor.value = codeState.redoStack.pop();
    syncHistoryButtons();
    updateCodeStats();
    runCodePreview();
    showToast('Restored next snapshot', 'info', 1800);
}

function handleEditorKeyDown(event) {
    const el = event.target;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        runCodePreview();
        return;
    }
    if (event.key === 'Tab') {
        event.preventDefault();
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const val = el.value;
        el.value = `${val.slice(0, start)}  ${val.slice(end)}`;
        el.selectionStart = el.selectionEnd = start + 2;
        updateCodeStats();
    }
}

function loadCodeTemplate(key, silent = false) {
    if (!key || !CODE_TEMPLATES[key]) return;
    loadCodeIntoEditor(CODE_TEMPLATES[key], !silent);
    setCodeStatus(`Loaded starter template: ${key.toUpperCase()}`);
    const sel = document.getElementById('code-template-select');
    if (sel) sel.value = '';
}

function injectErrorTrap(html) {
    const trap = `<script>
(function(){
  function send(type, msg){
    try{ parent.postMessage({ __ultronSandbox: true, type: type, message: String(msg) }, '*'); }catch(_){}
  }
  ['log','warn','error'].forEach(function(fn){
    var orig = console[fn];
    console[fn] = function(){
      var txt = Array.from(arguments).map(function(a){
        try{ return typeof a === 'object' ? JSON.stringify(a) : String(a); }catch(_){ return String(a); }
      }).join(' ');
      send(fn, txt);
      if(orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function(e){
    send('runtime_error', (e.message||'Runtime error') + (e.lineno ? ' (line '+e.lineno+')' : ''));
  });
  window.addEventListener('unhandledrejection', function(e){
    send('runtime_error', 'Promise rejection: ' + (e.reason?.message || e.reason || 'Unknown'));
  });
})();
<\/script>`;
    if (/<head[\s>]/i.test(html)) return html.replace(/<head([^>]*)>/i, `<head$1>${trap}`);
    if (/<html[\s>]/i.test(html)) return html.replace(/<html([^>]*)>/i, `<html$1><head>${trap}</head>`);
    if (/<!doctype[^>]*>/i.test(html)) return html.replace(/(<!doctype[^>]*>)/i, `$1${trap}`);
    return trap + html;
}

function runCodePreview() {
    const editor = document.getElementById('code-editor');
    const frame = document.getElementById('code-preview-frame');
    if (!editor || !frame) return;
    showPreviewError('');
    frame.srcdoc = injectErrorTrap(editor.value || '<!DOCTYPE html><html><body style="background:#050204;color:#9ca3af;font-family:monospace;padding:24px">Empty document.</body></html>');
}

function copyEditorCode() {
    const code = document.getElementById('code-editor')?.value || '';
    navigator.clipboard?.writeText(code)
        .then(() => showToast('Source code copied', 'success', 1800))
        .catch(() => showToast('Clipboard permission denied', 'warn'));
}

function downloadBuiltApp() {
    const code = document.getElementById('code-editor')?.value || '';
    downloadBlob(new Blob([code], { type: 'text/html;charset=utf-8' }), `ultron-app-${Date.now()}.html`);
    showToast('Exported standalone HTML app', 'success');
}

function openPreviewNewTab() {
    const code = document.getElementById('code-editor')?.value || '';
    const escapedSrcdoc = code.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const wrapper = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>ULTRON Sandboxed Preview</title>` +
        `<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;background:#050204;overflow:hidden}</style></head>` +
        `<body><iframe sandbox="allow-scripts allow-modals" srcdoc="${escapedSrcdoc}"></iframe></body></html>`;
    const url = URL.createObjectURL(new Blob([wrapper], { type: 'text/html;charset=utf-8' }));
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
        URL.revokeObjectURL(url);
        showToast('Popup blocked — allow popups or click EXPORT .ZIP.', 'warn', 3200);
        return;
    }
    setTimeout(() => URL.revokeObjectURL(url), 15000);
}

async function exportArchitectZip() {
    if (typeof window.JSZip !== 'function') {
        showToast('JSZip library not loaded.', 'error');
        return;
    }
    const code = document.getElementById('code-editor')?.value || '';
    const zip = new window.JSZip();
    zip.file('index.html', code);
    zip.file('README.md', '# ULTRON Code Architect Export\nOpen `index.html` in any modern browser.\n');
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const name = `ultron-architect-app-${Date.now()}.zip`;
    downloadBlob(blob, name);
    if (typeof vaultSaveBlob === 'function') {
        await vaultSaveBlob(name, blob, 'zip').catch(() => {});
    }
    showToast(`Exported ${name} (${formatBytes(blob.size)})`, 'success');
}

function attachScreenshot(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        codeState.screenshotDataUrl = reader.result;
        codeState.screenshotName = file.name;
        const chip = document.getElementById('screenshot-chip');
        const nameEl = document.getElementById('screenshot-name');
        if (nameEl) nameEl.textContent = file.name;
        if (chip) chip.classList.remove('hidden');
        setCodeStatus(`Screenshot queued: ${file.name}. Click BUILD NEW or REFINE.`);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
}

function clearScreenshot() {
    codeState.screenshotDataUrl = '';
    codeState.screenshotName = '';
    const chip = document.getElementById('screenshot-chip');
    if (chip) chip.classList.add('hidden');
}

function extractHtmlFromResponse(raw) {
    const str = String(raw || '').trim();
    const fence = str.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) return fence[1].trim();
    const docStart = str.search(/<!doctype html>|<html[\s>]/i);
    if (docStart >= 0) return str.slice(docStart).trim();
    return str;
}

async function generateAppWithAI() {
    if (runningJobs.has('btn-code-gen')) return;
    const prompt = (document.getElementById('code-ai-prompt')?.value || '').trim();
    if (!prompt && !codeState.screenshotDataUrl) {
        showToast('Enter an app description or attach a screenshot first.', 'warn');
        return;
    }

    setButtonBusy('btn-code-gen', true, 'BUILDING...');
    setCodeStatus('Nemotron is generating a complete single-file HTML5 application...');
    try {
        const instruction = 'Return ONLY a complete, self-contained single-file HTML5 document (<!DOCTYPE html>...</html>) with inline CSS and JS. No explanations or extra commentary. Ensure clean dark UI, mobile responsiveness, and zero runtime errors.';
        const userContent = codeState.screenshotDataUrl
            ? [
                { type: 'text', text: `${prompt || 'Rebuild this UI screenshot faithfully as an interactive single-file HTML5 web app.'}\n\n${instruction}` },
                { type: 'image_url', image_url: { url: codeState.screenshotDataUrl } }
              ]
            : `${prompt}\n\n${instruction}`;

        const res = await callAI({
            messages: [{ role: 'user', content: userContent }],
            systemPrompt: 'You are an expert frontend engineer writing zero-bug standalone HTML5/CSS/JS apps.',
            requireVision: Boolean(codeState.screenshotDataUrl),
            temperature: 0.4,
            maxTokens: 6144
        });

        const html = extractHtmlFromResponse(res.text);
        loadCodeIntoEditor(html, true);
        clearScreenshot();
        setCodeStatus(`Build complete via ${res.slot.shortName || 'AI Core'}. Live preview updated.`);
        showToast('App generated and running live!', 'success');
    } catch (err) {
        setCodeStatus(`Build failed: ${err.message}`);
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-code-gen', false);
    }
}

async function refineAppWithAI() {
    if (runningJobs.has('btn-code-refine')) return;
    const prompt = (document.getElementById('code-ai-prompt')?.value || '').trim();
    const current = document.getElementById('code-editor')?.value || '';
    if (!prompt) {
        showToast('Describe the change you want to apply to the current code.', 'warn');
        return;
    }

    setButtonBusy('btn-code-refine', true, 'REFINING...');
    setCodeStatus('Applying requested changes to current source code...');
    try {
        const res = await callAI({
            messages: [{
                role: 'user',
                content: `Modify the following HTML5 application according to this request:\n"${prompt}"\n\nReturn ONLY the complete updated single-file HTML document.\n\nCURRENT CODE:\n\`\`\`html\n${current}\n\`\`\``
            }],
            systemPrompt: 'You are a senior frontend engineer. Return only complete, valid standalone HTML5 code.',
            temperature: 0.3,
            maxTokens: 6144
        });
        const html = extractHtmlFromResponse(res.text);
        loadCodeIntoEditor(html, true);
        setCodeStatus('Refinement applied and running live.');
        showToast('Code refined cleanly', 'success');
    } catch (err) {
        setCodeStatus(`Refine failed: ${err.message}`);
        showToast(err.message, 'error', 4500);
    } finally {
        setButtonBusy('btn-code-refine', false);
    }
}

async function fixPreviewError() {
    if (runningJobs.has('btn-code-fix') || !codeState.lastError) return;
    const current = document.getElementById('code-editor')?.value || '';
    setButtonBusy('btn-code-fix', true, 'FIXING...');
    setCodeStatus(`Auto-fixing runtime error: ${codeState.lastError}`);
    try {
        const res = await callAI({
            messages: [{
                role: 'user',
                content: `Fix this runtime error in the HTML5 app below:\nERROR: ${codeState.lastError}\n\nReturn ONLY the complete fixed standalone HTML document.\n\n\`\`\`html\n${current}\n\`\`\``
            }],
            systemPrompt: 'Fix the JavaScript/HTML bug cleanly and return only the full standalone HTML file.',
            temperature: 0.2,
            maxTokens: 6144
        });
        loadCodeIntoEditor(extractHtmlFromResponse(res.text), true);
        setCodeStatus('Auto-fix applied.');
        showToast('Runtime error patched', 'success');
    } catch (err) {
        showToast(`Auto-fix failed: ${err.message}`, 'error', 4500);
    } finally {
        setButtonBusy('btn-code-fix', false);
    }
}
