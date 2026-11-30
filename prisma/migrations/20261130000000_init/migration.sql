-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "DatasetVersion" (
    "id" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "versionLabel" TEXT NOT NULL,
    "fileName" TEXT,
    "filePath" TEXT,
    "checksum" TEXT,
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DatasetVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportJob" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourcePath" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "totalRows" INTEGER,
    "processedRows" INTEGER NOT NULL DEFAULT 0,
    "insertedRows" INTEGER NOT NULL DEFAULT 0,
    "updatedRows" INTEGER NOT NULL DEFAULT 0,
    "skippedRows" INTEGER NOT NULL DEFAULT 0,
    "failedRows" INTEGER NOT NULL DEFAULT 0,
    "lastCheckpoint" INTEGER NOT NULL DEFAULT 0,
    "maxRowsLimit" INTEGER,
    "errorSummary" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportError" (
    "id" TEXT NOT NULL,
    "importJobId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "npi" TEXT,
    "errorMessage" TEXT NOT NULL,
    "rawSnippet" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportError_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxonomyReference" (
    "code" TEXT NOT NULL,
    "grouping" TEXT,
    "classification" TEXT,
    "specialization" TEXT,
    "displayName" TEXT NOT NULL,
    "definition" TEXT,
    "notes" TEXT,
    "version" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxonomyReference_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Provider" (
    "npi" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'A',
    "replacementNpi" TEXT,
    "ein" TEXT,
    "organizationName" TEXT,
    "lastName" TEXT,
    "firstName" TEXT,
    "middleName" TEXT,
    "namePrefix" TEXT,
    "nameSuffix" TEXT,
    "credential" TEXT,
    "sexCode" TEXT,
    "isSoleProprietor" TEXT,
    "isOrganizationSubpart" TEXT,
    "parentOrgLbn" TEXT,
    "parentOrgTin" TEXT,
    "authOfficialLastName" TEXT,
    "authOfficialFirstName" TEXT,
    "authOfficialMiddleName" TEXT,
    "authOfficialTitle" TEXT,
    "authOfficialPhone" TEXT,
    "authOfficialPrefix" TEXT,
    "authOfficialSuffix" TEXT,
    "authOfficialCredential" TEXT,
    "enumerationDate" TIMESTAMP(3),
    "lastUpdateDate" TIMESTAMP(3),
    "certificationDate" TIMESTAMP(3),
    "deactivationDate" TIMESTAMP(3),
    "deactivationReason" TEXT,
    "reactivationDate" TIMESTAMP(3),
    "primaryTaxonomyCode" TEXT,
    "primaryTaxonomyDesc" TEXT,
    "practiceCity" TEXT,
    "practiceState" TEXT,
    "practiceZip" TEXT,
    "practicePhone" TEXT,
    "mailingPhone" TEXT,
    "hasPhone" BOOLEAN NOT NULL DEFAULT false,
    "sourceSystem" TEXT NOT NULL DEFAULT 'BULK_CSV',
    "datasetVersionId" TEXT,
    "rawSourceJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Provider_pkey" PRIMARY KEY ("npi")
);

