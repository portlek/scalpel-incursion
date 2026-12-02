/** Short, player-facing notes on each room family, shown as tooltips in the
 *  plugin tab. Summarised from https://www.poewiki.net/wiki/Incursion_room (3.28). */

import type { RoomFamily } from './rooms'

/** Shared note for the rooms whose tier 3 holds better uniques next to a Cradle. */
const CRADLE_UNIQUES = 'With a Cradle of Creation in the temple (area level 84), the tier 3 room can hold upgraded uniques.'

export const ROOM_INFO: Record<RoomFamily, string> = {
  Atziri:
    'Xipocado, Architect to the Queen. Cradle of Creation sets the temple to area level 84, makes the other rooms\' temple modifiers stronger and turns Atziri into her uber version. It is always tier 3; Xipocado only appears through a Royal Visage (Alluring incursion). Royal Meeting Room and Hall of Lords only exist in old itemized temples.',
  Gems: "Zalatl. Chests full of gems at every tier. Tier 3, Doryani's Institute, adds a device that corrupts gems in a special way.",
  Corrupting:
    'Paquate. Lowers players\' maximum resistances in the temple (-6/-8/-10%). Tier 3, Locus of Corruption, has the Altar of Corruption: twice corrupt a corrupted equipment item or jewel.',
  Sacrificing:
    'Mazcotl, who always drops a unique. Tier 1: sacrifice a unique for a random unique. Tier 2: for a unique of the same item class. Tier 3, Apex of Ascension: the Altar of Sacrifice gives several uniques of the same class, more for a more valuable sacrifice.',
  Currency: 'Estazunti. Chests full of currency items at every tier, more at higher tiers.',
  Strongboxes: 'Zantipi. Contains strongboxes.',
  Weapons: `Ticaba. Chests full of weapons. Monsters get much higher critical strike chance; small rarity and quantity bonus.`,
  Items: `Juatalotli. Chests full of items. ${CRADLE_UNIQUES}`,
  Maps: 'Uromoti. Chests of corrupted maps and a Dais of Corruption that twice corrupts maps (1/3/5 times by tier). With tier 3 (Atlas of Worlds), all architects drop extra map currency.',
  Jewelry: `Azcapa. Chests full of jewellery; +12/24/36% item rarity in the temple. ${CRADLE_UNIQUES}`,
  Armour: 'Atmohua. Chests full of armour. Monsters get higher resistances; small rarity, quantity and pack size bonus.',
  Breach: 'Zilquapa. Contains 1/2/3 Unstable Breaches by tier; higher tiers have faster breaches with more monsters.',
  Lightning: `Xopec. Monsters deal extra lightning damage and more lightning packs appear; small rarity bonus. Tier 3 may hold a Thunder Coffer. ${CRADLE_UNIQUES}`,
  'Mobs Regen': `Guatelitzi. Monsters regenerate life; small rarity bonus. Tier 3 may hold a Pools Coffer. ${CRADLE_UNIQUES}`,
  Minions: `Citaqualotl. More monster damage and extra minion packs; small rarity bonus. Tier 3 may hold an Experimental Chest. ${CRADLE_UNIQUES}`,
  'Pack Size': 'Cholotl. +10/20/30% monster pack size in the temple.',
  Fire: `Puhuarte. Monsters deal extra fire damage and more fire packs appear; small rarity bonus. Tier 3 may hold a Fireproof Chest. ${CRADLE_UNIQUES}`,
  Traps: `Matatl. Labyrinth traps in the temple and larger monster area of effect; small rarity bonus. Tier 3 may hold a Fortified Casket. ${CRADLE_UNIQUES}`,
  Poison: `Tacati. Caustic plants across the temple that can also drop loot. Tier 3 may hold a Grove Vessel. ${CRADLE_UNIQUES}`,
  'Life/Quantity': 'Jiquani. More monster and boss life, +20/40/60% atlas drops; small rarity bonus.',
  Tempests: 'Topotante. Adds tempests to the temple and longer tempest buffs. Tier 3 adds Corrupting or Radiating tempests.',
  Spirits: 'Tzamoto. Tormented spirits in the temple; at higher tiers they possess unique monsters, the architects and Atziri.',
  Explosives: 'Hayoxi. Explosive charges (each opens a closed passage or a sealed coffer) and 1/2/3 Sealed Coffers.',
  Powerup:
    'Quipolatl. Faster monsters. Tier 1 upgrades one random adjacent connected room by a tier, tier 2 two of them, tier 3 (Temple Nexus) every adjacent room, connected or not.',
  Legion: 'Opiloti. A Timeless Monolith (Legion). Tier 2 is more valuable; tier 3 reveals two generals.',
}
