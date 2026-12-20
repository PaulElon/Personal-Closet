import type { Occasion, Season, SlotId } from './types';

export type SilhouetteKey =
  | 'hat'
  | 'cap'
  | 'beanie'
  | 'glasses'
  | 'sunglasses'
  | 'tie'
  | 'bowtie'
  | 'scarf'
  | 'tshirt'
  | 'shirt'
  | 'tank'
  | 'polo'
  | 'sweater'
  | 'hoodie'
  | 'vest'
  | 'jacket'
  | 'coat'
  | 'blazer'
  | 'dress'
  | 'jumpsuit'
  | 'pants'
  | 'shorts'
  | 'skirt'
  | 'socks'
  | 'sneaker'
  | 'boot'
  | 'dressshoe'
  | 'heel'
  | 'sandal'
  | 'belt'
  | 'bag'
  | 'backpack'
  | 'watch'
  | 'ring'
  | 'necklace'
  | 'earrings'
  | 'bracelet'
  | 'gloves'
  | 'underwear'
  | 'pajamas'
  | 'swim'
  | 'generic';

export interface SlotDef {
  id: SlotId;
  label: string;
  /** Plural noun used for rails and filters. */
  rail: string;
  /** More than one item may be worn in this slot at once (e.g. jewelry). */
  multi: boolean;
  /** Shown as its own rail in the outfit builder. */
  inBuilder: boolean;
}

/** Order = dressing order, top of body to bottom, then accessories. */
export const SLOTS: readonly SlotDef[] = [
  { id: 'headwear', label: 'Headwear', rail: 'Hats', multi: false, inBuilder: true },
  { id: 'eyewear', label: 'Eyewear', rail: 'Glasses', multi: false, inBuilder: true },
  { id: 'neckwear', label: 'Neckwear', rail: 'Ties & scarves', multi: true, inBuilder: true },
  { id: 'top', label: 'Top', rail: 'Tops', multi: false, inBuilder: true },
  { id: 'midlayer', label: 'Layer', rail: 'Sweaters & hoodies', multi: false, inBuilder: true },
  { id: 'outerwear', label: 'Outerwear', rail: 'Jackets & coats', multi: false, inBuilder: true },
  { id: 'onepiece', label: 'One-piece', rail: 'Dresses & jumpsuits', multi: false, inBuilder: true },
  { id: 'bottom', label: 'Bottom', rail: 'Pants, shorts & skirts', multi: false, inBuilder: true },
  { id: 'legwear', label: 'Legwear', rail: 'Socks & tights', multi: false, inBuilder: true },
  { id: 'footwear', label: 'Footwear', rail: 'Shoes', multi: false, inBuilder: true },
  { id: 'belt', label: 'Belt', rail: 'Belts', multi: false, inBuilder: true },
  { id: 'bag', label: 'Bag', rail: 'Bags', multi: false, inBuilder: true },
  { id: 'jewelry', label: 'Jewelry & watches', rail: 'Jewelry & watches', multi: true, inBuilder: true },
  { id: 'handwear', label: 'Gloves', rail: 'Gloves', multi: false, inBuilder: true },
  { id: 'extras', label: 'Extras', rail: 'Extras', multi: true, inBuilder: true }
] as const;

export const SLOT_BY_ID: Record<SlotId, SlotDef> = Object.fromEntries(SLOTS.map((s) => [s.id, s])) as Record<
  SlotId,
  SlotDef
>;

export interface CategoryDef {
  id: string;
  label: string;
  slot: SlotId;
  silhouette: SilhouetteKey;
  /** Extra words that help search ("tee" finds T-shirt). */
  keywords?: string[];
}

