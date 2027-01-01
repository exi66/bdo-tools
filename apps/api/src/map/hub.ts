// Who has which map open right now. In memory: there is one process of the API.
export interface Peer {
  owner: boolean;
  send(event: string, data: unknown): void;
  close(): void;
}

export function createHub() {
  const rooms = new Map<string, Set<Peer>>();
  const room = (mapId: string) => [...(rooms.get(mapId) ?? [])];

  /** Tells the owner how many others have the map open, their own other tabs aside: with none there is nothing to show. */
  const count = (mapId: string) => {
    const peers = room(mapId);
    const others = peers.filter((peer) => !peer.owner).length;
    for (const peer of peers) if (peer.owner) peer.send('watchers', others);
  };

  return {
    join(mapId: string, peer: Peer): () => void {
      const peers = rooms.get(mapId) ?? new Set();
      rooms.set(mapId, peers.add(peer));
      count(mapId);
      return () => {
        if (!peers.delete(peer)) return;
        if (!peers.size && rooms.get(mapId) === peers) rooms.delete(mapId);
        count(mapId);
      };
    },
    /** To everybody, or to everybody but the one it came from. */
    send(mapId: string, event: string, data: unknown, from?: Peer): void {
      for (const peer of room(mapId)) if (peer !== from) peer.send(event, data);
    },
    /** For a map that was deleted, or closed to everybody but its owner. */
    drop(mapId: string, keepOwner: boolean): void {
      for (const peer of room(mapId)) if (!(keepOwner && peer.owner)) peer.close();
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
