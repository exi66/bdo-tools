// How numbers look in every language: a dot for fractions, as in the game, and no digit grouping.
// Fractions always have one digit, so that they stay aligned down a column.

export const fraction = (value: number) => value.toFixed(1);

export const percent = (value: number) => `${fraction(value)}%`;

export const whole = (value: number) => String(Math.round(value));
