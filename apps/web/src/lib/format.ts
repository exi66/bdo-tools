// How numbers look in every language: a dot for fractions, as in the game, and no digit grouping.
// Fractions always have one digit, so that they stay aligned down a column.

export const fraction = (value: number) => value.toFixed(1);

export const percent = (value: number) => `${fraction(value)}%`;

export const whole = (value: number) => String(Math.round(value));

/** The share of games won, in percent; null without games. */
export const winRate = (wins: number, games: number) => (games ? (100 * wins) / games : null);

/** A change of rating, with its plus. */
export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
