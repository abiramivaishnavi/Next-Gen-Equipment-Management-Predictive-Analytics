"""
Incident photos (requested in the 7 Nov review).

One incident can have many photos (table INCIDENT_PHOTO).
The image FILE is saved in backend/uploads/incidents/; the table keeps its details.

Who may do what (checked on the server):
  upload / delete : site_engineer (the person who logs incidents)
  view            : site_engineer, mechanic, fleet_manager
"""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from psycopg.rows import dict_row

from database import get_connection
from security import require_roles

router = APIRouter(tags=["Incident Photos"])

UPLOAD_ACCESS = Depends(require_roles("site_engineer"))
VIEW_ACCESS = Depends(require_roles("site_engineer", "mechanic", "fleet_manager"))

# backend/routers/incident_photo.py -> up one folder = backend -> uploads/incidents
PHOTO_FOLDER = Path(__file__).resolve().parents[1] / "uploads" / "incidents"
PHOTO_FOLDER.mkdir(parents=True, exist_ok=True)

MAX_BYTES = 10 * 1024 * 1024      # 10 MB per photo
MAX_PHOTOS = 5                    # per incident
ALLOWED = {"image/jpeg": ".jpg", "image/png": ".png"}


def looks_like_image(data: bytes, content_type: str) -> bool:
    """Check the first bytes of the file, not only its name: a renamed .exe must not get in."""
    if content_type == "image/jpeg":
        return data[:3] == b"\xff\xd8\xff"
    if content_type == "image/png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    return False


@router.post("/incidents/{incident_id}/photos", status_code=201)
async def upload_photo(incident_id: int, file: UploadFile = File(...), user: dict = UPLOAD_ACCESS):
    # 1. Type and size checks
    if file.content_type not in ALLOWED:
        raise HTTPException(status_code=400, detail="Only JPG or PNG photos are allowed.")
    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="The photo is larger than 10 MB.")
    if not looks_like_image(data, file.content_type):
        raise HTTPException(status_code=400, detail="This file is not a real JPG or PNG image.")

    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        # 2. The incident must exist, and have room for one more photo
        cursor.execute('SELECT 1 FROM "INCIDENT" WHERE "Incident_ID" = %s;', (incident_id,))
        if cursor.fetchone() is None:
            raise HTTPException(status_code=404, detail="Incident not found")
        cursor.execute('SELECT COUNT(*) AS n FROM "INCIDENT_PHOTO" WHERE "Incident_ID" = %s;', (incident_id,))
        if cursor.fetchone()["n"] >= MAX_PHOTOS:
            raise HTTPException(status_code=400, detail=f"An incident can have at most {MAX_PHOTOS} photos.")

        # 3. Save the file under a new unique name (never the user's own name)
        file_name = f"{uuid.uuid4().hex}{ALLOWED[file.content_type]}"
        path = PHOTO_FOLDER / file_name
        path.write_bytes(data)

        # 4. Save its details; if the database fails, remove the file again
        try:
            cursor.execute(
                'INSERT INTO "INCIDENT_PHOTO" ("Incident_ID", "File_Name", "Original_Name", "Content_Type", '
                '"File_Size", "Uploaded_By") VALUES (%s, %s, %s, %s, %s, %s) RETURNING *;',
                (incident_id, file_name, file.filename, file.content_type, len(data), user["Employee_ID"]),
            )
            return cursor.fetchone()
        except Exception:
            path.unlink(missing_ok=True)
            raise


@router.get("/incidents/{incident_id}/photos")
def list_photos(incident_id: int, user: dict = VIEW_ACCESS):
    """The photos of one incident, oldest first, with the name of the person who uploaded each one."""
    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute(
            'SELECT p.*, e."Employee_Name" AS "Uploaded_By_Name" '
            'FROM "INCIDENT_PHOTO" p LEFT JOIN "EMPLOYEE" e ON e."Employee_ID" = p."Uploaded_By" '
            'WHERE p."Incident_ID" = %s ORDER BY p."Uploaded_At";',
            (incident_id,),
        )
        return cursor.fetchall()


@router.get("/incident-photos/counts")
def photo_counts(user: dict = VIEW_ACCESS):
    """How many photos each incident has, e.g. {"34": 2, "35": 1}. One query for the whole list,
    so the incident tables can show a Photos column without asking once per row."""
    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute('SELECT "Incident_ID", COUNT(*) AS n FROM "INCIDENT_PHOTO" GROUP BY "Incident_ID";')
        return {str(row["Incident_ID"]): row["n"] for row in cursor.fetchall()}


@router.get("/incident-photos/{photo_id}/file")
def get_photo_file(photo_id: int, user: dict = VIEW_ACCESS):
    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute('SELECT "File_Name", "Content_Type" FROM "INCIDENT_PHOTO" WHERE "Photo_ID" = %s;', (photo_id,))
        photo = cursor.fetchone()
    if photo is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    path = PHOTO_FOLDER / photo["File_Name"]
    if not path.exists():
        raise HTTPException(status_code=404, detail="The photo file is missing on the server.")
    return FileResponse(path, media_type=photo["Content_Type"])


@router.delete("/incident-photos/{photo_id}", status_code=204)
def delete_photo(photo_id: int, user: dict = UPLOAD_ACCESS):
    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute('DELETE FROM "INCIDENT_PHOTO" WHERE "Photo_ID" = %s RETURNING "File_Name";', (photo_id,))
        deleted = cursor.fetchone()
    if deleted is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    (PHOTO_FOLDER / deleted["File_Name"]).unlink(missing_ok=True)