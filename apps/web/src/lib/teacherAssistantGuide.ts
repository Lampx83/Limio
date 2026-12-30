// Kho hướng dẫn cho trợ lý Limio ("làm sao để...?"). Module thuần: các mục hướng dẫn ngắn theo tính năng và hàm chọn
// vài mục liên quan tới câu hỏi để đưa vào prompt (không gửi cả kho mỗi lượt).
//
// NGUỒN: docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md, đã đối chiếu với mã nguồn. Đổi giao diện thì sửa tệp đó trước rồi
// sửa mục tương ứng ở đây. Quy ước viết: thầy/cô, câu đủ chủ ngữ và vị ngữ, tên nút ghi đúng như trên màn hình (kể cả
// khi còn tiếng Anh như "Publish") để giảng viên tìm được. Chỉ viết điều đã kiểm chứng; chỗ chưa chắc thì để trống,
// trợ lý sẽ dặn giảng viên mở trang và làm theo hướng dẫn trên màn hình.

export interface GuideEntry {
  id: string;
  title: string;
  /** Từ khoá (không dấu hoặc có dấu đều được so khớp sau khi bỏ dấu) giúp chọn mục khi giảng viên hỏi. */
  keywords: string[];
  /** Mã điểm đến trong danh mục để trợ lý gắn nút "Mở ngay". */
  destinationIds: string[];
  body: string;
  /** Vài tình huống thực tế dùng tính năng này (khi nào, với lớp nào) để trợ lý gợi ý ngữ cảnh áp dụng. Không bịa chức năng. */
  useCases: readonly string[];
}

