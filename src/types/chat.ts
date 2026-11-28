export type MessageRole = "user" | "assistant" | "system";

export interface Message {
  id: string;
  role: MessageRole;
  authorName: string;
  content: string;
  timestamp: string;
}

export interface Character {
  id: string;
  name: string;
  initials: string;
  shortRole: string;
  description: string;
  tags: string[];
  systemPrompt: string;
  defaultModel: string;
}

export interface GenerationParams {
  temperature: number;
  topP: number;
  contextLength: number;
  maxTokens: number;
}

export interface ChatSession {
  id: string;
  characterId: string;
  model: string;
  updatedAt: string;
  messages: Message[];
  params: GenerationParams;
}
