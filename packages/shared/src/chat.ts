import { z } from 'zod';
import type { PlayerId, RoomCode } from './domain';

/**
 * Online odadaki yazışma. Kimin hangi kanala yazabileceğine SUNUCU karar verir ve her oyuncuya
 * görünümünde (`RoomView.chat`) bildirir; istemci kural hesaplamaz.
 *  - all: herkes görür (lobi, gündüz, oylama, oyun sonu)
 *  - vampires: gece, yalnızca vampirler
 *  - ghosts: oyundan çıkanlar kendi aralarında
 */
export const ChatChannelSchema = z.enum(['all', 'vampires', 'ghosts']);
export type ChatChannel = z.infer<typeof ChatChannelSchema>;

export const CHAT_MAX_LENGTH = 160;
/** Aynı oyuncunun iki mesajı arasında en az bu kadar geçmeli. */
export const CHAT_COOLDOWN_MS = 700;
/** Odada bellekte tutulan son mesaj sayısı (yeniden bağlanan kaldığı yerden okusun diye). */
export const CHAT_HISTORY = 100;

/** Satır sonları ve görünmez/yön değiştiren karakterler tek boşluğa iner. */
export const cleanChatText = (s: string) =>
  s
    .replace(/[\p{Cc}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const ChatPayload = z.object({
  /**
   * İstemcinin yazdığını sandığı kanal. Faz o sırada değiştiyse sunucu mesajı reddeder:
   * vampirin gece yazdığı cümle sabah olunca bütün köye gitmesin.
   */
  channel: ChatChannelSchema,
  text: z
    .string()
    .max(CHAT_MAX_LENGTH * 4)
    .transform(cleanChatText)
    .pipe(z.string().min(1).max(CHAT_MAX_LENGTH)),
});
export type ChatPayload = z.input<typeof ChatPayload>;
export type ChatData = z.output<typeof ChatPayload>;

export interface ChatMessage {
  /** Oda içinde artan sıra numarası */
  id: number;
  from: PlayerId;
  /** Gönderen odadan ayrılsa da adı görünsün */
  nickname: string;
  channel: ChatChannel;
  text: string;
}

export const REPORT_REASONS = ['insult', 'harassment', 'sexual', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const ReportPayload = z.object({
  playerId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
});
export type ReportPayload = z.infer<typeof ReportPayload>;

export interface ChatHistory {
  code: RoomCode;
  messages: ChatMessage[];
}