export const GUIDES: readonly GuideEntry[] = [
  {
    id: "tao-khoa-hoc",
    title: "Tạo khoá học",
    keywords: ["tạo khoá", "khoá học mới", "soạn khoá", "elearning", "e-learning", "xuất bản", "publish", "công khai", "khoá nháp", "giá khoá"],
    destinationIds: ["new_course", "my_courses"],
    body: `Vào "Khoá học của tôi" rồi bấm "+ Tạo khóa học" (giảng viên chưa có khoá thì bấm "+ Tạo khoá đầu tiên" ở trang chủ). Biểu mẫu có Tiêu đề và Mô tả bắt buộc, cùng Level, Ngôn ngữ, Category và nhóm "Ai vào được khoá này" (mở cho mọi người tự đăng ký, hoặc chỉ vào bằng link mời lớp). Bấm "Tạo và tiếp tục", hệ thống dựng sẵn 3 chương, mỗi chương 3 bài học tên "Module 1" và "Bài học 1" rồi mở tab Nội dung; thầy/cô nhớ đổi tên hoặc xoá các bài mẫu này vì hệ thống không kiểm tra khoá rỗng khi xuất bản. Khoá là bản nháp cho tới khi bấm nút "Publish" ở đầu trang; trước đó học viên không thấy. Tab Tổng quan là bản tóm tắt, bấm "Sửa" để đổi giá (mặc định tiền đồng, để trống là miễn phí) và bật ô "Công khai" cho phép xem không cần đăng nhập, ô này chỉ có tác dụng sau khi đã xuất bản. Khoá có các tab Tổng quan, Nội dung, Lớp học, Học viên, Grade, Gamification.`,
    useCases: [
      `Đầu học kỳ, thầy/cô dựng khoá nháp cho môn mới, thêm dần bài học theo từng tuần rồi mới xuất bản khi đã đủ nội dung tuần đầu.`,
      `Muốn thử một chuyên đề ngắn cho vài lớp, thầy/cô tạo một khoá riêng chỉ vào được bằng link mời lớp.`,
    ],
  },
  {
    id: "noi-dung-khoa",
    title: "Chương, bài học và các khối nội dung",
    keywords: ["chương", "module", "bài học", "lesson", "nội dung", "video", "pdf", "tài nguyên", "hoạt động", "thêm bài", "file đính kèm", "markdown", "scorm", "h5p", "xem như học viên", "chế độ học viên", "chế độ người học", "chế độ của người học", "góc nhìn học viên", "học viên nhìn thấy"],
    destinationIds: ["my_courses"],
    body: `Trong khoá, vào tab "Nội dung". Thêm chương bằng ô nhập tên rồi bấm "Tạo"; mỗi chương có nút "+ Thêm lesson". Chương không kéo thả được, muốn đổi thứ tự thì sửa số ở ô "Order" của chương. Mở một bài học rồi bấm "+ Thêm hoạt động/tài nguyên" để chọn khối: "Văn bản — AI hỗ trợ" (tạo bài từ tài liệu, xem mục riêng), Richtext editor (soạn trực tiếp), "Ghi chú giảng viên" (chỉ giảng viên thấy), Markdown gõ tay, Video (liên kết YouTube, Vimeo... hoặc tải tệp tối đa 100 MB), "Audio (bài nghe)", "Từ vựng (bảng từ)", "Hội thoại", PDF (tối đa 50 MB), "File đính kèm" (tải lên tối đa 10 MB hoặc dán link), Link ngoài, Embed, HTML tự tải lên, và các hoạt động Quiz, Assignment, SCORM, H5P, LTI. Các khối trong bài kéo thả để đổi thứ tự. Menu "⋮" của bài có "Hiện bài này", "Khoá nội dung", "Cho xem thử", Nhân bản, Chuyển lên xuống, Chuyển sang module khác và Xóa bài học. Chưa có khối nhập Markdown riêng; muốn đưa văn bản sẵn có vào bài thì dùng "Văn bản — AI hỗ trợ". Để xem như học viên: nút "Xem trước" cạnh tiêu đề "Modules" mở cả khoá đúng như học viên thấy; khi đang mở một bài, nút "Xem như học viên" cạnh tên bài mở riêng bài đó ở tab mới, trang soạn giữ nguyên. Bài đang ẩn thì nút này mờ đi vì học viên cũng không thấy bài, bật lại ở "Hiện bài này". Trang bài nộp và trang chấm không có nút này, thầy/cô quay về bài học để xem.`,
    useCases: [
      `Trước buổi học, thầy/cô thêm khối Video hoặc PDF vào đúng bài để học viên xem trước ở nhà.`,
      `Thầy/cô dùng khối Ghi chú giảng viên để ghi lại các ý định nhấn mạnh trong buổi giảng mà học viên không nhìn thấy.`,
    ],
  },
  {
    id: "bai-hoc-tu-tai-lieu",
    title: "Tạo bài học từ tài liệu bằng AI (Văn bản — AI hỗ trợ)",
    keywords: ["văn bản ai", "ai hỗ trợ", "tạo bài từ tài liệu", "biến tài liệu", "tài liệu thành bài", "soạn bài học", "viết bài học", "dàn ý bài học", "định dạng bằng ai", "mẫu bài", "bố cục bài", "tạo bài học", "bài học từ tài liệu", "từ tài liệu", "tài liệu word", "word bằng ai", "ai viết bài"],
    destinationIds: ["my_courses"],
    body: `Trong bài học, bấm "+ Thêm hoạt động/tài nguyên" rồi chọn "Văn bản — AI hỗ trợ"; Limio mở trang "Tạo bài từ tài liệu" có ba bước Tài liệu, Dàn ý, Bài học. Mỗi tài liệu chỉ ra một bài học (tối đa 4.000 từ, dài hơn thì thầy/cô tự chia tệp). Tệp Word hoặc .md không qua AI và không có bước dàn ý: bấm "Đưa vào bài học", tệp vào thẳng bài giữ nguyên tiêu đề, bảng, ảnh, danh sách như trong tệp, rồi xem trước và bấm "Áp dụng vào bài học". AI chỉ chạy khi thầy/cô bấm (tốn lượt hỏi AI): "Thêm Mục tiêu và Tổng kết" cho cả bài, hoặc bấm vào một đoạn rồi chọn "Viết ngắn hơn", "Dễ hiểu hơn", "Thêm ví dụ" hay "Sửa chính tả"; thầy/cô bấm "Dùng bản này" thì mới đổi. PDF, .txt hoặc dán văn bản đi theo ba bước sau. Bước một: chọn tệp (tối đa 10 MB) hoặc dán văn bản (ít nhất 200 ký tự; PDF chụp ảnh không đọc được chữ), chọn "Mẫu bài" rồi bấm "Đọc tài liệu và lập dàn ý". Bước hai: sửa dàn ý (tên bài, mục tiêu, từng mục và ý chính, kéo thả đổi thứ tự), chọn "Cách viết" là "Giữ nguyên lời" hoặc "Biên tập cho mạch lạc", tick "Tôi đã xem dàn ý" rồi bấm "Chốt dàn ý". Bước ba: bấm "Tạo bài", xem trước rồi bấm "Áp dụng vào bài học". Bài chỉ tới học viên khi thầy/cô bấm Áp dụng. Sau đó trình soạn có "Nhờ AI" sửa từng mục, "Lịch sử phiên bản" và nút "Giao diện" đổi bảng màu, kiểu chữ. Mỗi lần tạo tốn lượt hỏi AI.`,
    useCases: [
      `Có sẵn giáo trình Word của năm trước, thầy/cô tải lên để Limio dựng nhanh thành các bài học có mục tiêu và tổng kết.`,
      `Cần bài ôn tập cuối kỳ thì thầy/cô chọn mẫu Bài ôn tập để có ý chính cần nhớ và câu hỏi tự kiểm tra.`,
    ],
  },
  {
    id: "lich-day-lop",
    title: "Lịch dạy của lớp: đặt lịch, huỷ buổi, dạy bù",
    keywords: ["lịch dạy", "lịch học", "thời khoá biểu", "thời khóa biểu", "buổi học", "đặt lịch", "huỷ buổi", "hủy buổi", "nghỉ buổi", "dạy bù", "đổi phòng", "đổi giờ", "xếp lịch", "lịch lớp"],
    destinationIds: ["teaching_schedule", "my_courses"],
    body: `Mục "Lịch dạy" trong menu LMS (và "Giáo trình") chỉ hiện khi tính năng trung tâm được bật cho tài khoản; chưa thấy thì nhờ quản trị nền tảng đặt loại của trường là trung tâm. Bấm "Lịch dạy" để xem các buổi của mọi lớp thuộc khoá thầy/cô đang dạy dưới dạng lịch như ở trang chủ: đổi giữa "Tuần" và "Tháng", lật bằng "Trước" và "Sau", bấm một ngày để xem các buổi trong ngày, rồi bấm một buổi để mở trang điểm danh của buổi đó. Đặt lịch cho một lớp: trong khoá, vào tab "Lớp học", bấm một dòng lớp để mở rộng (có dòng tóm tắt lịch) rồi bấm nút "Lịch dạy"; trang lớp mở ở tab "Lịch dạy". Điền "Ngày bắt đầu", "Tổng số buổi" và các khung giờ lặp hằng tuần (thứ, giờ bắt đầu, số phút, phòng, giáo viên dự kiến), thêm khung bằng "+ Thêm khung giờ" hoặc bỏ bằng "Bỏ khung này", rồi bấm "Áp dụng lịch" để hệ thống sinh các buổi. Áp dụng lại chỉ sinh lại những buổi chưa diễn ra; buổi đã dạy, đã huỷ, dạy bù hay đã sửa riêng thì giữ nguyên. Mỗi buổi có nút "Sửa" (đổi giờ, thời lượng, phòng, giáo viên dự kiến) và "Huỷ buổi" (hỏi lý do); huỷ một buổi thì các buổi sau tự đánh lại số thứ tự. "+ Thêm buổi dạy bù" thêm một buổi ngoài kế hoạch, có thể gắn với một buổi đã huỷ. Trùng giáo viên hoặc phòng giữa các lớp chỉ bị cảnh báo, vẫn lưu. Học viên xem lịch ở mục "Lịch học" trong menu của họ, buổi đã huỷ vẫn hiện kèm lý do; bấm một ngày thì buổi có giáo án hiện khối "Bài của buổi" để học viên mở thẳng bài (không có bài ẩn hay ghi chú giảng viên).`,
    useCases: [
      `Thầy/cô mở lớp mới học thứ ba và thứ năm 18:30, đặt lịch một lần để có đủ 24 buổi thay vì tạo từng buổi.`,
      `Buổi thứ năm tuần này nghỉ vì mưa bão, thầy/cô huỷ buổi kèm lý do rồi thêm một buổi dạy bù vào chiều thứ bảy.`,
    ],
  },
  {
    id: "dieu-phoi-lich",
    title: "Điều phối lịch: bảng phát sóng các buổi và lớp của trung tâm",
    keywords: ["điều phối lịch", "bảng điều phối", "lịch phát sóng", "lịch cả trung tâm", "lớp nào đang diễn ra", "trùng phòng", "trùng giáo viên", "chưa có giáo viên", "phòng nào trống", "giáo viên nào rảnh", "vòng đời lớp", "lớp sắp kết thúc"],
    destinationIds: ["schedule_board", "teaching_schedule"],
    body: `Mục "Điều phối lịch" trong menu LMS (chỉ hiện khi tính năng trung tâm được bật; quản trị trường mở ở trang "Điều phối lịch" của quản trị đơn vị) vẽ lịch như bảng phát sóng: trục ngang là thời gian, vạch hồng là bây giờ và tự chạy, mỗi khối ngang là một buổi học. Bấm "Ngày", "Tuần" hoặc "Kỳ" để đổi mức xem: "Ngày" cho thấy các buổi hôm nay, "Tuần" cho cả tuần, "Kỳ" cho cả vòng đời mỗi lớp từ buổi đầu đến buổi cuối kèm "Đã dạy 7/24"; bấm "Hôm nay" để quay về hiện tại. Ba số "đang học", "sắp tới", "cần chú ý" nằm ngay trên đầu. Ở "Nhóm theo", mặc định là "Trình độ" (mỗi dòng một trình độ như HSK 1, HSK 2); chọn "Phòng", "Giáo viên" hoặc "Lớp" để xem ai chiếm phòng nào hoặc ai đang rảnh. Ô "Tìm lớp…" và nút "Bộ lọc" giúp thu hẹp theo lớp hoặc giáo viên. Khối có biểu tượng cảnh báo là buổi cần chú ý như chưa có giáo viên, trùng phòng, giáo viên chưa bắt đầu hoặc đã dạy mà chưa điểm danh; bấm "cần chú ý" để chỉ xem các buổi đó. Bấm một khối để xem chi tiết, rồi bấm "Mở buổi" để điểm danh, huỷ hoặc đổi giờ. Bảng chỉ để xem, chưa kéo thả đổi giờ được.`,
    useCases: [
      `Thầy/cô quản lý trung tâm mở "Điều phối lịch" vào đầu buổi tối để xem lớp nào đang diễn ra và buổi nào chưa có giáo viên.`,
      `Thầy/cô muốn xếp thêm một lớp học thứ bảy nên chuyển "Nhóm theo" sang "Phòng" để tìm phòng còn trống và tránh trùng phòng.`,
    ],
  },
  {
    id: "phan-phoi-chuong-trinh",
    title: "Phân phối chương trình: bài theo buổi cho mọi lớp của khoá",
    keywords: ["phân phối chương trình", "bài theo buổi", "chia bài", "chia bài theo số buổi", "giáo án cả khoá", "nhiều lớp cùng khoá", "lịch dạy có bài", "buổi nào học bài nào", "kế hoạch cả khoá"],
    destinationIds: ["pack_library", "teaching_schedule"],
    body: `Khi một khoá có nhiều lớp, thầy/cô soạn một lần bảng "buổi nào học bài nào" ở mục "Giáo trình" trong menu LMS (hiện khi tài khoản đã bật tính năng trung tâm): trang liệt kê các khoá của thầy/cô, bấm "Phân phối chương trình" ở thẻ khoá để mở bảng. Cách nhanh nhất: nhập "Số buổi" rồi bấm "Chia bài theo số buổi"; Limio lấy mọi bài đang hiện của khoá theo đúng thứ tự và chia đều cho các buổi (ví dụ 48 bài cho 24 buổi thì mỗi buổi 2 bài). Sau đó chỉnh tay từng thẻ "Buổi N": đặt "Chủ đề buổi (không bắt buộc)", "Thêm bài", đổi thứ tự bằng mũi tên, bỏ bài bằng dấu X, "Bỏ buổi" hoặc "Thêm buổi"; xong bấm "Lưu phân phối". Bảng chỉ có hiệu lực sau khi lưu. Từ đó buổi số N của mọi lớp trong khoá tự hiện các bài của "Buổi N" ở lịch dạy của giáo viên (kể cả giáo viên chỉ dạy), ở lịch học của học viên, trong tổng kết gửi lớp và nhận xét sau buổi. Buổi nào thầy/cô đã chỉnh riêng bằng nút "Kế hoạch" ở trang lớp thì giữ bài đã chọn; bấm "Đặt lại theo giáo trình" ở buổi đó để quay về bảng. Lưu lại bảng không làm đổi các buổi đã kết thúc. "Xoá phân phối" đưa khoá về cách cũ (chương số N là giáo án của buổi N, nếu khoá có). Ở trang lớp, tab "Lịch dạy" có nút "Sửa phân phối chương trình" để quay lại bảng. Chỉ chủ khoá và đồng giảng viên sửa được bảng; giáo viên chỉ dạy chỉ xem.`,
    useCases: [
      `Trung tâm có năm lớp cùng học khoá HSK 3, mỗi lớp một giáo viên; thầy/cô chia 48 bài cho 24 buổi một lần thay vì soạn kế hoạch cho từng buổi của từng lớp.`,
      `Giữa khoá thầy/cô muốn thêm một buổi ôn tập trước bài kiểm tra; thầy/cô thêm bài ôn vào buổi đó trong bảng, các buổi đã dạy xong vẫn giữ nguyên.`,
    ],
  },
  {
    id: "ke-hoach-giang-day",
    title: "Kế hoạch giảng dạy: thêm bài vào từng buổi",
    keywords: ["kế hoạch giảng dạy", "kế hoạch buổi", "thêm bài vào buổi", "giáo án buổi", "bài của buổi", "chủ đề buổi", "soạn giáo án", "gắn bài", "buổi dạy bù", "khoá tự tạo"],
    destinationIds: ["teaching_schedule", "my_courses"],
    body: `Sau khi lớp có lịch, ở trang lớp (tab "Lớp học", bấm "Lịch dạy" của lớp) mỗi buổi chưa huỷ có nút "Kế hoạch". Bấm vào thì soạn ngay dưới dòng buổi: "Thêm bài" mở cây chương và bài của khoá (có ô tìm, chọn nhiều bài một lần, bài đã có hiện "đã có"), mũi tên lên xuống đổi thứ tự, dấu X bỏ một bài, ô "Chủ đề buổi (không bắt buộc)" đặt tên cho buổi; xong bấm "Lưu kế hoạch". Khoá đã có phân phối chương trình (mục "Giáo trình" trong menu) thì mỗi buổi đã có sẵn bài của dòng cùng số buổi; khoá sao từ giáo trình mà chưa có bảng thì là bài của chương cùng số buổi (cả hai đều mang nhãn "Theo giáo trình"); lần đầu sửa, Limio chép danh sách đó thành danh sách riêng của buổi (nhãn "Đã tuỳ chỉnh") rồi mới thêm hoặc bớt, và bỏ hết bài thì buổi trống chứ không quay về giáo trình. Muốn quay về thì bấm "Đặt lại theo giáo trình". Khoá tự tạo (không có chương đánh số buổi) cũng gắn bài vào buổi được, kể cả buổi dạy bù. Danh sách gắn theo buổi nên huỷ hay thêm buổi không làm lệch. Một bài chỉ một lần trong một buổi nhưng được ở nhiều buổi, tối đa 30 bài mỗi buổi. Chỉ chủ khoá và đồng giảng viên sửa được; người chỉ dạy chỉ xem. Buổi đã kết thúc hoặc đã huỷ thì khoá. Tổng kết gửi lớp, nhận xét và lịch của học viên đều lấy từ kế hoạch này.`,
    useCases: [
      `Trung tâm tự soạn khoá, thầy/cô lập lịch xong rồi mở "Kế hoạch" của từng buổi để chọn đúng các bài sẽ dạy tuần đó.`,
      `Tuần này lớp học chậm, thầy/cô thêm bài ôn tập vào buổi sau và bỏ bớt bài mới để giữ nhịp cho cả lớp.`,
    ],
  },
  {
    id: "doi-chieu-lich-day",
    title: "Bắt đầu buổi và đối chiếu lịch dạy",
    keywords: ["bắt đầu buổi", "check-in", "check in", "giờ vào", "dạy thay", "đi trễ", "kết thúc sớm", "đối chiếu lịch", "dạy bù", "quên bấm", "không check-in"],
    destinationIds: ["teaching_reconcile", "teaching_schedule"],
    body: `Mở trang điểm danh của buổi (từ "Lịch dạy"), khối "Bắt đầu buổi" nằm ngay dưới tiêu đề. Người có tên trong khoá bấm "Bắt đầu buổi" từ 30 phút trước giờ học đến hết giờ học; người bấm đầu tiên được ghi, bấm lại không ghi đè. Nếu người bấm khác giáo viên dự kiến thì buổi hiện nhãn "Dạy thay". Khối còn hiện "Đúng giờ", "Trễ" hoặc "Kết thúc sớm" khi lệch quá ngưỡng (mặc định 15 phút), và "Không check-in" khi buổi qua giờ mà không ai bấm. Bấm "Kết thúc buổi" thì ghi luôn giờ ra. Thầy/cô xem các buổi của chính mình ở "Đối chiếu lịch dạy của tôi" (liên kết ở đầu trang "Lịch dạy"). Quản trị trường mở mục "Đối chiếu lịch dạy" trong menu quản trị trường để xem cả trường theo tuần ở bảng "Theo giáo viên" và danh sách "Từng buổi", đổi số phút ở ô "Ngưỡng lệch giờ", và bổ sung giờ dạy khi giáo viên quên bấm: bấm một buổi, điền "Lý do bổ sung (bắt buộc)" rồi bấm "Lưu giờ dạy". Buổi đã kết thúc mà chưa điểm danh học viên nào có nhãn "Chưa điểm danh". Đây là đối chiếu với lịch để xếp dạy bù, không phải chấm công hay xếp hạng.`,
    useCases: [
      `Thầy/cô vào lớp, bấm "Bắt đầu buổi" trên điện thoại để trung tâm biết buổi đã diễn ra đúng giờ.`,
      `Thầy/cô quản trị trung tâm cuối tuần mở "Đối chiếu lịch dạy" để xem buổi nào dạy thay hoặc chưa ai bắt đầu, rồi xếp dạy bù cho học viên.`,
    ],
  },
  {
    id: "giao-trinh-dung-san",
    title: "Giáo trình dựng sẵn và giáo án theo từng buổi",
    keywords: ["giáo trình", "giáo trình dựng sẵn", "giáo án", "giáo án từng buổi", "soạn sẵn", "dạy ngay", "tiếng trung sơ cấp", "bản mới", "cập nhật giáo trình", "hôm nay dạy gì", "mẫu khoá học"],
    destinationIds: ["pack_library", "teaching_schedule"],
    body: `Vào menu LMS, mục "Giáo trình" (chỉ hiện khi tính năng trung tâm được bật), kéo xuống khối "Giáo trình dựng sẵn" ở cuối trang (chỉ có khi thư viện có giáo trình) để xem các giáo trình đã soạn sẵn giáo án từng buổi (từ vựng, hội thoại, quiz, bài tập về nhà và ghi chú dành cho giáo viên). Bấm "Xem trước" để xem từng buổi gồm những bài nào, rồi bấm "Dùng giáo trình này": Limio sao cả giáo trình về thành một khoá nháp của thầy/cô, bản gốc không bị ảnh hưởng và thầy/cô sửa bản sao thoải mái. Khoá sao về còn là bản nháp: thầy/cô xem lại nội dung, bấm "Publish", rồi vào tab "Lớp học" để tạo lớp và đặt "Lịch dạy" cho lớp; buổi học số N sẽ tự hiện giáo án của buổi N kèm các bài để mở nhanh, và giáo án đi theo số thứ tự buổi nên huỷ hay dạy bù không làm lệch. Nếu lịch ít buổi hơn giáo án hoặc nhiều buổi hơn giáo án, trang lớp báo rõ. Ghi chú giảng viên trong giáo trình chỉ thầy/cô thấy, học viên không bao giờ thấy. Khi giáo trình gốc ra bản mới, lớp đang dạy không bị đổi; trang lớp hiện thông báo kèm nút "Cập nhật các buổi chưa dạy", và chỉ những buổi chưa dạy, chưa có học viên làm bài mới được thay bằng bản mới. Việc soạn và phát hành giáo trình do quản trị Limio làm; Limio chưa có chức năng để trung tâm tự đóng gói giáo án của mình thành giáo trình dùng lại.`,
    useCases: [
      `Trung tâm mở lớp Tiếng Trung sơ cấp mới, thầy/cô chọn giáo trình dựng sẵn thay vì soạn từng buổi từ đầu, rồi chỉ chỉnh vài bài cho hợp học viên.`,
      `Trước buổi học, thầy/cô mở lịch dạy để xem hôm nay dạy bài nào và bấm vào bài để mở ngay.`,
    ],
  },
  {
    id: "diem-danh-hoc-vien",
    title: "Điểm danh học viên theo buổi và theo dõi chuyên cần",
    keywords: ["điểm danh", "có mặt", "vắng", "đi muộn", "vắng có phép", "chuyên cần", "bỏ học", "ai nghỉ", "sĩ số buổi", "danh sách lớp buổi"],
    destinationIds: ["teaching_schedule", "my_courses"],
    body: `Mở menu LMS, mục "Lịch dạy", bấm vào buổi cần điểm danh; hoặc trong khoá, tab "Lớp học", bấm "Lịch dạy" của lớp rồi bấm nút "Điểm danh" ở dòng của buổi. Trang điểm danh liệt kê học viên của lớp, mặc định chưa ai được đánh dấu. Bấm "Có mặt cả lớp" để đánh dấu những người chưa có trạng thái là có mặt, rồi chỉnh riêng từng người bằng bốn nút "Có mặt", "Muộn", "Vắng", "Có phép"; "+ Thêm ghi chú" cho một dòng ghi chú ngắn chỉ giáo viên thấy. Các lựa chọn riêng lẻ chỉ được ghi khi bấm "Lưu điểm danh". Điểm danh mở từ 30 phút trước giờ học và còn sửa được đến 7 ngày sau khi buổi kết thúc; buổi đã huỷ thì không điểm danh được. Ở tab "Học viên" của trang lớp, phần "Chuyên cần" cho mỗi học viên số buổi có mặt, muộn, vắng, có phép cùng tỉ lệ chuyên cần (buổi vắng có phép không tính vào tỉ lệ); học viên vắng từ hai buổi liên tiếp được nhắc ở khối cần chú ý, Limio không tự nhắn ai. Học viên chỉ thấy trạng thái của chính mình ở mục "Lịch học", không thấy ghi chú của giáo viên. Học viên đã rời lớp vẫn giữ điểm danh các buổi cũ nhưng không hiện ở các buổi sau.`,
    useCases: [
      `Đầu mỗi buổi, thầy/cô mở điện thoại, bấm "Có mặt cả lớp" rồi chỉ chỉnh vài bạn đi muộn hoặc vắng, mất chưa đến một phút.`,
      `Cuối tháng, thầy/cô xem phần "Chuyên cần" để nhắn riêng những học viên vắng liên tiếp trước khi các bạn bỏ lớp.`,
    ],
  },
  {
    id: "diem-danh-tong-hop",
    title: "Tổng hợp điểm danh cả khoá: mỗi học viên một dòng, mỗi buổi một cột",
    keywords: ["tổng hợp điểm danh", "bảng điểm danh", "điểm danh cả khoá", "xem theo từng buổi", "ai vắng", "ai có mặt", "chuyên cần cả kỳ", "kết quả điểm danh", "xuất excel điểm danh", "tải bảng điểm danh"],
    destinationIds: ["my_courses"],
    body: `Trong khoá, mở tab "Lớp học" và bấm "Tổng hợp điểm danh"; hoặc ở trang lớp, bấm "Xem theo từng buổi" cạnh phần "Chuyên cần". Bảng cho mỗi học viên một dòng, mỗi buổi một cột: ô ghi "Có mặt", "Muộn", "Vắng" hoặc "Có phép", dấu gạch là chưa điểm danh, khác với vắng. Buổi điểm danh bằng quiz, ô hiện số câu đúng trên số câu, màu nền là trạng thái. Cuối dòng là số buổi từng loại và chuyên cần; có phép và chưa điểm danh không tính vào chuyên cần. Phía trên có "Sinh viên", "Buổi", "Chuyên cần", "Cần chú ý" (vắng từ hai buổi liên tiếp) và ô "Tìm theo tên, email...". Khoá nhiều lớp thì chọn lớp ở ô lọc; "Tất cả lớp" chỉ hiện số đếm kèm cột "Lớp", không có cột buổi. Sửa tay một người: bấm vào ô rồi chọn trạng thái, bấm là lưu ngay; buổi quá 7 ngày sau giờ học, hoặc không xếp mình dạy, chỉ xem được. Bấm ngày ở đầu cột để mở trang điểm danh của buổi. Cột gồm buổi không huỷ đã bắt đầu hoặc đã được điểm danh, kể cả buổi tạo ra khi điểm danh QR. Người quản khoá thấy mọi lớp, giảng viên chỉ dạy thấy lớp mình được xếp. Bấm "Xuất Excel" để tải bảng của lớp đang chọn, đủ mọi học viên; "Tất cả lớp" thì mỗi lớp một trang tính, đủ cột buổi.`,
    useCases: [
      `Giữa kỳ, thầy/cô mở bảng tổng hợp của lớp, sắp theo cột Vắng để biết ngay bạn nào nghỉ nhiều và cần nhắc.`,
      `Trước khi chốt điểm chuyên cần, thầy/cô rà các ô còn dấu gạch và bấm vào ô để điểm danh bổ sung khi buổi còn trong hạn sửa.`,
      `Một học viên hết pin không quét được mã dù có đến lớp, thầy/cô bấm vào ô của bạn đó ở đúng buổi rồi chọn "Có mặt".`,
    ],
  },
  {
    id: "ket-qua-luyen-nghe",
    title: "Kết quả luyện nghe của từng học viên",
    keywords: ["kết quả luyện nghe", "luyện nghe", "bài nghe", "listening", "phiếu pre", "phiếu post", "checklist nghe", "chiến lược nghe", "shadowing", "dictation"],
    destinationIds: ["my_courses"],
    body: `Dành cho khoá có bài nghe ba giai đoạn (Pre, While, Post); khoá khác không có nút này. Trong khoá, mở tab "Lớp học" và bấm "Kết quả luyện nghe". Bảng cho mỗi học viên một dòng: "Bài đã xong", "Đúng lần đầu", "Hay sai ở", "Làm gần nhất", rồi mỗi bài một cột ghi số ô form đúng ở lần kiểm tra đầu tiên. Hội thoại mà học viên đã xem lời thoại trước khi kiểm tra form thì không tính vào số liệu. Người dạy nhiều lớp chọn lớp ở hàng nút phía trên. Bấm tên học viên để xem biểu đồ "Tiến bộ qua từng bài", đúng sai theo loại thông tin và phần "Từng bài": phiếu Pre, phiếu Post, lời nhắc và gợi ý chiến lược đã nhận, từng câu trả lời kèm đáp án. Bản ghi âm shadowing là riêng của học viên: thầy/cô chỉ biết đã ghi âm hay chưa, không nghe được. Trang chỉ để xem, không sửa điểm. Người quản khoá thấy mọi lớp, giảng viên chỉ dạy thấy lớp mình được xếp.`,
    useCases: [
      `Trước buổi học, thầy/cô xem cột Hay sai ở để biết cả lớp đang yếu phần số hay phần đánh vần rồi luyện lại đúng phần đó.`,
      `Một học viên than nghe mãi không tiến bộ, thầy/cô mở trang của bạn ấy, so phiếu Post với kết quả lần đầu để góp ý cách nghe.`,
    ],
  },
  {
    id: "kiem-tra-dau-vao",
    title: "Kiểm tra đầu vào và gợi ý bài theo trình độ",
    keywords: ["kiểm tra đầu vào", "placement test", "placement", "xếp trình độ", "trình độ đầu vào", "bài đầu vào", "làm lại bài đầu vào", "gợi ý bài học"],
    destinationIds: ["my_courses"],
    body: `Dành cho khoá có bài nghe ba giai đoạn (Pre, While, Post). Trước hết tạo một đề thi thử trong khoá và xuất bản đề. Sau đó mở khoá, ở tab "Tổng quan" bấm "Thiết lập kiểm tra đầu vào". Ở "Đề kiểm tra", chọn đề. Ở "Mức điểm", nhập điểm tối thiểu của từng trình độ; để trống trình độ mà đề không kiểm tra tới. Ở "Chương học theo trình độ", chọn mỗi chương thuộc trình độ nào, rồi bấm "Lưu". Học viên thấy thẻ mời ở đầu trang khoá, làm một lần, nhận trình độ và bài nên bắt đầu. Kết quả chỉ để gợi ý, mọi bài vẫn mở được. Đề đã chọn không hiện ở khối Thi thử và không luyện đề được, để không lộ đáp án. Xem kết quả cả lớp ở cột "Đầu vào" trong "Kết quả luyện nghe"; mở trang của một học viên và bấm "Cho làm lại" để bạn đó làm thêm đúng một lượt. Đổi mức điểm thì trình độ của người đã làm đổi theo.`,
    useCases: [
      `Lớp mới có bạn đã khá, có bạn mới bắt đầu, thầy/cô đặt bài kiểm tra đầu vào để mỗi bạn biết nên học từ bài nào.`,
      `Một học viên bị mất tiếng giữa chừng khi làm bài đầu vào, thầy/cô mở trang của bạn đó và bấm "Cho làm lại".`,
    ],
  },
  {
    id: "diem-danh-qr",
    title: "Điểm danh QR: mở phiên chiếu mã kèm quiz ngắn",
    keywords: ["điểm danh qr", "mã qr", "quét mã", "quét qr", "điểm danh bằng quiz", "mở điểm danh", "đại học", "chưa chia lớp", "chưa xếp lớp"],
    destinationIds: ["my_courses"],
    body: `Thầy/cô mở phiên bằng nút "Điểm danh QR": trong khoá, tab "Lớp học", bấm vào dòng lớp để mở rộng là thấy nút; nút này còn ở trang lớp, trang điểm danh của một buổi, và trong thông báo học viên chưa xếp lớp ở tab "Lớp học" (khoá chưa chia lớp: dùng cho cả khoá). Lớp đang trong giờ một buổi (mở sớm được 30 phút) thì dùng buổi đó; ngoài ra Limio tự tạo một "Buổi điểm danh" bắt đầu lúc này, không cần đặt lịch. Buổi tự tạo không tính vào số buổi của lịch; muốn ghi vào buổi dạy bù thì thêm buổi đó trong lịch dạy trước. Ở "Nguồn câu hỏi" chọn quiz trong bài học hoặc ngân hàng, tick câu hay bấm "Chọn tất cả" (1 đến 20 câu chấm tự động được), hoặc "+ Gõ câu hỏi nhanh" ngay cạnh. Quiz để dành điểm danh thì bấm "Ẩn quiz" trước, nếu không sinh viên làm trước được. "Cài đặt" gấp sẵn và không bắt buộc điền; mở ra có "Mỗi sinh viên làm (số câu)", "Thời gian làm bài (phút)", "Thời gian nhận người vào (phút)", "Số câu đúng tối thiểu" (để 0 thì nộp kịp giờ là có mặt) và "Quét lại mã khi nộp". Khoảng cho phép: làm bài 0,25 đến 15 phút, nhận người vào 1 đến 30 phút; nhập sai thì form mở "Cài đặt" và báo đúng tên ô. Để trống thời gian làm bài thì theo giờ của quiz chia theo số câu mỗi người làm (quiz không đặt giờ: 30 giây mỗi câu). Bấm "Mở điểm danh", rồi "Màn chiếu" để chiếu mã QR đổi 20 giây một lần. Sinh viên quét bằng camera điện thoại, đăng nhập, bấm "Bắt đầu", trả lời và bấm "Nộp"; họ không thấy đáp án đúng. Bắt đầu làm muộn hơn 15 phút thì ghi đi muộn. Quiz không tính vào bảng điểm.`,
    useCases: [
      `Đầu giờ ở giảng đường đông, thầy/cô chiếu mã QR kèm hai câu ôn bài trước, cả lớp điểm danh trong vài phút thay cho việc gọi tên.`,
      `Trước học kỳ, thầy/cô soạn cho mỗi bài một quiz ngắn rồi ẩn đi; đến lớp chỉ việc chọn quiz của bài hôm đó và bấm Chọn tất cả.`,
      `Khoá chưa chia lớp, học viên tự ghi danh: thầy/cô bấm Điểm danh QR ở tab Lớp học để điểm danh cho cả khoá mà không cần đặt lịch.`,
    ],
  },
  {
    id: "diem-danh-qr-theo-doi",
    title: "Điểm danh QR: theo dõi, chống gian lận, ghi vắng và giới hạn",
    keywords: ["điểm danh qr", "chống gian lận", "điểm danh hộ", "nên kiểm tra", "máy lạ", "dùng chung máy", "ghi vắng", "đến muộn", "màn chiếu", "gps"],
    destinationIds: ["my_courses"],
    body: `Màn theo dõi của phiên điểm danh QR chia bốn nhóm "Đã có mặt", "Đang làm", "Chưa đạt / chưa nộp", "Chưa quét" và gắn nhãn "Nên kiểm tra" ("Thử dùng chung máy", "Máy của người khác", "Máy lạ") để thầy/cô tự gọi kiểm tra, không tự phạt ai; "Màn chiếu" chỉ hiện con số, không hiện tên. Có "+2 phút" và "Kết thúc". Sau khi kết thúc, "Ghi vắng cho n người chưa điểm danh" hiện danh sách tên và chỉ ghi khi thầy/cô xác nhận; dòng đã có không bị đè, còn "Mở phiên mới" dành cho người đến muộn. Sửa kết quả ở "Trang điểm danh của buổi". Với nhóm chưa xếp lớp, "Xem điểm danh" mở trang chuyên cần của nhóm; lớp không thuộc trung tâm cũng hiện "Chuyên cần" và "Buổi đã điểm danh" ở trang lớp khi đã có dữ liệu. Chống gian lận: mã đổi 20 giây, phải đăng nhập và thuộc lớp, một trình duyệt chỉ điểm danh cho một người trong cả buổi. Giới hạn: không dùng định vị GPS; bạn trong lớp gửi link, ảnh mã hoặc gọi video cho người vắng thì người đó mở trong khoảng 25 giây vẫn điểm danh được, dùng điện thoại quen của mình thì không bị gắn nhãn nào (bật "Quét lại mã khi nộp" làm khó hơn); máy hỏng camera thì thầy/cô đánh dấu tay; nên đối chiếu số người có mặt với số người đếm được trong phòng.`,
    useCases: [
      `Thấy vài bạn bị gắn nhãn Nên kiểm tra, thầy/cô gọi tên đúng các bạn đó thay vì điểm danh lại cả lớp.`,
      `Cuối phiên, thầy/cô xem danh sách người chưa quét, hỏi lại trong lớp rồi mới bấm ghi vắng để không ghi oan bạn quên mang điện thoại.`,
    ],
  },
  {
    id: "nhan-xet-sau-buoi",
    title: "Kết thúc buổi, tổng kết gửi cả lớp và nhận xét từng học viên",
    keywords: ["kết thúc buổi", "tổng kết buổi", "nhận xét", "nhận xét học viên", "gửi email phụ huynh", "bài về nhà", "sau buổi học", "đính chính", "học bù"],
    destinationIds: ["teaching_schedule", "my_courses"],
    body: `Cuối buổi, mở trang điểm danh của buổi (từ "Lịch dạy") và bấm "Kết thúc buổi". Hệ thống dựng tổng kết từ giáo án (bài đã học, từ vựng, bài tập về nhà kèm hạn, giờ và nội dung buổi sau) rồi email cho cả lớp; học viên vắng nhận thêm dòng bài cần học bù. Lớp có công tắc "Tự gửi tổng kết cho cả lớp khi kết thúc buổi" ở trang lớp (mặc định bật); tắt thì gửi bằng "Gửi tổng kết cả lớp", email lỗi thì "Gửi lại phần lỗi". Mỗi học viên chỉ nhận một email tổng kết cho mỗi buổi. Sau khi kết thúc buổi, bấm "Nhận xét sau buổi": "Soạn nháp cho cả lớp" tạo bản nháp riêng cho từng học viên có mặt hoặc đến muộn, chỉ từ điểm danh, bài tập và mức nắm bài của chính em đó (không số liệu, không nhắc em khác); chỗ nào chưa có dữ liệu thì để trống. Thầy/cô gõ ghi chú nhanh rồi bấm "Soạn lại", sửa chữ, bấm "Duyệt", cuối cùng "Gửi tất cả đã duyệt". Bản chưa duyệt không bao giờ được gửi. Học viên vắng không có bản tự động, thầy/cô có thể viết lời nhắn rồi "Lưu lời nhắn". Bản đã gửi không sửa được, muốn đính chính thì bấm "Đính chính" rồi duyệt và gửi lại. Học viên đọc lại ở mục "Lịch học"; email có liên kết để tắt thư tự động.`,
    useCases: [
      `Cuối buổi tối, thầy/cô bấm "Kết thúc buổi" để học viên và phụ huynh nhận ngay tóm tắt bài học và bài tập về nhà, khỏi phải nhắn từng nhóm.`,
      `Cuối tuần, thầy/cô bấm "Soạn nháp cho cả lớp", đọc lướt từng bản, thêm một dòng ghi chú cho vài em rồi duyệt và gửi trong chưa đến mười phút.`,
    ],
  },
  {
    id: "muc-tieu-hoc-tap",
    title: "Mục tiêu học tập của lớp và của từng học viên",
    keywords: ["mục tiêu", "mục tiêu học tập", "HSK", "IELTS", "TOEIC", "CEFR", "tiến độ", "kế hoạch học", "giờ học mỗi tuần", "đúng kế hoạch"],
    destinationIds: ["my_courses"],
    body: `Ở trang lớp, mở tab "Học viên" (bấm "Danh sách học viên" ở thẻ lớp), khối "Mục tiêu học tập" nằm giữa "Chuyên cần" và danh sách học viên. "Đặt mục tiêu của lớp" (chỉ người quản khoá) chọn khung HSK, IELTS, TOEIC, CEFR hoặc tự đặt, cấp độ, hạn và số giờ học mỗi tuần; học viên thấy đó là gợi ý và bấm "Dùng mục tiêu này" để thành mục tiêu của riêng mình, hoặc tự đặt mục tiêu khác. Dùng "Đổi mục tiêu của lớp" hay "Bỏ mục tiêu của lớp" khi cần; việc này không đổi mục tiêu riêng đã có. Bảng bên dưới liệt kê từng học viên với mục tiêu, nhận định và nhãn từng kỹ năng; học viên chưa có mục tiêu riêng thì có nút "Đặt mục tiêu" để thầy/cô đặt hộ. Nhận định chỉ là gợi ý: so số giờ học thật với kế hoạch giờ mỗi tuần, cho ra đang vượt, đúng kế hoạch hoặc chậm, và chỉ có khi học viên đã đặt số giờ và mục tiêu đủ một tuần; Limio không hiện phần trăm. Học viên xem tiến độ ở mục "Mục tiêu" trong menu, đổi mục tiêu, đánh dấu "Đã đạt" hoặc "Lưu trữ" và xem lịch sử các lần đổi. Mục tiêu chung không gắn khoá chỉ học viên xem được. Bản nháp nhận xét sau buổi tự nhắc mục tiêu riêng của học viên nếu có.`,
    useCases: [
      `Đầu khoá, thầy/cô đặt mục tiêu của lớp là HSK 2 trước cuối năm để các bạn mới vào lớp có sẵn một mốc, bạn nào muốn khác thì tự đặt.`,
      `Giữa khoá, thầy/cô xem bảng và nhắn riêng những bạn đang chậm so với kế hoạch giờ học mỗi tuần mà các bạn tự đặt.`,
    ],
  },
  {
    id: "quiz-trong-bai",
    title: "Bài kiểm tra (quiz) trong bài học",
    keywords: ["quiz", "bài kiểm tra", "câu hỏi", "trắc nghiệm", "tự luận", "excel", "nhập câu hỏi", "thời gian làm bài", "số lần làm"],
    destinationIds: ["my_courses"],
    body: `Mở bài học, bấm "+ Thêm quiz", gõ tên rồi bấm "Tạo quiz"; hệ thống tự mở trang trình soạn. Trong trình soạn, nút "Cài đặt" chỉnh Thời gian làm bài, Số lần làm, Hạn mở, Hạn đóng và "Cách tính điểm khi làm nhiều lần"; tắt công tắc thì là không giới hạn. Thêm câu hỏi bằng "Nhập thủ công", "AI import" (dán chữ, tối đa 20.000 chữ) hoặc "Excel import" (tối đa 500 câu một lần), cả hai nhập hàng loạt đều có bước xem trước và chỉ nhận trắc nghiệm, đúng/sai, sắp xếp, ghép cặp, điền khuyết. Có 9 dạng câu hỏi, gồm trắc nghiệm, đúng/sai, điền khuyết, sắp xếp, ghép cặp, đáp án dạng số, tự luận, trả lời ngắn và kéo thả. Học viên làm quiz ở một trang riêng, đáp án được lưu ngay khi chọn nên thoát giữa chừng không mất. Bài kiểm tra trong bài học là hệ thống riêng với "Kiểm tra đánh giá" dùng để thi chính thức.`,
    useCases: [
      `Cuối mỗi bài, thầy/cô thêm một quiz ngắn khoảng 5 câu để học viên tự kiểm tra ngay sau khi học.`,
      `Đã có sẵn câu hỏi trong tệp Excel thì thầy/cô dùng Excel import để đưa vào quiz một lần.`,
    ],
  },
  {
    id: "ngan-hang-cau-hoi",
    title: "Ngân hàng câu hỏi",
    keywords: ["ngân hàng", "kho câu hỏi", "nhập excel", "thẩm định", "ma trận", "ngân hàng câu hỏi"],
    destinationIds: ["question_banks"],
    body: `Vào "Kiểm tra đánh giá" rồi "Ngân hàng câu hỏi", bấm "+ Tạo ngân hàng mới", đặt "Tên ngân hàng" và chọn "Phạm vi": riêng tư (chỉ mình thầy/cô) hoặc chia sẻ với đồng giảng viên của một khoá. Trong ngân hàng, thầy/cô thêm câu hỏi bằng cách dán chữ cho AI định dạng, nhập tệp Excel (.xlsx), hoặc "+ Nhập thủ công". Bảng câu hỏi có các cột Mã câu, Chủ đề, Loại, Trạng thái, Thẩm định (Chưa thẩm định, Đã duyệt, Cần sửa) và Độ khó. Có 10 loại câu hỏi, từ trắc nghiệm một hay nhiều đáp án, đúng/sai, điền khuyết đến tự luận, sắp xếp, ghép cặp, điền số, kéo thả. Ngân hàng không có ô rubric. Bước này có thể bỏ qua nếu thầy/cô soạn câu hỏi thẳng trong đề thi.`,
    useCases: [
      `Cả bộ môn cùng góp câu hỏi vào một ngân hàng chia sẻ, mỗi thầy/cô ra đề từ chung nguồn đó.`,
      `Sau khi rà soát, thầy/cô chỉ giữ trạng thái Đã duyệt cho câu tốt để dùng cho kỳ thi chính thức.`,
    ],
  },
  {
    id: "thiet-ke-de-thi",
    title: "Thiết kế đề thi",
    keywords: ["đề thi", "tạo đề", "thiết kế đề", "soạn đề", "ra đề", "xáo trộn", "lấy câu hỏi", "ma trận đề", "thi thử", "trọng số", "xuất bản đề"],
    destinationIds: ["exams", "question_banks"],
    body: `Vào "Thiết kế đề thi" rồi bấm "+ Tạo bài thi mới" (hoặc "+ Tạo đề không gắn khoá học"). Có hai mức: Cơ bản là trình hướng dẫn 3 bước gồm chọn nội dung cần kiểm tra, cấu hình đề (số câu, thời gian, mức tư duy) và cách phát đề, rồi bấm "Tạo đề"; Nâng cao là biểu mẫu đầy đủ với mục đích, cách chấm, mức giám thị, trộn câu và trộn đáp án. Muốn lấy câu từ ngân hàng, bấm "+ Thêm câu hỏi" rồi chọn Ngân hàng câu hỏi, có 3 cách lấy: chọn nhanh theo tiêu chí, chọn thủ công, hoặc theo ma trận đề thi. Cũng ở đó có "Word import": soạn đề trong Word theo file mẫu (bấm "Tải file mẫu" trong hộp thoại), chọn file .docx, xem trước rồi mới nhập; đọc được đủ 10 dạng câu, ảnh và đoạn văn, không dùng AI. Đề có bài đọc kèm câu hỏi: ở tab Nội dung bấm "Thêm bài đọc" (hoặc thẻ "Bài đọc + câu hỏi" ở màn hình chọn loại câu), nhập bài đọc rồi bấm "+ Thêm câu hỏi vào đoạn này". Câu tự luận có ô "Rubric (tuỳ chọn)". Đề chia thành các "Phần"; ở tab Nội dung, thẻ "Trọng số điểm theo phần" cho đặt trọng số, có hiệu lực khi đề từ 2 phần và tổng đúng 100%. Nút "Publish" chỉ làm đề sẵn sàng chứ không tự mở thi; xong thì sang "Tổ chức thi". Nút "Thi thử" cho giảng viên tự làm thử mà không tạo lượt thi. Thẻ đề có nút "Xoá", bị khoá nếu đề đã có lượt thi.`,
    useCases: [
      `Chuẩn bị thi giữa kỳ, thầy/cô lấy câu từ ngân hàng theo ma trận đề thi để đủ cả câu dễ và câu khó.`,
      `Trước khi phát đề cho lớp, thầy/cô bấm Thi thử để tự làm thử và kiểm tra thời gian làm bài.`,
    ],
  },
  {
    id: "to-chuc-thi",
    title: "Tổ chức thi: link thi nhanh và ca thi chính thức",
    keywords: ["tổ chức thi", "link thi", "thi nhanh", "kiểm tra trên lớp", "ca thi", "phòng thi", "giám thị", "mã qr", "thi thật", "thử nghiệm câu hỏi", "kỳ thi", "mã vào thi", "phòng chờ", "danh sách thí sinh", "thí sinh"],
    destinationIds: ["quick_exam", "organize", "exam_history"],
    body: `Vào "Tổ chức thi", trang có 3 thẻ để tạo mới. Thẻ "Link thi nhanh" dành cho một buổi kiểm tra trên lớp: chọn đề đã xuất bản, đặt thời lượng (phút), chọn mức "Hiện đáp án và kết quả", tuỳ chọn hẹn giờ mở hoặc đóng, rồi bấm "Mở" để nhận mã 6 ký tự, đường dẫn và mã QR gửi cho lớp; thí sinh vào bằng tài khoản ở trang /thi. Thẻ "Thử nghiệm câu hỏi" dùng cùng biểu mẫu. Thẻ "Kỳ thi chính thức" tạo thẳng một "Ca thi" từ đề (Limio không còn khái niệm đợt thi): chọn đề, đặt Mở lúc, Đóng lúc, "Cách vào thi" là "Theo phòng" hoặc "Tự do", rồi bấm "Tạo ca thi". Trang ca có 3 tab Tổng quan, Phòng thi, Kết quả. Ở tab Phòng thi, thầy/cô nhập "Danh sách thí sinh" của cả ca (lấy từ lớp học, dán từ Excel hoặc gõ từng em), rồi tạo phòng bằng "+ Thêm phòng thi" hoặc "Nhập từ danh sách". Chế độ Theo phòng cấp mã cá nhân 8 ký tự, thí sinh không cần đăng nhập; chế độ Tự do dùng một mã chung và thí sinh phải đăng nhập. Phòng chờ mở trước giờ thi 15 phút. Mỗi phòng có mã giám thị riêng, giám thị vào ở /giam-thi. Muốn dừng ca sớm thì sửa "Đóng lúc" trong "Chỉnh sửa" ở tab Tổng quan.`,
    useCases: [
      `Muốn kiểm tra 15 phút đầu giờ, thầy/cô tạo Link thi nhanh rồi chiếu mã QR lên màn hình cho cả lớp quét.`,
      `Với kỳ thi cuối kỳ có nhiều phòng, thầy/cô tạo ca thi chính thức, nhập danh sách thí sinh từ Excel và chia phòng cho từng giám thị.`,
    ],
  },
  {
    id: "ket-qua-thi",
    title: "Lịch sử thi, kết quả và bảng điểm",
    keywords: ["lịch sử thi", "kết quả thi", "bảng điểm", "xuất điểm", "xem bài làm", "xoá ca thi", "lưu trữ ca thi", "đóng ca", "giám sát", "chấm bài thi", "chờ chấm tay"],
    destinationIds: ["exam_history", "quick_exam", "organize"],
    body: `Các buổi và ca thi đã tạo nằm ở "Lịch sử thi", có các tab Tất cả, Link thi nhanh, Thử nghiệm câu hỏi và Kỳ thi chính thức. Mỗi thẻ có nút "Giám sát" (ca đã đóng thì thành "Xem lại"), nút kết quả, "Tải", "Quản lý ca" (chỉ ca chính thức), "Đóng ca" hoặc "Mở lại" (chỉ ca chạy thủ công), "Lưu trữ" (chỉ ca đã đóng) và "Xoá" (chỉ khi ca đã đóng và chưa có bài nộp, nếu không thì lưu trữ ca). Ca lưu trữ xem ở nút "Đã lưu trữ" đầu trang, bấm "Bỏ lưu trữ" để đưa về lại; kết quả vẫn giữ. Nút kết quả đổi theo tình trạng ca: chưa ai nộp thì chưa có nút kết quả; ca đang mở ghi "Kết quả tạm" vì số liệu còn thay đổi; ca đã đóng ghi "Kết quả"; ca Thử nghiệm câu hỏi ghi "Phân tích câu hỏi" và mở thẳng cách xem theo câu hỏi. Còn bài có câu tự luận chờ chấm thì ô số ghi "n chờ chấm" và có thêm nút "Chấm bài · n" để vào thẳng danh sách chờ chấm tay của ca đó. Bảng theo thí sinh có cột "Trắc nghiệm" (số câu đúng, ví dụ 19/20) và cột "Tự luận" khi đề có loại câu đó; bài còn câu tự luận chờ chấm có nút "Chấm bài" mở thẳng đến câu cần chấm, ở đó có rubric và nút "Gợi ý chấm" để AI chấm thử theo rubric rồi thầy/cô duyệt lại. "Tổng điểm" của bài còn câu tự luận chờ chấm để trống cho đến khi chấm xong. Bấm "Xem bài làm" để xem và chấm tại chỗ. Menu "Xuất file" có "Bảng điểm (Excel)" và "Dữ liệu phân tích (CSV)". Ở tab Kết quả của trang ca có "Xuất bảng điểm ca thi (Excel)", mỗi dòng một thí sinh kèm mã lớp học và mã lớp thi. Nếu đề có trọng số theo phần thì điểm phần trăm tính theo trọng số.`,
    useCases: [
      `Sau buổi kiểm tra nhanh, thầy/cô xem kết quả theo câu hỏi để biết câu nào cả lớp làm sai nhiều và ôn lại đúng chỗ đó.`,
      `Cuối kỳ, thầy/cô xuất bảng điểm Excel của ca thi để nhập vào sổ điểm của trường.`,
    ],
  },
  {
    id: "tu-luan-de-thi-ai",
    title: "Rubric và AI gợi ý điểm câu tự luận trong đề thi",
    keywords: ["chấm tự luận đề thi", "rubric tự luận", "ai chấm tự luận", "gợi ý điểm tự luận", "chấm tự luận hàng loạt", "chấm lại sau khi sửa rubric", "chốt theo đề xuất ai", "chấm bài thi viết", "tiêu chí chấm tự luận"],
    destinationIds: ["exam_history", "exams"],
    body: `Mở trang "Chấm bài" của đề thi có câu tự luận (từ Lịch sử thi bấm "Chấm bài · n", hoặc từ trang đề). Đầu trang có khối "Rubric chấm tự luận": bấm "Nhập / sửa rubric", gõ tiêu chí cho từng câu (một ô văn bản tự do, tối đa 5.000 ký tự) rồi bấm "Lưu rubric"; sửa được cả khi đã có bài nộp và không đổi điểm đã chấm. Ngay dưới có khung "✨ Gợi ý điểm tự luận bằng AI cho cả đề": bấm "Gợi ý điểm bằng AI cho n bài tự luận chưa chấm", hộp xác nhận cho biết số bài, ước lượng token, số dư ví của thầy/cô và có ô chọn một câu hoặc tất cả; bấm "Bắt đầu". Lô chạy nền nên đóng trang vẫn chạy, có thanh tiến độ và nút "Dừng". AI chỉ lưu đề xuất, chưa có điểm nào được ghi và học viên không thấy đề xuất; thẻ từng bài hiện "AI đề xuất" và điền sẵn điểm để thầy/cô xem lại rồi bấm "Chấm điểm". Bài bỏ trống không gọi AI. Sửa rubric xong, đề xuất cũ được đánh dấu chấm theo rubric cũ và khung có nút "Chấm lại n bài (sau khi sửa rubric)". Muốn chốt nhanh: bấm "Chọn tất cả n bài" (hoặc tích từng bài) rồi "Chốt theo đề xuất AI cho n bài"; lúc này điểm và nhận xét của AI đến tay học viên nên có hỏi xác nhận. Bài đã chốt không bị chạy lại ở đây; muốn chấm lại thì "Sửa điểm" rồi "Gợi ý chấm". Bộ lọc "Chỉ bài có đề xuất AI" và theo từng câu nằm trên danh sách chờ chấm. Chỉ người sửa được đề dùng khối này.`,
    useCases: [
      `Đề thi giữa kỳ có hai câu tự luận cho bốn mươi sinh viên, thầy/cô nhập rubric từng câu rồi cho AI gợi ý điểm cả đề một lần, sau đó xem lại và chốt những bài đồng ý với đề xuất.`,
      `Chấm thử xong thấy rubric còn mơ hồ, thầy/cô sửa rubric rồi bấm "Chấm lại n bài (sau khi sửa rubric)" để AI chấm lại theo tiêu chí mới.`,
    ],
  },
  {
    id: "phieu-khao-sat",
    title: "Phiếu khảo sát trước và sau (không chấm điểm)",
    keywords: ["khảo sát", "phiếu khảo sát", "bảng hỏi", "pre post", "trước sau", "lần đo", "thang likert", "thang trượt", "thực nghiệm", "nghiên cứu", "xuất câu trả lời", "mã câu"],
    destinationIds: ["quick_exam", "exam_history"],
    body: `Phiếu khảo sát là một đề thi đặt "Mục đích" là "Khảo sát (không chấm điểm)" (trong phần Nâng cao của biểu mẫu đề). Phiếu không có đáp án đúng, không chấm và sinh viên không bao giờ thấy điểm. Ở tab Nội dung, thầy/cô bấm "Thêm phần" để chia phiếu thành các phần; mỗi phần có tiêu đề, lời dẫn và ô "Dùng ở lần đo" (Cả hai lần, Chỉ lần trước hoặc Chỉ lần sau). Câu hỏi có năm dạng: Một lựa chọn (dùng cho thang 1–5), Nhiều lựa chọn, Thang trượt (ví dụ 0–100), Trả lời ngắn và Trả lời dài. Nên điền "Mã câu" (ví dụ TT01) để làm tiêu đề cột khi xuất. Để sinh viên làm phiếu, vào "Link thi nhanh", chọn phiếu (có chữ [Khảo sát] trước tên), chọn "Lần đo" rồi bấm "Mở" và chiếu mã QR. Sinh viên phải đăng nhập và đã ghi danh khoá; muốn nhận cả người ngoài khoá thì tích ô "Cho cả người chưa ghi danh khoá làm phiếu" trước khi bấm "Mở" (họ vẫn cần tài khoản Limio). Mỗi người làm một lần cho mỗi lần đo. Mở "Xem kết quả" của ca để thấy số phiếu đã nộp và bấm "Xuất câu trả lời (Excel)" hoặc "Xuất mọi lần đo của phiếu": mỗi lượt nộp một dòng, mỗi câu một cột, lựa chọn ghi bằng số thứ tự, kèm sheet giải thích từng mã câu. Phiếu khảo sát không nhận câu từ ngân hàng, AI import hay Excel import, vì các nguồn đó luôn có đáp án đúng.`,
    useCases: [
      `Trước và sau một thực nghiệm sư phạm, thầy/cô dùng một phiếu có phần "Chỉ lần trước" và "Chỉ lần sau", mở hai lần bằng mã QR rồi xuất Excel để so sánh.`,
      `Cuối học phần, thầy/cô mở phiếu lấy ý kiến sinh viên về cách tổ chức các buổi thực hành mà không cần chấm điểm.`,
    ],
  },
  {
    id: "bai-tap-cham-bai",
    title: "Bài tập và chấm bài",
    keywords: ["bài tập", "assignment", "chấm bài", "chấm điểm", "nhận xét", "bài nộp", "chờ chấm", "chấm tự luận", "chấm nhanh", "bài tiếp", "gợi ý điểm", "xoá bài tập", "xoá assignment", "chuyển bài tập", "di chuyển bài tập", "đặt nhầm chỗ", "sửa bài tập", "ẩn bài tập"],
    destinationIds: ["assignments", "grade_essays"],
    body: `Thêm bài tập trong bài học bằng thẻ "Assignment" hoặc "+ Thêm assignment": nhập tiêu đề, mô tả nhiệm vụ, hạn nộp (không bắt buộc), điểm tối đa và "Cách nộp" (cá nhân hoặc theo nhóm). Thẻ bài tập trong bài học có ba nút biểu tượng, rê chuột mới hiện tên: con mắt để ẩn hoặc hiện bài tập với học viên, bút chì "Sửa assignment" để sửa tiêu đề, mô tả, điểm, cách nộp và hạn nộp, thùng rác "Xóa assignment" (có hỏi lại "Xóa assignment này?"). Xoá bài tập là xoá luôn mọi bài nộp và điểm của bài đó, không khôi phục được. Limio chưa chuyển được bài tập sang bài học khác: đặt nhầm chỗ thì tạo bài tập mới ở bài đúng rồi xoá bài cũ, nên làm trước khi học viên nộp. Sửa và xoá bài tập làm ở trang bài học, không làm ở menu "Assignment". Để chấm, vào "Assignment" ở menu LMS, tab "Cần chấm" gom bài chờ của mọi khoá, hoặc mở trang bài nộp của một bài tập. Bấm "Xem bài làm" mở cửa sổ chấm: bên trái xem trước tệp nộp (PDF, ảnh, video, audio, Google Docs...), bên phải nhập Điểm và Nhận xét rồi bấm "Chấm điểm"; nhận xét này đến tay học viên. Nút "Chấm & bài tiếp" lưu rồi chuyển bài kế, nút "Trước" và "Sau" hoặc phím mũi tên trái phải chuyển bài. Nút "Gợi ý điểm bằng AI" chỉ điền sẵn điểm và nhận xét nháp, AI không tự lưu. AI đọc được chữ trong PDF, Word, Google Docs và bài nói, tối đa 20.000 ký tự (khoảng 7 trang); AI không chấm ảnh, video, PDF scan hay link ngoài. Bài tự luận trong đề thi chấm ở trang "Chấm bài" của đề thi, có nút "Gợi ý chấm".`,
    useCases: [
      `Cuối tuần, thầy/cô mở tab Cần chấm và dùng nút Chấm & bài tiếp để chấm liền một mạch.`,
      `Với bài viết dài, thầy/cô dùng Gợi ý điểm bằng AI để có điểm và nhận xét nháp rồi chỉnh lại theo ý mình.`,
      `Lỡ tạo bài tập ở nhầm bài học, thầy/cô tạo lại bài tập ở bài đúng rồi bấm thùng rác ở bài tập cũ trước khi học viên nộp bài.`,
    ],
  },
  {
    id: "bai-tap-ai-ca-lop",
    title: "AI gợi ý điểm cho cả lớp",
    keywords: ["ai chấm cả lớp", "chấm hàng loạt", "gợi ý điểm cả lớp", "chấm tất cả bài", "chấm cả lớp một lần", "chốt theo gợi ý", "chấm nhanh bằng ai", "hết ví token", "ví token"],
    destinationIds: ["assignments"],
    body: `Ở trang bài nộp của một bài tập, dưới khung rubric, bấm "Gợi ý điểm bằng AI cho n bài chưa chấm". Hộp xác nhận cho biết số bài, ước lượng token cần và số dư ví của thầy/cô; bấm "Bắt đầu" để chạy. Lô chạy nền nên đóng trang vẫn chạy, có thanh tiến độ và nút "Dừng". AI chỉ lưu gợi ý, chưa có điểm nào được ghi và học viên không thấy gợi ý. Bảng danh sách có cột "Gợi ý AI"; mở cửa sổ chấm thì điểm và nhận xét được điền sẵn để thầy/cô xem lại rồi mới bấm "Chấm điểm". Muốn chốt nhanh, tích các bài có gợi ý rồi bấm "Chốt theo gợi ý AI cho n bài"; lúc này điểm và nhận xét đến tay học viên nên có hỏi xác nhận. Ví không đủ cho cả lớp thì chỉ chạy phần đầu vừa ví, nạp thêm rồi chạy tiếp, bài đã có gợi ý không chạy lại. Bài nộp theo nhóm chạy một lần cho mỗi nhóm; chưa có chốt hàng loạt cho bài nhóm.`,
    useCases: [
      `Lớp có bốn mươi bài nộp, thầy/cô cho AI gợi ý điểm cả lớp một lần rồi xem lại từng bài và chốt những bài đồng ý với gợi ý.`,
      `Ví token chỉ đủ cho một phần lớp, thầy/cô chạy phần đầu trước, nạp thêm token rồi chạy tiếp những bài còn lại.`,
    ],
  },
  {
    id: "van-dap-ai-ca-lop",
    title: "AI gợi ý điểm vấn đáp cho cả đề",
    keywords: ["chấm vấn đáp hàng loạt", "ai chấm vấn đáp cả lớp", "chấm cả đề vấn đáp", "chốt theo đề xuất ai", "gợi ý điểm vấn đáp", "chấm nhanh vấn đáp", "mã sinh viên", "xuất điểm vấn đáp"],
    destinationIds: ["oral_exams"],
    body: `Mở đề vấn đáp, bấm "Chấm bài", rồi ở đầu danh sách lượt bấm "Gợi ý điểm bằng AI cho n lượt chưa chấm". Hộp xác nhận cho biết số lượt, ước lượng token cần và số dư ví của thầy/cô; bấm "Bắt đầu" để chạy. Lô chạy nền nên đóng trang vẫn chạy, có thanh tiến độ và nút "Dừng". AI chỉ lưu đề xuất, chưa có điểm nào được chốt và sinh viên không thấy đề xuất. Danh sách hiện "AI gợi ý" cạnh từng lượt; mở lượt thì điểm đã điền sẵn để thầy/cô xem lại rồi mới bấm "Chốt điểm". Muốn chốt nhanh, tích các lượt có đề xuất rồi bấm "Chốt theo đề xuất AI cho n lượt"; lúc này điểm và nhận xét tóm tắt của AI đến tay sinh viên nên có hỏi xác nhận. Ví không đủ cho cả đề thì chỉ chạy phần đầu vừa ví; đã sửa rubric và muốn AI chấm lại thì bấm "Chấm lại n lượt đã có đề xuất (sau khi sửa rubric)" ở đầu danh sách, hộp xác nhận sẽ tự tích "Chạy lại cả lượt đã có đề xuất (tốn thêm token)". Lượt đã chốt điểm không bị chạy lại ở đây; muốn chấm lại lượt đó thì mở lượt, bấm "Sửa điểm" rồi "Chấm bằng AI". File "Xuất điểm (Excel)" có cột "Mã sinh viên" do sinh viên tự khai ở Cài đặt, để trống nếu chưa khai.`,
    useCases: [
      `Lớp ba mươi sinh viên vừa thi vấn đáp xong, thầy/cô cho AI gợi ý điểm cả đề một lần rồi xem lại từng lượt và chốt những lượt đồng ý với đề xuất.`,
      `Cần nộp bảng điểm vấn đáp cho khoa, thầy/cô bấm "Xuất điểm (Excel)" và đối chiếu theo cột "Mã sinh viên".`,
    ],
  },
  {
    id: "bai-tap-nhom",
    title: "Bài tập nộp theo nhóm",
    keywords: ["nhóm", "nộp nhóm", "nộp theo nhóm", "bài tập nhóm", "điểm nhóm", "trưởng nhóm", "chia nhóm làm bài", "đổi tên nhóm"],
    destinationIds: ["assignments", "my_courses"],
    body: `Khi tạo hoặc sửa bài tập, ở mục "Cách nộp" chọn "Nộp theo nhóm" (đã có bài nộp thì không đổi được). Nhóm do học viên tự lập ở khối "Nhóm của tôi" trên trang khoá: tạo nhóm hoặc vào nhóm bằng mã 6 ký tự, trưởng nhóm đổi tên khi nhóm chưa khoá. Giảng viên không lập nhóm mà sắp xếp: từ tab "Lớp học" mở trang "Nhóm làm bài tập" để đặt số người tối đa mỗi nhóm, "Khoá danh sách nhóm" hoặc "Mở khoá", đổi tên nhóm, đặt trưởng nhóm, gỡ người, chuyển người sang nhóm khác và thêm người chưa có nhóm, kể cả khi đã khoá. Trang chấm bài nhóm có mỗi nhóm một dòng với cột "Điểm nhóm" và mục "Sinh viên chưa có nhóm". Trong cửa sổ chấm, thầy/cô xem "Phần việc của tôi" của từng người, chấm điểm nhóm trước rồi mới dùng "Chỉnh điểm riêng" cho từng người khi cần. Nộp lại bài sẽ đưa cả nhóm về trạng thái chưa chấm. Số bài chờ chấm ở trang chủ vẫn đếm theo từng người.`,
    useCases: [
      `Thầy/cô giao một đồ án nhỏ cho nhóm bốn người, để học viên tự lập nhóm rồi khoá danh sách nhóm vào cuối tuần đầu.`,
      `Khi một bạn đóng góp ít hơn cả nhóm, thầy/cô dùng Chỉnh điểm riêng để điều chỉnh điểm cá nhân.`,
    ],
  },
  {
    id: "rubric",
    title: "Rubric chấm điểm (nhập rubric để AI tham khảo khi chấm)",
    keywords: ["rubric", "nhập rubric", "tiêu chí chấm", "thang điểm", "ai chấm", "gợi ý chấm", "gợi ý điểm", "chấm tự luận", "chấm vấn đáp", "chấm chéo"],
    destinationIds: ["assignments", "grade_essays", "oral_exams", "tournaments"],
    body: `Limio CÓ hỗ trợ nhập rubric, ở bốn nơi, và AI đọc rubric đó khi gợi ý điểm; gợi ý chỉ là bản nháp, AI không tự lưu, thầy/cô xem lại rồi mới chấm. Một là bài tập: mở trang bài nộp của bài tập (bấm "Xem bài nộp"), ở khung "Rubric chấm điểm" (không bắt buộc) phía trên bảng danh sách, gõ tiêu chí và điểm từng ý (ví dụ "3đ nêu đúng khái niệm. 4đ có ví dụ. 3đ trình bày rõ ràng.") rồi bấm "Lưu rubric"; rubric chỉ nhập bằng chữ, chưa đính kèm được tệp, nên rubric có sẵn trong Word hay PDF thì thầy/cô sao chép phần chữ rồi dán vào khung (tối đa 5.000 ký tự); trong cửa sổ chấm cũng có khối "Rubric chấm điểm" để xem và sửa; khi chấm từng bài, bấm "Gợi ý điểm bằng AI". Hai là câu tự luận trong đề thi: khi soạn câu tự luận có ô "Rubric (tuỳ chọn)"; lúc chấm, rubric hiện sẵn trên bài làm trong khối thu gọn "Rubric chấm" (bấm để mở) để thầy/cô đối chiếu, và nút "Gợi ý chấm" dùng rubric này cùng nội dung câu hỏi. Ba là vấn đáp AI: ở trang chấm vấn đáp có dòng "Rubric chấm điểm" với nút "Nhập rubric" hoặc "Sửa rubric"; nhập xong bấm "Chấm lại bằng AI" ở từng lượt để lấy đề xuất mới. Bốn là Đấu trường: nhiệm vụ chấm chéo có bảng "Tiêu chí chấm" (tên tiêu chí, thang điểm, mức quan trọng) và bắt buộc phải có. Rubric ở bài tập và câu tự luận là ô văn bản tự do, không phải bảng nhiều cột và hàng.`,
    useCases: [
      `Giao bài tiểu luận, thầy/cô nhập rubric trước khi chấm để điểm AI gợi ý nhất quán giữa các bài.`,
      `Với buổi vấn đáp, thầy/cô nhập rubric để AI đề xuất điểm theo đúng tiêu chí của bộ môn.`,
    ],
  },
  {
    id: "han-theo-lop",
    title: "Hạn nộp và lịch làm bài theo từng lớp",
    keywords: ["hạn theo lớp", "lịch theo lớp", "hạn nộp", "gia hạn", "hạn đóng", "hạn mở", "mỗi lớp một hạn"],
    destinationIds: ["assignments", "my_courses"],
    body: `Trong biểu mẫu sửa bài tập có mục "Hạn nộp bài", còn ở bài kiểm tra là "Khi nào học viên được làm bài?". Chọn "Cùng một lịch cho mọi lớp" hoặc "Mỗi lớp một hạn riêng"; chọn lớp (có "Chọn tất cả lớp") rồi đặt "Mở lúc" và "Hạn nộp" hoặc "Đóng lúc", để trống nghĩa là mở ngay hoặc không có hạn. Bấm "Áp dụng cho n lớp đã chọn", rồi bấm "Lưu" của biểu mẫu, vì hạn chỉ được lưu khi lưu cả biểu mẫu.`,
    useCases: [
      `Lớp A học thứ Hai, lớp B học thứ Năm, thầy/cô đặt hạn nộp riêng cho từng lớp trong cùng một bài tập.`,
      `Một lớp nghỉ lễ nên cần gia hạn, thầy/cô chỉ đổi hạn của lớp đó.`,
    ],
  },
  {
    id: "lop-hoc-hoc-vien",
    title: "Lớp học, link mời và học viên",
    keywords: ["lớp học", "link mời", "mời học viên", "học viên", "nhập học viên", "danh sách lớp", "csv", "ghi danh", "tạo lớp", "chuyển lớp", "kỳ học"],
    destinationIds: ["my_courses"],
    body: `Trong khoá, vào tab "Lớp học" rồi bấm "Tạo lớp", đặt "Tên lớp" (ví dụ "Lớp K65-CS1"), "Kỳ học" và "Ghi chú"; muốn tạo nhiều lớp một lần thì bấm "Nhập từ Excel" (tối đa 200 lớp). Danh sách lớp là một bảng có ô "Tìm lớp học"; bấm một dòng để mở rộng và thấy "Sửa", "Tạo lại mã mời" (link cũ chết ngay), "Xoá" (chỉ khi lớp rỗng) và "Danh sách học viên". Mỗi lớp có hộp "Link mời vào lớp" kèm mã QR và nút "Sao chép" để gửi học viên. Muốn thêm hàng loạt thì bấm "Nhập học viên" với tệp CSV có dòng đầu là name,email. Khoá đặt chế độ "Chỉ vào bằng link mời lớp" chỉ vào được bằng các link này. Tab "Học viên" cho tìm theo tên hoặc email, gán lớp, xoá khỏi khoá học và tải danh sách. Limio chưa có tính năng gửi thông báo cho cả lớp.`,
    useCases: [
      `Đầu kỳ, thầy/cô tạo mỗi lớp một link mời kèm mã QR rồi chiếu trong buổi đầu để học viên tự vào lớp.`,
      `Đã có danh sách từ phòng đào tạo, thầy/cô dùng Nhập học viên bằng tệp CSV để thêm cả lớp một lần.`,
    ],
  },
  {
    id: "dien-dan",
    title: "Diễn đàn hỏi đáp",
    keywords: ["diễn đàn", "forum", "câu hỏi học viên", "trả lời", "thảo luận", "chưa giải đáp"],
    destinationIds: ["forum"],
    body: `Học viên đăng câu hỏi ở nút "Thảo luận" trong bài học. Thầy/cô vào "Forum Q&A" ở menu LMS: có bốn thẻ số (Tổng thread, Chưa giải đáp, Đã xử lý, Stale), hộp chọn khoá, các nút lọc Tất cả, Chưa giải đáp, Đã xử lý và "Stale >48h". Bấm "Mở thread" để đọc và trả lời. Khi có câu trả lời đúng, bấm "Đánh dấu là câu trả lời" thì chủ đề chuyển sang "Đã xử lý".`,
    useCases: [
      `Mỗi sáng, thầy/cô dành vài phút lọc Chưa giải đáp để trả lời câu hỏi của học viên.`,
      `Khi một câu hỏi được nhiều bạn quan tâm, thầy/cô đánh dấu câu trả lời đúng để các bạn sau dễ tìm thấy.`,
    ],
  },
  {
    id: "nam-kien-thuc",
    title: "Xem học viên đang vướng ở đâu (Nắm kiến thức)",
    keywords: ["nắm kiến thức", "học viên yếu", "chủ đề yếu", "cá nhân hoá", "lộ trình", "quan niệm sai", "mastery", "vướng", "cần hỗ trợ", "im ắng", "learner insights"],
    destinationIds: ["learner_insights", "stale_learners"],
    body: `Vào "Nắm kiến thức" ở mục Phân tích và Báo cáo; trang có tên tiếng Anh "Learner Insights". Có các thẻ số Học viên tracked, Skill tracked, Mastery TB và HV có skill yếu, cùng "Ma trận học viên × skill" và "Coverage theo skill" để thấy chủ đề nào cả lớp còn yếu; hộp chọn "Tất cả khoá" cho lọc theo từng khoá. Muốn có dữ liệu, khoá cần được bật cá nhân hoá học tập; khi đó mỗi bài học tự thành một chủ đề và câu hỏi trong bài thừa hưởng chủ đề đó. Cờ này do nhóm nghiên cứu quản lý nên giảng viên thường không tự bật được trong khoá. Danh sách học viên cần hỗ trợ có ở trang Học viên của khoá. Học viên chỉ thấy nhãn Cần ôn, Nên luyện thêm hoặc Vững, không thấy phần trăm.`,
    useCases: [
      `Trước buổi ôn tập, thầy/cô mở Nắm kiến thức để xem chủ đề nào cả lớp còn yếu và dành thời gian cho đúng chủ đề đó.`,
      `Thấy vài học viên im ắng nhiều ngày, thầy/cô mở danh sách học viên cần hỗ trợ để nhắn nhủ.`,
    ],
  },
  {
    id: "gamification",
    title: "Gamification, chứng nhận và e-portfolio",
    keywords: ["gamification", "xp", "huy hiệu", "badge", "xếp hạng", "streak", "chứng nhận", "chứng chỉ", "điểm thưởng", "portfolio", "hồ sơ năng lực"],
    destinationIds: ["tournaments", "my_courses"],
    body: `Giảng viên chỉ xem, không cấu hình XP hay huy hiệu: tab "Gamification" của khoá cho thấy tổng XP, số huy hiệu đã cấp, số học viên đang có streak và phân bố level, có xuất CSV. Điểm XP do giảng viên đặt chỉ có ở "Đấu trường". Chứng nhận tự cấp khi học viên hoàn thành khoá, giảng viên không phải cài gì. e-Portfolio là của học viên: họ tự bật công khai, chọn khoá đã hoàn thành có chứng nhận để trưng bày (mỗi khoá tối đa 2 bài); trang công khai không hiện điểm và nhận xét của giảng viên, và giảng viên chưa có mục xem riêng.`,
    useCases: [
      `Giữa kỳ, thầy/cô xem tab Gamification để biết lớp nào đang ít tương tác và cần được khích lệ.`,
      `Muốn tạo không khí thi đua có phần thưởng, thầy/cô tổ chức một Đấu trường ngắn.`,
    ],
  },
  {
    id: "ngoai-ngu",
    title: "Dạy ngoại ngữ: bài nghe, từ vựng, hội thoại, thi thử",
    keywords: ["ngoại ngữ", "tiếng trung", "tiếng anh", "từ vựng", "hội thoại", "audio", "bài nghe", "flashcard", "hsk", "ielts", "toeic", "phiên âm", "pinyin", "chế độ ngoại ngữ", "4 kỹ năng", "góp ý bài viết", "góp ý bài nói"],
    destinationIds: ["my_courses", "exams"],
    body: `Trong bài học, bấm "+ Thêm hoạt động/tài nguyên" để thêm "Audio (bài nghe)" (tải mp3, m4a, ogg hoặc dán link, kèm lời thoại tuỳ chọn), "Từ vựng (bảng từ)" (gõ từng từ, dán từ Excel, hoặc "Nhập bằng AI" từ văn bản rồi duyệt trước khi thêm) và "Hội thoại" (gõ từng lượt hoặc dán cả đoạn, có audio và đặt mốc thời gian theo lượt). Ở tab Tổng quan, bấm "Sửa" rồi bật "Chế độ ngoại ngữ" (cần bật cá nhân hoá trước): mỗi bài có ô "Kỹ năng" Nghe, Nói, Đọc, Viết và học viên có trang "Hồ sơ 4 kỹ năng" chỉ hiện nhãn mức, không hiện phần trăm. Học viên cũng ôn từ vựng bằng flashcard theo lịch ôn cách quãng. Đề thi thử theo khung HSK, IELTS, TOEIC hoặc tuỳ chỉnh tạo ở trang đề thi của khoá ("Tạo đề thi thử từ khung"), có giờ riêng từng phần, cho nghe 1 lần hoặc giới hạn số lần; học viên thấy khối "Thi thử" ở trang khoá, mỗi đề có nút "Thi thử" và "Luyện đề". Muốn học viên thi hoặc luyện đề ngay trong một bài, bấm "+ Thêm hoạt động/tài nguyên" trong bài rồi chọn "Đề thi" và chọn đề đã xuất bản của khoá. Góp ý bài viết và bài nói do AI tạo hiện ở cửa sổ chấm bài nộp, thầy/cô sửa rồi bấm "Duyệt" hoặc "Từ chối" trước khi học viên thấy là đã duyệt.`,
    useCases: [
      `Dạy bài hội thoại tiếng Trung, thầy/cô thêm khối Hội thoại có audio cả đoạn để học viên vừa nghe vừa theo dõi từng lượt.`,
      `Cuối học kỳ, thầy/cô tạo đề thi thử theo khung HSK để học viên luyện đúng định dạng.`,
    ],
  },
  {
    id: "giao-trinh-bai-luyen",
    title: "Bài luyện trong bài học (Limio Language)",
    keywords: ["giáo trình", "bài luyện", "đoạn văn", "bài nghe", "câu hỏi trong bài", "đọc hiểu", "kiểm tra câu", "giải thích đáp án", "soạn bài luyện", "học liệu"],
    destinationIds: ["my_courses"],
    body: `Bài luyện là học liệu nằm ngay trong bài: học viên đọc hoặc nghe một đoạn, trả lời rồi bấm "Kiểm tra câu n" để biết đúng sai và xem giải thích. Thầy/cô không cần dựng đề thi. Ở trang soạn khoá, trong bài bấm "+ Thêm hoạt động/tài nguyên", chọn "Bài luyện", đặt tiêu đề (không bắt buộc) rồi lưu; trang "Soạn bài luyện" mở ra. Ở đó bấm "Thêm đoạn văn / bài nghe" để soạn nội dung (có thanh định dạng: đậm, nghiêng, cỡ chữ, tiêu đề, danh sách, bảng; chèn hoặc dán ảnh), "Tải audio" (có ô "Transcript" nhiều dòng; thẻ audio và video có nút "Transcript" để sửa, học viên tự bấm "Xem transcript" khi luyện), ảnh, audio, video đều có nút "Xoá"; hộp thoại tải lên nêu sẵn định dạng và dung lượng (ảnh 5 MB, audio 25 MB, video 100 MB), "Tải video lên" từ máy hoặc "Dán link video" (YouTube, Vimeo, Google Drive…), rồi "Thêm câu hỏi vào đoạn này" và chọn dạng câu (một đáp án, nhiều đáp án, Đúng/Sai/Không có thông tin, điền khuyết, trả lời ngắn, "Tự luận", sắp xếp, ghép cặp, số, kéo thả). Mỗi câu có ô "Giải thích đáp án" hiện cho học viên sau khi kiểm tra. Dùng nút mũi tên để đổi thứ tự, "Xem trước" để làm thử như học viên (không lưu kết quả). Muốn sửa lại sau này, bấm "Soạn bài luyện" ở hàng khối trong bài. Bài luyện không vào sổ điểm; lần kiểm tra đầu của mỗi câu được tính vào nhãn kỹ năng của bài (khoá bật cá nhân hoá). Khối chưa có câu hỏi thì học viên chưa thấy. Nhân bản bài hoặc khoá thì Bài luyện được sao chép theo.`,
    useCases: [
      `Dạy một bài đọc hiểu, thầy/cô thêm một đoạn văn và 5 câu hỏi vào đúng bài để học viên đọc rồi kiểm tra từng câu ngay trên trang.`,
      `Bài nghe của một unit cần kiểm tra ngay sau khi học viên nghe xong, nên thầy/cô tải âm thanh vào một đoạn và thêm câu hỏi nghe hiểu cho đoạn đó.`,
    ],
  },
  {
    id: "giao-trinh-bai-luyen-tu-luan",
    title: "Câu tự luận trong Bài luyện: bài mẫu, audio mẫu, trả lời bằng giọng nói, AI nhận xét",
    keywords: ["tự luận", "câu mở", "bài mẫu", "sample answer", "audio bài mẫu", "trả lời bằng giọng nói", "ghi âm", "ai nhận xét", "góp ý ai", "tiêu chí đánh giá", "bài luyện", "câu hỏi mở"],
    destinationIds: ["my_courses"],
    body: `Câu "Tự luận" (trả lời mở) có ở trang "Soạn bài luyện": bấm "Thêm câu hỏi vào đoạn này" rồi chọn "Tự luận". Học viên gõ câu trả lời, bấm "Kiểm tra câu n" thì thấy góp ý của AI (nếu bật) và khối bài mẫu bên dưới câu trả lời của mình. Form câu có: "Bài mẫu (Sample answer)" (chữ, học viên chỉ thấy sau khi kiểm tra); "Audio bài mẫu" (bấm "Tải tệp audio lên", MP3, OGG, WAV, M4A hoặc WebM tối đa 25 MB; có nghe thử và nút "Xoá"; chưa có nút tạo giọng đọc tự động); "Tiêu chí đánh giá cho AI" (điều AI cần xét khi góp ý, để trống thì AI chỉ dựa vào đề và bài mẫu); "Số từ tối thiểu"; hai ô tích "Cho trả lời bằng giọng nói" và "AI nhận xét câu trả lời", mặc định bật, tắt ô nào thì học viên không thấy phần đó. Góp ý của AI không có điểm, không qua thầy/cô duyệt và không vào sổ điểm; AI không chấm phát âm. Muốn đổi nội dung thì bấm "Sửa" ở câu; audio cũ không còn dùng sẽ được dọn khi lưu. Phần ghi âm và góp ý chỉ chạy ở khoá bật chế độ ngoại ngữ.`,
    useCases: [
      `Thầy/cô cho học viên trả lời một câu mở trong sách (ví dụ hỏi học viên đã học được những điều gì) rồi đối chiếu với bài mẫu lấy từ Teacher's Book, nên dán bài mẫu vào ô "Bài mẫu (Sample answer)".`,
      `Thầy/cô muốn học viên luyện nói trước khi vào lớp, nên để bật "Cho trả lời bằng giọng nói" và tải audio đọc bài mẫu để học viên nghe mẫu sau khi kiểm tra.`,
    ],
  },
  {
    id: "giao-trinh-bai-luyen-hoi-thoai-ban-ao",
    title: "Hội thoại với bạn ảo trong Bài luyện: đóng vai theo kịch bản hoặc nói tự do",
    keywords: ["hội thoại", "bạn ảo", "đóng vai", "work in pairs", "làm cặp", "nói tự do", "chatbot", "kịch bản hội thoại", "cụm mục tiêu", "luyện nói", "bài luyện"],
    destinationIds: ["my_courses"],
    body: `Khi sách bảo làm việc theo cặp (work in pairs) mà học viên tự học không có bạn, câu "Tự luận" ở trang "Soạn bài luyện" có ô "Hội thoại với bạn ảo (tuỳ chọn)" với hai kiểu. "Đóng vai theo kịch bản": thầy/cô gõ "Kịch bản hội thoại" (mỗi dòng "A: …" hoặc "B: …", ít nhất 2 lượt), có thể đặt "Tên vai A (tuỳ chọn)", "Tên vai B (tuỳ chọn)" và tải "Audio lượt n"; học viên chọn đóng A hoặc B, nghe vai kia, ghi âm lượt của mình và thấy từ nào máy nghe được. "Nói tự do với bạn ảo (chatbot)": thầy/cô điền "Tình huống", "Lời mở đầu của bạn ảo (tiếng Anh)", "Cụm mục tiêu" và "Số lượt tối đa (4–12)", rồi tuỳ chọn các ô giúp học viên chuẩn bị: "Đoạn nói mẫu" (bọc mẫu câu trong dấu ** ** để tô sáng) kèm "Audio đoạn nói mẫu", "Ý tưởng gợi ý", "Mẫu câu" (câu tiếng Anh có chỗ trống ___ rồi dấu | rồi nghĩa), "Cụm từ hữu ích" và "Từ vựng" (mỗi dòng mục | nghĩa). Học viên bấm "Chuẩn bị" để mở một cửa sổ duy nhất có đoạn mẫu (nghe, đọc) và các gợi ý, rồi bấm "Bắt đầu"; bạn ảo nói trước, học viên gõ hoặc nói (chỗ trống ___ phải điền mới gửi được) và bấm "Nhận xét bằng AI" ở cuối. Khi bị bí, học viên bấm lại "Chuẩn bị" ở đầu khung chat để nghe lại, xem lại và bấm một gợi ý để chèn vào ô. Mọi phiếu có công thức ba bước (trả lời, thêm lý do, hỏi lại); khoá tiếng Anh có khay "Khi bị bí". Cả hai kiểu không lưu bản ghi âm, không có điểm; chọn một kiểu cho mỗi câu.`,
    useCases: [
      `Sách có bài làm cặp (work in pairs, luyện lại các hội thoại) mà học viên tự học không có bạn, nên thầy/cô gõ hội thoại vào "Kịch bản hội thoại" (mỗi dòng "A: …" hoặc "B: …") để học viên đóng một vai còn vai kia là audio mẫu.`,
      `Thầy/cô muốn học viên tự nghĩ câu thay vì đọc kịch bản có sẵn, nên chọn "Nói tự do với bạn ảo (chatbot)", đặt tình huống chọn đồ mang theo khi rời nhà gấp và liệt kê vài cụm mục tiêu của bài.`,
      `Lớp có nhiều học viên hay đứng hình khi nói với bạn ảo, nên thầy/cô điền cho từng phiếu một "Đoạn nói mẫu" có audio, vài "Mẫu câu" có chỗ trống kèm nghĩa tiếng Việt, mấy "Cụm từ hữu ích" và "Từ vựng" để học viên nghe, đọc, bấm chèn rồi tự điền ý của mình.`,
    ],
  },
  {
    id: "giao-trinh-bai-luyen-hoan-thanh-bai",
    title: "Bài luyện tính vào việc hoàn thành bài của học viên",
    keywords: ["hoàn thành bài", "bài xong", "đã xong", "tiến độ", "bài luyện", "kiểm tra mọi câu", "học viên chưa xong bài", "không hoàn thành"],
    destinationIds: ["my_courses"],
    body: `Bài có khối Bài luyện thì học viên đã ghi danh chỉ được tính "Đã xong" khi đã bấm kiểm tra mọi câu của các khối luyện trong bài; cuộn hết trang không còn đủ. Đầu trang bài có mục "Bài luyện" kèm số câu đã kiểm tra trên tổng số câu (ví dụ 2/5), và thanh phần trăm gộp cả mục này. Khối luyện bị ẩn hoặc chưa có câu nào thì không tính. Bài đã xong từ trước thì giữ nguyên. Giảng viên bấm "Xem như học viên" chỉ xem thử, không ghi nhận gì. Câu nói với bạn ảo hoặc đóng vai cũng phải kiểm tra, riêng câu tự luận thì vẫn tính là đã kiểm tra dù phần nhận xét của AI chưa có (hết hạn mức hoặc chưa cấu hình AI).`,
    useCases: [
      `Học viên báo đã học hết bài mà bài vẫn chưa "Đã xong", thầy/cô hỏi vì sao và được giải thích rằng bài có Bài luyện nên còn câu chưa bấm kiểm tra, mở đầu trang bài sẽ thấy mục Bài luyện cho biết còn thiếu bao nhiêu câu.`,
      `Thầy/cô muốn học viên bắt buộc làm hết phiếu trước khi qua bài sau, nên thêm khối Bài luyện vào bài thay vì chỉ để học liệu đọc, vì khi đó bài chỉ hoàn thành sau khi mọi câu được kiểm tra.`,
    ],
  },
  {
    id: "bai-giang-tao",
    title: "Tạo slide tương tác (Limio-Live)",
    keywords: ["bài giảng", "slide", "powerpoint", "pptx", "limio-live", "dàn ý", "tài liệu", "bài giảng tương tác", "slide tương tác", "mô tả chủ đề", "soạn bài giảng", "tạo bài giảng", "nhập powerpoint"],
    destinationIds: ["live_from_document", "live_from_pptx", "live_decks"],
    body: `Vào "Slide của tôi" rồi bấm "Tạo slide". Trang chỉ có một ô: thầy/cô mô tả bài giảng muốn soạn (chủ đề, người học, mục tiêu, điều cần nhấn mạnh; tối đa 2.000 ký tự). Có tài liệu thì bấm "Đính kèm tài liệu" hoặc kéo tệp vào ô; mỗi bài chỉ một tệp (Word, PDF, .txt, .md tối đa 10 MB, hoặc PowerPoint .pptx tối đa 50 MB), AI bám sát tài liệu và làm theo mô tả. Dán đoạn văn dài vào ô thì đoạn đó tự thành tài liệu. Không có tài liệu thì AI soạn từ kiến thức chung, có công tắc "Tìm thêm nguồn trên internet" nếu quản trị đã bật. Chọn thời lượng 15, 30, 45 hoặc 90 phút rồi bấm "Soạn dàn ý". Tài liệu là PowerPoint thì nút thành "Nhập PowerPoint", mở trang "Tạo slide từ PowerPoint" với tệp đã đọc sẵn; ở đó chọn "Giữ ý, làm đẹp lại" (giữ nguyên slide gốc, AI chỉ viết thêm các slide tương tác) hoặc "Soạn lại mạch" (AI dựng lại dàn ý, tốn token), xem màn đối chiếu rồi sang dàn ý. Mọi cách tạo đều có ít nhất 5 slide tương tác (90 phút: 10), nhiều loại khác nhau. Ở trang "Dàn ý bài giảng" thầy/cô sửa, thêm, xoá, kéo đổi thứ tự các slide, chọn loại slide và bố cục; mọi sửa tự lưu và không tốn lượt AI. Cuối cùng bấm "Tạo N slide" ở thanh dưới cùng; bài đã có slide thì nút thành "Cập nhật slide theo dàn ý". Nội dung AI viết từ kiến thức chung luôn cần thầy/cô kiểm tra trước khi dạy.`,
    useCases: [
      `Sáng nay sắp lên lớp mà chưa có slide, thầy/cô chỉ cần mô tả chủ đề và chọn thời lượng 30 phút để Limio dựng dàn ý rồi slide.`,
      `Đã có bài PowerPoint cũ, thầy/cô đính kèm tệp rồi chọn Giữ ý, làm đẹp lại để dùng lại slide cũ và có thêm các slide tương tác.`,
      `Có sẵn giáo trình dạng Word, thầy/cô đính kèm tệp và ghi trong ô mô tả rằng muốn dạy cho sinh viên năm nhất, AI soạn dàn ý bám sát giáo trình theo đúng ý đó.`,
    ],
  },
  {
    id: "bai-giang-chinh-dan-y",
    title: "Chỉnh dàn ý slide bằng AI hoặc soạn lại từ đầu",
    keywords: ["chỉnh dàn ý", "sửa dàn ý", "soạn lại dàn ý", "làm lại dàn ý", "dàn ý chưa ưng", "rút ngắn dàn ý", "bớt slide", "thêm ví dụ", "đổi hướng bài giảng", "quay lại bản trước", "soạn lại từ đầu"],
    destinationIds: ["live_decks"],
    body: `Ở trang "Dàn ý bài giảng", cột phải có hộp "Chỉnh dàn ý bằng AI". Thầy/cô gõ lời dặn (từ 5 đến 1.000 ký tự, ví dụ rút còn 12 slide, thêm ví dụ cho sinh viên năm nhất) hoặc bấm một gợi ý có sẵn: "Rút ngắn lại", "Thêm ví dụ thực tế", "Bớt lý thuyết, thêm hoạt động", "Dễ hiểu hơn cho người mới"; gợi ý chỉ điền vào ô, thầy/cô sửa được rồi mới bấm "Chỉnh dàn ý" (hoặc Ctrl/Cmd+Enter). AI sửa đúng dàn ý đang hiện, kể cả phần thầy/cô vừa sửa tay, giữ nguyên các slide không liên quan và không tự thêm slide tương tác. Muốn làm lại hẳn thì bấm dòng chữ "Soạn lại từ đầu": AI soạn lại từ tài liệu hoặc mô tả ban đầu, có hỏi xác nhận vì phần sửa tay sẽ mất. Chưa ưng thì bấm "Quay lại bản trước" ngay trong thanh hiện ra sau khi chỉnh (thanh này không tự biến mất). Mỗi lần chỉnh tốn token AI, có ghi ước tính dưới nút. Slide đã tạo không tự đổi: sau khi chỉnh dàn ý, thầy/cô bấm "Cập nhật slide theo dàn ý" để slide theo kịp. Hộp này không có ở bài nhập từ PowerPoint giữ nguyên slide gốc.`,
    useCases: [
      `AI soạn dàn ý 20 slide nhưng buổi chỉ có 30 phút thực dạy, thầy/cô gõ lời dặn rút còn 14 slide, bớt lý thuyết rồi bấm Chỉnh dàn ý thay vì xoá từng slide.`,
      `Thấy dàn ý đi sai hướng ngay từ đầu, thầy/cô bấm Soạn lại từ đầu kèm lời dặn mới về người học; không ưng bản mới thì bấm Quay lại bản trước.`,
    ],
  },
  {
    id: "bai-giang-trinh-sua",
    title: "Chỉnh slide, nhờ AI, giao diện và thương hiệu bài giảng",
    keywords: ["chỉnh slide", "sửa slide", "bố cục slide", "nhờ ai", "giao diện slide", "thương hiệu", "logo", "bìa", "ảnh slide", "hoàn tác slide", "phiên bản slide", "thêm slide", "biểu đồ", "bảng slide"],
    destinationIds: ["live_decks"],
    body: `Mở một bài giảng từ "Slide của tôi" để vào trình sửa. Cột trái là danh sách slide kéo thả; nút "Thêm slide" mở hộp chọn loại (tương tác, trình bày, nhập PDF hoặc từ khoá học), và rê chuột vào khe giữa hai slide thì hiện nút [+] để chèn đúng chỗ. Bấm một slide hoặc nút "Sửa" để mở cửa sổ có hai tab: "Nội dung" (sửa chữ, thẻ, bảng, biểu đồ, bìa 10 kiểu) và "Nhờ AI" (chat theo từng slide, có nút nhanh như "Viết ngắn hơn", "Thêm ví dụ"; AI đề xuất thì bấm "Áp dụng" hoặc "Bỏ"). Bố cục có Bìa, Chữ và hình, Danh sách, Ba thẻ, So sánh hai cột, Các bước, Số liệu, Trích dẫn, Tóm tắt, Bảng, Biểu đồ. Ở ô hình, bấm "Đổi" để tải ảnh riêng hoặc chọn hình minh hoạ. Slide Chữ và hình có mục "Kiểu trình bày" (mặc định "Tự động": hệ thống xen kẽ hình bên phải, hình bên trái, hình tràn nửa slide, hình trên ý dưới, hình nền khối chữ phủ, hình nhỏ có chú thích để các slide liền nhau không giống nhau) và mục "Khung hình" (bo góc, tròn, vòm, lục giác, hình giọt, lá, khung lệch; mặc định theo bài). Mục "Phiên bản" cho khôi phục bản trước khi sửa. Nút "Giao diện" có 18 giao diện màu, hoa văn, mục "Khung hình" (khung ô hình của cả bài) và mục "Ngôn ngữ của slide" (AI viết slide mới theo ngôn ngữ này, không dịch slide đã có); hộp "Thương hiệu của bài giảng" cho đặt logo, bảng màu 3 ô, hoặc dùng bộ thương hiệu của trường nếu quản trị trường đã đặt. Ô "Note" ở cột phải là ghi chú giảng, chỉ diễn giả thấy.`,
    useCases: [
      `Một slide có quá nhiều chữ, thầy/cô mở Nhờ AI và chọn Viết ngắn hơn.`,
      `Muốn bài giảng có nhận diện của trường hay của khoa, thầy/cô đặt logo và màu thương hiệu một lần cho cả bài.`,
      `Bài có nhiều slide Chữ và hình trông giống nhau, thầy/cô chọn một khung hình khác cho cả bài ở menu Giao diện, hoặc đổi kiểu trình bày của từng slide.`,
    ],
  },
  {
    id: "bai-giang-trinh-chieu",
    title: "Trình chiếu bài giảng, tương tác với lớp, chia sẻ và đồng giảng viên",
    keywords: ["trình chiếu", "presenter", "máy chiếu", "qr", "quét qr", "kết quả tương tác", "lịch sử tương tác", "chia sẻ bài giảng", "tải pdf", "link xem", "kết thúc buổi", "đồng giảng viên", "cùng soạn", "chia sẻ cho đồng nghiệp"],
    destinationIds: ["live_decks"],
    body: `Bấm "Trình chiếu" ở trình sửa để chiếu toàn màn hình; mũi tên bên cạnh cho chọn "Từ đầu", "Từ slide này" hoặc "Presenter view" (xem trước, ghi chú Note và đồng hồ cho diễn giả; Chrome hoặc Edge tự đưa màn chiếu lên máy chiếu ở chế độ toàn màn hình khi máy nối màn hình mở rộng và đã cấp quyền "Quản lý cửa sổ": lần đầu bấm nút "Cho phép" ngay dưới mục Presenter view trong menu). Mỗi trang tương tác (Trắc nghiệm, Vote, Word Cloud, Dán Note, Draw-it, Whiteboard) có mã QR và mã tham gia riêng; bấm "Hiện QR trên màn chiếu" hoặc phím Q, học viên có thể vào ẩn danh hoặc đăng nhập. Nút "Kết thúc" cho chọn giữ phiên, lưu phiên và đổi mã mới, hoặc xoá kết quả và tạo phiên mới. Nút "Lịch sử" xem kết quả từng slide của các phiên đã chạy. Nút "Chia sẻ" tạo link xem chỉ đọc dạng /bai-giang/mã, ai có link cũng xem được không cần đăng nhập và tải được PDF; link không hiện ghi chú giảng, đáp án trắc nghiệm hay slide đã ẩn, và "Tạo link mới" làm link cũ hết hiệu lực. Nút "Đồng giảng viên" (cạnh "Chia sẻ") cho chủ bài thêm đồng nghiệp bằng email của tài khoản Limio đã có để cùng soạn slide, nhờ AI chỉnh và trình chiếu; hệ thống không gửi thư mời. Đồng giảng viên không xoá bài, không bật link chia sẻ và không thêm người khác, và tự rời bằng nút "Rời bài giảng này". Bài được chia sẻ hiện ở mục "Được chia sẻ với tôi" bên dưới danh sách trong "Slide của tôi".`,
    useCases: [
      `Giữa buổi giảng, thầy/cô chiếu mã QR của trang Word Cloud để cả lớp nhập một từ khoá rồi cùng thảo luận.`,
      `Sau buổi học, thầy/cô tạo link xem chỉ đọc để gửi học viên xem lại hoặc tải PDF.`,
      `Hai thầy/cô cùng dạy một học phần, thầy/cô bấm Đồng giảng viên rồi nhập email của đồng nghiệp để hai người cùng soạn và cùng chiếu một bài giảng.`,
    ],
  },
  {
    id: "hoat-dong-nhanh",
    title: "Hoạt động nhanh trên lớp",
    keywords: ["bình chọn", "vote", "poll", "đám mây từ", "word cloud", "padlet", "bảng ý tưởng", "draw", "vẽ", "bảng trắng", "đếm ngược", "gọi tên", "chia nhóm", "phân nhóm", "gameshow", "phiên đã chơi", "kết quả gameshow", "sôi nổi", "tương tác lớp", "hoạt động lớp", "thùng rác"],
    destinationIds: ["teaching_tools", "poll", "wordcloud", "board", "timer", "grouping", "gameshow"],
    body: `Mục Limio-Live trong menu có các công cụ dùng ngay khi đứng lớp. Nhóm "Hoạt động nhanh" gồm Vote (bình chọn một câu hỏi), Word Cloud (đám mây từ khoá), Padlet (bảng ý tưởng để mỗi người ghim một ý), Draw-it (cả lớp vẽ minh hoạ) và Whiteboard (bảng trắng chung). Nhóm "Điều hành lớp học" gồm Đếm ngược, Gọi tên (chọn ngẫu nhiên một học viên), Phân nhóm và Gameshow (hỏi đáp có tính điểm; màn chiếu có nhạc nền và hiệu ứng, bấm nút loa "Tắt nhạc" nếu thầy/cô muốn lớp yên tĩnh; ở phòng chờ, bấm vào mã QR để phóng to cho cả lớp quét). Xem lại kết quả Gameshow: ở trang "Tạo Gameshow", bấm "Phiên đã chơi", chọn phiên để xem bảng "Xếp hạng" và phần "Từng câu" (tỉ lệ đúng, số người chọn mỗi phương án; bấm "Sai nhiều nhất" để xếp câu sai nhiều lên đầu, "Chiếu câu này" để chiếu riêng một câu khi chữa bài), bấm "Xuất Excel" để tải về; ngay khi chơi xong cũng có nút "Xem kết quả chi tiết" trên màn hình chủ trò. Chỉ người tạo phiên xem được. Mở một công cụ, bấm nút tạo ("Tạo Vote", "Tạo Word Cloud", "Tạo bảng mới"...) rồi bắt đầu; riêng Word Cloud có 4 nút chọn cách hiện kết quả trên màn hình là "Thẻ màu", "Đám mây chữ", "Bong bóng" và "Thanh xếp hạng", và slide Word Cloud trong bài giảng có dòng "Cách hiện trên màn chiếu" để chọn kiểu cho từng slide; các phiên đã tạo nằm ở danh sách bên dưới với ô tìm, lọc theo thời gian, chọn nhiều phiên để xoá và "Dọn ... trống". Xoá chỉ chuyển vào "Thùng rác", giữ 30 ngày rồi mới xoá hẳn; có "Khôi phục" và "Hoàn tác" ngay sau khi xoá.`,
    useCases: [
      `Mở đầu buổi học, thầy/cô dùng Vote hỏi nhanh cả lớp một câu để biết mức độ nắm bài trước.`,
      `Khi cần thảo luận nhóm, thầy/cô dùng Phân nhóm rồi đặt Đếm ngược năm phút.`,
      `Sau một phiên Gameshow ôn tập, thầy/cô mở Phiên đã chơi, bấm Sai nhiều nhất để thấy ngay câu nào nhiều người sai rồi giảng lại câu đó ở buổi sau.`,
    ],
  },
  {
    id: "van-dap-ai",
    title: "Vấn đáp AI",
    keywords: ["vấn đáp", "oral", "hỏi đáp trực tiếp", "phòng vấn đáp", "soạn đề vấn đáp", "giám khảo ai", "mã tham gia"],
    destinationIds: ["oral_exam_new", "oral_exams"],
    body: `Vào "Phòng vấn đáp" ở menu Vấn đáp AI rồi bấm "Tạo đề vấn đáp mới". Chọn gắn một khoá học hoặc để là đề độc lập; nhập tiêu đề, chọn "Trả lời bằng" (gõ văn bản hay giọng nói), "Ngôn ngữ hỏi-đáp" (tiếng Việt, English hoặc tiếng Trung, không đổi được sau khi tạo), cách AI phản hồi (thi trung lập hay luyện có nhận xét ngắn) và số lượt mỗi sinh viên, rồi bấm "Lưu và tiếp tục". Ở tab "Tài liệu" có hai nút. Bấm "Tải file lên" thì hiện một khung nhỏ: chọn tệp PDF, Word, .txt hoặc .md (tối đa 20 MB), rồi PHẢI bấm "Tải lên" trong khung đó; tệp hiện trong danh sách là đã lưu. Bấm "Nhập danh sách chủ đề" thì gõ "Tiêu đề" và "Nội dung" (mỗi dòng một chủ đề) rồi bấm "Lưu". Nút "Tiếp tục" ở cuối tab chỉ chuyển sang tab "Tổ chức thi", không tự lưu tệp đang chọn dở; nếu chưa bấm "Tải lên" hay "Lưu" mà bấm "Tiếp tục" thì hệ thống vẫn báo chưa có tài liệu. Cần ít nhất một tài liệu trong danh sách trước khi mở buổi. Ở tab "Tổ chức thi" đặt thời lượng mỗi lượt rồi bấm "Mở buổi vấn đáp" để nhận mã tham gia, link và mã QR; học viên đã ghi danh vào từ trang khoá. Nút "Thử vấn đáp" cho tự thử mà không tạo lượt. Khi chấm, bấm "Chấm bằng AI" để lấy đề xuất, sửa "Điểm của bạn" rồi "Chốt điểm"; điểm luôn do giảng viên duyệt. Trang chấm có "Xuất điểm (Excel)"; muốn lưu nội dung phiên, tick ô trước tên học viên hoặc "Chọn tất cả" rồi bấm "Xuất Word" (một người) hay "Xuất n file Word (.zip)" (nhiều người), không tick ai thì nút là "Xuất tất cả file Word (.zip)". Rubric nhập ở trang chấm, xem mục rubric.`,
    useCases: [
      `Học viên cần luyện nói mà thầy/cô không đủ thời gian hỏi từng em, thầy/cô mở phòng vấn đáp để AI hỏi thay.`,
      `Muốn đánh giá tư duy bằng vấn đáp, thầy/cô tải giáo trình lên, đặt rubric rồi duyệt điểm AI đề xuất.`,
    ],
  },
  {
    id: "van-dap-cong-gio",
    title: "Cộng giờ cho buổi vấn đáp AI đang thi",
    keywords: ["cộng giờ", "thêm giờ", "gia hạn vấn đáp", "thêm thời gian", "hết giờ vấn đáp", "live vấn đáp"],
    destinationIds: ["oral_exams"],
    body: `Đang thi mà sinh viên cần thêm giờ thì mở đề vấn đáp rồi bấm "Live" ở đầu trang. Trên thẻ của từng sinh viên đang thi có "Cộng giờ:" với "+2p", "+5p", "+10p"; đầu trang có "Cộng giờ cho cả lớp đang thi (n)" với "+2 phút", "+5 phút", "+10 phút". Mỗi lần bấm đều hỏi xác nhận và cộng được nhiều lần. Đồng hồ của sinh viên tự tăng trong khoảng 10 giây, không phải tải lại trang. Lượt đã nộp hoặc đã hết giờ thì không cộng được và không mở lại được. Sinh viên vào thi sau dùng "Thời lượng mỗi lượt thi" đặt ở tab "Tổ chức thi".`,
    useCases: [
      `Giữa buổi vấn đáp mạng phòng máy chập chờn, thầy/cô mở trang Live và cộng thêm năm phút cho cả lớp đang thi.`,
      `Một sinh viên bị hỏng micro phải đổi máy, thầy/cô cộng giờ riêng cho em ấy trên thẻ ở trang Live.`,
    ],
  },
  {
    id: "dau-truong",
    title: "Đấu trường",
    keywords: ["đấu trường", "tournament", "cuộc thi", "xếp hạng", "thi đua", "nhiệm vụ", "nộp muộn", "đội"],
    destinationIds: ["tournaments"],
    body: `"Đấu trường của tôi" dùng để tổ chức cuộc thi nhiều vòng có xếp hạng nhằm tạo động lực học; đây cũng là nơi duy nhất giảng viên tự đặt điểm XP. Một đấu trường có các tab Thông tin cơ bản, Nhiệm vụ, Đăng ký, Giám khảo, Giải thưởng và Bảng xếp hạng. Mỗi nhiệm vụ tạo qua 3 bước và có 5 kiểu: làm bài kiểm tra, nộp bài do giảng viên chấm, nộp bài cho bạn học chấm chéo, nộp liên kết hoặc tệp, và tự tính theo việc học trong khoá. Chấm chéo bắt buộc có bảng "Tiêu chí chấm". Có ô "Cho nộp muộn" ở một số kiểu, bài muộn có nhãn "Nộp muộn". Giảng viên đổi tên đội ở tab "Đăng ký", và ở trang bài nộp của nhiệm vụ có thể bấm "Xem bài" để xem trước và chấm nhanh bằng "Đạt" hoặc "Chưa đạt".`,
    useCases: [
      `Đầu một chương mới, thầy/cô tổ chức Đấu trường kéo dài một tuần với vài nhiệm vụ nộp bài để tạo động lực.`,
      `Muốn học viên học hỏi lẫn nhau, thầy/cô đặt nhiệm vụ chấm chéo kèm bảng Tiêu chí chấm.`,
    ],
  },
  {
    id: "tro-giang-ai",
    title: "Trợ giảng AI của học viên (khác với Limio)",
    keywords: ["trợ giảng ai", "trợ giảng", "hỏi ai về đoạn này", "ai trong bài học", "ai của học viên", "học viên hỏi ai", "khác nhau", "phân biệt", "nút tròn"],
    destinationIds: ["my_courses"],
    body: `Trợ giảng AI là nút tròn nổi ở trang bài học của học viên đã ghi danh, dành cho học viên: các em hỏi bài và được gợi ý từng bước để tự hiểu, không được đưa thẳng đáp án bài tập. Học viên cũng có thể bôi đen một đoạn trong bài (hoặc bấm đúp một từ), menu hiện ngay dưới đoạn chọn, rồi chọn "Hỏi AI về đoạn này". Trợ giảng AI không hiện ở chế độ xem trước của giảng viên, và các lượt hỏi được tính vào Token AI. Lily thì khác: Lily là trợ lý ảo của riêng thầy/cô trên Limio, có biểu tượng màu hồng, ở khu vực giảng viên, giúp thầy/cô dùng các tính năng và gợi ý việc nên làm; còn Trợ giảng AI là của học viên trong bài học.`,
    useCases: [
      `Học viên đang vướng một bài tập, thầy/cô nhắc các em dùng Trợ giảng AI để được gợi ý từng bước trước khi hỏi thầy/cô.`,
      `Thầy/cô khuyến khích học viên bôi đen đoạn khó trong bài và hỏi AI để hiểu ngay tại chỗ.`,
    ],
  },
  {
    id: "giang-vien-cua-khoa",
    title: "Mời đồng nghiệp hoặc trợ giảng cùng dạy một khoá",
    keywords: ["đồng nghiệp", "cùng dạy", "dạy cùng", "dạy chung", "mời giảng viên", "thêm giảng viên", "thêm trợ giảng", "đồng giảng viên của khoá", "co-teacher", "co-instructor", "colleague", "invite a teacher", "teaching assistant", "share my course", "gỡ giảng viên", "chủ khoá"],
    destinationIds: ["my_courses"],
    body: `Limio CÓ cho nhiều người cùng dạy một khoá. Trong khoá, vào tab "Tổng quan", bấm "Sửa" rồi kéo xuống mục "Giảng viên": nhập email của người cần mời, chọn vai trò và bấm "Thêm". Có ba vai trò: "Đồng giảng viên" sửa được nội dung như chủ khoá; "GV không chỉnh sửa" chấm bài và can thiệp lúc thi nhưng không sửa nội dung; "Trợ giảng" chỉ chấm bài. Người chưa có tài khoản sẽ được tạo tài khoản và nhận email đặt mật khẩu; người đã có tài khoản thấy khoá ở lần đăng nhập tiếp theo. Chỉ chủ khoá thêm hoặc gỡ được người khác ở trang này. Nút "Gỡ" hiện số lớp và buổi sắp tới người đó đang phụ trách, và cho chọn người nhận bàn giao. Mời cùng soạn riêng một bài trình chiếu thì dùng nút "Đồng giảng viên" trên trình sửa của bài đó.`,
    useCases: [
      `Hai thầy/cô cùng dạy một học phần, chủ khoá thêm người kia làm Đồng giảng viên để cả hai cùng sửa bài học và đề thi.`,
      `Lớp đông vào mùa chấm bài, thầy/cô thêm một Trợ giảng để người đó chỉ chấm bài mà không đổi được nội dung khoá.`,
    ],
  },
  {
    id: "ma-kich-hoat-va-bao-cao",
    title: "Mã kích hoạt và Báo cáo nhà xuất bản",
    keywords: ["mã kích hoạt", "mã sách", "in mã", "lô mã", "nhà xuất bản", "sách điện tử", "bán khoá", "doanh thu", "đối soát", "báo cáo", "bao nhiêu người mua", "kích hoạt", "người xem báo cáo"],
    destinationIds: ["my_courses"],
    body: `Khối "Mã kích hoạt" nằm ở tab Tổng quan của khoá và chỉ hiện khi khoá có giá lớn hơn 0 và mở cho mọi người tự đăng ký. Bấm "Tạo lô" để tạo một lô mã cho một đợt in; mỗi lô có nút "Xuất CSV mã chưa dùng" để gửi nhà in và nút "Thu hồi cả lô" khi lô bị thất lạc (người đã kích hoạt vẫn giữ quyền học). Cạnh tiêu đề khối có liên kết "Xem báo cáo phát hành và doanh thu", mở trang "Báo cáo nhà xuất bản" của khoá đó; trang này cũng mở được từ menu tài khoản ở góc trên bên phải. Trang chỉ để xem, gồm bốn phần: Phát hành (mã đã kích hoạt theo lô và theo tuần), Doanh thu (đơn mua trực tiếp theo tháng và theo gói, có nút "Xuất CSV đối soát"), Người học (số người và nguồn ghi danh, không kèm tên) và Học liệu (mức nắm vững theo bài, câu hỏi bị sai nhiều, tỉ lệ học viên mở bài nên xem lại). Chọn khoảng "30 ngày", "90 ngày" hoặc "Từ đầu" ở góc trên. Nhóm dưới 10 người thì trang không hiện tỉ lệ để không suy ra được từng người. Quản trị trường có thể cho người của nhà xuất bản xem báo cáo mà không sửa được khoá: vào "Thành viên trường", phần "Người xem báo cáo", nhập email rồi bấm "Cấp quyền xem báo cáo"; bấm "Thu quyền" để thu lại. Người của trường chỉ thấy các khoá đã được gắn vào trường; việc gắn khoá do quản trị viên nền tảng làm, giảng viên không tự gắn được, nên thầy/cô cần nhờ quản trị viên nếu khoá chưa hiện trong báo cáo của trường.`,
    useCases: [
      `Sau một đợt in sách kèm mã, thầy/cô mở báo cáo để xem đã có bao nhiêu mã được kích hoạt mỗi tuần và lô nào sắp hết hạn kích hoạt.`,
      `Cuối tháng, thầy/cô xuất tệp đối soát doanh thu để gửi bộ phận kế toán của nhà xuất bản.`,
    ],
  },
  {
    id: "quan-tri-nha-xuat-ban",
    title: "Khu quản trị của nhà xuất bản: mã kích hoạt, đơn hàng và hoàn tiền",
    keywords: ["quản trị nhà xuất bản", "admin nhà xuất bản", "hoàn tiền", "đơn hàng", "tìm theo mã đơn", "xác nhận đã hoàn", "hoàn tiền người mua", "đơn mua", "người mua"],
    destinationIds: [],
    body: `Nếu thầy/cô là quản trị của một nhà xuất bản, thanh trái trang quản trị có nhóm "Nhà xuất bản" với "Báo cáo nhà xuất bản", "Mã kích hoạt" và "Đơn hàng và hoàn tiền": thầy/cô tạo lô mã và xem báo cáo cho mọi khoá của nhà mình mà không cần nhờ giảng viên chủ khoá, nhưng không sửa được nội dung khoá và không thấy tên người mua. Ở "Đơn hàng và hoàn tiền", tìm đơn bằng ô "Tìm theo mã đơn" (người mua đọc mã cho thầy/cô), hoàn tiền cho người mua ở cổng thanh toán hoặc ngân hàng trước, rồi bấm "Hoàn tiền" và "Xác nhận đã hoàn" ở dòng đơn để đơn đổi trạng thái và quyền học của người mua đóng lại. Limio không tự chuyển tiền.`,
    useCases: [
      `Thầy/cô là quản trị của nhà xuất bản và muốn tạo lô mã cho một đợt in mới mà không cần nhờ giảng viên chủ khoá mở khoá giúp.`,
      `Một bạn đọc báo đã chuyển khoản nhầm hai lần; thầy/cô hoàn một khoản ở ngân hàng rồi vào "Đơn hàng và hoàn tiền", tìm theo mã đơn bạn ấy gửi và xác nhận hoàn để đóng quyền học của đơn thừa.`,
    ],
  },
  {
    id: "plans",
    title: "Gói tài khoản: xem gói, hạn mức, mua và gia hạn",
    keywords: ["gói", "gói tài khoản", "nâng cấp", "nâng cấp gói", "hạn mức", "dung lượng", "lượt vấn đáp", "gia hạn", "dùng thử", "hết hạn", "mua gói", "thanh toán", "gói pro"],
    destinationIds: ["plans"],
    body: `Trang "Gói tài khoản" ở menu "Phân tích và Báo cáo" (chỉ hiện khi Limio đã bật tầng gói). Ba phần: "Gói đang dùng" (tên gói, gói cá nhân hay của tổ chức, dòng "Dùng đến hết ngày ..."; chưa có gói thì là "Miễn phí"), "Mức đã dùng tháng này" ("Vấn đáp AI" theo lượt, "Dung lượng" theo MB) và "So sánh các gói" (mỗi gói một thẻ ghi hạn mức và giá; gói đang dùng ghi "Đang dùng", chưa có gói thì thẻ Miễn phí ghi "Đang dùng"; gói đang dùng đã cao hơn thì thẻ ghi "Gói hiện tại của thầy/cô đã rộng hơn gói này." nhưng vẫn mua được). Nút ở thẻ theo kỳ 1 tháng hoặc 1 năm, ghi kèm giá. Chỉ gói thầy/cô tự mua mới có nút gia hạn; gói dùng thử hay gói tổ chức cung cấp thì nút vẫn là mua. Bấm nút sang cổng SePay; trả xong gói mới hiện sau vài giây. Trang ghi "Thanh toán trực tuyến chưa mở" thì không có nút mua, thầy/cô liên hệ Limio. Đang dùng thử thì gói mua bắt đầu khi hết dùng thử; gia hạn cộng thêm một kỳ sau ngày hết hạn hiện tại, không mất ngày còn lại. Lượt vấn đáp AI của học viên trừ token ở ví người tạo đề; ví hết thì không bắt đầu được lượt mới (lượt đang làm vẫn xong), mua thêm ở trang Token AI. Dùng thử không giới hạn số lượt, chỉ giới hạn token. Chạm hạn mức thì gói cá nhân có nút "Nâng cấp gói", gói tổ chức thì liên hệ quản trị viên của tổ chức. Trong 30 ngày cuối, đầu trang có thanh báo kèm "Xem gói"; email nhắc gửi trước 14 ngày và 3 ngày. Limio chưa tự động gia hạn.`,
    useCases: [
      `Thầy/cô đang gần hết lượt vấn đáp AI trong tháng và muốn biết đã dùng bao nhiêu, rồi quyết định có nâng cấp gói hay không.`,
      `Thầy/cô thấy học viên báo không bắt đầu được lượt vấn đáp vì ví token AI của thầy/cô đã hết, và muốn biết mua thêm ở đâu.`,
      `Thầy/cô đã tự mua gói Pro, nhận email nhắc gói sắp hết hạn và bấm nút gia hạn 1 năm ở thẻ Pro trước khi hết; một năm mới được cộng tiếp sau ngày hết hạn hiện tại nên những ngày còn lại không bị mất.`,
      `Thầy/cô đang dùng thử và muốn mua gói Pro sớm; trang sẽ cho biết gói mua bây giờ chỉ bắt đầu tính khi hết dùng thử.`,
    ],
  },
];

