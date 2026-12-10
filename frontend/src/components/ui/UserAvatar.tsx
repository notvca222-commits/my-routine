'use client';

import React from 'react';

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean | null;
  banned?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
};

const DOT_MAP = {
  xs: 'h-2 w-2',
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
  lg: 'h-3.5 w-3.5',
  xl: 'h-4 w-4',
};

function getThaiSafeInitial(name: string): string {
  const clean = (name || 'U').trim();
  if (!clean) return 'U';
  // Thai leading vowels (เ แ โ ใ ไ) look broken alone — pair with following consonant
  if (/^[เแโใไ]/.test(clean) && clean.length >= 2) {
    return clean.slice(0, 2);
  }
  return clean.slice(0, 1).toUpperCase();
}

export function UserAvatar({
  src,
  name,
  size = 'md',
  online = null,
  banned = false,
  className = '',
}: UserAvatarProps) {
  const initial = getThaiSafeInitial(name);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          className={`${SIZE_MAP[size]} rounded-full object-cover ring-2 ring-slate-200/80 dark:ring-slate-700/80`}
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} flex items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-bold text-white ring-2 ring-indigo-500/20`}
        >
          {initial}
        </div>
      )}

      {(online !== null || banned) && (
        <span
          className={`absolute bottom-0 right-0 ${DOT_MAP[size]} rounded-full ring-2 ring-white dark:ring-slate-900 ${
            banned ? 'bg-rose-500' : online ? 'bg-emerald-500' : 'bg-slate-400'
          }`}
        />
      )}
    </div>
  );
}
