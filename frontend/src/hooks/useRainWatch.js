import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export function useRainWatch() {
  const [token, setToken] = useState(() => localStorage.getItem('rw_token') || '');
  const [refreshToken, setRefreshToken] = useState(() => localStorage.getItem('rw_refresh') || '');
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem('rw_email') || '');

  const [health, setHealth] = useState({ database: 'checking', redis: 'checking' });
  const [demoData, setDemoData] = useState({
    locations: [],
    recent_alerts: [],
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0) and NASA POWER.',
  });

  const [selectedCityId, setSelectedCityId] = useState(null);
  const [activeSource, setActiveSource] = useState('open_meteo');
  const [observations, setObservations] = useState([]);
  const [monthlyRollups, setMonthlyRollups] = useState([]);
  const [weeklyReport, setWeeklyReport] = useState(null);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null); // { type: 'info' | 'error', text: string }

  const fetchPublicTelemetry = useCallback(async () => {
    try {
      const [readyRes, demoRes] = await Promise.all([
        fetch(`${API_BASE}/ready`),
        fetch(`${API_BASE}/api/v1/demo`),
      ]);

      if (readyRes.ok) {
        setHealth(await readyRes.json());
      } else {
        setHealth({ database: 'down', redis: 'down' });
      }

      if (demoRes.ok) {
        const data = await demoRes.json();
        setDemoData(data);
        setSelectedCityId((prev) => prev ?? data.locations?.[0]?.id ?? null);
      }
    } catch {
      setHealth({ database: 'offline', redis: 'offline' });
      setBanner({ type: 'error', text: `Unable to reach RainWatch API at ${API_BASE}` });
    }
  }, []);

  const signOut = useCallback(async () => {
    if (refreshToken) {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      }).catch(() => {});
    }
    localStorage.removeItem('rw_token');
    localStorage.removeItem('rw_refresh');
    localStorage.removeItem('rw_email');
    setToken('');
    setRefreshToken('');
    setUserEmail('');
    setObservations([]);
    setMonthlyRollups([]);
    setWeeklyReport(null);
  }, [refreshToken]);

  const fetchAuthenticatedTelemetry = useCallback(
    async (cityId, source, authToken) => {
      if (!authToken || !cityId) return;
      setLoading(true);
      const headers = { Authorization: `Bearer ${authToken}` };

      try {
        const [obsRes, sumRes, repRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/locations/${cityId}/observations?source=${source}&limit=14`, { headers }),
          fetch(`${API_BASE}/api/v1/locations/${cityId}/summary/monthly?source=${source}`, { headers }),
          fetch(`${API_BASE}/api/v1/reports/latest`, { headers }),
        ]);

        if (obsRes.status === 401) {
          await signOut();
          setBanner({ type: 'error', text: 'Session expired. Please sign in again.' });
          return;
        }

        if (obsRes.ok) setObservations(await obsRes.json());
        if (sumRes.ok) setMonthlyRollups(await sumRes.json());
        if (repRes.ok) setWeeklyReport(await repRes.json());
        else setWeeklyReport(null);
      } finally {
        setLoading(false);
      }
    },
    [signOut]
  );

  useEffect(() => {
    fetchPublicTelemetry();
  }, [fetchPublicTelemetry]);

  useEffect(() => {
    if (token && selectedCityId) {
      fetchAuthenticatedTelemetry(selectedCityId, activeSource, token);
    }
  }, [token, selectedCityId, activeSource, fetchAuthenticatedTelemetry]);

  const signIn = async (email, password) => {
    setBanner(null);
    const body = new URLSearchParams({ username: email, password });
    const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data?.error?.message || 'Invalid credentials or rate limit reached.' });
      return false;
    }

    localStorage.setItem('rw_token', data.access_token);
    localStorage.setItem('rw_refresh', data.refresh_token);
    localStorage.setItem('rw_email', email);
    setToken(data.access_token);
    setRefreshToken(data.refresh_token);
    setUserEmail(email);
    setBanner({ type: 'info', text: `Authenticated as ${email}` });
    return true;
  };

  const triggerIngest = async (cityId) => {
    if (!token) {
      setBanner({ type: 'error', text: 'Sign in as admin to trigger 30-day station sync.' });
      return;
    }
    setBanner({ type: 'info', text: 'Queuing 30-day Open-Meteo & NASA POWER ingestion job...' });
    const res = await fetch(`${API_BASE}/api/v1/locations/${cityId}/ingest?days_back=30`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      setBanner({ type: 'info', text: `Queued ARQ job ${data.job_id}. Refreshing telemetry in 4s...` });
      setTimeout(() => {
        fetchPublicTelemetry();
        fetchAuthenticatedTelemetry(cityId, activeSource, token);
      }, 4000);
    } else {
      setBanner({ type: 'error', text: data?.error?.message || 'Admin role required to trigger ingestion.' });
    }
  };

  const createLocation = async ({ name, latitude, longitude, backfill }) => {
    if (!token) {
      setBanner({ type: 'error', text: 'Sign in as admin to register a monitoring station.' });
      return false;
    }
    const res = await fetch(`${API_BASE}/api/v1/locations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', text: data?.error?.message || 'Failed to register station.' });
      return false;
    }

    await fetchPublicTelemetry();
    setSelectedCityId(data.id);

    if (backfill) {
      await triggerIngest(data.id);
    } else {
      setBanner({ type: 'info', text: `Registered station ${data.name}.` });
    }
    return true;
  };

  return {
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
  };
}
