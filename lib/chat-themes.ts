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
  swatchSoft: string;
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
  accentBorder: string;
  avatarBg: string;
  avatarText: string;
  ringAccent: string;
}

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: "warm-paper",
    name: "Warm Paper",
    swatch: "#5a5345",
    swatchSoft: "#ede6da",
    lightBg: "bg-[#f3efe8]",
    darkBg: "bg-[#171816]",
    panelLight: "bg-[#fffdf9]/90 border-[#e4dbce]",
    panelDark: "bg-[#222320]/90 border-[#343530]",
    myBubbleLight: "bg-gradient-to-br from-[#615a4b] to-[#4f483b] text-[#fffdf9]",
    myBubbleDark: "bg-gradient-to-br from-[#6c6454] to-[#564f42] text-[#fffdf9]",
    partnerBubbleLight: "border border-[#e6ded2] bg-[#fffdf9] text-[#24211b]",
    partnerBubbleDark: "border border-[#383933] bg-[#292a26] text-[#f1ece3]",
    accentBg: "bg-[#5a5345] hover:bg-[#4e473b] text-white",
    accentText: "text-[#5a5345] dark:text-[#d5cab6]",
    accentBorder: "border-[#5a5345]",
    avatarBg: "bg-[#e9e1d3] dark:bg-[#3a362f]",
    avatarText: "text-[#5a5345] dark:text-[#e7dcc9]",
    ringAccent: "focus-visible:ring-[#5a5345]/40",
  },
  {
    id: "rose-clay",
    name: "Rose Clay",
    swatch: "#8e4f60",
    swatchSoft: "#f3dfe4",
    lightBg: "bg-[#f8eff1]",
    darkBg: "bg-[#1b1417]",
    panelLight: "bg-[#fffbfc]/90 border-[#ead5db]",
    panelDark: "bg-[#261d21]/90 border-[#3e2e35]",
    myBubbleLight: "bg-gradient-to-br from-[#965466] to-[#7c4352] text-white",
    myBubbleDark: "bg-gradient-to-br from-[#9c596b] to-[#7d4453] text-white",
    partnerBubbleLight: "border border-[#eddce0] bg-[#fffbfc] text-[#2c1f23]",
    partnerBubbleDark: "border border-[#46343c] bg-[#2f2429] text-[#f6ecee]",
    accentBg: "bg-[#8e4f60] hover:bg-[#7b4352] text-white",
    accentText: "text-[#8e4f60] dark:text-[#e6b6c3]",
    accentBorder: "border-[#8e4f60]",
    avatarBg: "bg-[#f3dfe4] dark:bg-[#412d35]",
    avatarText: "text-[#8e4f60] dark:text-[#f0c8d2]",
    ringAccent: "focus-visible:ring-[#8e4f60]/40",
  },
  {
    id: "sage-garden",
    name: "Sage Garden",
    swatch: "#42624c",
    swatchSoft: "#dce9df",
    lightBg: "bg-[#edf3ee]",
    darkBg: "bg-[#141a16]",
    panelLight: "bg-[#fbfdfb]/90 border-[#d3e1d6]",
    panelDark: "bg-[#1e2721]/90 border-[#303f35]",
    myBubbleLight: "bg-gradient-to-br from-[#4a6b54] to-[#3a5743] text-white",
    myBubbleDark: "bg-gradient-to-br from-[#52745c] to-[#3f5d48] text-white",
    partnerBubbleLight: "border border-[#d8e3da] bg-[#fbfdfb] text-[#1f2922]",
    partnerBubbleDark: "border border-[#35463a] bg-[#263129] text-[#e8f0ea]",
    accentBg: "bg-[#42624c] hover:bg-[#375340] text-white",
    accentText: "text-[#42624c] dark:text-[#b2d3bc]",
    accentBorder: "border-[#42624c]",
    avatarBg: "bg-[#dce9df] dark:bg-[#2a3b2f]",
    avatarText: "text-[#42624c] dark:text-[#c0dec9]",
    ringAccent: "focus-visible:ring-[#42624c]/40",
  },
  {
    id: "twilight-blue",
    name: "Twilight Blue",
    swatch: "#3e5573",
    swatchSoft: "#dce4f0",
    lightBg: "bg-[#ecf1f7]",
    darkBg: "bg-[#131820]",
    panelLight: "bg-[#fafcff]/90 border-[#d4deec]",
    panelDark: "bg-[#1c2430]/90 border-[#2e3a4c]",
    myBubbleLight: "bg-gradient-to-br from-[#455e7f] to-[#344963] text-white",
    myBubbleDark: "bg-gradient-to-br from-[#4c678a] to-[#384e69] text-white",
    partnerBubbleLight: "border border-[#d9e2ed] bg-[#fafcff] text-[#1d2530]",
    partnerBubbleDark: "border border-[#334154] bg-[#242e3b] text-[#e8eef6]",
    accentBg: "bg-[#3e5573] hover:bg-[#334761] text-white",
    accentText: "text-[#3e5573] dark:text-[#b4c8e2]",
    accentBorder: "border-[#3e5573]",
    avatarBg: "bg-[#dce4f0] dark:bg-[#273547]",
    avatarText: "text-[#3e5573] dark:text-[#c4d5eb]",
    ringAccent: "focus-visible:ring-[#3e5573]/40",
  },
  {
    id: "midnight-cocoa",
    name: "Midnight Cocoa",
    swatch: "#734f3b",
    swatchSoft: "#ede0d6",
    lightBg: "bg-[#f5ede6]",
    darkBg: "bg-[#1b1512]",
    panelLight: "bg-[#fffbf7]/90 border-[#e7d6c9]",
    panelDark: "bg-[#261e1a]/90 border-[#3f3129]",
    myBubbleLight: "bg-gradient-to-br from-[#7c5640] to-[#634331] text-white",
    myBubbleDark: "bg-gradient-to-br from-[#865d46] to-[#694835] text-white",
    partnerBubbleLight: "border border-[#e8dbd0] bg-[#fffbf7] text-[#281f1a]",
    partnerBubbleDark: "border border-[#47372f] bg-[#2f2621] text-[#f3eae2]",
    accentBg: "bg-[#734f3b] hover:bg-[#614130] text-white",
    accentText: "text-[#734f3b] dark:text-[#dfb9a2]",
    accentBorder: "border-[#734f3b]",
    avatarBg: "bg-[#ede0d6] dark:bg-[#3d2f27]",
    avatarText: "text-[#734f3b] dark:text-[#e9c8b4]",
    ringAccent: "focus-visible:ring-[#734f3b]/40",
  },
];

export function getChatTheme(id?: string): ChatTheme {
  return CHAT_THEMES.find((t) => t.id === id) ?? CHAT_THEMES[0];
}
