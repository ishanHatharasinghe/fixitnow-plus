import { useEffect, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";
import { bookingService, type Booking } from "../services/bookingService";
import { notificationService } from "../services/notificationService";

// Sends appointment reminders to the signed-in customer or provider.
const AppointmentReminderMonitor = () => {
  const { currentUser, userRole } = useAuth();
  const bookingsRef = useRef<Booking[]>([]);
  const checkingRef = useRef(false);

  useEffect(() => {
    bookingsRef.current = [];
    if (!currentUser?.uid || userRole === "admin") return;

    // Checks approved bookings and sends reminders that are due.
    const checkReminders = () => {
      if (checkingRef.current || document.visibilityState !== "visible") return;

      checkingRef.current = true;
      void (async () => {
        try {
          const dueBookings = bookingsRef.current.filter(
            (booking) => booking.status === "approved"
          );
          await Promise.all(
            dueBookings.flatMap((booking) => {
              const timeUntilAppointment = booking.bookingDate.getTime() - Date.now();
              const stage = timeUntilAppointment <= 0
                ? "overdue"
                : timeUntilAppointment <= 3 * 60 * 60 * 1000
                ? "three_hours"
                : timeUntilAppointment <= 24 * 60 * 60 * 1000
                ? "day_before"
                : null;

              return stage
                ? [notificationService.sendAppointmentReminderIfDue(booking.id, stage)]
                : [];
            })
          );
        } catch (error) {
          console.error("Failed to check appointment reminders:", error);
        } finally {
          checkingRef.current = false;
        }
      })();
    };

    // Stores the latest bookings and checks for reminders.
    const updateBookings = (bookings: Booking[]) => {
      bookingsRef.current = bookings;
      checkReminders();
    };

    const unsubscribe = userRole === "service_provider"
      ? bookingService.subscribeToProviderBookings(currentUser.uid, updateBookings)
      : bookingService.subscribeToCustomerBookings(currentUser.uid, updateBookings);
    const intervalId = window.setInterval(checkReminders, 60_000);
    // Checks reminders when the page becomes visible again.
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkReminders();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", checkReminders);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", checkReminders);
      bookingsRef.current = [];
    };
  }, [currentUser?.uid, userRole]);

  return null;
};

export default AppointmentReminderMonitor;