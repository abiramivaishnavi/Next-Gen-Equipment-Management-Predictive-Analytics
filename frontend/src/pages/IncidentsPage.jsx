import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import apiClient from "../api/client";
import EntityPage from "../components/EntityPage";
import IncidentDetails from "../components/IncidentDetails";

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
            hideInTable: true,          // in the form; shown in "View details" (keeps the list short)
        },
        { name: "Incident_Date", label: "Incident Date", type: "date", required: true },
        { name: "Incident_Time", label: "Incident Time (approx.)", type: "time", required: true, hideInTable: true },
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
        { name: "Description", label: "Description", type: "textarea", hideInTable: true },
    ],
};

// Same limits as the server (backend/routers/incident_photo.py), checked here too so the user hears it at once
const ALLOWED_TYPES = ["image/jpeg", "image/png"];
const MAX_PHOTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;

const thumbStyle = { width: 110, height: 80, objectFit: "cover", borderRadius: 6, border: "1px solid var(--ems-border)" };
const removeStyle = { background: "none", border: "none", padding: 0, color: "var(--ems-bad)", fontWeight: 600, cursor: "pointer" };

/**
 * Incidents page (Site Engineer).
 * All photo work happens inside the form, so the user never has to look elsewhere:
 *   - New incident: pick photos, they are uploaded when the incident is saved.
 *   - Edit: the photos already attached are shown (Remove deletes one), and more can be added; they upload on Update.
 *   - "View details" in the list opens the incident with its photos (Previous / Next).
 */
