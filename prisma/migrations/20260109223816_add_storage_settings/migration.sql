-- CreateTable
CREATE TABLE "storage_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templatesPath" TEXT,
    "excelPath" TEXT,
    "generatedPath" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
