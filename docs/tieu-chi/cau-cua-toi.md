# Câu của tôi: đặt câu, được sửa, được vẽ, ôn cùng thẻ (A4)

Người học tự đặt một câu với một thẻ từ của khoá. Câu đã sửa (và hình vẽ từ câu đó) đi kèm thẻ ở những lần ôn sau.

| # | Cho trước | Khi | Thì |
|---|---|---|---|
| AC1 | Học viên đang ghi danh còn hạn, thẻ nhìn thấy được | gửi một câu 3–40 từ, tối đa 200 ký tự | máy trả: câu đã sửa (giữ ý người học), một hai câu giải thích, câu có dùng đúng cụm hay không; trừ ví AI của học viên |
| AC2 | Câu ngắn hơn 3 từ hoặc dài quá | gửi | từ chối, không gọi mô hình, không trừ token |
| AC3 | Chưa ghi danh, hết hạn, khoá chưa xuất bản, thẻ ở bài ẩn hay khoá | gửi | từ chối, không gọi mô hình |
| AC4 | Nhóm đối chứng (`minimal`) | gửi | từ chối: sửa câu bằng AI là một can thiệp phản hồi |
| AC5 | Gửi lại đúng câu cũ | gửi | trả bản cũ, không gọi mô hình, không trừ token |
| AC6 | Đặt câu khác cho cùng thẻ | gửi | thay câu cũ, hình cũ bỏ, chờ vẽ lại |
| AC7 | Mỗi lần mô hình được gọi | xong | phát `flashcard.sentence.checked` mang toạ độ phản hồi (`level`, `levels`, `elaboration`, `sourceKind`), **không mang chữ** người học viết |
| AC8 | Câu dùng đúng cụm và minh hoạ được | | vào hàng chờ vẽ; câu không dùng cụm hoặc không nên vẽ thì không |
| AC9 | Đã có câu | lật thẻ khi ôn, hoặc mở «Câu của tôi» ở bài | thấy câu đã sửa, lời giải thích, và hình khi đã vẽ xong |
| AC10 | Hình của người khác | gọi đường lấy hình | không lấy được: câu và hình chỉ chủ nhân xem |

Giới hạn nói thẳng với người học: câu được gửi tới dịch vụ AI để sửa, dùng hạn mức AI của họ; hình được vẽ theo hàng
đợi nên có thể mất vài giờ.

Không cấp XP và không cập nhật hồ sơ kỹ năng: một câu do máy sửa không phải bằng chứng khách quan.
