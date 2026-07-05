/** Room 1: Yonatan's bedroom — intro, flashlight/batteries/sock/crayon beats, finale. */
import type { RoomDef, ScriptStep } from '../../engine/types';
import { rect } from './helpers';

const Y = 'yonatan';
const P = 'panda';

const introScript: ScriptStep[] = [
  {
    ifFlag: 'intro_done',
    then: [],
    else: [
      { playMusic: 'music_main' },
      { wait: 400 },
      { say: [Y, 'ערב שוקו וסרט! הערב הכי קדוש בשבוע!'] },
      { say: [P, 'יונתן. יש לנו מצב חירום. מצב חירום מסוג שוקולד.'] },
      { say: [Y, 'מה?!'] },
      { say: [P, 'צנצנת השוקולד... נעלמה מהמטבח.'] },
      { walk: [Y, 700, 600] },
      { say: [Y, 'פנדה... יש לך פירורים על הפרווה.'] },
      { say: [P, 'אני נשבע שלא אכלתי אותה! טוב, ליקקתי. טוב, ביס אחד.\nביס של בדיקת איכות. זה מקצוע!'] },
      { say: [P, 'אבל זה לא אני! לפי האנציקלופדיה שלי לשטויות — זה הלמץ!'] },
      { say: [Y, 'ה... למץ?'] },
      { say: [P, 'היצור שגונב גרב אחד מכל זוג!\nועכשיו הוא שדרג לשוקולד.'] },
      { say: [P, 'יש עקבות סגולות במטבח. לך תבדוק.\nאני אשמור על הפוף. מישהו חייב.'] },
      { setFlag: ['intro_done', true] },
    ],
  },
];

const finaleScript: ScriptStep[] = [
  {
    ifFlag: 'finale_done',
    then: [],
    else: [
      {
        ifFlag: 'traded',
        then: [
          // finale_done is set at the END (before win) — setting it here would
          // permanently lock the ending away if the cutscene gets interrupted
          // (the flag autosaves the moment it is set).
          { playMusic: 'music_finale' },
          { moveActor: ['lemetz', 520, 620] },
          { showActor: 'lemetz' },
          { walk: [Y, 700, 620] },
          { say: [P, 'ערב סרט! כולם על הפוף!'] },
          { say: [Y, 'רגע... יש כבר סימן ביס בשוקולד.'] },
          { say: ['lemetz', 'זה לא אני. אני עוד לא נגעתי.'] },
          { wait: 700 },
          { say: [P, '...'] },
          { say: [P, 'טוב!! זה היה אני!!! הביס הראשון בהיסטוריה!\nבדיקת איכות!! זה. מקצוע!!'] },
          { say: [Y, 'פנדה!'] },
          { say: [P, 'חוק הבית — מי שמחזיק שוקולד ביד הוא אוטומטית משפחה.\nזאת לא רגשנות, זאת מדיניות.'] },
          { say: [Y, 'אז... הבטריות חוזרות לשלט. הפנס שירת אותנו בכבוד.'] },
          { playSfx: 'sfx_success' },
          { say: ['lemetz', 'אפשר לבוא כל שבוע? אני מביא גרביים.'] },
          { say: [P, 'לחיי הזוג הכי לא תואם בעולם!'] },
          { wait: 900 },
          { setFlag: ['finale_done', true] },
          { win: true },
        ],
        else: [],
      },
    ],
  },
];

