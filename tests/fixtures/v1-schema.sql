CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" (
    "MigrationId" TEXT NOT NULL CONSTRAINT "PK___EFMigrationsHistory" PRIMARY KEY,
    "ProductVersion" TEXT NOT NULL
);

BEGIN TRANSACTION;
CREATE TABLE "Accounts" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Accounts" PRIMARY KEY,
    "Email" TEXT NOT NULL,
    "Name" TEXT NOT NULL,
    "PasswordHash" TEXT NOT NULL
);

CREATE TABLE "Trips" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Trips" PRIMARY KEY,
    "OwnerId" TEXT NOT NULL,
    "Name" TEXT NOT NULL,
    "Destination" TEXT NOT NULL,
    "StartDate" TEXT NOT NULL,
    "Days" INTEGER NOT NULL,
    "Budget" INTEGER NOT NULL,
    "InviteCode" TEXT NOT NULL,
    "CreatedAt" TEXT NOT NULL
);

CREATE TABLE "Access" (
    "TripId" TEXT NOT NULL,
    "AccountId" TEXT NOT NULL,
    CONSTRAINT "PK_Access" PRIMARY KEY ("TripId", "AccountId"),
    CONSTRAINT "FK_Access_Accounts_AccountId" FOREIGN KEY ("AccountId") REFERENCES "Accounts" ("Id") ON DELETE CASCADE,
    CONSTRAINT "FK_Access_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Activities" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Activities" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "Day" INTEGER NOT NULL,
    "Time" TEXT NOT NULL,
    "Title" TEXT NOT NULL,
    "Location" TEXT NOT NULL,
    "Description" TEXT NOT NULL,
    "Reason" TEXT NOT NULL,
    "EstimatedCost" INTEGER NOT NULL,
    "ParticipantIdsJson" TEXT NOT NULL,
    "Source" TEXT NOT NULL,
    CONSTRAINT "FK_Activities_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Audit" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Audit" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "Actor" TEXT NOT NULL,
    "Action" TEXT NOT NULL,
    "CreatedAt" TEXT NOT NULL,
    CONSTRAINT "FK_Audit_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Drafts" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Drafts" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "AccountId" TEXT NOT NULL,
    "Json" TEXT NOT NULL,
    "Source" TEXT NOT NULL,
    "CreatedAt" TEXT NOT NULL,
    "Applied" INTEGER NOT NULL,
    CONSTRAINT "FK_Drafts_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Travelers" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Travelers" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "Name" TEXT NOT NULL,
    "Age" INTEGER NOT NULL,
    "Interests" TEXT NOT NULL,
    "Pace" TEXT NOT NULL,
    "WalkMinutes" INTEGER NOT NULL,
    "Dietary" TEXT NOT NULL,
    "Avoid" TEXT NOT NULL,
    CONSTRAINT "FK_Travelers_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Feedback" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Feedback" PRIMARY KEY,
    "ActivityId" TEXT NOT NULL,
    "AccountId" TEXT NOT NULL,
    "Author" TEXT NOT NULL,
    "Vote" TEXT NOT NULL,
    "Comment" TEXT NOT NULL,
    CONSTRAINT "FK_Feedback_Activities_ActivityId" FOREIGN KEY ("ActivityId") REFERENCES "Activities" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Expenses" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Expenses" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "ActivityId" TEXT NULL,
    "Title" TEXT NOT NULL,
    "Amount" INTEGER NOT NULL,
    "PaidBy" TEXT NOT NULL,
    "CreatedBy" TEXT NOT NULL,
    "RequestId" TEXT NOT NULL,
    "CreatedAt" TEXT NOT NULL,
    CONSTRAINT "FK_Expenses_Travelers_PaidBy" FOREIGN KEY ("PaidBy") REFERENCES "Travelers" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Expenses_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Settlements" (
    "Id" TEXT NOT NULL CONSTRAINT "PK_Settlements" PRIMARY KEY,
    "TripId" TEXT NOT NULL,
    "FromId" TEXT NOT NULL,
    "ToId" TEXT NOT NULL,
    "Amount" INTEGER NOT NULL,
    "RequestId" TEXT NOT NULL,
    "CreatedAt" TEXT NOT NULL,
    CONSTRAINT "FK_Settlements_Travelers_FromId" FOREIGN KEY ("FromId") REFERENCES "Travelers" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Settlements_Travelers_ToId" FOREIGN KEY ("ToId") REFERENCES "Travelers" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Settlements_Trips_TripId" FOREIGN KEY ("TripId") REFERENCES "Trips" ("Id") ON DELETE CASCADE
);

CREATE TABLE "Shares" (
    "ExpenseId" TEXT NOT NULL,
    "TravelerId" TEXT NOT NULL,
    "Amount" INTEGER NOT NULL,
    CONSTRAINT "PK_Shares" PRIMARY KEY ("ExpenseId", "TravelerId"),
    CONSTRAINT "FK_Shares_Expenses_ExpenseId" FOREIGN KEY ("ExpenseId") REFERENCES "Expenses" ("Id") ON DELETE CASCADE,
    CONSTRAINT "FK_Shares_Travelers_TravelerId" FOREIGN KEY ("TravelerId") REFERENCES "Travelers" ("Id") ON DELETE RESTRICT
);

CREATE INDEX "IX_Access_AccountId" ON "Access" ("AccountId");

CREATE UNIQUE INDEX "IX_Accounts_Email" ON "Accounts" ("Email");

CREATE INDEX "IX_Activities_TripId" ON "Activities" ("TripId");

CREATE INDEX "IX_Audit_TripId" ON "Audit" ("TripId");

CREATE INDEX "IX_Drafts_TripId" ON "Drafts" ("TripId");

CREATE INDEX "IX_Expenses_PaidBy" ON "Expenses" ("PaidBy");

CREATE UNIQUE INDEX "IX_Expenses_TripId_RequestId" ON "Expenses" ("TripId", "RequestId");

CREATE UNIQUE INDEX "IX_Feedback_ActivityId_AccountId" ON "Feedback" ("ActivityId", "AccountId");

CREATE INDEX "IX_Settlements_FromId" ON "Settlements" ("FromId");

CREATE INDEX "IX_Settlements_ToId" ON "Settlements" ("ToId");

CREATE UNIQUE INDEX "IX_Settlements_TripId_RequestId" ON "Settlements" ("TripId", "RequestId");

CREATE INDEX "IX_Shares_TravelerId" ON "Shares" ("TravelerId");

CREATE INDEX "IX_Travelers_TripId" ON "Travelers" ("TripId");

CREATE UNIQUE INDEX "IX_Trips_InviteCode" ON "Trips" ("InviteCode");

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261214163119_InitialV1', '10.0.16');

COMMIT;
