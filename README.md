# Airgrid | Drone Dock Fleet Dashboard

Airgrid is a full-stack fleet operations demo for 10 simulated aircraft across five drone docks. It combines a React command center, a FastAPI REST API, and a one-second WebSocket telemetry stream. Drone locations, battery, speed, flight status, and mission progress update as the simulator runs.

## Features

- Live fleet map with clickable aircraft and dock markers, route overlays, and aircraft details.
- Fleet table with status, battery, altitude, and speed.
- Mission planning: choose an available drone, draw at least two waypoints on the map, and dispatch a route.
- Mission progress cards and weekly flight-history chart.
- Low-battery, battery-reserve, and dock-maintenance alerts with acknowledgement controls.
- Demo mode with client-side motion if the API is not running.
- Responsive layout for desktop, tablet, and mobile.

## Stack

- React 18 + Vite
- FastAPI + Uvicorn
- WebSockets for live telemetry
- In-memory simulated fleet state; no external keys or paid services required

## Run locally

Use two terminals from the project root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

Then in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The API health check is `http://localhost:8000/api/health`, and interactive API docs are at `http://localhost:8000/docs`.

On first page load the frontend checks the API and opens `ws://127.0.0.1:8000/ws/telemetry`. If the API is offline, the dashboard shows **Demo simulation** and still animates the sample fleet in the browser.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Health and uptime |
| GET | `/api/docks` | Dock locations and capacity |
| GET | `/api/drones` | Current aircraft state |
| GET | `/api/missions` | Mission list and progress |
| GET | `/api/alerts` | Fleet alerts |
| GET | `/api/history` | Weekly mission history |
| POST | `/api/missions` | Dispatch a mission with waypoints |
| POST | `/api/alerts/{alert_id}/acknowledge` | Acknowledge one alert |
| POST | `/api/simulation/pause` or `/api/simulation/resume` | Pause or resume the simulator |
| WS | `/ws/telemetry` | One telemetry snapshot per second |

## Deployment

Deploy the API as a Render Web Service with build command `pip install -r requirements.txt` and start command `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`. Deploy `frontend` to Vercel with `npm run build`, output directory `dist`, and set `VITE_API_URL` to the Render service URL. The API currently allows cross-origin requests for this public demo; narrow CORS to the deployed Vercel origin before production use.

## Scope and limitations

This is a simulator, not a flight-control system. State is in memory and resets when the API restarts; it does not use MongoDB or Redis. Authentication and role-based access are not implemented. Mission routes are visual and simulated: the demo does not connect to physical aircraft, validate restricted airspace, or guarantee a flight safety envelope. The one-second simulator interval is configured in code; end-to-end latency should be measured in the deployed environment before stating a latency figure.

## Next improvements

Persist missions and history in MongoDB, use Redis for shared telemetry state when running multiple API instances, add JWT roles, test mission and alert endpoints, and run the system in Docker.
