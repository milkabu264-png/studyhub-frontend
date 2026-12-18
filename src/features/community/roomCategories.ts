export const roomCategories = {
  it: "ИТ",
  chemistry: "Химбио",
  languages: "Языки",
  other: "Другое",
} as const;

export type RoomCategory = keyof typeof roomCategories;

export function roomCategory(category?: string): RoomCategory {
  return category && Object.hasOwn(roomCategories, category) ? category as RoomCategory : "other";
}
