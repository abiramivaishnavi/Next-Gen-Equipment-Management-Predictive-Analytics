"""Batch predictions for the app: run after training. Writes predictions.json for the backend to serve.
Uses the latest week of the (SYNTHETIC demo) data for every machine and every project."""
import json
from datetime import datetime
import pandas as pd
import joblib

equipment = pd.read_csv("ems_synthetic_data_strong/EQUIPMENT.csv")

# ---------- Model 1: breakdown risk for each machine ----------
saved = joblib.load("breakdown_model.joblib")
model, inputs = saved["model"], saved["inputs"]

machines = pd.read_csv("breakdown_features_all.csv", parse_dates=["Log_Date"])
latest = machines.sort_values("Log_Date").groupby("Equipment_ID").tail(1)   # newest week per machine
latest = latest.dropna(subset=inputs)
latest["Risk"] = model.predict_proba(latest[inputs])[:, 1]

# Risk bands instead of percentages (the model was trained with class weights, so the
# raw number is a ranking score, not a true probability)
def band(score):
    if score >= 0.7:
        return "High"
    if score >= 0.5:
        return "Medium"
    return "Low"

latest["Risk_Band"] = latest["Risk"].apply(band)
latest = latest.merge(equipment[["Equipment_ID", "Equipment_Type"]], on="Equipment_ID")
latest = latest.sort_values("Risk", ascending=False)

maintenance = [
    {
        "Equipment_ID": r.Equipment_ID,
        "Equipment_Type": r.Equipment_Type,
        "As_Of_Week": r.Log_Date.date().isoformat(),
        "Risk_Band": r.Risk_Band,
        "Risk_Score": round(float(r.Risk), 2),
        "Age_Years": int(r.Age_Years),
        "Days_Since_Service": int(r.Days_Since_Service),
        "Hours_Last_4W": round(float(r.Hours_Last_4W), 1),
    }
    for r in latest.itertuples()
]

# ---------- Model 2: next week's fuel (litres) for each project ----------
saved = joblib.load("fuel_model.joblib")
fuel_model, fuel_inputs = saved["model"], saved["inputs"]

projects = pd.read_csv("fuel_features_all.csv", parse_dates=["Week"])
last = projects.sort_values("Week").groupby("Project_ID").tail(1).dropna(subset=fuel_inputs)
last["Forecast_L"] = fuel_model.predict(last[fuel_inputs]).clip(min=0)    # litres can't be negative

fuel = [
    {
        "Project_ID": r.Project_ID,
        "Forecast_Week": (r.Week + pd.Timedelta(days=7)).date().isoformat(),
        "Forecast_Litres": round(float(r.Forecast_L)),
        "Last_Week_Litres": round(float(r.Fuel_L)),
        "Planned_Intensity": int(r.Intensity_Next_Week),
    }
    for r in last.itertuples()
]

# ---------- Save for the backend ----------
result = {
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "data_note": "Predictions from models trained on SYNTHETIC demo data - estimates only.",
    "maintenance": maintenance,
    "fuel": fuel,
}
with open("predictions.json", "w") as f:
    json.dump(result, f, indent=2)

print("Machines scored:", len(maintenance), "| Projects forecast:", len(fuel))
print(pd.Series([m["Risk_Band"] for m in maintenance]).value_counts())
print("Saved predictions.json")