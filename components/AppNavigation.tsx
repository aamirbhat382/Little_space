"use client";

import {
  CalendarHeart,
  Heart,
  Image as ImageIcon,
  LockKeyhole,
  MessageCircle,
  Moon,
  Settings2,
  Sun,
} from "lucide-react";
import type { ChatTheme } from "@/lib/chat-themes";

export type AppSection =
  | "chat"
  | "memories"
  | "gallery"
  | "our-space"
  | "settings";

interface AppNavigationProps {
  active: AppSection;
  onSelect: (section: AppSection) => void;
  onLock: () => void;
  onToggleDark: () => void;
  dark: boolean;
  theme: ChatTheme;
  panelClass: string;
  mutedClass: string;
  partnerDisplay: string;
  partnerOnline: boolean;
  daysTogether: number | null;
  unreadCount: number;
  photoCount: number;
  readyCapsulesCount: number;
}

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  icon: typeof MessageCircle;
}> = [
  { id: "chat", label: "Chat", icon: MessageCircle },
  { id: "memories", label: "Memories", icon: CalendarHeart },
  { id: "gallery", label: "Gallery", icon: ImageIcon },
  { id: "our-space", label: "Our Space", icon: Heart },
  { id: "settings", label: "Settings", icon: Settings2 },
];

export function DesktopSideNav({
  active,
  onSelect,
  onLock,
  onToggleDark,
  dark,
  theme,
  panelClass,
  mutedClass,
  partnerDisplay,
  partnerOnline,
  daysTogether,
  unreadCount,
  photoCount,
  readyCapsulesCount,
}: AppNavigationProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className={`hidden min-h-0 w-[224px] shrink-0 flex-col justify-between rounded-[28px] border p-3.5 shadow-sm backdrop-blur-xl lg:flex ${panelClass}`}
    >
      <div className="space-y-4">
        <div
          className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 ${
            dark ? "bg-white/[0.04]" : "bg-black/[0.025]"
          }`}
        >
          <div
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm ${theme.avatarBg} ${theme.avatarText}`}
          >
            <Heart size={16} className="fill-current/15" />
            {partnerOnline && (
              <span
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                aria-label="Partner online"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-medium tracking-tight">
              {partnerDisplay}
            </p>
            <p className={`truncate text-[11px] tabular-nums ${mutedClass}`}>
              {partnerOnline
                ? "Online now"
                : daysTogether
                ? `Day ${daysTogether} together`
                : "Private space"}
            </p>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const count =
              item.id === "chat"
                ? unreadCount
                : item.id === "memories"
                ? readyCapsulesCount
                : item.id === "gallery"
                ? photoCount
                : 0;
            const emphasizeCount =
              (item.id === "chat" && unreadCount > 0) ||
              (item.id === "memories" && readyCapsulesCount > 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-left text-[13.5px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 ${theme.ringAccent} ${
                  isActive
                    ? dark
                      ? "bg-white/[0.11] text-[#f5f0e7] shadow-sm"
                      : "bg-[#f1ebe0] text-[#24211b] shadow-sm"
                    : `${mutedClass} ${
                        dark
                          ? "hover:bg-white/[0.05] hover:text-[#eee9df]"
                          : "hover:bg-black/[0.035] hover:text-[#24211b]"
                      }`
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    size={17}
                    className={`shrink-0 ${
                      isActive
                        ? theme.accentText
                        : "opacity-80"
                    } ${
                      item.id === "our-space" && isActive ? "fill-current/20" : ""
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {count > 0 && (
                  <span
                    className={`shrink-0 tabular-nums text-[11px] ${
                      emphasizeCount
                        ? `rounded-full px-2 py-0.5 font-semibold text-white ${theme.accentBg}`
                        : "opacity-60"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div
        className={`space-y-1 border-t pt-3 ${
          dark ? "border-white/[0.08]" : "border-black/[0.07]"
        }`}
      >
        <button
          type="button"
          onClick={onToggleDark}
          className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3.5 py-2 text-[13px] font-medium transition-colors ${mutedClass} ${
            dark ? "hover:bg-white/[0.05] hover:text-white" : "hover:bg-black/[0.035] hover:text-[#24211b]"
          }`}
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
          <span className="whitespace-nowrap">{dark ? "Light mode" : "Dark mode"}</span>
        </button>
        <button
          type="button"
          onClick={onLock}
          className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3.5 py-2 text-[13px] font-medium transition-colors ${mutedClass} ${
            dark ? "hover:bg-white/[0.05] hover:text-white" : "hover:bg-black/[0.035] hover:text-[#24211b]"
          }`}
        >
          <LockKeyhole size={16} />
          <span className="whitespace-nowrap">Lock space</span>
        </button>
      </div>
    </aside>
  );
}

export function MobileBottomNav({
  active,
  onSelect,
  dark,
  theme,
  mutedClass,
  unreadCount,
  readyCapsulesCount,
}: Pick<
  AppNavigationProps,
  | "active"
  | "onSelect"
  | "dark"
  | "theme"
  | "mutedClass"
  | "unreadCount"
  | "readyCapsulesCount"
>) {
  return (
    <nav
      aria-label="Primary navigation"
      className={`mt-2 grid shrink-0 grid-cols-5 items-center rounded-[22px] border px-1 py-1 shadow-sm backdrop-blur-xl lg:hidden ${
        dark
          ? "border-[#343530] bg-[#1e1f1c]/92"
          : "border-[#e3dbce] bg-[#fffdf9]/92"
      }`}
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.id;
        const showAlert =
          (item.id === "chat" && unreadCount > 0) ||
          (item.id === "memories" && readyCapsulesCount > 0);
        const alertCount =
          item.id === "chat" ? unreadCount : readyCapsulesCount;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={isActive ? "page" : undefined}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[10px] font-medium tracking-tight transition-colors active:scale-95 ${
              isActive
                ? `${theme.accentText} ${dark ? "bg-white/[0.08]" : "bg-[#f2ece1]"}`
                : mutedClass
            }`}
          >
            <span className="relative flex items-center justify-center">
              <Icon
                size={19}
                className={
                  item.id === "our-space" && isActive ? "fill-current/20" : ""
                }
              />
              {showAlert && (
                <span
                  className={`absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-semibold tabular-nums text-white ${theme.accentBg}`}
                >
                  {alertCount > 9 ? "9+" : alertCount}
                </span>
              )}
            </span>
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
