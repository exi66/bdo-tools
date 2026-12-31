/** The JSON object of a request; an empty one when there is none, so that each field is checked in one way. */
export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  return ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
}
