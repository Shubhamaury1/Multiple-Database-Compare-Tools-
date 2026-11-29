import { esc, tbl } from './ui_helpers.js';

const DB_LABELS = {
    mysql: 'MySQL',
    postgres: 'PostgreSQL',
    oracle: 'Oracle',
    tsql: 'SQL Server',
    sqlite: 'SQLite',
    mongodb: 'MongoDB'
};

function renderMatchedTables(r) {
    const details = r.matched_table_details;
    if (!details || !details.length) {
        return tbl(['Table / Collection Name'], (r.matched_tables || []).map(x => [x]));
    }
    const body = details.map(d => {
        const typesOk = d.all_types_matched && d.matched_columns > 0;
        const typeBadge = d.matched_columns === 0
            ? `<span class="pill-neutral">No common columns</span>`
            : (typesOk
                ? `<span class="diff-badge ok">✓ Yes (${d.types_matched}/${d.matched_columns})</span>`
                : `<span class="diff-badge warn-b">✕ No (${d.types_matched}/${d.matched_columns} match, ${d.type_mismatches} differ)</span>`);

        let statusBadge = `<span class="diff-badge ok">✓ Exact Match</span>`;
        if (d.status === 'Type / Def Mismatch') {
            statusBadge = `<span class="diff-badge warn-b">⚠ Type / Def Mismatch</span>`;
        } else if (d.status === 'Columns Differ') {
            const parts = [];
            if (d.missing_columns) parts.push(`${d.missing_columns} missing`);
            if (d.extra_columns) parts.push(`${d.extra_columns} extra`);
            statusBadge = `<span class="diff-badge miss">✕ Columns Differ (${parts.join(', ')})</span>`;
        }

        return `<tr>
            <td><b>${esc(d.table)}</b></td>
            <td>${d.source_columns} / ${d.target_columns}</td>
            <td>${d.matched_columns}</td>
            <td>${typeBadge}</td>
            <td>${statusBadge}</td>
        </tr>`;
    }).join('');

    return `<div class="tablewrap"><table>
        <thead><tr><th>Table / Collection</th><th>Columns (Source / Target)</th><th>Matched Columns</th><th>Types Matched?</th><th>Overall Status</th></tr></thead>
        <tbody>${body}</tbody>
    </table></div>`;
}

function renderSideTableDetails(details, fallbackNames, colHeader) {
    if (!details || !details.length) {
        return tbl([colHeader], (fallbackNames || []).map(x => [x]));
    }
    const body = details.map(d => {
        const chips = (d.columns || []).map(c =>
            `<span class="kv-chip"><b>${esc(c.name)}</b><span class="col-type">${esc(c.type)}</span></span>`
        ).join(' ');
        return `<tr>
            <td style="white-space:nowrap"><b>${esc(d.table)}</b></td>
            <td style="width:110px;text-align:center"><span class="pill-neutral">${d.column_count}</span></td>
            <td><div class="kv-list">${chips || '<span class="muted">No columns parsed</span>'}</div></td>
        </tr>`;
    }).join('');
    return `<div class="tablewrap"><table>
        <thead><tr><th>${esc(colHeader)}</th><th>Column Count</th><th>Columns &amp; Types</th></tr></thead>
        <tbody>${body}</tbody>
    </table></div>`;
}

function formatRowValues(rowObj) {
    if (Array.isArray(rowObj)) {
        return rowObj.map((v, i) => `<span class="kv-chip"><b>#${i + 1}:</b> ${esc(v)}</span>`).join(' ');
    }
    if (rowObj && typeof rowObj === 'object') {
        return Object.entries(rowObj)
            .map(([k, v]) => `<span class="kv-chip"><b>${esc(k)}:</b> ${esc(v)}</span>`)
            .join(' ');
    }
    return esc(String(rowObj ?? ''));
}

function renderDataDiffCard(x) {
    const missList = x.missing_in_target || [];
    const extraList = x.extra_in_target || [];
    const missCount = missList.reduce((sum, item) => sum + (item.count || 1), 0);
    const extraCount = extraList.reduce((sum, item) => sum + (item.count || 1), 0);

    const combined = [
        ...missList.map(item => ({ kind: 'missing', count: item.count || 1, row: item.row })),
        ...extraList.map(item => ({ kind: 'extra', count: item.count || 1, row: item.row }))
    ];

    const MAX_SHOW = 50;
    const shown = combined.slice(0, MAX_SHOW);
    const remaining = combined.length - shown.length;

    const rowsHtml = shown.map(entry => {
        const badge = entry.kind === 'missing'
            ? `<span class="diff-badge miss">✕ Only in Source${entry.count > 1 ? ` (×${entry.count})` : ''}</span>`
            : `<span class="diff-badge extra">+ Only in Target${entry.count > 1 ? ` (×${entry.count})` : ''}</span>`;
        return `<tr><td style="width:170px;white-space:nowrap">${badge}</td><td><div class="kv-list">${formatRowValues(entry.row)}</div></td></tr>`;
    }).join('');

    return `<div class="data-diff-card">
        <div class="data-diff-head">
            <strong>Table: ${esc(x.table)}</strong>
            <div class="data-diff-badges">
                <span class="pill-neutral">Source: ${x.source_rows_parsed} row(s)</span>
                <span class="pill-neutral">Target: ${x.target_rows_parsed} row(s)</span>
                ${missCount ? `<span class="diff-badge miss">${missCount} Missing in Target</span>` : ''}
                ${extraCount ? `<span class="diff-badge extra">${extraCount} Extra in Target</span>` : ''}
            </div>
        </div>
        <div class="tablewrap">
            <table>
                <thead><tr><th>Status</th><th>Row Values</th></tr></thead>
                <tbody>${rowsHtml || '<tr><td colspan="2">No row differences</td></tr>'}</tbody>
            </table>
        </div>
        ${remaining > 0 ? `<p class="muted small" style="margin-top:8px">Showing first ${MAX_SHOW} differences (${remaining} more). Use Export Excel / CSV for the full list.</p>` : ''}
    </div>`;
}

