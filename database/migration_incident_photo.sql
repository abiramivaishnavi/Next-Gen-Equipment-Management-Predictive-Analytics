-- =====================================================================
-- INCIDENT_PHOTO (14th table): photos attached to an incident.
-- One incident can have many photos (1 : N). The image file is stored on the
-- server in backend/uploads/incidents/; this table stores its details.
-- Run after migrations.sql:  psql -U <user> -d ems_db -f migration_incident_photo.sql
-- =====================================================================
CREATE TABLE IF NOT EXISTS "INCIDENT_PHOTO" (
    "Photo_ID"      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    "Incident_ID"   INTEGER NOT NULL REFERENCES "INCIDENT"("Incident_ID") ON DELETE CASCADE,
    "File_Name"     VARCHAR(100) NOT NULL UNIQUE,   -- random uuid name on disk
    "Original_Name" VARCHAR(255),                   -- name of the file the user picked
    "Content_Type"  VARCHAR(20)  NOT NULL CHECK ("Content_Type" IN ('image/jpeg', 'image/png')),
    "File_Size"     INTEGER      NOT NULL CHECK ("File_Size" > 0),
    "Uploaded_By"   VARCHAR(20)  REFERENCES "EMPLOYEE"("Employee_ID"),
    "Uploaded_At"   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_incident_photo_incident ON "INCIDENT_PHOTO"("Incident_ID");
