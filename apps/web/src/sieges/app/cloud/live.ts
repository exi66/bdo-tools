// The live connection of a map: one socket for everything that follows it, reconnected while anybody does.
import { z } from 'zod';
import { apiUrl } from '@/sieges/app/cloud/client';

/** "open" comes on every connection: what was sent while there was none is lost. */
type Listener = (event: string, data: unknown) => void;

interface Channel {
  listeners: Set<Listener>;
  socket?: WebSocket;
  retry?: ReturnType<typeof setTimeout>;
  attempts: number;
  /** How many others have the map open; the server tells only the owner. */
  watchers?: number;
}

const channels = new Map<string, Channel>();
const messageSchema = z.object({ event: z.string(), data: z.unknown() });
const MAX_DELAY = 30_000;

function connect(mapId: string, channel: Channel) {
  const socket = new WebSocket(`${apiUrl().replace(/^http/, 'ws')}/api/maps/${mapId}/live`);
  channel.socket = socket;
  const emit = (event: string, data?: unknown) => {
    for (const listener of channel.listeners) listener(event, data);
  };
  socket.onopen = () => {
    channel.attempts = 0;
    emit('open');
  };
  socket.onmessage = ({ data }) => {
    let message;
    try {
      message = messageSchema.parse(JSON.parse(String(data)));
    } catch {
      return;
    }
    if (message.event === 'watchers') channel.watchers = Number(message.data);
    emit(message.event, message.data);
  };
  // Also when the server refuses: a map closed to this viewer may be shared again.
  socket.onclose = () => {
    channel.watchers = undefined;
    if (channels.get(mapId) !== channel) return;
    channel.retry = setTimeout(() => connect(mapId, channel), Math.min(MAX_DELAY, 1000 * 2 ** channel.attempts++));
  };
}

/** Follows a map; returns how to stop. */
export function listen(mapId: string, listener: Listener): () => void {
  let channel = channels.get(mapId);
  if (channel) {
    channel.listeners.add(listener);
    // What this one has missed.
    if (channel.socket?.readyState === WebSocket.OPEN) listener('open', undefined);
    if (channel.watchers !== undefined) listener('watchers', channel.watchers);
  } else {
    channel = { listeners: new Set([listener]), attempts: 0 };
    channels.set(mapId, channel);
    connect(mapId, channel);
  }
  const joined = channel;
  return () => {
    joined.listeners.delete(listener);
    if (joined.listeners.size || channels.get(mapId) !== joined) return;
    channels.delete(mapId);
    clearTimeout(joined.retry);
    joined.socket?.close();
  };
}

/** Sends if there is a connection now; what is sent this way may be lost. */
export function send(mapId: string, data: unknown) {
  const socket = channels.get(mapId)?.socket;
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}
