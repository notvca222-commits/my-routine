'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { apiFetch } from '@/lib/api';
import { TIMEZONE_OPTIONS } from '@/lib/constants';

const TZ_STORAGE_KEY = 'my-routine-active-timezone';

interface TimezoneContextValue {
  timezone: string;
  timezoneLabel: string;
  setTimezone: (tz: string) => void;
}

const TimezoneContext = createContext<TimezoneContextValue | null>(null);

export function TimezoneProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [timezone, setTimezoneState] = useState<string>('Asia/Bangkok');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(TZ_STORAGE_KEY);
    if (saved) {
      setTimezoneState(saved);
    }
  }, []);

  const setTimezone = useCallback(
    (nextTz: string) => {
      setTimezoneState(nextTz);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(TZ_STORAGE_KEY, nextTz);
      }
      if (user) {
        apiFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ timezone: nextTz }),
        }).catch(() => undefined);
      }
    },
    [user]
  );

  const matched = TIMEZONE_OPTIONS.find((opt) => opt.value === timezone);
  const timezoneLabel = matched ? matched.label : timezone;

  return (
    <TimezoneContext.Provider value={{ timezone, timezoneLabel, setTimezone }}>
      {children}
    </TimezoneContext.Provider>
  );
}

export function useTimezone() {
  const ctx = useContext(TimezoneContext);
  if (!ctx) throw new Error('useTimezone must be used inside TimezoneProvider');
  return ctx;
}
