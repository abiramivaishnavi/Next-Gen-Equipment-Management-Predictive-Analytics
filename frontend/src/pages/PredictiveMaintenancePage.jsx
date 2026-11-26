import { useEffect, useState } from "react";
import apiClient from "../api/client";

// Colour of the risk pill (classes already exist in layout.css)
const PILL = { High: "pill-bad", Medium: "pill-warn", Low: "pill-ok" };

/** Fleet Manager: breakdown risk for every machine (Phase 3, Model 1). */
export default function PredictiveMaintenancePage() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    // Load the predictions once when the page opens
    useEffect(() => {
        apiClient
            .get("/predictions/maintenance")
            .then((r) => setData(r.data))
            .catch((e) => setError(e.response?.data?.detail || "Can't reach the server. Is the backend running?"));
    }, []);

    if (error) return <p className="form-error">{error}</p>;
    if (!data) return <p className="card-sub">Loading...</p>;

    const items = data.items;
    const count = (band) => items.filter((m) => m.Risk_Band === band).length;

    return (
        <div>
            <div className="kpi-grid">
                <div className="kpi">
                    <div className="kpi-label">High risk</div>
                    <div className="kpi-value">{count("High")}</div>
                    <span className="pill pill-bad">inspect first</span>
                </div>
                <div className="kpi">
                    <div className="kpi-label">Medium risk</div>
                    <div className="kpi-value">{count("Medium")}</div>
                    <span className="pill pill-warn">plan a check</span>
                </div>
                <div className="kpi">
                    <div className="kpi-label">Low risk</div>
                    <div className="kpi-value">{count("Low")}</div>
                    <span className="pill pill-ok">normal schedule</span>
                </div>
            </div>

            <div className="card-panel">
                <div className="card-head">
                    <div>
                        <h3 className="card-title">Breakdown risk in the next 30 days</h3>
                        <div className="card-sub">
                            {data.data_note} Generated {data.generated_at.replace("T", " ")}.
                        </div>
                    </div>
                </div>
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Machine</th><th>Risk</th><th>Age (years)</th>
                                <th>Days since service</th><th>Hours, last 4 weeks</th><th>Data as of</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((m) => (
                                <tr key={m.Equipment_ID}>
                                    <td>{m.Equipment_ID} - {m.Equipment_Type}</td>
                                    <td><span className={`pill ${PILL[m.Risk_Band]}`}>{m.Risk_Band}</span></td>
                                    <td>{m.Age_Years}</td>
                                    <td>{m.Days_Since_Service}</td>
                                    <td>{m.Hours_Last_4W}</td>
                                    <td>{m.As_Of_Week}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}