/** Những điều Limio CHƯA có, để trợ lý không hứa nhầm. Luôn đưa vào prompt (ngắn). */
export const ASSISTANT_LIMITS =
  "Limio chưa có: điểm danh theo định vị GPS hoặc bằng mã số gõ tay (điểm danh QR cũng không chặn được việc bạn trong lớp gửi link, ảnh mã hoặc gọi video cho người vắng để họ điểm danh từ xa); gửi thông báo cho cả lớp; chuyển bài tập sang bài học khác (tạo lại ở bài đúng rồi xoá bài cũ); đính kèm tệp làm rubric (chỉ dán chữ); kéo thả để đổi thứ tự chương (đổi bằng ô Order); bảng tiêu chí chấm nhiều cột và hàng cho bài tập, đề thi hay vấn đáp (rubric ở đó chỉ là một ô văn bản tự do, nhưng AI có đọc nó khi gợi ý điểm; riêng nhiệm vụ Đấu trường chấm chéo có bảng tiêu chí); cài đặt XP hoặc huy hiệu cho giảng viên (chỉ có điểm XP trong Đấu trường); Thư viện mẫu, Template và Soạn kịch bản của Limio-Live (đang phát triển); chức năng đợt thi (chỉ có ca thi và phòng thi); giáo viên check-in; trung tâm tự đóng gói giáo án của mình thành giáo trình dùng lại (giáo trình dựng sẵn do quản trị Limio phát hành); giảng viên trung tâm đề nghị nghỉ hoặc đổi buổi, hay ghi chú riêng vào giáo án; báo cáo sau buổi dạy theo từng học viên; AI chấm ảnh, video hoặc PDF scan; tự động gia hạn gói định kỳ (mỗi kỳ thầy/cô bấm gia hạn); hoàn tiền phần còn lại của gói cũ khi đổi gói; mua gói của tổ chức ở trang Gói tài khoản (gói tổ chức do Limio cấp, liên hệ Limio hoặc quản trị viên của tổ chức).";

