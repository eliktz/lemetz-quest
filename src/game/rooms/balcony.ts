/** Room 3: the service balcony — the sealed glowing washing machine. */
import type { RoomDef, ScriptStep } from '../../engine/types';
import { rect } from './helpers';

const Y = 'yonatan';
const P = 'panda';
const M = 'machine';

const rejectSingle = (line: string): ScriptStep[] => [
  { walk: [Y, 480, 600] },
  { face: [Y, 'left'] },
  { playSfx: 'sfx_error' },
  { say: [M, line] },
  { setFlag: ['tried_wrong_pair', true] },
];

const pandaTalk: ScriptStep[] = [
  {
    choice: [
      {
        textHe: 'רמז אחרון ואני מסודר.',
        endsDialog: false,
        script: [
          {
            ifItem: 'sock_pair',
            then: [{ say: [P, 'זוג ביד? לחריץ של המכונה איתו. עכשיו!'] }],
            else: [
              {
                ifFlag: 'tried_wrong_pair',
                then: [
                  {
                    ifItem: 'red_crayon',
                    then: [
                      { say: [P, '*אנחה תיאטרלית*'] },
                      { say: [P, 'קח את העפרון. צבע את הגרב הלבן.\nחבר אותו לגרב האדום. זוג "תואם".'] },
                      { say: [P, 'גם דוב היה מבין את זה. ואני, תזכורת, דוב.'] },
                    ],
                    else: [{ say: [P, 'המכונה רוצה זוג *תואם*. חסר לך משהו אדום.\nאו משהו שהופך דברים לאדומים. תחשוב על החדר שלך.'] }],
                  },
                ],
                else: [
                  {
                    ifItem: 'white_sock',
                    then: [{ say: [P, 'קרא את השלט על המכונה. היא בררנית.\nכמוני עם במבוק לא טרי.'] }],
                    else: [{ say: [P, 'תפשפש בהר הכביסה. תתפלא מה אנשים מאבדים שם.\nמצאתי שם פעם כריך. ימים טובים.'] }],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        textHe: 'אתה לא עוזר לי לחפש?',
        onceFlag: 'asked_panda_help',
        endsDialog: false,
        script: [
          { say: [P, 'אני כן עוזר. אני יושב על הסל כדי שהגרביים\nלא יברחו. תפקיד קריטי.'] },
          { say: [Y, 'הם גרביים. אין להם רגל– רגע. לא משנה.'] },
        ],
      },
      {
        textHe: 'תגיד, המכונה תמיד זהרה בסגול?',
        onceFlag: 'asked_machine_glow',
        endsDialog: false,
        script: [
          { say: [P, 'לא. בדרך כלל היא זוהרת בצבע של "כביסה של אמא".\nסגול זה חדש. סגול זה למץ.'] },
        ],
      },
      {
        textHe: 'שום דבר, תשמור על הסל.',
        script: [{ say: [P, 'בשמירה. אף גרב לא זז בלי אישור.'] }],
      },
    ],
  },
];

export const balcony: RoomDef = {
  id: 'balcony',
  nameHe: 'מרפסת השירות',
  background: 'bg_balcony',
  music: 'music_main',
  walkArea: [
    [380, 530],
    [920, 530],
    [1240, 650],
    [1240, 700],
    [80, 700],
    [80, 655],
    [380, 620],
  ],
  depthScale: { yTop: 530, scaleTop: 0.74, yBottom: 700, scaleBottom: 1.0 },
  voices: { machine: [280, 300] },
  onEnter: [
    {
      ifFlag: 'drum_open',
      then: [{ goto: ['balcony_open', 1100, 620] }],
      else: [
        {
          ifFlag: 'balcony_visited',
          then: [],
          else: [
            { setFlag: ['balcony_visited', true] },
            { say: [Y, 'וואו. המכונה רוטטת, מקרקשת...\nוזוהרת בסגול. זה לא מצב כביסה רגיל.'] },
            { say: [P, 'מצב כביסה "יש יצור אגדי בתוך התוף". כתוב במדריך.\nבעמוד שאף אחד לא קורא.'] },
          ],
        },
      ],
    },
  ],
  actors: [
    {
      actorId: 'panda',
      x: 660,
      y: 655,
      dir: 'left',
      talk: pandaTalk,
      look: [{ say: [Y, 'פנדה יושב על סל הכביסה כאילו זה כס מלכות.'] }],
      use: [{ say: [P, 'הכיסא הזה תפוס. לנצח.'] }],
    },
  ],
  hotspots: [
    {
      id: 'machine',
      nameHe: 'מכונת הכביסה',
      polygon: rect(120, 350, 250, 320),
      walkTo: [440, 620],
      faceDir: 'left',
      look: [
        { say: [Y, 'הדלת העגולה זוהרת כמו צוהר לממלכה סגולה.\nבועות סבון עולות ומתפוצצות לניצוצות.'] },
        { say: [Y, 'ויש... נחירות? מישהו ישן שם בפנים?!'] },
      ],
      use: [
        { walk: [Y, 480, 600] },
        { face: [Y, 'left'] },
        { say: [Y, 'נעולה. סגורה. אטומה.'] },
        { playSfx: 'sfx_error' },
        { say: [M, 'זוג. גרביים. תואם. או. כלום.'] },
        { say: [Y, 'המכונה... דיברה?'] },
        { say: [P, 'ואתה עוד לא ראית אותה עצבנית.'] },
        { setFlag: ['saw_sign', true] },
      ],
      talk: [
        { walk: [Y, 480, 600] },
        { face: [Y, 'left'] },
        { say: [Y, 'אה... שלום, מכונה נחמדה?'] },
        { say: [M, 'זוג. גרביים. תואם.'] },
        { say: [Y, 'היא די חד-נושאית.'] },
      ],
      useItem: {
        red_sock: rejectSingle('גרב. אחד. זה. חצי. זוג.\nחצי. זוג. זה. כלום.'),
        white_sock: rejectSingle('גרב. אחד. לבן. ובודד.\nכמו. כולנו. אבל. לא. זוג.'),
        colored_sock: rejectSingle('גרב. אחד. אדום. בערך.\nיפה. אבל. אחד.'),
        sock_pair: [
          { walk: [Y, 480, 600] },
          { face: [Y, 'left'] },
          { say: [Y, 'זוג גרביים תואם! (אם מצמצמים!)'] },
          { wait: 400 },
          { say: [M, 'סורק. זוג. גרביים...'] },
          { shake: [500, 0.004] },
          { say: [M, 'תואם?... בערך... מספיק... קרוב...'] },
          { say: [M, 'מע... מעק... מעקצץ...'] },
          { shake: [900, 0.01] },
          { playSfx: 'sfx_error' },
          { say: [M, 'אפצ׳יייייי!!!'] },
          { shake: [1200, 0.018] },
          { playSfx: 'sfx_door' },
          { say: [P, 'שמעת את מקהלת המלאכים? זה אני. אני עושה את המקהלה.'] },
          { say: [Y, 'הדלת נפתחה! והזוג חזר אליי ביד!\nהמכונה כנראה לא רצתה לשמור אותו.'] },
          { setFlag: ['drum_open', true] },
          { playSfx: 'sfx_success' },
          { goto: ['balcony_open', 480, 610] },
        ],
      },
    },
    {
      id: 'sign',
      nameHe: 'השלט על הקיר',
      polygon: rect(1010, 95, 115, 110),
      walkTo: [1030, 640],
      faceDir: 'right',
      look: [
        { say: [Y, 'שלט בכתב יד: "הכניסו זוג (1) גרביים תואם.\nבלי לרמות. — ההנהלה".'] },
        { say: [P, '"ההנהלה" זה למץ עם עט. אני מזהה את הסגנון.'] },
        { setFlag: ['saw_sign', true] },
      ],
    },
    {
      id: 'basket',
      nameHe: 'הר סלי הכביסה',
      polygon: rect(355, 365, 270, 175),
      walkTo: [520, 620],
      faceDir: 'left',
      look: [
        { say: [Y, 'הר של כביסה. כל הגרביים פה בודדים.\nכל. הגרביים. בבית.'] },
        { say: [P, 'עבודה של שנים. הבחור מקצוען.'] },
      ],
      use: [
        {
          ifFlag: 'took_white_sock',
          then: [{ say: [Y, 'חיפשתי כבר. נשארו רק גרביים בודדים אחרים,\nוכולם עצובים מדי בשביל לצאת מהסל.'] }],
          else: [
            { playSfx: 'sfx_pickup' },
            { say: [Y, 'מצאתי! גרב לבן אחד. בודד לגמרי.'] },
            { give: 'white_sock' },
            { setFlag: ['took_white_sock', true] },
            { say: [P, 'הוא נראה לי מרוגש. סוף סוף מישהו בחר בו.'] },
          ],
        },
      ],
    },
    {
      id: 'laundry_lines',
      nameHe: 'חבל הכביסה בחלון',
      polygon: rect(300, 135, 500, 225),
      walkTo: [620, 570],
      look: [
        { say: [Y, 'גרביים בודדים תלויים על החבל\nכמו דגלים קטנים ועצובים.'] },
        { say: [P, 'זה עם הפסים היה פעם חלק מזוג מאושר.\nאל תסתכל לו בעיניים.'] },
      ],
    },
    {
      id: 'detergents',
      nameHe: 'מדף חומרי הכביסה',
      polygon: rect(880, 210, 340, 220),
      walkTo: [1010, 630],
      faceDir: 'right',
      look: [
        { say: [Y, '"סוד הכביסה 3000", "קסם לבן פלוס",\nו"נוזל בועות סגול — לא לפתוח לעולם".'] },
        { say: [Y, 'הסגול כמעט ריק. מעניין.'] },
      ],
      use: [{ say: [P, 'לא נוגעים בכימיה של אמא. חוק ברזל.'] }],
    },
  ],
  exits: [
    {
      id: 'to_kitchen',
      nameHe: 'בחזרה למטבח',
      polygon: rect(1235, 430, 45, 260),
      walkTo: [1210, 665],
      goto: ['kitchen', 980, 650],
    },
  ],
};
