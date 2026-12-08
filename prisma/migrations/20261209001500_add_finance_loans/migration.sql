-- CreateEnum
CREATE TYPE "LoanDirection" AS ENUM ('LENT', 'BORROWED');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('OPEN', 'PARTIAL', 'SETTLED');

-- CreateTable
CREATE TABLE "LoanRecord" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "direction" "LoanDirection" NOT NULL,
    "personName" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "returnedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'PKR',
    "givenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMPTZ(3),
    "status" "LoanStatus" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LoanRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoanRecord_userId_status_dueDate_idx" ON "LoanRecord"("userId", "status", "dueDate");

-- AddForeignKey
ALTER TABLE "LoanRecord" ADD CONSTRAINT "LoanRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
