/** Room 2: the kitchen — crime scene, footprints, Savta Mira on the phone. */
import type { RoomDef, ScriptStep } from '../../engine/types';
import { rect } from './helpers';

const Y = 'yonatan';
const P = 'panda';
const S = 'savta';

const savtaCall: ScriptStep[] = [
  {
    ifFlag: 'talked_savta',
    then: [
      { say: [Y, 'שלום סבתא, זה שוב אני!'] },
      { say: [S, 'זוג תואם, חמוד! זוג תואם מעקצץ לו באף!\nושיהיה לכם ליל שוקו נעים!'] },
    ],
    else: [
      { playSfx: 'sfx_click' },
      { say: [Y, 'שלום?'] },
      { say: [S, 'יונתן חמוד! הרגשתי בעצמות שמשהו קורה.\nסבתא תמיד מרגישה.'] },
      { say: [Y, 'סבתא... מישהו גנב את צנצנת השוקולד!\nוהשאיר עקבות סגולות!'] },
      { say: [S, 'למץ?! אוי ואבוי לי.'] },
      { say: [S, 'תקשיב טוב חמוד — למץ לא עומד בפני זוג גרביים תואם.\nזה מעקצץ לו באף. ככה תפסנו אחד בשנת שבעים ושתיים.'] },
      { say: [Y, 'זוג גרביים... תואם?'] },
      { say: [S, 'תואם! ואם אין לך — תאלתר.\nסבא שלך היה צובע גרביים בעפרון. אל תספר לאף אחד.'] },
      { say: [S, 'ואם הוא בכל זאת מסרב — תציעו לו משהו מסריח.\nלמצים אוהבים ריח של בית.'] },
      { say: [Y, 'תודה סבתא!'] },
      { say: [S, 'ביי חמוד. ותגיד לפנדה שראיתי את הפירורים\nגם מכאן, מהטלפון.'] },
      { say: [P, 'לסבתא שלך יש כוחות. אני אומר לך.'] },
      { setFlag: ['talked_savta', true] },
    ],
  },
];

const pandaTalk: ScriptStep[] = [
  {
    choice: [
      {
        textHe: 'רמז, פנדה. מהר.',
        endsDialog: false,
        script: [
          {
            ifFlag: 'saw_footprints',
            then: [
              {
                ifFlag: 'talked_savta',
                then: [{ say: [P, 'לדלת המרפסת! לך אחרי הזוהר הסגול.\nאני אשמור על המקרר. מישהו חייב.'] }],
                else: [{ say: [P, 'הטלפון הצהוב הזה מצלצל כבר חמש דקות.\nכשסבתא מתקשרת — עונים.'] }],
              },
            ],
            else: [{ say: [P, 'זירת פשע קלאסית. תתחיל מהעקבות הסגולות.\nהן ממש. שם. על. הרצפה.'] }],
          },
        ],
      },
      {
        textHe: 'למה אתה מחבק את המקרר?',
        onceFlag: 'asked_fridge_hug',
        endsDialog: false,
        script: [
          { say: [P, 'אני לא מחבק. אני מגן עליו.\nאם הלמץ חוזר — שייקח אותי קודם.'] },
          { say: [Y, 'זה הכי אמיץ ששמעתי ממך אי פעם.'] },
          { say: [P, 'וגם קריר לי נעים על הבטן. אבל בעיקר אומץ.'] },
        ],
      },
      {
        textHe: 'שום דבר, תמשיך לשמור.',
        script: [{ say: [P, 'אף פירור לא יעבור אותי. שוב.'] }],
      },
    ],
  },
];

