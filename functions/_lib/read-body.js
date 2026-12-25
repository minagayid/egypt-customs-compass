// One reader for a JSON request body, for every route that takes one.
//
// Six Innovator routes read a body the same way: a size cap that each route sets for
// itself, a strict UTF-8 decode, and a JSON parse that fails closed. The function was
// copied into each of them, so a fix to how a body is read had to be made six times -
// and the sixth is the one that gets forgotten. The cap stays with the route, because
// a conversation is not the same size as a patent number.
//
// Returns { body } when the body parsed, { tooLarge: true } when it passed the route's
// cap, and null when there is no body or it is not JSON.

export async function readBody(request, limit) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    let text = '';
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return { tooLarge: true }; }
      text += decoder.decode(value, { stream: true });
    }
    return { body: JSON.parse(text + decoder.decode()) };
  } catch {
    return null;
  }
}
