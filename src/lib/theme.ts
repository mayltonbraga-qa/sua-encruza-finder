// "Pedra quente" palette. Same values as src/styles.css, ready to be used
// in the React Native (Expo) version with useColorScheme().
export const palette = {
  light: {
    background: "#FAF9F7", surface: "#EFEDE9", primary: "#44403C", accent: "#A8A29E",
    text: "#1C1917", success: "#16A34A", warning: "#D97706", error: "#DC2626", info: "#2563EB",
    onPrimary: "#FAF9F7",
  },
  dark: {
    background: "#161615", surface: "#242423", primary: "#ECE7E2", accent: "#A7A29F",
    text: "#EFEEED", success: "#4ADE80", warning: "#FBBF24", error: "#F87171", info: "#60A5FA",
    onPrimary: "#161615",
  },
} as const;
export type Palette = (typeof palette)["light"];
