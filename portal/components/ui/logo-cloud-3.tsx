import { InfiniteSlider } from "@/components/ui/infinite-slider";
import { cn } from "@/lib/utils";

type Logo = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
};

type LogoCloudProps = React.ComponentProps<"div"> & {
  logos: Logo[];
};

export function LogoCloud({ className, logos, ...props }: LogoCloudProps) {
  return (
    <div
      {...props}
      className={cn(
        "overflow-hidden py-4 [mask-image:linear-gradient(to_right,transparent,black,transparent)]",
        className
      )}
    >
      <InfiniteSlider gap={42} reverse speed={40} speedOnHover={15}>
        {logos.map((logo) => (
          /*
           * NO `dark:` INVERT. The landing's Christmas scope is a light snow
           * canvas (#CBE3F4) even though <html> carries `dark`, so the old
           * `dark:invert` turned six of the eight marks white on a pale
           * ground. The rail keeps each mark's own colour and softens it
           * with opacity instead.
           */
          <img
            alt={logo.alt}
            className="pointer-events-none h-8 select-none opacity-65 transition-opacity hover:opacity-100 md:h-10"
            height={logo.height || "auto"}
            key={`logo-${logo.alt}`}
            loading="lazy"
            src={logo.src}
            width={logo.width || "auto"}
          />
        ))}
      </InfiniteSlider>
    </div>
  );
}