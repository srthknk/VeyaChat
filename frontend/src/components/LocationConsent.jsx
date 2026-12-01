import { useCallback, useEffect, useState } from 'react';
import { userService } from '../services/index.js';

const getConsentKey = (userId) => `veyaLocationSharingEnabled:${userId}`;

const getCurrentPosition = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('Location services are not available in this browser.'));
    return;
  }

  navigator.geolocation.getCurrentPosition(resolve, reject, {
    enableHighAccuracy: true,
    maximumAge: 15 * 60 * 1000,
    timeout: 15000,
  });
});

const getGeolocationPermission = async () => {
  if (!navigator.permissions?.query) return null;
  try {
    return await navigator.permissions.query({ name: 'geolocation' });
  } catch (error) {
    console.warn('Browser location permission state is unavailable:', error);
    return null;
  }
};

const hasStoredConsent = (consentKey) => {
  try {
    return localStorage.getItem(consentKey) === 'true';
  } catch (error) {
    console.error('Unable to read location consent:', error);
    return false;
  }
};

const storeConsent = (consentKey) => {
  try {
    localStorage.setItem(consentKey, 'true');
  } catch (error) {
    console.error('Unable to save location consent:', error);
  }
};

export default function LocationConsent({ user, children }) {
  const [readyUserId, setReadyUserId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [permissionState, setPermissionState] = useState('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const consentKey = user?._id ? getConsentKey(user._id) : null;
  const ready = !user || readyUserId === user._id || permissionState === 'checking';

  const refreshLocation = useCallback(async () => {
    const { coords } = await getCurrentPosition();
    await userService.updateLocation({
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
    });
  }, []);

  const handleBackgroundFailure = useCallback((error) => {
    console.error('Background location refresh failed:', error);
    if (error.code === 1 || error.code === 2) {
      setPermissionState(error.code === 1 ? 'denied' : 'unavailable');
      setErrorMessage(error.code === 1
        ? 'Location access is blocked. Allow it in your browser settings, then try again.'
        : 'Turn on location services for your device, then try again.');
      setReadyUserId(null);
    }
  }, []);

  useEffect(() => {
    if (!user || !consentKey) {
      setReadyUserId(null);
      setPermissionState('checking');
      return undefined;
    }

    let active = true;
    setReadyUserId(null);
    setPermissionState('checking');
    setErrorMessage('');

    const initializeLocation = async () => {
      const consented = hasStoredConsent(consentKey);
      const permission = await getGeolocationPermission();
      if (!active) return;

      if (permission?.state === 'denied') {
        setPermissionState('denied');
        return;
      }

      if (permission?.state === 'prompt' || !consented) {
        setPermissionState('prompt');
        return;
      }

      setPermissionState('granted');
      setReadyUserId(user._id);
      refreshLocation().catch(handleBackgroundFailure);
    };

    initializeLocation().catch((error) => {
      console.error('Unable to check location access:', error);
      if (active) {
        setPermissionState('prompt');
        setErrorMessage('Veya could not check location access. Please allow location to continue.');
      }
    });

    return () => {
      active = false;
    };
  }, [user?._id, consentKey, refreshLocation, handleBackgroundFailure]);

  useEffect(() => {
    if (!user || readyUserId !== user._id) return undefined;

    const interval = window.setInterval(() => {
      refreshLocation().catch(handleBackgroundFailure);
    }, 60 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, [user?._id, readyUserId, refreshLocation, handleBackgroundFailure]);

  const enableLocation = async () => {
    setBusy(true);
    setErrorMessage('');

    try {
      await refreshLocation();
      storeConsent(consentKey);
      setPermissionState('granted');
      setReadyUserId(user._id);
    } catch (error) {
      console.error('Required location access failed:', error);
      setPermissionState(error.code === 1 ? 'denied' : error.code === 2 ? 'unavailable' : 'prompt');
      setErrorMessage(error.code === 1
        ? 'Location is blocked in your browser settings. Allow location for Veya, then try again.'
        : error.code === 2
          ? 'Location services are off on this device. Turn them on, then try again.'
          : 'Veya could not access or save your location. Check your connection and location settings, then try again.');
    } finally {
      setBusy(false);
    }
  };

  if (ready) return children;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="location-consent-title" className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl">
        <h2 id="location-consent-title" className="text-xl font-bold text-textPrimary">Location access is required</h2>
        <p className="mt-3 text-sm leading-6 text-textSecondary">
          Veya requires location access to use core features, including chat. Without it, you cannot continue into the app.
        </p>
        <p className="mt-3 text-sm leading-6 text-textSecondary">
          If you continue, Veya will save your precise location and update it about once an hour while the app is active. It is shared with the authorized Veya administrator.
        </p>
        {permissionState === 'denied' && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Location is blocked in your browser settings. Allow location for Veya in the site or app permissions, then try again.
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            {errorMessage}
          </p>
        )}
        {!navigator.geolocation && (
          <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            This browser does not support location access. Use a browser or device that supports location services to continue.
          </p>
        )}
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={enableLocation} disabled={busy || !navigator.geolocation} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? 'Enabling location...' : permissionState === 'denied' || permissionState === 'unavailable' ? 'Try again' : 'Enable location and continue'}
          </button>
        </div>
      </section>
    </div>
  );
}
