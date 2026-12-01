// crafting.js — the inventory and everything the player can build or cook.
// Recipes are data: each names its cost, what it needs nearby, and what it does.
export const ITEMS = {
  wood: { name: 'Wood', color: '#a4713b', icon: '🪵' },
  stone: { name: 'Stone', color: '#9aa0a8', icon: '🪨' },
  fiber: { name: 'Fiber', color: '#c9b458', icon: '🌾' },
  berries: { name: 'Berries', color: '#d94f6a', icon: '🫐' },
  meat: { name: 'Wolf meat', color: '#c98a6b', icon: '🍖' },
  pelt: { name: 'Grey pelt', color: '#8b8fa3', icon: '🦴' },
};

export const RECIPES = [
  {
    id: 'campfire', key: '1', name: 'Campfire', icon: '🔥',
    cost: { wood: 5, stone: 3 },
    hint: 'Light that wolves fear. Feed it wood (F) to keep it burning.',
    needs: null,
  },
  {
    id: 'shelter', key: '2', name: 'Lean-to shelter', icon: '⛺',
    cost: { wood: 8, fiber: 4 },
    hint: 'Rest under it to mend wounds, and rain cannot reach you.',
    needs: null,
  },
  {
    id: 'torch', key: '3', name: 'Torch', icon: '🕯️',
    cost: { wood: 2, fiber: 1 },
    hint: 'Carry light with you. Press T to raise or lower it.',
    needs: null,
  },
  {
    id: 'stew', key: '4', name: 'Berry stew', icon: '🍲',
    cost: { berries: 3 },
    hint: 'Cooked over a campfire: fills the belly and warms the bones.',
    needs: 'campfire',
  },
  {
    id: 'roast', key: '5', name: 'Roast wolf meat', icon: '🍖',
    cost: { meat: 1 },
    hint: 'Roasted over a campfire: a full meal for a hungry night.',
    needs: 'campfire',
  },
];

export function emptyInventory() {
  return { wood: 0, stone: 0, fiber: 0, berries: 0, meat: 0, pelt: 0 };
}

export function canAfford(inventory, cost) {
  return Object.entries(cost).every(([item, n]) => (inventory[item] ?? 0) >= n);
}

export function payCost(inventory, cost) {
  for (const [item, n] of Object.entries(cost)) inventory[item] -= n;
}

/** Cost text like "5 wood · 3 stone", for the crafting panel. */
export function costText(cost) {
  return Object.entries(cost).map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`).join(' · ');
}

/** A recipe is blocked when it needs a campfire and none is lit nearby. */
export function recipeBlocked(recipe, nearFire) {
  return recipe.needs === 'campfire' && !nearFire;
}
