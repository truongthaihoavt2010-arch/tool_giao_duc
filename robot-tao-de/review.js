/**
 * ĐỀ ÔN TẬP (.docx) — Robot Tạo Đề
 *
 * Đề ôn = mọi câu của đề trực tuyến + thêm 50% câu mới (làm tròn lên theo từng dạng), xáo trộn, KHÔNG có đáp án.
 * Bản giáo viên = cùng bộ câu, có đáp án, lời giải, đánh dấu câu nào thuộc đề trực tuyến (chỉ để tải về/in).
 *
 * Mô-đun thuần (không dùng DOM) để kiểm thử bằng Node; thư viện docx được truyền vào.
 */
(function (root) {
    'use strict';

    const TYPES = ['mcq', 'tf', 'fill', 'calc'];
    const TYPE_TITLES = { mcq: 'TRẮC NGHIỆM NHIỀU LỰA CHỌN', tf: 'ĐÚNG / SAI', fill: 'ĐIỀN KHUYẾT', calc: 'TÍNH TOÁN' };
    const TYPE_NOTES = {
        mcq: 'Chọn một đáp án đúng nhất.',
        tf: 'Chọn Đúng hoặc Sai cho mỗi câu.',
        fill: 'Điền từ thích hợp vào chỗ trống.',
        calc: 'Ghi kết quả vào chỗ trống (chỉ ghi số).'
    };
    const ROMAN = ['I', 'II', 'III', 'IV'];
    const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
    const EXTRA_RATIO = 0.5; // số câu đề ôn = 1.5 × đề trực tuyến

    // ---------- Đếm câu ----------
    function countByType(questions) {
        const c = { mcq: 0, tf: 0, fill: 0, calc: 0 };
        (questions || []).forEach(q => { if (q && c[q.type] !== undefined) c[q.type]++; });
        return c;
    }

    // Số câu cần soạn thêm cho từng dạng: ceil(n × 0.5)  (6 → +3 = 9; 5 → +3 = 8; 1 → +1 = 2)
    function extraCounts(questions) {
        const c = countByType(questions);
        const out = {};
        TYPES.forEach(t => { out[t] = Math.ceil(c[t] * EXTRA_RATIO); });
        return out;
    }

    const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

    // ---------- Xáo trộn có hạt giống (cùng hạt giống → cùng thứ tự, nên tạo lại đề ôn luôn giống nhau) ----------
    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffleSeeded(arr, seed) {
        const a = arr.slice();
        const rnd = mulberry32(seed);
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    // Phân bổ tổng số câu theo tỷ lệ mức độ khó của đề gốc (phương pháp phần dư lớn nhất)
    function splitByDifficulty(total, questions, normalize) {
        const norm = normalize || (d => (['Dễ', 'Trung bình', 'Khó'].includes(d) ? d : 'Trung bình'));
        const names = ['Dễ', 'Trung bình', 'Khó'];
        const have = { 'Dễ': 0, 'Trung bình': 0, 'Khó': 0 };
        (questions || []).forEach(q => { have[norm(q.difficulty)]++; });
        let w = names.map(n => have[n]);
        if (!w.reduce((a, b) => a + b, 0)) w = [4, 4, 2];
        const wt = w.reduce((a, b) => a + b, 0);
        const raw = w.map(x => x * total / wt);
        const base = raw.map(Math.floor);
        let left = total - base.reduce((a, b) => a + b, 0);
        raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
        const out = {};
        names.forEach((n, i) => { out[n] = base[i]; });
        return out;
    }

    // ---------- Ghép đề ôn: câu thật + câu thêm, xáo trộn trong từng dạng ----------
    const normKey = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();

    // Bỏ các câu thêm trùng nội dung với câu thật hoặc trùng nhau
    function dedupeExtras(real, extras) {
        const seen = new Set((real || []).map(q => normKey(q.question)));
        const out = [];
        (extras || []).forEach(q => {
            const k = normKey(q && q.question);
            if (!k || seen.has(k)) return;
            seen.add(k);
            out.push(q);
        });
        return out;
    }

    function buildList(real, extras, seed) {
        const groups = [];
        let no = 0;
        TYPES.forEach((t, ti) => {
            const items = []
                .concat((real || []).filter(q => q.type === t).map(q => ({ q, real: true })))
                .concat((extras || []).filter(q => q.type === t).map(q => ({ q, real: false })));
            if (!items.length) return;
            const shuffled = shuffleSeeded(items, (seed >>> 0) + ti * 7919 + 1);
            shuffled.forEach(it => { it.no = ++no; });
            groups.push({ type: t, items: shuffled });
        });
        return groups;
    }

    // ---------- Công thức LaTeX đơn giản → chữ thường (Word không hiển thị LaTeX) ----------
    function latexToText(s) {
        let t = String(s == null ? '' : s);
        if (!/\\[a-zA-Z]+/.test(t)) return t; // không có lệnh LaTeX: giữ nguyên (vd Excel: $A$1, ngoặc nhọn trong mã)
        const map = { times: '×', cdot: '·', div: '÷', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', pi: 'π', alpha: 'α', beta: 'β', theta: 'θ',
            infty: '∞', pm: '±', approx: '≈', rightarrow: '→', Rightarrow: '⇒', to: '→', degree: '°', circ: '°' };
        for (let i = 0; i < 3; i++) {
            t = t.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
                .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
                .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
                .replace(/\^\{([^{}]*)\}/g, '^$1')
                .replace(/_\{([^{}]*)\}/g, '_$1');
        }
        t = t.replace(/\\([a-zA-Z]+)/g, (m, name) => (map[name] !== undefined ? map[name] : name))
            .replace(/\^2/g, '²').replace(/\^3/g, '³')
            .replace(/\\[,;! ]/g, ' ')
            .replace(/\$\$?/g, '')
            .replace(/\\\(|\\\)|\\\[|\\\]/g, '')
            .replace(/[{}]/g, '');
        return t.replace(/\s{2,}/g, ' ').trim();
    }

    // ---------- Tạo tài liệu .docx ----------
    function build(docx, exam, groups, opts) {
        opts = opts || {};
        const teacher = !!opts.teacher;
        const { Document, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, Footer, PageNumber } = docx;
        const FONT = 'Times New Roman';
        const SIZE = 26;

        const run = (text, o = {}) => new TextRun({ text: String(text), font: FONT, size: o.size || SIZE, bold: o.bold, italics: o.italics, color: o.color });
        const para = (children, o = {}) => new Paragraph({
            children: Array.isArray(children) ? children : [run(children, o)],
            alignment: o.align || AlignmentType.LEFT,
            spacing: { before: o.before || 0, after: o.after === undefined ? 80 : o.after, line: 300 },
            indent: o.left ? { left: o.left, hanging: o.hanging || 0 } : undefined,
            keepNext: o.keepNext
        });

        const all = groups.reduce((a, g) => a.concat(g.items), []);
        const nReal = all.filter(i => i.real).length;
        const khoi = exam.khoi ? `Khối ${exam.khoi}` : '';
        const lop = exam.grade ? `Lớp ${exam.grade}` : '';
        const c = [];

        c.push(para(teacher ? 'BẢN GIÁO VIÊN - ĐỀ ÔN TẬP (CÓ ĐÁP ÁN)' : 'ĐỀ ÔN TẬP', { bold: true, size: 32, align: AlignmentType.CENTER, after: 120 }));
        c.push(para([run('Môn: ', { bold: true }), run(exam.subject || ''), run(khoi ? ' - ' + khoi : ''), run(lop ? ' (' + lop + ')' : '')], { align: AlignmentType.CENTER }));
        const meta = [exam.type, exam.minutes ? `${exam.minutes} phút` : '', exam.round ? `Lần ${exam.round}` : ''].filter(Boolean).join(' · ');
        if (meta) c.push(para('Bài kiểm tra: ' + meta, { align: AlignmentType.CENTER, italics: true, after: 160 }));

        if (teacher) {
            c.push(para([run('Lưu ý (chỉ dành cho giáo viên, KHÔNG phát cho học sinh): ', { bold: true, color: 'C00000' }),
                run(`bộ đề gồm ${all.length} câu: ${nReal} câu thuộc đề kiểm tra trực tuyến và ${all.length - nReal} câu do AI soạn thêm. Câu thêm cần được giáo viên kiểm tra trước khi phát đề ôn cho học sinh.`)], { after: 160 }));
        } else {
            c.push(para([run('Họ và tên: ................................................   Lớp: ................')], { after: 120 }));
            c.push(para(`Đề ôn tập gồm ${all.length} câu để em luyện tập trước bài kiểm tra. Đề không kèm đáp án: em hãy tự làm, đối chiếu với sách giáo khoa và hỏi thầy cô khi chưa chắc chắn.`, { italics: true, after: 200 }));
        }

        groups.forEach((g, gi) => {
            c.push(para(`PHẦN ${ROMAN[gi] || gi + 1}. ${TYPE_TITLES[g.type]}`, { bold: true, before: 160, after: 40, keepNext: true }));
            c.push(para(TYPE_NOTES[g.type] + ` (${g.items.length} câu)`, { italics: true, after: 100, keepNext: true }));

            g.items.forEach(it => {
                const q = it.q;
                const tag = teacher ? [run(it.real ? '  [Có trong đề trực tuyến]' : '  [Câu thêm]', { bold: true, color: it.real ? '1F6F43' : 'B45309', size: 22 })] : [];
                c.push(para([run(`Câu ${it.no}. `, { bold: true }), run(latexToText(q.question)), ...tag], { before: 60, after: 60, keepNext: true }));

                if (g.type === 'mcq') {
                    (q.options || []).forEach((opt, oi) => {
                        const correct = teacher && oi === q.correctAnswerIndex;
                        c.push(para([run(`${LETTERS[oi] || oi + 1}. `, { bold: true }), run(latexToText(opt), { bold: correct }),
                            ...(correct ? [run('  (Đáp án đúng)', { bold: true, color: '1F6F43', size: 22 })] : [])], { left: 600, hanging: 0, after: 20 }));
                    });
                } else if (g.type === 'tf') {
                    if (teacher) {
                        const idx = typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0;
                        c.push(para([run('Đáp án: ', { bold: true }), run((q.options && q.options[idx]) || (idx === 0 ? 'Đúng' : 'Sai'), { bold: true, color: '1F6F43' })], { left: 600 }));
                    } else {
                        c.push(para('☐ Đúng        ☐ Sai', { left: 600 }));
                    }
                } else if (g.type === 'fill') {
                    if (Array.isArray(q.options) && q.options.length) c.push(para('Gợi ý: ' + q.options.map(latexToText).join(' / '), { italics: true, left: 600, after: 20 }));
                    if (teacher) c.push(para([run('Đáp án: ', { bold: true }), run(latexToText(q.correctAnswerText), { bold: true, color: '1F6F43' })], { left: 600 }));
                } else if (g.type === 'calc') {
                    if (teacher) c.push(para([run('Đáp án: ', { bold: true }), run(latexToText(q.correctAnswerText), { bold: true, color: '1F6F43' })], { left: 600 }));
                    else c.push(para('Kết quả: ..............................', { left: 600 }));
                }

                if (teacher) {
                    if (q.difficulty) c.push(para([run('Mức độ: ', { bold: true, size: 22 }), run(q.difficulty, { size: 22 })], { left: 600, after: 20 }));
                    if (q.explanation) c.push(para([run('Giải thích: ', { bold: true, size: 22 }), run(latexToText(q.explanation), { size: 22 })], { left: 600, after: 80 }));
                }
            });
        });

        // Bảng đáp án tổng hợp (chỉ bản giáo viên)
        if (teacher) {
            const border = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
            const borders = { top: border, bottom: border, left: border, right: border };
            const widths = [900, 3000, 2400, 3000];
            const cell = (t, w, head) => new TableCell({
                width: { size: w, type: WidthType.DXA }, borders,
                shading: head ? { fill: 'D9E2F3', type: ShadingType.CLEAR, color: 'auto' } : undefined,
                margins: { top: 40, bottom: 40, left: 80, right: 80 },
                children: [new Paragraph({ children: [run(t, { bold: head, size: 22 })], alignment: AlignmentType.CENTER })]
            });
            const answerOf = it => {
                const q = it.q;
                if (it.q.type === 'mcq') return LETTERS[q.correctAnswerIndex] || '';
                if (it.q.type === 'tf') return (q.options && q.options[q.correctAnswerIndex]) || '';
                return latexToText(q.correctAnswerText);
            };
            c.push(para('BẢNG ĐÁP ÁN', { bold: true, before: 280, after: 100, keepNext: true }));
            c.push(new Table({
                width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
                rows: [new TableRow({ tableHeader: true, children: ['Câu', 'Đáp án', 'Mức độ', 'Thuộc đề trực tuyến'].map((t, i) => cell(t, widths[i], true)) }),
                    ...all.map(it => new TableRow({ children: [String(it.no), answerOf(it), it.q.difficulty || '', it.real ? 'Có' : 'Câu thêm'].map((t, i) => cell(t, widths[i], false)) }))]
            }));
        }

        c.push(para('--- Hết ---', { align: AlignmentType.CENTER, italics: true, before: 240 }));

        return new Document({
            creator: 'Tool Giáo dục',
            title: teacher ? 'Bản giáo viên - Đề ôn tập' : 'Đề ôn tập',
            styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
            sections: [{
                properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1417, footer: 600 } } },
                footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['Trang ', PageNumber.CURRENT], font: FONT, size: 22 })] })] }) },
                children: c
            }]
        });
    }

    // Đóng gói: trình duyệt → Blob, Node → Buffer
    async function pack(docx, doc) {
        if (typeof Blob !== 'undefined' && docx.Packer.toBlob && typeof window !== 'undefined') return docx.Packer.toBlob(doc);
        return docx.Packer.toBuffer(doc);
    }

    const api = { TYPES, countByType, extraCounts, totalExtra: q => sum(extraCounts(q)), splitByDifficulty, dedupeExtras, shuffleSeeded, buildList, latexToText, build, pack, normKey };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.ReviewDoc = api;
})(typeof window !== 'undefined' ? window : globalThis);
