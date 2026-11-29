import { supabase } from "../lib/supabase";

export interface AdminLog {
  id: string;
  action: "post_approved" | "post_rejected" | "review_approved" | "review_rejected" | "user_suspended" | "user_activated";
  targetId: string;
  targetType: "post" | "review" | "user";
  adminId: string;
  adminName: string;
  reason?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

type AdminLogRow = Record<string, unknown>;

function toAdminLog(row: AdminLogRow): AdminLog {
  return { ...row, timestamp: new Date(String(row.timestamp ?? "")) } as AdminLog;
}

async function updateRow(table: "posts" | "profiles" | "reviews", id: string, updates: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from(table).update({
    ...updates,
    updatedAt: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export const adminService = {
  async createAdminLog(logData: Omit<AdminLog, "id" | "timestamp">): Promise<string> {
    const { data, error } = await supabase.from("admin_logs").insert(logData).select("id").single();
    if (error) throw error;
    return data.id;
  },

  async getAdminLog(id: string): Promise<AdminLog | null> {
    const { data, error } = await supabase.from("admin_logs").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toAdminLog(data) : null;
  },

  async getAdminLogsByAdmin(adminId: string, limitCount?: number): Promise<AdminLog[]> {
    let request = supabase.from("admin_logs").select("*").eq("adminId", adminId).order("timestamp", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  async getAdminLogsByTarget(targetId: string, targetType: AdminLog["targetType"]): Promise<AdminLog[]> {
    const { data, error } = await supabase.from("admin_logs").select("*")
      .eq("targetId", targetId).eq("targetType", targetType).order("timestamp", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  async getAllAdminLogs(limitCount?: number): Promise<AdminLog[]> {
    let request = supabase.from("admin_logs").select("*").order("timestamp", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  async getAdminLogsByAction(action: string): Promise<AdminLog[]> {
    const { data, error } = await supabase.from("admin_logs").select("*")
      .eq("action", action).order("timestamp", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  async approvePost(postId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("posts", postId, { status: "approved", rejectionReason: "" });
    await this.createAdminLog({ action: "post_approved", targetId: postId, targetType: "post", adminId, adminName });
  },

  async rejectPost(postId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("posts", postId, { status: "rejected", rejectionReason: reason || "" });
    await this.createAdminLog({ action: "post_rejected", targetId: postId, targetType: "post", adminId, adminName, reason });
  },

  async approveProvider(userId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("profiles", userId, { verification_status: "approved", isVerified: true });
    await this.createAdminLog({
      action: "user_activated", targetId: userId, targetType: "user", adminId, adminName,
      metadata: { providerVerification: "approved" },
    });
  },

  async rejectProvider(userId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("profiles", userId, { verification_status: "rejected", isVerified: false });
    await this.createAdminLog({
      action: "user_suspended", targetId: userId, targetType: "user", adminId, adminName, reason,
      metadata: { providerVerification: "rejected" },
    });
  },

  async approveReview(reviewId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("reviews", reviewId, { status: "approved" });
    await this.createAdminLog({ action: "review_approved", targetId: reviewId, targetType: "review", adminId, adminName });
  },

  async rejectReview(reviewId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("reviews", reviewId, { status: "rejected" });
    await this.createAdminLog({ action: "review_rejected", targetId: reviewId, targetType: "review", adminId, adminName, reason });
  },

  async suspendUser(userId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("profiles", userId, { status: "suspended" });
    await this.createAdminLog({ action: "user_suspended", targetId: userId, targetType: "user", adminId, adminName, reason });
  },

  async activateUser(userId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("profiles", userId, { status: "active" });
    await this.createAdminLog({ action: "user_activated", targetId: userId, targetType: "user", adminId, adminName });
  },

  async getSystemStats(): Promise<{
    totalUsers: number;
    totalPosts: number;
    totalReviews: number;
    pendingPosts: number;
    approvedPosts: number;
    rejectedPosts: number;
    totalAdminActions: number;
  }> {
    const [users, posts, reviews, logs] = await Promise.all([
      supabase.from("profiles").select("id"),
      supabase.from("posts").select("id,status"),
      supabase.from("reviews").select("id"),
      supabase.from("admin_logs").select("id"),
    ]);
    for (const result of [users, posts, reviews, logs]) if (result.error) throw result.error;
    return {
      totalUsers: users.data?.length ?? 0,
      totalPosts: posts.data?.length ?? 0,
      totalReviews: reviews.data?.length ?? 0,
      pendingPosts: posts.data?.filter((post) => post.status === "pending").length ?? 0,
      approvedPosts: posts.data?.filter((post) => post.status === "approved").length ?? 0,
      rejectedPosts: posts.data?.filter((post) => post.status === "rejected").length ?? 0,
      totalAdminActions: logs.data?.length ?? 0,
    };
  },

  markPostAsViewed(postId: string): Promise<void> {
    return updateRow("posts", postId, { isAdminViewed: true, adminViewedAt: new Date().toISOString() });
  },

  markProviderAsViewed(userId: string): Promise<void> {
    return updateRow("profiles", userId, { isAdminViewed: true, adminViewedAt: new Date().toISOString() });
  },

  async getUnseenPostsCount(): Promise<number> {
    const { count, error } = await supabase.from("posts").select("id", { count: "exact", head: true })
      .eq("status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return count ?? 0;
  },

  async getUnseenProvidersCount(): Promise<number> {
    const { count, error } = await supabase.from("profiles").select("id", { count: "exact", head: true })
      .eq("role", "service_provider").eq("verification_status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return count ?? 0;
  },

  async getUnseenPosts(): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabase.from("posts").select("*").eq("status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return data ?? [];
  },

  async getUnseenProviders(): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabase.from("profiles").select("*").eq("role", "service_provider")
      .eq("verification_status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return data ?? [];
  },
};
