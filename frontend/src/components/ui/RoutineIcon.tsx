'use client';

import React from 'react';
import {
  BookOpen,
  Brain,
  Code,
  Coffee,
  Droplets,
  Dumbbell,
  Heart,
  Languages,
  Moon,
  Music,
  Sparkles,
  Sun,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  sparkles: Sparkles,
  'book-open': BookOpen,
  languages: Languages,
  dumbbell: Dumbbell,
  droplets: Droplets,
  moon: Moon,
  code: Code,
  brain: Brain,
  coffee: Coffee,
  heart: Heart,
  music: Music,
  sun: Sun,
};

export function RoutineIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: string;
  className?: string;
}) {
  const IconComp = ICON_MAP[name] || Sparkles;
  return <IconComp className={className} />;
}
