/**
 * Test đề ôn tập (.docx): robot-tao-de/review.js
 * Chạy: node tests/test_review.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const R = require('../robot-tao-de/review.js');
const docx = require('../robot-tao-de/lib/docx.umd.js');

let pass = 0, fail = 0;
function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (ok) pass++; else fail++;
    console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : `\n     nhận: ${JSON.stringify(actual)}\n     cần:  ${JSON.stringify(expected)}`}`);
}

// Đọc một mục trong file .docx (zip) bằng zlib có sẵn của Node
function readZipEntry(buf, name) {
    let eocd = -1;
    for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    const total = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    for (let n = 0; n < total; n++) {
        const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
        const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
        const off = buf.readUInt32LE(p + 42);
        const fname = buf.toString('utf8', p + 46, p + 46 + nlen);
        if (fname === name) {
            const lh = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
            const data = buf.slice(lh, lh + csize);
            return (method === 0 ? data : zlib.inflateRawSync(data)).toString('utf8');
        }
        p += 46 + nlen + elen + clen;
    }
    return null;
}
const textOf = buf => (readZipEntry(buf, 'word/document.xml') || '').replace(/<w:p[ >]/g, '\n<w:p ').replace(/<[^>]+>/g, '');

// ---------- Đề mẫu: 6 mcq, 2 tf, 10 fill, 1 calc ----------
const Q = (type, i, extra = {}) => Object.assign({ type, question: `Nội dung câu ${type} số ${i}?`, difficulty: ['Dễ', 'Trung bình', 'Khó'][i % 3], explanation: `Lời giải ${type} ${i}` }, extra);
const real = [
    ...[0, 1, 2, 3, 4, 5].map(i => Q('mcq', i, { options: [`Lựa chọn A${i}`, `Lựa chọn B${i}`, `Lựa chọn C${i}`, `Lựa chọn D${i}`], correctAnswerIndex: i % 4 })),
    ...[0, 1].map(i => Q('tf', i, { options: ['Đúng', 'Sai'], correctAnswerIndex: i % 2 })),
    ...Array.from({ length: 10 }, (_, i) => Q('fill', i, { question: `Điền vào ___ (${i})`, options: [`gợi ý x${i}`, `gợi ý y${i}`], correctAnswerText: `ĐÁPÁNĐIỀN${i}` })),
    Q('calc', 0, { correctAnswerText: '4242' })
];

// ---------- Số câu ----------
check('Đếm theo dạng', R.countByType(real), { mcq: 6, tf: 2, fill: 10, calc: 1 });
check('Số câu cần thêm = ceil(n/2): 6→3, 2→1, 10→5, 1→1', R.extraCounts(real), { mcq: 3, tf: 1, fill: 5, calc: 1 });
check('Tổng đề ôn = ceil(1.5n) mỗi dạng: 9 + 3 + 15 + 2', [6, 2, 10, 1].map(n => n + Math.ceil(n / 2)), [9, 3, 15, 2]);
check('5 câu → 8, 1 câu → 2, 3 câu → 5', [5, 1, 3].map(n => n + Math.ceil(n / 2)), [8, 2, 5]);
check('Đề rỗng', R.extraCounts([]), { mcq: 0, tf: 0, fill: 0, calc: 0 });

// ---------- Mức độ khó của câu thêm ----------
check('Câu thêm theo tỷ lệ mức độ của đề gốc (6 câu: 2/2/2 → thêm 3 = 1/1/1)', R.splitByDifficulty(3, real.slice(0, 6)), { 'Dễ': 1, 'Trung bình': 1, 'Khó': 1 });
check('Tổng phân bổ luôn đúng', Object.values(R.splitByDifficulty(7, real)).reduce((a, b) => a + b, 0), 7);
check('Đề không có mức độ -> mặc định 4/4/2', R.splitByDifficulty(10, []), { 'Dễ': 4, 'Trung bình': 4, 'Khó': 2 });

// ---------- Câu thêm: bỏ trùng ----------
const extras = [
    ...[0, 1, 2].map(i => Q('mcq', 100 + i, { options: ['a', 'b', 'c', 'd'], correctAnswerIndex: 1 })),
    Q('tf', 100, { options: ['Đúng', 'Sai'], correctAnswerIndex: 0 }),
    ...Array.from({ length: 5 }, (_, i) => Q('fill', 100 + i, { question: `Câu thêm điền khuyết ___ ${i}`, options: ['p', 'q'], correctAnswerText: `THÊMĐIỀN${i}` })),
    Q('calc', 100, { correctAnswerText: '777' })
];
const dd = R.dedupeExtras(real, [real[0], extras[0], extras[0], extras[1], { question: '  ' + extras[1].question.toUpperCase() + ' ' }, extras[2]]);
check('Bỏ câu thêm trùng câu thật, trùng nhau (kể cả khác hoa/thường, khoảng trắng)', [dd.length, dd.includes(real[0])], [3, false]);

// ---------- Ghép và xáo trộn ----------
const groups = R.buildList(real, extras, 12345);
const all = groups.reduce((a, g) => a.concat(g.items), []);
check('Tổng số câu đề ôn = 9 + 3 + 15 + 2 = 29', all.length, 29);
check('Đánh số liên tục 1..29', all.map(i => i.no), Array.from({ length: 29 }, (_, i) => i + 1));
check('Mọi câu thật đều có mặt đúng 1 lần', real.every(q => all.filter(i => i.q === q && i.real).length === 1), true);
check('Câu thêm đánh dấu không phải câu thật', all.filter(i => !i.real).length, 10);
check('Cùng hạt giống -> cùng thứ tự (tạo lại đề ôn không đổi)', R.buildList(real, extras, 12345).map(g => g.items.map(i => i.q.question)), groups.map(g => g.items.map(i => i.q.question)));
const g2 = R.buildList(real, extras, 999);
check('Khác hạt giống -> khác thứ tự', JSON.stringify(g2.map(g => g.items.map(i => i.q.question))) !== JSON.stringify(groups.map(g => g.items.map(i => i.q.question))), true);
check('Xáo trộn: câu thật không dồn lên đầu phần Trắc nghiệm', groups[0].items.slice(0, 6).filter(i => i.real).length < 6, true);

// ---------- LaTeX ----------
check('LaTeX: phân số, căn, nhân', R.latexToText('Tính $\\frac{1}{2} \\times \\sqrt{9}$'), 'Tính (1)/(2) × √(9)');
check('Không đụng vào ô Excel $A$1 và ngoặc nhọn', R.latexToText('Công thức =SUM($A$1:$A$9) và {x}'), 'Công thức =SUM($A$1:$A$9) và {x}');

// ---------- Tài liệu .docx ----------
(async () => {
    const exam = { subject: 'Tin học', khoi: 7, grade: '7A1, 7A2', type: 'Thường xuyên', minutes: 15, round: 1 };
    const stuBuf = await R.pack(docx, R.build(docx, exam, groups, { teacher: false }));
    const teaBuf = await R.pack(docx, R.build(docx, exam, groups, { teacher: true }));
    check('Bản học sinh là file zip hợp lệ (docx)', [Buffer.isBuffer(stuBuf), stuBuf.slice(0, 2).toString()], [true, 'PK']);
    const stu = textOf(stuBuf), tea = textOf(teaBuf);

    check('HS: có tiêu đề ĐỀ ÔN TẬP', stu.includes('ĐỀ ÔN TẬP') && !stu.includes('BẢN GIÁO VIÊN'), true);
    check('HS: đủ 29 câu', (stu.match(/Câu \d+\. /g) || []).length, 29);
    check('HS: có đủ 19 câu thật + 10 câu thêm (nội dung)', real.concat(extras).every(q => stu.includes(q.question.replace(/\s+/g, ' ').slice(0, 20))), true);
    check('HS: KHÔNG có đáp án điền khuyết / tính toán', !/ĐÁPÁNĐIỀN|THÊMĐIỀN|4242|777/.test(stu), true);
    check('HS: KHÔNG có chữ "Đáp án", "Giải thích", "Lời giải"', !/Đáp án|Giải thích|Lời giải|Mức độ/.test(stu), true);
    check('HS: không đánh dấu câu nào thuộc đề thi', !/trực tuyến\]|Câu thêm\]/.test(stu), true);
    check('HS: các phương án trắc nghiệm không đánh dấu đúng', !/Đáp án đúng/.test(stu), true);

    check('GV: có tiêu đề bản giáo viên', tea.includes('BẢN GIÁO VIÊN'), true);
    check('GV: có đáp án điền khuyết và tính toán', ['ĐÁPÁNĐIỀN3', 'THÊMĐIỀN2', '4242', '777'].every(s => tea.includes(s)), true);
    check('GV: có giải thích', tea.includes('Giải thích: Lời giải mcq 2'), true);
    check('GV: đánh dấu 19 câu thuộc đề trực tuyến và 10 câu thêm', [(tea.match(/\[Có trong đề trực tuyến\]/g) || []).length, (tea.match(/\[Câu thêm\]/g) || []).length], [19, 10]);
    check('GV: có bảng đáp án', tea.includes('BẢNG ĐÁP ÁN'), true);

    const out = path.join(require('os').tmpdir(), 'review_sample'); // xem thử bằng mắt; không ghi vào kho mã
    try {
        fs.mkdirSync(out, { recursive: true });
        fs.writeFileSync(path.join(out, 'hocsinh.docx'), stuBuf);
        fs.writeFileSync(path.join(out, 'giaovien.docx'), teaBuf);
    } catch (e) { /* file mẫu đang mở trong Word: bỏ qua, không ảnh hưởng kết quả kiểm thử */ }

    console.log(`\n📋 KẾT QUẢ: ${pass}/${pass + fail} PASS, ${fail} FAIL`);
    process.exit(fail ? 1 : 0);
})().catch(e => { console.error('LỖI:', e); process.exit(1); });
