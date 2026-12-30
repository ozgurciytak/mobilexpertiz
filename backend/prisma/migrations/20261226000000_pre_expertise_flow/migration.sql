-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('PRE', 'DETAILED');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('SUBSCRIPTION', 'PRE_EXPERTISE', 'DETAILED_EXPERTISE');

-- CreateEnum
CREATE TYPE "BalanceStatus" AS ENUM ('PENDING', 'PAID');

-- CreateEnum
CREATE TYPE "DetailedOfferStatus" AS ENUM ('NONE', 'PROPOSED', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "declarationAcceptedAt" TIMESTAMP(3),
ADD COLUMN "declarationVersion" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "purpose" "PaymentPurpose" NOT NULL DEFAULT 'SUBSCRIPTION',
ADD COLUMN "requestId" INTEGER;

-- AlterTable
ALTER TABLE "ExpertiseRequest" ADD COLUMN "requestType" "RequestType" NOT NULL DEFAULT 'PRE',
ADD COLUMN "vehicleUrl" TEXT,
ADD COLUMN "price" DOUBLE PRECISION,
ADD COLUMN "isPaid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "paidAt" TIMESTAMP(3),
ADD COLUMN "parentRequestId" INTEGER;

-- Eski akıştaki (ön ödeme gerektirmeyen) talepler ödenmiş kabul edilir
UPDATE "ExpertiseRequest" SET "isPaid" = true WHERE "price" IS NULL;

-- AlterTable
ALTER TABLE "Report" ADD COLUMN "authorizedName" TEXT,
ADD COLUMN "buyerApprovedAt" TIMESTAMP(3),
ADD COLUMN "buyerRejectedAt" TIMESTAMP(3),
ADD COLUMN "buyerNote" TEXT,
ADD COLUMN "detailedOfferStatus" "DetailedOfferStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "detailedOfferNote" TEXT,
ADD COLUMN "detailedOfferLink" TEXT;

-- CreateTable
CREATE TABLE "ExpertBalance" (
    "id" SERIAL NOT NULL,
    "expertId" INTEGER NOT NULL,
    "requestId" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "BalanceStatus" NOT NULL DEFAULT 'PENDING',
    "paidAmount" DOUBLE PRECISION,
    "paidAt" TIMESTAMP(3),
    "paymentNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpertBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExpertBalance_requestId_key" ON "ExpertBalance"("requestId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExpertiseRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpertiseRequest" ADD CONSTRAINT "ExpertiseRequest_parentRequestId_fkey" FOREIGN KEY ("parentRequestId") REFERENCES "ExpertiseRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpertBalance" ADD CONSTRAINT "ExpertBalance_expertId_fkey" FOREIGN KEY ("expertId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpertBalance" ADD CONSTRAINT "ExpertBalance_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ExpertiseRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
