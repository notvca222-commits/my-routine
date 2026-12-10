'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { apiFetch, ApiError } from '@/lib/api';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { ProfileResponse, UserRole } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: UserRole;
  isAdmin: boolean;
  profileDisplayName: string;
  profileAvatarUrl: string | null;
  updateProfileCache: (patch: { displayName?: string; avatarUrl?: string | null }) => void;
  refreshProfile: () => Promise<void>;
  loading: boolean;
  configured: boolean;
  isPreviewMode: boolean;
  enterPreviewMode: (targetRole?: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PREVIEW_ADMIN_USER = {
  id: 'preview-admin',
  email: 'notvca222@gmail.com',
  user_metadata: { displayName: 'ศิริชัย (Admin)' },
} as unknown as User;

const PREVIEW_MEMBER_USER = {
  id: 'preview-member',
  email: 'notvca222+member@gmail.com',
  user_metadata: { displayName: 'ศิริชัย' },
} as unknown as User;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('USER');
  const [profileDisplayName, setProfileDisplayName] = useState<string>('ผู้ใช้งาน');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) {
      if (
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem('my-routine-preview') === '1'
      ) {
        const savedRole: UserRole =
          window.sessionStorage.getItem('my-routine-preview-role') === 'ADMIN' ? 'ADMIN' : 'USER';
        setIsPreviewMode(true);
        setRole(savedRole);
        setProfileDisplayName(savedRole === 'ADMIN' ? 'ศิริชัย (Admin)' : 'ศิริชัย');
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
      if (!nextSession) {
        setRole('USER');
        setProfileAvatarUrl(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  const refreshProfile = useCallback(async () => {
    if (!isPreviewMode && !session?.access_token) return;
    try {
      const res = await apiFetch<ProfileResponse>('/api/profile');
      setRole(res.user.role);
      setProfileDisplayName(res.user.displayName);
      setProfileAvatarUrl(res.user.avatarUrl ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && !isPreviewMode) {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut();
        setSession(null);
        if (typeof window !== 'undefined') {
          window.location.href = `/login?disabled=1&msg=${encodeURIComponent(err.message)}`;
        }
      }
    }
  }, [isPreviewMode, session?.access_token]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const updateProfileCache = useCallback(
    (patch: { displayName?: string; avatarUrl?: string | null }) => {
      if (patch.displayName !== undefined) setProfileDisplayName(patch.displayName);
      if (patch.avatarUrl !== undefined) setProfileAvatarUrl(patch.avatarUrl);
    },
    []
  );

  const enterPreviewMode = (targetRole: UserRole = 'USER') => {
    if (configured) return;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('my-routine-preview', '1');
      window.sessionStorage.setItem('my-routine-preview-role', targetRole);
    }
    setIsPreviewMode(true);
    setRole(targetRole);
    setProfileDisplayName(targetRole === 'ADMIN' ? 'ศิริชัย (Admin)' : 'ศิริชัย');
  };

  const signOut = async () => {
    if (isPreviewMode) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('my-routine-preview');
        window.sessionStorage.removeItem('my-routine-preview-role');
      }
      setIsPreviewMode(false);
      setRole('USER');
      setProfileAvatarUrl(null);
      return;
    }
    if (!configured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setSession(null);
    setRole('USER');
    setProfileAvatarUrl(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user: isPreviewMode
          ? role === 'ADMIN'
            ? PREVIEW_ADMIN_USER
            : PREVIEW_MEMBER_USER
          : (session?.user ?? null),
        session,
        role,
        isAdmin: role === 'ADMIN',
        profileDisplayName,
        profileAvatarUrl,
        updateProfileCache,
        refreshProfile,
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
