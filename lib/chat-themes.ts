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
  panelLight: string;
  panelDark: string;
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
    panelLight: "bg-[#fffdf8] border-[#e9e2d7]",
    panelDark: "bg-[#2b2c29] border-[#41413c]",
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
    lightBg: "bg-[#f9eef0]",
    darkBg: "bg-[#231a1e]",
    panelLight: "bg-[#fffafb] border-[#edd9de]",
    panelDark: "bg-[#2f2328] border-[#4b3840]",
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
    lightBg: "bg-[#edf4ee]",
    darkBg: "bg-[#19211b]",
    panelLight: "bg-[#fafdfb] border-[#d5e3d8]",
    panelDark: "bg-[#232e26] border-[#394a3e]",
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
    lightBg: "bg-[#edf2f8]",
    darkBg: "bg-[#181e26]",
    panelLight: "bg-[#fafcff] border-[#d6e0ec]",
    panelDark: "bg-[#232b36] border-[#384556]",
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
    lightBg: "bg-[#f5ede6]",
    darkBg: "bg-[#201915]",
    panelLight: "bg-[#fffbf8] border-[#e8d9ce]",
    panelDark: "bg-[#2d241f] border-[#473930]",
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
