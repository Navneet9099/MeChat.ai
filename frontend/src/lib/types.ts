export type ConversationMode = "general" | "english_corrector" | "interview_coach";

export interface User {
  id: number;
  email: string;
  created_at: string;
}

export interface Token {
  access_token: string;
  token_type: string;
}

export interface Conversation {
  id: number;
  title: string;
  mode: ConversationMode;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  model: string | null;
  created_at: string;
}
