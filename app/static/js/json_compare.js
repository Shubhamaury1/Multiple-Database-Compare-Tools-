import { esc } from './ui_helpers.js';

function valueType(val) {
    if (val === null) return 'null';
    if (Array.isArray(val)) return 'array';
    return typeof val;
}

function formatVal(val) {
    if (val === undefined) return '—';
    if (typeof val === 'string') return `"${val}"`;
    return JSON.stringify(val);
}

function diffJsonNodes(oldVal, newVal, path, matched, mismatched) {
    const oldType = valueType(oldVal);
    const newType = valueType(newVal);

    if (oldVal === undefined) {
        if (newType === 'object' && Object.keys(newVal).length > 0) {
            for (const k of Object.keys(newVal)) {
                const nextPath = path ? `${path}.${k}` : k;
                diffJsonNodes(undefined, newVal[k], nextPath, matched, mismatched);
            }
        } else if (newType === 'array' && newVal.length > 0) {
            newVal.forEach((item, idx) => {
                diffJsonNodes(undefined, item, `${path}[${idx}]`, matched, mismatched);
            });
        } else {
            mismatched.push({ path: path || '(root)', status: 'Extra in New', oldVal: undefined, newVal, oldType: '—', newType });
        }
        return;
    }

    if (newVal === undefined) {
        if (oldType === 'object' && Object.keys(oldVal).length > 0) {
            for (const k of Object.keys(oldVal)) {
                const nextPath = path ? `${path}.${k}` : k;
                diffJsonNodes(oldVal[k], undefined, nextPath, matched, mismatched);
            }
        } else if (oldType === 'array' && oldVal.length > 0) {
            oldVal.forEach((item, idx) => {
                diffJsonNodes(item, undefined, `${path}[${idx}]`, matched, mismatched);
            });
        } else {
            mismatched.push({ path: path || '(root)', status: 'Missing in New', oldVal, newVal: undefined, oldType, newType: '—' });
        }
        return;
    }

    if (oldType !== newType) {
        mismatched.push({ path: path || '(root)', status: 'Type Mismatch', oldVal, newVal, oldType, newType });
        return;
    }

    if (oldType === 'object') {
        const keys = Array.from(new Set([...Object.keys(oldVal), ...Object.keys(newVal)]));
        if (keys.length === 0) {
            matched.push({ path: path || '(root)', type: 'object', value: {} });
            return;
        }
        for (const k of keys) {
            const nextPath = path ? `${path}.${k}` : k;
            const hasOld = Object.prototype.hasOwnProperty.call(oldVal, k);
            const hasNew = Object.prototype.hasOwnProperty.call(newVal, k);
            diffJsonNodes(hasOld ? oldVal[k] : undefined, hasNew ? newVal[k] : undefined, nextPath, matched, mismatched);
        }
        return;
    }

    if (oldType === 'array') {
        const maxLen = Math.max(oldVal.length, newVal.length);
        if (maxLen === 0) {
            matched.push({ path: path || '(root)', type: 'array', value: [] });
            return;
        }
        for (let i = 0; i < maxLen; i++) {
            const nextPath = `${path}[${i}]`;
            diffJsonNodes(i < oldVal.length ? oldVal[i] : undefined, i < newVal.length ? newVal[i] : undefined, nextPath, matched, mismatched);
        }
        return;
    }

    if (oldVal === newVal) {
        matched.push({ path: path || '(root)', type: oldType, value: oldVal });
    } else {
        mismatched.push({ path: path || '(root)', status: 'Changed', oldVal, newVal, oldType, newType });
    }
}

function renderStatusBadge(status) {
    if (status === 'Changed') return `<span class="diff-badge warn-b">⚠ Changed</span>`;
    if (status === 'Missing in New') return `<span class="diff-badge miss">✕ Missing in New</span>`;
    if (status === 'Extra in New') return `<span class="diff-badge extra">+ Extra in New</span>`;
    return `<span class="diff-badge miss">✕ ${esc(status)}</span>`;
}

