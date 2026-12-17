-- Vai người dùng đã chọn ở bộ chuyển vai; null = chưa chọn (giữ thứ tự mặc định cũ).
ALTER TABLE "User" ADD COLUMN "preferredRole" TEXT;
