'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { apiFetch, ApiError } from '@/lib/api';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { ProfileResponse, UserRole } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: UserRole;
  isAdmin: boolean;
  loading: boolean;
  configured: boolean;
  isPreviewMode: boolean;
  enterPreviewMode: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PREVIEW_USER = {
  id: 'preview-admin',
  email: 'admin@myroutine.local',
  user_metadata: { displayName: 'เจ้าของเว็บ (Admin)' },
} as unknown as User;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('USER');
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) {
      if (typeof window !== 'undefined' && window.sessionStorage.getItem('my-routine-preview') === '1') {
        setIsPreviewMode(true);
        setRole('ADMIN');
      }
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      if (!nextSession) setRole('USER');
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  // Fetch user role & enforce disabled account lock from backend
  useEffect(() => {
    if (isPreviewMode) {
      setRole('ADMIN');
      return;
    }
    if (!session?.access_token) return;

    let active = true;
    apiFetch<ProfileResponse>('/api/profile')
      .then((res) => {
        if (!active) return;
        setRole(res.user.role);
      })
      .catch(async (err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          const supabase = getSupabaseClient();
          await supabase.auth.signOut();
          setSession(null);
          if (typeof window !== 'undefined') {
            window.location.href = `/login?disabled=1&msg=${encodeURIComponent(err.message)}`;
          }
        }
      });

    return () => {
      active = false;
    };
  }, [session?.access_token, isPreviewMode]);

  const enterPreviewMode = () => {
    if (configured) return;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('my-routine-preview', '1');
    }
    setIsPreviewMode(true);
    setRole('ADMIN');
  };

  const signOut = async () => {
    if (isPreviewMode) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('my-routine-preview');
      }
      setIsPreviewMode(false);
      setRole('USER');
      return;
    }
    if (!configured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setSession(null);
    setRole('USER');
  };

  return (
    <AuthContext.Provider
      value={{
        user: isPreviewMode ? PREVIEW_USER : (session?.user ?? null),
        session,
        role,
        isAdmin: role === 'ADMIN',
        loading,
        configured,
        isPreviewMode,
        enterPreviewMode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
