import type { Split } from '@/core/tracker';

// "Push → Pull → Legs", under a Split's name.
export function describeCategoryOrder({ entries }: Split): string {
  if (entries.length === 0) return 'No categories yet';
  return entries.map(({ category }) => category.name).join(' → ');
}
