/** Which of the game's borders are drawn: of nodes, of territories, and the leftovers of old versions. */
export const BORDER_KINDS = ['node', 'territory', 'old'] as const;

export type BorderKind = (typeof BORDER_KINDS)[number];
export type BorderKinds = Record<BorderKind, boolean>;

export const DEFAULT_BORDER_KINDS: BorderKinds = { node: true, territory: true, old: false };
