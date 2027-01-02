// The ranks of the Arena of Solare, as the game draws them: public/solare/tiers/<n>.webp.

/** From this rating the best places of a region have ranks of their own. */
const TOP_RATING = 2401;

/** The number of the rank's picture: 22 for the first of a region, 0 for the best thirty, then 1 down to 21. */
export function tierOf(rating: number, place?: number): number {
  if (rating >= TOP_RATING && place !== undefined && place <= 30) return place === 1 ? 22 : 0;
  // A rank for every hundred points: 1 from 2301, 20 from 401, 21 below.
  return Math.min(21, Math.max(1, Math.floor((TOP_RATING - 1 - rating) / 100) + 1));
}

/** The name the ranks of one colour share. */
export function tierName(tier: number) {
  if (tier === 0 || tier === 22) return 'solare';
  if (tier <= 3) return 'honor';
  if (tier <= 6) return 'daybreak';
  if (tier <= 9) return 'flame';
  if (tier <= 12) return 'dawn';
  if (tier <= 16) return 'hero';
  if (tier <= 20) return 'enthusiast';
  return 'apprentice';
}
