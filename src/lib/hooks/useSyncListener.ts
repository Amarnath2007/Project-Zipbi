import { useEffect } from 'react';

/**
 * Hook to listen for cross-tab, realtime, or local data invalidation events.
 * Automatically triggers the callback when another tab or user updates authoritative Supabase records.
 */
export const useSyncListener = (callback: () => void | Promise<void>) => {
  useEffect(() => {
    let isMounted = true;

    const handleSync = () => {
      if (isMounted) {
        try {
          callback();
        } catch (e) {
          console.error('[useSyncListener] Error in sync callback:', e);
        }
      }
    };

    window.addEventListener('zipbi:sync', handleSync);
    return () => {
      isMounted = false;
      window.removeEventListener('zipbi:sync', handleSync);
    };
  }, [callback]);
};
