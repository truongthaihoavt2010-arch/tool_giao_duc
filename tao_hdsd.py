"""Tạo HuongDanSuDung_Tool_Giao_Duc.docx (cần: pip install python-docx)."""
from pathlib import Path
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

GOC = Path(__file__).resolve().parent
ANH = GOC / "SKKN_anh_minh_chung"
doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21), Cm(29.7)
s.left_margin, s.right_margin, s.top_margin, s.bottom_margin = Cm(3), Cm(1.5), Cm(2), Cm(2)
for ten, co in (("Normal", 13), ("Heading 1", 14), ("Heading 2", 13), ("Title", 16)):
    st = doc.styles[ten]
    st.font.name, st.font.size, st.font.color.rgb = "Times New Roman", Pt(co), RGBColor(0, 0, 0)
    f = st.element.get_or_add_rPr().get_or_add_rFonts()
    for k in list(f.attrib):
        if "Theme" in k:
            del f.attrib[k]
    for k in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        f.set(qn(k), "Times New Roman")
    if ten != "Normal":
        st.font.bold = True
doc.styles["Normal"].paragraph_format.space_after = Pt(6)


def h1(t): doc.add_heading(t, 1)
def h2(t): doc.add_heading(t, 2)
def p(t): doc.add_paragraph(t)


def muc(*ds):
    for t in ds:
        dam, sep, con = t.partition("|")
        d = doc.add_paragraph(style="List Bullet")
        if sep:
            d.add_run(dam).bold = True
            d.add_run(con)
        else:
            d.add_run(t)


def buoc(*ds):
    for i, t in enumerate(ds, 1):
        d = doc.add_paragraph(f"{i}. {t}")
        d.paragraph_format.left_indent = Cm(1)
        d.paragraph_format.first_line_indent = Cm(-0.6)


def hinh(tep, chu, rong=14.5):
    d = doc.add_paragraph()
    d.alignment = WD_ALIGN_PARAGRAPH.CENTER
    d.paragraph_format.keep_with_next = True
    d.add_run().add_picture(str(ANH / tep), width=Cm(rong))
    c = doc.add_paragraph()
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.add_run(chu).italic = True


t = doc.add_paragraph("HƯỚNG DẪN SỬ DỤNG TOOL GIÁO DỤC", style="Title")
t.alignment = WD_ALIGN_PARAGRAPH.CENTER
t = doc.add_paragraph("Dành cho giáo viên · Cập nhật 15/12/2026")
t.alignment = WD_ALIGN_PARAGRAPH.CENTER

h1("1. Giới thiệu")
p("Tool Giáo dục là phần mềm của hệ sinh thái “Công cụ giáo dục”, gồm hai ứng dụng chạy trên trình duyệt:")
muc("Robot Tạo Đề: |tạo đề bằng AI hoặc từ tài liệu có sẵn, phát đề bằng link hoặc mã QR.",
    "Quản Lý Điểm (EduScore): |đọc điểm từ Google Sheets, thống kê, xếp hạng và xuất Excel theo danh sách lớp.")
p("Dữ liệu được lưu ở đâu:")
muc("Điểm học sinh: |Google Sheets của giáo viên. Trình duyệt chỉ giữ một bản sao gần nhất để hiển thị nhanh.",
    "Cấu hình, danh sách lớp và khóa API: |trình duyệt trên máy của giáo viên. Đổi máy hoặc xóa dữ liệu trình duyệt thì phải nhập lại.",
    "Đề đã đăng: |kho GitHub công khai. Không đưa thông tin riêng tư của học sinh vào đề.")
hinh("01_trang_chu.png", "Hình 1. Trang chủ")

h1("2. Cài đặt lần đầu")
h2("2.1. Mở phần mềm")
p("Nhấp đúp tệp MO_TOOL_GIAO_DUC.bat trong thư mục phần mềm, hoặc mở bản web: https://truongthaihoavt2010-arch.github.io/tool_giao_duc/")
h2("2.2. Kết nối AI (bỏ qua nếu chỉ tạo đề từ tài liệu)")
buoc("Tạo khóa API tại platform.deepseek.com, mục API Keys.",
     "Ở trang chủ, dán khóa vào ô “Cấu hình DeepSeek AI”, chọn mô hình rồi bấm Kết nối.",
     "Nếu cần AI dự phòng, nhập thêm khóa Groq hoặc OpenRouter ở trang Google Sheets của Robot Tạo Đề.")
h2("2.3. Kết nối Google Sheets")
buoc("Trong Robot Tạo Đề, vào trang Google Sheets, bấm “Sao chép mã”.",
     "Mở một Google Sheets, chọn Tiện ích mở rộng › Apps Script, xóa mã cũ, dán mã mới và bấm Lưu.",
     "Chọn Triển khai › Tùy chọn triển khai mới › Ứng dụng web. Thực thi: Tôi. Quyền truy cập: Bất kỳ ai.",
     "Sao chép URL ứng dụng web, dán vào phần mềm rồi bấm “Lưu & kiểm tra kết nối”. Phần mềm phải báo Apps Script phiên bản 4 và đã bảo vệ bằng mã đọc.")
