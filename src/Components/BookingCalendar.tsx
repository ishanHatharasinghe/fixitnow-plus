import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface BookingCalendarProps {
  bookings: Array<{
    id: string;
    bookingDate: Date;
    customerName: string;
    status: string;
    address: string;
  }>;
}

// Displays bookings in a month calendar with daily details.
const BookingCalendar: React.FC<BookingCalendarProps> = ({ bookings }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const calendarBookings = bookings.filter(
    (booking) => booking.status === "pending" || booking.status === "approved"
  );

  // Formats a date as a stable year-month-day key.
  const getDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const bookingsByDate = useMemo(() => {
    const grouped = new Map<string, BookingCalendarProps["bookings"]>();
    for (const booking of calendarBookings) {
      if (Number.isNaN(booking.bookingDate.getTime())) continue;
      const key = getDateKey(booking.bookingDate);
      grouped.set(key, [...(grouped.get(key) ?? []), booking]);
    }
    return grouped;
  }, [calendarBookings]);

  // Returns the number of days in the selected month.
  const getDaysInMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  // Returns the weekday of the selected month's first day.
  const getFirstDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  // Formats a booking time for display.
  const getTimeLabel = (date: Date) => date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  // Chooses a badge style based on booking status.
  const getStatusClass = (status: string) => status === "pending"
    ? "bg-amber-100 text-amber-800"
    : "bg-green-100 text-green-800";

  // Finds bookings for a calendar day.
  const getBookingsForDate = (year: number, month: number, day: number) => {
    return bookingsByDate.get(getDateKey(new Date(year, month, day))) ?? [];
  };

  // Moves the calendar to the previous month.
  const previousMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
  };

  // Moves the calendar to the next month.
  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));
  };

  const daysInMonth = getDaysInMonth(currentDate);
  const firstDay = getFirstDayOfMonth(currentDate);
  const monthName = currentDate.toLocaleString("default", { month: "long", year: "numeric" });
  const selectedBookings = selectedDateKey ? bookingsByDate.get(selectedDateKey) ?? [] : [];
  const selectedDate = selectedDateKey
    ? new Date(`${selectedDateKey}T00:00:00`)
    : null;

  const days = [];
  for (let i = 0; i < firstDay; i++) {
    days.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i);
  }

  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold text-gray-900 text-base">{monthName}</h3>
        <div className="flex gap-1">
          <button
            onClick={previousMonth}
            className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4 text-gray-600" />
          </button>
          <button
            onClick={nextMonth}
            className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4 text-gray-600" />
          </button>
        </div>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="py-1 text-center text-[10px] font-bold text-gray-500">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          if (!day) {
            return <div key={`empty-${index}`} className="h-[68px] sm:h-[76px]" />;
          }

          const dateBookings = getBookingsForDate(
            currentDate.getFullYear(),
            currentDate.getMonth(),
            day
          );
          const hasBookings = dateBookings.length > 0;
          const dateKey = getDateKey(new Date(
            currentDate.getFullYear(),
            currentDate.getMonth(),
            day
          ));
          const isSelected = selectedDateKey === dateKey;
          const firstBooking = dateBookings[0];

          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDateKey(isSelected ? null : dateKey)}
              aria-label={`${dateBookings.length ? `${dateBookings.length} appointments on ` : ""}${currentDate.toLocaleString("default", { month: "long" })} ${day}`}
              aria-pressed={isSelected}
              title={dateBookings.map((booking) => `${booking.customerName || "Appointment"} · ${getTimeLabel(booking.bookingDate)}`).join("\n")}
              className={`h-[68px] min-w-0 rounded-lg border p-1 text-left transition-colors sm:h-[76px] ${
                isSelected
                  ? "border-[#0072D1] bg-blue-50 ring-1 ring-[#0072D1]"
                  : hasBookings
                  ? "border-blue-100 bg-blue-50/60 hover:bg-blue-100"
                  : "border-transparent bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
            >
              <span className={`block text-xs font-bold ${hasBookings ? "text-[#0072D1]" : "text-gray-700"}`}>
                {day}
              </span>
              {firstBooking && (
                <span className="mt-1 block min-w-0">
                  <span className="block truncate text-[9px] font-semibold leading-tight text-gray-700 sm:text-[10px]">
                    {firstBooking.customerName || "Appointment"}
                  </span>
                  <span className="block truncate text-[9px] leading-tight text-gray-500">
                    {getTimeLabel(firstBooking.bookingDate)}
                    {dateBookings.length > 1 ? ` +${dateBookings.length - 1}` : ""}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selectedDate && (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <h4 className="mb-2 text-xs font-bold text-gray-800">
            {selectedDate.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h4>
          {selectedBookings.length === 0 ? (
            <p className="text-xs text-gray-500">No appointments on this day.</p>
          ) : (
            <div className="space-y-2">
              {selectedBookings.map((booking) => (
                <div key={booking.id} className="flex items-start gap-2 border-l-2 border-[#0072D1] pl-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-gray-900">
                      {getTimeLabel(booking.bookingDate)} · {booking.customerName || "Appointment"}
                    </p>
                    <p className="truncate text-[11px] text-gray-600">{booking.address || "Address not provided"}</p>
                  </div>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold capitalize ${getStatusClass(booking.status)}`}>
                    {booking.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BookingCalendar;
