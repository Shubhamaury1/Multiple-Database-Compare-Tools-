export function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

export function tbl(headers, rows) {
    const thead = headers.map(x => `<th>${esc(x)}</th>`).join('');
    const tbody = rows.length
        ? rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${headers.length}">No differences found</td></tr>`;
    return `<div class="tablewrap"><table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`;
}
