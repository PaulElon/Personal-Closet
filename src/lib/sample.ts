import { createItem, deleteItems, deleteOutfit, listItems, listOutfits, saveOutfit } from './repo';
import { slotOfCategory } from './taxonomy';
import type { Item, Person, Season } from './types';

// Optional sample closet so the app can be explored before photographing anything.
// Sample items are drawn garments (no photos) and are flagged so they can be removed in one tap.

type Spec = [category: string, name: string, color: string, seasons?: Season[]];

const FOR_FIRST: Spec[] = [
  ['t-shirt', 'White tee', '#f5f5f2'],
  ['button-up', 'Light blue oxford', '#a9c4e4'],
  ['polo', 'Navy polo', '#1f2a44', ['spring', 'summer']],
  ['hoodie', 'Charcoal hoodie', '#3a3d44', ['fall', 'winter']],
  ['sweater', 'Oatmeal sweater', '#d8c7a6', ['fall', 'winter']],
  ['jacket', 'Olive field jacket', '#5f6336', ['spring', 'fall']],
  ['coat', 'Camel overcoat', '#b5824f', ['winter']],
  ['jeans', 'Dark denim', '#2d3e5c'],
  ['chinos', 'Khaki chinos', '#b5a77c'],
  ['shorts', 'Grey shorts', '#8a8d93', ['summer']],
  ['sneakers', 'White sneakers', '#f0f0ec'],
  ['boots', 'Brown boots', '#6b4429', ['fall', 'winter']],
  ['socks', 'Grey socks', '#9a9ca2'],
  ['belt', 'Brown leather belt', '#5a3a22'],
  ['cap', 'Navy cap', '#1f2a44'],
  ['sunglasses', 'Black sunglasses', '#1a1a1a', ['spring', 'summer']],
  ['watch', 'Steel watch', '#b8bcc2'],
  ['tie', 'Burgundy tie', '#6d1f2e']
];

const FOR_SECOND: Spec[] = [
  ['blouse', 'Ivory blouse', '#f1ead8'],
  ['t-shirt', 'Black tee', '#151515'],
  ['tank', 'Sage tank', '#9aab8a', ['summer']],
  ['cardigan', 'Blush cardigan', '#e8c3c0', ['spring', 'fall']],
  ['blazer', 'Black blazer', '#1c1c1e'],
  ['coat', 'Grey wool coat', '#8b8e94', ['winter']],
  ['dress', 'Navy wrap dress', '#22305a'],
  ['dress', 'Floral sundress', '#f0a5bd', ['summer']],
  ['jeans', 'Light wash jeans', '#8fb0cf'],
  ['skirt', 'Camel midi skirt', '#b5824f'],
  ['leggings', 'Black leggings', '#121212'],
  ['heels', 'Nude heels', '#d9b99b'],
  ['sneakers', 'White sneakers', '#f2f2ee'],
  ['flats', 'Black flats', '#181818'],
  ['handbag', 'Tan tote', '#c19a6b'],
  ['scarf', 'Plaid scarf', '#a3471f', ['fall', 'winter']],
  ['earrings', 'Gold hoops', '#c8a14a'],
  ['sunglasses', 'Tortoise sunglasses', '#7a4e2d', ['spring', 'summer']]
];

export async function hasSampleItems(): Promise<boolean> {
  return (await listItems()).some((i) => i.isSample);
}

export async function loadSampleCloset(people: Person[]): Promise<number> {
  const [first, second] = people;
  if (!first) return 0;
  const made: Item[] = [];
  const add = async (owner: string, specs: Spec[]) => {
    for (const [category, name, color, seasons] of specs) {
      made.push(await createItem({ ownerId: owner, name, category, colors: [color], seasons: seasons ?? [], isSample: true }));
    }
  };
  await add(first.id, FOR_FIRST);
  if (second) await add(second.id, FOR_SECOND);

  const pick = (owner: string, names: string[]) =>
    made
      .filter((i) => i.ownerId === owner && names.includes(i.name))
      .map((i) => ({ slot: slotOfCategory(i.category), itemId: i.id }));
  await saveOutfit({ personId: first.id, name: 'Weekend errands', favorite: true, pieces: pick(first.id, ['White tee', 'Dark denim', 'White sneakers', 'Navy cap', 'Olive field jacket']) });
  await saveOutfit({ personId: first.id, name: 'Clinic day', pieces: pick(first.id, ['Light blue oxford', 'Khaki chinos', 'Brown boots', 'Brown leather belt', 'Steel watch']) });
  if (second) {
    await saveOutfit({ personId: second.id, name: 'Dinner out', favorite: true, pieces: pick(second.id, ['Navy wrap dress', 'Nude heels', 'Gold hoops', 'Tan tote']) });
    await saveOutfit({ personId: second.id, name: 'Coffee run', pieces: pick(second.id, ['Black tee', 'Light wash jeans', 'White sneakers', 'Tortoise sunglasses']) });
  }
  return made.length;
}

export async function removeSampleCloset(): Promise<number> {
  const samples = (await listItems()).filter((i) => i.isSample);
  const ids = new Set(samples.map((i) => i.id));
  // Outfits made only of sample items go too; mixed outfits just lose the sample pieces.
  const sampleOnly = (await listOutfits()).filter((o) => o.pieces.length > 0 && o.pieces.every((p) => ids.has(p.itemId)));
  for (const o of sampleOnly) await deleteOutfit(o.id);
  await deleteItems([...ids]);
  return samples.length;
}
