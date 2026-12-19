export type ChatThemeId =
  | "warm-paper"
  | "rose-clay"
  | "sage-garden"
  | "twilight-blue"
  | "midnight-cocoa";

export interface ChatTheme {
  id: ChatThemeId;
  name: string;
  swatch: string;
  lightBg: string;
  darkBg: string;
  myBubbleLight: string;
  myBubbleDark: string;
  partnerBubbleLight: string;
  partnerBubbleDark: string;
  accentBg: string;
  accentText: string;
  avatarBg: string;
  avatarText: string;
}

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: "warm-paper",
    name: "Warm Paper",
    swatch: "#625b4d",
    lightBg: "bg-[#f5f2ec]",
    darkBg: "bg-[#20211f]",
    myBubbleLight: "bg-[#5e584a] text-white",
    myBubbleDark: "bg-[#625b4d] text-white",
    partnerBubbleLight: "border border-[#ebe5da] bg-white text-[#292821]",
    partnerBubbleDark: "bg-[#353631] text-[#eee9df]",
    accentBg: "bg-[#625b4d] text-white",
    accentText: "text-[#625b4d]",
    avatarBg: "bg-[#e7dfd1]",
    avatarText: "text-[#625b4d]",
  },
  {
    id: "rose-clay",
    name: "Rose Clay",
    swatch: "#8c5663",
    lightBg: "bg-[#faf3f4]",
    darkBg: "bg-[#231d20]",
    myBubbleLight: "bg-[#8c5663] text-white",
    myBubbleDark: "bg-[#8c5663] text-white",
    partnerBubbleLight: "border border-[#eedfe2] bg-white text-[#2e2326]",
    partnerBubbleDark: "bg-[#382e32] text-[#f4eaec]",
    accentBg: "bg-[#8c5663] text-white",
    accentText: "text-[#8c5663]",
    avatarBg: "bg-[#f2dfe3]",
    avatarText: "text-[#8c5663]",
  },
  {
    id: "sage-garden",
    name: "Sage Garden",
    swatch: "#4b6654",
    lightBg: "bg-[#f1f5f1]",
    darkBg: "bg-[#1c221e]",
    myBubbleLight: "bg-[#4b6654] text-white",
    myBubbleDark: "bg-[#4b6654] text-white",
    partnerBubbleLight: "border border-[#dde6df] bg-white text-[#222c25]",
    partnerBubbleDark: "bg-[#2d3630] text-[#e7efe9]",
    accentBg: "bg-[#4b6654] text-white",
    accentText: "text-[#4b6654]",
    avatarBg: "bg-[#dce7df]",
    avatarText: "text-[#4b6654]",
  },
  {
    id: "twilight-blue",
    name: "Twilight Blue",
    swatch: "#485c75",
    lightBg: "bg-[#f1f4f8]",
    darkBg: "bg-[#1b2026]",
    myBubbleLight: "bg-[#485c75] text-white",
    myBubbleDark: "bg-[#485c75] text-white",
    partnerBubbleLight: "border border-[#dde4ed] bg-white text-[#202731]",
    partnerBubbleDark: "bg-[#2c333d] text-[#e8eef5]",
    accentBg: "bg-[#485c75] text-white",
    accentText: "text-[#485c75]",
    avatarBg: "bg-[#dce4ef]",
    avatarText: "text-[#485c75]",
  },
  {
    id: "midnight-cocoa",
    name: "Midnight Cocoa",
    swatch: "#735340",
    lightBg: "bg-[#f7f2ee]",
    darkBg: "bg-[#211c19]",
    myBubbleLight: "bg-[#735340] text-white",
    myBubbleDark: "bg-[#735340] text-white",
    partnerBubbleLight: "border border-[#eadfd7] bg-white text-[#2b221d]",
    partnerBubbleDark: "bg-[#362e29] text-[#f2eae4]",
    accentBg: "bg-[#735340] text-white",
    accentText: "text-[#735340]",
    avatarBg: "bg-[#ede0d6]",
    avatarText: "text-[#735340]",
  },
];

export function getChatTheme(id?: string): ChatTheme {
  return CHAT_THEMES.find((t) => t.id === id) ?? CHAT_THEMES[0];
}
