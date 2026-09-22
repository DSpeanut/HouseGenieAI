import React, { useState } from 'react';

interface CalendarProps {
  selectedDate: Date | null;
  onDateSelect: (date: Date) => void;
  className?: string;
  markedDates?: Date[];
}

export const Calendar: React.FC<CalendarProps> = ({
  selectedDate,
  onDateSelect,
  className = '',
  markedDates = []
}) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];

    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }

    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }

    return days;
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const goToPreviousMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const isSameDay = (date1: Date, date2: Date) => {
    return date1.getFullYear() === date2.getFullYear() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getDate() === date2.getDate();
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return isSameDay(date, today);
  };

  const isSelected = (date: Date) => {
    return selectedDate !== null && isSameDay(date, selectedDate);
  };

  const isMarked = (date: Date) => {
    return markedDates.some((marked) => isSameDay(date, marked));
  };

  const isPastDate =(date: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const compareDate = new Date(date);
    compareDate.setHours(0, 0, 0, 0);
    return compareDate < today;
  };

  const formatDateDisplay = (date: Date) => {
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const days = getDaysInMonth(currentMonth);

  return (
    <div className={`bg-white rounded-xl shadow-md border border-gray-200 ${className}`}>
      {selectedDate && (
        <div className="bg-purple-50 border-b border-purple-200 px-4 py-3">
          <p className="text-sm text-purple-700">
            <span className="font-medium">Selected:</span>{' '}
            {formatDateDisplay(selectedDate)}
          </p>
        </div>
      )}

      <div className="px-4 py-3 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <button
            onClick={goToPreviousMonth}
            className="p-2 hover:bg-purple-50 rounded-lg transition-colors text-gray-600 hover:text-purple-600"
            aria-label="Previous month"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>

          <h3 className="text-lg font-semibold text-gray-900">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h3>

          <button
            onClick={goToNextMonth}
            className="p-2 hover:bg-purple-50 rounded-lg transition-colors text-gray-600 hover:text-purple-600"
            aria-label="Next month"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
        <div className="grid grid-cols-7 gap-1">
          {dayNames.map((day) => (
            <div
              key={day}
              className="text-xs font-medium text-gray-500 text-center py-1"
            >
              {day}
            </div>
          ))}
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="grid grid-cols-7 gap-1">
          {days.map((date, index) => {
            if (date === null) {
              return <div key={`empty-${index}`} className="p-2" />;
            }

            const selected = isSelected(date);
            const today = isToday(date);
            const past = isPastDate(date);
            const marked = isMarked(date);

            return (
              <button
                key={date.toISOString()}
                onClick={() => !past && onDateSelect(date)}
                disabled={past}
                className={`
                  relative p-2 rounded-lg text-sm font-medium transition-all
                  ${selected
                    ? 'bg-purple-600 text-white shadow-md hover:bg-purple-700'
                    : today
                      ? 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                      : past
                        ? 'text-gray-300 cursor-not-allowed'
                        : 'text-gray-700 hover:bg-purple-50 hover:text-purple-700'
                  }
                  ${!past ? 'cursor-pointer' : 'cursor-not-allowed'}
                `}
                aria-label={`Select ${formatDateDisplay(date)}${marked ? ' (has appointment)' : ''}`}
                aria-pressed={selected}
                aria-disabled={past}
              >
                {date.getDate()}

                {marked ? (
                  <span
                    className={`absolute bottom-0.5 left-1/2 transform -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
                      selected ? 'bg-white' : 'bg-orange-500'
                    }`}
                  />
                ) : today && !selected && (
                  <span className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-1 h-1 bg-purple-600 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDate && (
        <div className="px-4 py-3 border-t border-gray-200">
          <button
            onClick={() => {
              setCurrentMonth(new Date());
              onDateSelect(new Date());
            }}
            className="w-full text-sm text-purple-700 hover:text-purple-800 font-medium py-2 px-4 rounded-lg hover:bg-purple-50 transition-colors"
          >
            Jump to Today
          </button>
        </div>
      )}
    </div>
  );
};
