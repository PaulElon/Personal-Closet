import { categoryOf } from './taxonomy';
import { nearestColorName } from './colors';

/** "Navy hoodie", "White sneakers". Falls back to just the category when no color is known. */
export function suggestItemName(category: string, colors: string[]): string {
  const label = categoryOf(category).label.split(' & ')[0] ?? 'Item';
  const first = colors[0];
  if (!first) return label;
  const color = nearestColorName(first);
  return `${color} ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/** Outfit names that read naturally in a list: "Navy hoodie + jeans". */
export function suggestOutfitName(itemNames: string[]): string {
  const names = itemNames.filter(Boolean);
  if (names.length === 0) return 'New outfit';
  if (names.length === 1) return names[0] as string;
  const [a, b] = names;
  const rest = names.length - 2;
  return rest > 0 ? `${a} + ${b} + ${rest} more` : `${a} + ${b}`;
}
