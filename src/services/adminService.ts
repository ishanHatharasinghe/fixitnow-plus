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

// Converts a database row into an admin log.
function toAdminLog(row: AdminLogRow): AdminLog {
  return { ...row, timestamp: new Date(String(row.timestamp ?? "")) } as AdminLog;
}

// Updates a record and refreshes its update timestamp.
async function updateRow(table: "posts" | "profiles" | "reviews", id: string, updates: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from(table).update({
    ...updates,
    updatedAt: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export const adminService = {
  // Saves an admin action and returns its ID.
  async createAdminLog(logData: Omit<AdminLog, "id" | "timestamp">): Promise<string> {
    const { data, error } = await supabase.from("admin_logs").insert(logData).select("id").single();
    if (error) throw error;
    return data.id;
  },

  // Finds an admin log by ID.
  async getAdminLog(id: string): Promise<AdminLog | null> {
    const { data, error } = await supabase.from("admin_logs").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toAdminLog(data) : null;
  },

  // Lists recent actions performed by an admin.
  async getAdminLogsByAdmin(adminId: string, limitCount?: number): Promise<AdminLog[]> {
    let request = supabase.from("admin_logs").select("*").eq("adminId", adminId).order("timestamp", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  // Lists actions recorded for a specific target.
  async getAdminLogsByTarget(targetId: string, targetType: AdminLog["targetType"]): Promise<AdminLog[]> {
    const { data, error } = await supabase.from("admin_logs").select("*")
      .eq("targetId", targetId).eq("targetType", targetType).order("timestamp", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  // Lists recent admin actions.
  async getAllAdminLogs(limitCount?: number): Promise<AdminLog[]> {
    let request = supabase.from("admin_logs").select("*").order("timestamp", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  // Lists admin actions with a matching action type.
  async getAdminLogsByAction(action: string): Promise<AdminLog[]> {
    const { data, error } = await supabase.from("admin_logs").select("*")
      .eq("action", action).order("timestamp", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toAdminLog);
  },

  // Approves a post and records the action.
  async approvePost(postId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("posts", postId, { status: "approved", rejectionReason: "" });
    await this.createAdminLog({ action: "post_approved", targetId: postId, targetType: "post", adminId, adminName });
  },

  // Rejects a post and records the reason.
  async rejectPost(postId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("posts", postId, { status: "rejected", rejectionReason: reason || "" });
    await this.createAdminLog({ action: "post_rejected", targetId: postId, targetType: "post", adminId, adminName, reason });
  },

  // Approves a provider's verification and records the action.
  async approveProvider(userId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("profiles", userId, { verification_status: "approved", isVerified: true });
    await this.createAdminLog({
      action: "user_activated", targetId: userId, targetType: "user", adminId, adminName,
      metadata: { providerVerification: "approved" },
    });
  },

  // Rejects a provider's verification and records the reason.
  async rejectProvider(userId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("profiles", userId, { verification_status: "rejected", isVerified: false });
    await this.createAdminLog({
      action: "user_suspended", targetId: userId, targetType: "user", adminId, adminName, reason,
      metadata: { providerVerification: "rejected" },
    });
  },

  // Approves a review and records the action.
  async approveReview(reviewId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("reviews", reviewId, { status: "approved" });
    await this.createAdminLog({ action: "review_approved", targetId: reviewId, targetType: "review", adminId, adminName });
  },

  // Rejects a review and records the reason.
  async rejectReview(reviewId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("reviews", reviewId, { status: "rejected" });
    await this.createAdminLog({ action: "review_rejected", targetId: reviewId, targetType: "review", adminId, adminName, reason });
  },

  // Suspends a user and records the reason.
  async suspendUser(userId: string, adminId: string, adminName: string, reason?: string): Promise<void> {
    await updateRow("profiles", userId, { status: "suspended" });
    await this.createAdminLog({ action: "user_suspended", targetId: userId, targetType: "user", adminId, adminName, reason });
  },

  // Activates a user and records the action.
  async activateUser(userId: string, adminId: string, adminName: string): Promise<void> {
    await updateRow("profiles", userId, { status: "active" });
    await this.createAdminLog({ action: "user_activated", targetId: userId, targetType: "user", adminId, adminName });
  },

  // Counts users, posts, reviews, and admin actions.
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

  // Marks a post as viewed by an admin.
  markPostAsViewed(postId: string): Promise<void> {
    return updateRow("posts", postId, { isAdminViewed: true, adminViewedAt: new Date().toISOString() });
  },

  // Marks a provider as viewed by an admin.
  markProviderAsViewed(userId: string): Promise<void> {
    return updateRow("profiles", userId, { isAdminViewed: true, adminViewedAt: new Date().toISOString() });
  },

  // Counts pending posts that admins have not viewed.
  async getUnseenPostsCount(): Promise<number> {
    const { count, error } = await supabase.from("posts").select("id", { count: "exact", head: true })
      .eq("status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return count ?? 0;
  },

  // Counts pending provider verifications that admins have not viewed.
  async getUnseenProvidersCount(): Promise<number> {
    const { count, error } = await supabase.from("profiles").select("id", { count: "exact", head: true })
      .eq("role", "service_provider").eq("verification_status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return count ?? 0;
  },

  // Lists pending posts that admins have not viewed.
  async getUnseenPosts(): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabase.from("posts").select("*").eq("status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return data ?? [];
  },

  // Lists pending providers that admins have not viewed.
  async getUnseenProviders(): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabase.from("profiles").select("*").eq("role", "service_provider")
      .eq("verification_status", "pending").eq("isAdminViewed", false);
    if (error) throw error;
    return data ?? [];
  },
};
