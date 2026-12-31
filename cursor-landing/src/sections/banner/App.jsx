import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";

const BANNER_HEIGHT_VAR = "--zaino-banner-h";
const STORAGE_KEY = "zaino-banner-promo";

export function Banner({
  variant = "default",
  size = "default",
  rounded = "none",
  icon,
  action,
  onClose,
  isClosable = false,
  layout = "row",
  children,
  className,
}) {
  const [open, setOpen] = useState(true);
  const ref = useRef(null);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === "true") setOpen(false);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !open) {
      document.documentElement.style.setProperty(BANNER_HEIGHT_VAR, "0px");
      return;
    }
    const publish = () => {
      // The banner is sticky inside a 32px-tall parent, so it scrolls away
      // on any scroll. Snap the header flush to the top then, instead of
      // leaving a gap showing the hero behind it.
      document.documentElement.style.setProperty(
        BANNER_HEIGHT_VAR,
        window.scrollY > 4 ? "0px" : `${el.offsetHeight}px`,
      );
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    window.addEventListener("scroll", publish, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", publish);
      document.documentElement.style.removeProperty(BANNER_HEIGHT_VAR);
    };
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setOpen(false);
    localStorage.setItem(STORAGE_KEY, "true");
    onClose?.();
  };

  const innerContent = (
    <div
      className={`banner-inner${layout === "center" ? " banner-inner--center" : ""}${layout === "complex" ? " banner-inner--complex" : ""}`}
    >
      {layout === "complex" ? (
        <div className="banner-complex">
          {icon && <div className="banner-complex-icon">{icon}</div>}
          <div className="banner-complex-body">{children}</div>
        </div>
      ) : (
        <>
          {icon && <div className="banner-icon">{icon}</div>}
          <div className="banner-body">{children}</div>
        </>
      )}
      {(action || isClosable) && (
        <div className="banner-actions">
          {action}
          {isClosable && (
            <button
              type="button"
              className="banner-close"
              onClick={handleClose}
              aria-label="Close banner"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={ref}
      className={`banner banner--variant-${variant} banner--size-${size} banner--rounded-${rounded}${className ? ` ${className}` : ""}`}
    >
      {innerContent}
    </div>
  );
}

export default function BannerSection() {
  return (
    <Banner variant="muted" isClosable className="banner-demo">
      <div className="banner-demo-inner">
        <p className="banner-demo-text">
          <a href="https://zaino-ai.com/changelog" className="banner-demo-link">
            <span className="banner-demo-emoji">✨</span>
            New models live — Fast runs Sonnet 5.5, Smart runs Opus 5.6, Frontier runs GPT 6.3 Astra, Fable runs Fable 5.2
            <ArrowRight
              className="banner-demo-arrow"
              size={16}
              strokeWidth={2}
              aria-hidden="true"
            />
          </a>
        </p>
      </div>
    </Banner>
  );
}
