-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "externalUrl" TEXT;

-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT;

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Assignment_userId_externalSource_externalId_key" ON "Assignment"("userId", "externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarEvent_userId_externalSource_externalId_key" ON "CalendarEvent"("userId", "externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_userId_externalSource_externalId_key" ON "Course"("userId", "externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Task_userId_externalSource_externalId_key" ON "Task"("userId", "externalSource", "externalId");
