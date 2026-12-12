// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Reglas del React Compiler que llegaron con eslint-config-expo 58. El
    // compilador no está activado en la app y el código que señalan funciona;
    // quedan como avisos hasta refactorizarlo (componentes auxiliares definidos
    // dentro de pantallas, refs leídas en render, etc.).
    rules: {
      "react-hooks/static-components": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
    },
  },
]);
