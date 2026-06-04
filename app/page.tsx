"use client";

import { useEffect, useId, useMemo, useState } from "react";

type RepeatType = "daily" | "weekly" | "every_x_days";
type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday ... 6 = Saturday

type Habit = {
  id: string;
  name: string;
  createdAt: string; // ISO string
  repeatType: RepeatType;
  repeatEvery: number | null; // for every_x_days
  weekDays: WeekDay[]; // for weekly
  completedDates: string[]; // YYYY-MM-DD in local time
};

const STORAGE_KEY = "habit-tracker:v1";

function isoTodayLocal(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function startOfDayLocal(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysBetweenLocal(a: Date, b: Date): number {
  const ms = startOfDayLocal(b).getTime() - startOfDayLocal(a).getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

function isHabitDueToday(habit: Habit, today: Date): boolean {
  const todayDay = today.getDay() as WeekDay;
  if (habit.repeatType === "daily") return true;
  if (habit.repeatType === "weekly") return habit.weekDays.includes(todayDay);

  const every = habit.repeatEvery ?? 0;
  if (!Number.isFinite(every) || every < 1) return false;
  const createdAt = new Date(habit.createdAt);
  const diffDays = daysBetweenLocal(createdAt, today);
  return diffDays >= 0 && diffDays % every === 0;
}

function normalizeLoadedHabits(value: unknown): Habit[] {
  if (!Array.isArray(value)) return [];
  const result: Habit[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    const id = typeof obj.id === "string" ? obj.id : null;
    const name = typeof obj.name === "string" ? obj.name : null;
    const createdAt = typeof obj.createdAt === "string" ? obj.createdAt : null;
    const repeatType = obj.repeatType as RepeatType;

    if (!id || !name || !createdAt) continue;
    if (repeatType !== "daily" && repeatType !== "weekly" && repeatType !== "every_x_days") {
      continue;
    }

    const repeatEveryRaw = obj.repeatEvery;
    const repeatEvery =
      typeof repeatEveryRaw === "number" && Number.isFinite(repeatEveryRaw)
        ? repeatEveryRaw
        : null;

    const weekDaysRaw = obj.weekDays;
    const weekDays = Array.isArray(weekDaysRaw)
      ? (weekDaysRaw.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) as WeekDay[])
      : [];

    const completedDatesRaw = obj.completedDates;
    const completedDates = Array.isArray(completedDatesRaw)
      ? completedDatesRaw.filter((s) => typeof s === "string")
      : [];

    result.push({
      id,
      name,
      createdAt,
      repeatType,
      repeatEvery: repeatType === "every_x_days" ? (repeatEvery ?? 1) : null,
      weekDays: repeatType === "weekly" ? weekDays : [],
      completedDates,
    });
  }
  return result;
}

const WEEKDAYS: { day: WeekDay; label: string }[] = [
  { day: 0, label: "Sun" },
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
];

export default function Home() {
  const formId = useId();
  const nameId = useId();
  const repeatTypeId = useId();
  const everyId = useId();

  const [isLoaded, setIsLoaded] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);

  const [habitName, setHabitName] = useState("");
  const [repeatType, setRepeatType] = useState<RepeatType>("daily");
  const [weekDays, setWeekDays] = useState<WeekDay[]>([1, 2, 3, 4, 5]); // weekdays by default
  const [repeatEvery, setRepeatEvery] = useState<number>(2);

  const trimmedHabitName = habitName.trim();
  const todayStr = useMemo(() => isoTodayLocal(), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setHabits([]);
        setIsLoaded(true);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      setHabits(normalizeLoadedHabits(parsed));
      setIsLoaded(true);
    } catch {
      setHabits([]);
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
    } catch {
      // ignore write errors (e.g. storage full / blocked)
    }
  }, [habits, isLoaded]);

  const dueHabits = useMemo(() => {
    const today = new Date();
    return habits.filter((h) => isHabitDueToday(h, today));
  }, [habits]);

  const todayCompletedCount = useMemo(() => {
    return dueHabits.reduce((acc, h) => acc + (h.completedDates.includes(todayStr) ? 1 : 0), 0);
  }, [dueHabits, todayStr]);

  function toggleWeekDay(day: WeekDay) {
    setWeekDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  }

  function addHabit() {
    if (!trimmedHabitName) return;

    const nowIso = new Date().toISOString();
    const safeEvery =
      repeatType === "every_x_days"
        ? Math.max(1, Math.floor(Number.isFinite(repeatEvery) ? repeatEvery : 1))
        : null;

    const safeWeekDays =
      repeatType === "weekly"
        ? (weekDays.length ? weekDays : ([new Date().getDay() as WeekDay] satisfies WeekDay[]))
        : [];

    const newHabit: Habit = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name: trimmedHabitName,
      createdAt: nowIso,
      repeatType,
      repeatEvery: safeEvery,
      weekDays: safeWeekDays,
      completedDates: [],
    };

    setHabits((prev) => [...prev, newHabit]);
    setHabitName("");
  }

  function markCompleteForToday(id: string) {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        if (h.completedDates.includes(todayStr)) return h;
        return { ...h, completedDates: [...h.completedDates, todayStr] };
      }),
    );
  }

  function unmarkCompleteForToday(id: string) {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        if (!h.completedDates.includes(todayStr)) return h;
        return { ...h, completedDates: h.completedDates.filter((d) => d !== todayStr) };
      }),
    );
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    addHabit();
  }

  return (
    <div className="min-h-screen bg-zinc-50 px-4 pb-28 pt-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 sm:pb-12 sm:pt-12">
      <main className="mx-auto w-full max-w-2xl">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Habit Tracker
              </h1>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 sm:mt-1">
                {isLoaded
                  ? dueHabits.length === 0
                    ? "Nothing due today."
                    : `${todayCompletedCount}/${dueHabits.length} due today completed`
                  : "Loading…"}
              </p>
            </div>
          </div>

          <form id={formId} onSubmit={onSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label htmlFor={nameId} className="sr-only">
                  Habit name
                </label>
                <input
                  id={nameId}
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  placeholder="Habit name (e.g. Walk 10 minutes)"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-4 text-base outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-300 focus:outline-none focus:ring-4 focus:ring-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-950 dark:placeholder:text-zinc-500 dark:focus:border-zinc-700 dark:focus:ring-zinc-700/40"
                />
              </div>

              <div>
                <label htmlFor={repeatTypeId} className="sr-only">
                  Repeat type
                </label>
                <select
                  id={repeatTypeId}
                  value={repeatType}
                  onChange={(e) => setRepeatType(e.target.value as RepeatType)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-4 text-base outline-none focus:border-zinc-300 focus:ring-4 focus:ring-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-950 dark:focus:border-zinc-700 dark:focus:ring-zinc-700/40"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="every_x_days">Every X days</option>
                </select>
              </div>
            </div>

            {repeatType === "weekly" ? (
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((w) => {
                  const active = weekDays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleWeekDay(w.day)}
                      className={`rounded-xl px-4 py-3 text-base transition ${
                        active
                          ? "bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {repeatType === "every_x_days" ? (
              <div className="max-w-sm">
                <label htmlFor={everyId} className="sr-only">
                  Repeat every (days)
                </label>
                <input
                  id={everyId}
                  type="number"
                  min={1}
                  step={1}
                  value={repeatEvery}
                  onChange={(e) => setRepeatEvery(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-4 text-base outline-none focus:border-zinc-300 focus:ring-4 focus:ring-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-950 dark:focus:border-zinc-700 dark:focus:ring-zinc-700/40"
                  placeholder="e.g. 2"
                />
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Due on day 0, {repeatEvery || 1}, {(repeatEvery || 1) * 2}, …
                </p>
              </div>
            ) : null}

            <div className="hidden sm:flex">
              <button
                type="submit"
                disabled={!trimmedHabitName}
                className="w-full rounded-xl bg-zinc-900 px-5 py-4 text-base font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-900"
              >
                Add habit
              </button>
            </div>
          </form>

          <div className="mt-6">
            {!isLoaded ? (
              <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                Loading your habits…
              </div>
            ) : dueHabits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                No habits are due today.
              </div>
            ) : (
              <ul className="space-y-2">
                {dueHabits.map((habit) => {
                  const doneToday = habit.completedDates.includes(todayStr);
                  return (
                    <li
                      key={habit.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-4 dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={doneToday}
                          onChange={() =>
                            doneToday
                              ? unmarkCompleteForToday(habit.id)
                              : markCompleteForToday(habit.id)
                          }
                          className="h-6 w-6 rounded-md border-zinc-300 text-zinc-900 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:ring-zinc-600"
                        />
                        <div className="min-w-0">
                          <div
                            className={`truncate text-base font-medium ${
                              doneToday
                                ? "text-zinc-500 line-through dark:text-zinc-400"
                                : "text-zinc-900 dark:text-zinc-50"
                            }`}
                          >
                            {habit.name}
                          </div>
                          <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                            {habit.repeatType === "daily"
                              ? "Daily"
                              : habit.repeatType === "weekly"
                                ? `Weekly • ${habit.weekDays
                                    .slice()
                                    .sort((a, b) => a - b)
                                    .map((d) => WEEKDAYS.find((w) => w.day === d)?.label)
                                    .filter(Boolean)
                                    .join(", ")}`
                                : `Every ${habit.repeatEvery ?? 1} days`}
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-zinc-200 bg-white/90 p-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80 sm:hidden">
        <button
          type="submit"
          form={formId}
          disabled={!trimmedHabitName}
          className="w-full rounded-2xl bg-zinc-900 px-5 py-4 text-base font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-900"
        >
          Add habit
        </button>
      </div>
      </div>
  );
}
