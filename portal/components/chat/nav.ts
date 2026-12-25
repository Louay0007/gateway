import { Download, KeyRound, Settings, ShieldCheck, type LucideIcon } from "lucide-react";

/** One secondary nav entry in the chat shell. */
export type ChatNavItem = {
  title: string;
  /** Dictionary key for `title`. */
  key: string;
  href: string;
  icon: LucideIcon;
  staffOnly?: boolean;
};

/**
 * The chat shell's secondary navigation.
 *
 * Deliberately short. The conversation list is the primary navigation now;
 * everything else is a destination you leave chat for, and there are only
 * four of them. "Usage" and "plan" are not listed separately because they
 * are tabs of one settings page — listing them twice is how a product grows
 * two mental models of the same screen.
 */
export const chatNav: ChatNavItem[] = [
  { title: "Settings", key: "nav.settings", href: "/dashboard/settings?tab=profile", icon: Settings },
  { title: "API keys", key: "nav.keys", href: "/dashboard/keys", icon: KeyRound },
  { title: "Download", key: "nav.download", href: "/download", icon: Download },
  { title: "Operations", key: "nav.console", href: "/admin", icon: ShieldCheck, staffOnly: true },
];
