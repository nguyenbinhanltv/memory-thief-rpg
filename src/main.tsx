import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/phudu/vietnamese-600.css";
import "@fontsource/phudu/vietnamese-700.css";
import "@fontsource/phudu/latin-600.css";
import "@fontsource/phudu/latin-700.css";
import "./ui/styles.css";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";

createRoot(document.getElementById("root")!).render(<App />);
