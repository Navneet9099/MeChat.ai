export interface StreamCallbacks {
  signal?: AbortSignal;
  onStart?: (data: { user_message_id: number }) => void;
  onToken?: (data: { text: string }) => void;
  onTitle?: (data: { title: string }) => void;
  onDone?: (data: { message_id: number; model: string }) => void;
  onError?: (data: { message: string }) => void;
}

export interface SseParser {
  feed: (chunk: string) => void;
  finish: () => void;
}

/**
 * Stateful SSE frame parser that handles partial frames split across chunks
 * as well as multiple frames arriving in a single network chunk.
 */
export function createSseParser(callbacks: Omit<StreamCallbacks, "signal">): SseParser {
  let buffer = "";
  let sawTerminalEvent = false;

  function dispatchFrame(rawFrame: string): void {
    const trimmed = rawFrame.trim();
    if (!trimmed) return;

    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of trimmed.split("\n")) {
      if (line.startsWith(":")) {
        continue;
      }
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trimStart());
      }
    }

    if (dataLines.length === 0) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(dataLines.join("\n"));
    } catch {
      callbacks.onError?.({ message: "Received malformed stream data from server." });
      sawTerminalEvent = true;
      return;
    }

    switch (eventName) {
      case "start":
        callbacks.onStart?.(parsed as { user_message_id: number });
        break;
      case "token":
        callbacks.onToken?.(parsed as { text: string });
        break;
      case "title":
        callbacks.onTitle?.(parsed as { title: string });
        break;
      case "done":
        sawTerminalEvent = true;
        callbacks.onDone?.(parsed as { message_id: number; model: string });
        break;
      case "error":
        sawTerminalEvent = true;
        callbacks.onError?.(parsed as { message: string });
        break;
      default:
        break;
    }
  }

  return {
    feed(chunk: string) {
      // Normalize CRLF to LF so frame boundaries (\n\n) work consistently across servers.
      buffer += chunk.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        dispatchFrame(frame);
        boundary = buffer.indexOf("\n\n");
      }
    },
    finish() {
      if (buffer.trim()) {
        dispatchFrame(buffer);
        buffer = "";
      }
      if (!sawTerminalEvent) {
        callbacks.onError?.({ message: "Stream ended unexpectedly before completion." });
      }
    },
  };
}
