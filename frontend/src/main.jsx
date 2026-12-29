import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './planning.css';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
const wsUrl = API.replace(/^http/, 'ws') + '/ws/telemetry';
const dockSeed = [
  { id: 'DK-01', name: 'North Hub', lat: 30.321, lng: -97.744, status: 'online', slots: 3, occupied: 2 },
  { id: 'DK-02', name: 'East Ridge', lat: 30.294, lng: -97.692, status: 'online', slots: 2, occupied: 1 },
  { id: 'DK-03', name: 'Central Yard', lat: 30.267, lng: -97.744, status: 'online', slots: 3, occupied: 2 },
  { id: 'DK-04', name: 'South Point', lat: 30.229, lng: -97.731, status: 'online', slots: 2, occupied: 1 },
  { id: 'DK-05', name: 'West Field', lat: 30.276, lng: -97.786, status: 'maintenance', slots: 2, occupied: 0 },
];
const droneStatuses = ['flying', 'flying', 'idle', 'returning', 'charging', 'flying', 'idle', 'flying', 'charging', 'flying'];
const batteries = [87, 72, 96, 43, 61, 29, 100, 78, 54, 18];
const dronesSeed = Array.from({ length: 10 }, (_, i) => {
  const dock = dockSeed[i % 5], angle = i * 2.39, radius = .006 + (i % 3) * .002;
  return { id: `DR-${String(i + 1).padStart(3, '0')}`, name: `Kestrel ${String(i + 1).padStart(2, '0')}`, status: droneStatuses[i], battery: batteries[i], dock_id: dock.id, lat: dock.lat + Math.sin(angle) * radius, lng: dock.lng + Math.cos(angle) * radius, altitude_m: 64 + (i * 17) % 130, speed_kmh: ['flying', 'returning'].includes(droneStatuses[i]) ? 22 + (i * 7) % 31 : 0, heading: (angle * 180 / Math.PI) % 360, mission_id: null };
});
dronesSeed.filter(d => d.status === 'flying').forEach(d => { d.mission_id = `MS-${d.id.slice(-3)}`; });
const missionSeed = [
  { id: 'MS-1042', name: 'River corridor survey', drone_id: 'DR-001', status: 'in_progress', progress: 68, created_at: '2026-12-30T09:12:00Z', waypoints: [{ lat: 30.31, lng: -97.74 }, { lat: 30.29, lng: -97.72 }, { lat: 30.27, lng: -97.70 }] },
  { id: 'MS-1043', name: 'Grid inspection · sector 4', drone_id: 'DR-002', status: 'in_progress', progress: 42, created_at: '2026-12-30T09:18:00Z', waypoints: [{ lat: 30.28, lng: -97.74 }, { lat: 30.25, lng: -97.71 }] },
  { id: 'MS-1044', name: 'Parcel route · east', drone_id: 'DR-006', status: 'in_progress', progress: 21, created_at: '2026-12-30T09:24:00Z', waypoints: [{ lat: 30.29, lng: -97.69 }, { lat: 30.26, lng: -97.71 }] },
];
const alertSeed = [
  { id: 'AL-901', severity: 'critical', title: 'Low battery threshold', detail: 'Kestrel 10 is at 18% battery', drone_id: 'DR-010', time: '2 min ago', acknowledged: false },
  { id: 'AL-902', severity: 'warning', title: 'Battery reserve reached', detail: 'Kestrel 06 is at 29% battery', drone_id: 'DR-006', time: '6 min ago', acknowledged: false },
  { id: 'AL-903', severity: 'info', title: 'Dock maintenance', detail: 'West Field is temporarily unavailable', drone_id: null, time: '18 min ago', acknowledged: false },
];
const weekly = [{ day: 'MON', missions: 31 }, { day: 'TUE', missions: 38 }, { day: 'WED', missions: 27 }, { day: 'THU', missions: 44 }, { day: 'FRI', missions: 35 }, { day: 'SAT', missions: 21 }, { day: 'SUN', missions: 29 }];

