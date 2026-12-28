// Languages of the host: the six Magic Key phrases and the Mac edit dialog.
// The page's own texts live in client/index.html. Drafts other than en and zh-CN still need a native reader.
export const NATIVE = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語', ko: '한국어', fr: 'Français', de: 'Deutsch', es: 'Español', pt: 'Português', it: 'Italiano', ru: 'Русский' };
/** The locale a name stands for, or null. Older phones say "zh" for simplified Chinese. */
export const locale = x => x === 'zh' ? 'zh-CN' : typeof x === 'string' && Object.hasOwn(NATIVE, x) ? x : null;

export const PHRASE_SLOTS = [11, 8, 10, 5, 7, 6]; // as they stand on the panel
// en is the C1 wording. zh-CN comes from the host config, as before.
const PHRASES = {
  en: ['fix & test', 'progress', 'ack', 'agree', 'review', 'continue'],
  'zh-TW': ['修測', '進度', '收到', '同意', '複查', '繼續'],
  ja: ['修正してテストして', '進捗をまとめて', '了解', '同意します', 'もう一度確認して', '続けて'],
  ko: ['수정하고 테스트해 주세요', '진행 상황을 정리해 주세요', '확인했습니다', '동의합니다', '다시 확인해 주세요', '계속해 주세요'],
  fr: ['Corrigez et testez', 'Faites le point', 'Bien reçu', "D'accord", 'Vérifiez à nouveau', 'Continuez'],
  de: ['Beheben und testen', 'Fortschritt zusammenfassen', 'Verstanden', 'Einverstanden', 'Bitte noch einmal prüfen', 'Weiter'],
  es: ['Corrige y prueba', 'Resume el progreso', 'Recibido', 'De acuerdo', 'Revisa de nuevo', 'Continúa'],
  pt: ['Corrija e teste', 'Resuma o progresso', 'Recebido', 'De acordo', 'Revise novamente', 'Continue'],
  it: ['Correggi e testa', 'Riassumi i progressi', 'Ricevuto', "D'accordo", 'Ricontrolla', 'Continua'],
  ru: ['Исправь и протестируй', 'Подведи итоги', 'Принято', 'Согласен', 'Проверь ещё раз', 'Продолжай'],
};
export const phraseText = (lang, slot) => PHRASES[lang]?.[PHRASE_SLOTS.indexOf(slot)];

const DIALOG = {
  en: ['Phrase', 'Edit inserted text. Blank restores default. No message is sent.', 'Cancel', 'Save'],
  'zh-CN': ['常用语', '修改输入内容，留空恢复默认。不会发送。', '取消', '保存'],
  'zh-TW': ['常用語', '修改輸入內容，留空則恢復預設。不會傳送。', '取消', '儲存'],
  ja: ['定型文', '入力する文を編集します。空欄にすると初期設定に戻ります。送信はしません。', 'キャンセル', '保存'],
  ko: ['자주 쓰는 문구', '입력할 문구를 편집하세요. 비워 두면 기본값으로 돌아갑니다. 전송하지 않습니다.', '취소', '저장'],
  fr: ['Phrase', 'Modifiez le texte à insérer. Laissez vide pour rétablir la valeur par défaut. Rien n’est envoyé.', 'Annuler', 'Enregistrer'],
  de: ['Textbaustein', 'Einzufügenden Text bearbeiten. Leer lassen, um den Standard wiederherzustellen. Es wird nichts gesendet.', 'Abbrechen', 'Sichern'],
  es: ['Frase', 'Edita el texto que se inserta. Déjalo vacío para restaurar el original. No se envía nada.', 'Cancelar', 'Guardar'],
  pt: ['Frase', 'Edite o texto a inserir. Deixe em branco para restaurar o padrão. Nada é enviado.', 'Cancelar', 'Salvar'],
  it: ['Frase', 'Modifica il testo da inserire. Lascia vuoto per ripristinare quello predefinito. Non viene inviato nulla.', 'Annulla', 'Salva'],
  ru: ['Фраза', 'Измените вставляемый текст. Пустое поле вернёт исходный вариант. Ничего не отправляется.', 'Отмена', 'Сохранить'],
};
/** What the Mac shows while a phrase is edited: the page's language around the phrase's own text. */
export function dialog(ui, lang, text) {
  const [name, hint, cancel, save] = DIALOG[ui];
  return { prompt: `${name} · ${text} (${NATIVE[lang]})\n${hint}`, cancel, save };
}
