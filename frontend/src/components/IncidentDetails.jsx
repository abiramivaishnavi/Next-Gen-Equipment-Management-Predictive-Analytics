import { useEffect, useState } from "react";
import apiClient from "../api/client";

/**
 * "View details" window for one incident: its details plus its photos,
 * one photo at a time with Previous / Next buttons.
 * Used on the Site Engineer's Incidents page and on the view-only Incident Photos page.
 *
 * The photos are downloaded with apiClient (as "blobs") because a plain <img src="...">
 * cannot send the login token, so the server would answer 401.
 */
export default function IncidentDetails({ incident, onClose }) {
    const [equipment, setEquipment] = useState(null);   // { Equipment_Name, Equipment_Type, Current_Status, ... }
    const [project, setProject] = useState(null);       // { Project_Name, ... }
    const [photos, setPhotos] = useState([]);           // [{ Photo_ID, Original_Name, url }]
    const [index, setIndex] = useState(0);              // which photo is shown
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // 1. Load the machine's name and the incident's photos when the window opens
    useEffect(() => {
        let urls = [];
        apiClient
            .get(`/equipment/${incident.Equipment_ID}`)
            .then((r) => setEquipment(r.data))
            .catch(() => setEquipment(null));
        if (incident.Project_ID) {
            apiClient
                .get(`/projects/${incident.Project_ID}`)
                .then((r) => setProject(r.data))
                .catch(() => setProject(null));
        }

        apiClient
            .get(`/incidents/${incident.Incident_ID}/photos`)
            .then(async (r) => {
                const withImages = await Promise.all(
                    r.data.map(async (p) => {
                        try {
                            const img = await apiClient.get(`/incident-photos/${p.Photo_ID}/file`, { responseType: "blob" });
                            return { ...p, url: URL.createObjectURL(img.data) };
                        } catch {
                            return { ...p, url: null };    // file missing on the server
                        }
                    })
                );
                urls = withImages.map((p) => p.url).filter(Boolean);
                setPhotos(withImages);
            })
            .catch(() => setError("Could not load the photos."))
            .finally(() => setLoading(false));

        // When the window closes, free the memory used by the images
        return () => urls.forEach((u) => URL.revokeObjectURL(u));
    }, [incident]);

    // 2. Keyboard: Esc closes, left/right arrows move between photos
    useEffect(() => {
        function onKey(e) {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, photos.length - 1));
            if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [photos.length, onClose]);

    const machine = equipment
        ? `${incident.Equipment_ID} - ${equipment.Equipment_Name} (${equipment.Equipment_Type})`
        : incident.Equipment_ID;
    const site = project ? `${incident.Project_ID} - ${project.Project_Name}` : incident.Project_ID;
    const type = incident.Incident_Type === "Other" && incident.Incident_Type_Other
        ? `Other: ${incident.Incident_Type_Other}`
        : incident.Incident_Type;

    const details = [
        ["Equipment", machine],
        ["Machine status now", equipment?.Current_Status || "-"],
        ["Project", site || "-"],
        ["Date and time", `${incident.Incident_Date}, ${String(incident.Incident_Time || "").slice(0, 5)} (approx.)`],
        ["Type", type],
        ["Severity", incident.Severity],
        ["Description", incident.Description || "-"],
    ];

    // "2026-12-30T11:20:15" -> "2026-12-30 11:20"
    const when = (stamp) => String(stamp || "").replace("T", " ").slice(0, 16);

    const photo = photos[index];

    return (
        // Dark background; clicking outside the white box closes the window
        <div onClick={onClose}
             style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", zIndex: 1000,
                      display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div className="card-panel" onClick={(e) => e.stopPropagation()}
                 style={{ width: "min(760px, 100%)", maxHeight: "90vh", overflowY: "auto", margin: 0 }}>
                <div className="card-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3 className="card-title">Incident #{incident.Incident_ID} details</h3>
                    <button type="button" className="btn-outline" onClick={onClose}>Close</button>
                </div>

                <div className="form-body">
                    {/* Details */}
                    <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: 8, columnGap: 12 }}>
                        {details.map(([label, value]) => (
                            <div key={label} style={{ display: "contents" }}>
                                <div className="card-sub" style={{ fontWeight: 600 }}>{label}</div>
                                <div>{value}</div>
                            </div>
                        ))}
                    </div>

                    {/* Photos */}
                    <h4 style={{ margin: "20px 0 10px" }}>Photos{photos.length ? ` (${photos.length})` : ""}</h4>
                    {loading && <p className="card-sub">Loading photos...</p>}
                    {error && <p className="form-error">{error}</p>}
                    {!loading && !error && photos.length === 0 && (
                        <p className="card-sub">No photos were attached to this incident.</p>
                    )}

                    {photo && (
                        <div style={{ textAlign: "center" }}>
                            {photo.url ? (
                                <a href={photo.url} target="_blank" rel="noreferrer" title="Open full size">
                                    <img src={photo.url} alt={photo.Original_Name || "Incident photo"}
                                         style={{ maxWidth: "100%", maxHeight: 420, objectFit: "contain",
                                                  borderRadius: 8, border: "1px solid var(--ems-border)" }} />
                                </a>
                            ) : (
                                <p className="card-sub">The image file for this photo is missing on the server.</p>
                            )}
                            <div className="card-sub" style={{ marginTop: 6 }}>
                                {photo.Original_Name}
                                {" · uploaded"}
                                {photo.Uploaded_By_Name ? ` by ${photo.Uploaded_By_Name}` : ""}
                                {photo.Uploaded_At ? ` on ${when(photo.Uploaded_At)}` : ""}
                            </div>

                            {photos.length > 1 && (
                                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 10 }}>
                                    <button type="button" className="btn-outline"
                                            onClick={() => setIndex(index - 1)} disabled={index === 0}>
                                        &larr; Previous
                                    </button>
                                    <span className="card-sub">Photo {index + 1} of {photos.length}</span>
                                    <button type="button" className="btn-outline"
                                            onClick={() => setIndex(index + 1)} disabled={index === photos.length - 1}>
                                        Next &rarr;
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
