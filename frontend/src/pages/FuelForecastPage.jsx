import { useEffect, useState } from "react";
import apiClient from "../api/client";



/** Fleet Manager: next week's fuel forecast per project (Phase 3, Model 2). */
export default function FuelForecastPage() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    // Load the predictions once when the page opens
    useEffect(() => {
        apiClient
            .get("/predictions/fuel")
            .then((r) => setData(r.data))
            .catch((e) => setError(e.response?.data?.detail || "Can't reach the server. Is the backend running?"));
    }, []);

    if (error) return <p className="form-error">{error}</p>;
    if (!data) return <p className="card-sub">Loading...</p>;

    const items = data.items;
    const totalLitres = items.reduce((sum, p) => sum + p.Forecast_Litres, 0);
    const totalCost = items.reduce((sum, p) => sum + (p.Estimated_Cost_SAR || 0), 0);

    return (
        <div>
            <div className="kpi-grid">
                <div className="kpi">
                    <div className="kpi-label">Forecast, next week</div>
                    <div className="kpi-value">{totalLitres.toLocaleString()} L</div>
                    <span className="pill pill-neutral">all projects, diesel + petrol</span>
                </div>
                <div className="kpi">
                    <div className="kpi-label">Estimated cost</div>
                    <div className="kpi-value">SAR {totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                    <span className="pill pill-neutral">at today's diesel rate</span>
                </div>
                <div className="kpi">
                    <div className="kpi-label">Diesel rate</div>
                    <div className="kpi-value">{data.diesel_rate ?? "-"}</div>
                    <span className="pill pill-neutral">SAR per litre</span>
                </div>
            </div>

            <div className="card-panel">
                <div className="card-head">
                    <div>
                        <h3 className="card-title">Fuel needed next week, by project</h3>
                        <div className="card-sub">
                            {data.data_note} Generated {data.generated_at.replace("T", " ")}.
                        </div>
                    </div>
                </div>
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Project</th><th>Forecast week</th><th>Forecast (L)</th>
                                <th>Last week (L)</th><th>Planned intensity</th><th>Estimated cost (SAR)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((p) => (
                                <tr key={p.Project_ID}>
                                    <td>{p.Project_ID}</td>
                                    <td>{p.Forecast_Week}</td>
                                    <td>{p.Forecast_Litres === 0 ? "No fuel machines on site" : p.Forecast_Litres.toLocaleString()}</td>
                                    <td>{p.Last_Week_Litres.toLocaleString()}</td>
                                    <td>{p.Planned_Intensity}</td>
                                    <td>{p.Estimated_Cost_SAR ?? "-"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}