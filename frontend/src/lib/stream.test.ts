import assert from "node:assert/strict";
import test from "node:test";

import { createSseParser } from "./sse";

test("parses an SSE frame split across two chunks", () => {
  const tokens: string[] = [];
  let done = false;

  const parser = createSseParser({
    onToken: ({ text }) => tokens.push(text),
    onDone: () => {
      done = true;
    },
  });

  parser.feed('event: token\ndata: {"te');
  assert.deepEqual(tokens, []);
  parser.feed('xt": "Hello"}\n\nevent: done\ndata: {"message_id": 1, "model": "m"}\n\n');
  parser.finish();

  assert.deepEqual(tokens, ["Hello"]);
  assert.equal(done, true);
});

test("parses multiple SSE frames arriving in a single chunk", () => {
  const events: string[] = [];
  const parser = createSseParser({
    onStart: ({ user_message_id }) => events.push(`start:${user_message_id}`),
    onToken: ({ text }) => events.push(`token:${text}`),
    onTitle: ({ title }) => events.push(`title:${title}`),
    onDone: ({ message_id }) => events.push(`done:${message_id}`),
  });

  parser.feed(
    [
      'event: start\ndata: {"user_message_id": 10}',
      'event: token\ndata: {"text": "Hi"}',
      'event: title\ndata: {"title": "Greeting"}',
      'event: done\ndata: {"message_id": 11, "model": "gemini-3.5-flash-lite"}',
    ].join("\n\n") + "\n\n",
  );
  parser.finish();

  assert.deepEqual(events, ["start:10", "token:Hi", "title:Greeting", "done:11"]);
});

test("dispatches error event without triggering unexpected-EOF error", () => {
  const errors: string[] = [];
  const parser = createSseParser({
    onError: ({ message }) => errors.push(message),
  });

  parser.feed('event: error\ndata: {"message": "The AI service is busy"}\n\n');
  parser.finish();

  assert.deepEqual(errors, ["The AI service is busy"]);
});

test("reports error when stream ends without a done or error event", () => {
  const errors: string[] = [];
  const parser = createSseParser({
    onError: ({ message }) => errors.push(message),
  });

  parser.feed('event: start\ndata: {"user_message_id": 1}\n\n');
  parser.finish();

  assert.equal(errors.length, 1);
  assert.match(errors[0], /unexpectedly/i);
});
