/**
 * EduXlsx — tạo file Excel (.xlsx) một trang tính, không cần thư viện ngoài.
 * Dùng chung cho các ứng dụng chạy trên trình duyệt và Node (kiểm thử).
 *
 *   EduXlsx.build({ name, rows, widths, merges }) -> Uint8Array
 *   Ô: chuỗi | số | null (để trống) | { v: giá trị, s: kiểu }
 *   Kiểu: 'body' (có viền), 'num' (số, căn giữa, có viền), 'head' (đậm, nền xám), 'title', 'note', 'bold'
 */
(function (root) {
    'use strict';

    const STYLE = { none: 0, body: 1, head: 2, title: 3, note: 4, num: 5, bold: 6 };

    // ---------- CRC32 + ZIP (không nén) ----------
    let crcTable = null;
    function crc32(buf) {
        if (!crcTable) {
            crcTable = new Uint32Array(256);
            for (let n = 0; n < 256; n++) {
                let c = n;
                for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                crcTable[n] = c >>> 0;
            }
        }
        let c = 0xFFFFFFFF;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function zip(files) { // files: [{name, data(Uint8Array)}]
        const enc = new TextEncoder();
        const chunks = [], central = [];
        let offset = 0;
        const u16 = n => [n & 255, (n >>> 8) & 255];
        const u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
        const DOS_TIME = 0, DOS_DATE = (46 << 9) | (1 << 5) | 1; // 2026-01-01 (giá trị cố định, kết quả luôn giống nhau)
        files.forEach(f => {
            const name = enc.encode(f.name);
            const crc = crc32(f.data);
            const head = Uint8Array.from([
                0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(DOS_TIME), ...u16(DOS_DATE),
                ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(name.length), ...u16(0)
            ]);
            chunks.push(head, name, f.data);
            central.push(Uint8Array.from([
                0x50, 0x4B, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(DOS_TIME), ...u16(DOS_DATE),
                ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(name.length), ...u16(0), ...u16(0),
                ...u16(0), ...u16(0), ...u32(0), ...u32(offset)
            ]), name);
            offset += head.length + name.length + f.data.length;
        });
        const cdSize = central.reduce((s, c) => s + c.length, 0);
        const end = Uint8Array.from([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
        const all = [...chunks, ...central, end];
        const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
        let p = 0;
        all.forEach(c => { out.set(c, p); p += c.length; });
        return out;
    }

    // ---------- Nội dung XML ----------
    const xmlEsc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    function colName(i) { // 0 -> A
        let s = '';
        for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
        return s;
    }

    function sheetXml(rows, widths, merges) {
        const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
        let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
            '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/>';
        if (widths && widths.length) {
            x += '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
        }
        x += '<sheetData>';
        rows.forEach((r, ri) => {
            x += `<row r="${ri + 1}">`;
            for (let ci = 0; ci < Math.max(r.length, 0); ci++) {
                let cell = r[ci];
                let style = 'none';
                if (cell && typeof cell === 'object') { style = cell.s || 'none'; cell = cell.v; }
                const ref = colName(ci) + (ri + 1);
                const s = STYLE[style] || 0;
                if (cell === null || cell === undefined || cell === '') {
                    if (s) x += `<c r="${ref}" s="${s}"/>`;
                } else if (typeof cell === 'number' && isFinite(cell)) {
                    x += `<c r="${ref}" s="${s}"><v>${cell}</v></c>`;
                } else {
                    x += `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell)}</t></is></c>`;
                }
            }
            x += '</row>';
        });
        x += '</sheetData>';
        if (merges && merges.length) {
            x += `<mergeCells count="${merges.length}">` + merges.map(m => `<mergeCell ref="${m}"/>`).join('') + '</mergeCells>';
        }
        return x + '</worksheet>';
    }

    const STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="5">' +
        '<font><sz val="11"/><name val="Calibri"/></font>' +
        '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
        '<font><b/><sz val="14"/><name val="Calibri"/></font>' +
        '<font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font>' +
        '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
        '</fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
        '<border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right>' +
        '<top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="7">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
        '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
        '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
        '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

    function build(opts) {
        const enc = new TextEncoder();
        const name = String(opts.name || 'Bảng điểm').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Sheet1';
        const t = s => ({ name: s[0], data: enc.encode(s[1]) });
        return zip([
            t(['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
                '<Default Extension="xml" ContentType="application/xml"/>' +
                '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
                '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
                '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>']),
            t(['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>']),
            t(['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
                `<sheets><sheet name="${xmlEsc(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`]),
            t(['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
                '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>']),
            t(['xl/styles.xml', STYLES_XML]),
            t(['xl/worksheets/sheet1.xml', sheetXml(opts.rows || [], opts.widths, opts.merges)])
        ]);
    }

    const api = { build, crc32, colName };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.EduXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
