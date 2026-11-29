import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { reviewService } from "../services/reviewService";
import { postService } from "../services/postService";
import { userService } from "../services/userService";
import MessageButton from "../Components/MessageButton";
import ReviewsList from "../Components/ReviewsList";
import { bookingService } from "../services/bookingService";
import { notificationService } from "../services/notificationService";
import BookingCalendar from "../Components/BookingCalendar";
import ImagePreviewModal from "../Components/ImagePreviewModal";
import {
  MapPin,
  Phone,
  Mail,
  Heart,
  User,
  X,
  List,
  Star,
  ChevronLeft,
  Loader,
  MoreVertical,
  Edit,
  Trash2,
  GraduationCap,
  Award,
  Briefcase,
  FolderOpen,
  Link2,
  ExternalLink,
  FileText,
} from "lucide-react";
import DeleteConfirmationModal from "../Components/DeleteConfirmationModal";

// ─── Types ────────────────────────────────────────────────────────────────────

type ProfileTab = "about" | "posts" | "reviews";

// ─── Cover Image ──────────────────────────────────────────────────────────────

const COVER_IMG =
  "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=1200&q=80";

// ─── Bulletproof date converter ───────────────────────────────────────────────

function toDateSafe(value: any): Date {
  if (!value) return new Date(0);
  if (typeof value?.toDate === "function") {
    try {
      return value.toDate();
    } catch {
      return new Date(0);
    }
  }
  if (value instanceof Date) return isNaN(value.getTime()) ? new Date(0) : value;
  if (typeof value === "object" && typeof value.seconds === "number") {
    return new Date(value.seconds * 1000);
  }
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return isNaN(d.getTime()) ? new Date(0) : d;
  }
  return new Date(0);
}

// ─── Helper: Retry failed requests ────────────────────────────────────────────

/**
 * Retry a failed operation with exponential backoff.
 * Useful for handling transient network errors.
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  initialDelayMs = 500
): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      console.warn(
        `[PublicProfile] Attempt ${attempt + 1}/${maxRetries} failed:`,
        err
      );
      if (attempt < maxRetries - 1) {
        const delayMs = initialDelayMs * Math.pow(2, attempt);
        console.log(`[PublicProfile] Retrying in ${delayMs}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

// ─── Supabase-backed fetchers ─────────────────────────────────────────────────

/**
 * Fetch a single user document safely with robust fallbacks.
 * Maps profile image fields so the profile image always resolves correctly.
 * Also provides fallback values for email, phone, and other fields.
 */
async function fetchUserDoc(uid: string): Promise<any | null> {
  try {
    const data = await userService.getUser(uid);
    if (!data) {
      console.warn("[PublicProfile] No user doc found for uid:", uid);
      return null;
    }
    const profileImage = data.profilePicture || data.photoURL || "";
    const email = data.email || "";
    const phone = data.phoneNumber || "";
    
    return {
      ...data,
      uid: data.uid,
      profilePicture: profileImage,
      photoURL: profileImage,
      email: email || "",
      phoneNumber: phone || "",
      phone: phone || "",
      bio: data.bio || "",
      address: data.address || "",
      availableServices: Array.isArray(data.availableServices) 
        ? data.availableServices 
        : Array.isArray(data.services) 
        ? data.services 
        : [],
      services: Array.isArray(data.services) 
        ? data.services 
        : Array.isArray(data.availableServices) 
        ? data.availableServices 
        : [],
    };
  } catch (err) {
    console.error("[PublicProfile] fetchUserDoc error:", err);
    throw err;
  }
}

/**
 * Fetch posts for a service provider.
 *
 * FIX: Removed the second `where("status", "==", "approved")` clause.
 * The service filters approved posts after loading a provider's posts.
 */
async function fetchProviderPosts(serviceProviderId: string): Promise<any[]> {
  const posts = await postService.getPostsByServiceProvider(serviceProviderId);
  return posts.filter((post) => post.status === "approved");
}

/** Fetch reviews for a service provider */
async function fetchReviews(serviceProviderId: string): Promise<any[]> {
  return reviewService.getReviewsByServiceProvider(serviceProviderId);
}

/** Submit a new review through the review service */
async function submitReview(payload: {
  serviceProviderId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerAvatar: string;
  comment: string;
  rating: number;
}): Promise<void> {
  await reviewService.createReview({
    ...payload,
    likes: 0,
    likedBy: [],
  });
}

// ─── Full Details Modal ───────────────────────────────────────────────────────

