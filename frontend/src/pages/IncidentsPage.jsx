import { useState } from "react";
import apiClient from "../api/client";
import EntityPage from "../components/EntityPage";
import IncidentPhotos from "../components/IncidentPhotos";

const incidentsConfig = {
    title: "Incidents",
    endpoint: "/incidents/",
    idField: "Incident_ID",
    columns: [
        { name: "Incident_ID", label: "Incident ID", editable: false },
        {
            name: "Equipment_ID",
            label: "Equipment ID",
            type: "select",
            required: true,
            optionsEndpoint: "/equipment/",
            optionValue: (item) => item.Equipment_ID,
            optionLabel: (item) => `${item.Equipment_ID} - ${item.Equipment_Name}`,
            profileFields: [
                { name: "Equipment_Type", label: "Type" },
                { name: "Current_Status", label: "Status" },
            ],
        },
        {
            name: "Project_ID",
            label: "Project ID",
            type: "derived",
            derivedFrom: "Equipment_ID",
            derivedSourceField: "Current_Project_ID",
            required: true,
        },
        { name: "Incident_Date", label: "Incident Date", type: "date", required: true },
        { name: "Incident_Time", label: "Incident Time (approx.)", type: "time", required: true },
        {
            name: "Incident_Type",
            label: "Incident Type",
            type: "choice",
            required: true,
            options: ["Safety Violation", "Near Miss", "Equipment Tip-Over Risk", "Minor Collision", "Property Damage"],
            allowOther: true,
            otherPlaceholder: "Describe the incident type",
        },
        {
            name: "Severity",
            label: "Severity",
            type: "choice",
            required: true,
            options: ["Minor", "Major", "Critical"],
        },
        { name: "Description", label: "Description", type: "textarea" },
    ],
};

// Same limits as the server (backend/routers/incident_photo.py), checked here too so the user hears it at once
const ALLOWED_TYPES = ["image/jpeg", "image/png"];
const MAX_PHOTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;

function IncidentsPage() {
    const [photos, setPhotos] = useState([]);           // [{ file, url }] picked for the incident being logged
    const [photoMessage, setPhotoMessage] = useState(null);
    const [lastSavedId, setLastSavedId] = useState(null);

    // Keep only JPG/PNG up to 10 MB, and at most 5 in total
    function pickPhotos(event) {
        const picked = Array.from(event.target.files);
        event.target.value = "";                         // so the same photo can be picked again
        const good = picked.filter((f) => ALLOWED_TYPES.includes(f.type) && f.size <= MAX_BYTES);
        const room = MAX_PHOTOS - photos.length;
        const added = good.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }));
        setPhotos([...photos, ...added]);
        if (good.length < picked.length) setPhotoMessage("Some files were skipped: only JPG or PNG up to 10 MB.");
        else if (good.length > room) setPhotoMessage(`At most ${MAX_PHOTOS} photos per incident.`);
        else setPhotoMessage(null);
    }

    function removePhoto(index) {
        setPhotos(photos.filter((_, i) => i !== index));
    }

    // Called by EntityPage after a save. For a NEW incident, upload the picked photos with its new ID.
    async function uploadPhotos(savedIncident, wasNew) {
        if (!wasNew || photos.length === 0) return;
        const id = savedIncident.Incident_ID;
        let failed = 0;
        for (const p of photos) {                        // one at a time, so the 5-photo limit is respected
            const form = new FormData();
            form.append("file", p.file);
            try {
                await apiClient.post(`/incidents/${id}/photos`, form);
            } catch {
                failed += 1;
            }
        }
        const uploaded = photos.length - failed;
        setPhotos([]);
        setPhotoMessage(
            failed
                ? `Incident #${id} saved, but ${failed} photo(s) could not be uploaded - add them below.`
                : `Incident #${id} saved with ${uploaded} photo(s).`
        );
        setLastSavedId(id);
    }

    // The photo picker, shown inside the form just above the Add button
    const photoPicker = (
        <div style={{ marginTop: 14 }}>
            <div className="field-label">Photos (optional)</div>
            <label style={{ display: "inline-block", cursor: "pointer", padding: "8px 14px", border: "1px solid var(--ems-border)", borderRadius: 8, marginTop: 6 }}>
                Attach photos
                <input type="file" accept="image/jpeg,image/png" capture="environment" multiple
                       onChange={pickPhotos} style={{ display: "none" }} />
            </label>
            <span className="card-sub" style={{ marginLeft: 10 }}>{photos.length} of {MAX_PHOTOS} selected</span>
            {photoMessage && (
                <p className={photoMessage.includes("saved with") ? "card-sub" : "form-error"} style={{ marginTop: 8 }}>{photoMessage}</p>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                {photos.map((p, i) => (
                    <div key={p.url} style={{ width: 110 }}>
                        <img src={p.url} alt={p.file.name}
                             style={{ width: 110, height: 80, objectFit: "cover", borderRadius: 6, border: "1px solid var(--ems-border)" }} />
                        <button type="button" onClick={() => removePhoto(i)}
                                style={{ background: "none", border: "none", padding: 0, color: "var(--ems-bad)", fontWeight: 600, cursor: "pointer" }}>
                            Remove
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );

    return (
        <>
            <EntityPage config={{ ...incidentsConfig, formExtra: photoPicker, onSaved: uploadPhotos }} />
            {/* key: re-created after each save, so it reloads and shows the incident just saved */}
            <IncidentPhotos key={lastSavedId} canUpload={true} initialIncidentId={lastSavedId} />
        </>
    );
}

export default IncidentsPage;
