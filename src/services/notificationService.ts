import { supabase } from "../lib/supabase";

export type NotificationType =
  | "post_approved" | "post_declined" | "provider_verified" | "provider_rejected"
  | "booking_approved" | "booking_declined" | "booking_request" | "booking_cancelled"
  | "booking_completed" | "booking_reminder" | "booking_overdue" | "new_message"
  | "review_received" | "review_approved" | "review_rejected";
export type AppointmentReminderStage = "day_before" | "three_hours" | "overdue";

export interface AppNotification {
  id: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  postId?: string;
  postTitle?: string;
  conversationId?: string;
  senderName?: string;
  bookingId?: string;
  reminderStage?: AppointmentReminderStage;
  read: boolean;
  createdAt: Date;
}

type Unsubscribe = () => void;
type NotificationRow = Record<string, unknown>;

// Converts a database row into an application notification.
function toNotification(row: NotificationRow): AppNotification {
  return {
    ...row,
    createdAt: new Date(String(row.createdAt ?? "")),
  } as AppNotification;
}

// Sorts notifications from newest to oldest.
function sortNewest(notifications: AppNotification[]): AppNotification[] {
  return [...notifications].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

// Saves a notification.
async function insertNotification(notification: Omit<AppNotification, "id" | "createdAt">): Promise<void> {
  const { error } = await supabase.from("notifications").insert(notification);
  if (error) throw error;
}

export const notificationService = {
  // Sends a reminder when an approved booking reaches the requested stage.
  async sendAppointmentReminderIfDue(bookingId: string, stage: AppointmentReminderStage): Promise<void> {
    const { data: booking, error } = await supabase.from("bookings").select("*").eq("id", bookingId).maybeSingle();
    if (error) throw error;
    if (!booking || booking.status !== "approved") return;

    const appointmentDate = new Date(booking.bookingDate);
    const appointmentTime = appointmentDate.getTime();
    if (!Number.isFinite(appointmentTime)) return;
    const now = Date.now();
    const marker = stage === "day_before"
      ? "reminderDayBeforeSent"
      : stage === "three_hours" ? "reminderThreeHoursSent" : "overdueReminderSent";
    const due = stage === "day_before"
      ? now >= appointmentTime - 86400000 && now < appointmentTime - 10800000
      : stage === "three_hours"
        ? now >= appointmentTime - 10800000 && now < appointmentTime
        : now >= appointmentTime;
    if (!due || booking[marker]) return;

    const { data: claimedBooking, error: updateError } = await supabase.from("bookings")
      .update({ [marker]: true })
      .eq("id", bookingId)
      .eq(marker, false)
      .select("id")
      .maybeSingle();
    if (updateError) throw updateError;
    if (!claimedBooking) return;

    const title = stage === "day_before"
      ? "Appointment Reminder (24 Hours)"
      : stage === "three_hours" ? "Appointment in 3 Hours" : "Appointment Overdue";
    const formattedDate = appointmentDate.toLocaleString();
    const recipients = Array.from(new Set([booking.customerId, booking.providerId])).filter(Boolean);
    const reminderNotifications = recipients.map((recipientId) => {
      const isCustomer = recipientId === booking.customerId;
      const message = stage === "overdue"
        ? isCustomer
          ? `Your appointment scheduled for ${formattedDate} is now overdue. Please contact the service provider or update the appointment status.`
          : `The appointment with ${booking.customerName || "your customer"}, scheduled for ${formattedDate}, is now overdue. Please contact the customer or update the appointment status.`
        : isCustomer
          ? `Your appointment is scheduled for ${formattedDate}. Please be ready for the service provider.`
          : `You have an appointment with ${booking.customerName || "your customer"} scheduled for ${formattedDate}.`;
      return {
        recipientId,
        type: stage === "overdue" ? "booking_overdue" : "booking_reminder",
        title,
        message,
        bookingId,
        postId: bookingId,
        reminderStage: stage,
        read: false,
      };
    });

    const { error: notificationError } = await supabase.from("notifications").insert(reminderNotifications);
    if (notificationError) {
      const { error: resetError } = await supabase.from("bookings")
        .update({ [marker]: false })
        .eq("id", bookingId)
        .eq(marker, true);
      if (resetError) {
        console.error("Could not reset appointment reminder after notification failure:", resetError);
      }
      throw notificationError;
    }
  },

  // Notifies a user that their post was approved.
  createApprovedNotification(recipientId: string, postId: string, postTitle: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "post_approved",
      title: "Post Approved!",
      message: `Your post "${postTitle}" has been approved and is now live for seekers to discover.`,
      postId,
      postTitle,
      read: false,
    });
  },

  // Notifies a user that their post was rejected.
  createRejectedNotification(recipientId: string, postId: string, postTitle: string, reason: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "post_declined",
      title: "Post Declined",
      message: `Your post "${postTitle}" was not approved. Reason: ${reason}`,
      postId,
      postTitle,
      read: false,
    });
  },

  // Notifies a provider that their account was verified.
  createProviderVerifiedNotification(recipientId: string, providerName: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "provider_verified",
      title: "Account Verified",
      message: `Congratulations ${providerName}, your provider account has been verified and you can now create posts.`,
      read: false,
    });
  },

  // Notifies a provider that verification was rejected.
  createProviderRejectedNotification(recipientId: string, providerName: string, reason: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "provider_rejected",
      title: "Provider Verification Rejected",
      message: `Your provider verification request was rejected. Reason: ${reason}`,
      read: false,
    });
  },

  // Subscribes to a user's notifications.
  subscribeToNotifications(userId: string, callback: (notifications: AppNotification[]) => void): Unsubscribe {
    let active = true;
    const refresh = () => {
      void this.getNotificationsForUser(userId).then((notifications) => {
        if (active) callback(notifications);
      }).catch((error: unknown) => console.error("Notification listener error:", error));
    };
    const channel = supabase.channel(`notifications:${userId}:${crypto.randomUUID()}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `recipientId=eq.${userId}`,
      }, refresh)
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR") console.error("Notification subscription failed:", error);
      });
    refresh();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Loads a user's notifications from newest to oldest.
  async getNotificationsForUser(userId: string): Promise<AppNotification[]> {
    const { data, error } = await supabase.from("notifications").select("*").eq("recipientId", userId);
    if (error) throw error;
    return sortNewest((data ?? []).map(toNotification));
  },

  // Marks one notification as read.
  async markAsRead(notificationId: string): Promise<void> {
    const { error } = await supabase.from("notifications").update({ read: true }).eq("id", notificationId);
    if (error) throw error;
  },

  // Marks all of a user's notifications as read.
  async markAllAsRead(userId: string): Promise<void> {
    const { error } = await supabase.from("notifications").update({ read: true })
      .eq("recipientId", userId).eq("read", false);
    if (error) throw error;
  },

  // Marks all message notifications for a user as read.
  async markMessageNotificationsAsRead(userId: string): Promise<void> {
    const { error } = await supabase.from("notifications").update({ read: true })
      .eq("recipientId", userId).eq("type", "new_message").eq("read", false);
    if (error) throw error;
  },

  // Notifies a user about a new message.
  createMessageNotification(recipientId: string, conversationId: string, senderName: string, messageText: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "new_message",
      title: `New message from ${senderName}`,
      message: messageText.length > 50 ? `${messageText.substring(0, 50)}...` : messageText,
      conversationId,
      senderName,
      read: false,
    });
  },

  // Notifies a user when a booking's status changes.
  createBookingStatusNotification(
    recipientId: string,
    bookingId: string,
    status: "approved" | "declined" | "completed" | "cancelled"
  ): Promise<void> {
    const titles = {
      approved: "Booking Approved",
      declined: "Booking Declined",
      completed: "Booking Completed",
      cancelled: "Booking Cancelled",
    };
    const messages = {
      approved: "Your booking has been approved by the service provider.",
      declined: "Sorry, your booking has been declined by the service provider.",
      completed: "Great news! Your booking is marked as completed.",
      cancelled: "Your booking has been cancelled.",
    };
    return insertNotification({
      recipientId,
      type: status === "approved" ? "booking_approved"
        : status === "declined" ? "booking_declined"
          : status === "completed" ? "booking_completed" : "booking_cancelled",
      title: titles[status],
      message: messages[status],
      bookingId,
      postId: bookingId,
      read: false,
    });
  },

  // Notifies a provider about a new booking request.
  createBookingRequestNotification(
    recipientId: string,
    bookingId: string,
    customerName: string,
    bookingDate: Date
  ): Promise<void> {
    return insertNotification({
      recipientId,
      type: "booking_request",
      title: "New Booking Request",
      message: `${customerName} requested a booking for ${bookingDate.toLocaleString()}`,
      bookingId,
      postId: bookingId,
      read: false,
    });
  },

  // Notifies a provider when a customer cancels a booking.
  createBookingCancelledByCustomerNotification(
    recipientId: string,
    bookingId: string,
    customerName: string,
    reason: string
  ): Promise<void> {
    return insertNotification({
      recipientId,
      type: "booking_cancelled",
      title: "Booking Cancelled by Customer",
      message: `${customerName} cancelled the booking. Reason: ${reason}`,
      bookingId,
      postId: bookingId,
      read: false,
    });
  },

  // Notifies a customer when a provider cancels a booking.
  createBookingCancelledByProviderNotification(
    recipientId: string,
    bookingId: string,
    providerName: string,
    reason: string
  ): Promise<void> {
    return insertNotification({
      recipientId,
      type: "booking_cancelled",
      title: "Booking Cancelled by Service Provider",
      message: `${providerName} cancelled the booking. Reason: ${reason}`,
      bookingId,
      postId: bookingId,
      read: false,
    });
  },

  // Notifies a customer when a booking is declined with a reason.
  createBookingDeclinedWithReasonNotification(recipientId: string, bookingId: string, reason: string): Promise<void> {
    return insertNotification({
      recipientId,
      type: "booking_declined",
      title: "Booking Declined",
      message: `Your booking has been declined. Reason: ${reason}`,
      bookingId,
      postId: bookingId,
      read: false,
    });
  },
};
