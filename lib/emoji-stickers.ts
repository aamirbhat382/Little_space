export interface EmojiItem {
  e: string;
  k: string;
}

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: EmojiItem[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "love",
    label: "Love",
    icon: "❤️",
    items: [
      { e: "❤️", k: "heart red love" },
      { e: "🩷", k: "pink heart love cute" },
      { e: "🧡", k: "orange heart love warm" },
      { e: "💛", k: "yellow heart love gold" },
      { e: "💚", k: "green heart love" },
      { e: "🩵", k: "light blue heart love" },
      { e: "💙", k: "blue heart love" },
      { e: "💜", k: "purple heart love" },
      { e: "🤎", k: "brown heart cozy" },
      { e: "🖤", k: "black heart love" },
      { e: "🤍", k: "white heart pure love" },
      { e: "🩶", k: "grey heart" },
      { e: "💕", k: "two hearts love" },
      { e: "💞", k: "revolving hearts love" },
      { e: "💓", k: "beating heart love" },
      { e: "💗", k: "growing heart love" },
      { e: "💖", k: "sparkling heart love" },
      { e: "💘", k: "arrow heart cupid love" },
      { e: "💝", k: "ribbon heart gift love" },
      { e: "💟", k: "heart decoration" },
      { e: "❣️", k: "heart exclamation" },
      { e: "❤️‍🔥", k: "heart on fire passion" },
      { e: "❤️‍🩹", k: "mending heart healing" },
      { e: "💔", k: "broken heart sad" },
      { e: "💌", k: "love letter envelope" },
      { e: "💋", k: "kiss lips" },
      { e: "😘", k: "kiss face blowing kiss" },
      { e: "😗", k: "kissing face" },
      { e: "😙", k: "kissing smiling eyes" },
      { e: "😚", k: "kissing closed eyes" },
      { e: "🥰", k: "hearts smiling love adore" },
      { e: "😍", k: "heart eyes love crush" },
      { e: "🤩", k: "star struck wow" },
      { e: "🫶", k: "heart hands love" },
      { e: "🫂", k: "hug cuddle comfort" },
      { e: "👩‍❤️‍👨", k: "couple love" },
      { e: "👩‍❤️‍💋‍👨", k: "couple kiss love" },
      { e: "💑", k: "couple heart" },
      { e: "💍", k: "ring forever promise" },
      { e: "🌹", k: "rose flower romance" },
      { e: "🌷", k: "tulip flower spring" },
      { e: "🌸", k: "cherry blossom pink flower" },
      { e: "💐", k: "bouquet flowers gift" },
      { e: "🌺", k: "hibiscus flower" },
      { e: "🌻", k: "sunflower happy flower" },
      { e: "✨", k: "sparkles magic shine" },
      { e: "🎀", k: "ribbon bow cute" },
      { e: "🧸", k: "teddy bear cuddle cute" },
    ],
  },
  {
    id: "smileys",
    label: "Smileys",
    icon: "😊",
    items: [
      { e: "😀", k: "grin happy smile" },
      { e: "😃", k: "smile happy big" },
      { e: "😄", k: "laugh smile joy" },
      { e: "😁", k: "beam grin happy" },
      { e: "😆", k: "laugh squinting" },
      { e: "😅", k: "sweat smile nervous" },
      { e: "🤣", k: "rofl laugh cry funny" },
      { e: "😂", k: "laugh tears funny" },
      { e: "🙂", k: "slight smile calm" },
      { e: "🙃", k: "upside down silly" },
      { e: "🫠", k: "melting cute shy" },
      { e: "😉", k: "wink flirt" },
      { e: "😊", k: "blush smile happy warm" },
      { e: "😇", k: "angel halo innocent" },
      { e: "😌", k: "relieved peaceful calm" },
      { e: "😋", k: "yum delicious playful" },
      { e: "😛", k: "tongue playful" },
      { e: "😜", k: "wink tongue silly" },
      { e: "🤪", k: "zany crazy silly" },
      { e: "😝", k: "squint tongue playful" },
      { e: "🤗", k: "hug warm smile" },
      { e: "🤭", k: "giggle shy cover mouth" },
      { e: "🫣", k: "peeking shy cute" },
      { e: "🤫", k: "shh secret quiet" },
      { e: "🤔", k: "thinking hmm" },
      { e: "🫡", k: "salute respect yes" },
      { e: "🤨", k: "eyebrow raised suspicious" },
      { e: "😐", k: "neutral meh" },
      { e: "😑", k: "expressionless blank" },
      { e: "🙄", k: "eye roll" },
      { e: "😏", k: "smirk flirt" },
      { e: "😒", k: "unamused annoyed" },
      { e: "😔", k: "pensive sad down" },
      { e: "😪", k: "sleepy tired" },
      { e: "🤤", k: "drool yum" },
      { e: "😴", k: "sleeping zzz night" },
      { e: "🥱", k: "yawn tired sleepy" },
      { e: "😷", k: "mask sick" },
      { e: "🤒", k: "fever sick" },
      { e: "🤕", k: "bandage hurt" },
      { e: "🤧", k: "sneeze tissue sick" },
      { e: "🥵", k: "hot blush sweating" },
      { e: "🥶", k: "cold freezing" },
      { e: "🥴", k: "woozy dizzy" },
      { e: "😵‍💫", k: "dizzy spiral" },
      { e: "🤯", k: "mind blown shock" },
      { e: "🥳", k: "party celebrate birthday" },
      { e: "🥸", k: "disguise glasses" },
      { e: "😎", k: "cool sunglasses" },
      { e: "🤓", k: "nerd glasses smart" },
      { e: "😳", k: "flushed blush surprised" },
      { e: "🥺", k: "pleading puppy eyes cute miss" },
      { e: "🥹", k: "holding back tears emotional sweet" },
      { e: "😢", k: "cry tear sad" },
      { e: "😭", k: "loud cry sob emotional" },
      { e: "😤", k: "triumph huff pout" },
      { e: "😠", k: "angry mad" },
      { e: "😡", k: "pouting angry" },
      { e: "😱", k: "scream shock scared" },
      { e: "😨", k: "fearful worried" },
      { e: "😰", k: "anxious sweat" },
      { e: "😓", k: "downcast sweat" },
      { e: "😞", k: "disappointed sad" },
      { e: "😖", k: "confounded" },
      { e: "😫", k: "tired weary" },
      { e: "😩", k: "weary sigh" },
      { e: "😈", k: "smiling devil naughty" },
      { e: "👻", k: "ghost boo playful" },
      { e: "🤡", k: "clown funny" },
      { e: "🙈", k: "see no evil monkey shy" },
      { e: "🙉", k: "hear no evil monkey" },
      { e: "🙊", k: "speak no evil monkey oops" },
    ].filter((x) => x.k.length > 0),
  },
  {
    id: "gestures",
    label: "Hands",
    icon: "👍",
    items: [
      { e: "👍", k: "thumbs up yes good ok" },
      { e: "👎", k: "thumbs down no" },
      { e: "👏", k: "clap applause proud bravo" },
      { e: "🙌", k: "hands up celebrate yay" },
      { e: "👐", k: "open hands" },
      { e: "🤲", k: "palms up together" },
      { e: "🤝", k: "handshake deal" },
      { e: "🙏", k: "pray please thank you" },
      { e: "✌️", k: "peace victory two" },
      { e: "🤞", k: "fingers crossed luck hope" },
      { e: "🫰", k: "finger heart love korean" },
      { e: "🤟", k: "love you hand sign" },
      { e: "🤘", k: "rock on" },
      { e: "👌", k: "ok perfect nice" },
      { e: "🤌", k: "chef kiss italian" },
      { e: "🤏", k: "pinch tiny little" },
      { e: "👈", k: "point left" },
      { e: "👉", k: "point right" },
      { e: "👆", k: "point up" },
      { e: "👇", k: "point down" },
      { e: "☝️", k: "index up" },
      { e: "✋", k: "raised hand stop hi" },
      { e: "🤚", k: "back hand" },
      { e: "👋", k: "wave hi hello bye" },
      { e: "🤙", k: "call me shaka" },
      { e: "💪", k: "muscle strong proud" },
      { e: "🫵", k: "point at you" },
      { e: "🫶", k: "heart hands love" },
      { e: "👀", k: "eyes look watch" },
      { e: "👁️", k: "eye" },
      { e: "👂", k: "ear listen" },
      { e: "🗣️", k: "speak talk" },
      { e: "🧠", k: "brain smart think" },
      { e: "💅", k: "nails slay chill" },
      { e: "🤦", k: "facepalm oops" },
      { e: "🤷", k: "shrug idk maybe" },
      { e: "💃", k: "dance happy salsa" },
      { e: "🕺", k: "dance happy" },
      { e: "🏃", k: "run hurry coming" },
      { e: "🛌", k: "bed sleep rest" },
    ],
  },
  {
    id: "animals",
    label: "Animals",
    icon: "🐱",
    items: [
      { e: "🐶", k: "dog puppy cute" },
      { e: "🐱", k: "cat kitty cute" },
      { e: "🐭", k: "mouse cute" },
      { e: "🐹", k: "hamster cute" },
      { e: "🐰", k: "rabbit bunny cute" },
      { e: "🦊", k: "fox cute" },
      { e: "🐻", k: "bear hug cute" },
      { e: "🐼", k: "panda cute" },
      { e: "🐻‍❄️", k: "polar bear cute" },
      { e: "🐨", k: "koala cuddle cute" },
      { e: "🐯", k: "tiger" },
      { e: "🦁", k: "lion brave" },
      { e: "🐮", k: "cow" },
      { e: "🐷", k: "pig cute" },
      { e: "🐸", k: "frog" },
      { e: "🐵", k: "monkey" },
      { e: "🐥", k: "chick baby cute" },
      { e: "🐧", k: "penguin cute love" },
      { e: "🦆", k: "duck" },
      { e: "🦅", k: "eagle" },
      { e: "🦉", k: "owl night" },
      { e: "🦋", k: "butterfly pretty" },
      { e: "🐝", k: "bee honey" },
      { e: "🐞", k: "ladybug luck" },
      { e: "🐢", k: "turtle slow cute" },
      { e: "🐬", k: "dolphin ocean" },
      { e: "🐳", k: "whale ocean" },
      { e: "🦄", k: "unicorn magic" },
      { e: "🐾", k: "paw prints pet" },
      { e: "😺", k: "smiling cat happy" },
      { e: "😸", k: "grinning cat" },
      { e: "😹", k: "laughing cat" },
      { e: "😻", k: "heart eyes cat love" },
      { e: "😽", k: "kissing cat love" },
      { e: "😿", k: "crying cat sad" },
      { e: "🕊️", k: "dove peace" },
    ],
  },
  {
    id: "food",
    label: "Food",
    icon: "☕",
    items: [
      { e: "☕", k: "coffee morning cafe warm" },
      { e: "🍵", k: "tea matcha calm warm" },
      { e: "🧋", k: "boba bubble tea" },
      { e: "🥛", k: "milk" },
      { e: "🧃", k: "juice box" },
      { e: "🥤", k: "drink soda" },
      { e: "🍷", k: "wine dinner romance" },
      { e: "🥂", k: "cheers toast celebrate" },
      { e: "🍺", k: "beer" },
      { e: "🍸", k: "cocktail date" },
      { e: "🥐", k: "croissant breakfast" },
      { e: "🥞", k: "pancakes breakfast" },
      { e: "🧇", k: "waffle breakfast" },
      { e: "🍳", k: "egg breakfast" },
      { e: "🥪", k: "sandwich lunch" },
      { e: "🍔", k: "burger food" },
      { e: "🍟", k: "fries" },
      { e: "🍕", k: "pizza dinner movie" },
      { e: "🌮", k: "taco" },
      { e: "🍝", k: "pasta dinner date" },
      { e: "🍜", k: "noodles ramen soup" },
      { e: "🍣", k: "sushi dinner" },
      { e: "🍿", k: "popcorn movie night" },
      { e: "🍓", k: "strawberry sweet fruit" },
      { e: "🍒", k: "cherry sweet" },
      { e: "🍑", k: "peach sweet" },
      { e: "🥭", k: "mango sweet" },
      { e: "🍉", k: "watermelon summer" },
      { e: "🍇", k: "grapes" },
      { e: "🍋", k: "lemon" },
      { e: "🍎", k: "apple" },
      { e: "🍌", k: "banana" },
      { e: "🥑", k: "avocado" },
      { e: "🍫", k: "chocolate sweet gift" },
      { e: "🍬", k: "candy sweet" },
      { e: "🍭", k: "lollipop sweet" },
      { e: "🍦", k: "ice cream sweet" },
      { e: "🍨", k: "dessert ice cream" },
      { e: "🧁", k: "cupcake sweet birthday" },
      { e: "🍰", k: "cake birthday sweet" },
      { e: "🎂", k: "birthday cake celebrate" },
      { e: "🍩", k: "donut sweet" },
      { e: "🍪", k: "cookie sweet" },
      { e: "🍯", k: "honey sweet" },
    ].filter((x) => x.k.length > 0),
  },
  {
    id: "moments",
    label: "Moments",
    icon: "✨",
    items: [
      { e: "🎉", k: "party confetti celebrate" },
      { e: "🎊", k: "confetti celebrate" },
      { e: "🎈", k: "balloon party birthday" },
      { e: "🎁", k: "gift present surprise" },
      { e: "🕯️", k: "candle cozy romantic" },
      { e: "🪔", k: "diya lamp warm" },
      { e: "🎧", k: "headphones music listen" },
      { e: "🎵", k: "music song note" },
      { e: "🎶", k: "music notes song" },
      { e: "🎤", k: "sing karaoke mic" },
      { e: "🎬", k: "movie cinema film" },
      { e: "📺", k: "tv show watch" },
      { e: "🎮", k: "game play" },
      { e: "📸", k: "camera photo picture" },
      { e: "📷", k: "camera photo" },
      { e: "📖", k: "book read" },
      { e: "✍️", k: "write note journal" },
      { e: "🎨", k: "art paint create" },
      { e: "🪴", k: "plant cozy home" },
      { e: "🏡", k: "home cozy house" },
      { e: "🛋️", k: "couch relax home" },
      { e: "🛏️", k: "bed sleep rest" },
      { e: "🚗", k: "car drive roadtrip" },
      { e: "✈️", k: "airplane travel trip" },
      { e: "🚂", k: "train travel" },
      { e: "🏖️", k: "beach vacation ocean" },
      { e: "🏔️", k: "mountain nature trip" },
      { e: "🏕️", k: "camping trip" },
      { e: "🌅", k: "sunrise morning" },
      { e: "🌇", k: "sunset evening" },
      { e: "🌃", k: "night city stars" },
      { e: "🌌", k: "milky way stars night" },
      { e: "🌙", k: "moon night sleep" },
      { e: "⭐", k: "star night favorite" },
      { e: "🌟", k: "glowing star shine" },
      { e: "☀️", k: "sun morning warm" },
      { e: "🌤️", k: "partly sunny" },
      { e: "☁️", k: "cloud sky" },
      { e: "🌧️", k: "rain cozy weather" },
      { e: "⛈️", k: "storm thunder" },
      { e: "🌈", k: "rainbow happy" },
      { e: "❄️", k: "snow winter cold" },
      { e: "🔥", k: "fire hot awesome" },
      { e: "🌊", k: "ocean wave beach" },
      { e: "🍂", k: "autumn leaves fall" },
      { e: "🌴", k: "palm tree beach" },
      { e: "🎆", k: "fireworks night celebrate" },
      { e: "🎇", k: "sparkler celebrate" },
    ],
  },
  {
    id: "symbols",
    label: "Symbols",
    icon: "💯",
    items: [
      { e: "💯", k: "hundred perfect 100" },
      { e: "✅", k: "check yes done ok" },
      { e: "❌", k: "cross no wrong" },
      { e: "❗", k: "exclamation important" },
      { e: "❓", k: "question ask" },
      { e: "💤", k: "zzz sleep tired" },
      { e: "💫", k: "dizzy star sparkle" },
      { e: "💥", k: "boom explosion" },
      { e: "💦", k: "sweat drops water" },
      { e: "🎵", k: "music note" },
      { e: "📞", k: "phone call" },
      { e: "💬", k: "chat message bubble" },
      { e: "💭", k: "thought bubble thinking" },
      { e: "🕒", k: "clock time wait" },
      { e: "⏳", k: "hourglass wait countdown" },
      { e: "🔔", k: "bell alert" },
      { e: "🔒", k: "lock private secret" },
      { e: "🔑", k: "key secret" },
      { e: "♾️", k: "infinity forever always" },
      { e: "🎵", k: "song" },
      { e: "🏆", k: "trophy win proud" },
      { e: "🥇", k: "gold medal best" },
      { e: "🎯", k: "target goal" },
      { e: "💡", k: "idea lightbulb" },
      { e: "🧲", k: "magnet attract" },
      { e: "🧿", k: "evil eye protect" },
      { e: "🍀", k: "four leaf clover lucky" },
      { e: "💎", k: "diamond precious" },
      { e: "👑", k: "crown queen king" },
      { e: "🫧", k: "bubbles cute" },
      { e: "🪽", k: "wing angel" },
      { e: "🕊️", k: "peace dove" },
    ],
  },
];

