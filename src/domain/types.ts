/** 初始資料契約；尚需執行期 schema 與實作驗證。 */
export type Game = "mind_match" | "spectrum";
export type RoomMode = "live" | "demo";
export type Phase = "lobby" | "generating" | "preview" | "answering" | "revealed" | "finished";
export type QuestionSource = "gemini" | "fallback";

export interface GatheringContext {
  occasion: "orientation" | "class_group" | "friends";
  familiarity: "strangers" | "acquaintances" | "friends";
  atmosphere: "relaxed" | "lively";
  playerCount: number;
  description?: string; // Host-provided context; never include identity/answers automatically.
}
interface QuestionBase { id: string; question: string; }
export interface MindMatchQuestion extends QuestionBase { game: "mind_match"; followUp?: string; }
export interface SpectrumQuestion extends QuestionBase {
  game: "spectrum";
  leftLabel: string;
  rightLabel: string;
  followUp: string;
}
export type Question = MindMatchQuestion | SpectrumQuestion;
export interface QuestionPack {
  questions: Question[]; // runtime schema enforces exactly 3 + 3 in order
  opening: string;
  source: QuestionSource;
  modelId: string | null;
  promptVersion: string;
  generatedAt: string;
  demoAnswers?: Record<string, string[]>;
  prompt?: string; // Actual model instructions + context, in Host-only preview.
}
export interface PublicPlayer { id: string; nickname: string; simulated: boolean; }
export type Answer =
  | { game: "mind_match"; text: string }
  | { game: "spectrum"; value: number };
export type RevealResult =
  | { game: "mind_match"; groups: Array<{ label: string; playerIds: string[] }> }
  | { game: "spectrum"; positions: Array<{ playerId: string; value: number }> };
/** Only this projection is broadcast. Never spread private state into it. */
export interface PublicRoom {
  id: string;
  mode: RoomMode;
  phase: Phase;
  version: number;
  players: PublicPlayer[];
  roundIndex: number | null;
  totalRounds: number;
  currentQuestion: Question | null;
  submittedCount: number;
  result: RevealResult | null;
  source: QuestionSource | null;
  modelId?: string | null;
  generationError?: string | null;
  expiresAt: string;
}
/** Server-only storage contract. Do not return to clients. */
export interface PrivateRoomData {
  hostUid: string;
  memberPlayerIds: Record<string, string>;
  pack: QuestionPack | null;
  submissions: Record<string, Record<string, Answer>>;
  generationRequestId: string | null;
  deadline?: number;
}
export interface VersionedCommand { expectedVersion: number; }
export interface SubmitAnswerCommand extends VersionedCommand {
  roundIndex: number;
  answer: Answer;
}

export interface RoundSummary { question: Question; result: RevealResult; }
export interface RoomView {
  backend?: "local" | "firebase" | "emulator";
  room: PublicRoom;
  me: { playerId: string; isHost: boolean; answer: Answer | null };
  context: GatheringContext;
  preview: QuestionPack | null; // Host only, only before play
  history: RoundSummary[]; // revealed rounds only
  generation?: { available: boolean; modelId: string };
  generationTrace?: {prompt: string; promptVersion: string; generatedAt: string} | null;
}
