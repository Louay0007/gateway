// daisyUI — a CSS component library: it ships no JS components to import.
// Components are class-based (`btn`, `card`, `modal`, `drawer`, …).
//
// The package and its Tailwind plugin are installed, but the plugin is
// intentionally NOT loaded in app/globals.css: its unlayered base styles
// override the app body colour and follow the OS colour scheme instead of
// the app `.dark` class. Re-add `@plugin "daisyui";` only with its base
// scoped. See `COMPONENT_CLASSES` below for a reference of what the plugin
// would provide.
export const DAISYUI_VERSION = "5.8.3";

export const DEFAULT_THEME = "light";

export const COMPONENT_CLASSES = [
  "accordion",
  "alert",
  "avatar",
  "badge",
  "breadcrumbs",
  "btn",
  "card",
  "carousel",
  "chat",
  "checkbox",
  "collapse",
  "countdown",
  "diff",
  "divider",
  "dock",
  "drawer",
  "dropdown",
  "fieldset",
  "filter",
  "footer",
  "hover-3d",
  "indicator",
  "input",
  "join",
  "kbd",
  "link",
  "list",
  "loading",
  "mask",
  "menu",
  "mockup-browser",
  "mockup-code",
  "mockup-phone",
  "mockup-window",
  "modal",
  "navbar",
  "progress",
  "radial-progress",
  "radio",
  "range",
  "rating",
  "select",
  "skeleton",
  "stack",
  "stat",
  "status",
  "steps",
  "swap",
  "tab",
  "table",
  "textarea",
  "timeline",
  "toast",
  "toggle",
  "tooltip",
  "validator",
] as const;

export type DaisyUIComponentClass = (typeof COMPONENT_CLASSES)[number];
