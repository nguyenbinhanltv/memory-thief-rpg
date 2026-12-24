import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/phudu/vietnamese-600.css";
import "@fontsource/phudu/vietnamese-700.css";
import "@fontsource/phudu/latin-600.css";
import "@fontsource/phudu/latin-700.css";
import "./ui/styles.css";
import "./ui/touch.css";
import { createRoot } from "react-dom/client";
import { language } from "./i18n";
import { App } from "./ui/App";

document.documentElement.lang = language;
if (language === "vi") document.title = "Kẻ Đánh Cắp Ký Ức";

createRoot(document.getElementById("root")!).render(<App />);
