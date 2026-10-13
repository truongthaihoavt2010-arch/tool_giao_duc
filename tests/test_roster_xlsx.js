/**
 * Kiểm thử: bảng điểm theo danh sách lớp (EduScores.rosterTable) và trình tạo .xlsx (EduXlsx)
 * Chạy: node tests/test_roster_xlsx.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../shared/scores.js');
const X = require('../shared/xlsx.js');

let pass = 0, fail = 0;
function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    ok ? pass++ : fail++;
    console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : `\n   mong đợi: ${JSON.stringify(expected)}\n   nhận được: ${JSON.stringify(actual)}`}`);
}

// ---------- Dữ liệu qua đúng bộ xử lý điểm thật ----------
const T = (d, h, m) => `${d}/10/2026 ${h}:${m}:00`;
const rows = [
    { name: 'Nguyễn Văn An', className: '7A1', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 6, date: T(5, 8, 0) },
    { name: 'Nguyễn Văn An', className: '7A1', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 9, date: T(5, 9, 0) }, // làm lại: lấy 9
    { name: 'trần  thị bình', className: '7A1', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 7, date: T(5, 8, 5) }, // gõ thường, thừa khoảng trắng
    { name: 'Le Van Cuong', className: '7A1', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 4, date: T(5, 8, 7) }, // gõ không dấu
    { name: 'Hs Gõ Sai Tên', className: '7A1', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 5, date: T(5, 8, 9) }, // không có trong danh sách
    { name: 'Nguyễn Văn An', className: '7A1', subject: 'Tin học', examTime: 'Giữa kỳ I - 45 Phút - Lần 1', score: 8, date: T(20, 8, 0) },
    { name: 'Nguyễn Văn An', className: '7A2', subject: 'Tin học', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 3, date: T(5, 8, 0) }, // lớp khác
    { name: 'Nguyễn Văn An', className: '7A1', subject: 'Toán', examTime: 'Thường xuyên - 15 Phút - Lần 1', score: 2, date: T(5, 8, 0) } // môn khác
];
const { best } = S.process(rows, { year: 'all' });
const roster = ['Nguyễn Văn An', 'Trần Thị Bình', 'Phạm Thị Dung', 'Lê Văn Cường', 'Vũ Minh Em'];
const t = S.rosterTable(best, roster, { subject: 'Tin học', className: '7A1' });

check('Cột theo thứ tự thời gian: thường xuyên rồi giữa kỳ', t.columns, ['Thường xuyên - 15 Phút - Lần 1', 'Giữa kỳ I - 45 Phút - Lần 1']);
check('Đúng thứ tự danh sách lớp', t.rows.map(r => r.name), roster);
check('Điểm cao nhất (làm lại 6 → 9), có điểm giữa kỳ', t.rows[0].scores, [9, 8]);
check('Khớp tên khác hoa/thường, khoảng trắng', t.rows[1].scores, [7, null]);
check('Em chưa làm bài: để trống (null)', t.rows[2].scores, [null, null]);
check('Khớp tên gõ không dấu', t.rows[3].scores, [4, null]);
check('Em không có bài nào: điểm TB trống', t.rows[4].avg, null);
check('Điểm TB = TB các cột đã có điểm', t.rows[0].avg, 8.5);
check('Không lẫn lớp khác / môn khác', t.rows[0].scores[0], 9);
check('Tên không khớp danh sách nằm ở phần riêng', t.extras.map(e => [e.name, e.scores]), [['Hs Gõ Sai Tên', [5, null]]]);
check('Thống kê đã làm / sĩ số', [t.done, t.total], [[3, 1], 5]);

// Khóa không dấu mơ hồ: hai em chỉ khác dấu -> không đoán, đưa vào phần riêng
const amb = S.rosterTable([{ name: 'Le Van Cuong', className: '7A1', subject: 'Tin học', hinhThuc: 'X', score: 5, time: 1 }],
    ['Lê Văn Cường', 'Lê Văn Cương'], { subject: 'Tin học', className: '7A1' });
check('Hai em chỉ khác dấu: không đoán bừa', [amb.rows.map(r => r.scores[0]), amb.extras.length], [[null, null], 1]);
const ambExact = S.rosterTable([{ name: 'Lê Văn Cương', className: '7A1', subject: 'Tin học', hinhThuc: 'X', score: 7, time: 1 }],
    ['Lê Văn Cường', 'Lê Văn Cương'], { subject: 'Tin học', className: '7A1' });
check('Gõ đúng dấu vẫn khớp đúng em', ambExact.rows.map(r => r.scores[0]), [null, 7]);

check('Lớp không có dữ liệu', S.rosterTable(best, roster, { subject: 'Tin học', className: '9A9' }).columns, []);
check('Danh sách rỗng, bỏ dòng trống', S.rosterTable(best, ['', '  ', 'Nguyễn Văn An'], { subject: 'Tin học', className: '7A1' }).rows.length, 1);

// ---------- Tệp .xlsx ----------
function unzip(buf) { // đọc zip dạng "không nén" theo thư mục trung tâm, kiểm tra CRC
    const files = {};
    let eocd = buf.length - 22;
    const count = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    for (let i = 0; i < count; i++) {
        const crc = buf.readUInt32LE(p + 16), size = buf.readUInt32LE(p + 24);
        const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32);
        const off = buf.readUInt32LE(p + 42);
        const name = buf.slice(p + 46, p + 46 + nameLen).toString('utf8');
        const dataStart = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
        const data = buf.slice(dataStart, dataStart + size);
        files[name] = { text: data.toString('utf8'), crcOk: X.crc32(new Uint8Array(data)) === crc };
        p += 46 + nameLen + extra + comment;
    }
    return files;
}

const xl = Buffer.from(X.build({
    name: 'Lớp 7A1',
    rows: [
        [{ v: 'BẢNG ĐIỂM <7A1> & "Tin"', s: 'title' }],
        [],
        [{ v: 'STT', s: 'head' }, { v: 'Họ và tên', s: 'head' }, { v: 'Điểm', s: 'head' }],
        [{ v: 1, s: 'num' }, { v: '=1+1', s: 'body' }, { v: 9.5, s: 'num' }],
        [{ v: 2, s: 'num' }, { v: 'Em trống', s: 'body' }, { v: null, s: 'num' }]
    ],
    widths: [6, 30, 10], merges: ['A1:C1']
}));
const f = unzip(xl);
check('Có đủ các phần của tệp xlsx', Object.keys(f).sort(),
    ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
check('CRC mọi phần đúng', Object.values(f).every(x => x.crcOk), true);
const sheet = f['xl/worksheets/sheet1.xml'].text;
check('Ký tự đặc biệt được escape', sheet.includes('BẢNG ĐIỂM &lt;7A1&gt; &amp; &quot;Tin&quot;'), true);
check('"=1+1" là chữ, không phải công thức', !sheet.includes('<f>') && sheet.includes('>=1+1</t>'), true);
check('Số giữ là số', sheet.includes('<v>9.5</v>'), true);
check('Ô trống có viền, không có giá trị', sheet.includes('<c r="C5" s="5"/>'), true);
check('Có ô gộp tiêu đề', sheet.includes('<mergeCell ref="A1:C1"/>'), true);
check('Tên trang tính', f['xl/workbook.xml'].text.includes('name="Lớp 7A1"'), true);
check('Tên cột Excel: A, Z, AA, AB', [0, 25, 26, 27].map(X.colName), ['A', 'Z', 'AA', 'AB']);
check('Cùng dữ liệu cho cùng tệp (không phụ thuộc giờ)',
    Buffer.compare(xl, Buffer.from(X.build({
        name: 'Lớp 7A1', rows: [
            [{ v: 'BẢNG ĐIỂM <7A1> & "Tin"', s: 'title' }], [],
            [{ v: 'STT', s: 'head' }, { v: 'Họ và tên', s: 'head' }, { v: 'Điểm', s: 'head' }],
            [{ v: 1, s: 'num' }, { v: '=1+1', s: 'body' }, { v: 9.5, s: 'num' }],
            [{ v: 2, s: 'num' }, { v: 'Em trống', s: 'body' }, { v: null, s: 'num' }]
        ], widths: [6, 30, 10], merges: ['A1:C1']
    }))), 0);

try {
    const out = path.join(os.tmpdir(), 'roster_sample');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'mau.xlsx'), xl);
} catch (e) { /* bỏ qua */ }

console.log(`\n📋 KẾT QUẢ: ${pass}/${pass + fail} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
