export type Stop = {
  id: string;
  place: string; // "Seoul"
  country?: string; // ISO code, e.g. "KR"
  region: string; // "South Korea" or "California, United States"
  lat: number;
  lng: number;
  start: string; // YYYY-MM-DD, inclusive
  end: string; // YYYY-MM-DD, inclusive
  note?: string;
};

export type Person = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  stops: Stop[];
  updatedAt: number;
};

export const EMOJIS = [
  "🐻", "🦊", "🐼", "🐨", "🐯", "🦁", "🐸", "🐧",
  "🦉", "🐙", "🦄", "🐳", "🐰", "🐱", "🐶", "🦦",
  "🐝", "🦋", "🐢", "🦩", "🍓", "🍑", "🥟", "🧋",
  "⛄", "🎿", "🌴", "🌸", "⭐", "🍀", "🔥", "🌈",
];

export const COLORS = [
  "#ffb3c7", "#ffd6a5", "#fdffb6", "#caffbf", "#9bf6ff",
  "#a0c4ff", "#bdb2ff", "#ffc6ff", "#b8e0d2", "#f7d6e0",
];
