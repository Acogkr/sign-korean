import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({command,mode})=>{
  if(command==="build" && mode!=="preview" && process.env.VITE_QA_ENABLED==="true")throw new Error("QA fixture login is development-only; unset VITE_QA_ENABLED for builds.");
  return {
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 8787,
    strictPort: true,
    proxy: { "/api": process.env.SIGN_API_PROXY || "http://127.0.0.1:8812" },
  },
};});
