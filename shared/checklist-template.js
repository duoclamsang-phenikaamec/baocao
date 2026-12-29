export const CHECKLIST_VERSION="2026-12-26";
export const CHECKLIST_TITLE="Check list kiểm tra và đánh giá việc quản lý và sử dụng thuốc tại khoa lâm sàng";
export const CHECKLIST_STATUSES=Object.freeze(["ĐẠT","KHÔNG ĐẠT","KAD"]);
export const LEGACY_CHECKLIST_STATUSES=Object.freeze(["ĐẠT","KHÔNG ĐẠT","KHÔNG ĐÁNH GIÁ ĐƯỢC"]);
export const CHECKLIST_CRITERIA=[
  {
    "id": "med-check-20261226-01",
    "code": "1",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Tủ trực có Danh mục thuốc (DMT) được phê duyệt lưu tại tủ; thuốc thực tế khớp với DMT đã phê duyệt về tên hoạt chất, hàm lượng/nồng độ, dạng bào chế, đơn vị tính và số lượng (trường hợp chênh lệch số lượng phải có giải trình hợp lý).",
    "reference": "QT.VT03.DUOC-005 mục 5.1.1; QĐ.VT03.DUOC-17 mục 5.1.7",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-02",
    "code": "2",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Số lượng, số lô và hạn dùng của thuốc thực tế trong tủ trực khớp 100% với dữ liệu trên phần mềm (trường hợp chênh lệch phải tìm nguyên nhân, giải trình và phối hợp khoa Dược/phòng TCKT điều chỉnh kịp thời).",
    "reference": "QT.VT03.DUOC-005 mục 5.1.5, 5.1.8",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-03",
    "code": "3",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Tủ trực được khóa thường xuyên; riêng thuốc GN-HT-TC (trong tủ trực, thuốc lĩnh về cho NB hoặc chờ hoàn trả) phải bảo quản trong ngăn/tủ riêng có khóa chắc chắn, không để lẫn thuốc khác; có phân công NVYT phụ trách và chìa khóa chỉ do NVYT được phân công tiếp cận.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.1; QT.VT03.DUOC-030 bước 12; QĐ.VT03.DUOC-17 mục 5.1.6, 5.1.7",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-04",
    "code": "4",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Bàn giao tủ trực đầu và cuối mỗi tua trực (gồm chìa khóa và thuốc); đối chiếu thực tế với sổ sách hoặc tồn phần mềm, xác nhận ĐỦ/THỪA/THIẾU; chênh lệch ghi lý do và xử lý trước khi kết thúc ca; ký giao/nhận đủ.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.5; QĐ.VT03.DUOC-17 mục 5.1.7",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-05",
    "code": "5",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Theo dõi sử dụng thuốc thường trong tủ trực: Mở “Sổ bàn giao thuốc tủ trực” (tách biệt với sổ theo dõi thuốc GN-HT-TC); ghi chép đầy đủ, kịp thời và đúng theo hướng dẫn của mẫu sổ.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.5",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-06",
    "code": "6",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Tự kiểm kê tủ trực ít nhất 01 lần/tháng theo biên bản kiểm kê xuất trên phần mềm; chênh lệch được giải trình; gửi khoa Dược và phòng TCKT đúng hạn.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.7; QĐ.VT03.DUOC-17 mục 5.1.3",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-07",
    "code": "7",
    "group": "A. QUẢN LÝ TỦ TRỰC & CƠ SỐ THUỐC",
    "title": "Hộp chống sốc/xe E-trolley: có danh mục dán trên hộp/xe; đủ cơ số; tem niêm phong nguyên vẹn.",
    "reference": "QĐ.VT03.DUOC-17 mục 5.3.3, PL 03C, PL 08; QĐ.VT03.HSCC-01",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-08",
    "code": "8",
    "group": "B. ĐIỀU KIỆN BẢO QUẢN",
    "title": "Nhiệt độ, độ ẩm thực tế tại thời điểm kiểm tra đạt chuẩn: Tủ lạnh (+2°C đến +8°C); Điều kiện thường (15°C–30°C, độ ẩm ≤ 75%, thời tiết khắc nghiệt ≤ 32°C, độ ẩm ≤ 80%); Thuốc có yêu cầu riêng tuân thủ theo nhãn NSX (VD: Bảo quản ở nhiệt độ dưới 25°C).",
    "reference": "QT.VT03.DUOC-005 mục 4.1, 5.1.4.a; QĐ.VT03.DUOC-17 mục 5.1.1, PL 01",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-09",
    "code": "9",
    "group": "B. ĐIỀU KIỆN BẢO QUẢN",
    "title": "Ghi chép nhiệt độ (tủ lạnh) và nhiệt độ, độ ẩm (khu vực tủ trực) đủ 3 khung giờ/ngày (8h–9h, 15h30–16h30, 22h–23h) kể cả ngày nghỉ; trích xuất dữ liệu nhiệt ẩm kế tự ghi định kỳ ít nhất 01 lần/tháng, lưu file hoặc bản in đầy đủ.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.4.a; QĐ.VT03.DUOC-17 PL 01 mục 3",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-10",
    "code": "10",
    "group": "B. ĐIỀU KIỆN BẢO QUẢN",
    "title": "Khi nhiệt độ/độ ẩm nằm ngoài giới hạn: có ghi nhận đầy đủ thời điểm, mức sai lệch và biện pháp xử lý.",
    "reference": "QĐ.VT03.DUOC-17 mục 5.1.1, PL 01 mục 4",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-11",
    "code": "11",
    "group": "B. ĐIỀU KIỆN BẢO QUẢN",
    "title": "Tủ lạnh bảo quản thuốc có nhiệt kế theo dõi nhiệt độ; chỉ chứa thuốc (không để thực phẩm, bệnh phẩm trong tủ lạnh thuốc).",
    "reference": "QĐ.VT03.DUOC-17 PL 02",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-12",
    "code": "12",
    "group": "B. ĐIỀU KIỆN BẢO QUẢN",
    "title": "Điều kiện bảo quản đặc biệt & tránh ánh sáng: thuốc cần tránh ánh sáng được giữ trong bao bì gốc hoặc hộp/túi/ngăn kín tránh sáng, ô/kệ có nhãn “Tránh ánh sáng”.",
    "reference": "QĐ.VT03.DUOC-17 PL 01 mục (e)",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-13",
    "code": "13",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Tủ thuốc được sắp xếp khoa học theo nhóm và đúng quy ước mã màu nhãn dán.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.1, 5.1.4.b, PL 01",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-14",
    "code": "14",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Sắp xếp, sử dụng theo nguyên tắc FEFO/FIFO (ưu tiên FEFO); hộp dùng dở để phía ngoài hoặc dán nhãn làm dấu hiệu nhận biết.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.1; QĐ.VT03.DUOC-17 PL 03",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-15",
    "code": "15",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Nhãn tên thuốc trên ô/kệ/khay/hộp (bao gồm cả thuốc bảo quản trong tủ lạnh) đúng thông tin (hoạt chất, nồng độ/hàm lượng, đơn vị tính và số lượng theo DMT đã phê duyệt); nhãn in rõ ràng, dễ đọc, đúng quy ước mã màu.",
    "reference": "QT.VT03.DUOC-005 mục 5.1.4.b",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-16",
    "code": "16",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Thuốc LASA:\n- Sắp xếp cách nhau tối thiểu 1 ô (tính cả trên, dưới, trái, phải);\n- Có nhãn “LASA” trên vỉ/ống/hộp/túi chứa thuốc; và nhãn tên thuốc LASA trên ô/kệ/khay/hộp theo đúng qui định; \n- Danh mục LASA đặc thù của khoa dán tại vị trí dễ quan sát.",
    "reference": "HD.VT03.DUOC-010 mục 5.2.2; QT.VT03.DUOC-005 mục 5.1.4.b; QĐ.VT03.DUOC-17 PL 06",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-17",
    "code": "17",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Thuốc nguy cơ cao (TNCC):\n- Nhãn đỏ “Thuốc nguy cơ cao” trên từng đơn vị đóng gói nhỏ nhất, không che tên thuốc;\n- Nhãn tên ô/kệ/khay/hộp theo mã màu đỏ, thuốc đặt đúng vị trí;\n- Thuốc ức chế thần kinh cơ (nếu có) để ngăn riêng có khóa hoặc hộp riêng có nắp đậy, có nhãn cảnh báo.",
    "reference": "QĐ.VT03.DUOC-03 mục 5.2.2.1, PL 02; QĐ.VT03.DUOC-17 PL 06",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-18",
    "code": "18",
    "group": "C. SẮP XẾP, DÁN NHÃN & QUẢN LÝ NGUY CƠ",
    "title": "Điện giải đậm đặc (ĐGĐĐ):\n- Chỉ lưu trữ khi đơn vị/xe E-trolley có tên trong PL 03, đúng loại được phê duyệt; tại một thời điểm, chỉ lưu trữ thuốc ĐGĐĐ ở một nồng độ/hàm lượng để tránh nguy cơ nhầm lẫn.\n- Lưu trữ tách biệt; KCl 10% trong hộp riêng có nắp đậy hoặc ngăn/khay riêng có khóa; trên hộp/ngăn dán đồng thời “Thuốc nguy cơ cao” và “Điện giải đậm đặc”;\n- Từng ống/lọ dán “Điện giải đậm đặc”/“ĐGĐĐ”; riêng KCl 10% dán thêm “Phải pha loãng”.",
    "reference": "QĐ.VT03.DUOC-03 mục 5.3.2.1, 5.3.2.2, PL 03",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-19",
    "code": "19",
    "group": "D. SỔ SÁCH & QUẢN LÝ THUỐC GN-HT-TC",
    "title": "Sổ bàn giao thuốc GN-HT-TC tủ trực (mở sổ riêng biệt với thuốc thường) ghi đúng và đầy đủ số lượng lĩnh, sử dụng cho từng NB; bàn giao mỗi ca có chữ ký người giao và người nhận.",
    "reference": "QT.VT03.DUOC-030 bước 12; QT.VT03.DUOC-005 mục 5.1.5",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-20",
    "code": "20",
    "group": "D. SỔ SÁCH & QUẢN LÝ THUỐC GN-HT-TC",
    "title": "Thuốc GN-HT-TC dạng dung dịch dùng không hết: ghi Sổ theo dõi thuốc dư (Biểu mẫu 01); phần dư dán nhãn (tên, nồng độ, lượng dư) để khu vực riêng chờ hủy; khi hủy có Biên bản hủy (Biểu mẫu 02) ký đủ thành phần hội đồng.",
    "reference": "HD hủy thuốc GN-HT-TC dạng dung dịch dư",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-21",
    "code": "21",
    "group": "E. THUỐC ĐA LIỀU & THUỐC CỦA NGƯỜI BỆNH (NB)",
    "title": "Thuốc đa liều đã mở có nhãn sau mở nắp (ngày mở, hạn dùng sau mở – BUD, điều kiện bảo quản; ghi thêm tên và mã NB nếu dùng cho 01 NB); không có lọ quá BUD, lọ không nhãn hoặc nghi nhiễm khuẩn còn sử dụng.",
    "reference": "QT.VT03.DUOC-029 mục 5.1.1, 5.1.2; QĐ.VT03.DUOC-17 PL 06 mục IV",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-22",
    "code": "22",
    "group": "E. THUỐC ĐA LIỀU & THUỐC CỦA NGƯỜI BỆNH (NB)",
    "title": "Thuốc lĩnh về cho NB nội trú được để riêng theo từng NB (túi có phiếu thông tin NB), bảo quản đúng điều kiện; thuốc lạnh dùng cho NB để tủ lạnh, có nhãn PID, ngày bắt đầu dùng, hạn dùng, tách biệt thuốc tủ trực.",
    "reference": "QT.VT03.DUOC-027 bước 8–9; QĐ.VT03.DUOC-17 PL 03A",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-23",
    "code": "23",
    "group": "E. THUỐC ĐA LIỀU & THUỐC CỦA NGƯỜI BỆNH (NB)",
    "title": "Quản lý thuốc NB mang vào (TNBMV): Có Phiếu đề nghị sử dụng được phê duyệt đúng thẩm quyền, ghi nhận trong HSBA và Phiếu theo dõi sử dụng có chữ ký NB/người nhà; thuốc được phép dùng bảo quản riêng có nhãn PID và “TNBMV”; thuốc không dùng được niêm phong cất riêng để trả khi NB ra viện.",
    "reference": "QĐ.VT03.DUOC-12 mục 5.1, 5.2; QĐ.VT03.DUOC-17 PL 03A",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-24",
    "code": "24",
    "group": "F. HOÀN TRẢ, CẬN HẠN, HẾT HẠN & CẢNH GIÁC DƯỢC",
    "title": "Thuốc hoàn trả được trả khoa Dược trong hạn (trước 23h59 ngày làm việc tiếp theo kể từ y lệnh dừng, trước khi NB ra viện/chuyển khoa); nguyên vẹn, đúng điều kiện bảo quản; thuốc cắt lẻ trong túi zip có thông tin; không ghi tên NB lên vỏ hộp/lọ; Phiếu hoàn trả ký đủ.",
    "reference": "QT.VT03.DUOC-027 mục 5.1, 5.3, 5.4",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-25",
    "code": "25",
    "group": "F. HOÀN TRẢ, CẬN HẠN, HẾT HẠN & CẢNH GIÁC DƯỢC",
    "title": "Quản lý thuốc cận hạn: Thuốc cận hạn được dán nhãn cảnh báo “Cận hạn”; lập và gửi Báo cáo/Danh mục thuốc cận hạn về khoa Dược đúng thời hạn quy định.",
    "reference": "QT.VT03.DUOC-005 mục 4.1, 5.1.6; QĐ.VT03.DUOC-17 mục 5.1.3, PL 05",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-26",
    "code": "26",
    "group": "F. HOÀN TRẢ, CẬN HẠN, HẾT HẠN & CẢNH GIÁC DƯỢC",
    "title": "Không có thuốc hết hạn, hỏng, biến đổi cảm quan trong khu vực sử dụng; hàng hết hạn/hỏng/bị thu hồi được ngừng sử dụng ngay, cách ly tại khu vực riêng có nhãn “Hàng chờ xử lý”/“HẾT HẠN” và báo khoa Dược.",
    "reference": "QT.VT03.DUOC-033 mục 5.1.2 bước 3; QĐ.VT03.DUOC-17 mục 5.1.3",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-27",
    "code": "27",
    "group": "F. HOÀN TRẢ, CẬN HẠN, HẾT HẠN & CẢNH GIÁC DƯỢC",
    "title": "Báo cáo ADR: ADR phát hiện tại khoa (đặc biệt ADR nghiêm trọng, phản vệ) được báo BS điều trị, xử trí, ghi nhận HSBA và gửi báo cáo về khoa Dược đúng hạn (≤ 03 ngày làm việc nếu tử vong/đe dọa tính mạng/hàng loạt; ≤ 07 ngày nếu nghiêm trọng khác; ngày 20–25 hằng tháng nếu không nghiêm trọng).",
    "reference": "QT.VT03.DUOC-054 mục 5.2 bước 1–2, 5",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-28",
    "code": "28",
    "group": "F. HOÀN TRẢ, CẬN HẠN, HẾT HẠN & CẢNH GIÁC DƯỢC",
    "title": "Báo cáo bất thường chất lượng thuốc: Lập và gửi Báo cáo bất thường về chất lượng thuốc về khoa Dược đúng quy định khi phát hiện thuốc nghi ngờ kém chất lượng, biến đổi cảm quan.",
    "reference": "QT.VT03.DUOC-054 mục 5.2 bước 5; QT.VT03.DUOC-033",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-29",
    "code": "29",
    "group": "G. VẮC XIN (Chỉ áp dụng cho đơn vị lưu trữ vắc xin)",
    "title": "Bảo quản tủ lạnh vắc xin: Chỉ chứa vắc xin; xếp trong giỏ (không để cánh cửa, không chạm thành tủ); vắc xin nhạy cảm đông băng xếp đúng vị trí, có nhiệt kế và chỉ thị đông băng đặt cạnh; có hộp “Sử dụng trước”; không có vắc xin hết hạn/đã pha/VVM đổi màu cần hủy.",
    "reference": "QT.VT03.DUOC-031 PL 01, PL 05 mục 1",
    "star": false,
    "allowNA": true
  },
  {
    "id": "med-check-20261226-30",
    "code": "30",
    "group": "G. VẮC XIN (Chỉ áp dụng cho đơn vị lưu trữ vắc xin)",
    "title": "Theo dõi nhiệt độ & chỉ thị đông băng vắc xin: Nhiệt độ duy trì 2–8°C, ghi tối thiểu 3 lần/ngày kể cả ngày nghỉ; đọc và ghi chỉ thị đông băng mỗi 24 giờ; sự cố nhiệt độ được xử lý và ghi nhận theo quy định.",
    "reference": "QT.VT03.DUOC-031 PL 05 mục 3.3–3.4",
    "star": false,
    "allowNA": true
  }
];
export const CHECKLIST_GUIDANCE=[
  "Mỗi mục chỉ chọn một trong ba: ĐẠT, KHÔNG ĐẠT, hoặc KAD (không áp dụng). Không có ĐẠT MỘT PHẦN.",
  "ĐẠT khi tuân thủ 100% nội dung của mục. Chỉ cần một chi tiết không tuân thủ (một thuốc, một ngày, một hồ sơ, một lần quan sát) thì mục đó KHÔNG ĐẠT.",
  "KAD dùng khi nội dung không phát sinh tại đơn vị trong kỳ kiểm tra (ví dụ: đơn vị không lưu điện giải đậm đặc, không có vắc xin, không có NB mang thuốc vào, không có sự cố vượt ngưỡng nhiệt độ, không có thuốc GN-HT-TC dư chờ hủy, không phát sinh ca ADR hoặc thuốc nghi ngờ kém chất lượng). Mục KAD không tính vào tổng số mục áp dụng.",
  "Mọi mục KHÔNG ĐẠT phải ghi tồn tại cụ thể vào cột GHI CHÚ (tên thuốc, vị trí ô, mã NB, ngày/khung giờ…) và chuyển sang bảng “Tồn tại và biện pháp khắc phục”.",
  "Tỷ lệ tuân thủ (%) = Số mục ĐẠT / (Tổng số mục − Số mục KAD) × 100.",
  "Khi phát hiện mục KHÔNG ĐẠT, DS kiểm tra thông báo cho Trưởng đơn vị và báo cáo Trưởng khoa Dược để phối hợp khắc phục kịp thời. Đối với các tồn tại có thể xử lý ngay tại chỗ, DS kiểm tra giám sát việc khắc phục trực tiếp và ghi nhận vào cột GHI CHÚ.",
  "Cột THAM CHIẾU ghi văn bản và mục làm căn cứ đánh giá.",
  "Tần suất kiểm tra: định kỳ tối thiểu 01 lần/tháng tại mỗi khoa/trung tâm. Kiểm tra tăng cường (1–2 lần/tuần) đối với các đơn vị có tỷ lệ tuân thủ < 80% hoặc có tồn tại ảnh hưởng trực tiếp đến an toàn sử dụng thuốc ở kỳ kiểm tra trước cho đến khi khắc phục hoàn toàn.",
  "Chọn mẫu: mỗi bảng kiểm dùng cho một khoa/trung tâm; ghi rõ các tủ/khu vực đã kiểm tra ở phần đầu. Hồ sơ nhiệt độ, sổ bàn giao kiểm tra đủ 30 ngày gần nhất."
];
export const CHECKLIST_NOTE="# Đối với tủ lạnh: theo dõi và ghi chép nhiệt độ; đối với các vị trí khác ngoài tủ lạnh: theo dõi nhiệt độ và độ ẩm.";
export const CHECKLIST_REFERENCES=[
  [
    "1",
    "QT.VT03.DUOC-005",
    "Quy trình quản lý tủ trực đối với thuốc, vật tư y tế tiêu hao, hóa chất",
    "Hiện hành"
  ],
  [
    "2",
    "QĐ.VT03.DUOC-03",
    "Quy định quản lý và sử dụng thuốc nguy cơ cao",
    "Hiện hành"
  ],
  [
    "3",
    "HD.VT03.DUOC-010",
    "Hướng dẫn quản lý thuốc nhìn gần giống nhau – đọc gần giống nhau (LASA)",
    "Hiện hành"
  ],
  [
    "4",
    "QT.VT03.DUOC-027",
    "Quy trình cấp phát và hoàn trả thuốc giữa khoa Dược và khoa lâm sàng",
    "Hiện hành"
  ],
  [
    "5",
    "QT.VT03.DUOC-029",
    "Quy trình quản lý sử dụng thuốc đa liều",
    "Hiện hành"
  ],
  [
    "6",
    "QT.VT03.DUOC-030",
    "Quy trình quản lý thuốc kiểm soát đặc biệt",
    "Hiện hành"
  ],
  [
    "7",
    "QT.VT03.DUOC-031",
    "Quy trình quản lý vắc xin",
    "Hiện hành"
  ],
  [
    "8",
    "QT.VT03.DUOC-033",
    "Quy trình xử lý thuốc, vật tư y tế, hóa chất bị thu hồi, hư hỏng, đổ vỡ, hết hạn sử dụng",
    "Hiện hành"
  ],
  [
    "9",
    "QT.VT03.DUOC-054",
    "Quy trình giám sát phản ứng có hại của thuốc (ADR)",
    "Hiện hành"
  ],
  [
    "10",
    "(chưa có ký hiệu)",
    "Hướng dẫn thực hiện việc quản lý và hủy thuốc gây nghiện, thuốc hướng thần, thuốc tiền chất dạng dung dịch không sử dụng hết đơn vị đóng gói nhỏ nhất (viết tắt trong bảng: “HD hủy thuốc GN-HT-TC dạng dung dịch dư”)",
    "Hiện hành"
  ],
  [
    "11",
    "QĐ.VT03.DUOC-17",
    "Quy định bảo quản – lưu trữ – dán nhãn thuốc và hóa chất",
    "Hiện hành"
  ],
  [
    "12",
    "QĐ.VT03.DUOC-12",
    "Quy định quản lý thuốc người bệnh nội trú mang vào bệnh viện",
    "Hiện hành"
  ],
  [
    "13",
    "QĐ.VT03.HSCC-01",
    "Quy định trang bị, quản lý và chuẩn bị xe đẩy cấp cứu",
    "Hiện hành"
  ]
];
export const isCurrentChecklist=data=>data?.templateVersion===CHECKLIST_VERSION;
export function checklistTotals(results=[]){
 const pass=results.filter(r=>r.status===CHECKLIST_STATUSES[0]).length,fail=results.filter(r=>r.status===CHECKLIST_STATUSES[1]).length,na=results.filter(r=>[CHECKLIST_STATUSES[2],LEGACY_CHECKLIST_STATUSES[2],"KHÔNG ÁP DỤNG"].includes(r.status)).length,applied=pass+fail;
 return {pass,fail,na,applied,done:pass+fail+na,rate:applied?Math.round(pass/applied*1000)/10:null,criticalFail:results.some(r=>r.star)?results.filter(r=>r.star&&r.status===CHECKLIST_STATUSES[1]).length:null};
}
export function correctiveRows(results=[],saved=[]){
 return results.filter(r=>r.status===CHECKLIST_STATUSES[1]).map(r=>{const old=saved.find(a=>a.criterionId===r.id)||{};return {criterionId:r.id,code:r.code,issue:r.note||"",measure:old.measure||"",responsible:old.responsible||"",deadline:old.deadline||""};});
}
