import { useEffect, useState } from "react";
import apiClient from "../api/client";

/**
 * Photos of one incident: pick the incident, see its photos, and (Site Engineer only) add or remove them.
 * On a phone, "Add photo" opens the camera directly (capture="environment" = back camera).
 *
 * Why the images are loaded with apiClient and not a plain <img src="...">:
 * an <img> tag cannot send the login token, so the server would answer 401.
 * We download each image with the token (as a "blob") and give the <img> a local blob: address.
 */
export default function IncidentPhotos({ canUpload, initialIncidentId }) {
    const [incidents, setIncidents] = useState([]);
    const [incidentId, setIncidentId] = useState(initialIncidentId ? String(initialIncidentId) : "");
    const [photos, setPhotos] = useState([]);      // [{ Photo_ID, Original_Name, url }]
    const [message, setMessage] = useState(null);
    const [isError, setIsError] = useState(false);   // errors are shown in red

    // Show a message: problems in red, confirmations in grey
    function showError(text) { setMessage(text); setIsError(true); }
    function showInfo(text) { setMessage(text); setIsError(false); }
    const [busy, setBusy] = useState(false);

    // 1. Load the incidents once, newest first, for the dropdown
    useEffect(() => {
        apiClient
            .get("/incidents/")
            .then((r) => setIncidents([...r.data].reverse()))
            .catch(() => showError("Could not load incidents."));
    }, []);

    // 2. Load the photos of the chosen incident
    function loadPhotos(id) {
        if (!id) {
            setPhotos([]);
            return;
        }
        apiClient
            .get(`/incidents/${id}/photos`)
            .then(async (r) => {
                const withImages = await Promise.all(
                    r.data.map(async (p) => {
                        const img = await apiClient.get(`/incident-photos/${p.Photo_ID}/file`, { responseType: "blob" });
                        return { ...p, url: URL.createObjectURL(img.data) };
                    })
                );
                setPhotos(withImages);
            })
            .catch((e) => showError(e.response?.data?.detail || "Could not load photos."));
    }

    useEffect(() => {
        setMessage(null);
        loadPhotos(incidentId);
    }, [incidentId]);

    // 3. Upload: send the chosen file as form data
    function handleUpload(event) {
        const file = event.target.files[0];
        event.target.value = "";               // so the same file can be picked again later
        if (!file) return;
        const form = new FormData();
        form.append("file", file);
        setBusy(true);
        setMessage(null);
        apiClient
            .post(`/incidents/${incidentId}/photos`, form)
            .then(() => {
                showInfo("Photo added.");
                loadPhotos(incidentId);
            })
            .catch((e) => showError(e.response?.data?.detail || "Upload failed."))
            .finally(() => setBusy(false));
    }

    // 4. Remove a photo (Site Engineer only)
    function handleDelete(photoId) {
        if (!window.confirm("Remove this photo?")) return;
        apiClient
            .delete(`/incident-photos/${photoId}`)
            .then(() => {
                showInfo("Photo removed.");
                loadPhotos(incidentId);
            })
            .catch((e) => showError(e.response?.data?.detail || "Could not remove the photo."));
    }

    return (
        <div className="card-panel">
            <div className="card-head">
                <div>
                    <h3 className="card-title">{canUpload ? "Photos of earlier incidents" : "Incident photos"}</h3>
                    <div className="card-sub">
                        {canUpload
                            ? 'View the photos of an incident you logged before, or add more. To attach photos to a new incident, use "Attach photos" in the form above. JPG or PNG, up to 10 MB, at most 5 per incident.'
                            : "Select an incident to view its photos. Photos are added by Site Engineers when they log an incident."}
                    </div>
                </div>
            </div>
            <div className="form-body">
                <select value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
                    <option value="">Select an incident</option>
                    {incidents.map((i) => (
                        <option key={i.Incident_ID} value={i.Incident_ID}>
                            #{i.Incident_ID} - {i.Equipment_ID} - {i.Incident_Date} - {i.Incident_Type}
                        </option>
                    ))}
                </select>

                {incidentId && canUpload && (
                    <label className="btn-outline" style={{ display: "inline-block", marginLeft: 10, cursor: "pointer", padding: "8px 14px", border: "1px solid var(--ems-border)", borderRadius: 8 }}>
                        {busy ? "Uploading..." : "Add photo"}
                        <input type="file" accept="image/jpeg,image/png" capture="environment"
                               onChange={handleUpload} disabled={busy} style={{ display: "none" }} />
                    </label>
                )}

                {message && (
                    <p className={isError ? "form-error" : "card-sub"} style={{ marginTop: 10 }}>{message}</p>
                )}

                {incidentId && photos.length === 0 && <p className="card-sub" style={{ marginTop: 10 }}>No photos for this incident yet.</p>}

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
                    {photos.map((p) => (
                        <div key={p.Photo_ID} style={{ width: 160 }}>
                            <a href={p.url} target="_blank" rel="noreferrer">
                                <img src={p.url} alt={p.Original_Name || "Incident photo"}
                                     style={{ width: 160, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid var(--ems-border)" }} />
                            </a>
                            <div className="card-sub" style={{ fontSize: "0.8rem" }}>{p.Original_Name}</div>
                            {canUpload && (
                                <button type="button" onClick={() => handleDelete(p.Photo_ID)}
                                        style={{ background: "none", border: "none", padding: 0, color: "var(--ems-bad)", fontWeight: 600, cursor: "pointer" }}>
                                    Remove
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