function IncidentsPage() {
    const [photos, setPhotos] = useState([]);              // [{ file, url }] NEW photos picked in the form
    const [existing, setExisting] = useState([]);          // [{ Photo_ID, Original_Name, url }] photos already saved (edit mode)
    const [photoNote, setPhotoNote] = useState(null);      // { text, error } message under the picker
    const [editingId, setEditingId] = useState(null);      // incident being edited (null = new entry)
    const [detailsItem, setDetailsItem] = useState(null);  // incident shown in the "View details" window
    const [photoCounts, setPhotoCounts] = useState({});    // { "34": 2, ... } for the Photos column

    // Opened from "All records" -> Edit: remember that incident once, then clear it from the address
    // history so a page refresh does not open it again.
    const location = useLocation();
    const navigate = useNavigate();
    const [editFromRecords] = useState(location.state?.editIncident || null);
    useEffect(() => {
        if (location.state?.editIncident) navigate(location.pathname, { replace: true, state: null });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // How many photos each incident has (one request for the whole list)
    function loadCounts() {
        apiClient.get("/incident-photos/counts").then((r) => setPhotoCounts(r.data)).catch(() => {});
    }
    useEffect(loadCounts, []);

    const room = MAX_PHOTOS - existing.length - photos.length;   // how many more photos can be added

    function clearPicked() {
        photos.forEach((p) => URL.revokeObjectURL(p.url));
        setPhotos([]);
    }

    function clearExisting() {
        existing.forEach((p) => p.url && URL.revokeObjectURL(p.url));
        setExisting([]);
    }

    // Keep only JPG/PNG up to 10 MB, and not more than the incident still has room for
    function pickPhotos(event) {
        const picked = Array.from(event.target.files);
        event.target.value = "";                            // so the same photo can be picked again
        const good = picked.filter((f) => ALLOWED_TYPES.includes(f.type) && f.size <= MAX_BYTES);
        const added = good.slice(0, Math.max(room, 0)).map((file) => ({ file, url: URL.createObjectURL(file) }));
        setPhotos([...photos, ...added]);
        if (good.length < picked.length) setPhotoNote({ text: "Some files were skipped: only JPG or PNG up to 10 MB.", error: true });
        else if (good.length > room) setPhotoNote({ text: `At most ${MAX_PHOTOS} photos per incident.`, error: true });
        else setPhotoNote(null);
    }

    function removePicked(index) {
        URL.revokeObjectURL(photos[index].url);
        setPhotos(photos.filter((_, i) => i !== index));
    }

    // Edit clicked: forget photos picked for a new entry, and show the photos this incident already has.
    // Images are downloaded with the login token (an <img> tag alone cannot send it).
    async function startEdit(item) {
        clearPicked();
        clearExisting();
        setPhotoNote(null);
        setEditingId(item.Incident_ID);
        try {
            const r = await apiClient.get(`/incidents/${item.Incident_ID}/photos`);
            const withImages = await Promise.all(
                r.data.map(async (p) => {
                    try {
                        const img = await apiClient.get(`/incident-photos/${p.Photo_ID}/file`, { responseType: "blob" });
                        return { ...p, url: URL.createObjectURL(img.data) };
                    } catch {
                        return { ...p, url: null };          // file missing on the server
                    }
                })
            );
            setExisting(withImages);
        } catch {
            setPhotoNote({ text: "Could not load this incident's photos.", error: true });
        }
    }

    function cancelEdit() {
        clearPicked();
        clearExisting();
        setPhotoNote(null);
        setEditingId(null);
    }

    // Remove a photo that is already saved (edit mode). It is deleted on the server straight away.
    async function removeExisting(photo) {
        if (!window.confirm("Remove this photo from the incident?")) return;
        try {
            await apiClient.delete(`/incident-photos/${photo.Photo_ID}`);
            setPhotoNote({ text: "Photo removed.", error: false });
        } catch (e) {
            // 404 = it was already removed: just take it off the screen
            if (e.response?.status !== 404) {
                setPhotoNote({ text: e.response?.data?.detail || "Could not remove the photo.", error: true });
                return;
            }
        }
        if (photo.url) URL.revokeObjectURL(photo.url);
        setExisting((list) => list.filter((p) => p.Photo_ID !== photo.Photo_ID));
        loadCounts();
    }

    // Called by EntityPage after a save (new or edit): upload the picked photos for that incident
    async function uploadPhotos(savedIncident, wasNew) {
        const id = savedIncident.Incident_ID;
        let failed = 0;
        for (const p of photos) {                           // one at a time, so the 5-photo limit is respected
            const form = new FormData();
            form.append("file", p.file);
            try {
                await apiClient.post(`/incidents/${id}/photos`, form);
            } catch {
                failed += 1;
            }
        }
        const uploaded = photos.length - failed;
        loadCounts();
        clearPicked();
        clearExisting();
        setEditingId(null);
        if (failed) {
            setPhotoNote({ text: `Incident #${id} saved, but ${failed} photo(s) could not be uploaded. Click Edit on it to try again.`, error: true });
        } else if (uploaded) {
            setPhotoNote({ text: `Incident #${id} ${wasNew ? "saved" : "updated"} with ${uploaded} ${wasNew ? "" : "new "}photo(s).`, error: false });
        } else {
            setPhotoNote({ text: `Incident #${id} ${wasNew ? "saved" : "updated"}.`, error: false });
        }
    }

    // An incident was deleted while being edited: its photos are gone too (ON DELETE CASCADE)
    function afterDelete(id) {
        if (String(id) === String(editingId)) cancelEdit();
        loadCounts();
    }

    // The photo part of the form, shown just above the Add / Update button
    const photoPicker = (
        <div style={{ marginTop: 14 }}>
            <div className="field-label">Photos (optional)</div>

            {/* Edit mode: the photos already attached to this incident */}
            {editingId && existing.length > 0 && (
                <>
                    <div className="card-sub" style={{ marginTop: 6 }}>Already attached:</div>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                        {existing.map((p) => (
                            <div key={p.Photo_ID} style={{ width: 110 }}>
                                {p.url
                                    ? <img src={p.url} alt={p.Original_Name || "Incident photo"} style={thumbStyle} />
                                    : <div className="card-sub" style={{ ...thumbStyle, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: "0.75rem" }}>File missing</div>}
                                <button type="button" onClick={() => removeExisting(p)} style={removeStyle}>Remove</button>
                            </div>
                        ))}
                    </div>
                </>
            )}

            <label style={{ display: "inline-block", cursor: room > 0 ? "pointer" : "not-allowed", opacity: room > 0 ? 1 : 0.5,
                            padding: "8px 14px", border: "1px solid var(--ems-border)", borderRadius: 8, marginTop: 10 }}>
                {editingId ? "Add more photos" : "Attach photos"}
                <input type="file" accept="image/jpeg,image/png" capture="environment" multiple
                       onChange={pickPhotos} disabled={room <= 0} style={{ display: "none" }} />
            </label>
            <span className="card-sub" style={{ marginLeft: 10 }}>
                {existing.length + photos.length} of {MAX_PHOTOS} photos{editingId && photos.length ? ` (${photos.length} new, saved when you click Update)` : ""}
            </span>
            {photoNote && (
                <p className={photoNote.error ? "form-error" : "card-sub"} style={{ marginTop: 8 }}>{photoNote.text}</p>
            )}

            {/* New photos picked in the form (not saved yet) */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                {photos.map((p, i) => (
                    <div key={p.url} style={{ width: 110 }}>
                        <img src={p.url} alt={p.file.name} style={thumbStyle} />
                        <button type="button" onClick={() => removePicked(i)} style={removeStyle}>Remove</button>
                    </div>
                ))}
            </div>
        </div>
    );

    return (
        <>
            <EntityPage config={{
                ...incidentsConfig,
                formExtra: photoPicker,
                onSaved: uploadPhotos,
                onEditStart: startEdit,
                onEditCancel: cancelEdit,
                onDeleted: afterDelete,
                onViewDetails: setDetailsItem,
                initialEditItem: editFromRecords,
                extraTableColumns: [{
                    label: "Photos",
                    render: (item) => {
                        const n = photoCounts[String(item.Incident_ID)] || 0;
                        return <span className={n ? "photo-count" : "photo-count none"}>{n || "-"}</span>;
                    },
                }],
            }} />
            {detailsItem && <IncidentDetails incident={detailsItem} onClose={() => setDetailsItem(null)} />}
        </>
    );
}

export default IncidentsPage;
