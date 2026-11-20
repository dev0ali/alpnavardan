export interface NotifyChannels {
  /** اعلان صندوق (زنگولهٔ سایت) */
  inbox: boolean;
  sms: boolean;
  email: boolean;
  telegram: boolean;
  bale: boolean;
}

export interface NotifyTemplates {
  /** عنوان اعلان صندوق و موضوع پایهٔ ایمیل */
  title: string;
  /** متن اعلان صندوق و بدنهٔ پایهٔ ایمیل */
  body: string;
  /** متن پیامک — شمارش بخش بر اساس قاعدهٔ ۷۰/۶۷ نویسهٔ فارسی */
  sms: string;
}

/* ── شمارش پیامک — قاعدهٔ UCS-2 (فارسی): ۷۰ نویسه = ۱ بخش؛ چندبخشی = ۶۷ نویسه در هر بخش ── */

export function smsCharCount(text: string): number {
  return [...text].length;
}

export function smsParts(text: string): number {
  const len = smsCharCount(text);
  if (len === 0) return 0;
  return len <= 70 ? 1 : Math.ceil(len / 67);
}
