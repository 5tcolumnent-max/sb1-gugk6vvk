import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * ThreatAlertBanner — global warning for active critical/high threats.
 *
 * Queries threat_intel_feeds for rows where active = true and severity
 * is 'critical' or 'high', and counts each severity separately. The banner
 * is default-on (there is no preferences table in this repo): it renders
 * whenever the count is greater than zero, and renders nothing when the
 * count is zero or a query errors.
 */
export default function ThreatAlertBanner() {
  const [criticalCount, setCriticalCount] = useState(0);
  const [highCount, setHighCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchCounts = async () => {
      try {
        const { data, error } = await supabase
          .from('threat_intel_feeds')
          .select('severity')
          .eq('active', true)
          .in('severity', ['critical', 'high']);
        if (cancelled || error || !data) return;
        setCriticalCount(data.filter((row) => row.severity === 'critical').length);
        setHighCount(data.filter((row) => row.severity === 'high').length);
      } catch {
        // Fail silently: render nothing on query errors.
      }
    };

    fetchCounts();
    const intervalId = window.setInterval(fetchCounts, 60000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') fetchCounts();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  if (criticalCount + highCount === 0) return null;

  const isCritical = criticalCount > 0;

  return (
    <div
      role="alert"
      className={
        isCritical
          ? 'w-full bg-red-950/90 border-b border-red-700/60 px-4 py-2 text-center text-sm font-bold tracking-wide text-red-200'
          : 'w-full bg-amber-950/90 border-b border-amber-700/60 px-4 py-2 text-center text-sm font-bold tracking-wide text-amber-200'
      }
    >
      <span aria-hidden="true">⚠ </span>
      <span>
        {criticalCount} CRITICAL / {highCount} HIGH THREATS IN REGISTRY — open Research → Threat Intel
      </span>
    </div>
  );
}
