-- Mua token AI qua cổng SePay (docs/tieu-chi/mua-token-ai-sepay.md): hình thức thanh toán + mã giao dịch phía cổng.
-- AlterTable
ALTER TABLE "AiTokenOrder" ADD COLUMN     "gatewayTxnRef" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'bank_transfer';