// ── Chọn mục liên quan ───────────────────────────────────────────────────────

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

/** Chữ không dấu, chỉ chữ/số, bao hai đầu bằng khoảng trắng để so khớp theo từ nguyên vẹn. */
const normalize = (s: string) => ` ${fold(s).replace(/[^a-z0-9]+/g, " ").trim()} `;

export const MAX_GUIDES_PER_TURN = 3;

/**
 * Chọn tối đa `max` mục hướng dẫn hợp nhất với câu hỏi. Điểm = số từ khoá (cụm) xuất hiện trong câu hỏi hiện tại,
 * cộng nửa điểm cho từ khoá xuất hiện ở các câu trước của giảng viên (giữ mạch hội thoại: "vậy bước tiếp theo?").
 * Không khớp mục nào thì trả mảng rỗng (câu chào, trò chuyện) — prompt không phải mang hướng dẫn.
 */
export function selectGuides(
  message: string,
  previousUserMessages: readonly string[] = [],
  max = MAX_GUIDES_PER_TURN,
  /** Mã mục không dạy trên máy chủ này (vd "plans" khi tầng gói tắt). */
  exclude: ReadonlySet<string> = new Set(),
): GuideEntry[] {
  const now = normalize(message);
  const before = normalize(previousUserMessages.slice(-2).join(" "));
  const scored = GUIDES.filter((g) => !exclude.has(g.id)).map((g) => {
    let score = 0;
    for (const k of g.keywords) {
      const key = normalize(k);
      if (now.includes(key)) score += key.trim().includes(" ") ? 2 : 1;
      else if (before.includes(key)) score += 0.5;
    }
    return { g, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((x) => x.g);
}

// ── Gợi ý ngữ cảnh khi chưa có ý tưởng ──────────────────────────────────────

/**
 * Chọn `n` tình huống dùng tính năng từ các mục khác nhau, mỗi mục một tình huống, bắt đầu từ vị trí xoay theo `seed`
 * (vd ngày trong năm + độ dài hội thoại). Dùng khi chưa có mục hướng dẫn nào khớp (giảng viên chưa có ý tưởng): mỗi
 * ngày, mỗi lượt thấy một nhóm gợi ý khác nhau thay vì lần nào cũng cùng ba tính năng quen thuộc.
 */
export function pickIdeaSeeds(seed: number, n = 5, exclude: ReadonlySet<string> = new Set()): string[] {
  const pool = GUIDES.filter((g) => !exclude.has(g.id));
  const total = pool.length;
  const start = ((Math.floor(seed) % total) + total) % total;
  const out: string[] = [];
  for (let i = 0; i < Math.min(n, total); i++) {
    const g = pool[(start + i * 3) % total]!; // bước 3 để các mục liền kề (cùng chủ đề) không vào cùng lượt
    const u = g.useCases[(Math.floor(seed / total) + i) % g.useCases.length]!;
    out.push(`${g.title}: ${u}`);
  }
  return out;
}
