import type {
  ChatMode,
  GmConfig,
  MessageContextFlag,
  Scene,
  StoryConfig,
  StoryTurnMode,
  WorldState,
} from "./gm";

export type MessageRole = "system" | "user" | "assistant";

export interface Character {
  id: string;
  name: string;
  tagline: string;
  description: string;
  personality: string;
  scenario: string;
  firstMessage: string;
  exampleDialogue: string;
  systemPrompt: string;
  postHistoryInstructions?: string;
  avatarPath: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Persona {
  id: string;
  name: string;
  description: string;
  privateNote: string;
  avatarPath: string | null;
  isDefault: boolean;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonaInput {
  id?: string | null;
  name: string;
  description: string;
  privateNote: string;
  avatarPath: string | null;
  isDefault?: boolean;
}

export interface ChatSummary {
  id: string;
  characterId: string | null;
  personaId: string | null;
  title: string;
  mode: ChatMode;
  gmConfig: GmConfig | null;
  storyConfig?: StoryConfig | null;
  worldState: WorldState | null;
  gmScratchpad: string | null;
  characterName: string | null;
  characterAvatarPath: string | null;
  lastMessagePreview: string | null;
  messageCount: number;
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  chatId: string;
  role: MessageRole;
  swipes: string[];
  activeSwipe: number;
  model: string | null;
  tokenCount: number | null;
  sceneId: string | null;
  contextFlag: MessageContextFlag;
  oocTtl: number | null;
  gmHiddenNotes?: string | null;
  authorDraft?: string | null;
  turnMode?: StoryTurnMode | null;
  createdAt: string;
  updatedAt: string;
}

export interface Chat {
  id: string;
  characterId: string | null;
  personaId: string | null;
  title: string;
  mode: ChatMode;
  gmConfig: GmConfig | null;
  storyConfig?: StoryConfig | null;
  worldState: WorldState | null;
  gmScratchpad: string | null;
  scenes: Scene[];
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface DbStats {
  dbPath: string;
  fileSizeBytes: number;
  chatsCount: number;
  messagesCount: number;
  charactersCount: number;
}

export interface ExportBundleResult {
  fileName: string;
  json: string;
}

export interface ImportBundleResult {
  chatId: string;
  title: string;
  mode: ChatMode;
}

export interface ReplySuggestion {
  label: string;
  text: string;
}

export type GenerateMode =
  | { mode: "newReply" }
  | { mode: "continueScene" }
  | {
      mode: "storyTurn";
      turnMode?: StoryTurnMode;
      draft?: string | null;
      beatMessageId?: string | null;
    }
  | { mode: "regenerate"; messageId: string }
  | { mode: "continue"; messageId: string };

export interface ActiveStreamState {
  chatId: string;
  requestId: string;
  messageId: string | null;
  swipeIndex: number;
  isGenerating: boolean;
  isThinking: boolean;
  content: string;
  gmSecretActive: boolean;
  model: string | null;
}

export type StreamEvent =
  | {
      event: "started";
      data: {
        chatId: string;
        requestId: string;
        messageId: string;
        swipeIndex: number;
        model?: string | null;
        prefixContent?: string;
      };
    }
  | {
      event: "delta";
      data: {
        chatId: string;
        requestId: string;
        messageId: string;
        chunk: string;
        reasoningChunk?: string | null;
      };
    }
  | {
      event: "gmSecretActive";
      data: {
        chatId: string;
        requestId: string;
        messageId: string;
        active: boolean;
      };
    }
  | {
      event: "finished";
      data: {
        chatId: string;
        requestId: string;
        messageId: string;
        fullContent: string;
        tokenCount: number | null;
      };
    }
  | {
      event: "cancelled";
      data: {
        chatId: string;
        requestId: string;
        messageId: string;
        partialContent: string;
      };
    }
  | {
      event: "error";
      data: {
        chatId: string;
        requestId: string;
        messageId?: string | null;
        message: string;
      };
    };
