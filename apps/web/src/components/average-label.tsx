/** The head of a column of averages. */
export function AverageLabel({ children }: { children: string }) {
  return (
    <span className="block">
      <span className="block">AVG</span>
      {children}
    </span>
  );
}
