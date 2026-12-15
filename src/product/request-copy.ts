import { RequestError } from "../app/request";
import type { ProductLocale } from "./locale";

const messages = new Map<string, readonly [string, string]>([
  ["В комнате уже 50 участников.", ["Бөлмеде қазірдің өзінде 50 қатысушы бар.", "The room already has 50 participants."]],
  ["В этой комнате уже открыт другой профиль. Сначала выйди из него.", ["Бұл бөлмеде басқа профиль ашық. Алдымен одан шық.", "Another profile is signed in to this room. Sign out first."]],
  ["Войди в комнату по коду или личной ссылке.", ["Бөлме кодын не жеке сілтемеңді қолданып кір.", "Join with the room code or your personal link."]],
  ["Войдите по личному приглашению", ["Жеке шақыру сілтемесімен кір.", "Sign in using your personal invitation."]],
  ["Выбери другого участника.", ["Басқа қатысушыны таңда.", "Choose another participant."]],
  ["Выберите одноклассника", ["Сыныптасыңды таңда.", "Choose a classmate."]],
  ["Для жеребьёвки нужно минимум два участника.", ["Жеребеге кемінде екі қатысушы қажет.", "The draw needs at least two participants."]],
  ["Жеребьёвка уже прошла.", ["Жеребе өтіп қойған.", "The draw has already taken place."]],
  ["Заявка ждёт подтверждения организатора.", ["Ұйымдастырушы өтінішті әлі растаған жоқ.", "Your request is waiting for host approval."]],
  ["Комната или запись не найдена.", ["Бөлме не жазба табылмады.", "Room or record not found."]],
  ["Комната уже закрыта.", ["Бөлме жабық.", "The room has already closed."]],
  ["Комнаты временно недоступны. Попробуй ещё раз.", ["Бөлмелер уақытша қолжетімсіз. Қайталап көр.", "Rooms are temporarily unavailable. Try again."]],
  ["Не удалось подобрать короткий код. Попробуй ещё раз.", ["Қысқа код табылмады. Қайталап көр.", "Couldn't find a short code. Try again."]],
  ["Организатор закрыл вход по коду.", ["Ұйымдастырушы кодпен кіруді жапты.", "The host has disabled joining by code."]],
  ["Организатор закрыл комнату.", ["Ұйымдастырушы бөлмені жапты.", "The host has closed the room."]],
  ["Организатор отклонил заявку.", ["Ұйымдастырушы өтінішті қабылдамады.", "The host declined the request."]],
  ["Проверь заполненные поля.", ["Толтырылған жолдарды тексер.", "Check the fields and try again."]],
  ["Проверьте заполненные поля", ["Толтырылған жолдарды тексер.", "Check the fields and try again."]],
  ["Проверь часовой пояс.", ["Уақыт белдеуін тексер.", "Check the time zone."]],
  ["Сайт временно недоступен. Попробуйте ещё раз.", ["Сайт уақытша қолжетімсіз. Қайталап көр.", "The site is temporarily unavailable. Try again."]],
  ["Сайт долго отвечает. Попробуй ещё раз.", ["Сайт ұзақ жауап бермей тұр. Қайталап көр.", "The site is taking too long. Try again."]],
  ["Сегодня уже отправлено пять новых вопросов", ["Бүгін бес жаңа сұрақ жібердің.", "You've already sent five new questions today."]],
  ["Сегодня уже отправлено пять новых вопросов.", ["Бүгін бес жаңа сұрақ жібердің.", "You've already sent five new questions today."]],
  ["Слишком много попыток. Попробуй позже.", ["Әрекет тым көп. Кейінірек қайтала.", "Too many attempts. Try again later."]],
  ["Сначала обработай все заявки.", ["Алдымен барлық өтініштерді қарап шық.", "Review all pending requests first."]],
  ["Список изменился в другой вкладке. Обнови страницу.", ["Тізім басқа қойындыда өзгерген. Бетті жаңарт.", "The list changed in another tab. Refresh the page."]],
  ["Список изменился в другой вкладке. Скопируйте свой текст и обновите страницу.", ["Тізім басқа қойындыда өзгерген. Мәтінді көшіріп алып, бетті жаңарт.", "The list changed in another tab. Copy your text before refreshing."]],
  ["Страница не найдена", ["Бет табылмады.", "Page not found."]],
  ["Эта комната играет с очной жеребьёвкой.", ["Бұл бөлмеде жеребе жүзбе-жүз өтеді.", "This room draws names in person."]],
  ["Эта личная ссылка уже использована или истекла.", ["Жеке сілтеме қолданылған немесе мерзімі өткен.", "This personal link has been used or has expired."]],
  ["Это имя уже есть в комнате. Попроси организатора дать личную ссылку или выбери другое имя.", ["Бөлмеде бұл ат бар. Ұйымдастырушыдан жеке сілтеме сұра немесе басқа ат таңда.", "That name is already in the room. Ask the host for a personal link or choose another name."]],
]);

const errors = {
  ru: { fallback: "Не удалось выполнить действие. Попробуй ещё раз.", bad: "Проверь заполненные поля.", denied: "Для этого действия нет доступа.", missing: "Не найдено.", large: "Запрос слишком большой.", limit: "Слишком много попыток. Попробуй позже." },
  kk: { fallback: "Әрекетті орындау мүмкін болмады. Қайталап көр.", bad: "Толтырылған жолдарды тексер.", denied: "Бұл әрекетке рұқсат жоқ.", missing: "Табылмады.", large: "Сұрау тым үлкен.", limit: "Әрекет тым көп. Кейінірек қайтала." },
  en: { fallback: "Couldn't complete the action. Try again.", bad: "Check the fields and try again.", denied: "You don't have access to do that.", missing: "Not found.", large: "The request is too large.", limit: "Too many attempts. Try again later." },
};

export function describeRequestError(error: unknown, language: ProductLocale) {
  const copy = errors[language];
  if (!(error instanceof RequestError)) return copy.fallback;
  const known = messages.get(error.message);
  if (language === "ru" && error.message) return error.message;
  if (known) return known[language === "kk" ? 0 : 1];
  if (error.status === 400) return copy.bad;
  if (error.status === 401 || error.status === 403) return copy.denied;
  if (error.status === 404) return copy.missing;
  if (error.status === 413) return copy.large;
  if (error.status === 429) return copy.limit;
  return copy.fallback;
}
