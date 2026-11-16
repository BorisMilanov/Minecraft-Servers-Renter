import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Language = 'bg' | 'en';

const english = new Map<string, string>([
  ["Добави сървър", "Add server"],
  ["Все още нямаш сървъри.", "You have no servers yet."],
  ["Моят акаунт","My account"],
  ["Акаунт","Account"],
  ["Вход","Log in"],
  ["Регистрация","Sign up"],
  ["FunMov · Minecraft хостинг","FunMov · Minecraft hosting"],
  ["сървър","server"],
  ["Създай безплатен Minecraft сървър с Paper и играй с приятели в локалната мрежа.","Create a free Minecraft server powered by Paper and play with friends on your local network."],
  ["Виж безплатния план ↓","See the free plan ↓"],
  ["Хостинг план","Hosting plan"],
  ["Безплатно","Free"],
  ["Моите сървъри","My servers"],
  ["Добави безплатен сървър","Add free server"],
  ["Изтрий сървъра","Delete server"],
  ["Изтриването е започнало. Опитай отново, за да завърши.","Deletion started. Retry to finish."],
  ["Въведи името на сървъра. Светът ще бъде изтрит, а абонаментът прекратен.","Enter the server name. The world will be deleted and the subscription cancelled."],
  ["Избери план","Choose a plan"],
  ["Откажи поръчката","Cancel order"],
  ["Плати със Stripe","Pay with Stripe"],
  ["Месечен абонамент със Stripe","Subscribe monthly with Stripe"],
  ["Продължи към Stripe","Continue to Stripe"],
  ["Управление на абонамента","Manage subscription"],
  ["Завърши плащането със Stripe. Потвърждението може да отнеме до минута.","Complete payment with Stripe. Confirmation may take up to a minute."],
  ["Сървърът е спрян. Провери абонамента си.","Server suspended. Check your subscription."],
  ["Stripe плащанията още не са конфигурирани от администратора.","The administrator has not configured Stripe payments yet."],
  ["месец","month"],
  ["играчи","players"],
  ["Платените планове ще бъдат достъпни след активиране на Stripe.","Paid plans will be available once Stripe billing is enabled."],
  ["Поддръжка на Paper плъгини","Paper plugin support"],
  ["Как се добавят плъгини","How to install plugins"],
  ["Управление на сървъра","Server administration"],
  ["Minecraft име на играча","Minecraft player name"],
  ["Добави в whitelist","Add to whitelist"],
  ["Премахни от whitelist","Remove from whitelist"],
  ["Включи whitelist","Enable whitelist"],
  ["Изключи whitelist","Disable whitelist"],
  ["Управлението на whitelist е недостъпно.","Whitelist management is unavailable."],
  ["Командата за whitelist не можа да се изпрати.","Could not send the whitelist command."],
  ["Командата е изпратена до сървъра.","Command sent to the server."],
  ["Добавен в whitelist.","Whitelisted."],
  ["Whitelist не можа да се зареди.","Could not load the whitelist."],
  ["Няма играчи в whitelist.","The whitelist is empty."],
  ["Minecraft не потвърди промяната. Провери точното Java име на играча.","Minecraft did not confirm the change. Check the exact Java Edition player name."],
  ["Добавянето на плъгини става през файловия панел на хостинга.","Install plugins through the hosting file manager."],
  ["Директна връзка по IP и порт","Connect directly by IP and port"],
  ["Създай акаунт","Create an account"],
  ["← Начало","← Home"],
  ["Влез в акаунта си","Log in to your account"],
  ["Нямаш акаунт?","Need an account?"],
  ["Вече имаш акаунт?","Already have an account?"],
  ["Регистрирай се","Sign up"],
  ["Страницата липсва","Page not found"],
  ["Към началото","Back to home"],
  ["Изход","Log out"],
  ["Зареждане…","Loading…"],
  ["Имейл","Email"],
  ["Парола","Password"],
  ["Използвай поне 12 символа.","Use at least 12 characters."],
  ["Покажи паролата","Show password"],
  ["Скрий паролата","Hide password"],
  ["Въведи валиден имейл и парола от 12 до 128 символа.","Enter a valid email and a password of 12 to 128 characters."],
  ["Изчакване…","Please wait…"],
  ["Моят Minecraft сървър","My Minecraft server"],
  ["Създай Paper сървър","Create a Paper server"],
  ["Адрес за игра","Server address"],
  ["Въведи адреса в Minecraft Java → Multiplayer → Direct Connection.","Enter the address in Minecraft Java → Multiplayer → Direct Connection."],
  ["Сървърът се настройва…","Setting up the server…"],
  ["Контейнерът е стартиран. Първото зареждане на света може да отнеме няколко минути.","The container has started. Loading the world for the first time can take a few minutes."],
  ["Настройката прекъсна.","Server setup failed."],
  ["Опитай отново","Try again"],
  ["Име на сървъра","Server name"],
  ["Приемам","I accept the"],
  ["Изпращане…","Submitting…"],
  ["Създай сървър","Create server"],
  ["Създаването ще е достъпно, когато администраторът активира хостинга на Debian.","You can create a server once the administrator enables hosting on Debian."],
  ["Проверяваме дали хостингът е достъпен…","Checking hosting availability…"],
  ["Обнови","Refresh"],
  ["Minecraft хостингът е недостъпен.","Minecraft hosting is unavailable."],
  ["Връзката прекъсна.","The connection was interrupted."],
  ["Няма връзка със сървъра за акаунти.","Could not connect to the account server."],
  ["Сървърът за акаунти в момента е недостъпен.","The account server is currently unavailable."],
  ["Изходът не беше успешен. Опитай отново.","Could not log out. Try again."],
  ["Сесията не можа да се зареди.","Could not load your session."],
  ["Опитай отново.","Try again."],
  ["Създаването на сървъри още се настройва.","Server creation is still being configured."],
  ["Въведи име от 3 до 24 латински букви, цифри или тирета. Започни и завърши с буква или цифра.","Enter a name with 3 to 24 Latin letters, digits, or hyphens. Start and end with a letter or digit."],
  ["Приеми Minecraft EULA.","Accept the Minecraft EULA."],
  ["Всеки акаунт има един безплатен сървър.","Each account gets one free server."],
  ["Това име вече е заето.","That name is already taken."],
  ["Всички места са заети.","All server slots are taken."],
  ["Няма прекъсната заявка за повторение.","There is no failed request to retry."],
  ["Невалидна заявка.","Invalid request."],
  ["Няма такъв API адрес.","API endpoint not found."],
  ["Страницата липсва.","Page not found."],
  ["Заявката не можа да се обработи.","Could not process the request."],
  ["Влез в акаунта си.","Log in to your account."],
  ["Твърде много опити. Опитай отново по-късно.","Too many attempts. Try again later."],
  ["Въведи валиден имейл и непразна парола до 128 символа.","Enter a valid email and a non-empty password of up to 128 characters."],
  ["Този имейл вече има акаунт.","An account already exists for this email."],
  ["Грешен имейл или парола.","Incorrect email or password."],
  ["FunMov — Minecraft хостинг","FunMov — Minecraft hosting"],
  ["Безплатен Minecraft Java хостинг с 4 GB RAM от FunMov.","Free Minecraft Java hosting with 4 GB of RAM from FunMov."],
  // Redesign
  ["Наеми Minecraft сървър","Rent a Minecraft server"],
  ["Създай Paper сървър за Minecraft Java Edition, добави плъгини и играй с приятели.","Create a Paper server for Minecraft Java Edition, add plugins and play with friends."],
  ["Бърз Paper сървър, съвместим с Vanilla светове.","A fast Paper server that stays compatible with Vanilla worlds."],
  ["Плъгини","Plugins"],
  ["Добавяй Paper и Bukkit плъгини през файловия панел.","Add Paper and Bukkit plugins through the file manager."],
  ["Свързване по IP и порт директно от Minecraft Java.","Connect by IP and port straight from Minecraft Java."],
  ["Планове","Plans"],
  ["Безплатният план е без карта. Платените се подновяват месечно през Stripe.","The free plan needs no card. Paid plans renew monthly through Stripe."],
  ["Трева","Grass"],
  ["Мед","Copper"],
  ["Аметист","Amethyst"],
  ["Диамант","Diamond"],
  ["Памет","Memory"],
  ["Играчи","Players"],
  ["Без карта","No card"],
  ["Започни с този план","Start with this plan"],
  ["Нов сървър","New server"],
  ["Избери план, дай име на света и приеми EULA.","Pick a plan, name your world and accept the EULA."],
  ["Избран","Selected"],
  ["Избран план","Selected plan"],
  ["Общо на месец","Monthly total"],
  ["Ще бъдеш пренасочен към Stripe за плащане.","You will be redirected to Stripe to pay."],
  ["Не е нужно плащане.","No payment needed."],
  ["Твоите светове. Следващото приключение.","Your worlds. Your next adventure."],
  ["сървъра","servers"],
  ["Управлявай сървъра","Manage server"],
  ["Зареждаме световете…","Loading your worlds…"],
  ["Опитваме отново автоматично.","Retrying automatically."],
  ["Избери план и създай първия си свят.","Pick a plan and create your first world."],
  ["Създай първия си сървър","Create your first server"],
  ["Връзка","Connection"],
  ["Копирай","Copy"],
  ["Копирано","Copied"],
  ["Адресът ще се появи, когато сървърът работи.","The address appears once the server is running."],
  ["Статус","Status"],
  ["Настройва се","Setting up"],
  ["Работи","Running"],
  ["Грешка","Failed"],
  ["Чака плащане","Awaiting payment"],
  ["Спрян","Suspended"],
  ["Изтрива се","Deleting"],
  ["Плащане","Billing"],
  ["План","Plan"],
  ["Безплатен план, без плащане.","Free plan, nothing to pay."],
  ["Абонаментът се управлява в Stripe.","Your subscription is managed in Stripe."],
  ["Действия","Server actions"],
  ["Whitelist е достъпен, когато сървърът работи.","The whitelist is available while the server is running."],
  ["Опасна зона","Danger zone"],
  ["Изтриването е необратимо. Светът се изтрива, а абонаментът се прекратява.","Deletion cannot be undone. The world is deleted and the subscription is cancelled."],
  ["Напиши името на сървъра за потвърждение","Type the server name to confirm"],
  ["Изтрий завинаги","Delete forever"],
  ["Отказ","Cancel"],
  ["← Моите сървъри","← My servers"],
  ["Играчи в whitelist","Whitelisted players"],
  ["Добави","Add"],
  ["Включи","On"],
  ["Изключи","Off"],
  ["Само Java имена: 3–16 латински букви, цифри или _.","Java names only: 3–16 Latin letters, digits or _."],
  ["Не е официален продукт на Minecraft. Не е одобрен от и не е свързан с Mojang или Microsoft.","Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft."],
  ["Основно меню","Main menu"],
  ["Език","Language"],
]);

const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
  t: (message: string) => string;
}>({ language: 'bg', setLanguage: () => {}, t: (message) => message });

const translations = {
  bg: (message: string) => message,
  en: (message: string) => english.get(message) ?? message,
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('funmov-language') === 'en' ? 'en' : 'bg'; }
    catch { return 'bg'; }
  });
  const t = translations[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t('FunMov — Minecraft хостинг');
    document.querySelector('meta[name="description"]')?.setAttribute(
      'content', t('Безплатен Minecraft Java хостинг с 4 GB RAM от FunMov.'),
    );
    try { localStorage.setItem('funmov-language', language); }
    catch { /* The switch still works when storage is unavailable. */ }
  }, [language, t]);

  return <LanguageContext.Provider value={{ language, setLanguage, t }}>
    {children}
  </LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

