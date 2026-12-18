export const categories = {
  it: "Информатика и ИТ",
  math: "Математика и физика",
  humanities: "Гуманитарные науки",
  chemistry: "Химия и биология",
  languages: "Языки",
  other: "Другое",
} as const;

export const formats = {
  quiet: "Тишина",
  discussion: "Обсуждение",
} as const;

export type Category = keyof typeof categories;
export const MIN_CAPACITY = 2;
export const MAX_CAPACITY = 50;

// В старых комнатах и ответах API эти поля могут отсутствовать.
export interface SpaceOptions {
  category?: Category;
  capacity?: number | null;
  format?: keyof typeof formats;
  focusMinutes?: number;
}

export function categoryOf(room: { category?: string }): Category {
  return room.category && Object.hasOwn(categories, room.category) ? room.category as Category : "other";
}

export function validCapacity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_CAPACITY && value <= MAX_CAPACITY;
}

export function capacityOf(room: Pick<SpaceOptions, "capacity">) {
  return validCapacity(room.capacity) ? room.capacity : MAX_CAPACITY;
}

export function isFull(room: Pick<SpaceOptions, "capacity"> & { memberCount: number }) {
  return room.memberCount >= capacityOf(room);
}