export const ALL_EMOJI_ITEMS: EmojiItem[] = (() => {
  const seen = new Set<string>();
  const list: EmojiItem[] = [];
  for (const cat of EMOJI_CATEGORIES) {
    for (const item of cat.items) {
      if (!seen.has(item.e)) {
        seen.add(item.e);
        list.push(item);
      }
    }
  }
  return list;
})();

export interface CoupleSticker {
  id: string;
  label: string;
  emoji: string;
  accentEmoji?: string;
  bgLight: string;
  bgDark: string;
  textLight: string;
  textDark: string;
}

export const COUPLE_STICKERS: CoupleSticker[] = [
  {
    id: "love-you",
    label: "Love you",
    emoji: "🥰",
    accentEmoji: "❤️",
    bgLight: "from-rose-100 via-pink-50 to-amber-50 border-rose-200/80",
    bgDark: "from-rose-950/80 via-pink-950/60 to-[#242122] border-rose-400/25",
    textLight: "text-rose-800",
    textDark: "text-rose-200",
  },
  {
    id: "miss-you",
    label: "Miss you",
    emoji: "🥺",
    accentEmoji: "💌",
    bgLight: "from-indigo-100 via-violet-50 to-pink-50 border-indigo-200/80",
    bgDark: "from-indigo-950/80 via-violet-950/60 to-[#21212a] border-indigo-400/25",
    textLight: "text-indigo-800",
    textDark: "text-indigo-200",
  },
  {
    id: "big-hug",
    label: "Big hug",
    emoji: "🫂",
    accentEmoji: "✨",
    bgLight: "from-amber-100 via-orange-50 to-rose-50 border-amber-200/80",
    bgDark: "from-amber-950/75 via-stone-900 to-[#23201c] border-amber-400/25",
    textLight: "text-amber-900",
    textDark: "text-amber-200",
  },
  {
    id: "kiss",
    label: "Muah!",
    emoji: "😘",
    accentEmoji: "💋",
    bgLight: "from-pink-100 via-rose-50 to-red-50 border-pink-200/80",
    bgDark: "from-pink-950/80 via-rose-950/65 to-[#241f22] border-pink-400/25",
    textLight: "text-pink-800",
    textDark: "text-pink-200",
  },
  {
    id: "good-morning",
    label: "Good morning",
    emoji: "☀️",
    accentEmoji: "☕",
    bgLight: "from-amber-100 via-yellow-50 to-orange-50 border-amber-200/80",
    bgDark: "from-amber-950/75 via-yellow-950/50 to-[#23211b] border-amber-400/25",
    textLight: "text-amber-900",
    textDark: "text-amber-200",
  },
  {
    id: "good-night",
    label: "Good night",
    emoji: "🌙",
    accentEmoji: "⭐",
    bgLight: "from-slate-200 via-indigo-50 to-violet-50 border-slate-300/80",
    bgDark: "from-slate-900 via-indigo-950/70 to-[#181920] border-indigo-400/25",
    textLight: "text-slate-800",
    textDark: "text-indigo-200",
  },
  {
    id: "thinking",
    label: "Thinking of u",
    emoji: "💭",
    accentEmoji: "💗",
    bgLight: "from-purple-100 via-fuchsia-50 to-pink-50 border-purple-200/80",
    bgDark: "from-purple-950/75 via-fuchsia-950/55 to-[#221f26] border-purple-400/25",
    textLight: "text-purple-800",
    textDark: "text-purple-200",
  },
  {
    id: "proud",
    label: "So proud",
    emoji: "🥹",
    accentEmoji: "👏",
    bgLight: "from-emerald-100 via-teal-50 to-amber-50 border-emerald-200/80",
    bgDark: "from-emerald-950/75 via-teal-950/55 to-[#1d2321] border-emerald-400/25",
    textLight: "text-emerald-900",
    textDark: "text-emerald-200",
  },
  {
    id: "call-me",
    label: "Call me?",
    emoji: "🤙",
    accentEmoji: "📞",
    bgLight: "from-sky-100 via-cyan-50 to-blue-50 border-sky-200/80",
    bgDark: "from-sky-950/75 via-cyan-950/55 to-[#1b2226] border-sky-400/25",
    textLight: "text-sky-900",
    textDark: "text-sky-200",
  },
  {
    id: "sorry",
    label: "I'm sorry",
    emoji: "🙈",
    accentEmoji: "🤍",
    bgLight: "from-stone-200 via-stone-50 to-rose-50 border-stone-300/80",
    bgDark: "from-stone-800 via-stone-900 to-[#232121] border-stone-500/30",
    textLight: "text-stone-800",
    textDark: "text-stone-200",
  },
  {
    id: "thank-you",
    label: "Thank you",
    emoji: "🙏",
    accentEmoji: "🌸",
    bgLight: "from-pink-50 via-amber-50 to-rose-50 border-rose-200/80",
    bgDark: "from-rose-950/60 via-stone-900 to-[#231f1e] border-rose-300/25",
    textLight: "text-rose-800",
    textDark: "text-rose-200",
  },
  {
    id: "coffee-date",
    label: "Coffee date?",
    emoji: "☕",
    accentEmoji: "🥐",
    bgLight: "from-amber-100 via-stone-100 to-orange-50 border-amber-200/80",
    bgDark: "from-stone-800 via-amber-950/55 to-[#211e1a] border-amber-400/25",
    textLight: "text-stone-800",
    textDark: "text-amber-200",
  },
  {
    id: "sleepy",
    label: "Sleepy",
    emoji: "😴",
    accentEmoji: "💤",
    bgLight: "from-indigo-100 via-sky-50 to-slate-100 border-indigo-200/80",
    bgDark: "from-slate-800 via-indigo-950/65 to-[#1a1c22] border-sky-400/25",
    textLight: "text-slate-800",
    textDark: "text-sky-200",
  },
  {
    id: "happy-dance",
    label: "Yay!",
    emoji: "🥳",
    accentEmoji: "🎉",
    bgLight: "from-yellow-100 via-pink-50 to-rose-50 border-yellow-200/80",
    bgDark: "from-yellow-950/65 via-pink-950/50 to-[#24201c] border-yellow-400/25",
    textLight: "text-amber-900",
    textDark: "text-yellow-200",
  },
  {
    id: "blushing",
    label: "Stop it",
    emoji: "🤭",
    accentEmoji: "🩷",
    bgLight: "from-rose-100 via-orange-50 to-pink-50 border-rose-200/80",
    bgDark: "from-rose-950/75 via-pink-950/50 to-[#241e20] border-pink-400/25",
    textLight: "text-rose-800",
    textDark: "text-pink-200",
  },
  {
    id: "lucky",
    label: "So lucky",
    emoji: "🍀",
    accentEmoji: "💚",
    bgLight: "from-emerald-100 via-green-50 to-lime-50 border-emerald-200/80",
    bgDark: "from-emerald-950/75 via-green-950/55 to-[#1c231f] border-emerald-400/25",
    textLight: "text-emerald-900",
    textDark: "text-emerald-200",
  },
  {
    id: "movie-night",
    label: "Movie night",
    emoji: "🍿",
    accentEmoji: "🎬",
    bgLight: "from-orange-100 via-red-50 to-amber-50 border-orange-200/80",
    bgDark: "from-orange-950/70 via-red-950/50 to-[#231d1a] border-orange-400/25",
    textLight: "text-orange-900",
    textDark: "text-orange-200",
  },
  {
    id: "flowers",
    label: "For you",
    emoji: "💐",
    accentEmoji: "🌷",
    bgLight: "from-pink-100 via-rose-50 to-emerald-50 border-pink-200/80",
    bgDark: "from-pink-950/70 via-emerald-950/45 to-[#201f20] border-pink-400/25",
    textLight: "text-rose-800",
    textDark: "text-pink-200",
  },
  {
    id: "teddy",
    label: "Cuddle time",
    emoji: "🧸",
    accentEmoji: "🤎",
    bgLight: "from-amber-100 via-orange-50 to-stone-100 border-amber-200/80",
    bgDark: "from-amber-950/70 via-stone-900 to-[#221f1c] border-amber-300/25",
    textLight: "text-amber-900",
    textDark: "text-amber-200",
  },
  {
    id: "forever",
    label: "Always & forever",
    emoji: "🫶",
    accentEmoji: "♾️",
    bgLight: "from-rose-100 via-violet-50 to-amber-50 border-rose-200/80",
    bgDark: "from-rose-950/75 via-violet-950/60 to-[#221e24] border-rose-300/25",
    textLight: "text-rose-900",
    textDark: "text-rose-200",
  },
];