export const CATEGORIES: readonly CategoryDef[] = [
  // Headwear
  { id: 'hat', label: 'Hat', slot: 'headwear', silhouette: 'hat', keywords: ['fedora', 'sun hat', 'bucket'] },
  { id: 'cap', label: 'Cap', slot: 'headwear', silhouette: 'cap', keywords: ['baseball', 'snapback'] },
  { id: 'beanie', label: 'Beanie', slot: 'headwear', silhouette: 'beanie', keywords: ['toque', 'winter hat'] },
  { id: 'headband', label: 'Headband & hair accessory', slot: 'headwear', silhouette: 'generic', keywords: ['clip', 'scrunchie'] },
  // Eyewear
  { id: 'glasses', label: 'Glasses', slot: 'eyewear', silhouette: 'glasses', keywords: ['eyeglasses', 'frames', 'spectacles'] },
  { id: 'sunglasses', label: 'Sunglasses', slot: 'eyewear', silhouette: 'sunglasses', keywords: ['shades'] },
  // Neckwear
  { id: 'tie', label: 'Tie', slot: 'neckwear', silhouette: 'tie', keywords: ['necktie'] },
  { id: 'bow-tie', label: 'Bow tie', slot: 'neckwear', silhouette: 'bowtie' },
  { id: 'scarf', label: 'Scarf', slot: 'neckwear', silhouette: 'scarf', keywords: ['shawl', 'pashmina', 'bandana'] },
  // Tops
  { id: 't-shirt', label: 'T-shirt', slot: 'top', silhouette: 'tshirt', keywords: ['tee', 'shirt'] },
  { id: 'long-sleeve', label: 'Long-sleeve tee', slot: 'top', silhouette: 'shirt', keywords: ['henley', 'shirt'] },
  { id: 'polo', label: 'Polo', slot: 'top', silhouette: 'polo', keywords: ['shirt'] },
  { id: 'button-up', label: 'Button-up shirt', slot: 'top', silhouette: 'shirt', keywords: ['oxford', 'flannel', 'shirt'] },
  { id: 'dress-shirt', label: 'Dress shirt', slot: 'top', silhouette: 'shirt', keywords: ['formal shirt', 'shirt'] },
  { id: 'blouse', label: 'Blouse', slot: 'top', silhouette: 'shirt', keywords: ['shirt'] },
  { id: 'tank', label: 'Tank top', slot: 'top', silhouette: 'tank', keywords: ['camisole', 'cami', 'sleeveless'] },
  { id: 'crop-top', label: 'Crop top', slot: 'top', silhouette: 'tank' },
  { id: 'bodysuit', label: 'Bodysuit', slot: 'top', silhouette: 'tank' },
  { id: 'undershirt', label: 'Undershirt', slot: 'top', silhouette: 'tshirt' },
  // Mid layers
  { id: 'sweater', label: 'Sweater', slot: 'midlayer', silhouette: 'sweater', keywords: ['jumper', 'pullover', 'knit'] },
  { id: 'hoodie', label: 'Hoodie', slot: 'midlayer', silhouette: 'hoodie', keywords: ['hooded sweatshirt'] },
  { id: 'sweatshirt', label: 'Sweatshirt', slot: 'midlayer', silhouette: 'sweater', keywords: ['crewneck'] },
  { id: 'cardigan', label: 'Cardigan', slot: 'midlayer', silhouette: 'sweater' },
  { id: 'quarter-zip', label: 'Quarter-zip', slot: 'midlayer', silhouette: 'sweater', keywords: ['half zip', 'pullover'] },
  { id: 'fleece', label: 'Fleece', slot: 'midlayer', silhouette: 'sweater' },
  { id: 'vest', label: 'Vest', slot: 'midlayer', silhouette: 'vest', keywords: ['waistcoat', 'gilet', 'puffer vest'] },
  // Outerwear
  { id: 'jacket', label: 'Jacket', slot: 'outerwear', silhouette: 'jacket', keywords: ['bomber', 'windbreaker', 'denim jacket', 'leather jacket'] },
  { id: 'coat', label: 'Coat', slot: 'outerwear', silhouette: 'coat', keywords: ['overcoat', 'trench', 'parka', 'peacoat'] },
  { id: 'puffer', label: 'Puffer', slot: 'outerwear', silhouette: 'coat', keywords: ['down jacket'] },
  { id: 'raincoat', label: 'Raincoat', slot: 'outerwear', silhouette: 'coat', keywords: ['rain jacket', 'shell'] },
  { id: 'blazer', label: 'Blazer & suit jacket', slot: 'outerwear', silhouette: 'blazer', keywords: ['sport coat', 'suit'] },
  // One-pieces
  { id: 'dress', label: 'Dress', slot: 'onepiece', silhouette: 'dress', keywords: ['gown', 'sundress'] },
  { id: 'jumpsuit', label: 'Jumpsuit & romper', slot: 'onepiece', silhouette: 'jumpsuit', keywords: ['romper', 'overalls'] },
  // Bottoms
  { id: 'jeans', label: 'Jeans', slot: 'bottom', silhouette: 'pants', keywords: ['denim', 'pants'] },
  { id: 'pants', label: 'Pants', slot: 'bottom', silhouette: 'pants', keywords: ['trousers', 'slacks'] },
  { id: 'chinos', label: 'Chinos', slot: 'bottom', silhouette: 'pants', keywords: ['khakis', 'pants'] },
  { id: 'dress-pants', label: 'Dress pants', slot: 'bottom', silhouette: 'pants', keywords: ['suit pants', 'trousers'] },
  { id: 'joggers', label: 'Joggers & sweatpants', slot: 'bottom', silhouette: 'pants', keywords: ['track pants', 'sweats'] },
  { id: 'leggings', label: 'Leggings', slot: 'bottom', silhouette: 'pants', keywords: ['yoga pants'] },
  { id: 'shorts', label: 'Shorts', slot: 'bottom', silhouette: 'shorts' },
  { id: 'skirt', label: 'Skirt', slot: 'bottom', silhouette: 'skirt' },
  // Legwear
  { id: 'socks', label: 'Socks', slot: 'legwear', silhouette: 'socks' },
  { id: 'tights', label: 'Tights & hosiery', slot: 'legwear', silhouette: 'socks', keywords: ['stockings', 'pantyhose'] },
  // Footwear
  { id: 'sneakers', label: 'Sneakers', slot: 'footwear', silhouette: 'sneaker', keywords: ['trainers', 'running shoes', 'shoes'] },
  { id: 'boots', label: 'Boots', slot: 'footwear', silhouette: 'boot', keywords: ['chelsea', 'shoes'] },
  { id: 'dress-shoes', label: 'Dress shoes', slot: 'footwear', silhouette: 'dressshoe', keywords: ['oxfords', 'derby', 'shoes'] },
  { id: 'loafers', label: 'Loafers', slot: 'footwear', silhouette: 'dressshoe', keywords: ['shoes'] },
  { id: 'heels', label: 'Heels', slot: 'footwear', silhouette: 'heel', keywords: ['pumps', 'shoes'] },
  { id: 'flats', label: 'Flats', slot: 'footwear', silhouette: 'dressshoe', keywords: ['ballet flats', 'shoes'] },
  { id: 'sandals', label: 'Sandals & slides', slot: 'footwear', silhouette: 'sandal', keywords: ['flip flops', 'shoes'] },
  { id: 'slippers', label: 'Slippers', slot: 'footwear', silhouette: 'sandal', keywords: ['house shoes'] },
  // Belts
  { id: 'belt', label: 'Belt', slot: 'belt', silhouette: 'belt' },
  { id: 'suspenders', label: 'Suspenders', slot: 'belt', silhouette: 'belt', keywords: ['braces'] },
  // Bags
  { id: 'handbag', label: 'Handbag', slot: 'bag', silhouette: 'bag', keywords: ['purse', 'clutch', 'tote', 'crossbody'] },
  { id: 'backpack', label: 'Backpack', slot: 'bag', silhouette: 'backpack' },
  { id: 'briefcase', label: 'Briefcase & work bag', slot: 'bag', silhouette: 'bag', keywords: ['messenger', 'laptop bag'] },
  { id: 'wallet', label: 'Wallet', slot: 'bag', silhouette: 'bag' },
  // Jewelry & watches
  { id: 'watch', label: 'Watch', slot: 'jewelry', silhouette: 'watch', keywords: ['smartwatch'] },
  { id: 'ring', label: 'Ring', slot: 'jewelry', silhouette: 'ring', keywords: ['wedding band', 'engagement'] },
  { id: 'necklace', label: 'Necklace', slot: 'jewelry', silhouette: 'necklace', keywords: ['chain', 'pendant'] },
  { id: 'earrings', label: 'Earrings', slot: 'jewelry', silhouette: 'earrings', keywords: ['studs', 'hoops'] },
  { id: 'bracelet', label: 'Bracelet', slot: 'jewelry', silhouette: 'bracelet', keywords: ['bangle'] },
  { id: 'cufflinks', label: 'Cufflinks & tie clip', slot: 'jewelry', silhouette: 'ring', keywords: ['tie bar', 'lapel pin', 'pocket square'] },
  // Gloves
  { id: 'gloves', label: 'Gloves', slot: 'handwear', silhouette: 'gloves', keywords: ['mittens'] },
  // Extras (not part of the visible outfit by default, but still in the closet)
  { id: 'underwear', label: 'Underwear', slot: 'extras', silhouette: 'underwear', keywords: ['boxers', 'briefs', 'bra'] },
  { id: 'sleepwear', label: 'Sleep & lounge', slot: 'extras', silhouette: 'pajamas', keywords: ['pajamas', 'pjs', 'robe'] },
  { id: 'swimwear', label: 'Swimwear', slot: 'extras', silhouette: 'swim', keywords: ['swimsuit', 'trunks', 'bikini'] },
  { id: 'activewear', label: 'Activewear', slot: 'extras', silhouette: 'tank', keywords: ['gym', 'sports bra', 'workout'] },
  { id: 'other', label: 'Other', slot: 'extras', silhouette: 'generic' }
] as const;

