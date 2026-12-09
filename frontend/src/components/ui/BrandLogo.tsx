'use client';

import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Crisp vector emblem faithfully matching the My Routine circular open-notebook
 * + coral dot + bold checkmark logo, crisp at small navbar & favicon sizes
 * in both Light and Dark themes.
 */
export function BrandLogo({ className = 'h-10 w-10' }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="My Routine Logo"
    >
      {/* Clean circular badge background so it stays crisp on both Light and Dark surfaces */}
      <circle
        cx="32"
        cy="32"
        r="29"
        className="fill-white stroke-[#1c2d4a] dark:fill-slate-100 dark:stroke-indigo-300"
        strokeWidth="2.8"
      />

      {/* Open notebook outer pages */}
      <path
        d="M15 21.5C15 20.1 16.1 19 17.5 19H24.5C28.2 19 30.8 20.3 32 22.3C33.2 20.3 35.8 19 39.5 19H46.5C47.9 19 49 20.1 49 21.5V41.5C49 42.9 47.9 44 46.5 44H39C35.8 44 33.4 45 32 46.5C30.6 45 28.2 44 25 44H17.5C16.1 44 15 42.9 15 41.5V21.5Z"
        fill="#ffffff"
        stroke="#1c2d4a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Bottom book spine curve */}
      <path
        d="M17.5 44V46C17.5 46.6 18 47 18.6 47H25.5C28.4 47 30.7 47.9 32 49.2C33.3 47.9 35.6 47 38.5 47H45.4C46 47 46.5 46.6 46.5 46V44"
        stroke="#1c2d4a"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Center book crease */}
      <path d="M32 22.3V46.2" stroke="#1c2d4a" strokeWidth="2.1" strokeLinecap="round" />

      {/* Cute vermilion-coral marker dot on top-left page */}
      <circle cx="21.5" cy="24.5" r="2.6" fill="#df5338" />

      {/* Subtle schedule lines on left page */}
      <path
        d="M19.5 30.5H28.5M19.5 34.5H27.5M19.5 38.5H28.5M23 30.5V39"
        stroke="#cbd5e1"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Subtle lines on right page */}
      <path
        d="M35.5 29.5H44.5M35.5 34H44.5M35.5 38.5H44.5"
        stroke="#cbd5e1"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Crisp checkmark across the center */}
      <path
        d="M27.2 31.8L31.6 36.6L42.8 25.2"
        stroke="#ffffff"
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27.2 31.8L31.6 36.6L42.8 25.2"
        stroke="#1c2d4a"
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
