import { useEffect, useState } from "react";
import { X } from "lucide-react";

const BANNER_HEIGHT_VAR = "--zaino-banner-h";

export function Banner({
  id,
  xColor,
  variant = "normal",
  changeLayout = true,
  height = "3rem",
  rainbowColors = [
    "rgba(0,149,255,0.56)",
    "rgba(231,77,255,0.77)",
    "rgba(255,0,0,0.73)",
    "rgba(131,255,166,0.66)",
  ],
  children,
  className,
}) {
  const [open, setOpen] = useState(true);
  const globalKey = id ? `nd-banner-${id}` : null;

  useEffect(() => {
    if (globalKey) setOpen(localStorage.getItem(globalKey) !== "true");
  }, [globalKey]);

  if (!open) return null;

  return (
    <div
      id={id}
      className={`banner${variant === "normal" ? " banner-normal" : ""}${variant === "rainbow" ? " banner-rainbow" : ""}${className ? ` ${className}` : ""}`}
      style={{ height }}
    >
      {changeLayout && open ? (
        <style>
          {globalKey
            ? `:root:not(.${globalKey}) { ${BANNER_HEIGHT_VAR}: ${height}; }`
            : `:root { ${BANNER_HEIGHT_VAR}: ${height}; }`}
        </style>
      ) : null}
      {globalKey ? (
        <style>{`.${globalKey} { ${BANNER_HEIGHT_VAR}: 0px; }`}</style>
      ) : null}
      {globalKey ? (
        <script
          dangerouslySetInnerHTML={{
            __html: `if (localStorage.getItem('${globalKey}') === 'true') document.documentElement.classList.add('${globalKey}');`,
          }}
        />
      ) : null}

      {variant === "rainbow" ? flow({ colors: rainbowColors }) : null}
      {children}
      {id ? (
        <button
          type="button"
          aria-label="Close Banner"
          onClick={() => {
            setOpen(false);
            if (globalKey) {
              localStorage.setItem(globalKey, "true");
              window.dispatchEvent(new Event("banner-status-changed"));
            }
          }}
          className="banner-close"
        >
          <X color={xColor} />
        </button>
      ) : null}
    </div>
  );
}

const maskImage =
  "linear-gradient(to bottom,white,transparent), radial-gradient(circle at top center, white, transparent)";

function flow({ colors }) {
  return (
    <>
      <div
        className="banner-flow"
        style={{
          maskImage,
          maskComposite: "intersect",
          animation: "fd-moving-banner 20s linear infinite",
          backgroundImage: `repeating-linear-gradient(70deg, ${[...colors, colors[0]].map((color, i) => `${color} ${(i * 50) / colors.length}%`).join(", ")})`,
          backgroundSize: "200% 100%",
          filter: "saturate(2)",
        }}
      />
      <style>
        {`@keyframes fd-moving-banner {
            from { background-position: 0% 0;  }
            to { background-position: 100% 0;  }
         }`}
      </style>
    </>
  );
}

export default function BannerSection() {
  return (
    <Banner
      id="promo"
      variant="rainbow"
      className="banner-demo"
      rainbowColors={[
        "rgba(231,77,255,0.77)",
        "rgba(231,77,255,0.77)",
        "transparent",
        "rgba(231,77,255,0.77)",
        "transparent",
        "rgba(231,77,255,0.77)",
        "transparent",
      ]}
    >
      <a href="/pricing">
        20% off every plan — until 31 December. New checkouts only. See pricing →
      </a>
    </Banner>
  );
}
