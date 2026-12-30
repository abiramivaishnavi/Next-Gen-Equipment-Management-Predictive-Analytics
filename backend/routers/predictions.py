"""
Phase 3: serve the ML predictions to the app (batch scoring).

The models run in ml/predict.py, which writes ml/predictions.json.
This router only READS that file - the web server needs no ML libraries.
To refresh the predictions: run the ml scripts again, then predict.py.
"""
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from psycopg.rows import dict_row

from database import get_connection
from security import require_roles

router = APIRouter(prefix="/predictions", tags=["Predictions"])

# backend/routers/predictions.py -> up two folders = EMS_Project -> ml/predictions.json
PREDICTIONS_FILE = Path(__file__).resolve().parents[2] / "ml" / "predictions.json"

FLEET_MANAGER = Depends(require_roles("fleet_manager"))
# Breakdown risk is also for the Workshop Mechanic, who decides which machines to inspect first
MAINTENANCE_VIEW = Depends(require_roles("fleet_manager", "mechanic"))


def load_predictions() -> dict:
    """Read predictions.json, or give a clear message if predict.py has not been run yet."""
    if not PREDICTIONS_FILE.exists():
        raise HTTPException(status_code=404, detail="No predictions yet - run ml/predict.py first.")
    with open(PREDICTIONS_FILE, encoding="utf-8") as f:
        return json.load(f)


@router.get("/maintenance")
def maintenance_predictions(user: dict = MAINTENANCE_VIEW):
    data = load_predictions()
    return {
        "generated_at": data["generated_at"],
        "data_note": data["data_note"],
        "items": data["maintenance"],
    }


@router.get("/fuel")
def fuel_forecast(user: dict = FLEET_MANAGER):
    data = load_predictions()

    # Cost = forecast litres x today's Diesel rate (most of the fleet runs on diesel)
    with get_connection() as connection, connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute(
            'SELECT "Rate_Per_Liter" FROM "FUEL_RATE" '
            'WHERE lower("Fuel_Type") = \'diesel\' AND "Effective_Date" <= CURRENT_DATE '
            'ORDER BY "Effective_Date" DESC LIMIT 1;'
        )
        row = cursor.fetchone()
    rate = float(row["Rate_Per_Liter"]) if row else None

    items = []
    for item in data["fuel"]:
        cost = round(item["Forecast_Litres"] * rate, 2) if rate is not None else None
        items.append({**item, "Estimated_Cost_SAR": cost})

    return {
        "generated_at": data["generated_at"],
        "data_note": data["data_note"],
        "diesel_rate": rate,
        "items": items,
    }