'use client';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import NotFound from '@/app/not-found';
import { useApp } from '@/lib/store';

/** Every page under a recipe can rely on the recipe being there. */
export default function RecipeLayout({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { recipes } = useApp();
  return recipes.some((r) => r.id === decodeURIComponent(id)) ? children : <NotFound />;
}
