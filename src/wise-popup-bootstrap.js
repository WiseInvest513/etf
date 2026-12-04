import { resolveLocalAuthBypass } from "./data/model.js";

const localPreview = resolveLocalAuthBypass({
  isDev: import.meta.env.DEV,
  flag: import.meta.env.VITE_LOCAL_AUTH_BYPASS,
  hostname: window.location.hostname,
});

// Local design preview stays free of automatic promotions. Production keeps
// loading the same campaign script and configuration as before.
if (!localPreview) {
  const script = document.createElement("script");
  script.id = "wise-global-popup-script";
  script.src = "/wise-popup.js";
  script.dataset.site = "etf";
  script.dataset.configUrl = import.meta.env.DEV ? "http://127.0.0.1:3002/api/public/popup" : "https://www.wise-invest.org/api/public/popup";
  script.defer = true;
  document.head.append(script);
}
