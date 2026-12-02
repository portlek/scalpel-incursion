/** Short, player-facing notes on each room family, shown as tooltips in the plugin tab. */

import type { RoomFamily } from './rooms'

export const ROOM_INFO: Record<RoomFamily, string> = {
  Atziri: 'Vaal royal rooms. The tier 3 room, Cradle of Creation (3.28 name), is usually the most valuable room in the temple.',
  Gems: "Gem chests. The tier 3 room, Doryani's Institute, has the Lapidary Lens: it corrupts a skill gem, which can push its level or quality past the normal cap.",
  Corrupting:
    'Corruption rooms. The tier 3 room, Locus of Corruption, has the Altar of Corruption: it corrupts an already corrupted item a second time (double corruption).',
  Sacrificing: 'Sacrifice rooms. The tier 3 room, Apex of Ascension, has the Altar of Sacrifice, which turns Sacrifice fragments into Mortal fragments.',
  Currency: 'Currency chests. The tier 3 room, Wealth of the Vaal, holds many of them.',
  Strongboxes: 'Strongboxes, more of them at higher tiers.',
  Weapons: 'Weapon chests.',
  Items: 'Chests of mixed items.',
  Maps: 'Map chests.',
  Jewelry: 'Ring and amulet chests.',
  Armour: 'Armour chests.',
  Breach: 'Breach monsters and Breach rewards.',
  Lightning: 'Lightning themed room.',
  'Mobs Regen': 'Monster life regeneration room.',
  Minions: 'Minion room: monsters come with minions.',
  'Pack Size': 'Guard rooms: more monsters in the temple.',
  Fire: 'Fire themed room.',
  Traps: 'Trap rooms: traps in the temple.',
  Poison: 'Poison themed room.',
  'Life/Quantity': 'Workshop line: monster life and item quantity.',
  Tempests: 'Tempest room: storms in the temple.',
  Spirits: 'Torment rooms: tormented spirits.',
  Explosives: 'Explosives rooms.',
  Powerup: 'Empowerment shrines.',
  Legion: 'Legion themed rooms.',
}