export const CATEGORY_BY_ID: Record<string, CategoryDef> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export function categoryOf(id: string): CategoryDef {
  return CATEGORY_BY_ID[id] ?? (CATEGORY_BY_ID.other as CategoryDef);
}

export function slotOfCategory(id: string): SlotId {
  return categoryOf(id).slot;
}

export function categoriesForSlot(slot: SlotId): CategoryDef[] {
  return CATEGORIES.filter((c) => c.slot === slot);
}

export const SEASONS: readonly { id: Season; label: string }[] = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'fall', label: 'Fall' },
  { id: 'winter', label: 'Winter' }
];

export const OCCASIONS: readonly { id: Occasion; label: string }[] = [
  { id: 'casual', label: 'Casual' },
  { id: 'work', label: 'Work' },
  { id: 'formal', label: 'Formal' },
  { id: 'going-out', label: 'Going out' },
  { id: 'active', label: 'Active' },
  { id: 'lounge', label: 'Lounge' },
  { id: 'travel', label: 'Travel' }
];

/** Slots whose presence conflicts: a one-piece replaces top + bottom. */
export const EXCLUSIVE_WITH: Partial<Record<SlotId, SlotId[]>> = {
  onepiece: ['top', 'bottom'],
  top: ['onepiece'],
  bottom: ['onepiece']
};

export function searchCategories(query: string): CategoryDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...CATEGORIES];
  return CATEGORIES.filter(
    (c) => c.label.toLowerCase().includes(q) || c.id.includes(q) || (c.keywords ?? []).some((k) => k.includes(q))
  );
}
