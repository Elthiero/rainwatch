import React, { useState } from 'react';

const PRESETS = [
  { name: 'Nyagatare', lat: -1.2981, lon: 30.3219 },
  { name: 'Muhanga', lat: -2.0789, lon: 29.7567 },
  { name: 'Rusizi', lat: -2.4846, lon: 28.9075 },
  { name: 'Gicumbi', lat: -1.5764, lon: 30.0675 },
];

export function AddLocationModal({ open, onClose, onSubmit }) {
  const [name, setName] = useState('Nyagatare');
  const [latitude, setLatitude] = useState('-1.2981');
  const [longitude, setLongitude] = useState('30.3219');
  const [backfill, setBackfill] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const applyPreset = (p) => {
    setName(p.name);
    setLatitude(String(p.lat));
    setLongitude(String(p.lon));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onSubmit({ name: name.trim(), latitude, longitude, backfill });
    setSubmitting(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-scrim/40 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-location-title"
    >
      <div className="w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
        <header className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="add-location-title" className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface">
              Add Monitoring Station
            </h2>
            <p className="font-body text-[13px] leading-[18px] text-light-on-surface-variant">
              Register a new Rwandan meteorological coordinate for Open-Meteo &amp; NASA POWER telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-active cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
            Quick Rwandan Station Presets
          </span>
          <div className="flex flex-wrap gap-gutter-xs">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p)}
                className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary hover:bg-light-surface-variant transition-colors cursor-pointer"
              >
                <span className="font-label text-[13px] font-medium text-light-on-surface">{p.name}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[13px] font-medium text-light-on-surface">City / Station Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Nyagatare"
              className="px-gutter-sm py-gutter-sm rounded-sm bg-light-surface-container-low border border-light-outline-variant font-body text-[14px] text-light-on-surface focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-cyan-active/30"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[13px] font-medium text-light-on-surface">Latitude (°N/S)</span>
              <input
                type="number"
                step="0.0001"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="px-gutter-sm py-gutter-sm rounded-sm bg-light-surface-container-low border border-light-outline-variant font-mono text-[14px] font-medium text-light-on-surface tabular-nums focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-cyan-active/30"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[13px] font-medium text-light-on-surface">Longitude (°E/W)</span>
              <input
                type="number"
                step="0.0001"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="px-gutter-sm py-gutter-sm rounded-sm bg-light-surface-container-low border border-light-outline-variant font-mono text-[14px] font-medium text-light-on-surface tabular-nums focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-cyan-active/30"
              />
            </label>
          </div>

          <label className="flex items-center gap-gutter-sm p-gutter-sm rounded-sm bg-light-surface-container-low border border-light-outline-variant cursor-pointer">
            <input
              type="checkbox"
              checked={backfill}
              onChange={(e) => setBackfill(e.target.checked)}
              className="rounded-xs border-light-outline-variant text-light-primary focus:ring-cyan-active"
            />
            <span className="flex flex-col gap-gutter-xs">
              <span className="font-title text-[15px] font-semibold text-light-on-surface">
                Trigger 30-day historical backfill
              </span>
              <span className="font-body text-[13px] text-light-on-surface-variant">
                Fetches Open-Meteo &amp; NASA POWER daily records and warms Redis monthly rollup cache.
              </span>
            </span>
          </label>

          <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="font-label text-[13px] font-medium">Cancel</span>
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_location_alt</span>
              <span className="font-label text-[13px] font-medium">
                {submitting ? 'Adding...' : 'Add Station'}
              </span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
