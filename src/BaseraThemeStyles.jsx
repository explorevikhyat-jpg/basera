export default function BaseraThemeStyles() {
  return (
    <style>{`
        :root {
          --ink: #1E2A38; --muted: #465261; --kraft: #EDE3CF; --paper: #FFFDF7; --marigold: #E9A23B; --marigold-text: #805000; --stamp: #B23A2E; --sage: #4E7052; --panel: #1E2A38; --panel-text: #EDE3CF; --focus-ring: #805000;
          --hover-glow: rgba(233, 162, 59, 0.22);
          --hover-glow-lg: 0 0 20px rgba(233, 162, 59, 0.25), 0 8px 24px -6px rgba(30, 42, 56, 0.15);
          --hover-card-border: rgba(233, 162, 59, 0.45);
          --btn-hover-brightness: 1.05;
        }
        .basera-app[data-theme='dark'] {
          --ink: #EDE3CF; --muted: #C3CAD3; --kraft: #141A22; --paper: #222933; --marigold: #F0B255; --marigold-text: #F0B255; --stamp: #E2695C; --sage: #86BF8A; --panel: #0D1218; --panel-text: #EDE3CF; --focus-ring: #F0B255;
          --hover-glow: rgba(240, 178, 85, 0.35);
          --hover-glow-lg: 0 0 24px rgba(240, 178, 85, 0.3), 0 10px 28px -6px rgba(0, 0, 0, 0.6);
          --hover-card-border: rgba(240, 178, 85, 0.6);
          --btn-hover-brightness: 1.15;
        }
        html, body { margin: 0; background: #EDE3CF; }
        html[data-theme='dark'], html[data-theme='dark'] body { background: #141A22; }
        .basera-hero { padding-top: calc(2.5rem + env(safe-area-inset-top, 0px)) !important; }
        .basera-footer { padding-bottom: calc(2rem + env(safe-area-inset-bottom, 0px)) !important; }

        /* base colour transitions (zero specificity so component rules below win) */
        :where(.basera-app, .basera-app *) { transition: background-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), color 0.2s cubic-bezier(0.16, 1, 0.3, 1); }

        .basera-app[data-theme='dark'] select:not(.hero-select) { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23EDE3CF'/%3E%3C/svg%3E") !important; }
        .basera-app[data-theme='dark'] .stamp-surface { background: rgba(34,41,51,0.9) !important; }
        .font-mono { font-family: 'Space Mono', monospace; }
        button { cursor: pointer; }
        input[type=range] { accent-color: var(--marigold); }
        select { color: var(--ink); color-scheme: light; background-color: transparent; appearance: none; -webkit-appearance: none; -moz-appearance: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%231E2A38'/%3E%3C/svg%3E");
          background-repeat: no-repeat; background-position: right 2px center; padding-right: 18px; }
        .basera-app[data-theme='dark'] select { color-scheme: dark; }
        select.hero-select { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23EDE3CF'/%3E%3C/svg%3E"); }
        select option, select optgroup { color: var(--ink); background-color: var(--paper); }
        select option:checked { color: #1E2A38; background-color: #E9A23B; }
        select option:hover { color: #1E2A38; background-color: #F5D7A3; }
        .basera-app[data-theme='dark'] select option:checked,
        .basera-app[data-theme='dark'] select option:hover { color: #141A22; background-color: #F0B255; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
        *:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 3px; }

        /* ---- Primary category nav: glow + elevation ---- */
        .category-pill { position: relative; padding: 6px 14px; border-radius: 6px; transition: color 220ms ease, background-color 220ms ease, box-shadow 250ms ease, transform 200ms ease; }
        .category-pill:hover { transform: translateY(-2px); background: rgba(233, 162, 59, 0.12); box-shadow: 0 0 16px var(--hover-glow), 0 2px 8px -2px rgba(0, 0, 0, 0.15); }
        .category-pill.active-tab { background: rgba(233, 162, 59, 0.18); box-shadow: 0 0 12px var(--hover-glow); border-bottom: 2px solid var(--marigold); }

        /* ---- Pinned-notice cards keep their tilt until hovered ---- */
        .notice-card { border-radius: 6px; transform: rotate(var(--tilt, 0deg));
          transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 260ms cubic-bezier(0.16, 1, 0.3, 1), border-color 220ms ease, background-color 0.2s; }
        .notice-card:hover { transform: rotate(0deg) translateY(-3px) scale(1.008); box-shadow: var(--hover-glow-lg) !important; border-color: var(--hover-card-border) !important; }
        .card-img-zoom { transition: transform 450ms cubic-bezier(0.2, 0.8, 0.2, 1); }
        .notice-card:hover .card-img-zoom { transform: scale(1.05); }
        .card-title { transition: color 200ms ease; }
        .notice-card:hover .card-title { color: var(--marigold-text) !important; }

        /* ---- Buttons ---- */
        .basera-app button { transition: transform 180ms ease, box-shadow 220ms ease, filter 180ms ease, background-color 180ms ease, color 180ms ease, border-color 180ms ease; }
        .basera-app button:not(:disabled):not(.no-lift):not(.category-pill):not(.underline):hover { transform: translateY(-1.5px); box-shadow: 0 4px 14px var(--hover-glow); filter: brightness(var(--btn-hover-brightness)); }
        .basera-app button:not(:disabled):not(.no-lift):not(.category-pill):active { transform: translateY(0) scale(0.99); }
        .basera-app button.underline:hover, .link-interactive:hover { color: var(--marigold) !important; }
        .icon-hover-btn { border-radius: 999px; }
        .basera-app .icon-hover-btn:not(:disabled):hover { transform: scale(1.1); filter: drop-shadow(0 0 6px var(--hover-glow)); box-shadow: none; color: var(--marigold) !important; }

        /* ---- Form fields ---- */
        .basera-app select:hover, .basera-app input:not([type=range]):not([type=checkbox]):hover, .basera-app textarea:hover { box-shadow: 0 1px 0 0 var(--hover-card-border); }
        .basera-app select:focus, .basera-app input:not([type=range]):not([type=checkbox]):focus, .basera-app textarea:focus { outline: none; box-shadow: 0 2px 0 0 var(--marigold); }
        .search-box:focus-within { border-color: var(--marigold) !important; box-shadow: 0 0 0 3px var(--hover-glow); }
        .search-box input { box-shadow: none !important; }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { transition: none !important; animation: none !important; }
          .notice-card:hover { transform: rotate(var(--tilt, 0deg)) !important; }
          .basera-app button:hover, .category-pill:hover { transform: none !important; }
          .notice-card:hover .card-img-zoom { transform: none; }
        }
      `}</style>
  );
}

