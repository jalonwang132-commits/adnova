/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172033",
        line: "#dce5ef",
        field: "#f6f8fb",
        brand: "#0f766e",
        signal: "#b45309",
        muted: "#64748b"
      },
      boxShadow: {
        panel: "0 18px 42px rgba(22, 32, 51, 0.07)",
        subtle: "0 1px 2px rgba(22, 32, 51, 0.05)"
      },
      borderRadius: {
        xl: "0.9rem"
      }
    }
  },
  plugins: []
};
