'use client';
import { useParams } from 'next/navigation';
import { canPlay } from './recipe';
import { useApp } from './store';
import type { Source } from './types';

export function useRecipe() {
  const { id } = useParams<{ id: string }>();
  const { recipes, mom } = useApp();
  const recipe = recipes.find((r) => r.id === decodeURIComponent(id))!;
  return { recipe, name: mom?.name ?? 'Mummy', path: `/recipes/${recipe.id}`, plays: (s?: Source) => canPlay(mom, s) };
}
