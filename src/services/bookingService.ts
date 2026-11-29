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

function toDate(value: unknown): Date {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === "string" || typeof value === "number" ? value : 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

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

function sortByNewer(bookings: Booking[]): Booking[] {
  return bookings.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

async function fetchBookings(column: "customerId" | "providerId", id: string): Promise<Booking[]> {
  const { data, error } = await supabase.from("bookings").select("*").eq(column, id);
  if (error) throw error;
  return sortByNewer((data ?? []).map(toBooking));
}

async function fetchAllBookings(): Promise<Booking[]> {
  const { data, error } = await supabase.from("bookings").select("*").order("createdAt", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toBooking);
}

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
  async createBooking(payload: Omit<Booking, "id" | "createdAt" | "updatedAt" | "status">): Promise<string> {
    const { data, error } = await supabase.from("bookings").insert({
      ...payload,
      status: "pending",
      bookingDate: payload.bookingDate.toISOString(),
    }).select("id").single();
    if (error) throw error;
    return data.id;
  },

  async getBooking(bookingId: string): Promise<Booking | null> {
    const { data, error } = await supabase.from("bookings").select("*").eq("id", bookingId).maybeSingle();
    if (error) throw error;
    return data ? toBooking(data) : null;
  },

  getBookingsForCustomer(customerId: string): Promise<Booking[]> {
    return fetchBookings("customerId", customerId);
  },

  getBookingsForProvider(providerId: string): Promise<Booking[]> {
    return fetchBookings("providerId", providerId);
  },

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

  async updateBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
    const { error } = await supabase.from("bookings").update({
      status,
      updatedAt: new Date().toISOString(),
    }).eq("id", bookingId);
    if (error) throw error;
  },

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

  async declineBookingWithReason(bookingId: string, reason: string): Promise<void> {
    const { error } = await supabase.from("bookings").update({
      status: "declined",
      declinedReason: reason,
      updatedAt: new Date().toISOString(),
    }).eq("id", bookingId);
    if (error) throw error;
  },

  cancelBooking(bookingId: string): Promise<void> {
    return this.updateBookingStatus(bookingId, "cancelled");
  },

  completeBooking(bookingId: string): Promise<void> {
    return this.updateBookingStatus(bookingId, "completed");
  },

  subscribeToCustomerBookings(customerId: string, callback: (bookings: Booking[]) => void): Unsubscribe {
    return subscribeToBookings("customerId", customerId, callback);
  },

  subscribeToProviderBookings(providerId: string, callback: (bookings: Booking[]) => void): Unsubscribe {
    return subscribeToBookings("providerId", providerId, callback);
  },
};
