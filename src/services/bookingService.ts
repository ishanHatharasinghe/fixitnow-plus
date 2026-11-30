import { supabase } from "../lib/supabase";

export type BookingStatus = "pending" | "approved" | "declined" | "completed" | "cancelled";

export interface Booking {
  id: string;
  customerId: string;
  providerId: string;
  customerName: string;
  customerContact: string;
  address: string;
  homeLocation: string;
  bookingDate: Date;
  status: BookingStatus;
  createdByRole: "seeker" | "service_provider" | "admin";
  createdAt: Date;
  updatedAt: Date;
  cancellationReason?: string;
  cancelledBy?: "customer" | "provider" | "admin";
  declinedReason?: string;
}

type BookingRow = Record<string, unknown>;
type Unsubscribe = () => void;

// Converts a valid date value or database value into a Date.
function toDate(value: unknown): Date {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === "string" || typeof value === "number" ? value : 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

// Converts a database row into a booking.
function toBooking(row: BookingRow): Booking {
  return {
    ...row,
    id: String(row.id ?? ""),
    customerId: String(row.customerId ?? ""),
    providerId: String(row.providerId ?? ""),
    customerName: String(row.customerName ?? ""),
    customerContact: String(row.customerContact ?? ""),
    address: String(row.address ?? ""),
    homeLocation: String(row.homeLocation ?? ""),
    bookingDate: toDate(row.bookingDate),
    status: (row.status || "pending") as BookingStatus,
    createdByRole: (row.createdByRole || "seeker") as Booking["createdByRole"],
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
    cancellationReason: String(row.cancellationReason ?? ""),
    cancelledBy: row.cancelledBy as Booking["cancelledBy"],
    declinedReason: String(row.declinedReason ?? ""),
  };
}

// Sorts bookings from newest to oldest.
function sortByNewer(bookings: Booking[]): Booking[] {
  return bookings.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

// Loads bookings for a customer or provider.
async function fetchBookings(column: "customerId" | "providerId", id: string): Promise<Booking[]> {
  const { data, error } = await supabase.from("bookings").select("*").eq(column, id);
  if (error) throw error;
  return sortByNewer((data ?? []).map(toBooking));
}

// Loads all bookings in newest-first order.
async function fetchAllBookings(): Promise<Booking[]> {
  const { data, error } = await supabase.from("bookings").select("*").order("createdAt", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toBooking);
}

// Subscribes to booking changes for one customer or provider.
function subscribeToBookings(
  column: "customerId" | "providerId",
  id: string,
  callback: (bookings: Booking[]) => void
): Unsubscribe {
  let active = true;
  const channel = supabase
    .channel(`bookings:${column}:${id}:${crypto.randomUUID()}`)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "bookings",
      filter: `${column}=eq.${id}`,
    }, () => {
      void fetchBookings(column, id).then((bookings) => {
        if (active) callback(bookings);
      }).catch((error: unknown) => {
        console.error("Failed to refresh bookings:", error);
      });
    })
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR") console.error("Booking subscription failed:", error);
    });

  void fetchBookings(column, id).then((bookings) => {
    if (active) callback(bookings);
  }).catch((error: unknown) => {
    if (active) console.error("Failed to load bookings:", error);
  });

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export const bookingService = {
  // Creates a booking and returns its ID.
  async createBooking(payload: Omit<Booking, "id" | "createdAt" | "updatedAt" | "status">): Promise<string> {
    const { data, error } = await supabase.from("bookings").insert({
      ...payload,
      status: "pending",
      bookingDate: payload.bookingDate.toISOString(),
    }).select("id").single();
    if (error) throw error;
    return data.id;
  },

  // Finds a booking by ID.
  async getBooking(bookingId: string): Promise<Booking | null> {
    const { data, error } = await supabase.from("bookings").select("*").eq("id", bookingId).maybeSingle();
    if (error) throw error;
    return data ? toBooking(data) : null;
  },

  // Lists bookings made by a customer.
  getBookingsForCustomer(customerId: string): Promise<Booking[]> {
    return fetchBookings("customerId", customerId);
  },

  // Lists bookings assigned to a provider.
  getBookingsForProvider(providerId: string): Promise<Booking[]> {
    return fetchBookings("providerId", providerId);
  },

  // Subscribes to changes across all bookings.
  subscribeToAllBookings(callback: (bookings: Booking[]) => void, onError?: (error: Error) => void): Unsubscribe {
    let active = true;
    const channel = supabase.channel("bookings:admin")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        void fetchAllBookings().then((bookings) => {
          if (active) callback(bookings);
        }).catch((error: Error) => {
          if (active) onError?.(error);
        });
      })
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" && error) onError?.(error);
      });
    void fetchAllBookings().then((bookings) => {
      if (active) callback(bookings);
    }).catch((error: Error) => {
      if (active) onError?.(error);
    });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Updates a booking's status.
  async updateBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
    const { error } = await supabase.from("bookings").update({
      status,
      updatedAt: new Date().toISOString(),
    }).eq("id", bookingId);
    if (error) throw error;
  },

  // Cancels a booking and stores who cancelled it and why.
  async cancelBookingWithReason(
    bookingId: string,
    reason: string,
    cancelledBy: "customer" | "provider" | "admin"
  ): Promise<void> {
    const { error } = await supabase.from("bookings").update({
      status: "cancelled",
      cancellationReason: reason,
      cancelledBy,
      updatedAt: new Date().toISOString(),
    }).eq("id", bookingId);
    if (error) throw error;
  },

  // Declines a booking and stores the reason.
  async declineBookingWithReason(bookingId: string, reason: string): Promise<void> {
    const { error } = await supabase.from("bookings").update({
      status: "declined",
      declinedReason: reason,
      updatedAt: new Date().toISOString(),
    }).eq("id", bookingId);
    if (error) throw error;
  },

  // Cancels a booking.
  cancelBooking(bookingId: string): Promise<void> {
    return this.updateBookingStatus(bookingId, "cancelled");
  },

  // Marks a booking as completed.
  completeBooking(bookingId: string): Promise<void> {
    return this.updateBookingStatus(bookingId, "completed");
  },

  // Subscribes to booking changes for a customer.
  subscribeToCustomerBookings(customerId: string, callback: (bookings: Booking[]) => void): Unsubscribe {
    return subscribeToBookings("customerId", customerId, callback);
  },

  // Subscribes to booking changes for a provider.
  subscribeToProviderBookings(providerId: string, callback: (bookings: Booking[]) => void): Unsubscribe {
    return subscribeToBookings("providerId", providerId, callback);
  },
};
