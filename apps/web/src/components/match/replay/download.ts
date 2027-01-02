/**
 * A GLB by its address, telling the share of it that has come. The size is taken from the header of the file itself:
 * a server that compresses gives the length of what it sends, while the bytes read are the unpacked ones.
 */
export async function download(url: string, onProgress: (share: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const header = new Uint8Array(12);
  let received = 0;
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    if (received < header.length) header.set(value.subarray(0, header.length - received), received);
    received += value.length;
    // The magic, the version and then the length of the whole file.
    const size = received < header.length ? 0 : new DataView(header.buffer).getUint32(8, true);
    if (size) onProgress(Math.min(received / size, 1));
  }
  return new Blob(chunks).arrayBuffer();
}
