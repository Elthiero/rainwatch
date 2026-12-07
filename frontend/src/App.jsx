import React, { useState } from 'react';
import { useRainWatch } from './hooks/useRainWatch';
import { PrecipChart } from './components/PrecipChart';
import { AddLocationModal } from './components/AddLocationModal';

export default function App() {
  const {
    token,
    userEmail,
    health,
    demoData,
    selectedCityId,
    setSelectedCityId,
    activeSource,
    setActiveSource,
    observations,
    monthlyRollups,
    weeklyReport,
    loading,
    banner,
    setBanner,
    signIn,
    signOut,
    triggerIngest,
    createLocation,
  } = useRainWatch();

  const [emailInput, setEmailInput] = useState('admin@rainwatch.local');
  const [passwordInput, setPasswordInput] = useState('');
  const [syncingId, setSyncingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const locations = demoData?.locations || [];
  const alerts = demoData?.recent_alerts || [];
  const activeCity = locations.find((c) => c.id === selectedCityId) || locations[0] || null;

  const displayedRows = token
    ? observations
    : activeCity?.recent_observations || [];

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const ok = await signIn(emailInput.trim(), passwordInput);
    if (ok) setPasswordInput('');
  };

  const handleCardSync = async (e, cityId) => {
    e.stopPropagation();
    setSyncingId(cityId);
    setTimeout(() => setSyncingId(null), 650);
    await triggerIngest(cityId);
  };

  const isHealthy = health?.database === 'ok' && health?.redis === 'ok';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body antialiased">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          {/* Brand Logo + Title + Subtitle */}
          <div className="flex items-center gap-gutter-sm">
            <div
              className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2.5C12 2.5 6 9.5 6 14a6 6 0 0 0 12 0c0-4.5-6-11.5-6-11.5z" />
                <path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-[18px] font-semibold leading-6 tracking-[-0.1px] text-light-on-surface">
                RainWatch
              </span>
              <span className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
                Rwanda Rainfall &amp; Anomaly Telemetry
              </span>
            </div>
          </div>

          {/* Right Controls: Live Health Pill + Compact Inline Login */}
          <div className="flex flex-wrap items-center gap-gutter-md">
            <span
              role="status"
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border border-light-outline-variant ${
                isHealthy ? 'bg-status-ok-surface text-light-on-surface' : 'bg-heavy-rain-surface text-heavy-rain'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${isHealthy ? 'bg-status-ok animate-pulse' : 'bg-heavy-rain'}`}
                aria-hidden="true"
              />
              <span className="font-mono text-[12px] leading-4 tabular-nums">
                DB: {health?.database || '—'} | Redis: {health?.redis || '—'}
              </span>
            </span>

            {!token ? (
              <form onSubmit={handleLoginSubmit} className="flex flex-wrap items-center gap-gutter-xs">
                <label className="block">
                  <span className="sr-only">Email</span>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Email"
                    inputMode="email"
                    className="w-40 px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low border border-light-outline-variant font-body text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-cyan-active/30"
                  />
                </label>
                <label className="block">
                  <span className="sr-only">Password</span>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="w-32 px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low border border-light-outline-variant font-body text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-cyan-active/30"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-active transition-colors cursor-pointer"
                >
                  <span className="font-label text-[13px] font-medium">Sign In</span>
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-gutter-sm">
                <span className="font-mono text-[12px] text-light-on-surface-variant">
                  {userEmail || 'admin@rainwatch.local'}
                </span>
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-active transition-colors cursor-pointer"
                >
                  <span className="font-label text-[13px] font-medium">Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Dashboard Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-section">
        {/* Status / Notification Banner */}
        {banner && (
          <div
            className={`px-gutter-md py-gutter-sm rounded-sm border flex items-center justify-between gap-gutter-sm text-[13px] ${
              banner.type === 'error'
                ? 'bg-heavy-rain-surface border-heavy-rain/30 text-heavy-rain'
                : 'bg-sky-surface border-sky-accent/30 text-light-secondary'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="font-mono text-xs opacity-75 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Section 1: Monitored City Cards */}
        <section aria-labelledby="monitored-cities-heading" className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h1
                id="monitored-cities-heading"
                className="font-headline text-[24px] font-semibold leading-[30px] tracking-[-0.25px] text-light-on-surface"
              >
                Monitored Stations
              </h1>
              <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
                Select a Rwandan meteorological station to inspect 14-day observations and cached monthly rollups.
              </p>
            </div>
            {token && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-sm bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-active transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                <span className="font-label text-[13px] font-medium">Add Location</span>
              </button>
            )}
          </div>

          {locations.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg text-[14px] text-light-on-surface-variant">
              No stations registered yet. Sign in as admin to add Kigali, Musanze, Rubavu, or Huye.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
              {locations.map((city) => {
                const isSelected = city.id === activeCity?.id;
                const latest = city.recent_observations?.[0];
                const precip = Number(latest?.precip_mm ?? 0);
                const maxT = latest?.temp_max_c;
                const minT = latest?.temp_min_c;

                return (
                  <div
                    key={city.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCityId(city.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCityId(city.id);
                      }
                    }}
                    className={`bg-light-surface-container-lowest rounded-md p-gutter-md transition-colors cursor-pointer flex flex-col justify-between gap-gutter-md h-full ${
                      isSelected
                        ? 'border-2 border-cyan-active ring-4 ring-cyan-active/20'
                        : 'border border-light-outline-variant hover:border-light-primary'
                    }`}
                  >
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <h3 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
                          {city.name}
                        </h3>
                        <p className="font-mono text-[12px] leading-4 text-light-on-surface-variant tabular-nums">
                          {Number(city.latitude).toFixed(4)}°, {Number(city.longitude).toFixed(4)}°
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Sync 30-day telemetry data for ${city.name}`}
                        title="Sync 30-day telemetry data"
                        onClick={(e) => handleCardSync(e, city.id)}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-sm bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant hover:text-light-primary hover:bg-light-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-active transition-colors cursor-pointer shrink-0"
                      >
                        <span
                          className={`material-symbols-outlined text-[18px] ${
                            syncingId === city.id ? 'animate-spin-once' : ''
                          }`}
                          aria-hidden="true"
                        >
                          sync
                        </span>
                      </button>
                    </header>

                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-[28px] lg:text-[36px] font-bold leading-[34px] lg:leading-[42px] tracking-[-0.5px] text-sky-accent tabular-nums">
                        {precip.toFixed(1)} mm
                      </p>
                    </div>

                    <footer className="flex items-center justify-between gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                      <span className="font-mono text-[12px] leading-4 text-light-on-surface-variant tabular-nums">
                        {latest?.date || 'Pending sync'}
                      </span>
                      <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant">
                        <span className="font-mono text-[12px] leading-4 tabular-nums">
                          {maxT != null && minT != null
                            ? `${Number(maxT).toFixed(0)}° / ${Number(minT).toFixed(0)}°C`
                            : '— / — °C'}
                        </span>
                      </span>
                    </footer>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Main Telemetry Workspace (2/3 Left, 1/3 Right) */}
        <section aria-label="Main Telemetry Workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left Column (8 of 12 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
            {/* Daily Observations Card */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
                    {activeCity ? `${activeCity.name} — Daily Observations` : 'Daily Observations'}
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
                    {token
                      ? '14-day precipitation & temperature telemetry stream'
                      : '7-day public demo stream (sign in above for 14-day history & NASA POWER cross-check)'}
                  </p>
                </div>

                {/* Segmented Toggle Pill */}
                <div
                  role="group"
                  aria-label="Telemetry data source"
                  className="inline-flex items-center p-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant"
                >
                  <button
                    type="button"
                    onClick={() => setActiveSource('open_meteo')}
                    className={`px-gutter-md py-gutter-xs rounded-full transition-colors cursor-pointer ${
                      activeSource === 'open_meteo'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="font-label text-[13px] font-medium">Open-Meteo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!token) {
                        setBanner({ type: 'info', text: 'Sign in above to query NASA POWER secondary series.' });
                        return;
                      }
                      setActiveSource('nasa_power');
                    }}
                    className={`px-gutter-md py-gutter-xs rounded-full transition-colors cursor-pointer ${
                      activeSource === 'nasa_power'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="font-label text-[13px] font-medium">NASA POWER</span>
                  </button>
                </div>
              </header>

              {/* Precipitation Bar/Area Chart */}
              <div className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                    Precipitation Series (mm)
                  </span>
                  <span className="font-mono text-[12px] text-light-secondary tabular-nums">
                    Source: {activeSource === 'open_meteo' ? 'Open-Meteo' : 'NASA POWER'}
                  </span>
                </div>
                <div className="w-full overflow-hidden">
                  <PrecipChart rows={displayedRows} cityName={activeCity?.name || 'Station'} />
                </div>
              </div>

              {/* Crisp Data Table */}
              <div className="w-full overflow-x-auto rounded-sm border border-light-outline-variant bg-light-surface-container-lowest">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm">
                        <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                          Date
                        </span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                        <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                          Rainfall (mm)
                        </span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                        <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                          Max Temp (°C)
                        </span>
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm text-right">
                        <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                          Min Temp (°C)
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {displayedRows.map((r, idx) => {
                      const d = r.obs_date || r.date;
                      return (
                        <tr key={`${d}-${idx}`} className="hover:bg-light-surface-container-low transition-colors">
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-mono text-[12px] text-light-on-surface tabular-nums">{d}</span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right">
                            <span className="font-mono text-[14px] font-medium text-sky-accent tabular-nums">
                              {r.precip_mm != null ? Number(r.precip_mm).toFixed(1) : 'NULL'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right">
                            <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                              {r.temp_max_c != null ? Number(r.temp_max_c).toFixed(1) : '—'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right">
                            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                              {r.temp_min_c != null ? Number(r.temp_min_c).toFixed(1) : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {!loading && displayedRows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-gutter-md py-gutter-md text-center text-[13px] text-light-on-surface-variant">
                          No observations recorded for this source yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            {/* Monthly Rollup Card (Redis Cached) */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
                    Monthly Rollup
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
                    Aggregated precipitation &amp; rainy day counts for {activeCity?.name || 'selected station'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant">
                  <span className="material-symbols-outlined text-[14px] text-light-primary" aria-hidden="true">bolt</span>
                  <span className="font-mono text-[12px]">Redis Cached</span>
                </span>
              </header>

              {!token ? (
                <p className="text-[13px] text-light-on-surface-variant">
                  Sign in above to inspect Redis-cached monthly rollups (`3000s` TTL).
                </p>
              ) : monthlyRollups.length === 0 ? (
                <p className="text-[13px] text-light-on-surface-variant">
                  No monthly summary records available yet for this source.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                  {monthlyRollups.slice(0, 6).map((m) => (
                    <div
                      key={m.month}
                      className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <span className="font-title text-[15px] font-semibold text-light-on-surface">{m.month}</span>
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-headline text-[24px] font-semibold text-sky-accent tabular-nums">
                          {Number(m.rain_mm ?? 0).toFixed(1)} mm
                        </span>
                        <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                          {m.rainy_days} rainy days (&ge; 1 mm)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>

          {/* Right Column (4 of 12 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Anomaly Alerts Card */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
                    Anomaly Alerts
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
                    Active hydrological threshold breaches
                  </p>
                </div>
                <span className="material-symbols-outlined text-[20px] text-dry-spell" aria-hidden="true">warning</span>
              </header>

              {alerts.length === 0 ? (
                <div className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md text-[13px] text-light-on-surface-variant">
                  No heavy-rain (&ge; 50.0 mm/day) or dry-spell (&ge; 10 consecutive days &lt; 1.0 mm) threshold breaches detected.
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {alerts.map((a, idx) => {
                    const isDry = a.kind === 'dry_spell';
                    return (
                      <div
                        key={`${a.kind}-${a.date}-${idx}`}
                        className="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md flex flex-col gap-gutter-xs"
                      >
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span
                            role="status"
                            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border ${
                              isDry
                                ? 'bg-dry-spell-surface text-dry-spell border-dry-spell/20'
                                : 'bg-heavy-rain-surface text-heavy-rain border-heavy-rain/20'
                            }`}
                          >
                            <span className="font-label text-[11px] font-semibold uppercase tracking-wider">
                              {a.kind.replace('_', ' ')}
                            </span>
                          </span>
                          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                            {a.date}
                          </span>
                        </div>
                        <p className="font-body text-[13px] text-light-on-surface-variant">{a.details}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Weekly Comparative Report Card */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
                  Weekly Comparative Report
                </h2>
                <p className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                  {weeklyReport
                    ? `${weeklyReport.week_start} → ${weeklyReport.week_end}`
                    : 'Scheduled Mondays 06:00 UTC'}
                </p>
              </header>

              {!token ? (
                <p className="text-[13px] text-light-on-surface-variant">
                  Sign in above to inspect the latest Monday comparative rainfall report.
                </p>
              ) : !weeklyReport?.summary?.length ? (
                <p className="text-[13px] text-light-on-surface-variant">
                  No Monday weekly report generated yet.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-md">
                  {weeklyReport.summary.map((item) => {
                    const weekRain = Number(item.week_rain_mm ?? 0);
                    const avgRain = Number(item.historical_avg_mm ?? 0);
                    const pct = avgRain > 0 ? ((weekRain - avgRain) / avgRain) * 100 : null;
                    const barWidth = Math.min(100, Math.max(8, avgRain > 0 ? (weekRain / (avgRain * 1.3)) * 100 : 50));

                    return (
                      <div key={item.location_id} className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span className="font-title text-[15px] font-semibold text-light-on-surface">
                            {item.location_name}
                          </span>
                          <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                            <strong className="text-sky-accent">{weekRain.toFixed(1)} mm</strong>
                            {avgRain > 0 ? ` vs ${avgRain.toFixed(1)} mm avg` : ''}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-light-surface-container-low overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pct !== null && pct < -30 ? 'bg-dry-spell' : 'bg-sky-accent'}`}
                            style={{ width: `${barWidth.toFixed(0)}%` }}
                          />
                        </div>
                        {pct !== null && (
                          <div className="flex justify-between">
                            <span className="font-body text-[13px] text-light-on-surface-variant">
                              Historical baseline: {avgRain.toFixed(1)} mm
                            </span>
                            <span
                              className={`font-mono text-[12px] tabular-nums ${
                                pct < -30 ? 'text-dry-spell' : 'text-sky-accent'
                              }`}
                            >
                              {pct >= 0 ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-7xl mx-auto px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <p className="font-body text-[13px] text-light-on-surface-variant">
            {demoData?.attribution || 'Weather data by Open-Meteo.com (CC BY 4.0) and NASA POWER.'}
          </p>
          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
            UTC+2 (CAT) · RainWatch Telemetry
          </span>
        </div>
      </footer>

      {/* Add Monitoring Station Modal */}
      <AddLocationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={createLocation}
      />
    </div>
  );
}
