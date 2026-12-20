import { describe, expect, it } from 'vitest';
import { CATEGORIES, SLOTS, categoryOf, searchCategories, slotOfCategory } from '../../src/lib/taxonomy';

describe('taxonomy', () => {
  it('has unique category ids that map to real slots', () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const slots = new Set(SLOTS.map((s) => s.id));
    for (const c of CATEGORIES) expect(slots.has(c.slot)).toBe(true);
  });

  it('covers every kind of item the brief names', () => {
    // From the request: clothes, socks, shirts, pants, shorts, hoodies, coats, ties, scarves, hats,
    // belts, glasses, sunglasses.
    const required = ['t-shirt', 'button-up', 'pants', 'jeans', 'shorts', 'hoodie', 'coat', 'tie', 'scarf', 'hat', 'cap', 'socks', 'belt', 'glasses', 'sunglasses'];
    for (const id of required) expect(categoryOf(id).id, id).toBe(id);
  });

  it('every slot has at least one category', () => {
    for (const s of SLOTS) expect(CATEGORIES.some((c) => c.slot === s.id), s.id).toBe(true);
  });

  it('falls back to "other" for unknown categories', () => {
    expect(categoryOf('nope').id).toBe('other');
    expect(slotOfCategory('nope')).toBe('extras');
  });

  it('search matches labels and keywords', () => {
    expect(searchCategories('tee').map((c) => c.id)).toContain('t-shirt');
    expect(searchCategories('shades').map((c) => c.id)).toContain('sunglasses');
    expect(searchCategories('').length).toBe(CATEGORIES.length);
  });
});