p("Khi cập nhật mã: Triển khai › Quản lý các lần triển khai › Sửa › Phiên bản mới. Chỉ bấm Lưu hoặc Chạy thì URL vẫn dùng mã cũ. Không bấm Chạy hàm doPost và doGet.")
hinh("05_ket_noi_google_sheets.png", "Hình 2. Trang kết nối Google Sheets", 10)
h2("2.4. Nhập danh sách lớp")
p("Vào trang Quản lý lớp học, thêm lớp, bấm Danh sách rồi dán cột họ tên từ Excel. Phần mềm tự bỏ số thứ tự và tên trùng.")
hinh("04_quan_ly_lop.png", "Hình 3. Dán danh sách học sinh", 9)
h2("2.5. Kết nối GitHub (nếu muốn phát đề bằng link)")
p("Tạo một token loại fine-grained, chỉ cấp cho các kho đề thi, quyền Contents: Read and write. Dán vào trang Google Sheets › Đăng đề lên GitHub rồi bấm “Lưu & kiểm tra”. Chỉ nhập token trên phần mềm chạy ở máy tính, không nhập trên bản web.")

h1("3. Tạo đề")
buoc("Chọn môn, khối, lớp áp dụng, loại kiểm tra, thời gian, lần kiểm tra và số lần làm tối đa.",
     "Tạo bằng AI: nhập chủ đề, số câu từng dạng, tỷ lệ Dễ/Trung bình/Khó, rồi bấm “Tạo tự động bằng AI”.",
     "Hoặc tạo từ tài liệu: tải file mẫu, soạn theo mẫu (Câu 1: … A. … Đáp án đúng: …) rồi tải lên. Cách này không cần AI.",
     "Xem trước đề: kiểm tra từng câu hỏi, đáp án, lời giải và mức độ. Chỉ phát đề sau khi đã duyệt.")
p("AI có thể tạo câu hỏi hoặc đáp án sai. Giáo viên chịu trách nhiệm duyệt nội dung. Không gửi thông tin cá nhân của học sinh vào AI.")
hinh("02_robot_tao_de.png", "Hình 4. Thiết lập đề", 12.5)
hinh("03_xem_truoc_de.png", "Hình 5. Xem trước và duyệt đề")

h1("4. Phát đề và làm bài")
buoc("Trong cửa sổ Xem trước đề, chọn “Xáo trộn câu hỏi & đáp án” và “Học sinh chọn tên từ danh sách lớp” nếu cần.",
     "Bấm “Đăng lên GitHub & lấy link”, kiểm tra kho theo môn, đặt tên đề và chờ link hoạt động.",
     "Gửi link hoặc mã QR. Trong Zalo, học sinh chọn ⋯ › Mở bằng trình duyệt.",
     "Học sinh chọn lớp, chọn tên, làm bài, nộp bài và chờ dòng “Đã lưu điểm thành công”. Nếu mất mạng, bấm “Gửi lại điểm”.",
     "Kiểm tra xong, bấm “Gỡ đề”.")
hinh("07_dang_de_github_qr.png", "Hình 6. Link và mã QR của đề")

h1("5. Xem điểm và xuất báo cáo")
muc("Dashboard: |số lượt kiểm tra, điểm trung bình, bảng xếp loại theo lớp.",
    "Bảng điểm: |xem “Điểm cao nhất” hoặc “Tất cả lần nộp”; chọn một lớp và một môn để xuất Excel theo danh sách lớp.",
    "Xếp hạng, Biểu đồ: |điểm trung bình từng học sinh, phổ điểm, tỷ lệ xếp loại.",
    "Sao lưu: |tải toàn bộ dữ liệu ra CSV; nên làm ít nhất cuối mỗi học kỳ.")
p("Cách tính: lấy điểm cao nhất trong số lần làm cho phép, bỏ bài gửi trùng. Nhóm điểm nội bộ: Tốt từ 8; Khá từ 6,5; Đạt từ 5; Chưa đạt dưới 5. Nhóm điểm này không thay thế quy định đánh giá chính thức.")
hinh("11_qld_dashboard.png", "Hình 7. Dashboard Quản Lý Điểm (dữ liệu mẫu, tên học sinh hư cấu)")

h1("6. Lỗi thường gặp")
b = doc.add_table(rows=1, cols=2)
b.style = "Table Grid"
for o, x in zip(b.rows[0].cells, ("Hiện tượng", "Cách xử lý")):
    o.paragraphs[0].add_run(x).bold = True
for x in (("Không chọn được lớp trên điện thoại", "Mở link bằng trình duyệt, không mở trong khung xem trước của Zalo."),
          ("Link đề báo 404", "Chờ 1 – 2 phút rồi tải lại trang."),
          ("Tải điểm chậm hoặc lỗi", "Phần mềm tự thử lại; sau ít phút bấm Làm mới."),
          ("“Sai mã đọc dữ liệu”", "Sao chép lại mã Apps Script và triển khai Phiên bản mới (mục 2.3)."),
          ("AI báo lỗi hoặc hết tiền", "Tạo đề từ tài liệu, dùng lại đề trong “Đề của tôi”, hoặc dùng khóa AI dự phòng."),
          ("Học sinh phải tự gõ tên", "Nhập danh sách lớp, ghi đúng tên lớp ở ô Lớp áp dụng rồi xuất lại đề.")):
    for o, y in zip(b.add_row().cells, x):
        o.text = y

h1("7. Lưu ý an toàn")
muc("Giữ riêng khóa API, token GitHub và mã đọc dữ liệu; không gửi qua nhóm chat, không đưa lên kho công khai.",
    "Không đăng danh sách học sinh hoặc bảng điểm lên kho công khai.",
    "Đề có chức năng chọn tên từ danh sách sẽ chứa họ tên học sinh trong tệp. Cân nhắc trước khi đăng công khai và gỡ đề ngay khi kiểm tra xong.",
    "Chọn tên chưa xác thực danh tính. Cần giám sát và đối chiếu trước khi dùng điểm chính thức.")

ra = GOC / "HuongDanSuDung_Tool_Giao_Duc.docx"
doc.save(ra)
print("Đã tạo", ra.name)
