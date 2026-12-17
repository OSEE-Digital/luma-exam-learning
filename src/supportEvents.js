const listeners = new Set();
let source = null;

export function subscribeSupportEvents(callback) {
  listeners.add(callback);
  if (
    !source &&
    typeof window !== "undefined" &&
    typeof EventSource !== "undefined"
  ) {
    source = new EventSource("/api/support/stream");
    source.onmessage = (event) => {
      let data = null;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      for (const listener of [...listeners]) {
        try {
          listener(data);
        } catch {
          continue;
        }
      }
    };
  }
  return () => {
    listeners.delete(callback);
    if (!listeners.size && source) {
      source.close();
      source = null;
    }
  };
}