-- CreateTable
CREATE TABLE "ProviderTaxonomy" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "taxonomyCode" TEXT NOT NULL,
    "taxonomyRefCode" TEXT,
    "slotIndex" INTEGER NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "switchRaw" TEXT,
    "licenseNumber" TEXT,
    "licenseState" TEXT,
    "taxonomyGroup" TEXT,

    CONSTRAINT "ProviderTaxonomy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderAddress" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "addressType" TEXT NOT NULL,
    "line1" TEXT,
    "line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "zip5" TEXT,
    "countryCode" TEXT DEFAULT 'US',

    CONSTRAINT "ProviderAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderPhone" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "phoneType" TEXT NOT NULL,
    "rawNumber" TEXT NOT NULL,
    "normalizedE164" TEXT,
    "isValid" BOOLEAN NOT NULL DEFAULT false,
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ProviderPhone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderSecondaryLocation" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "recordHash" TEXT NOT NULL,
    "line1" TEXT,
    "line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "zip5" TEXT,
    "countryCode" TEXT DEFAULT 'US',
    "phone" TEXT,
    "phoneExt" TEXT,
    "fax" TEXT,
    "normalizedPhoneE164" TEXT,

    CONSTRAINT "ProviderSecondaryLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderOtherName" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "recordHash" TEXT NOT NULL,
    "otherOrganizationName" TEXT NOT NULL,
    "nameTypeCode" TEXT,
    "createdDate" TIMESTAMP(3),

    CONSTRAINT "ProviderOtherName_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderEndpoint" (
    "id" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "recordHash" TEXT NOT NULL,
    "endpointType" TEXT,
    "endpointTypeDesc" TEXT,
    "endpoint" TEXT NOT NULL,
    "affiliation" TEXT,
    "endpointDesc" TEXT,
    "affiliationLegalName" TEXT,
    "useCode" TEXT,
    "useDesc" TEXT,
    "otherUseDesc" TEXT,
    "contentType" TEXT,
    "contentDesc" TEXT,
    "otherContentDesc" TEXT,
    "affLine1" TEXT,
    "affLine2" TEXT,
    "affCity" TEXT,
    "affState" TEXT,
    "affCountry" TEXT,
    "affPostalCode" TEXT,

    CONSTRAINT "ProviderEndpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedSearch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "filtersJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactList" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "tags" TEXT,
    "isDynamic" BOOLEAN NOT NULL DEFAULT false,
    "filterJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactListMember" (
    "id" TEXT NOT NULL,
    "contactListId" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "tags" TEXT,
    "notes" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactListMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "normalizedPhone" TEXT NOT NULL,
    "npi" TEXT,
    "consentStatus" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "providerType" TEXT NOT NULL DEFAULT 'CLOUD_API',
    "language" TEXT NOT NULL DEFAULT 'en_US',
    "category" TEXT NOT NULL DEFAULT 'UTILITY',
    "approvalStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "bodyText" TEXT NOT NULL,
    "variablesJson" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "providerChannel" TEXT NOT NULL DEFAULT 'CLOUD_API',
    "contactListId" TEXT NOT NULL,
    "templateId" TEXT,
    "variableMapJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "totalTargets" INTEGER NOT NULL DEFAULT 0,
    "suppressedCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "repliedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachMessage" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "npi" TEXT NOT NULL,
    "recipientPhone" TEXT NOT NULL,
    "providerChannel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "externalMessageId" TEXT,
    "renderedBody" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "replyText" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportJob_status_createdAt_idx" ON "ImportJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ImportError_importJobId_rowNumber_idx" ON "ImportError"("importJobId", "rowNumber");

-- CreateIndex
CREATE INDEX "TaxonomyReference_classification_idx" ON "TaxonomyReference"("classification");

-- CreateIndex
CREATE INDEX "TaxonomyReference_displayName_idx" ON "TaxonomyReference"("displayName");

-- CreateIndex
CREATE INDEX "Provider_entityType_status_idx" ON "Provider"("entityType", "status");

-- CreateIndex
CREATE INDEX "Provider_status_practiceState_practiceCity_idx" ON "Provider"("status", "practiceState", "practiceCity");

-- CreateIndex
CREATE INDEX "Provider_practiceState_practiceZip_idx" ON "Provider"("practiceState", "practiceZip");

-- CreateIndex
CREATE INDEX "Provider_primaryTaxonomyCode_status_idx" ON "Provider"("primaryTaxonomyCode", "status");

-- CreateIndex
CREATE INDEX "Provider_hasPhone_status_idx" ON "Provider"("hasPhone", "status");

-- CreateIndex
CREATE INDEX "Provider_lastName_firstName_idx" ON "Provider"("lastName", "firstName");

-- CreateIndex
CREATE INDEX "Provider_organizationName_idx" ON "Provider"("organizationName");

-- CreateIndex
CREATE INDEX "Provider_enumerationDate_idx" ON "Provider"("enumerationDate");

-- CreateIndex
CREATE INDEX "Provider_lastUpdateDate_idx" ON "Provider"("lastUpdateDate");

-- CreateIndex
CREATE INDEX "ProviderTaxonomy_taxonomyCode_isPrimary_idx" ON "ProviderTaxonomy"("taxonomyCode", "isPrimary");

-- CreateIndex
CREATE INDEX "ProviderTaxonomy_npi_isPrimary_idx" ON "ProviderTaxonomy"("npi", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTaxonomy_npi_slotIndex_key" ON "ProviderTaxonomy"("npi", "slotIndex");

-- CreateIndex
CREATE INDEX "ProviderAddress_state_city_zip5_idx" ON "ProviderAddress"("state", "city", "zip5");

-- CreateIndex
CREATE INDEX "ProviderAddress_zip5_idx" ON "ProviderAddress"("zip5");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderAddress_npi_addressType_key" ON "ProviderAddress"("npi", "addressType");

-- CreateIndex
CREATE INDEX "ProviderPhone_normalizedE164_idx" ON "ProviderPhone"("normalizedE164");

-- CreateIndex
CREATE INDEX "ProviderPhone_isDuplicate_idx" ON "ProviderPhone"("isDuplicate");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderPhone_npi_phoneType_key" ON "ProviderPhone"("npi", "phoneType");

-- CreateIndex
CREATE INDEX "ProviderSecondaryLocation_state_city_zip5_idx" ON "ProviderSecondaryLocation"("state", "city", "zip5");

-- CreateIndex
CREATE INDEX "ProviderSecondaryLocation_zip5_idx" ON "ProviderSecondaryLocation"("zip5");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderSecondaryLocation_npi_recordHash_key" ON "ProviderSecondaryLocation"("npi", "recordHash");

-- CreateIndex
CREATE INDEX "ProviderOtherName_otherOrganizationName_idx" ON "ProviderOtherName"("otherOrganizationName");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderOtherName_npi_recordHash_key" ON "ProviderOtherName"("npi", "recordHash");

-- CreateIndex
CREATE INDEX "ProviderEndpoint_endpoint_idx" ON "ProviderEndpoint"("endpoint");

-- CreateIndex
CREATE INDEX "ProviderEndpoint_endpointType_idx" ON "ProviderEndpoint"("endpointType");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderEndpoint_npi_recordHash_key" ON "ProviderEndpoint"("npi", "recordHash");

-- CreateIndex
CREATE INDEX "ContactListMember_npi_idx" ON "ContactListMember"("npi");

-- CreateIndex
CREATE UNIQUE INDEX "ContactListMember_contactListId_npi_key" ON "ContactListMember"("contactListId", "npi");

-- CreateIndex
CREATE INDEX "ConsentRecord_npi_idx" ON "ConsentRecord"("npi");

-- CreateIndex
CREATE INDEX "ConsentRecord_consentStatus_idx" ON "ConsentRecord"("consentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ConsentRecord_normalizedPhone_key" ON "ConsentRecord"("normalizedPhone");

-- CreateIndex
CREATE UNIQUE INDEX "OutreachTemplate_name_key" ON "OutreachTemplate"("name");

-- CreateIndex
CREATE INDEX "OutreachCampaign_status_createdAt_idx" ON "OutreachCampaign"("status", "createdAt");

-- CreateIndex
CREATE INDEX "OutreachMessage_campaignId_status_idx" ON "OutreachMessage"("campaignId", "status");

-- CreateIndex
CREATE INDEX "OutreachMessage_npi_idx" ON "OutreachMessage"("npi");

-- CreateIndex
CREATE INDEX "OutreachMessage_externalMessageId_idx" ON "OutreachMessage"("externalMessageId");

-- CreateIndex
CREATE INDEX "ActivityLog_category_createdAt_idx" ON "ActivityLog"("category", "createdAt");

-- AddForeignKey
ALTER TABLE "ImportJob" ADD CONSTRAINT "ImportJob_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "DatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportError" ADD CONSTRAINT "ImportError_importJobId_fkey" FOREIGN KEY ("importJobId") REFERENCES "ImportJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Provider" ADD CONSTRAINT "Provider_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "DatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTaxonomy" ADD CONSTRAINT "ProviderTaxonomy_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTaxonomy" ADD CONSTRAINT "ProviderTaxonomy_taxonomyRefCode_fkey" FOREIGN KEY ("taxonomyRefCode") REFERENCES "TaxonomyReference"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderAddress" ADD CONSTRAINT "ProviderAddress_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderPhone" ADD CONSTRAINT "ProviderPhone_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderSecondaryLocation" ADD CONSTRAINT "ProviderSecondaryLocation_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderOtherName" ADD CONSTRAINT "ProviderOtherName_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderEndpoint" ADD CONSTRAINT "ProviderEndpoint_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactListMember" ADD CONSTRAINT "ContactListMember_contactListId_fkey" FOREIGN KEY ("contactListId") REFERENCES "ContactList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactListMember" ADD CONSTRAINT "ContactListMember_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachCampaign" ADD CONSTRAINT "OutreachCampaign_contactListId_fkey" FOREIGN KEY ("contactListId") REFERENCES "ContactList"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachCampaign" ADD CONSTRAINT "OutreachCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "OutreachTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachMessage" ADD CONSTRAINT "OutreachMessage_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "OutreachCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachMessage" ADD CONSTRAINT "OutreachMessage_npi_fkey" FOREIGN KEY ("npi") REFERENCES "Provider"("npi") ON DELETE CASCADE ON UPDATE CASCADE;

