"""Airgrid demo API: simulated docks, drones, missions, and live telemetry."""
from __future__ import annotations

import asyncio
import math
import random
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Airgrid Fleet API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

DOCKS: list[dict[str, Any]] = [
    {"id": "DK-01", "name": "North Hub", "lat": 30.321, "lng": -97.744, "status": "online", "slots": 3, "occupied": 2},
    {"id": "DK-02", "name": "East Ridge", "lat": 30.294, "lng": -97.692, "status": "online", "slots": 2, "occupied": 1},
    {"id": "DK-03", "name": "Central Yard", "lat": 30.267, "lng": -97.744, "status": "online", "slots": 3, "occupied": 2},
    {"id": "DK-04", "name": "South Point", "lat": 30.229, "lng": -97.731, "status": "online", "slots": 2, "occupied": 1},
    {"id": "DK-05", "name": "West Field", "lat": 30.276, "lng": -97.786, "status": "maintenance", "slots": 2, "occupied": 0},
]

def make_drone(i: int) -> dict[str, Any]:
    dock = DOCKS[i % 5]
    angle = (i * 2.39) % (math.pi * 2)
    radius = 0.006 + (i % 3) * 0.002
    states = ["flying", "flying", "idle", "returning", "charging", "flying", "idle", "flying", "charging", "flying"]
    status = states[i]
    return {
        "id": f"DR-{i + 1:03}", "name": f"Kestrel {i + 1:02}", "status": status,
        "battery": [87, 72, 96, 43, 61, 29, 100, 78, 54, 18][i],
        "dock_id": dock["id"], "lat": dock["lat"] + math.sin(angle) * radius,
        "lng": dock["lng"] + math.cos(angle) * radius, "altitude_m": 64 + (i * 17) % 130,
        "speed_kmh": 22 + (i * 7) % 31 if status in ("flying", "returning") else 0,
        "heading": int(angle * 180 / math.pi) % 360, "mission_id": None,
        "last_seen": datetime.now(timezone.utc).isoformat(),
    }

DRONES = [make_drone(i) for i in range(10)]
for _d in DRONES:
    _d["mission_id"] = {"DR-001": "MS-1042", "DR-002": "MS-1043", "DR-006": "MS-1044"}.get(_d["id"])

MISSIONS: list[dict[str, Any]] = [
    {"id": "MS-1042", "name": "River corridor survey", "drone_id": "DR-001", "status": "in_progress", "progress": 68, "created_at": "2026-12-30T09:12:00Z", "waypoints": [{"lat": 30.31, "lng": -97.74}, {"lat": 30.29, "lng": -97.72}, {"lat": 30.27, "lng": -97.70}]},
    {"id": "MS-1043", "name": "Grid inspection · sector 4", "drone_id": "DR-002", "status": "in_progress", "progress": 42, "created_at": "2026-12-30T09:18:00Z", "waypoints": [{"lat": 30.28, "lng": -97.74}, {"lat": 30.25, "lng": -97.71}]},
    {"id": "MS-1044", "name": "Parcel route · east", "drone_id": "DR-006", "status": "in_progress", "progress": 21, "created_at": "2026-12-30T09:24:00Z", "waypoints": [{"lat": 30.29, "lng": -97.69}, {"lat": 30.26, "lng": -97.71}]},
]

ALERTS: list[dict[str, Any]] = [
    {"id": "AL-901", "severity": "critical", "title": "Low battery threshold", "detail": "Kestrel 10 is at 18% battery", "drone_id": "DR-010", "time": "2 min ago", "acknowledged": False},
    {"id": "AL-902", "severity": "warning", "title": "Battery reserve reached", "detail": "Kestrel 06 is at 29% battery", "drone_id": "DR-006", "time": "6 min ago", "acknowledged": False},
    {"id": "AL-903", "severity": "info", "title": "Dock maintenance", "detail": "West Field is temporarily unavailable", "drone_id": None, "time": "18 min ago", "acknowledged": False},
]

HISTORY = [
    {"day": "Mon", "missions": 31, "flight_hours": 6.4}, {"day": "Tue", "missions": 38, "flight_hours": 7.2},
    {"day": "Wed", "missions": 27, "flight_hours": 5.9}, {"day": "Thu", "missions": 44, "flight_hours": 8.5},
    {"day": "Fri", "missions": 35, "flight_hours": 7.1}, {"day": "Sat", "missions": 21, "flight_hours": 4.3},
    {"day": "Sun", "missions": 29, "flight_hours": 5.6},
]
STARTED_AT = time.monotonic()
SIM_PAUSED = False

class Waypoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

class MissionCreate(BaseModel):
    name: str = Field(min_length=3, max_length=60)
    drone_id: str
    waypoints: list[Waypoint] = Field(min_length=1, max_length=12)

@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "airgrid-api", "uptime_seconds": int(time.monotonic() - STARTED_AT)}

@app.get("/api/docks")
def get_docks() -> list[dict[str, Any]]:
    return DOCKS

@app.get("/api/drones")
def get_drones() -> list[dict[str, Any]]:
    return DRONES

@app.get("/api/missions")
def get_missions() -> list[dict[str, Any]]:
    return MISSIONS

@app.get("/api/alerts")
def get_alerts() -> list[dict[str, Any]]:
    return ALERTS

@app.get("/api/history")
def get_history() -> dict[str, Any]:
    return {"weekly": HISTORY, "completed": [m for m in MISSIONS if m["status"] == "completed"]}

@app.post("/api/simulation/{action}")
def simulation_control(action: str) -> dict[str, bool]:
    global SIM_PAUSED
    if action not in {"pause", "resume"}:
        raise HTTPException(404, "Unknown simulation action")
    SIM_PAUSED = action == "pause"
    return {"paused": SIM_PAUSED}

@app.post("/api/missions", status_code=201)
def create_mission(payload: MissionCreate) -> dict[str, Any]:
    drone = next((d for d in DRONES if d["id"] == payload.drone_id), None)
    if not drone:
        raise HTTPException(404, "Drone not found")
    if drone["status"] not in ("idle", "charging") or drone["battery"] < 25:
        raise HTTPException(409, "Choose an idle drone with at least 25% battery")
    drone["status"] = "flying"
    drone["speed_kmh"] = 28
    mission = {
        "id": f"MS-{random.randint(1045, 9999)}", "name": payload.name,
        "drone_id": drone["id"], "status": "in_progress", "progress": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "waypoints": [point.model_dump() for point in payload.waypoints],
    }
    drone["mission_id"] = mission["id"]
    MISSIONS.insert(0, mission)
    return mission

@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: str) -> dict[str, Any]:
    alert = next((a for a in ALERTS if a["id"] == alert_id), None)
    if not alert:
        raise HTTPException(404, "Alert not found")
    alert["acknowledged"] = True
    return alert

def snapshot() -> dict[str, Any]:
    return {"type": "telemetry", "timestamp": datetime.now(timezone.utc).isoformat(), "drones": DRONES, "docks": DOCKS, "missions": MISSIONS, "alerts": ALERTS}

def tick() -> None:
    if SIM_PAUSED:
        return
    now = datetime.now(timezone.utc).isoformat()
    for i, drone in enumerate(DRONES):
        if drone["status"] in ("flying", "returning"):
            drone["heading"] = (drone["heading"] + random.randint(-12, 12)) % 360
            drift = 0.00017
            drone["lat"] += math.sin(math.radians(drone["heading"])) * drift
            drone["lng"] += math.cos(math.radians(drone["heading"])) * drift
            drone["battery"] = max(1, drone["battery"] - (0.04 if drone["status"] == "flying" else 0.02))
            mission = next((m for m in MISSIONS if m["id"] == drone["mission_id"]), None)
            if mission and mission["status"] == "in_progress":
                mission["progress"] = min(100, mission["progress"] + 0.45)
                if mission["progress"] >= 100:
                    mission["status"] = "completed"
                    mission["completed_at"] = now
                    drone["mission_id"] = None
                    drone["status"] = "returning"
            if drone["battery"] < 20 and drone["status"] == "flying":
                drone["status"] = "returning"
        elif drone["status"] == "charging":
            drone["battery"] = min(100, drone["battery"] + 0.12)
        elif drone["status"] == "idle" and random.random() < 0.08:
            drone["heading"] = (drone["heading"] + random.randint(-30, 30)) % 360
        drone["speed_kmh"] = (20 + (i * 7) % 26) if drone["status"] in ("flying", "returning") else 0
        drone["last_seen"] = now

@app.websocket("/ws/telemetry")
async def telemetry(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        while True:
            tick()
            await websocket.send_json(snapshot())
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        return
