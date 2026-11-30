import { supabase } from "../lib/supabase";
import { notificationService } from "./notificationService";

export interface ConversationParticipant {
  name: string;
  avatar?: string | null;
  role: "seeker" | "service_provider" | "admin";
  uid?: string;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participants: Record<string, ConversationParticipant>;
  lastMessage?: string;
  lastMessageTime?: Date;
  deletedBy?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  createdAt: Date;
  readBy?: string[];
}

type Unsubscribe = () => void;
type DataRow = Record<string, unknown>;

// Converts a database value into a valid Date.
function toDate(value: unknown): Date {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === "string" || typeof value === "number" ? value : 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

// Converts a database row into a conversation.
function toConversation(row: DataRow): Conversation {
  return {
    ...row,
    participantIds: row.participantIds as string[],
    participants: row.participants as Record<string, ConversationParticipant>,
    lastMessage: row.lastMessage as string | undefined,
    deletedBy: row.deletedBy as string[] | undefined,
    lastMessageTime: toDate(row.lastMessageTime),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
  } as Conversation;
}

// Converts a database row into a message.
function toMessage(row: DataRow): Message {
  return {
    ...row,
    id: String(row.id ?? ""),
    conversationId: String(row.conversationId ?? ""),
    senderId: String(row.senderId ?? ""),
    senderName: String(row.senderName ?? ""),
    text: String(row.text ?? ""),
    readBy: row.readBy as string[] | undefined,
    createdAt: toDate(row.createdAt),
  } as Message;
}

// Sorts conversations by their latest message time.
function sortConversations(rows: Conversation[]): Conversation[] {
  return rows.sort((a, b) => (b.lastMessageTime?.getTime() ?? 0) - (a.lastMessageTime?.getTime() ?? 0));
}

// Loads messages for a conversation, optionally limiting the results.
async function loadMessages(conversationId: string, limitCount?: number): Promise<Message[]> {
  let request = supabase.from("messages").select("*").eq("conversationId", conversationId)
    .order("createdAt", { ascending: true });
  if (limitCount) request = request.limit(limitCount);
  const { data, error } = await request;
  if (error) throw error;
  return (data ?? []).map(toMessage);
}

export const messagingService = {
  // Finds an existing conversation or creates one for two users.
  async getOrCreateConversation(
    currentUserId: string,
    otherUserId: string,
    currentUserData: ConversationParticipant,
    otherUserData: ConversationParticipant
  ): Promise<string> {
    if (currentUserId === otherUserId) throw new Error("Cannot start a conversation with yourself.");
    const [id1, id2] = [currentUserId, otherUserId].sort();
    const conversationId = `${id1}_${id2}`;
    const now = new Date().toISOString();
    const { data, error } = await supabase.from("conversations").select("*").eq("id", conversationId).maybeSingle();
    if (error) throw error;

    if (data) {
      const { error: updateError } = await supabase.from("conversations").update({
        participants: {
          ...data.participants,
          [currentUserId]: currentUserData,
          [otherUserId]: otherUserData,
        },
        deletedBy: (data.deletedBy ?? []).filter((id: string) => id !== currentUserId),
        updatedAt: now,
      }).eq("id", conversationId);
      if (updateError) throw updateError;
      return conversationId;
    }

    const { error: insertError } = await supabase.from("conversations").insert({
      id: conversationId,
      participantIds: [id1, id2],
      participants: { [currentUserId]: currentUserData, [otherUserId]: otherUserData },
      lastMessage: "",
      lastMessageTime: now,
      deletedBy: [],
    });
    if (insertError) throw insertError;
    return conversationId;
  },

  // Saves a message, updates its conversation, and notifies the recipient.
  async sendMessage(
    conversationId: string,
    senderId: string,
    senderName: string,
    senderAvatar: string | undefined,
    text: string
  ): Promise<void> {
    const normalizedText = text.trim();
    if (!normalizedText) throw new Error("Message cannot be empty");
    const now = new Date().toISOString();
    const { error: messageError } = await supabase.from("messages").insert({
      conversationId,
      senderId,
      senderName,
      senderAvatar: senderAvatar ?? null,
      text: normalizedText,
      readBy: [],
    });
    if (messageError) throw messageError;

    const { data: conversation, error: conversationError } = await supabase.from("conversations")
      .select("participantIds").eq("id", conversationId).single();
    if (conversationError) throw conversationError;
    const { error: updateError } = await supabase.from("conversations").update({
      lastMessage: normalizedText,
      lastMessageTime: now,
      updatedAt: now,
      deletedBy: [],
    }).eq("id", conversationId);
    if (updateError) throw updateError;

    const recipientId = (conversation.participantIds as string[]).find((id) => id !== senderId);
    if (recipientId) {
      await notificationService.createMessageNotification(recipientId, conversationId, senderName, normalizedText);
    }
  },

  // Subscribes to new messages in a conversation.
  listenToMessages(conversationId: string, callback: (messages: Message[]) => void): Unsubscribe {
    let active = true;
    const refresh = () => {
      void loadMessages(conversationId).then((messages) => {
        if (active) callback(messages);
      }).catch((error: unknown) => console.error("Messages listener error:", error));
    };
    const channel = supabase.channel(`messages:${conversationId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "messages", filter: `conversationId=eq.${conversationId}`,
      }, refresh)
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR") console.error("Message subscription failed:", error);
      });
    refresh();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Subscribes to conversations visible to a user.
  listenToConversations(userId: string, callback: (conversations: Conversation[]) => void): Unsubscribe {
    let active = true;
    const refresh = async () => {
      const { data, error } = await supabase.from("conversations").select("*")
        .contains("participantIds", [userId]);
      if (error) throw error;
      const visible = (data ?? []).map(toConversation)
        .filter((conversation) => !(conversation.deletedBy ?? []).includes(userId));
      if (active) callback(sortConversations(visible));
    };
    const channel = supabase.channel(`conversations:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => {
        void refresh().catch((error: unknown) => console.error("Conversation listener error:", error));
      })
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR") console.error("Conversation subscription failed:", error);
      });
    void refresh().catch((error: unknown) => console.error("Failed to load conversations:", error));
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Finds a conversation by ID.
  async fetchConversation(conversationId: string): Promise<Conversation | null> {
    const { data, error } = await supabase.from("conversations").select("*").eq("id", conversationId).maybeSingle();
    if (error) throw error;
    return data ? toConversation(data) : null;
  },

  // Loads a conversation's messages.
  fetchMessages(conversationId: string, limitCount = 50): Promise<Message[]> {
    return loadMessages(conversationId, limitCount);
  },

  // Counts unread messages for each conversation.
  async getUnreadMessageCounts(userId: string, conversationIds: string[]): Promise<Record<string, number>> {
    const counts = Object.fromEntries(conversationIds.map((id) => [id, 0])) as Record<string, number>;
    if (conversationIds.length === 0) return counts;

    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("messages").select("conversationId")
        .in("conversationId", conversationIds)
        .neq("senderId", userId)
        .not("readBy", "cs", `{${userId}}`)
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;

      for (const message of data ?? []) {
        const conversationId = String(message.conversationId);
        counts[conversationId] = (counts[conversationId] ?? 0) + 1;
      }
      if ((data?.length ?? 0) < pageSize) break;
    }

    return counts;
  },

  // Adds a user to a message's read list.
  async markMessageAsRead(conversationId: string, messageId: string, userId: string): Promise<void> {
    const { data, error } = await supabase.from("messages").select("readBy")
      .eq("id", messageId).eq("conversationId", conversationId).maybeSingle();
    if (error) throw error;
    if (!data || (data.readBy as string[]).includes(userId)) return;
    const { error: updateError } = await supabase.from("messages").update({
      readBy: [...(data.readBy as string[]), userId],
    }).eq("id", messageId);
    if (updateError) throw updateError;
  },

  // Hides a conversation from one user's conversation list.
  async deleteConversationForMe(conversationId: string, userId: string): Promise<void> {
    const conversation = await this.fetchConversation(conversationId);
    if (!conversation) return;
    const deletedBy = Array.from(new Set([...(conversation.deletedBy ?? []), userId]));
    const { error } = await supabase.from("conversations").update({
      deletedBy,
      updatedAt: new Date().toISOString(),
    }).eq("id", conversationId);
    if (error) throw error;
  },

  // Permanently deletes a conversation and its messages.
  async deleteConversation(conversationId: string): Promise<void> {
    const { error: messageError } = await supabase.from("messages").delete().eq("conversationId", conversationId);
    if (messageError) throw messageError;
    const { error } = await supabase.from("conversations").delete().eq("id", conversationId);
    if (error) throw error;
  },
};
