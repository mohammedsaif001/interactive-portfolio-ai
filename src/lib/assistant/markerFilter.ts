/**
 * Removes a hidden marker from streamed text. Anything that could be the start of the marker
 * is held back until the next piece shows whether it is one.
 */
export function createMarkerFilter(marker: string) {
  let held = "";
  let found = false;

  /** Length of the longest end of `text` that is also a start of the marker. */
  const partialLength = (text: string) => {
    for (let n = Math.min(marker.length - 1, text.length); n > 0; n--) {
      if (marker.startsWith(text.slice(-n))) return n;
    }
    return 0;
  };

  return {
    push(text: string): string {
      const parts = (held + text).split(marker);
      if (parts.length > 1) found = true;
      const clean = parts.join("");
      const keep = partialLength(clean);
      held = clean.slice(clean.length - keep);
      return clean.slice(0, clean.length - keep);
    },
    /** Call once, after the last piece. */
    flush(): string {
      const rest = held;
      held = "";
      // Two or more characters of the marker at the very end mean it was cut off.
      if (rest.length > 1) {
        found = true;
        return "";
      }
      return rest;
    },
    found: () => found,
  };
}