function Icon({ name, size = 18 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    drone: <><path d="M12 8v8m-4-4h8M7 7l-3-3m13 3 3-3M7 17l-3 3m13-3 3 3"/><circle cx="12" cy="12" r="3"/><path d="M2 4h3m14 0h3M2 20h3m14 0h3"/></>,
    mission: <><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L5 15a7 7 0 0 1 0-2l-1.4-1.1L5 9.5l1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4L19.4 13a7 7 0 0 1 0 2Z" transform="translate(0 -2)"/></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    chevron: <path d="m8 10 4 4 4-4"/>,
    arrow: <><path d="M7 17 17 7M8 7h9v9"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    play: <path d="m9 6 10 6-10 6z"/>,
    pause: <><path d="M8 6v12M16 6v12"/></>,
    radio: <><circle cx="12" cy="12" r="2"/><path d="M8 8a5.7 5.7 0 0 0 0 8m8-8a5.7 5.7 0 0 1 0 8M5 5a10 10 0 0 0 0 14m14-14a10 10 0 0 1 0 14"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.grid}</svg>;
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
function point(lat, lng) {
  return { x: clamp(((lng + 97.81) / .14) * 100, 7, 93), y: clamp((1 - (lat - 30.22) / .12) * 100, 7, 93) };
}
function MapView({ drones, docks, selected, onSelect, planning, waypoints, onAddWaypoint }) {
  const routes = [[[-97.744, 30.321], [-97.719, 30.302], [-97.700, 30.286]], [[-97.746, 30.286], [-97.721, 30.275], [-97.712, 30.251]], [[-97.691, 30.296], [-97.708, 30.279], [-97.722, 30.258]]];
  return <div className={`map-canvas ${planning ? 'planning-map' : ''}`} aria-label="Austin fleet map with live drones and docks" onClick={e => { if (planning) { const r = e.currentTarget.getBoundingClientRect(); onAddWaypoint({ lat: 30.34 - ((e.clientY - r.top) / r.height) * .12, lng: -97.81 + ((e.clientX - r.left) / r.width) * .14 }); } }}>
    <svg className="map-lines" viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden="true">
      <defs><pattern id="mapgrid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M 44 0 L 0 0 0 44" fill="none" stroke="#e6ebed" strokeWidth="1"/></pattern></defs>
      <rect width="1000" height="620" fill="#f0f3f0"/><rect width="1000" height="620" fill="url(#mapgrid)"/>
      <path d="M-30 112 C140 170 180 80 315 138 S530 250 675 155 842 80 1030 152M-20 310 C120 270 236 360 350 308s195-68 328 10 203 96 350 30M-30 540 C130 470 280 550 392 474s160-60 265 7 210 65 390-6" fill="none" stroke="#d8e2df" strokeWidth="16"/>
      <path d="M-30 112 C140 170 180 80 315 138 S530 250 675 155 842 80 1030 152M-20 310 C120 270 236 360 350 308s195-68 328 10 203 96 350 30M-30 540 C130 470 280 550 392 474s160-60 265 7 210 65 390-6" fill="none" stroke="#fbfcfb" strokeWidth="9"/>
      <path d="M125 -30 Q210 160 262 325T355 650M480 -30 Q420 170 530 310T610 650M790 -30 Q720 130 775 310T900 650" fill="none" stroke="#fff" strokeWidth="5"/>
      <path d="M70 410 Q260 345 400 400T930 500" fill="none" stroke="#d5e8e4" strokeWidth="31"/>
      <path d="M70 410 Q260 345 400 400T930 500" fill="none" stroke="#b9d8d1" strokeWidth="1.4" strokeDasharray="5 7"/>
      <text x="64" y="262" className="map-label">NORTH LOOP</text><text x="448" y="182" className="map-label">MUELLER</text><text x="650" y="414" className="map-label">EAST AUSTIN</text><text x="300" y="548" className="map-label">SOUTH CONGRESS</text><text x="420" y="432" className="map-river">COLORADO RIVER</text>
      {routes.map((route, i) => <polyline key={i} points={route.map(([lng, lat]) => { const p = point(lat, lng); return `${p.x * 10},${p.y * 6.2}`; }).join(' ')} fill="none" stroke={i === 0 ? '#23a68a' : '#5c84db'} strokeWidth="2" strokeDasharray="5 7" opacity=".65"/>)}
      {waypoints.length > 1 && <polyline points={waypoints.map(w => { const p = point(w.lat, w.lng); return `${p.x * 10},${p.y * 6.2}`; }).join(' ')} fill="none" stroke="#3479e7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="7 5"/>}
      {waypoints.map((w, i) => { const p = point(w.lat, w.lng); return <g key={i}><circle cx={p.x * 10} cy={p.y * 6.2} r="13" fill="#3479e7" opacity=".15"/><circle cx={p.x * 10} cy={p.y * 6.2} r="8" fill="#fff" stroke="#3479e7" strokeWidth="2"/><text x={p.x * 10} y={p.y * 6.2 + 3} textAnchor="middle" fontSize="8" fontWeight="700" fill="#3479e7">{i + 1}</text></g>; })}
    </svg>
    {docks.map(d => { const p = point(d.lat, d.lng); return <button key={d.id} className={`dock-marker ${d.status}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} title={`${d.name} · ${d.status}`} onClick={e => { e.stopPropagation(); onSelect({ type: 'dock', item: d }); }}><span className="dock-glyph"><Icon name="pin" size={14}/></span><span className="marker-name">{d.name}</span></button>; })}
    {drones.map(d => { const p = point(d.lat, d.lng); return <button key={d.id} className={`drone-marker ${d.status} ${selected?.id === d.id ? 'selected' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} title={`${d.name} · ${d.status} · ${Math.round(d.battery)}%`} onClick={e => { e.stopPropagation(); onSelect({ type: 'drone', item: d }); }}><span className="drone-glyph"><Icon name="drone" size={14}/></span></button>; })}
    <div className="map-zoom"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button></div>
    <div className="map-compass">N<span>↑</span></div>
    <div className="map-legend"><span><i className="legend-dock"/>Dock</span><span><i className="legend-air"/>In flight</span><span><i className="legend-return"/>Returning</span></div>
  </div>;
}

function MiniChart() {
  const vals = weekly.map(x => x.missions), max = Math.max(...vals), points = vals.map((v, i) => `${25 + i * 112},${145 - v / max * 105}`).join(' ');
  return <div className="chart-wrap"><svg viewBox="0 0 750 175" preserveAspectRatio="none" role="img" aria-label="Weekly completed missions trend"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#438bfb" stopOpacity=".22"/><stop offset="1" stopColor="#438bfb" stopOpacity="0"/></linearGradient></defs><path d={`M${points.replaceAll(' ', ' L')} L697,160 L25,160 Z`} fill="url(#chart-fill)"/><polyline points={points} fill="none" stroke="#438bfb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{vals.map((v, i) => <circle key={i} cx={25 + i * 112} cy={145 - v / max * 105} r="4" fill="white" stroke="#438bfb" strokeWidth="2"/>)}{weekly.map((x, i) => <text key={x.day} x={25 + i * 112} y="173" textAnchor="middle" fill="#8791a1" fontSize="10">{x.day}</text>)}</svg><div className="chart-y"><span>50</span><span>25</span><span>0</span></div></div>;
}

function Battery({ value }) { return <div className="battery-row"><div className={`battery ${value < 30 ? 'low' : value < 50 ? 'mid' : ''}`}><span style={{ width: `${value}%` }}/></div><span className={value < 30 ? 'low-text' : ''}>{Math.round(value)}%</span></div>; }

function App() {
  const [drones, setDrones] = useState(dronesSeed);
  const [docks, setDocks] = useState(dockSeed);
  const [missions, setMissions] = useState(missionSeed);
  const [alerts, setAlerts] = useState(alertSeed);
  const [view, setView] = useState('Overview');
  const [connection, setConnection] = useState('connecting');
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [showMission, setShowMission] = useState(false);
  const [missionName, setMissionName] = useState('');
  const [missionDrone, setMissionDrone] = useState('DR-003');
  const [waypoints, setWaypoints] = useState([]);
  const [planning, setPlanning] = useState(false);
  const [toast, setToast] = useState('');
  const [paused, setPaused] = useState(false);
  const [clock, setClock] = useState(new Date());
  const pausedRef = useRef(paused);
  const connectionRef = useRef(connection);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { connectionRef.current = connection; }, [connection]);

  useEffect(() => {
    let stopped = false, socket, retry;
    const connect = () => {
      if (stopped) return;
      try {
        socket = new WebSocket(wsUrl);
        socket.onopen = () => { if (!stopped) setConnection('live'); };
        socket.onmessage = e => {
          try { const data = JSON.parse(e.data); if (!stopped && data.type === 'telemetry') { setDrones(data.drones); setSelected(previous => previous ? data.drones.find(d => d.id === previous.id) || previous : null); setDocks(data.docks); setMissions(data.missions); setAlerts(data.alerts); } } catch { /* ignore malformed simulator frames */ }
        };
        socket.onerror = () => { socket?.close(); };
        socket.onclose = () => { if (!stopped) { setConnection('demo'); retry = setTimeout(connect, 4500); } };
      } catch { setConnection('demo'); retry = setTimeout(connect, 4500); }
    };
    const timer = setInterval(() => setClock(new Date()), 1000);
    fetch(`${API}/api/health`, { signal: AbortSignal.timeout(900) }).then(r => r.ok && connect()).catch(() => { if (!stopped) setConnection('demo'); });
    const fallback = setInterval(() => {
      if (stopped || pausedRef.current || connectionRef.current === 'live') return;
      setDrones(current => {
        const updated = current.map(d => {
        if (d.status !== 'flying' && d.status !== 'returning') return d.status === 'charging' ? { ...d, battery: Math.min(100, d.battery + .1) } : d;
        const radians = (d.heading + 5) * Math.PI / 180;
        return { ...d, heading: (d.heading + 5) % 360, lat: d.lat + Math.sin(radians) * .00008, lng: d.lng + Math.cos(radians) * .00008, battery: Math.max(1, d.battery - .04), speed_kmh: 24 + (Number(d.id.slice(-1)) * 3) % 27 };
        });
        setSelected(previous => previous ? updated.find(d => d.id === previous.id) || previous : null);
        return updated;
      });
    }, 1000);
    return () => { stopped = true; clearInterval(timer); clearInterval(fallback); clearTimeout(retry); socket?.close(); };
  }, []);

  const activeMissions = missions.filter(m => m.status === 'in_progress');
  const flying = drones.filter(d => d.status === 'flying').length;
  const availSlots = docks.reduce((sum, d) => sum + (d.status === 'online' ? d.slots - d.occupied : 0), 0);
  const activeAlerts = alerts.filter(a => !a.acknowledged);
  const visibleDrones = useMemo(() => drones.filter(d => `${d.id} ${d.name} ${d.status}`.toLowerCase().includes(search.toLowerCase())), [drones, search]);

  function notify(message) { setToast(message); setTimeout(() => setToast(''), 3000); }
  function toggleSimulation() {
    const next = !paused;
    setPaused(next);
    if (connection === 'live') fetch(`${API}/api/simulation/${next ? 'pause' : 'resume'}`, { method: 'POST' }).catch(() => {});
  }
  function acknowledge(alert) {
    setAlerts(current => current.map(a => a.id === alert.id ? { ...a, acknowledged: true } : a));
    fetch(`${API}/api/alerts/${alert.id}/acknowledge`, { method: 'POST' }).catch(() => {});
  }
  async function createMission(event) {
    event.preventDefault();
    if (waypoints.length < 2) { notify('Add at least 2 waypoints on the map'); return; }
    const draft = { name: missionName.trim(), drone_id: missionDrone, waypoints };
    if (!draft.name) return;
    try {
      const response = await fetch(`${API}/api/missions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
      if (!response.ok) throw new Error('api unavailable');
      const mission = await response.json(); setMissions(current => [mission, ...current]);
    } catch {
      const mission = { id: `MS-${Math.floor(1045 + Math.random() * 8000)}`, ...draft, status: 'in_progress', progress: 0, created_at: new Date().toISOString() };
      setMissions(current => [mission, ...current]); setDrones(current => current.map(d => d.id === missionDrone ? { ...d, status: 'flying', mission_id: mission.id, speed_kmh: 28 } : d));
    }
    setShowMission(false); setPlanning(false); setMissionName(''); setWaypoints([]); setView('Overview'); notify('Mission dispatched to fleet');
  }

  const nav = [{ name: 'Overview', icon: 'grid' }, { name: 'Fleet', icon: 'drone' }, { name: 'Missions', icon: 'mission', badge: activeMissions.length }, { name: 'History', icon: 'history' }];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><span/><span/><span/></div><div className="brand-word">airgrid<span>OPERATIONS</span></div></div>
      <div className="org-switch"><div className="org-symbol">A</div><div><b>Austin Field Ops</b><small>Enterprise workspace</small></div><Icon name="chevron" size={15}/></div>
      <div className="nav-section-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.name} className={`nav-item ${view === item.name ? 'active' : ''}`} onClick={() => setView(item.name)}><Icon name={item.icon}/><span>{item.name}</span>{item.badge ? <em>{item.badge}</em> : null}</button>)}</nav>
      <div className="nav-section-label tools-label">MANAGE</div>
      <button className={`nav-item ${view === 'Docks' ? 'active' : ''}`} onClick={() => setView('Docks')}><Icon name="pin"/><span>Dock network</span><span className="side-count">05</span></button>
      <button className="nav-item" onClick={() => notify('Settings are available in the full workspace')}><Icon name="settings"/><span>Settings</span></button>
      <div className="sidebar-bottom"><div className="support-card"><div className="support-spark">✳</div><b>Need a hand?</b><p>Our ops team is here when you need us.</p><button onClick={() => notify('Support request panel coming soon')}>Contact support <span>↗</span></button></div><div className="user-profile"><div className="avatar">AM</div><div><b>Alex Morgan</b><small>Fleet manager</small></div><button aria-label="Profile menu"><Icon name="chevron" size={15}/></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><span>Workspace</span><b>/</b><strong>{view}</strong></div><div className="top-actions"><div className="search-box"><Icon name="search" size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search fleet..."/><kbd>⌘ K</kbd></div><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setView('Overview')}><Icon name="bell" size={18}/>{activeAlerts.length > 0 && <i/>}</button><div className="top-avatar">AM</div></div></header>
      <div className="page-content">
        <section className="page-heading"><div><div className="eyebrow">{clock.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()} <span>·</span> {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} LOCAL</div><h1>{view === 'Overview' ? 'Fleet overview' : view === 'Docks' ? 'Dock network' : view === 'Fleet' ? 'Drone fleet' : view === 'Missions' ? 'Mission control' : 'Flight history'}<span className="heading-period"> · Live operations</span></h1><p>Here’s what’s happening across your Austin fleet right now.</p></div><div className="heading-actions"><div className={`live-chip ${connection}`}><span className="live-dot"/>{connection === 'live' ? 'LIVE CONNECTION' : connection === 'connecting' ? 'CONNECTING' : 'DEMO SIMULATION'}</div><button className="secondary-button" onClick={toggleSimulation}><Icon name={paused ? 'play' : 'pause'} size={15}/>{paused ? 'Resume sim' : 'Pause sim'}</button><button className="primary-button" onClick={() => setShowMission(true)}><Icon name="plus" size={16}/>Plan mission</button></div></section>
        <section className="stat-grid">
          <div className="stat-card"><div className="stat-top"><span>Aircraft airborne</span><span className="stat-icon blue"><Icon name="drone" size={17}/></span></div><div className="stat-value">{String(flying).padStart(2, '0')}<small>/ 10</small></div><div className="stat-foot"><span className="trend up"><Icon name="arrow" size={12}/> 2</span><span>vs. last hour</span><div className="sparkline blue-line"><svg viewBox="0 0 90 28"><polyline points="0,22 13,18 25,19 38,9 50,14 64,7 77,10 90,2"/></svg></div></div></div>
          <div className="stat-card"><div className="stat-top"><span>Active missions</span><span className="stat-icon violet"><Icon name="mission" size={17}/></span></div><div className="stat-value">{String(activeMissions.length).padStart(2, '0')}<small> missions</small></div><div className="stat-foot"><span className="trend up"><Icon name="arrow" size={12}/> 12.4%</span><span>vs. last week</span><div className="sparkline purple-line"><svg viewBox="0 0 90 28"><polyline points="0,21 12,17 24,20 38,10 50,13 63,6 76,10 90,2"/></svg></div></div></div>
          <div className="stat-card"><div className="stat-top"><span>Dock capacity</span><span className="stat-icon mint"><Icon name="pin" size={17}/></span></div><div className="stat-value">{String(availSlots).padStart(2, '0')}<small> open slots</small></div><div className="stat-foot"><span className="neutral-trend">4 / 5</span><span>docks online</span><div className="dock-pips"><i/><i/><i/><i/><i className="off"/></div></div></div>
          <div className="stat-card"><div className="stat-top"><span>Needs attention</span><span className="stat-icon amber"><Icon name="bell" size={17}/></span></div><div className="stat-value">{String(activeAlerts.length).padStart(2, '0')}<small> open alerts</small></div><div className="stat-foot"><span className="critical-label">{activeAlerts.filter(a => a.severity === 'critical').length} critical</span><span>· Review queue</span><button className="text-link" onClick={() => document.getElementById('alerts')?.scrollIntoView({ behavior: 'smooth' })}>View <span>→</span></button></div></div>
        </section>

        {view === 'History' ? <section className="history-view"><div className="section-title"><div><h2>Mission activity</h2><p>Completed flights over the last 7 days</p></div><button className="period-select">Last 7 days <Icon name="chevron" size={14}/></button></div><MiniChart/><div className="history-metrics"><div><span>Total missions</span><b>235</b></div><div><span>Flight hours</span><b>45.0<span> hrs</span></b></div><div><span>Completion rate</span><b>98.2<span>%</span></b></div><div><span>Avg. flight time</span><b>11.5<span> min</span></b></div></div></section> : <>
          <section className="ops-grid">
            <div className="panel map-panel"><div className="panel-heading"><div><h2>Fleet live map</h2><p>Greater Austin, TX <span className="map-separator">·</span> <span className="map-updated"><i/> Updated just now</span></p></div><div className="map-controls"><button className="map-layer">Map view <Icon name="chevron" size={13}/></button><button className="expand-map" title="Map layers" onClick={() => notify('Map layers: Standard')}>◫</button></div></div><MapView drones={view === 'Docks' ? [] : visibleDrones} docks={docks} selected={selected?.item} planning={planning} waypoints={waypoints} onAddWaypoint={w => setWaypoints(points => points.length < 8 ? [...points, w] : points)} onSelect={({ type, item }) => { setSelected(type === 'drone' ? item : null); if (type === 'dock') notify(`${item.name} · ${item.occupied}/${item.slots} bays occupied`); }}/>{planning && <div className="planning-banner"><span><Icon name="pin" size={14}/> Click map to add waypoint <b>{waypoints.length}/8</b></span><button onClick={() => setWaypoints(points => points.slice(0, -1))} disabled={!waypoints.length}>Undo</button><button onClick={() => { setPlanning(false); setShowMission(true); }}>Finish route</button><button className="planning-cancel" onClick={() => { setPlanning(false); setWaypoints([]); }}>Cancel</button></div>}<div className="map-footer"><span><b>{drones.length}</b> aircraft tracked</span><span className="footer-dot"/><span><b>{docks.filter(d => d.status === 'online').length}</b> docks online</span><span className="map-scale">Austin metro <span>·</span> 12.8 mi</span></div></div>
            <div className="panel missions-panel"><div className="panel-heading"><div><h2>Active missions <span className="small-count">{activeMissions.length}</span></h2><p>Currently in progress</p></div><button className="more-button" aria-label="Mission options">···</button></div><div className="mission-list">{activeMissions.length ? activeMissions.slice(0, 4).map(m => { const d = drones.find(x => x.id === m.drone_id); return <div className="mission-item" key={m.id}><div className="mission-leading"><div className="mission-icon"><Icon name="mission" size={16}/></div><span className="mission-route"/></div><div className="mission-info"><div className="mission-name-row"><b>{m.name}</b><span>{m.id}</span></div><div className="mission-meta"><span><Icon name="drone" size={12}/>{d?.name || m.drone_id}</span><span>•</span><span>{Math.round(m.progress)}% complete</span></div><div className="progress-track"><span style={{ width: `${m.progress}%` }}/></div></div><button className="mission-arrow" title="Select mission" onClick={() => { const drone = drones.find(d => d.id === m.drone_id); setSelected(drone); }}>{'↗'}</button></div>; }) : <div className="empty-state">No active missions. Plan one to get started.</div>}</div><button className="panel-link" onClick={() => setView('Missions')}>View all missions <span>→</span></button></div>
          </section>
          <section className="lower-grid">
            <div className="panel fleet-panel"><div className="panel-heading"><div><h2>Fleet status <span className="small-count">10</span></h2><p>Real-time aircraft health</p></div><button className="table-filter" onClick={() => setView('Fleet')}>All drones <Icon name="chevron" size={14}/></button></div><div className="fleet-table-wrap"><table className="fleet-table"><thead><tr><th>AIRCRAFT</th><th>STATUS</th><th>BATTERY</th><th>ALTITUDE</th><th>SPEED</th></tr></thead><tbody>{visibleDrones.slice(0, view === 'Fleet' ? 10 : 5).map(d => <tr key={d.id} onClick={() => setSelected(d)} className={selected?.id === d.id ? 'row-selected' : ''}><td><div className="aircraft-cell"><div className={`aircraft-icon ${d.status}`}><Icon name="drone" size={15}/></div><div><b>{d.name}</b><small>{d.id}</small></div></div></td><td><span className={`status-pill ${d.status}`}><i/>{d.status.replace('_', ' ')}</span></td><td><Battery value={d.battery}/></td><td>{d.altitude_m}<small className="unit"> m</small></td><td>{d.speed_kmh}<small className="unit"> km/h</small></td></tr>)}</tbody></table></div><button className="panel-link table-link" onClick={() => setView('Fleet')}>View fleet details <span>→</span></button></div>
            <div className="panel alerts-panel" id="alerts"><div className="panel-heading"><div><h2>Recent alerts <span className="alert-count">{activeAlerts.length}</span></h2><p>Fleet events that need your attention</p></div><button className="more-button" aria-label="Alert options">···</button></div><div className="alert-list">{alerts.slice(0, 4).map(a => <div className={`alert-item ${a.acknowledged ? 'acknowledged' : ''}`} key={a.id}><div className={`alert-symbol ${a.severity}`}>{a.severity === 'critical' ? '!' : a.severity === 'warning' ? '△' : 'i'}</div><div className="alert-copy"><b>{a.title}</b><p>{a.detail}</p><small>{a.time}</small></div>{!a.acknowledged ? <button className="ack-button" onClick={() => acknowledge(a)} title="Acknowledge alert"><Icon name="check" size={14}/></button> : <span className="ack-done"><Icon name="check" size={13}/></span>}</div>)}</div><button className="panel-link" onClick={() => setAlerts(alerts.map(a => ({ ...a, acknowledged: true })))}>Acknowledge all <span>→</span></button></div>
          </section>
          <section className="panel activity-panel"><div className="panel-heading"><div><h2>Mission activity</h2><p>Completed missions this week</p></div><button className="period-select" onClick={() => setView('History')}>Last 7 days <Icon name="chevron" size={14}/></button></div><div className="activity-summary"><div className="activity-total"><b>235</b><span>missions completed</span><small><strong>↗ 8.4%</strong> from last week</small></div><div className="activity-chart"><MiniChart/></div><div className="activity-key"><i/><span>Completed missions</span></div></div></section>
        </>}
        <footer className="page-footer"><span>© 2026 Airgrid Systems</span><span>Fleet telemetry is simulated for demo purposes</span><span><i/> All systems operational</span></footer>
      </div>
    </main>
    {showMission && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowMission(false)}><form className="mission-modal" onSubmit={createMission}><div className="modal-head"><div><span className="modal-kicker">NEW FLIGHT PLAN</span><h2>Plan a mission</h2></div><button type="button" className="close-button" onClick={() => setShowMission(false)}><Icon name="close"/></button></div><p className="modal-desc">Choose an aircraft, then plot its route directly on the live map.</p><label className="field-label">MISSION NAME<input required minLength="3" maxLength="60" placeholder="e.g. North sector survey" value={missionName} onChange={e => setMissionName(e.target.value)}/></label><label className="field-label">ASSIGN AIRCRAFT<select value={missionDrone} onChange={e => setMissionDrone(e.target.value)}>{drones.filter(d => ['idle', 'charging'].includes(d.status) && d.battery >= 25).map(d => <option key={d.id} value={d.id}>{d.name} · {Math.round(d.battery)}% battery · {d.status}</option>)}</select></label><div className="route-preview"><div className="route-preview-icon"><Icon name="pin" size={16}/></div><div><b>{waypoints.length ? `${waypoints.length} route waypoints selected` : 'No route selected yet'}</b><small>{waypoints.length >= 2 ? 'Route is ready to dispatch · click map to add more' : 'Add at least 2 points on the Austin map'}</small></div><button type="button" className="pick-route" onClick={() => { setShowMission(false); setPlanning(true); }}>{waypoints.length ? 'Edit route' : 'Pick on map'}</button></div><div className="modal-foot"><button type="button" className="cancel-button" onClick={() => setShowMission(false)}>Cancel</button><button className="primary-button" type="submit"><Icon name="play" size={14}/>Dispatch mission</button></div></form></div>}
    {toast && <div className="toast"><span>✓</span>{toast}</div>}
    {selected && <div className="detail-card"><button className="detail-close" onClick={() => setSelected(null)}><Icon name="close" size={14}/></button><div className="detail-top"><div className={`aircraft-icon ${selected.status}`}><Icon name="drone" size={16}/></div><div><b>{selected.name}</b><small>{selected.id}</small></div></div><div className="detail-status"><span className={`status-pill ${selected.status}`}><i/>{selected.status}</span><Battery value={selected.battery}/></div><div className="detail-stats"><span>Altitude<b>{selected.altitude_m} m</b></span><span>Speed<b>{selected.speed_kmh} km/h</b></span></div></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
