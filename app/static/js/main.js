import { renderComparisonReport } from './compare_view.js';
import { initJsonFormatter } from './json_formatter.js';
import { initJsonCompare } from './json_compare.js';

const s = document.querySelector('#source');
const t = document.querySelector('#target');
const sf = document.querySelector('#sourceFolder');
const tf = document.querySelector('#targetFolder');
const sourceDb = document.querySelector('#sourceDb');
const targetDb = document.querySelector('#targetDb');
const modeRadios = document.querySelectorAll('input[name="compareMode"]');
const btn = document.querySelector('#compare');

let sourceSelection = [];
let targetSelection = [];
let latest = null;

// Sidebar Tab Switching
const navLinks = document.querySelectorAll('aside nav a[data-tab]');
const tabViews = document.querySelectorAll('.tabview');
navLinks.forEach(link => {
    link.addEventListener('click', () => {
        navLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');
        const targetId = link.getAttribute('data-tab');
        tabViews.forEach(v => v.classList.toggle('hidden', v.id !== targetId));
        document.querySelector('main').scrollTo({ top: 0, behavior: 'smooth' });
    });
});

function getMode() {
    const checked = document.querySelector('input[name="compareMode"]:checked');
    return checked ? checked.value : 'same';
}

function syncModeUI() {
    const isCross = getMode() === 'cross';
    targetDb.disabled = !isCross;
    if (!isCross) {
        targetDb.value = sourceDb.value;
    }
}

modeRadios.forEach(r => r.addEventListener('change', syncModeUI));
sourceDb.addEventListener('change', () => {
    if (getMode() === 'same') {
        targetDb.value = sourceDb.value;
    }
});
syncModeUI();

function setFiles(side, files) {
    const valid = [...files].filter(f => {
        const lower = f.name.toLowerCase();
        return lower.endsWith('.sql') || lower.endsWith('.json') || lower.endsWith('.ndjson') || lower.endsWith('.zip');
    });
    const nameElem = document.querySelector(side === 'source' ? '#sourceName' : '#targetName');
    if (side === 'source') {
        sourceSelection = valid;
    } else {
        targetSelection = valid;
    }
    if (!valid.length) {
        nameElem.textContent = side === 'source' ? 'No source selected' : 'No target selected';
        return;
    }
    if (valid.length === 1) {
        nameElem.textContent = valid[0].name;
    } else if (valid.length <= 3) {
        nameElem.textContent = valid.map(f => f.name).join(', ');
    } else {
        nameElem.textContent = `📁 ${valid.length} file(s) selected (${valid[0].name}, ${valid[1].name}, ...)`;
    }
}

s.onchange = () => { sf.value = ''; setFiles('source', s.files); };
t.onchange = () => { tf.value = ''; setFiles('target', t.files); };
sf.onchange = () => { s.value = ''; setFiles('source', sf.files); };
tf.onchange = () => { t.value = ''; setFiles('target', tf.files); };

async function exportReport(kind) {
    if (!latest) return;
    const res = await fetch('/api/export/' + kind, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: latest })
    });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = kind === 'xlsx' ? 'db_compare_report.xlsx' : 'db_compare_report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
}

btn.onclick = async () => {
    if (!sourceSelection.length || !targetSelection.length) {
        return alert('Choose uploads for both databases first.');
    }
    const mode = getMode();
    const sDb = sourceDb.value;
    const tDb = mode === 'same' ? sDb : targetDb.value;

    const f = new FormData();
    sourceSelection.forEach(file => f.append('source_files', file));
    targetSelection.forEach(file => f.append('target_files', file));
    f.append('compare_mode', mode);
    f.append('source_db', sDb);
    f.append('target_db', tDb);

    document.querySelector('#loading').classList.remove('hidden');
    btn.disabled = true;

    try {
        const res = await fetch('/api/compare', { method: 'POST', body: f });
        if (!res.ok) throw Error(await res.text());
        latest = await res.json();
        renderComparisonReport(latest, exportReport);
    } catch (e) {
        alert('Comparison failed: ' + e.message);
    } finally {
        document.querySelector('#loading').classList.add('hidden');
        btn.disabled = false;
    }
};

initJsonFormatter();
initJsonCompare();
