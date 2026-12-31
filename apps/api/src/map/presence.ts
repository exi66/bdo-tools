// What an author shows the viewers: the cursor and what they are doing. Nothing is stored. Taken apart and
// put together again, so that a viewer gets nothing the schema does not name.
type Fields = Record<string, unknown>;

const isNumber = (value: unknown): value is number => Number.isFinite(value);
const object = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {});
const text = (value: unknown, max: number) => (typeof value === 'string' && value ? value.slice(0, max) : undefined);

/** Coordinates are game coordinates; without them the cursor has left the map. */
export function presenceOf(body: unknown) {
  const { x, y, tool, object: marker, node, layers, image, text: label, view } = object(body);
  const typed = object(label);
  const screen = object(view);
  return {
    ...(isNumber(x) && isNumber(y) && { x, y }),
    tool: text(tool, 16),
    object: text(marker, 15),
    node: isNumber(node) ? node : undefined,
    image: text(image, 64),
    ...(layers !== undefined && {
      layers: Object.fromEntries(
        Object.entries(object(layers))
          .slice(0, 8)
          .map(([name, shown]) => [name.slice(0, 20), shown === true]),
      ),
    }),
    ...(isNumber(typed.x) &&
      isNumber(typed.y) && { text: { x: typed.x, y: typed.y, value: String(typed.value ?? '').slice(0, 80) } }),
    ...(isNumber(screen.x) &&
      isNumber(screen.y) &&
      isNumber(screen.zoom) && { view: { x: screen.x, y: screen.y, zoom: screen.zoom } }),
  };
}