const STICKER_PREFIX = "::sticker:";
const STICKER_SUFFIX = "::";

export function formatStickerToken(id: string): string {
  return `${STICKER_PREFIX}${id}${STICKER_SUFFIX}`;
}

export function parseStickerToken(text: string): CoupleSticker | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(STICKER_PREFIX) || !trimmed.endsWith(STICKER_SUFFIX)) {
    return null;
  }
  const id = trimmed.slice(STICKER_PREFIX.length, trimmed.length - STICKER_SUFFIX.length);
  return COUPLE_STICKERS.find((s) => s.id === id) || null;
}

export function formatStickerPreview(text: string): string {
  const sticker = parseStickerToken(text);
  if (!sticker) return text;
  return `${sticker.emoji} ${sticker.label}`;
}

export interface CustomStickerItem {
  id: string;
  dataUrl: string;
  createdAt: number;
}

const CUSTOM_STICKER_KEY = "ls-custom-stickers-v1";
const MAX_CUSTOM_STICKERS = 16;

export function loadCustomStickers(): CustomStickerItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_STICKER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is CustomStickerItem =>
          Boolean(s) &&
          typeof s.id === "string" &&
          typeof s.dataUrl === "string" &&
          s.dataUrl.startsWith("data:image/")
      )
      .slice(0, MAX_CUSTOM_STICKERS);
  } catch {
    return [];
  }
}

