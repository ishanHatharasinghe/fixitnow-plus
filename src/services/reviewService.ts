import { supabase } from "../lib/supabase";

export interface Review {
  id: string;
  serviceProviderId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerAvatar?: string;
  rating: number;
  comment: string;
  helpful?: number;
  likes?: number;
  likedBy?: string[];
  createdAt: Date | string;
  updatedAt: Date | string;
  isVerified?: boolean;
  status?: "active" | "deleted" | "flagged" | "approved" | "rejected";
}

export type UserRole = "service_provider" | "admin" | "seeker";
type ReviewRow = Record<string, unknown>;
type Unsubscribe = () => void;

export class ReviewAuthorizationError extends Error {
  // Creates an authorization error with a readable message.
  constructor(message: string) {
    super(message);
    this.name = "ReviewAuthorizationError";
  }
}

// Converts a database row into a review.
function toReview(row: ReviewRow): Review {
  return {
    ...row,
    id: String(row.id ?? ""),
    createdAt: new Date(String(row.createdAt ?? "")),
    updatedAt: new Date(String(row.updatedAt ?? "")),
  } as Review;
}

// Sorts reviews from newest to oldest.
function sortNewest(reviews: Review[]): Review[] {
  return reviews.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

// Loads approved or active reviews for a provider.
async function fetchProviderReviews(serviceProviderId: string): Promise<Review[]> {
  const { data, error } = await supabase.from("reviews").select("*")
    .eq("serviceProviderId", serviceProviderId).in("status", ["active", "approved"]);
  if (error) throw error;
  return sortNewest((data ?? []).map(toReview));
}

export const reviewService = {
  // Creates a review after validating its rating and comment.
  async createReview(
    reviewData: Omit<Review, "id" | "helpful" | "createdAt" | "updatedAt" | "status">
  ): Promise<{ id: string; message: string }> {
    if (reviewData.reviewerId === reviewData.serviceProviderId) throw new Error("Cannot review own profile");
    if (reviewData.rating < 1 || reviewData.rating > 5) throw new Error("Rating must be between 1 and 5");
    if (!reviewData.comment?.trim()) throw new Error("Review comment cannot be empty");

    const { data, error } = await supabase.from("reviews").insert({
      ...reviewData,
      comment: reviewData.comment.trim(),
      helpful: 0,
      likes: 0,
      likedBy: [],
      status: "active",
    }).select("id").single();
    if (error) throw error;
    return { id: data.id, message: "Review created successfully" };
  },

  // Finds a review by ID.
  async getReview(id: string): Promise<Review | null> {
    const { data, error } = await supabase.from("reviews").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toReview(data) : null;
  },

  // Updates a review after checking the user's permission.
  async updateReview(
    id: string,
    currentUserId: string,
    userRole: UserRole,
    updates: Partial<Review>
  ): Promise<{ success: boolean; message: string }> {
    const review = await this.getReview(id);
    if (!review) throw new Error("Review not found");
    if (userRole !== "admin" && currentUserId !== review.reviewerId) {
      throw new ReviewAuthorizationError("You do not have permission to update this review");
    }

    const safeUpdates: Partial<Pick<Review, "comment" | "rating">> = {};
    if (updates.comment !== undefined) safeUpdates.comment = updates.comment.trim();
    if (updates.rating !== undefined) safeUpdates.rating = updates.rating;
    if (safeUpdates.comment !== undefined && !safeUpdates.comment) {
      throw new Error("Review comment cannot be empty");
    }
    if (safeUpdates.rating !== undefined && (safeUpdates.rating < 1 || safeUpdates.rating > 5)) {
      throw new Error("Rating must be between 1 and 5");
    }
    const { error } = await supabase.from("reviews").update({
      ...safeUpdates,
      updatedAt: new Date().toISOString(),
    }).eq("id", id);
    if (error) throw error;
    return { success: true, message: "Review updated successfully" };
  },

  // Deletes a review after checking the user's permission.
  async deleteReview(
    reviewId: string,
    currentUserId: string,
    userRole: UserRole
  ): Promise<{ success: boolean; message: string }> {
    const review = await this.getReview(reviewId);
    if (!review) throw new Error("Review not found or already deleted");
    const authorized = userRole === "admin"
      || (userRole === "service_provider" && review.serviceProviderId === currentUserId)
      || review.reviewerId === currentUserId;
    if (!authorized) throw new ReviewAuthorizationError("Unauthorized: You do not have permission to delete this review");

    const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
    if (error) throw error;
    return { success: true, message: "Review deleted successfully" };
  },

  // Lists reviews written by a user.
  async getReviewsByReviewer(reviewerId: string): Promise<Review[]> {
    const { data, error } = await supabase.from("reviews").select("*").eq("reviewerId", reviewerId);
    if (error) throw error;
    return sortNewest((data ?? []).map(toReview));
  },

  // Calculates a provider's average review rating.
  async getAverageRating(serviceProviderId: string): Promise<number> {
    const reviews = await fetchProviderReviews(serviceProviderId);
    if (!reviews.length) return 0;
    return Math.round(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length * 10) / 10;
  },

  // Counts provider reviews and groups them by rating.
  async getReviewStats(serviceProviderId: string): Promise<{
    totalReviews: number;
    averageRating: number;
    ratingDistribution: Record<number, number>;
  }> {
    const reviews = await fetchProviderReviews(serviceProviderId);
    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    reviews.forEach(({ rating }) => { ratingDistribution[rating] = (ratingDistribution[rating] || 0) + 1; });
    const averageRating = reviews.length
      ? Math.round(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length * 10) / 10
      : 0;
    return { totalReviews: reviews.length, averageRating, ratingDistribution };
  },

  // Checks whether a user has reviewed a provider.
  async hasUserReviewedServiceProvider(reviewerId: string, serviceProviderId: string): Promise<boolean> {
    const { data, error } = await supabase.from("reviews").select("id").eq("reviewerId", reviewerId)
      .eq("serviceProviderId", serviceProviderId).in("status", ["active", "approved"]).limit(1);
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  },

  // Subscribes to reviews for a provider.
  subscribeToReviewsByServiceProvider(
    serviceProviderId: string,
    callback: (reviews: Review[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    let active = true;
    const reportError = (error: unknown) => {
      if (!active) return;
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      if (onError) onError(normalizedError);
      else console.error("Failed to load provider reviews:", normalizedError);
    };
    const refresh = () => {
      void fetchProviderReviews(serviceProviderId).then((reviews) => {
        if (active) callback(reviews);
      }).catch(reportError);
    };
    const channel = supabase.channel(`reviews:provider:${serviceProviderId}:${crypto.randomUUID()}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "reviews",
        filter: `serviceProviderId=eq.${serviceProviderId}`,
      }, refresh)
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportError(error ?? new Error(`Reviews subscription ${status.toLowerCase()}`));
        }
      });
    refresh();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Lists active or approved reviews for a provider.
  getReviewsByServiceProvider(serviceProviderId: string): Promise<Review[]> {
    return fetchProviderReviews(serviceProviderId);
  },

  // Finds a user's review for a provider.
  async getUserReviewForServiceProvider(reviewerId: string, serviceProviderId: string): Promise<Review | null> {
    const { data, error } = await supabase.from("reviews").select("*").eq("reviewerId", reviewerId)
      .eq("serviceProviderId", serviceProviderId).in("status", ["active", "approved"]).limit(1).maybeSingle();
    if (error) throw error;
    return data ? toReview(data) : null;
  },

  // Increases a review's helpful count.
  async incrementHelpful(reviewId: string): Promise<void> {
    const review = await this.getReview(reviewId);
    if (!review) return;
    const { error } = await supabase.from("reviews").update({
      helpful: (review.helpful ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    }).eq("id", reviewId);
    if (error) throw error;
  },

  // Adds or removes a user's reaction to a review.
  async toggleReaction(reviewId: string, userId: string): Promise<{ liked: boolean; count: number }> {
    const review = await this.getReview(reviewId);
    if (!review) throw new Error("Review not found");
    const likedBy = review.likedBy ?? [];
    const liked = !likedBy.includes(userId);
    const updatedLikedBy = liked ? [...likedBy, userId] : likedBy.filter((id) => id !== userId);
    const { error } = await supabase.from("reviews").update({
      likedBy: updatedLikedBy,
      likes: updatedLikedBy.length,
      updatedAt: new Date().toISOString(),
    }).eq("id", reviewId);
    if (error) throw error;
    return { liked, count: updatedLikedBy.length };
  },

  // Checks whether a user reacted to a review.
  async hasUserReacted(reviewId: string, userId: string): Promise<boolean> {
    const review = await this.getReview(reviewId);
    return review?.likedBy?.includes(userId) ?? false;
  },

  // Deletes all reviews for a provider after checking permissions.
  async deleteAllReviewsByServiceProvider(
    serviceProviderId: string,
    currentUserId: string,
    userRole: UserRole
  ): Promise<{ success: boolean; message: string; deletedCount: number }> {
    if (userRole === "service_provider" && currentUserId !== serviceProviderId) {
      throw new ReviewAuthorizationError("You do not have permission to delete these reviews");
    }
    if (userRole !== "admin" && userRole !== "service_provider") {
      throw new ReviewAuthorizationError("Only service providers and admins can delete reviews");
    }

    const { data, error } = await supabase.from("reviews").delete().eq("serviceProviderId", serviceProviderId).select("id");
    if (error) throw error;
    const deletedCount = data?.length ?? 0;
    return { success: true, message: `Successfully deleted ${deletedCount} review(s)`, deletedCount };
  },
};