function renderResults(matched, mismatched) {
    const total = matched.length + mismatched.length;
    const mismatchRows = mismatched.map(m => `
        <tr>
            <td><code>${esc(m.path)}</code></td>
            <td style="white-space:nowrap">${renderStatusBadge(m.status)}</td>
            <td><code class="json-cell">${esc(formatVal(m.oldVal))}</code></td>
            <td><code class="json-cell">${esc(formatVal(m.newVal))}</code></td>
        </tr>
    `).join('');

    const matchedRows = matched.map(m => `
        <tr>
            <td><code>${esc(m.path)}</code></td>
            <td style="white-space:nowrap"><span class="diff-badge ok">✓ Matched</span></td>
            <td><span class="pill-neutral">${esc(m.type)}</span></td>
            <td><code class="json-cell">${esc(formatVal(m.value))}</code></td>
        </tr>
    `).join('');

    return `
    <section class="resultcard">
        <h2>JSON Comparison Results</h2>
        <div class="summary">
            <div class="stat"><label>Total Compared Fields</label><strong>${total}</strong></div>
            <div class="stat"><label>Matched Data</label><strong style="color:#059669">${matched.length}</strong></div>
            <div class="stat"><label>Not Matched Data</label><strong class="red">${mismatched.length}</strong></div>
        </div>

        <div class="section">
            <h3>Not Matched Data (${mismatched.length})</h3>
            <p class="sub">Fields that changed, are missing in New JSON, or were added in New JSON.</p>
            <div class="tablewrap">
                <table>
                    <thead><tr><th>Path / Key</th><th>Status</th><th>Old Data</th><th>New Data</th></tr></thead>
                    <tbody>${mismatchRows || '<tr><td colspan="4">All fields matched! No differences found.</td></tr>'}</tbody>
                </table>
            </div>
        </div>

        <div class="section">
            <h3>Matched Data (${matched.length})</h3>
            <p class="sub">Fields with identical keys, types, and values in both Old and New JSON.</p>
            <div class="tablewrap">
                <table>
                    <thead><tr><th>Path / Key</th><th>Status</th><th>Type</th><th>Matched Value</th></tr></thead>
                    <tbody>${matchedRows || '<tr><td colspan="4">No matching fields found.</td></tr>'}</tbody>
                </table>
            </div>
        </div>
    </section>`;
}

export function initJsonCompare() {
    const oldInput = document.querySelector('#jsonOldInput');
    const newInput = document.querySelector('#jsonNewInput');
    const statusEl = document.querySelector('#jsonCompareStatus');
    const resultsEl = document.querySelector('#jsonCompareResults');

    function runCompare() {
        const oldRaw = oldInput.value.trim();
        const newRaw = newInput.value.trim();
        if (!oldRaw || !newRaw) {
            statusEl.className = 'json-status invalid';
            statusEl.textContent = '✕ Paste both Old JSON and New JSON first';
            return;
        }

        let oldObj, newObj;
        try {
            oldObj = JSON.parse(oldRaw);
        } catch (err) {
            statusEl.className = 'json-status invalid';
            statusEl.textContent = `✕ Old JSON invalid: ${err.message}`;
            return;
        }

        try {
            newObj = JSON.parse(newRaw);
        } catch (err) {
            statusEl.className = 'json-status invalid';
            statusEl.textContent = `✕ New JSON invalid: ${err.message}`;
            return;
        }

        const matched = [];
        const mismatched = [];
        diffJsonNodes(oldObj, newObj, '', matched, mismatched);

        statusEl.className = 'json-status valid';
        statusEl.textContent = `✓ Compared · ${matched.length} matched, ${mismatched.length} not matched`;
        resultsEl.innerHTML = renderResults(matched, mismatched);
        resultsEl.scrollIntoView({ behavior: 'smooth' });
    }

    document.querySelector('#jsonCompareBtn').addEventListener('click', runCompare);

    document.querySelector('#jsonCompareFormatBtn').addEventListener('click', () => {
        try {
            if (oldInput.value.trim()) oldInput.value = JSON.stringify(JSON.parse(oldInput.value), null, 2);
            if (newInput.value.trim()) newInput.value = JSON.stringify(JSON.parse(newInput.value), null, 2);
            statusEl.className = 'json-status valid';
            statusEl.textContent = '✓ Formatted both JSON inputs';
        } catch (err) {
            statusEl.className = 'json-status invalid';
            statusEl.textContent = `✕ Invalid JSON: ${err.message}`;
        }
    });

    document.querySelector('#jsonCompareSampleBtn').addEventListener('click', () => {
        oldInput.value = JSON.stringify({
            id: 101,
            name: 'Alice',
            email: 'alice@old.com',
            role: 'editor',
            active: true,
            settings: { theme: 'light', notifications: true },
            tags: ['sql', 'mysql']
        }, null, 2);
        newInput.value = JSON.stringify({
            id: 101,
            name: 'Alice',
            email: 'alice@new.com',
            active: true,
            department: 'Engineering',
            settings: { theme: 'dark', notifications: true },
            tags: ['sql', 'postgres']
        }, null, 2);
        runCompare();
    });

    document.querySelector('#jsonCompareClearBtn').addEventListener('click', () => {
        oldInput.value = '';
        newInput.value = '';
        resultsEl.innerHTML = '';
        statusEl.className = 'json-status';
        statusEl.textContent = 'Ready — paste Old & New JSON';
    });
}
