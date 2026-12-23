/**
 * Küfür süzgeci: takma adlar (sergide büyük ekranda görünür) ve yazışma için. Kusursuz değil;
 * asıl önlem engelleme ve şikâyet. Kökler yalnızca kelime BAŞINDA aranır, yoksa "oynayarak",
 * "tamamına", "eksiktir" gibi masum kelimeler de takılır.
 */
const STARTS = [
  'amk',
  'amina',
  'orospu',
  'orosbu',
  'sikey',
  'siker',
  'siktir',
  'sikik',
  'yarrak',
  'yarak',
  'gotver',
  'gavat',
  'kahpe',
  'pezevenk',
  'ibne',
  'serefsiz',
  'fuck',
  'bitch',
  'nigger',
  'hitler',
  'porn',
];
const EXACT = new Set(['amq', 'aq', 'mk', 'oc', 'got', 'sik', 'pic', 'sex', 'seks', 'yavsak']);
const DIGIT: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};
/** "ı" bilerek dönüştürülmez: "sık", "sıkıştım" küfür değil. */
const LETTER: Record<string, string> = { ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' };

const flat = (w: string) =>
  w
    .toLocaleLowerCase('tr')
    .replace(/[013457@$!]/g, (c) => DIGIT[c]!)
    .replace(/[ğüşöç]/g, (c) => LETTER[c]!)
    .replace(/[^a-zı]/g, '');
const squeeze = (w: string) => w.replace(/(.)\1+/g, '$1');

function rudeWord(word: string) {
  const w = flat(word);
  const tight = squeeze(w);
  return EXACT.has(w) || STARTS.some((s) => w.startsWith(s) || tight.startsWith(squeeze(s)));
}

export const isRude = (text: string) => text.split(/[\s._-]+/).some(rudeWord);

/** Küfürlü kelimeleri yıldızlar, gerisine dokunmaz. */
export const maskRude = (text: string) =>
  text.replace(/\S+/g, (w) => (rudeWord(w) ? '*'.repeat(Math.min(w.length, 6)) : w));