const pandaTalk: ScriptStep[] = [
  {
    choice: [
      {
        textHe: 'פנדה, תן רמז. מה עושים עכשיו?',
        endsDialog: false,
        script: [
          {
            ifItem: 'sock_pair',
            then: [{ say: [P, 'יש לך זוג ביד! למכונת הכביסה במרפסת, צ׳יק צ׳ק!'] }],
            else: [
              {
                ifItem: 'red_crayon',
                then: [
                  {
                    ifFlag: 'got_sock',
                    then: [{ say: [P, 'העקבות במטבח לא יחכו לנצח.\nוגם — לסבתא תמיד יש תשובות. רק אומר.'] }],
                    else: [{ say: [P, 'עכשיו מתחת למיטה!\nאזהרה: יש שם ריח עם אישיות.'] }],
                  },
                ],
                else: [
                  {
                    ifItem: 'flashlight_working',
                    then: [
                      {
                        ifFlag: 'got_sock',
                        then: [{ say: [P, 'רואה את הציור שלך על השולחן? זוג גרביים תואם.\nוהעפרון האדום סתם שוכב שם. סתם. שוכב. שם.'] }],
                        else: [{ say: [P, 'יש לך פנס עובד! מתחת למיטה. קדימה.\nאני מכאן. הפוף לא ישמור על עצמו.'] }],
                      },
                    ],
                    else: [
                      {
                        ifItem: 'flashlight',
                        then: [
                          {
                            ifItem: 'batteries',
                            then: [{ say: [P, 'פנס. בטריות. פנס. בטריות.\nגם דוב היה מחבר את זה. ואני, תזכורת, דוב.'] }],
                            else: [{ say: [P, 'הפנס מת? חבל. השלט לעומת זאת מלא בבטריות טריות.\nאני רשמית מתנגד! אבל תעשה את זה.'] }],
                          },
                        ],
                        else: [{ say: [P, 'בדקת בארגז הצעצועים?\nשם דברים הולכים להיעלם. אולי יש שם משהו שמאיר.'] }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        textHe: 'בטוח שלא אתה אכלת את השוקולד?',
        onceFlag: 'asked_panda_guilt',
        endsDialog: false,
        script: [
          { say: [P, 'אמא לא משאירה טביעות רגליים סגולות על השיש.\nבדקתי. פעמיים. וגם ליקקתי אחת ליתר ביטחון.'] },
          { say: [Y, 'זה... לא עונה על השאלה.'] },
        ],
      },
      {
        textHe: 'ספר לי עוד על הלמץ.',
        onceFlag: 'asked_lemetz_lore',
        endsDialog: false,
        script: [
          { say: [P, 'עמוד 7 באנציקלופדיה לשטויות: "הלמץ. קטן. סגול.\nאוסף גרביים בודדים. אל תשאירו שוקולד בלי השגחה."'] },
          { say: [Y, 'למה לא הקראת לי את זה קודם?!'] },
          { say: [P, 'כי עמוד 6 זה "פנדות: למה מגיע להן יותר נשנושים".\nלא הגעתי לעמוד 7.'] },
        ],
      },
      {
        textHe: 'כלום, סתם באתי לחבק.',
        script: [{ say: [P, 'קבל חיבוק. אין תור. פנדה זמין לחיבוקים 24/7.'] }],
      },
    ],
  },
];

export const bedroom: RoomDef = {
  id: 'bedroom',
  nameHe: 'החדר של יונתן',
  background: 'bg_bedroom',
  music: 'music_main',
  walkArea: [
    [350, 500],
    [1180, 500],
    [1245, 700],
    [110, 700],
  ],
  depthScale: { yTop: 500, scaleTop: 0.62, yBottom: 700, scaleBottom: 1.0 },
  voices: {},
  onEnter: [...introScript, ...finaleScript],
  actors: [
    {
      actorId: 'panda',
      x: 790,
      y: 570,
      dir: 'left',
      talk: pandaTalk,
      look: [{ say: [Y, 'החבר הכי טוב שלי. כרגע גם החשוד העיקרי.'] }],
      use: [{ say: [P, 'היי! מדגדג! חיבוקים בתיאום מראש בלבד.\nטוב, בסדר, גם בלי תיאום.'] }],
      useItem: {
        red_sock: [
          { say: [P, 'איכס!! דירוג ריח: תשע וחצי מתוך עשר.\nכמעט שיא עולמי. אני גאה בך ונגעל ממך בו זמנית.'] },
        ],
        choco_jar: [{ say: [P, 'אני?! לשמור על הצנצנת?! יונתן. בוא לא נבדוק את הגבולות שלי.'] }],
      },
    },
    {
      actorId: 'lemetz',
      x: 500,
      y: 640,
      dir: 'right',
      hidden: true,
      talk: [{ say: ['lemetz', 'שוקו וסרט זה באמת כמו חיבוק, רק בטלוויזיה.'] }],
      look: [{ say: [Y, 'הלמץ. עם גרב על כל אוזן. מתאים לו.'] }],
    },
  ],
  hotspots: [
    {
      id: 'toybox',
      nameHe: 'ארגז הצעצועים',
      polygon: rect(430, 385, 440, 115),
      walkTo: [650, 560],
      faceDir: 'right',
      look: [
        {
          ifFlag: 'took_flashlight',
          then: [{ say: [Y, 'מפולת צעצועים. מישהו צריך לסדר פה.\nמישהו שהוא לא אני.'] }],
          else: [{ say: [Y, 'ארגז הצעצועים. תיאורטית יש בו סדר.\nתיאורטית.'] }],
        },
      ],
      use: [
        {
          ifFlag: 'took_flashlight',
          then: [{ say: [Y, 'חפרתי מספיק. יש גבול כמה דינוזאורים אפשר להזיז בערב אחד.'] }],
          else: [
            { playSfx: 'sfx_click' },
            { say: [Y, 'רגע... דינוזאור, דינוזאור, חצי כריך מאתמול...'] },
            { say: [Y, 'פנס!'] },
            { give: 'flashlight' },
            { setFlag: ['took_flashlight', true] },
            { say: [P, 'לחץ על הכפתור. אני מאמין בך.'] },
            { say: [Y, 'הוא מת. אין בטריות.'] },
            { say: [P, 'קלאסיקה של ארגז צעצועים.'] },
          ],
        },
      ],
    },
    {
      id: 'under_bed',
      nameHe: 'מתחת למיטה',
      polygon: rect(30, 440, 300, 170),
      walkTo: [390, 630],
      faceDir: 'left',
      look: [
        {
          ifFlag: 'got_sock',
          then: [{ say: [Y, 'עכשיו כשיש שם אור — זה כמעט נחמד. כמעט.'] }],
          else: [
            { say: [Y, 'חושך מוחלט. אני שומע משהו... מריח בקול רם.'] },
            { setFlag: ['looked_under_bed', true] },
          ],
        },
      ],
      use: [
        {
          ifFlag: 'got_sock',
          then: [{ say: [Y, 'אין שם יותר כלום. חוץ מארנבות אבק. הן בסדר.'] }],
          else: [{ say: [Y, 'יד לתוך חושך לא מזוהה? אין מצב.\nצריך אור קודם.'] }],
        },
      ],
      useItem: {
        flashlight: [{ say: [Y, 'הפנס מת, שכחת? בלי בטריות הוא סתם מקל עצוב.'] }],
        flashlight_working: [
          {
            ifFlag: 'got_sock',
            then: [{ say: [Y, 'כבר מצאתי את כל מה שיש שם.'] }],
            else: [
              { playSfx: 'sfx_click' },
              { wait: 500 },
              { say: [Y, 'אור! אני רואה... גרב?!'] },
              { give: 'red_sock' },
              { say: [Y, 'גרב הכבוד המסריח! שרד את יום הספורט!'] },
              { say: [P, 'זה מריח כמו גבינה שנשארה לבד\nבאוטובוס של הטיול השנתי.'] },
              { say: [Y, 'ורגע — מה זה? פקעת פרווה... סגולה!'] },
              { give: 'fur_tuft' },
              { say: [Y, 'פנדה! הפרווה שלך שחור-לבן!'] },
              { say: [P, 'שחור-לבן *מפואר*. תודה. וזה אומר שאני חף מפשע!\nרשמית! שמישהו ירשום!'] },
              { setFlag: ['got_sock', true] },
              { playSfx: 'sfx_success' },
            ],
          },
        ],
      },
    },
    {
      id: 'drawing',
      nameHe: 'הציור בחלון',
      polygon: rect(500, 250, 160, 130),
      walkTo: [600, 545],
      faceDir: 'right',
      look: [
        { say: [Y, 'הציור שציירתי בגן, תלוי בחלון:\nזוג גרביים אדומים תאומים. קראתי לו "זוג מנצח".'] },
        { say: [P, 'אומנות. הייתי תולה את זה במוזיאון.\nאו לפחות על המקרר.'] },
        { setFlag: ['saw_drawing', true] },
      ],
      use: [
        {
          ifFlag: 'took_crayon',
          then: [{ say: [Y, 'את שאר העפרונות אני משאיר. אמנות דורשת הקרבה.'] }],
          else: [
            { playSfx: 'sfx_pickup' },
            { say: [Y, 'והנה על אדן החלון — העפרון האדום.\nהכי חשוב בקלמר.'] },
            { give: 'red_crayon' },
            { setFlag: ['took_crayon', true] },
          ],
        },
      ],
    },
    {
      id: 'tv',
      nameHe: 'הטלוויזיה והשלט',
      polygon: rect(960, 290, 265, 270),
      walkTo: [1000, 600],
      faceDir: 'right',
      look: [{ say: [Y, 'הטלוויזיה מוכנה לערב סרט. חסר רק... הכול.'] }],
      use: [
        {
          ifFlag: 'took_batteries',
          then: [{ say: [P, 'השלט כבר ריק. כמו הלב שלי בלי נשנושים.'] }],
          else: [
            { say: [Y, 'רגע. בשלט יש... בטריות!'] },
            { say: [P, 'רגע רגע רגע!! בלי בטריות אין שלט,\nבלי שלט אין סרט, בלי סרט אין נשנושים...'] },
            { say: [P, 'אתה מבין שאתה משחק פה באש?!'] },
            { say: [Y, 'משאיל! רק משאיל!'] },
            { playSfx: 'sfx_pickup' },
            { give: 'batteries' },
            { setFlag: ['took_batteries', true] },
            { say: [P, 'שיירשם שהתנגדתי. בקול. עם דרמה.'] },
          ],
        },
      ],
    },
    {
      id: 'rug',
      nameHe: 'השטיח של ערב הסרט',
      polygon: rect(400, 520, 480, 120),
      walkTo: [640, 620],
      look: [{ say: [Y, 'שטיח הפרווה. מקום הישיבה הרשמי של ערב הסרט.\nעמיד בפני פופקורן ורוב סוגי הדרקונים.'] }],
      use: [{ say: [P, 'אל תזיז את השטיח!! כיוונתי אותו בדיוק\nמול הטלוויזיה. עבודת מדידה של שעות.'] }],
    },
    {
      id: 'window',
      nameHe: 'החלון',
      polygon: rect(430, 90, 450, 150),
      walkTo: [660, 540],
      look: [
        { say: [Y, 'שקיעה סגולה-כתומה על דודי השמש של השכונה.'] },
        { say: [Y, 'רגע... יש זוהר סגול מוזר מכיוון המרפסת.'] },
        { say: [P, 'סגול זה צבע של צרות. או של למץ. או שניהם.'] },
      ],
    },
  ],
  exits: [
    {
      id: 'to_kitchen',
      nameHe: 'למטבח',
      polygon: rect(1235, 400, 45, 290),
      walkTo: [1215, 650],
      goto: ['kitchen', 210, 688],
      enabledIfFlag: 'intro_done',
      lockedScript: [{ say: [P, 'רגע, קודם בוא נדבר. יש לנו מצב חירום!'] }],
    },
  ],
};