export const kitchen: RoomDef = {
  id: 'kitchen',
  nameHe: 'המטבח',
  background: 'bg_kitchen',
  music: 'music_main',
  // The fridge cluster fills the left third (x≈15–400). The floor excludes it,
  // keeping only a thin front strip (y>668) so the left-edge exit stays reachable.
  walkArea: [
    [410, 580],
    [1030, 580],
    [1245, 640],
    [1245, 700],
    [40, 700],
    [40, 668],
    [400, 668],
  ],
  depthScale: { yTop: 580, scaleTop: 0.72, yBottom: 700, scaleBottom: 1.0 },
  voices: { savta: [770, 260] },
  actors: [
    {
      actorId: 'panda',
      x: 460,
      y: 620,
      dir: 'left',
      talk: pandaTalk,
      look: [{ say: [Y, 'פנדה צמוד למקרר. מפתיע? לא.'] }],
      use: [{ say: [P, 'אני בתפקיד! שומר מקרר ראשי!'] }],
      useItem: {
        fur_tuft: [
          { say: [P, 'סגול! רואה? לא שלי! הפרווה שלי שחור-לבן קלאסי.\nאלגנטי. נצחי.'] },
        ],
      },
    },
  ],
  hotspots: [
    {
      id: 'footprints',
      nameHe: 'עקבות סגולות',
      polygon: rect(540, 580, 460, 120),
      walkTo: [640, 660],
      defaultVerb: 'look',
      look: [
        {
          ifFlag: 'saw_footprints',
          then: [{ say: [Y, 'העקבות מטפסות על השיש, חוצות את המקרר,\nוצועדות ישר לדלת המרפסת.'] }],
          else: [
            { say: [Y, 'עקבות קטנות וסגולות של שוקולד...'] },
            { say: [Y, 'הן מטפסות על השיש, עוברות *על* דלת המקרר...'] },
            { say: [Y, 'ומגיעות עד דלת המרפסת. שזוהרת. בסגול.'] },
            { say: [P, 'מי שהולך ככה על קירות או שהוא למץ,\nאו שהוא ג׳וק בנעלי בית. אני מהמר על למץ.'] },
            { setFlag: ['saw_footprints', true] },
            { playSfx: 'sfx_success' },
          ],
        },
      ],
      use: [{ say: [Y, 'לא נוגע בראיות! ראיתי את זה בסרטים של בלשים.'] }],
    },
    {
      id: 'jar_spot',
      nameHe: 'המקום של הצנצנת',
      polygon: rect(790, 335, 190, 75),
      walkTo: [850, 610],
      faceDir: 'right',
      look: [
        { say: [Y, 'עיגול נקי בתוך הפירורים. פה עמדה הצנצנת.'] },
        { say: [Y, 'זה נראה כמו זירת שוד במוזיאון. רק עצוב יותר,\nכי במוזיאון אין שוקולד.'] },
      ],
      use: [{ say: [Y, 'להריח את המקום שבו הייתה צנצנת זה לגיטימי לגמרי.\n...מתגעגע.'] }],
    },
    {
      id: 'phone',
      nameHe: 'הטלפון הישן',
      polygon: rect(730, 200, 90, 100),
      walkTo: [770, 600],
      faceDir: 'right',
      look: [{ say: [Y, 'הטלפון הישן על הקיר. שחור, כבד, עם חוט.\nסבתא מירה היא היחידה שמתקשרת אליו.'] }],
      talk: savtaCall,
      use: savtaCall,
    },
    {
      id: 'fridge',
      nameHe: 'המקרר',
      polygon: rect(0, 140, 400, 440),
      walkTo: [430, 630],
      faceDir: 'left',
      look: [
        { say: [Y, 'מישהו סידר מחדש את האותיות המגנטיות.\nכתוב: "גרב שוקו למץ היה פה חחח".'] },
        { say: [P, 'הוא גם חתם?! החוצפה של היצור הזה.'] },
      ],
      use: [
        { say: [Y, 'פנדה, זוז, אני צריך לפתוח.'] },
        { say: [P, 'אין פתיחת מקרר עד שהתיק נפתר!\nזה נקרא "שמירה על זירת הפשע". וגם על הגבינות.'] },
      ],
    },
    {
      id: 'cookie_jar',
      nameHe: 'המדף הגבוה',
      polygon: rect(860, 140, 120, 80),
      walkTo: [880, 600],
      faceDir: 'right',
      look: [
        { say: [Y, 'צנצנת העוגיות, על המדף הכי גבוה בעולם.'] },
        { say: [P, 'יום אחד, צנצנת. יום אחד.'] },
      ],
      use: [
        { say: [Y, 'גבוה מדי. גם אם אעמוד על פנדה.'] },
        { say: [P, 'אף אחד לא עומד על פנדה. פנדה הוא לא רהיט.'] },
      ],
    },
    {
      id: 'sink_pot',
      nameHe: 'הסיר על השיש',
      polygon: rect(250, 300, 200, 70),
      walkTo: [470, 650],
      faceDir: 'left',
      look: [{ say: [Y, 'סיר אחד גיבור מחכה ליד הכיריים מאתמול.\nמחר הוא יטופל. אולי.'] }],
      use: [{ say: [Y, 'אני על תיק חשוב. הכלים יחכו לתורם.'] }],
    },
  ],
  exits: [
    {
      id: 'to_bedroom',
      nameHe: 'בחזרה לחדר',
      polygon: rect(0, 400, 45, 290),
      walkTo: [90, 688],
      goto: ['bedroom', 1150, 630],
    },
    {
      id: 'to_balcony',
      nameHe: 'למרפסת השירות',
      polygon: rect(1040, 130, 200, 500),
      walkTo: [1090, 655],
      goto: ['balcony', 1100, 620],
      enabledIfFlag: 'saw_footprints',
      lockedScript: [
        { say: [Y, 'רגע. בלש טוב בודק קודם את הזירה.\nכדאי להסתכל על העקבות האלה.'] },
      ],
    },
  ],
};
