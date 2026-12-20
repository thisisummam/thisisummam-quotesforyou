export type Lang = "id" | "en";

export const copy = {
  id: {
    hint: "Ketuk amplop untuk membuka pesanmu",
    next: "Buka Amplop Berikutnya",
    preparing: "Menyiapkan pesan untukmu...",
    error: "Pesan belum bisa disiapkan. Muat ulang halaman ini.",
    openLabel: "Buka amplop",
    themeToLight: "Ganti ke mode terang",
    themeToDark: "Ganti ke mode gelap",
    language: "Bahasa",
    indonesian: "Bahasa Indonesia",
    english: "English",
    letter: "Surat",
  },
  en: {
    hint: "Tap the envelope to open your message",
    next: "Open Next Envelope",
    preparing: "Preparing your message...",
    error: "The message could not be prepared. Reload this page.",
    openLabel: "Open envelope",
    themeToLight: "Switch to light mode",
    themeToDark: "Switch to dark mode",
    language: "Language",
    indonesian: "Indonesian",
    english: "English",
    letter: "Letter",
  },
} as const;
