/** Photos that set the mood, all graded to sit together. Product and proof photos never come from here: those keep their true color. */
export const LOOK = {
  wedding: require('../../assets/look/wedding.jpg'), birthday: require('../../assets/look/birthday.jpg'), kids: require('../../assets/look/kids.jpg'), baby: require('../../assets/look/baby.jpg'), reunion: require('../../assets/look/reunion.jpg'), holiday: require('../../assets/look/holiday.jpg'), other: require('../../assets/look/other.jpg'),
  votive: require('../../assets/look/votive.jpg'),
} as const;
export const WORD = {
  wedding: require('../../assets/look/word-wedding.jpg'), birthday: require('../../assets/look/word-birthday.jpg'), kids: require('../../assets/look/word-kids.jpg'), baby: require('../../assets/look/word-baby.jpg'), reunion: require('../../assets/look/word-reunion.jpg'), holiday: require('../../assets/look/word-holiday.jpg'), other: require('../../assets/look/word-other.jpg'),
} as const;
export const lookFor = (type: string) => LOOK[type as keyof typeof LOOK] ?? LOOK.other;
export const wordFor = (type: string) => WORD[type as keyof typeof WORD] ?? WORD.other;