export function saveCustomStickers(items: CustomStickerItem[]): boolean {
  try {
    localStorage.setItem(
      CUSTOM_STICKER_KEY,
      JSON.stringify(items.slice(0, MAX_CUSTOM_STICKERS))
    );
    return true;
  } catch {
    return false;
  }
}

export async function createSquareStickerDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
    el.decoding = "sync";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image"));
      el.src = objectUrl;
    });
    if (typeof img.decode === "function") {
      await img.decode().catch(() => undefined);
    }

    const render = async (
      source: CanvasImageSource,
      natW: number,
      natH: number
    ): Promise<string | null> => {
      const side = Math.min(natW, natH);
      const sx = Math.max(0, Math.round((natW - side) / 2));
      const sy = Math.max(0, Math.round((natH - side) / 2));
      const out = 360;
      const canvas = document.createElement("canvas");
      canvas.width = out;
      canvas.height = out;
      try {
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;

        // Soft rounded sticker clip (WebP/PNG keeps corners transparent instead of black)
        const r = 64;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(out - r, 0);
        ctx.quadraticCurveTo(out, 0, out, r);
        ctx.lineTo(out, out - r);
        ctx.quadraticCurveTo(out, out, out - r, out);
        ctx.lineTo(r, out);
        ctx.quadraticCurveTo(0, out, 0, out - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.closePath();
        ctx.clip();

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, sx, sy, side, side, 0, 0, out, out);

        // Quick black-frame sanity check
        try {
          let hasColor = false;
          for (let y = 1; y <= 3 && !hasColor; y++) {
            for (let x = 1; x <= 3 && !hasColor; x++) {
              const d = ctx.getImageData(
                Math.floor((x / 4) * out),
                Math.floor((y / 4) * out),
                1,
                1
              ).data;
              if (d[3] > 0 && (d[0] > 4 || d[1] > 4 || d[2] > 4)) hasColor = true;
            }
          }
          if (!hasColor) return null;
        } catch {
          // Ignore readback errors
        }

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/webp", 0.85)
        );
        const finalBlob =
          blob && blob.size > 0
            ? blob
            : await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, "image/png")
              );
        if (!finalBlob || finalBlob.size === 0) return null;
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Could not read sticker"));
          reader.readAsDataURL(finalBlob);
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };

    const primary = await render(img, img.naturalWidth || 1, img.naturalHeight || 1);
    if (primary) return primary;

    if (typeof createImageBitmap === "function") {
      let bmp: ImageBitmap | null = null;
      try {
        bmp = await createImageBitmap(file);
        const alt = await render(bmp, bmp.width || 1, bmp.height || 1);
        if (alt) return alt;
      } finally {
        bmp?.close();
      }
    }

    throw new Error("Could not encode sticker");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = header?.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const bin = atob(base64 || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}
