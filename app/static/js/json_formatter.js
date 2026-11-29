import { esc } from './ui_helpers.js';

function highlightJson(formatted) {
    const escaped = esc(formatted);
    return escaped.replace(
        /(&quot;(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\&])*?&quot;(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
        match => {
            let cls = 'j-num';
            if (match.startsWith('&quot;')) {
                cls = match.endsWith(':') ? 'j-key' : 'j-str';
            } else if (/true|false/.test(match)) {
                cls = 'j-bool';
            } else if (match === 'null') {
                cls = 'j-null';
            }
            return `<span class="${cls}">${match}</span>`;
        }
    );
}

export function initJsonFormatter() {
    const jsonInput = document.querySelector('#jsonInput');
    const jsonOutput = document.querySelector('#jsonOutput');
    const jsonStatus = document.querySelector('#jsonStatus');
    const jsonIndent = document.querySelector('#jsonIndent');
    let lastFormattedText = '';

    function runJsonFormat(minify = false) {
        const raw = jsonInput.value.trim();
        if (!raw) {
            lastFormattedText = '';
            jsonOutput.innerHTML = '<span class="muted">Formatted JSON will appear here…</span>';
            jsonStatus.className = 'json-status';
            jsonStatus.textContent = 'Ready — enter JSON';
            return;
        }
        try {
            const parsed = JSON.parse(raw);
            const indentVal = jsonIndent.value === 'tab' ? '\t' : Number(jsonIndent.value);
            lastFormattedText = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, indentVal);
            jsonOutput.innerHTML = highlightJson(lastFormattedText);
            const summary = Array.isArray(parsed)
                ? `${parsed.length} item(s)`
                : (parsed && typeof parsed === 'object' ? `${Object.keys(parsed).length} key(s)` : typeof parsed);
            jsonStatus.className = 'json-status valid';
            jsonStatus.textContent = `✓ Valid JSON · ${summary}`;
        } catch (err) {
            jsonStatus.className = 'json-status invalid';
            jsonStatus.textContent = `✕ Invalid JSON: ${err.message}`;
        }
    }

    document.querySelector('#jsonFormatBtn').addEventListener('click', () => runJsonFormat(false));
    document.querySelector('#jsonMinifyBtn').addEventListener('click', () => runJsonFormat(true));
    jsonIndent.addEventListener('change', () => runJsonFormat(false));
    jsonInput.addEventListener('input', () => runJsonFormat(false));

    document.querySelector('#jsonSampleBtn').addEventListener('click', () => {
        jsonInput.value = JSON.stringify({
            database: 'mnnitrnc_new',
            engine: 'MySQL',
            tables: [
                { name: 'announcements', rows: 12, active: true },
                { name: 'projects', rows: 48, active: true }
            ],
            meta: { exported_at: '2026-11-29T13:45:00Z', notes: null }
        });
        runJsonFormat(false);
    });

    document.querySelector('#jsonCopyBtn').addEventListener('click', async () => {
        const text = lastFormattedText || jsonInput.value.trim();
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            const orig = jsonStatus.textContent;
            jsonStatus.textContent = '✓ Copied to clipboard';
            setTimeout(() => { jsonStatus.textContent = orig; }, 1500);
        } catch {
            alert('Copy failed — select the output text manually.');
        }
    });

    document.querySelector('#jsonClearBtn').addEventListener('click', () => {
        jsonInput.value = '';
        runJsonFormat(false);
    });
}
