import { supabase } from "../lib/supabase";

export interface Post {
  id: string;
  title: string;
  category: string;
  specializations?: string;
  location: string;
  specificCities?: string;
  travelDistance?: string;
  pricingModel?: string;
  description?: string;
  keywords?: string;
  checklist: string[];
  clientMaterials: string;
  timeFromHour: string;
  timeFromAmPm: string;
  timeToHour: string;
  timeToAmPm: string;
  availableDays: string[];
  startingPrice?: string;
  inspectionFee?: string;
  emergency: string;
  ownerName: string;
  ownerAddress?: string;
  nic?: string;
  mobile: string;
  email: string;
  images: string[];
  pdf?: string;
  status: "pending" | "approved" | "rejected" | "draft";
  serviceProviderId: string;
  createdAt: Date;
  updatedAt: Date;
  rejectionReason?: string;
  isAdminViewed?: boolean;
  adminViewedAt?: Date | null;
}

type PostRow = Record<string, unknown>;
type Unsubscribe = () => void;

function toDate(value: unknown): Date {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === "string" || typeof value === "number" ? value : 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function toPost(row: PostRow): Post {
  return {
    ...row,
    id: String(row.id ?? ""),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
    adminViewedAt: row.adminViewedAt ? toDate(row.adminViewedAt) : null,
  } as Post;
}

function sortNewest(posts: Post[]): Post[] {
  return posts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export const postService = {
  async createPost(
    postData: Omit<Post, "id" | "createdAt" | "updatedAt" | "status" | "rejectionReason">
  ): Promise<string> {
    const { data, error } = await supabase.from("posts").insert({
      ...postData,
      images: postData.images ?? [],
      pdf: postData.pdf ?? "",
      status: "pending",
      rejectionReason: "",
    }).select("id").single();
    if (error) throw error;
    return data.id;
  },

  async getPost(id: string): Promise<Post | null> {
    const { data, error } = await supabase.from("posts").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toPost(data) : null;
  },

  async getPostsByServiceProvider(serviceProviderId: string): Promise<Post[]> {
    const { data, error } = await supabase.from("posts").select("*").eq("serviceProviderId", serviceProviderId);
    if (error) throw error;
    return sortNewest((data ?? []).map(toPost));
  },

  async getPostsByStatus(status: Post["status"], limitCount = 100): Promise<Post[]> {
    const { data, error } = await supabase.from("posts").select("*")
      .eq("status", status)
      .order("createdAt", { ascending: false })
      .limit(limitCount);
    if (error) throw error;
    return sortNewest((data ?? []).map(toPost));
  },

  getPendingPosts(): Promise<Post[]> {
    return this.getPostsByStatus("pending");
  },

  getApprovedPosts(limitCount = 100): Promise<Post[]> {
    return this.getPostsByStatus("approved", limitCount);
  },

  subscribeToPostsByServiceProvider(
    serviceProviderId: string,
    callback: (posts: Post[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    return this.subscribeToPosts(
      `posts:provider:${serviceProviderId}`,
      `serviceProviderId=eq.${serviceProviderId}`,
      (posts) => posts.filter((post) => post.serviceProviderId === serviceProviderId),
      callback,
      onError
    );
  },

  subscribeToPostsByStatus(
    status: Post["status"],
    callback: (posts: Post[]) => void,
    limitCount = 100,
    onError?: (error: Error) => void
  ): Unsubscribe {
    return this.subscribeToPosts(
      `posts:status:${status}`,
      undefined,
      (posts) => posts.filter((post) => post.status === status).slice(0, limitCount),
      callback,
      onError
    );
  },

  subscribeToAllPosts(callback: (posts: Post[]) => void, limitCount?: number): Unsubscribe {
    return this.subscribeToPosts(
      "posts:all",
      undefined,
      (posts) => limitCount ? posts.slice(0, limitCount) : posts,
      callback
    );
  },

  async getAllPosts(limitCount?: number): Promise<Post[]> {
    let request = supabase.from("posts").select("*").order("createdAt", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toPost);
  },

  async searchPosts(keywords: string): Promise<Post[]> {
    const approved = await this.getApprovedPosts();
    const terms = keywords.toLowerCase().split(" ").filter(Boolean);
    return approved.filter((post) => {
      const haystack = [
        post.title, post.category, post.description, post.keywords,
        post.location, post.specificCities,
      ].join(" ").toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  },

  async getPostsByCategory(category: string): Promise<Post[]> {
    const approved = await this.getApprovedPosts();
    return approved.filter((post) => post.category === category);
  },

  async updatePost(id: string, updates: Partial<Post>): Promise<void> {
    const safeUpdates = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.createdAt;
    delete safeUpdates.serviceProviderId;
    const { error } = await supabase.from("posts").update({
      ...safeUpdates,
      updatedAt: new Date().toISOString(),
    }).eq("id", id);
    if (error) throw error;
  },

  approvePost(postId: string): Promise<void> {
    return this.updatePost(postId, { status: "approved", rejectionReason: "" });
  },

  rejectPost(postId: string, reason: string): Promise<void> {
    return this.updatePost(postId, { status: "rejected", rejectionReason: reason });
  },

  async updatePostAndResubmit(postId: string, updates: Partial<Post>): Promise<void> {
    await this.updatePost(postId, {
      ...updates,
      status: "pending",
      rejectionReason: "",
    });
  },

  async deletePost(id: string): Promise<void> {
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) throw error;
  },

  subscribeToPosts(
    channelName: string,
    filter: string | undefined,
    selectPosts: (posts: Post[]) => Post[],
    callback: (posts: Post[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    let active = true;
    const channel = supabase.channel(channelName).on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "posts",
      ...(filter ? { filter } : {}),
    }, () => {
      void this.getAllPosts().then((posts) => {
        if (active) callback(selectPosts(posts));
      }).catch((error: Error) => {
        if (active) onError?.(error);
      });
    }).subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        onError?.(error ?? new Error(`Posts subscription ${status.toLowerCase()}`));
      }
    });

    void this.getAllPosts().then((posts) => {
      if (active) callback(selectPosts(posts));
    }).catch((error: Error) => {
      if (active) onError?.(error);
    });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },
};
