import { getApiBaseUrl } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";
import { createSseParser, type StreamCallbacks } from "@/lib/sse";

export { createSseParser, type SseParser, type StreamCallbacks } from "@/lib/sse";

/**
 * Send a chat message and stream the assistant response over Server-Sent Events.
 * We use fetch + ReadableStream instead of EventSource because EventSource only
 * supports GET requests and cannot send a JSON body or Authorization Bearer header.
 */
export async function streamMessage(
  conversationId: number,
  content: string,
  callbacks: StreamCallbacks,
): Promise<void> {
  const headers = new Headers({
    "Content-Type": "application/json",
  });
  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${getApiBaseUrl()}/conversations/${conversationId}/messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({ content }),
    signal: callbacks.signal,
  });

  if (response.status === 401) {
    clearToken();
    callbacks.onError?.({ message: "Your session has expired. Please sign in again." });
    return;
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail.length > 0) {
        const first = errBody.detail[0] as { msg?: string };
        if (first?.msg) message = first.msg;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON error responses.
    }
    callbacks.onError?.({ message });
    return;
  }

  if (!response.body) {
    callbacks.onError?.({ message: "Streaming is not supported by this browser." });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  const parser = createSseParser(callbacks);

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        parser.feed(decoder.decode(value, { stream: true }));
      }
    }
    parser.feed(decoder.decode());
    parser.finish();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      // User clicked Stop: partial text stays visible and backend saves it.
      return;
    }
    callbacks.onError?.({
      message: err instanceof Error ? err.message : "Network error while streaming response.",
    });
  } finally {
    reader.releaseLock();
  }
}
