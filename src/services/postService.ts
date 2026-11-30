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

// Converts a database value into a valid Date.
function toDate(value: unknown): Date {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === "string" || typeof value === "number" ? value : 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

// Converts a database row into a post.
function toPost(row: PostRow): Post {
  return {
    ...row,
    id: String(row.id ?? ""),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
    adminViewedAt: row.adminViewedAt ? toDate(row.adminViewedAt) : null,
  } as Post;
}

// Sorts posts from newest to oldest.
function sortNewest(posts: Post[]): Post[] {
  return posts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export const postService = {
  // Creates a post and returns its ID.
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

  // Finds a post by ID.
  async getPost(id: string): Promise<Post | null> {
    const { data, error } = await supabase.from("posts").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toPost(data) : null;
  },

  // Lists posts created by a provider.
  async getPostsByServiceProvider(serviceProviderId: string): Promise<Post[]> {
    const { data, error } = await supabase.from("posts").select("*").eq("serviceProviderId", serviceProviderId);
    if (error) throw error;
    return sortNewest((data ?? []).map(toPost));
  },

  // Lists posts with a matching status.
  async getPostsByStatus(status: Post["status"], limitCount = 100): Promise<Post[]> {
    const { data, error } = await supabase.from("posts").select("*")
      .eq("status", status)
      .order("createdAt", { ascending: false })
      .limit(limitCount);
    if (error) throw error;
    return sortNewest((data ?? []).map(toPost));
  },

  // Lists posts awaiting moderation.
  getPendingPosts(): Promise<Post[]> {
    return this.getPostsByStatus("pending");
  },

  // Lists approved posts.
  getApprovedPosts(limitCount = 100): Promise<Post[]> {
    return this.getPostsByStatus("approved", limitCount);
  },

  // Subscribes to posts created by a provider.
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

  // Subscribes to posts with a matching status.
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

  // Subscribes to all posts.
  subscribeToAllPosts(callback: (posts: Post[]) => void, limitCount?: number): Unsubscribe {
    return this.subscribeToPosts(
      "posts:all",
      undefined,
      (posts) => limitCount ? posts.slice(0, limitCount) : posts,
      callback
    );
  },

  // Loads all posts, optionally limiting the results.
  async getAllPosts(limitCount?: number): Promise<Post[]> {
    let request = supabase.from("posts").select("*").order("createdAt", { ascending: false });
    if (limitCount) request = request.limit(limitCount);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []).map(toPost);
  },

  // Searches approved posts using the supplied keywords.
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

  // Lists approved posts in a category.
  async getPostsByCategory(category: string): Promise<Post[]> {
    const approved = await this.getApprovedPosts();
    return approved.filter((post) => post.category === category);
  },

  // Updates a post while protecting its owner and creation date.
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

  // Approves a post.
  approvePost(postId: string): Promise<void> {
    return this.updatePost(postId, { status: "approved", rejectionReason: "" });
  },

  // Rejects a post and saves the reason.
  rejectPost(postId: string, reason: string): Promise<void> {
    return this.updatePost(postId, { status: "rejected", rejectionReason: reason });
  },

  // Updates a post and sends it back for approval.
  async updatePostAndResubmit(postId: string, updates: Partial<Post>): Promise<void> {
    await this.updatePost(postId, {
      ...updates,
      status: "pending",
      rejectionReason: "",
    });
  },

  // Deletes a post.
  async deletePost(id: string): Promise<void> {
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) throw error;
  },

  // Subscribes to post updates and applies the requested filter.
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
