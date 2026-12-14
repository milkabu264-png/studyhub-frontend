export const categories = {
  it: "Информатика и ИТ",
  math: "Математика и физика",
  humanities: "Гуманитарные науки",
  chemistry: "Химия и биология",
  other: "Другое",
} as const;

export const formats = {
  quiet: "Тишина",
  discussion: "Обсуждение",
} as const;

export type Category = keyof typeof categories;

// В старых комнатах и ответах API эти поля могут отсутствовать.
export interface SpaceOptions {
  category?: Category;
  capacity?: number | null;
  format?: keyof typeof formats;
  focusMinutes?: number;
}

export function categoryOf(room: SpaceOptions): Category {
  return room.category && Object.hasOwn(categories, room.category) ? room.category : "other";
}

export function isFull(room: SpaceOptions & { memberCount: number }) {
  return room.capacity != null && room.memberCount >= room.capacity;
}
