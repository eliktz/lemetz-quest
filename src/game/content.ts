/** Assembled game content: actors, items, rooms, defaults. */
import type { GameContent } from '../engine/types';
import { balcony } from './rooms/balcony';
import { balconyOpen } from './rooms/balconyOpen';
import { bedroom } from './rooms/bedroom';
import { kitchen } from './rooms/kitchen';

const Y = 'yonatan';
const P = 'panda';

export const content: GameContent = {
  startRoom: 'bedroom',
  startPos: [480, 620],
  playerActorId: Y,

  actors: {
    yonatan: {
      id: Y,
      nameHe: 'יונתן',
      speechColor: '#ffffff',
      height: 170,
      textures: {
        standFront: 'yonatan_front',
        standSide: 'yonatan_side',
        walkA: 'yonatan_walk_a',
        walkB: 'yonatan_walk_b',
      },
      facesRight: false,
    },
    panda: {
      id: P,
      nameHe: 'פנדה',
      speechColor: '#ffd76e',
      height: 150,
      textures: {
        standFront: 'panda_front',
        standSide: 'panda_side',
      },
      facesRight: true,
    },
    lemetz: {
      id: 'lemetz',
      nameHe: 'הלמץ',
      speechColor: '#d8b4fe',
      height: 110,
      textures: {
        standFront: 'lemetz_front',
        standSide: 'lemetz_front',
      },
      facesRight: true,
    },
    savta: {
      id: 'savta',
      nameHe: 'סבתא מירה',
      speechColor: '#f9a8d4',
      height: 0,
      textures: { standFront: 'lemetz_front', standSide: 'lemetz_front' },
    },
    machine: {
      id: 'machine',
      nameHe: 'מכונת הכביסה',
      speechColor: '#a5b4fc',
      height: 0,
      textures: { standFront: 'lemetz_front', standSide: 'lemetz_front' },
    },
  },

  items: {
    flashlight: {
      id: 'flashlight',
      nameHe: 'פנס (בלי בטריות)',
      icon: 'icon_flashlight',
      look: [{ say: [Y, 'פנס צהוב אמיץ. כרגע — מקל עצוב עם נורה.'] }],
      combine: {
        batteries: [
          { playSfx: 'sfx_success' },
          { remove: 'flashlight' },
          { remove: 'batteries' },
          { give: 'flashlight_working' },
          { say: [Y, 'קליק! יש אור!'] },
          { say: [P, 'הנדסה ברמה הכי גבוהה. שני חפצים חוברו.'] },
        ],
      },
    },
    flashlight_working: {
      id: 'flashlight_working',
      nameHe: 'פנס עובד!',
      icon: 'icon_flashlight_on',
      look: [{ say: [Y, 'פנס + בטריות = כוח. עכשיו לחושך מתחת למיטה.'] }],
    },
    batteries: {
      id: 'batteries',
      nameHe: 'בטריות מהשלט',
      icon: 'icon_batteries',
      look: [{ say: [Y, 'שתי בטריות. מושאלות! רשמית מושאלות.'] }],
    },
    red_sock: {
      id: 'red_sock',
      nameHe: 'גרב הכבוד המסריח',
      icon: 'icon_red_sock',
      look: [
        { say: [Y, 'גרב אדום אגדי. שרד את יום הספורט.\nהריח שלו הגיע לפניו לכל מקום.'] },
      ],
      combine: {
        colored_sock: [
          { playSfx: 'sfx_success' },
          { remove: 'red_sock' },
          { remove: 'colored_sock' },
          { give: 'sock_pair' },
          { say: [Y, 'זוג גרביים תואם! ...אם מצמצמים.'] },
          { say: [P, 'אני מצמצם ואני עדיין רואה שהם שונים.\nאבל אני מאמין בנו.'] },
        ],
        white_sock: [
          { say: [Y, 'אדום ולבן. זה לא זוג, זה ויכוח.'] },
          { say: [P, 'חסר פה צבע. רמז: הוא בחדר שלך. ליד ציור.'] },
        ],
      },
    },
    fur_tuft: {
      id: 'fur_tuft',
      nameHe: 'פקעת פרווה סגולה',
      icon: 'icon_fur_tuft',
      look: [{ say: [Y, 'פרווה סגולה כמו שזיף. הראיה שמנקה את פנדה.'] }],
    },
    red_crayon: {
      id: 'red_crayon',
      nameHe: 'עפרון צבע אדום',
      icon: 'icon_crayon',
      look: [{ say: [Y, 'העפרון האדום. איתו ציירתי את "זוג מנצח".'] }],
      combine: {
        white_sock: [
          { playSfx: 'sfx_click' },
          { remove: 'white_sock' },
          { give: 'colored_sock' },
          { say: [Y, '*צביעה נמרצת*'] },
          { say: [Y, 'גרב אדום! בערך. אדום-ורדרד. אדום ברוח.'] },
          { say: [P, 'סבא של סבתא היה גאה בך.'] },
        ],
        red_sock: [{ say: [Y, 'לצבוע גרב אדום באדום? זה כבר יצירתיות יתר.'] }],
      },
    },
    white_sock: {
      id: 'white_sock',
      nameHe: 'גרב לבן בודד',
      icon: 'icon_white_sock',
      look: [{ say: [Y, 'גרב לבן, נקי, ובודד מאוד. מחפש משפחה.'] }],
    },
    colored_sock: {
      id: 'colored_sock',
      nameHe: 'גרב אדום (בערך)',
      icon: 'icon_pink_sock',
      look: [{ say: [Y, 'פעם לבן, עכשיו אדום-בערך. אמנות שימושית.'] }],
    },
    sock_pair: {
      id: 'sock_pair',
      nameHe: 'זוג תואם (אם מצמצמים)',
      icon: 'icon_sock_pair',
      look: [
        { say: [Y, 'זוג גרביים "תואם": אחד אדום אגדי,\nאחד אדום-בערך. משפחה לא בוחרים.'] },
      ],
    },
    choco_jar: {
      id: 'choco_jar',
      nameHe: 'צנצנת השוקולד',
      icon: 'icon_choco_jar',
      look: [
        { say: [Y, 'האוצר הלאומי של ערב שוקו וסרט.\nעם סימן ביס קטן ומסתורי אחד.'] },
      ],
    },
  },

  rooms: {
    bedroom,
    kitchen,
    balcony,
    balcony_open: balconyOpen,
  },

  defaults: {
    look: [
      'נחמד. אבל לא קשור לתעלומה.',
      'מעניין... לא. בעצם לא.',
      'אני בלש עסוק מדי בשביל זה.',
    ],
    use: ['זה לא זז, לא נפתח ולא טעים. שלישייה מאכזבת.', 'לא נראה לי שזה יעזור לתעלומה.'],
    talk: ['שלום? ...כן, זה לא מדבר.', 'אני מדבר עם חפצים. פנדה, אל תספר לאף אחד.'],
    useItem: ['זה לא עובד ככה. אפילו לא קצת.', 'שילוב יצירתי! אבל לא.'],
    combine: ['זה לא מתחבר. פיזית או רגשית.', 'המדע עוד לא מוכן לשילוב הזה.'],
  },
};
