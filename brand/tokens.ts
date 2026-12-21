// Lagom design tokens for the app's code: the same values as tokens.css, which is the source. Change a value there first.
export const colors = {
  "light": {
    "bg": "#F5EFE3",
    "surface": "#FBF7EE",
    "text": "#2B2723",
    "muted": "#6A6153",
    "border": "#DDD3C0",
    "brand": "#8A2F4A",
    "brand-text": "#8A2F4A",
    "onbrand": "#FFF8EC",
    "marker": "#F2D27A",
    "success": "#36633A",
    "warning": "#8A5A00",
    "danger": "#A3261B"
  },
  "dark": {
    "bg": "#1E1A17",
    "surface": "#28231F",
    "text": "#F1E9DB",
    "muted": "#B3A690",
    "border": "#3C342C",
    "brand": "#D9788F",
    "brand-text": "#E8A1B3",
    "onbrand": "#2A0F18",
    "marker": "#6A561A",
    "success": "#8FC48F",
    "warning": "#E0B050",
    "danger": "#F08A7C"
  }
} as const;
export const fonts = { heading: 'Fraunces', body: 'HankenGrotesk', figures: 'Fraunces' } as const;
export const space = [4, 8, 12, 16, 24, 32, 48, 64] as const;
export const radius = { s: 4, m: 8, l: 10, phone: 30 } as const;
