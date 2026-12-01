"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/AuthProvider";
import type { UIMessage } from "@/components/MessageBubble";
import {
  ApiError,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  listMessages,
  updateConversation,
} from "@/lib/api";
import { streamMessage } from "@/lib/stream";
import type { Conversation, ConversationMode } from "@/lib/types";

interface ChatContextValue {
  conversations: Conversation[];
  conversationsLoading: boolean;
  conversationsError: string | null;
  activeConversation: Conversation | null;
  messages: UIMessage[];
  messagesLoading: boolean;
  streamingConversationId: number | null;
  notice: string | null;
  clearNotice: () => void;
  refreshConversations: () => Promise<void>;
  loadConversation: (conversationId: number) => Promise<void>;
  startNewChatAndSend: (mode: ConversationMode, content: string) => Promise<void>;
  sendMessageInConversation: (conversationId: number, content: string) => Promise<void>;
  stopStreaming: () => void;
  renameConversation: (conversationId: number, title: string) => Promise<void>;
  changeConversationMode: (conversationId: number, mode: ConversationMode) => Promise<void>;
  removeConversation: (conversationId: number) => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | undefined>(undefined);

export function ChatProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversationsError, setConversationsError] = useState<string | null>(null);

  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<number, UIMessage[]>>({});
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [streamingConversationId, setStreamingConversationId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeConversationIdRef = useRef<number | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);
  const streamingConversationIdRef = useRef<number | null>(null);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    streamingConversationIdRef.current = streamingConversationId;
  }, [streamingConversationId]);

  const clearNotice = useCallback(() => setNotice(null), []);

  const refreshConversations = useCallback(async () => {
    setConversationsLoading(true);
    setConversationsError(null);
    try {
      const data = await listConversations(50, 0);
      setConversations(data);
    } catch (err) {
      setConversationsError(err instanceof Error ? err.message : "Failed to load conversations.");
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    listConversations(50, 0)
      .then((data) => {
        if (active) {
          setConversations(data);
          setConversationsError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setConversationsError(
            err instanceof Error ? err.message : "Failed to load conversations.",
          );
        }
      })
      .finally(() => {
        if (active) setConversationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const loadConversation = useCallback(
    async (conversationId: number) => {
      activeConversationIdRef.current = conversationId;
      // If we are currently streaming this newly created conversation, keep its live messages intact.
      if (streamingConversationIdRef.current === conversationId) {
        const cached = conversationsRef.current.find((c) => c.id === conversationId) ?? null;
        if (cached) setActiveConversation(cached);
        return;
      }

      setMessagesLoading(true);
      try {
        const [conv, msgs] = await Promise.all([
          getConversation(conversationId),
          listMessages(conversationId, 500, 0),
        ]);
        if (activeConversationIdRef.current !== conversationId) return;
        setActiveConversation(conv);
        setMessagesByConv((prev) => ({ ...prev, [conversationId]: msgs }));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotice("Conversation not found.");
          router.replace("/chat");
          return;
        }
        setNotice(err instanceof Error ? err.message : "Failed to load conversation.");
      } finally {
        if (activeConversationIdRef.current === conversationId) {
          setMessagesLoading(false);
        }
      }
    },
    [router],
  );

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const runStream = useCallback(
    async (conversationId: number, content: string) => {
      const tempUserId = -Date.now();
      const tempAssistantId = tempUserId - 1;
      const nowIso = new Date().toISOString();

      const optimisticUser: UIMessage = {
        id: tempUserId,
        role: "user",
        content,
        model: null,
        created_at: nowIso,
      };
      const optimisticAssistant: UIMessage = {
        id: tempAssistantId,
        role: "assistant",
        content: "",
        model: null,
        created_at: nowIso,
        streaming: true,
        error: null,
      };

      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] ?? []), optimisticUser, optimisticAssistant],
      }));

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStreamingConversationId(conversationId);

      let resolvedUserId = tempUserId;

      try {
        await streamMessage(conversationId, content, {
          signal: controller.signal,
          onStart: ({ user_message_id }) => {
            resolvedUserId = user_message_id;
            setMessagesByConv((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] ?? []).map((m) =>
                m.id === tempUserId ? { ...m, id: user_message_id } : m,
              ),
            }));
          },
          onToken: ({ text }) => {
            setMessagesByConv((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] ?? []).map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + text } : m,
              ),
            }));
          },
          onTitle: ({ title }) => {
            setConversations((prev) =>
              prev.map((c) => (c.id === conversationId ? { ...c, title } : c)),
            );
            setActiveConversation((prev) =>
              prev && prev.id === conversationId ? { ...prev, title } : prev,
            );
          },
          onDone: ({ message_id, model }) => {
            setMessagesByConv((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] ?? []).map((m) =>
                m.id === tempAssistantId
                  ? { ...m, id: message_id, model, streaming: false }
                  : m.id === tempUserId
                    ? { ...m, id: resolvedUserId }
                    : m,
              ),
            }));
            // Move this conversation to the top of the sidebar list.
            setConversations((prev) => {
              const target = prev.find((c) => c.id === conversationId);
              if (!target) return prev;
              const updated = { ...target, updated_at: new Date().toISOString() };
              return [updated, ...prev.filter((c) => c.id !== conversationId)];
            });
          },
          onError: ({ message }) => {
            setMessagesByConv((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] ?? []).map((m) =>
                m.id === tempAssistantId ? { ...m, streaming: false, error: message } : m,
              ),
            }));
          },
        });
      } finally {
        setMessagesByConv((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] ?? []).map((m) =>
            m.id === tempAssistantId && m.streaming ? { ...m, streaming: false } : m,
          ),
        }));
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setStreamingConversationId((prev) => (prev === conversationId ? null : prev));
      }
    },
    [],
  );

  const startNewChatAndSend = useCallback(
    async (mode: ConversationMode, content: string) => {
      const conv = await createConversation({ mode });
      setConversations((prev) => [conv, ...prev]);
      setActiveConversation(conv);
      activeConversationIdRef.current = conv.id;

      // Start the stream in this layout-level provider before navigating so route transition
      // from /chat to /chat/[id] never interrupts or restarts the active stream.
      const streamPromise = runStream(conv.id, content);
      router.push(`/chat/${conv.id}`);
      await streamPromise;
    },
    [router, runStream],
  );

  const sendMessageInConversation = useCallback(
    async (conversationId: number, content: string) => {
      await runStream(conversationId, content);
    },
    [runStream],
  );

  const renameConversation = useCallback(async (conversationId: number, title: string) => {
    const updated = await updateConversation(conversationId, { title });
    setConversations((prev) => [updated, ...prev.filter((c) => c.id !== conversationId)]);
    setActiveConversation((prev) => (prev && prev.id === conversationId ? updated : prev));
  }, []);

  const changeConversationMode = useCallback(
    async (conversationId: number, mode: ConversationMode) => {
      const updated = await updateConversation(conversationId, { mode });
      setConversations((prev) => [updated, ...prev.filter((c) => c.id !== conversationId)]);
      setActiveConversation((prev) => (prev && prev.id === conversationId ? updated : prev));
    },
    [],
  );

  const removeConversation = useCallback(
    async (conversationId: number) => {
      if (streamingConversationId === conversationId) {
        abortControllerRef.current?.abort();
      }
      await deleteConversation(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setMessagesByConv((prev) => {
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      if (activeConversationIdRef.current === conversationId) {
        setActiveConversation(null);
        router.replace("/chat");
      }
    },
    [router, streamingConversationId],
  );

  const messages = useMemo(() => {
    if (!activeConversation) return [];
    return messagesByConv[activeConversation.id] ?? [];
  }, [activeConversation, messagesByConv]);

  const value = useMemo<ChatContextValue>(
    () => ({
      conversations,
      conversationsLoading,
      conversationsError,
      activeConversation,
      messages,
      messagesLoading,
      streamingConversationId,
      notice,
      clearNotice,
      refreshConversations,
      loadConversation,
      startNewChatAndSend,
      sendMessageInConversation,
      stopStreaming,
      renameConversation,
      changeConversationMode,
      removeConversation,
    }),
    [
      conversations,
      conversationsLoading,
      conversationsError,
      activeConversation,
      messages,
      messagesLoading,
      streamingConversationId,
      notice,
      clearNotice,
      refreshConversations,
      loadConversation,
      startNewChatAndSend,
      sendMessageInConversation,
      stopStreaming,
      renameConversation,
      changeConversationMode,
      removeConversation,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return ctx;
}
