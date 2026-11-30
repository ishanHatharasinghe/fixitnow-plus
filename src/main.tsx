import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";

// Wraps the app in the browser router.
function Root() {
  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);

// Hides the static preloader after the app font is ready.
async function hideInitialPreloader() {
  const initialPreloader = document.getElementById('initial-preloader');
  if (!initialPreloader) return;

  try {
    if ('fonts' in document && typeof document.fonts?.load === 'function') {
      await Promise.race([
        document.fonts.load('1em "Rostex"'),
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    } else {
      await new Promise((resolve) => window.setTimeout(resolve, 800));
    }
  } catch (error) {
    console.warn('Font wait skipped for preloader:', error);
  }

  initialPreloader.classList.add('hidden');
  window.setTimeout(() => {
    initialPreloader.remove();
  }, 300);
}

requestAnimationFrame(() => {
  void hideInitialPreloader();
});
