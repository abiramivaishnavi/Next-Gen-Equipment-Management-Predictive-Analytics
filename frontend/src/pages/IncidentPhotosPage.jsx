import { useEffect, useState } from "react";
import apiClient from "../api/client";
import IncidentDetails from "../components/IncidentDetails";

/**
 * View-only incident page for Workshop Mechanics and Fleet Managers.
 * Shows the list of incidents; "View details" opens the incident with its photos.
 * There is no add, edit, delete or upload here (the server also blocks these for these roles).
 */
function IncidentPhotosPage() {
    const [incidents, setIncidents] = useState([]);
    const [equipmentNames, setEquipmentNames] = useState({});   // { "EQ-001": "Wheel Loader", ... }
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState(null);             // the incident whose details are open
    const [error, setError] = useState(null);
    const [photoCounts, setPhotoCounts] = useState({});         // { "34": 2, ... }

    // Load the incidents (newest first) and the machine names once
    useEffect(() => {
        apiClient
            .get("/incidents/")
            .then((r) => setIncidents([...r.data].sort((a, b) => b.Incident_ID - a.Incident_ID)))
            .catch(() => setError("Could not load incidents."));
        apiClient
            .get("/equipment/")
            .then((r) => setEquipmentNames(Object.fromEntries(r.data.map((e) => [e.Equipment_ID, e.Equipment_Name]))))
            .catch(() => {});
        apiClient
            .get("/incident-photos/counts")
            .then((r) => setPhotoCounts(r.data))
            .catch(() => {});
    }, []);

    const machine = (id) => (equipmentNames[id] ? `${id} - ${equipmentNames[id]}` : id);

    // Search in any column, e.g. "EQ-001", "Major" or "2026-08"
    const visible = incidents.filter((i) =>
        [i.Incident_ID, machine(i.Equipment_ID), i.Project_ID, i.Incident_Date, i.Incident_Type, i.Severity]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase())
    );

    return (
        <div className="card-panel">
            <div className="card-head">
                <div>
                    <h3 className="card-title">Incidents</h3>
                    <div className="card-sub">Click "View details" to see an incident and its photos. Photos are added by Site Engineers.</div>
                </div>
                <div className="list-tools">
                    <input className="list-search" type="search" placeholder="Search incidents..."
                           value={query} onChange={(e) => setQuery(e.target.value)} />
                    <span className="list-count">Showing {visible.length} of {incidents.length}</span>
                </div>
            </div>
            {error && <p className="form-error" style={{ padding: "0 16px" }}>{error}</p>}
            <div className="table-scroll">
                <table>
                    <thead>
                        <tr>
                            <th>Incident ID</th>
                            <th>Equipment</th>
                            <th>Date</th>
                            <th>Type</th>
                            <th>Severity</th>
                            <th>Photos</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visible.map((i) => (
                            <tr key={i.Incident_ID}>
                                <td>{i.Incident_ID}</td>
                                <td>{machine(i.Equipment_ID)}</td>
                                <td>{i.Incident_Date}</td>
                                <td>{i.Incident_Type}</td>
                                <td>{i.Severity}</td>
                                <td>
                                    <span className={photoCounts[String(i.Incident_ID)] ? "photo-count" : "photo-count none"}>
                                        {photoCounts[String(i.Incident_ID)] || "-"}
                                    </span>
                                </td>
                                <td>
                                    <div className="row-actions">
                                        <button type="button" onClick={() => setSelected(i)}>View details</button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {visible.length === 0 && <div className="empty-row">No incidents match.</div>}
            </div>

            {selected && <IncidentDetails incident={selected} onClose={() => setSelected(null)} />}
        </div>
    );
}

export default IncidentPhotosPage;
