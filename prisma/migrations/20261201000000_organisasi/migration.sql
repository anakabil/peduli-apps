-- Multi-organisasi (SaaS). Tidak menghapus data: baris yang sudah ada dimasukkan ke organisasi "Organisasi awal"
-- (id org_awal) agar dapat ditinjau lalu dihapus secara sadar dari konsol pengelola sistem.

-- Organisasi dan tautan akun
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "sector" TEXT,
    "address" TEXT,
    "contactEmail" TEXT,
    "logoMime" TEXT,
    "logoData" BYTEA,
    "logoUpdatedAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isOperator" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "demoExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Organization_isDemo_demoExpiresAt_idx" ON "Organization"("isDemo", "demoExpiresAt");

-- Organisasi operator (Nusa Safety): tempat akun pengelola sistem
INSERT INTO "Organization" ("id", "name", "legalName", "sector", "isOperator", "updatedAt")
VALUES ('org_operator', 'Nusa Safety', 'PT Nusa Rendra Jayatama', 'Konsultan K3', true, CURRENT_TIMESTAMP);

CREATE TABLE "AccountToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountToken_tokenHash_key" ON "AccountToken"("tokenHash");
CREATE INDEX "AccountToken_userId_kind_idx" ON "AccountToken"("userId", "kind");

-- Kolom baru, mula-mula boleh kosong agar data lama bisa diisi
ALTER TABLE "User" ADD COLUMN "organizationId" TEXT,
  ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "invitedAt" TIMESTAMP(3),
  ADD COLUMN "passwordSetAt" TIMESTAMP(3);
ALTER TABLE "Area" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Report" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "PointLedger" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Reward" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Redemption" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Consultation" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "organizationId" TEXT;

-- Data yang sudah ada masuk ke "Organisasi awal"
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "User") OR EXISTS (SELECT 1 FROM "Area") OR EXISTS (SELECT 1 FROM "Report")
     OR EXISTS (SELECT 1 FROM "Reward") OR EXISTS (SELECT 1 FROM "Consultation") THEN
    INSERT INTO "Organization" ("id", "name", "updatedAt") VALUES ('org_awal', 'Organisasi awal', CURRENT_TIMESTAMP);
    UPDATE "User" SET "organizationId" = 'org_awal';
    UPDATE "Area" SET "organizationId" = 'org_awal';
    UPDATE "Report" SET "organizationId" = 'org_awal';
    UPDATE "PointLedger" SET "organizationId" = 'org_awal';
    UPDATE "Reward" SET "organizationId" = 'org_awal';
    UPDATE "Redemption" SET "organizationId" = 'org_awal';
    UPDATE "Consultation" SET "organizationId" = 'org_awal';
    UPDATE "AuditLog" SET "organizationId" = 'org_awal';
    -- Pengaturan alur dan pencacah nomor laporan kini per organisasi
    UPDATE "Setting" SET "key" = 'alur:org_awal' WHERE "key" = 'alur';
    UPDATE "Counter" SET "key" = 'report:org_awal:' || substring("key" from 8) WHERE "key" LIKE 'report:%';
  END IF;
END $$;

ALTER TABLE "User" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Area" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Report" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "PointLedger" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Reward" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Redemption" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Consultation" ALTER COLUMN "organizationId" SET NOT NULL;

-- Keunikan kini per organisasi
DROP INDEX "Area_code_key";
DROP INDEX "Report_number_key";
DROP INDEX "User_nik_key";
CREATE UNIQUE INDEX "Area_organizationId_code_key" ON "Area"("organizationId", "code");
CREATE UNIQUE INDEX "Report_organizationId_number_key" ON "Report"("organizationId", "number");
CREATE UNIQUE INDEX "User_organizationId_nik_key" ON "User"("organizationId", "nik");

CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");
CREATE INDEX "Consultation_organizationId_status_createdAt_idx" ON "Consultation"("organizationId", "status", "createdAt");
CREATE INDEX "PointLedger_organizationId_idx" ON "PointLedger"("organizationId");
CREATE INDEX "Redemption_organizationId_status_idx" ON "Redemption"("organizationId", "status");
CREATE INDEX "Report_organizationId_status_idx" ON "Report"("organizationId", "status");
CREATE INDEX "Report_organizationId_createdAt_idx" ON "Report"("organizationId", "createdAt");
CREATE INDEX "Reward_organizationId_idx" ON "Reward"("organizationId");
CREATE INDEX "User_organizationId_role_idx" ON "User"("organizationId", "role");

ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Area" ADD CONSTRAINT "Area_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Reward" ADD CONSTRAINT "Reward_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Redemption" ADD CONSTRAINT "Redemption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