export function renderComparisonReport(r, onExport) {
    const modeLabel = r.compare_mode === 'cross' ? 'Cross-Database' : 'Same Database';
    const sLabel = DB_LABELS[r.source_db] || r.source_db || 'MySQL';
    const tLabel = DB_LABELS[r.target_db] || r.target_db || 'MySQL';

    let html = `<section class="resultcard">
    <h2>Comparison results</h2>
    <p><b>Mode:</b> ${esc(modeLabel)} (${esc(sLabel)} ↔ ${esc(tLabel)}) &nbsp;·&nbsp; <b>Source:</b> ${esc(r.source_filename)} &nbsp;·&nbsp; <b>Target:</b> ${esc(r.target_filename)}</p>
    
    <div class="summary">
        <div class="stat"><label>Source database tables</label><strong>${r.source_tables}</strong></div>
        <div class="stat"><label>Target database tables</label><strong>${r.target_tables}</strong></div>
        <div class="stat"><label>Both database matched tables</label><strong class="green" style="color:#059669">${r.matched_tables ? r.matched_tables.length : 0}</strong></div>
        <div class="stat"><label>Missing table in target database</label><strong class="red">${r.missing_tables.length}</strong></div>
        <div class="stat"><label>Extra table in target database</label><strong class="blue" style="color:#2563eb">${r.extra_tables.length}</strong></div>
    </div>
    
    <div style="margin-bottom: 1.5rem;">
        <button id="exportXlsxBtn" class="export">📥 Export Excel</button>
        <button id="exportCsvBtn" class="export">📥 Export CSV</button>
    </div>`;

    if (r.similar_tables && r.similar_tables.length) {
        html += `<div class="section">
            <h3>⚡ Renamed / Naming Convention Variants (${r.similar_tables.length})</h3>
            <p class="sub">These tables match except for underscores or naming format differences (e.g. PascalCase vs snake_case):</p>
            ${tbl(['Source Table', 'Target Table', 'Status'], r.similar_tables.map(s => [s.source, s.target, 'Underscore/Case Variant']))}
        </div>`;
    }

    html += `<div class="section">
        <h3>Matched tables (${r.matched_tables.length})</h3>
        <p class="sub">Shows each matching table, how many columns matched, and whether all column types match.</p>
        ${renderMatchedTables(r)}
    </div>`;

    html += `<div class="section">
        <h3>Missing tables in target (${r.missing_tables.length})</h3>
        ${renderSideTableDetails(r.missing_table_details, r.missing_tables, 'Table (Source only)')}
    </div>`;

    html += `<div class="section">
        <h3>Extra tables in target (${r.extra_tables.length})</h3>
        ${renderSideTableDetails(r.extra_table_details, r.extra_tables, 'Table (Target only)')}
    </div>`;

    html += `<div class="section"><h3>Column / Field &amp; Definition differences</h3>`;
    const rows = [];
    for (const d of r.column_differences) {
        for (const c of (d.missing || [])) rows.push([d.table, c, 'Missing in target', '-']);
        for (const c of (d.extra || [])) rows.push([d.table, c, '-', 'Extra in target']);
        for (const x of (d.type_differences || [])) {
            rows.push([
                d.table,
                x.column,
                `${x.source.type}; nullable=${x.source.nullable}; default=${x.source.default}`,
                `${x.target.type}; nullable=${x.target.nullable}; default=${x.target.default}`
            ]);
        }
        if (d.pk_difference) {
            rows.push([
                d.table,
                'PRIMARY KEY',
                `PK: (${d.pk_difference.source.join(', ')})`,
                `PK: (${d.pk_difference.target.join(', ')})`
            ]);
        }
    }
    html += tbl(['Table', 'Column / Key', 'Source definition', 'Target definition'], rows) + `</div>`;

    html += `<div class="section">
        <h3>Data differences (Row-by-Row Comparison)</h3>
        <p class="sub">Compares inserted rows between Source and Target so you can easily see which records are missing, added, or changed.</p>`;

    const diffs = r.data_differences || [];
    html += diffs.length ? diffs.map(x => renderDataDiffCard(x)).join('') : tbl(['Table', 'Status'], []);
    html += `</div>`;

    if (r.warnings && r.warnings.length) {
        html += `<div class="section"><h3>Parser warnings (${r.warnings.length})</h3>${r.warnings.map(x => `<div class="warn">${esc(x)}</div>`).join('')}</div>`;
    }

    html += `<div class="warn">Parsing completed (${esc(modeLabel)}: ${esc(sLabel)} ↔ ${esc(tLabel)}).</div></section>`;

    const resultsEl = document.querySelector('#results');
    resultsEl.innerHTML = html;
    document.querySelector('#exportXlsxBtn').addEventListener('click', () => onExport('xlsx'));
    document.querySelector('#exportCsvBtn').addEventListener('click', () => onExport('csv'));
    resultsEl.scrollIntoView({ behavior: 'smooth' });
}