const FullDetailsModal = ({
  card,
  onClose,
}: {
  card: any;
  onClose: () => void;
}) => {
  const [activeImg, setActiveImg] = useState(0);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const details = [
    {
      label: "Included Services Checklist",
      value: Array.isArray(card.checklist)
        ? card.checklist.join(", ")
        : card.includedServices || "Not specified",
    },
    {
      label: "Requirement of Client Provided Materials",
      value: card.clientMaterials || "Not specified",
    },
    { label: "Pricing Model", value: card.pricingModel || "Not specified" },
    {
      label: "Starting Price",
      value: card.startingPrice
        ? `LKR ${Number(card.startingPrice).toLocaleString()}`
        : "Not specified",
    },
    {
      label: "Inspection Fee",
      value: card.inspectionFee
        ? `LKR ${Number(card.inspectionFee).toLocaleString()}`
        : "Not specified",
    },
    {
      label: "Specific Cities",
      value: card.specificCities || "Not specified",
    },
    {
      label: "Maximum Travel Distance",
      value: card.travelDistance || "Not specified",
    },
    {
      label: "Available Days",
      value: Array.isArray(card.availableDays)
        ? card.availableDays.join(", ")
        : card.availableDays || "Not specified",
    },
    {
      label: "Available Hours",
      value: card.timeFromHour
        ? `${card.timeFromHour}:00 ${card.timeFromAmPm} – ${card.timeToHour}:00 ${card.timeToAmPm}`
        : card.availableHours || "Not specified",
    },
    {
      label: "Emergency Availability",
      value: card.emergency || "Not specified",
    },
  ];

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-[#0072D1]/30 overflow-hidden max-h-[90vh] flex flex-col">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-gray-100 hover:bg-red-100 hover:text-red-500 flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="overflow-y-auto flex-1 p-6 md:p-8">
          <h2 className="font-black text-gray-900 text-xl md:text-2xl leading-tight mb-1 pr-8">
            {card.title}
          </h2>
          <div className="flex items-center gap-1.5 text-gray-400 mb-5">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-sm font-medium">{card.location}</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6 md:gap-8">
            {/* Images */}
            <div className="w-full md:w-[52%] flex-shrink-0">
              <div className="relative rounded-2xl overflow-hidden bg-gray-100">
                {card.images && card.images.length > 0 ? (
                  <>
                    <img
                      src={card.images[activeImg]}
                      alt={card.title}
                      onClick={() => setPreviewImageIndex(activeImg)}
                      className="w-full h-56 cursor-zoom-in object-cover md:h-[360px]"
                    />
                    {card.images.length > 1 && (
                      <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2">
                        {card.images.map((_: any, i: number) => (
                          <button
                            key={i}
                            onClick={() => setActiveImg(i)}
                            className={`rounded-full transition-all duration-200 ${
                              i === activeImg
                                ? "bg-[#0072D1] w-5 h-2.5"
                                : "bg-gray-400/70 w-2.5 h-2.5 hover:bg-gray-600"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-56 md:h-[360px] flex items-center justify-center">
                    <span className="text-sm text-gray-400">
                      No images uploaded
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-5">
                <div className="flex items-center gap-2 mb-2">
                  <List className="w-4 h-4 text-gray-600" />
                  <h3 className="font-black text-gray-800 text-base">
                    Details
                  </h3>
                </div>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {card.description}
                </p>
              </div>
            </div>

            {/* Info rows */}
            <div className="flex-1 min-w-0">
              <div className="space-y-3">
                {details.map(({ label, value }) => (
                  <p key={label} className="text-sm text-gray-900 leading-snug">
                    <span className="font-black">{label}: </span>
                    <span className="font-normal text-gray-700">{value}</span>
                  </p>
                ))}
              </div>
              <div className="mt-6 pt-5 border-t border-gray-100">
                <div className="flex flex-wrap items-center gap-5 mb-4">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                    <Phone className="w-3.5 h-3.5 text-gray-400" />
                    +94 {card.mobile || card.phone || "—"}
                  </span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                    <Mail className="w-3.5 h-3.5 text-gray-400" />
                    {card.email || "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <ImagePreviewModal
      key={previewImageIndex ?? "closed"}
      images={card.images.filter(Boolean)}
      selectedIndex={previewImageIndex}
      alt={card.title || "Post image"}
      onClose={() => setPreviewImageIndex(null)}
    />
    </>
  );
};

// ─── Post Card ────────────────────────────────────────────────────────────────

const PostCard = ({
  post,
  onViewDetails,
}: {
  post: any;
  onViewDetails: (post: any) => void;
}) => (
  <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
    <div className="relative">
      {post.images && post.images.length > 0 ? (
        <img
          src={post.images[0]}
          alt={post.title}
          className="w-full h-44 object-cover"
        />
      ) : (
        <div className="w-full h-44 bg-gray-100 flex items-center justify-center">
          <span className="text-sm text-gray-400">No image</span>
        </div>
      )}
      <span className="absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded-full shadow-sm bg-green-100 text-green-800">
        Available
      </span>
    </div>
    <div className="p-4 border-x border-b border-[#FF5A00]/30 rounded-b-2xl">
      <h3 className="font-black text-gray-900 text-base leading-snug mb-1">
        {post.title}
      </h3>
      <div className="flex items-center gap-1 text-gray-400 text-xs mb-2">
        <MapPin className="w-3 h-3 flex-shrink-0" />
        <span>{post.location}</span>
      </div>
      <p className="text-gray-500 text-xs leading-relaxed mb-3 line-clamp-3">
        {post.description || "No description provided"}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 mb-4">
        <span className="flex items-center gap-1">
          <Phone className="w-3 h-3" />
          +94 {post.mobile}
        </span>
        <span className="flex items-center gap-1">
          <Mail className="w-3 h-3" />
          {post.email}
        </span>
      </div>
      <button
        onClick={() => onViewDetails(post)}
        className="relative overflow-hidden w-full bg-[#FF5A00] text-white font-bold text-xs py-2.5 rounded-lg transition-all duration-300 hover:bg-black hover:scale-105 group"
      >
        <span className="relative z-10">View Full Details</span>
        <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
      </button>
    </div>
  </div>
);

// ─── Review Card ──────────────────────────────────────────────────────────────

const ReviewCard = ({ 
  review, 
  currentUserId, 
  userRole, 
  onEdit, 
  onDelete 
}: { 
  review: any; 
  currentUserId?: string; 
  userRole?: string;
  onEdit?: (review: any) => void;
  onDelete?: (review: any) => void;
}) => {
  const name = review.reviewerName || review.reviewer || "Anonymous";
  // Normalize avatar field - check multiple possible field names
  const avatar = review.reviewerAvatar || review.avatar || review.photoURL || review.profilePicture || review.image || "";
  const text = review.comment || review.text || "";
  const time =
    review.createdAt instanceof Date
      ? review.createdAt.toLocaleDateString()
      : review.time || "";

  // Reaction state
  const [isReacting, setIsReacting] = useState(false);
  const [userHasReacted, setUserHasReacted] = useState(false);
  const [likeCount, setLikeCount] = useState(review.likes || 0);
  
  // Actions menu state
  const [showActions, setShowActions] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const isAuthenticated = !!currentUserId;

  // Permission checks
  const isReviewAuthor = isAuthenticated && review.reviewerId === currentUserId;
  const canEdit = isReviewAuthor && (userRole === "seeker" || userRole === "admin");
  const canDelete = isReviewAuthor || userRole === "service_provider" || userRole === "admin";
  const showActionsMenu = canEdit || canDelete;

  // Check if user has already reacted to this review
  useEffect(() => {
    if (!isAuthenticated || !review.id) return;

    let cancelled = false;

    const checkReaction = async () => {
      try {
        const hasReacted = await reviewService.hasUserReacted(review.id, currentUserId);
        if (!cancelled) setUserHasReacted(hasReacted);
      } catch (err) {
        console.error("Error checking reaction:", err);
      }
    };

    checkReaction();
    return () => { cancelled = true; };
  }, [review.id, currentUserId, isAuthenticated]);

  // Toggle reaction (like/unlike)
  const handleToggleReaction = async () => {
    if (!isAuthenticated || isReacting) return;

    // Optimistic update
    const optimisticReacted = !userHasReacted;
    const optimisticCount = optimisticReacted ? likeCount + 1 : likeCount - 1;
    setUserHasReacted(optimisticReacted);
    setLikeCount(Math.max(0, optimisticCount));

    setIsReacting(true);
    try {
      const result = await reviewService.toggleReaction(review.id, currentUserId);
      // Confirm with server truth
      setUserHasReacted(result.liked);
      setLikeCount(result.count);
    } catch (err) {
      // Roll back optimistic update on failure
      setUserHasReacted(!optimisticReacted);
      setLikeCount(likeCount);
      console.error("Error toggling reaction:", err);
    } finally {
      setIsReacting(false);
    }
  };

  const handleDelete = async (reason?: string) => {
    if (onDelete) {
      await onDelete({ ...review, deletionReason: reason });
    }
    setShowDeleteModal(false);
  };

  const handleEdit = () => {
    if (onEdit) {
      onEdit(review);
    }
    setShowActions(false);
  };

  // State for handling image load errors
  const [imageError, setImageError] = useState(false);

  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            {avatar && !imageError ? (
              <img
                src={avatar}
                alt={name}
                className="w-11 h-11 rounded-full object-cover flex-shrink-0"
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#0072D1]/10 flex items-center justify-center flex-shrink-0">
                <User className="w-5 h-5 text-[#0072D1]" />
              </div>
            )}
            <div>
              <p className="font-bold text-gray-900 text-sm">{name}</p>
              <p className="text-xs text-gray-400">{time}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {review.rating && (
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3.5 h-3.5 ${
                      review.rating >= s
                        ? "text-yellow-400 fill-yellow-400"
                        : "text-gray-200"
                    }`}
                  />
                ))}
              </div>
            )}
            {/* Actions Menu (3 dots) */}
            {showActionsMenu && (
              <div className="relative">
                <button
                  onClick={() => setShowActions(!showActions)}
                  className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                  aria-label="Review actions"
                >
                  <MoreVertical className="w-4 h-4 text-gray-400" />
                </button>

                {showActions && (
                  <>
                    {/* Click-away backdrop */}
                    <div
                      className="fixed inset-0 z-0"
                      onClick={() => setShowActions(false)}
                    />
                    <div className="absolute right-0 top-8 w-40 bg-white border border-gray-200 rounded-lg shadow-lg py-2 z-10">
                      {canEdit && (
                        <button
                          onClick={handleEdit}
                          className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <Edit className="w-3 h-3" />
                          Edit Review
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => {
                            setShowDeleteModal(true);
                            setShowActions(false);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete Review
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        <p className="text-sm text-gray-700 leading-relaxed mb-5">{text}</p>
        <div className="flex items-center justify-end">
          {isAuthenticated ? (
            <button
              onClick={handleToggleReaction}
              disabled={isReacting}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all duration-200 ${
                userHasReacted
                  ? "bg-red-50 text-red-600 hover:bg-red-100"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-red-500"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <Heart
                className={`w-4 h-4 transition-all duration-200 ${
                  userHasReacted ? "fill-red-600 scale-110" : ""
                }`}
              />
              <span className="text-sm font-bold">{likeCount}</span>
            </button>
          ) : (
            <span className="flex items-center gap-1.5 text-gray-600">
              <Heart className="w-4 h-4" />
              <span className="text-sm font-bold">{likeCount}</span>
            </span>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <DeleteConfirmationModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleDelete}
          isLoading={false}
          reviewerName={name}
          userRole={userRole as "seeker" | "service_provider" | "admin"}
        />
      )}
    </>
  );
};

// ─── Add Review Modal ─────────────────────────────────────────────────────────

const AddReviewModal = ({
  isOpen,
  onClose,
  serviceProviderId,
  serviceProviderName,
  onReviewAdded,
}: {
  isOpen: boolean;
  onClose: () => void;
  serviceProviderId: string;
  serviceProviderName: string;
  onReviewAdded?: () => void;
}) => {
  const { currentUser, userProfile } = useAuth();
  const [name, setName] = useState(currentUser?.displayName || "");
  const [reviewText, setReviewText] = useState("");
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [userAvatar, setUserAvatar] = useState<string>("");
  const [avatarLoading, setAvatarLoading] = useState(true);

  // Helper function to extract avatar from user data (handles multiple field names)
  const extractAvatar = (data: any): string => {
    return data?.profilePicture || data?.photoURL || "";
  };

  // Fetch user's profile picture - runs whenever modal opens or user changes
  useEffect(() => {
    if (!isOpen || !currentUser) {
      setAvatarLoading(true);
      setUserAvatar("");
      return;
    }

    setAvatarLoading(true);

    // First try userProfile from AuthContext (check both photoURL and profilePicture)
    const avatarFromContext = extractAvatar(userProfile);
    if (avatarFromContext) {
      setUserAvatar(avatarFromContext);
      setAvatarLoading(false);
      return;
    }

    userService.getUser(currentUser.uid)
      .then((profile) => setUserAvatar(extractAvatar(profile) || currentUser.photoURL || ""))
      .catch(() => {
        setUserAvatar(currentUser.photoURL || "");
      })
      .finally(() => {
        setAvatarLoading(false);
      });

    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen, currentUser, userProfile]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", h);
      return () => window.removeEventListener("keydown", h);
    }
  }, [isOpen, onClose]);

  const handleSubmit = async () => {
    if (!name.trim() || !reviewText.trim() || !currentUser) return;
    setSubmitting(true);
    try {
      // If we already have an avatar from state, use it; otherwise fetch it fresh
      let finalAvatar = userAvatar || currentUser.photoURL || "";
      
      // If still no avatar, try to fetch it from the profile service again
      if (!finalAvatar) {
        try {
          const userData = await userService.getUser(currentUser.uid);
          if (userData) {
            finalAvatar = userData.profilePicture || userData.photoURL || "";
          }
        } catch (fetchErr) {
          console.warn("Failed to fetch user avatar during review submission:", fetchErr);
        }
      }

      await submitReview({
        serviceProviderId,
        reviewerId: currentUser.uid,
        reviewerName: name.trim(),
        reviewerAvatar: finalAvatar,
        comment: reviewText.trim(),
        rating,
      });
      onReviewAdded?.();
      onClose();
      setName(currentUser.displayName || "");
      setReviewText("");
      setRating(5);
    } catch (error) {
      console.error("Error submitting review:", error);
      alert("Failed to submit review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 md:p-8">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full border-2 border-[#0072D1] flex items-center justify-center text-[#0072D1] hover:bg-[#0072D1] hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Add Review</h2>
          <p className="text-sm text-gray-500">for {serviceProviderName}</p>
        </div>

        <div className="mb-5">
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Rating
          </label>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => setRating(star)}
                className="focus:outline-none"
              >
                <Star
                  className={`w-7 h-7 transition-colors ${
                    rating >= star
                      ? "text-yellow-500 fill-yellow-500"
                      : "text-gray-300"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="mb-5">
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Your Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-3 text-sm text-gray-700 outline-none focus:border-[#0072D1] focus:ring-2 focus:ring-[#0072D1]/15 transition-colors bg-gray-50"
          />
        </div>

        <div className="mb-7">
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Your Review
          </label>
          <textarea
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            rows={4}
            placeholder="Share your experience with this service provider…"
            className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-3 text-sm text-gray-700 outline-none focus:border-[#0072D1] focus:ring-2 focus:ring-[#0072D1]/15 transition-colors bg-gray-50 resize-none"
          />
        </div>

        <button
          onClick={handleSubmit}
          disabled={submitting || !name.trim() || !reviewText.trim()}
          className="relative overflow-hidden w-full bg-[#0072D1] text-white font-bold py-3.5 rounded-2xl text-sm transition-all duration-300 hover:bg-black hover:scale-[1.01] group shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="relative z-10">
            {submitting ? "Submitting…" : "Submit Review"}
          </span>
          <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 rounded-2xl" />
        </button>
      </div>
    </div>
  );
};

// ─── Booking Modal ─────────────────────────────────────────────────────────────

const BookingModal = ({
  isOpen,
  onClose,
  customerName,
  setCustomerName,
  address,
  setAddress,
  homeLocation,
  setHomeLocation,
  contact,
  setContact,
  dateTime,
  setDateTime,
  onSubmit,
  submitting,
}: {
  isOpen: boolean;
  onClose: () => void;
  customerName: string;
  setCustomerName: (value: string) => void;
  address: string;
  setAddress: (value: string) => void;
  homeLocation: string;
  setHomeLocation: (value: string) => void;
  contact: string;
  setContact: (value: string) => void;
  dateTime: string;
  setDateTime: (value: string) => void;
  onSubmit: () => void;
  submitting: boolean;
}) => {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 md:p-8">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full border-2 border-[#0072D1] flex items-center justify-center text-[#0072D1] hover:bg-[#0072D1] hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Book {customerName ? customerName : "Provider"}</h2>
          <p className="text-sm text-gray-500">Please fill appointment details</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Your Name</label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-2 text-sm bg-gray-50 focus:outline-none focus:border-[#0072D1]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Contact</label>
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-2 text-sm bg-gray-50 focus:outline-none focus:border-[#0072D1]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-2 text-sm bg-gray-50 focus:outline-none focus:border-[#0072D1]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Home Location</label>
            <input
              value={homeLocation}
              onChange={(e) => setHomeLocation(e.target.value)}
              className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-2 text-sm bg-gray-50 focus:outline-none focus:border-[#0072D1]"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Date & Time</label>
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-2 text-sm bg-gray-50 focus:outline-none focus:border-[#0072D1]"
            />
          </div>

          <button
            onClick={onSubmit}
            disabled={submitting}
            className="w-full text-white bg-[#0072D1] px-4 py-2.5 rounded-2xl font-bold hover:bg-[#005baa] transition-colors disabled:opacity-50"
          >
            {submitting ? "Booking..." : "Confirm Booking"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Pagination ───────────────────────────────────────────────────────────────

const Pagination = ({
  current,
  total,
  onChange,
}: {
  current: number;
  total: number;
  onChange: (p: number) => void;
}) => (
  <div className="flex items-center justify-center gap-2 mt-8">
    <button
      onClick={() => onChange(Math.max(1, current - 1))}
      disabled={current === 1}
      className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-[#FF5A00] hover:text-[#FF5A00] disabled:opacity-30 transition-colors"
    >
      ‹
    </button>
    {Array.from({ length: total }, (_, i) => i + 1).map((p) => (
      <button
        key={p}
        onClick={() => onChange(p)}
        className={`w-8 h-8 rounded-full text-sm font-bold transition-all duration-200 ${
          p === current
            ? "bg-[#FF5A00] text-white shadow-md"
            : "border border-gray-200 text-gray-600 hover:border-[#FF5A00] hover:text-[#FF5A00]"
        }`}
      >
        {p}
      </button>
    ))}
    <button
      onClick={() => onChange(Math.min(total, current + 1))}
      disabled={current === total}
      className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-[#FF5A00] hover:text-[#FF5A00] disabled:opacity-30 transition-colors"
    >
      ›
    </button>
  </div>
);

// ─── About Panel ──────────────────────────────────────────────────────────────

const formatAddressValue = (providerData: any) => {
  if (!providerData) return 'N/A';
  if (typeof providerData.address === 'string' && providerData.address.trim()) return providerData.address.trim();

  const addressObj = providerData.address && typeof providerData.address === 'object' ? providerData.address : {};
  const parts = [
    addressObj.postalCode || providerData.postalCode,
    addressObj.street || providerData.street,
    addressObj.city || providerData.city,
    addressObj.state || providerData.state || providerData.division,
    addressObj.country || providerData.country,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : 'N/A';
};

const AboutPanel = ({ providerData }: { providerData: any }) => (
  <div className="space-y-4">
    {providerData?.bio && (
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900 text-sm">About</h3>
          <User className="w-5 h-5 text-gray-400" />
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">{providerData.bio}</p>
      </div>
    )}
    {(providerData?.phoneNumber || providerData?.phone) && (
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900 text-sm">Phone</h3>
          <Phone className="w-5 h-5 text-gray-400" />
        </div>
        <p className="text-xs text-gray-600">
          {providerData.phoneNumber || providerData.phone}
        </p>
      </div>
    )}
    {providerData?.email && (
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900 text-sm">Email</h3>
          <Mail className="w-5 h-5 text-gray-400" />
        </div>
        <p className="text-xs text-gray-600 break-all">{providerData.email}</p>
      </div>
    )}
    {providerData?.address && (
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900 text-sm">Location</h3>
          <MapPin className="w-5 h-5 text-gray-400" />
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">
          {formatAddressValue(providerData)}
        </p>
      </div>
    )}
    {(providerData?.availableServices?.length > 0 || providerData?.services?.length > 0) && (
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-900 text-sm">Services Offered</h3>
          <List className="w-5 h-5 text-gray-400" />
        </div>
        <div className="flex flex-wrap gap-2">
          {(providerData.availableServices || providerData.services || []).map((service: string, i: number) => (
            <span
              key={i}
              className="px-2 py-1 bg-[#0072D1]/10 text-[#0072D1] text-xs rounded-full"
            >
              {service}
            </span>
          ))}
        </div>
      </div>
    )}
    <p className="text-xs font-bold text-gray-600 px-1">
      Member since: {providerData?.createdAt ? (() => {
        try {
          const date = providerData.createdAt?.toDate?.() || 
                      (providerData.createdAt?.seconds ? new Date(providerData.createdAt.seconds * 1000) : null) ||
                      new Date(providerData.createdAt);
          return isNaN(date.getTime()) ? 'N/A' : date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        } catch {
          return 'N/A';
        }
      })() : 'N/A'}
    </p>
  </div>
);

const ProviderTrustPanel = ({ providerData }: { providerData: any }) => {
  const education = Array.isArray(providerData?.education) ? providerData.education : [];
  const certifications = Array.isArray(providerData?.certifications) ? providerData.certifications : [];
  const experience = Array.isArray(providerData?.experience) ? providerData.experience : [];
  const projects = Array.isArray(providerData?.projects) ? providerData.projects : [];
  const links = providerData?.socialLinks || {};

  const socialEntries = Object.entries(links).filter(([, value]) => typeof value === 'string' && value.trim());

  return (
    <div className="space-y-4 mt-5">
      {education.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3"><GraduationCap className="w-4 h-4 text-[#0072D1]" /><h3 className="font-bold text-gray-900 text-sm">Education</h3></div>
          <div className="space-y-3">
            {education.map((item: any, index: number) => (
              <div key={item.id || index} className="rounded-xl border border-gray-100 bg-slate-50 p-3">
                <p className="font-bold text-gray-900 text-xs">{item.degree || 'Qualification'}</p>
                <p className="text-[11px] text-gray-600">{item.institution || 'Institution'}{item.fieldOfStudy ? ` • ${item.fieldOfStudy}` : ''}</p>
                {(item.startYear || item.endYear) && <p className="text-[11px] text-gray-500 mt-1">{item.startYear || '—'} - {item.endYear || '—'}</p>}
                {item.description && <p className="text-[11px] text-gray-600 mt-2">{item.description}</p>}
                {item.attachmentUrl && <a href={item.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 mt-2 text-[11px] text-[#0072D1] font-semibold"><FileText className="w-3 h-3" /> View certificate</a>}
              </div>
            ))}
          </div>
        </div>
      )}

      {certifications.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3"><Award className="w-4 h-4 text-[#0072D1]" /><h3 className="font-bold text-gray-900 text-sm">Certifications & Digital Badges</h3></div>
          <div className="space-y-3">
            {certifications.map((item: any, index: number) => (
              <div key={item.id || index} className="rounded-xl border border-amber-200 bg-gradient-to-br from-white to-amber-50 p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <Award className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-gray-900">{item.title || 'Certification'}</p>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800">Digital credential</span>
                    </div>
                    <p className="mt-1 text-[11px] text-gray-600">
                      Issued by {item.issuedBy || 'Unknown'}{item.issueDate ? ` • ${item.issueDate}` : ''}
                    </p>
                    {item.expiryDate && <p className="mt-1 text-[10px] text-gray-500">Expires {item.expiryDate}</p>}
                    {item.description && <p className="mt-2 text-[11px] leading-relaxed text-gray-600">{item.description}</p>}
                    {item.attachmentUrl && (
                      <a href={item.attachmentUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0072D1] shadow-sm ring-1 ring-amber-200 hover:bg-amber-50">
                        <FileText className="h-3 w-3" /> View credential
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {experience.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3"><Briefcase className="w-4 h-4 text-[#0072D1]" /><h3 className="font-bold text-gray-900 text-sm">Work Experience</h3></div>
          <div className="space-y-3">
            {experience.map((item: any, index: number) => (
              <div key={item.id || index} className="rounded-xl border border-gray-100 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-gray-900 text-xs">{item.role || 'Role'}</p>
                  {item.currentRole && <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Current</span>}
                </div>
                <p className="text-[11px] text-gray-600">{item.company || 'Company'}</p>
                {item.duration && <p className="text-[11px] text-gray-500 mt-1">{item.duration}</p>}
                {item.description && <p className="text-[11px] text-gray-600 mt-2">{item.description}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {projects.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3"><FolderOpen className="w-4 h-4 text-[#0072D1]" /><h3 className="font-bold text-gray-900 text-sm">Projects</h3></div>
          <div className="space-y-3">
            {projects.map((item: any, index: number) => (
              <div key={item.id || index} className="rounded-xl border border-gray-100 bg-slate-50 p-3">
                <p className="font-bold text-gray-900 text-xs">{item.title || 'Project'}</p>
                <p className="text-[11px] text-gray-600">{item.client || 'Client'} • {item.projectDate || 'Date'} • {item.status || 'completed'}</p>
                {item.description && <p className="text-[11px] text-gray-600 mt-2">{item.description}</p>}
                {item.technologies && <p className="text-[11px] text-gray-600 mt-2">Technologies: {item.technologies}</p>}
                {item.projectUrl && <a href={item.projectUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 mt-2 text-[11px] text-[#0072D1] font-semibold"><ExternalLink className="w-3 h-3" /> View project</a>}
              </div>
            ))}
          </div>
        </div>
      )}

      {socialEntries.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3"><Link2 className="w-4 h-4 text-[#0072D1]" /><h3 className="font-bold text-gray-900 text-sm">Social Links</h3></div>
          <div className="flex flex-wrap gap-2">
            {socialEntries.map(([key, value]) => (
              <a key={key} href={String(value)} target="_blank" rel="noreferrer" className="px-2 py-1 bg-[#0072D1]/10 text-[#0072D1] text-[11px] rounded-full font-semibold">{key}</a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Rating Summary ───────────────────────────────────────────────────────────

const RatingSummary = ({
  averageRating,
  reviews,
  onAddReview,
}: {
  averageRating: number;
  reviews: any[];
  onAddReview: () => void;
}) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-5">
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
          <span className="text-lg font-bold text-gray-900">
            {averageRating.toFixed(1)}
          </span>
        </div>
        <span className="text-sm text-gray-600">
          ({reviews.length} review{reviews.length !== 1 ? "s" : ""})
        </span>
      </div>
      <button
        onClick={onAddReview}
        className="relative overflow-hidden flex items-center gap-1.5 bg-black text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all duration-300 hover:bg-[#0072D1] hover:scale-105 group"
      >
        <Star className="w-3.5 h-3.5 relative z-10" />
        <span className="relative z-10">Add Review</span>
        <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
      </button>
    </div>
    <div className="flex items-center gap-4 text-xs text-gray-600 flex-wrap">
      {[5, 4, 3, 2, 1].map((star) => {
        const count = reviews.filter((r) => r.rating === star).length;
        return (
          <div key={star} className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
              <span>{star}</span>
            </span>
            <div className="w-16 bg-gray-200 rounded-full h-2">
              <div
                className="bg-yellow-400 h-2 rounded-full"
                style={{
                  width: `${(count / Math.max(reviews.length, 1)) * 100}%`,
                }}
              />
            </div>
            <span>{count}</span>
          </div>
        );
      })}
    </div>
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const PublicProfile: React.FC = () => {
  const { serviceProviderId: profileRouteParam } = useParams<{ serviceProviderId: string }>();
  const serviceProviderId =
    profileRouteParam?.match(/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)?.[1] ??
    profileRouteParam;
  const { currentUser, userRole, userProfile } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<ProfileTab>("posts");
  const [page, setPage] = useState(1);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingCustomerName, setBookingCustomerName] = useState("");
  const [bookingAddress, setBookingAddress] = useState("");
  const [bookingHomeLocation, setBookingHomeLocation] = useState("");
  const [bookingContact, setBookingContact] = useState("");
  const [bookingDateTime, setBookingDateTime] = useState("");
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [selectedPost, setSelectedPost] = useState<any>(null);

  const [coverSrc, setCoverSrc] = useState<string>(COVER_IMG);
  const [profileImageSrc, setProfileImageSrc] = useState<string>("");

  // ── Provider ──────────────────────────────────────────────────────────────
  const [providerData, setProviderData] = useState<any>(null);
  const [loadingProvider, setLoadingProvider] = useState(true);
  const [providerError, setProviderError] = useState<string | null>(null);

  // ── Posts ─────────────────────────────────────────────────────────────────
  const [providerPosts, setProviderPosts] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [postsError, setPostsError] = useState<string | null>(null);

  // ── Reviews ───────────────────────────────────────────────────────────────
  const [reviews, setReviews] = useState<any[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [averageRating, setAverageRating] = useState(0);

  // ── Edit Review Modal ─────────────────────────────────────────────────────
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingReview, setEditingReview] = useState<any>(null);
  const [editText, setEditText] = useState("");
  const [editRating, setEditRating] = useState(5);
  const [editSubmitting, setEditSubmitting] = useState(false);

  // ── Fetch provider profile ─────────────────────────────────────────────────

  useEffect(() => {
    if (!serviceProviderId) return;

    setLoadingProvider(true);
    setProviderError(null);
    setProviderData(null);
    setProfileImageSrc("");
    setCoverSrc(COVER_IMG);

    const unsubscribe = userService.getUserStream(
      serviceProviderId,
      (data) => {
        if (data) {
          setProviderData(data);
          if (data.profilePicture) setProfileImageSrc(data.profilePicture);
          else if (data.photoURL) setProfileImageSrc(data.photoURL);
          if (data.coverImage) setCoverSrc(data.coverImage);
        } else {
          setProviderError("Service provider not found.");
        }
        setLoadingProvider(false);
      },
      (err) => {
        console.error("[PublicProfile] Provider listener error:", err);
        setProviderError("Failed to load provider profile. Please try again.");
        setLoadingProvider(false);
      }
    );

    return () => unsubscribe();
  }, [serviceProviderId]);

  // ── Listen for posts in real time ─────────────────────────────────────────

  useEffect(() => {
    if (!serviceProviderId) {
      setProviderPosts([]);
      setLoadingPosts(false);
      return;
    }

    setLoadingPosts(true);
    setPostsError(null);

    const unsubscribe = postService.subscribeToPostsByServiceProvider(
      serviceProviderId,
      (posts) => {
        setProviderPosts(posts.filter((post) => post.status === "approved"));
        setPostsError(null);
        setLoadingPosts(false);
      },
      (err) => {
        console.error("[PublicProfile] Posts listener error:", err);
        setPostsError("Failed to load posts. Please try again.");
        setLoadingPosts(false);
      }
    );

    return () => unsubscribe();
  }, [serviceProviderId]);

  // ── Listen for reviews in real time ───────────────────────────────────────

  useEffect(() => {
    if (!serviceProviderId) {
      setReviews([]);
      setAverageRating(0);
      setLoadingReviews(false);
      return;
    }

    setLoadingReviews(true);
    const unsubscribe = reviewService.subscribeToReviewsByServiceProvider(
      serviceProviderId,
      (data) => {
        setReviews(data);
        const avg =
          data.length
            ? data.reduce((sum: number, r: any) => sum + (r.rating || 0), 0) /
              data.length
            : 0;
        setAverageRating(avg);
        setLoadingReviews(false);
      },
      (err) => {
        console.error("[PublicProfile] Reviews listener error:", err);
        setLoadingReviews(false);
      }
    );

    return () => unsubscribe();
  }, [serviceProviderId]);

  const resetBookingForm = () => {
    setBookingCustomerName("");
    setBookingAddress("");
    setBookingHomeLocation("");
    setBookingContact("");
    setBookingDateTime("");
  };

  const handleSubmitBooking = async () => {
    if (!serviceProviderId || !currentUser) return;
    if (!bookingCustomerName.trim() || !bookingAddress.trim() || !bookingHomeLocation.trim() || !bookingContact.trim() || !bookingDateTime.trim()) {
      alert("Please fill all appointment fields.");
      return;
    }

    const bookingTime = new Date(bookingDateTime);
    if (isNaN(bookingTime.getTime())) {
      alert("Please select a valid appointment date and time.");
      return;
    }

    setBookingSubmitting(true);

    try {
      const createdByRole = userRole === "admin" ? "admin" : "seeker";
      const bookingId = await bookingService.createBooking({
        customerId: currentUser.uid,
        providerId: serviceProviderId,
        customerName: bookingCustomerName,
        customerContact: bookingContact,
        address: bookingAddress,
        homeLocation: bookingHomeLocation,
        bookingDate: bookingTime,
        createdByRole,
      });

      await notificationService.createBookingRequestNotification(
        serviceProviderId,
        bookingId,
        bookingCustomerName,
        bookingTime
      );
      alert("Appointment request sent successfully.");
      setShowBookingModal(false);
      resetBookingForm();
    } catch (err: any) {
      console.error("Error creating booking", err);
      const errorMsg = err?.message || "Unknown error";
      alert(`Failed to create appointment: ${errorMsg}`);
    } finally {
      setBookingSubmitting(false);
    }
  };

  // ── Derived values ─────────────────────────────────────────────────────────

  // FIX: don't fall back to "Service Provider" string when data is loading or
  // errored — show nothing so the error message is the only signal shown.
  const providerName = providerData
    ? [
        providerData.displayName || providerData.firstName || "",
        providerData.lastName || "",
      ]
        .filter(Boolean)
        .join(" ") || "Unnamed Provider"
    : "";

  const firstName = (providerData?.firstName || providerData?.displayName || "").trim();
  const lastName = (providerData?.lastName || "").trim();
  const profileName = [
    firstName,
    ...(lastName && !firstName.toLowerCase().split(/\s+/).includes(lastName.toLowerCase())
      ? [lastName]
      : []),
  ]
    .filter(Boolean)
    .join(" ");
  const profileSlug =
    profileName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "provider";

  useEffect(() => {
    if (!serviceProviderId || !providerData) return;

    const canonicalPath = `/public-profile/${profileSlug}-${serviceProviderId}`;
    if (window.location.pathname !== canonicalPath) {
      navigate(canonicalPath, { replace: true });
    }
  }, [navigate, providerData, profileSlug, serviceProviderId]);

  // Get all services from both field names
  const allServices = providerData?.availableServices || providerData?.services || [];
  const primaryService = allServices.length > 0 ? allServices[0] : "Service Provider";
  const servicesDisplay = allServices.length > 0 
    ? allServices.slice(0, 2).join(", ") + (allServices.length > 2 ? ` +${allServices.length - 2} more` : "")
    : "Service Provider";

  const TABS: { key: ProfileTab; label: string }[] = [
    { key: "posts", label: "Posts" },
    { key: "reviews", label: "Reviews" },
  ];
  const MOBILE_TABS: { key: ProfileTab; label: string }[] = [
    { key: "about", label: "About" },
    ...TABS,
  ];

  // Paginate posts (6 per page)
  const POSTS_PER_PAGE = 6;
  const pagedPosts = providerPosts.slice(
    (page - 1) * POSTS_PER_PAGE,
    page * POSTS_PER_PAGE
  );
  const totalPages = Math.max(1, Math.ceil(providerPosts.length / POSTS_PER_PAGE));

  // ── Sub-components ─────────────────────────────────────────────────────────

  const BackBtn = () => (
    <button
      onClick={() => navigate("/browseplace")}
      className="relative overflow-hidden flex items-center gap-1.5 bg-[#0072D1] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all duration-300 hover:bg-black hover:scale-105 group"
    >
      <ChevronLeft className="w-3.5 h-3.5 relative z-10" />
      <span className="relative z-10">Back to Browse</span>
      <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
    </button>
  );

  const AddReviewBtn = ({ small = false }: { small?: boolean }) => (
    <button
      onClick={() => setShowReviewModal(true)}
      className={`relative overflow-hidden flex items-center gap-1.5 bg-black text-white font-bold rounded-xl transition-all duration-300 hover:bg-[#0072D1] hover:scale-105 group ${
        small ? "text-xs px-3 py-2" : "text-xs px-4 py-2.5"
      }`}
    >
      <Star className="w-3.5 h-3.5 relative z-10" />
      <span className="relative z-10">Add Review</span>
      <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
    </button>
  );

  const PostsContent = () => (
    <>
      {loadingPosts ? (
        <div className="flex justify-center py-12">
          <Loader className="w-6 h-6 text-[#0072D1] animate-spin" />
        </div>
      ) : postsError ? (
        <div className="text-center py-12">
          <p className="text-red-500 text-sm font-bold">{postsError}</p>
          <button
            onClick={() => {
              setPostsError(null);
              setLoadingPosts(true);
              fetchProviderPosts(serviceProviderId!)
                .then(setProviderPosts)
                .catch(() => setPostsError("Failed to load posts. Please try again."))
                .finally(() => setLoadingPosts(false));
            }}
            className="mt-3 text-xs text-[#0072D1] underline"
          >
            Retry
          </button>
        </div>
      ) : providerPosts.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p className="font-bold text-gray-600 mb-1">No posts yet</p>
          <p className="text-sm">
            This service provider has no approved listings.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {pagedPosts.map((p) => (
              <PostCard key={p.id} post={p} onViewDetails={setSelectedPost} />
            ))}
          </div>
          <Pagination current={page} total={totalPages} onChange={setPage} />
        </>
      )}
    </>
  );

  // ── Handle Edit Review ────────────────────────────────────────────────────
  const handleEditReview = (review: any) => {
    setEditingReview(review);
    setEditText(review.comment || "");
    setEditRating(review.rating || 5);
    setShowEditModal(true);
  };

  // ── Handle Delete Review ──────────────────────────────────────────────────
  const handleDeleteReview = async (reviewWithReason: any) => {
    try {
      await reviewService.deleteReview(
        reviewWithReason.id,
        currentUser!.uid,
        userRole as "seeker" | "service_provider" | "admin"
      );
      // Remove from local state
      setReviews(prev => prev.filter(r => r.id !== reviewWithReason.id));
      // Recalculate average
      const updatedReviews = reviews.filter(r => r.id !== reviewWithReason.id);
      const avg = updatedReviews.length
        ? updatedReviews.reduce((sum, r) => sum + (r.rating || 0), 0) / updatedReviews.length
        : 0;
      setAverageRating(avg);
    } catch (err: any) {
      console.error("Error deleting review:", err);
      alert(err.message || "Failed to delete review.");
    }
  };

  // ── Handle Submit Edit ────────────────────────────────────────────────────
  const handleSubmitEdit = async () => {
    if (!editText.trim() || !editingReview) return;
    setEditSubmitting(true);
    try {
      await reviewService.updateReview(
        editingReview.id,
        currentUser!.uid,
        userRole as "seeker" | "service_provider" | "admin",
        { comment: editText.trim(), rating: editRating }
      );
      // Update local state
      setReviews(prev => prev.map(r => 
        r.id === editingReview.id 
          ? { ...r, comment: editText.trim(), rating: editRating }
          : r
      ));
      // Recalculate average
      const avg = reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length;
      setAverageRating(avg);
      setShowEditModal(false);
      setEditingReview(null);
      setEditText("");
      setEditRating(5);
    } catch (err: any) {
      console.error("Error updating review:", err);
      alert(err.message || "Failed to update review.");
    } finally {
      setEditSubmitting(false);
    }
  };

  const ReviewsContent = () => (
    <ReviewsList
      serviceProviderId={serviceProviderId || ""}
      serviceProviderName={providerName}
      onReviewAdded={() => undefined}
    />
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Cover + Avatar */}
      <div className="relative w-full">
        <div className="w-full h-36 md:h-52 overflow-hidden">
          <img
            src={coverSrc}
            alt="Cover"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="absolute left-6 md:left-8 -bottom-12 md:-bottom-16">
          <div className="w-24 h-24 md:w-36 md:h-36 rounded-[22px] md:rounded-[28px] border-4 border-[#0072D1] bg-white shadow-xl overflow-hidden">
            {profileImageSrc ? (
              <img
                src={profileImageSrc}
                alt="Profile"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-100">
                <User className="w-10 h-10 text-gray-400" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── DESKTOP layout ── */}
      <div className="hidden md:flex gap-6 max-w-7xl mx-auto px-6 mt-20 pb-12">
        {/* LEFT sidebar */}
        <aside className="w-64 flex-shrink-0">
          <div className="text-center mb-5">
            {loadingProvider ? (
              <div className="flex justify-center h-16 items-center">
                <Loader className="w-6 h-6 text-[#0072D1] animate-spin" />
              </div>
            ) : providerError ? (
              <p className="text-red-500 text-sm font-semibold">{providerError}</p>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-gray-900">
                      {providerName}
                    </h2>
                    {providerData?.verification_status === 'approved' && providerData?.isVerified && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-green-100 text-green-700 text-[11px] font-bold">
                        <span className="w-2 h-2 rounded-full bg-green-600" />
                        Verified
                      </span>
                    )}
                  </div>
                  <p className="text-base font-bold text-gray-600 mt-1">
                    {servicesDisplay}
                  </p>
                </div>
              </>
            )}
          </div>
          <AboutPanel providerData={providerData} />
          <ProviderTrustPanel providerData={providerData} />
        </aside>

        {/* RIGHT content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between border-b border-gray-200 mb-6">
            <div className="flex">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => {
                    setTab(t.key);
                    setPage(1);
                  }}
                  className={`px-5 py-3 text-sm font-bold border-b-2 transition-all ${
                    tab === t.key
                      ? "text-gray-900 border-gray-900"
                      : "text-gray-500 border-transparent hover:text-gray-700"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 pb-1">
              <BackBtn />
              <MessageButton
                serviceProviderId={serviceProviderId || ''}
                serviceProviderName={providerName}
              />
              <button
                  onClick={() => setShowBookingModal(true)}
                  className="relative overflow-hidden flex items-center gap-1.5 bg-green-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all duration-300 hover:bg-green-700 hover:scale-105 group"
                >
                  <span className="relative z-10">Add Appointment</span>
                  <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                </button>
              <AddReviewBtn />
            </div>
          </div>

          {tab === "posts" && <PostsContent />}
          {tab === "reviews" && <ReviewsContent />}
        </div>
      </div>

      {/* ── MOBILE layout ── */}
      <div className="md:hidden">
        <div className="flex flex-col items-center pt-14 pb-3 px-4">
          {loadingProvider ? (
            <div className="flex justify-center h-12 items-center">
              <Loader className="w-5 h-5 text-[#0072D1] animate-spin" />
            </div>
          ) : providerError ? (
            <p className="text-red-500 text-sm font-semibold">{providerError}</p>
          ) : (
            <>
              <h2 className="text-base font-black text-gray-900 text-center">
                {providerName}
              </h2>
              <p className="text-sm font-bold text-gray-600 mt-1">
                {servicesDisplay}
              </p>
              <div className="flex gap-2 mt-2">
                <BackBtn />
                <MessageButton
                  serviceProviderId={serviceProviderId || ''}
                  serviceProviderName={providerName}
                  size="sm"
                />
                <button
                    onClick={() => setShowBookingModal(true)}
                    className="text-xs px-3 py-2 rounded-lg bg-green-600 text-white font-bold hover:bg-green-700 transition-colors"
                  >
                    Add Appointment
                  </button>
                <AddReviewBtn small />
              </div>
            </>
          )}
        </div>

        <div className="flex border-b border-gray-200">
          {MOBILE_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
              className={`flex-1 py-3 text-xs font-bold border-b-2 transition-all ${
                tab === t.key
                  ? "text-[#0072D1] border-[#0072D1]"
                  : "text-gray-400 border-transparent"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="px-4 pt-4 pb-12 space-y-4">
          {tab === "about" && (
            <div className="space-y-5">
              <AboutPanel providerData={providerData} />
              <ProviderTrustPanel providerData={providerData} />
            </div>
          )}
          {tab === "posts" && <PostsContent />}
          {tab === "reviews" && <ReviewsContent />}
        </div>
      </div>

      {/* Full Details Modal */}
      {selectedPost && (
        <FullDetailsModal
          card={selectedPost}
          onClose={() => setSelectedPost(null)}
        />
      )}

      {/* Add Review Modal */}
      {showReviewModal && serviceProviderId && (
        <AddReviewModal
          isOpen={showReviewModal}
          onClose={() => setShowReviewModal(false)}
          serviceProviderId={serviceProviderId}
          serviceProviderName={providerName}
          onReviewAdded={() => undefined}
        />
      )}

      {/* Edit Review Modal */}
      {showEditModal && editingReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => {
              setShowEditModal(false);
              setEditingReview(null);
              setEditText("");
              setEditRating(5);
            }}
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 md:p-8">
            <button
              onClick={() => {
                setShowEditModal(false);
                setEditingReview(null);
                setEditText("");
                setEditRating(5);
              }}
              className="absolute top-4 right-4 w-9 h-9 rounded-full border-2 border-[#0072D1] flex items-center justify-center text-[#0072D1] hover:bg-[#0072D1] hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-6">
              <h2 className="text-lg font-bold text-gray-900 mb-1">Edit Review</h2>
              <p className="text-sm text-gray-500">Update your review</p>
            </div>

            <div className="mb-5">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Rating
              </label>
              <div className="flex gap-1 justify-center">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setEditRating(star)}
                    className="focus:outline-none"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        editRating >= star
                          ? "text-yellow-500 fill-yellow-500"
                          : "text-gray-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-7">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Your Review
              </label>
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={4}
                placeholder="Share your experience with this service provider…"
                className="w-full border border-[#0072D1]/40 rounded-2xl px-4 py-3 text-sm text-gray-700 outline-none focus:border-[#0072D1] focus:ring-2 focus:ring-[#0072D1]/15 transition-colors bg-gray-50 resize-none"
              />
            </div>

            <button
              onClick={handleSubmitEdit}
              disabled={editSubmitting || !editText.trim()}
              className="relative overflow-hidden w-full bg-[#0072D1] text-white font-bold py-3.5 rounded-2xl text-sm transition-all duration-300 hover:bg-black hover:scale-[1.01] group shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="relative z-10">
                {editSubmitting ? "Updating…" : "Update Review"}
              </span>
              <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 rounded-2xl" />
            </button>
          </div>
        </div>
      )}

      {/* Booking Modal */}
      {showBookingModal && serviceProviderId && (
        <BookingModal
          isOpen={showBookingModal}
          onClose={() => setShowBookingModal(false)}
          customerName={bookingCustomerName}
          setCustomerName={setBookingCustomerName}
          address={bookingAddress}
          setAddress={setBookingAddress}
          homeLocation={bookingHomeLocation}
          setHomeLocation={setBookingHomeLocation}
          contact={bookingContact}
          setContact={setBookingContact}
          dateTime={bookingDateTime}
          setDateTime={setBookingDateTime}
          onSubmit={handleSubmitBooking}
          submitting={bookingSubmitting}
        />
      )}
    </div>
  );
};

export default PublicProfile;