// The API sends the game's codes; this is what they mean.
import { MESSAGES, type Language } from './i18n';

export const CLASS_IDS = Object.keys(MESSAGES.ru.classes).map(Number);

/** Classes that have a single stance, shown by the game as ascension. The archer only has an awakening. */
const ASCENSION_ONLY = new Set([3, 6, 17, 32, 34]);

export function classLabel(lng: Language, classId: number): string {
  return (MESSAGES[lng].classes as Record<string, string>)[classId] ?? `#${classId}`;
}

export function stanceKey(classId: number, branch: number) {
  if (branch === 2) return 'succession';
  if (branch === 1) return ASCENSION_ONLY.has(classId) ? 'ascension' : 'awakening';
  return 'none';
}

export function stanceLabel(lng: Language, classId: number, branch: number): string {
  return MESSAGES[lng].stances[stanceKey(classId, branch)];
}

/** The game's symbol of a stance, in public/arena/stances; `null` when none is chosen. */
export function stanceIcon(classId: number, branch: number) {
  const key = stanceKey(classId, branch);
  if (key === 'none') return null;
  // Classes of one stance have symbols of their own, and so does the archer.
  const own = key === 'ascension' || classId === 29;
  return `/arena/stances/${own ? classId : key}.webp`;
}

/** The class with its stance, as the game writes it. */
export function classTitle(lng: Language, classId: number, branch: number): string {
  return `[${stanceLabel(lng, classId, branch)}] ${classLabel(lng, classId)}`;
}
