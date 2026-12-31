/** A number, faded when it is zero, so that the others stand out in a column. */
export function DimZero({ value }: { value: number | string }) {
  return Number.parseFloat(String(value)) === 0 ? <span className="text-muted-foreground/50">{value}</span> : value;
}
