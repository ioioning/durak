/**
 * Durak Online — Milk & Caramel
 * Frontend application
 */

import { initSfx, play as sfxPlay, playSequence, toggleMuted, isMuted, onSettingsChanged, setMuted } from './sfx.js?v=75';

// =====================
// State
// =====================
const state = {
  user: null,
  settings: null,
  view: 'hero', // 'hero' | 'auth' | 'app' | 'game'
  screen: 'home',
  ws: null,
  wsConnected: false,
  wsReconnectTimer: null,
  roomState: null, // { room, game }
  rooms: [],
  friends: { friends: [], incoming: [], outgoing: [] },
  tournaments: [],
  shop: { coins: 0, items: [] },
  notifications: [],
  unreadNotifications: 0,
  quickMatchPending: false,
  selectedAttackCardId: null, // for defender choosing which attack to defend
  selectedDefendCardId: null,
  pendingGameAction: false,
  shopCategory: 'avatar',
  tournamentFilter: 'all',
  preview: null, // { type:'card_back', items:[], index:0, returnScreen:'shop' }
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const I18N = {
  ru: {
    menu:'МЕНЮ', close:'ЗАКРЫТЬ', scroll_down:'Листайте вниз',
    scene_kicker:'Игровая вселенная', scene_title:'Выберите свой<br>следующий ход.', scene_sub:'Башня из карт, магазин и смена языка — рядом. Нажмите на подпись, чтобы перейти.',
    sc_mode_k:'01 / Игра', sc_mode:'Быстрая игра', sc_mode_sub:'Подкидной, переводной, колода',
    sc_table_k:'02 / Стол', sc_table:'Выбор стола', sc_table_sub:'Сукно, атмосфера, стиль',
    sc_poker_k:'03 / Скоро', sc_poker:'Покер', sc_poker_sub:'Отдельный режим, без реальных ставок',
    sc_acc_k:'02 / Магазин', sc_acc:'В магазин', sc_acc_sub:'Рубашки, аватары, детали',
    sc_lang_k:'03 / Язык', sc_lang:'Язык', sc_lang_sub:'English, Русский, Українська, Norsk, Español',
    choose_lang:'Выберите язык', tryon_kicker:'Примерка рубашки', back_to_shop:'Назад в магазин',
    quick_match:'Быстрая игра', create_room:'Создать комнату', join_room:'Войти по коду',
    welcome_eyebrow:'Добро пожаловать', welcome_title:'Готовы к партии,', welcome_sub:'Выберите режим, соберите стол и наслаждайтесь красивой игрой в классического «Дурака».',
    play:'Играть', home:'Главная', friends:'Друзья', tournaments:'Турниры', shop:'Магазин', profile:'Профиль', settings:'Настройки',
    logout:'Выйти из аккаунта', login:'Войти и играть', register:'Создать аккаунт', demo1:'Тест-игрок 1', demo2:'Тест-игрок 2',
    guest:'Гость', guest_sub:'Войдите, чтобы играть и сохранять прогресс',
    menu_kicker:'Durak Online · Ruby Edition', menu_title:'Садитесь<br>за стол.', menu_desc:'Классический «Дурак» на 24, 36 или 52 карты. Войдите, чтобы играть с друзьями и расти в рейтинге.',
    menu_kicker_user:'Меню игрока', menu_title_user:'Стол ждёт.<br>Ход за вами.', menu_desc_user:'Быстрый матч, друзья и турниры — всё под рукой. Выберите раздел или вернитесь к 3D-карте.',
    nav_home:'Стол', nav_friends:'Связь', nav_tournaments:'Сетка', nav_shop:'Стиль', nav_profile:'Прогресс', nav_settings:'Звук',
    hero_card:'3D-карта', deck:'Колода', deck_sub:'Рубиновая колода · 52 карты', rating:'Рейтинг', balance:'Баланс', shop_style:'Магазин стиля',
    tournaments_sub:'Сетка, призы и живые столы', test_access:'Тест-доступ', test_access_sub:'Два демо-аккаунта · test123',
    format:'Формат', format_sub:'Подкидной и переводной', every_evening:'Каждый вечер', prizes:'Сетка и призы',
    login_sub:'Вход по имени и паролю', register_sub:'Займёт меньше минуты', demo_sub:'Вход в один тап · test123', demo2_sub:'Второе окно — играйте сами с собой',
    lang_toast:'Язык',
    rules_line1:'Правила',
    rules_line2:'дурака.',
    rules_body:'Каждому раздают по 6 карт, а нижняя карта колоды становится козырем — он бьёт любую карту другой масти. Атакующий кладёт карту, а защищающийся должен побить каждую старшей картой той же масти или козырем. Подкидывать можно карты того же достоинства, что уже лежат на столе. В переводном дураке защитник может перевести атаку, положив карту того же достоинства. Если отбился — карты уходят в отбой, если нет — забирает всё. Цель проста: избавиться от всех карт первым.',
    tutorial_kicker:'Обучение за 30 секунд',
    tutorial_title:'Правила<br>«Дурака».',
    tutorial_sub:'Коротко и по делу. Прочитайте правила — и сразу потренируйтесь за столом.',
    tr1_t:'Цель игры',
    tr1_p:'Избавьтесь от всех карт. Игрок, у которого карты остались последним, — «дурак».',
    tr2_t:'Раздача и козырь',
    tr2_p:'Каждому раздают по 6 карт. Нижняя карта колоды открывается — её масть становится козырем. Козырь бьёт любую карту другой масти.',
    tr3_t:'Атака',
    tr3_p:'Атакующий кладёт карту на стол. Подкидывать можно карты того же достоинства, которые уже есть на столе.',
    tr4_t:'Защита',
    tr4_p:'Защищающийся должен побить каждую карту: старшей картой той же масти или любым козырем. Козыря бьёт только старший козырь.',
    tr5_t:'Переводной',
    tr5_p:'В переводном дураке защитник может перевести атаку: положить карту того же достоинства и отправить ход следующему игроку.',
    tr6_t:'Конец хода',
    tr6_p:'Если защита отбита — карты уходят в отбой. Если нет — защитник забирает все карты со стола. Затем игроки добирают карты из колоды до 6.',
    training_start:'Тренировка',
    training_note:'Тренировка откроет комнату и вторую вкладку — вы сможете играть сами с собой с двух сторон.'
  },
  en: {
    menu:'MENU', close:'CLOSE', scroll_down:'Scroll down',
    scene_kicker:'Game universe', scene_title:'Choose your<br>next move.', scene_sub:'A card tower, the shop and language — all nearby. Click a label to navigate.',
    sc_mode_k:'01 / Play', sc_mode:'Quick match', sc_mode_sub:'Throw-in, transfer, deck size',
    sc_table_k:'02 / Table', sc_table:'Table style', sc_table_sub:'Felt, atmosphere, style',
    sc_poker_k:'03 / Soon', sc_poker:'Poker', sc_poker_sub:'Separate mode, no real stakes',
    sc_acc_k:'02 / Shop', sc_acc:'Shop', sc_acc_sub:'Card backs, avatars, details',
    sc_lang_k:'03 / Language', sc_lang:'Language', sc_lang_sub:'English, Русский, Українська, Norsk, Español',
    choose_lang:'Choose language', tryon_kicker:'Card back preview', back_to_shop:'Back to shop',
    quick_match:'Quick match', create_room:'Create room', join_room:'Join by code',
    welcome_eyebrow:'Welcome', welcome_title:'Ready for a game,', welcome_sub:'Choose a mode, set the table and enjoy a beautiful game of classic Durak.',
    play:'Play', home:'Home', friends:'Friends', tournaments:'Tournaments', shop:'Shop', profile:'Profile', settings:'Settings',
    logout:'Log out', login:'Sign in & play', register:'Create account', demo1:'Test player 1', demo2:'Test player 2',
    guest:'Guest', guest_sub:'Sign in to play and save your progress',
    menu_kicker:'Durak Online · Ruby Edition', menu_title:'Take a seat<br>at the table.', menu_desc:'Classic Durak with 24, 36 or 52 cards. Sign in to play with friends and climb the rating.',
    menu_kicker_user:'Player menu', menu_title_user:'The table is ready.<br>Your move.', menu_desc_user:'Quick match, friends and tournaments — everything at hand. Pick a section or return to the 3D card.',
    nav_home:'Table', nav_friends:'Social', nav_tournaments:'Bracket', nav_shop:'Style', nav_profile:'Progress', nav_settings:'Sound',
    hero_card:'3D card', deck:'Deck', deck_sub:'Ruby deck · 52 cards', rating:'Rating', balance:'Balance', shop_style:'Style shop',
    tournaments_sub:'Brackets, prizes and live tables', test_access:'Test access', test_access_sub:'Two demo accounts · test123',
    format:'Format', format_sub:'Throw-in and transfer', every_evening:'Every evening', prizes:'Brackets and prizes',
    login_sub:'Sign in with name and password', register_sub:'Takes less than a minute', demo_sub:'One-tap sign in · test123', demo2_sub:'Second window — play with yourself',
    lang_toast:'Language',
    rules_line1:'Rules of',
    rules_line2:'Durak.',
    rules_body:'Each player gets 6 cards, and the bottom card of the deck becomes the trump — it beats any other suit. The attacker plays a card, and the defender must beat each one with a higher card of the same suit or any trump. You can throw in cards of the same rank already on the table. In transfer Durak, the defender can pass the attack by playing a card of the same rank. If the defense holds, cards go to discard; if not, the defender takes them all. The goal is simple: get rid of all your cards first.',
    tutorial_kicker:'Learn in 30 seconds',
    tutorial_title:'Durak<br>rules.',
    tutorial_sub:'Short and clear. Read the rules — then practice at the table right away.',
    tr1_t:'Goal',
    tr1_p:'Get rid of all your cards. The last player left with cards is the “durak” (fool).',
    tr2_t:'Deal and trump',
    tr2_p:'Each player gets 6 cards. The bottom card of the deck is revealed — its suit becomes trump. Trump beats any non-trump suit.',
    tr3_t:'Attack',
    tr3_p:'The attacker places a card on the table. You can throw in cards of the same rank that are already on the table.',
    tr4_t:'Defense',
    tr4_p:'The defender must beat every card: with a higher card of the same suit or any trump. A trump can only be beaten by a higher trump.',
    tr5_t:'Transfer',
    tr5_p:'In transfer Durak, the defender can transfer the attack by playing a card of the same rank and passing the attack to the next player.',
    tr6_t:'End of round',
    tr6_p:'If the defense succeeds, cards go to discard. If not, the defender takes all table cards. Then players draw back up to 6 cards.',
    training_start:'Practice',
    training_note:'Practice will open a room and a second tab — you can play against yourself from both sides.'
  },
  uk: {
    menu:'МЕНЮ', close:'ЗАКРИТИ', scroll_down:'Гортайте вниз',
    scene_kicker:'Ігровий всесвіт', scene_title:'Оберіть свій<br>наступний хід.', scene_sub:'Вежа з карт, магазин і мова — поруч. Натисніть на підпис, щоб перейти.',
    sc_mode_k:'01 / Гра', sc_mode:'Швидка гра', sc_mode_sub:'Підкидний, перекладний, колода',
    sc_table_k:'02 / Стіл', sc_table:'Вибір столу', sc_table_sub:'Сукно, атмосфера, стиль',
    sc_poker_k:'03 / Скоро', sc_poker:'Покер', sc_poker_sub:'Окремий режим, без реальних ставок',
    sc_acc_k:'02 / Магазин', sc_acc:'До магазину', sc_acc_sub:'Сорочки, аватари, деталі',
    sc_lang_k:'03 / Мова', sc_lang:'Мова', sc_lang_sub:'English, Русский, Українська, Norsk, Español',
    choose_lang:'Оберіть мову', tryon_kicker:'Примірка сорочки', back_to_shop:'Назад до магазину',
    quick_match:'Швидка гра', create_room:'Створити кімнату', join_room:'Увійти за кодом',
    welcome_eyebrow:'Ласкаво просимо', welcome_title:'Готові до партії,', welcome_sub:'Оберіть режим, зберіть стіл і насолоджуйтесь красивою грою в класичного «Дурня».',
    play:'Грати', home:'Головна', friends:'Друзі', tournaments:'Турніри', shop:'Магазин', profile:'Профіль', settings:'Налаштування',
    logout:'Вийти з акаунта', login:'Увійти і грати', register:'Створити акаунт', demo1:'Тест-гравець 1', demo2:'Тест-гравець 2',
    guest:'Гість', guest_sub:'Увійдіть, щоб грати та зберігати прогрес',
    menu_kicker:'Durak Online · Ruby Edition', menu_title:'Сідайте<br>за стіл.', menu_desc:'Класичний «Дурень» на 24, 36 або 52 карти. Увійдіть, щоб грати з друзями та зростати в рейтингу.',
    menu_kicker_user:'Меню гравця', menu_title_user:'Стіл чекає.<br>Ваш хід.', menu_desc_user:'Швидкий матч, друзі та турніри — все під рукою. Оберіть розділ або поверніться до 3D-карти.',
    nav_home:'Стіл', nav_friends:'Звʼязок', nav_tournaments:'Сітка', nav_shop:'Стиль', nav_profile:'Прогрес', nav_settings:'Звук',
    hero_card:'3D-карта', deck:'Колода', deck_sub:'Рубінова колода · 52 карти', rating:'Рейтинг', balance:'Баланс', shop_style:'Магазин стилю',
    tournaments_sub:'Сітка, призи та живі столи', test_access:'Тест-доступ', test_access_sub:'Два демо-акаунти · test123',
    format:'Формат', format_sub:'Підкидний і перекладний', every_evening:'Щовечора', prizes:'Сітка та призи',
    login_sub:'Вхід за імʼям та паролем', register_sub:'Займе менше хвилини', demo_sub:'Вхід в один дотик · test123', demo2_sub:'Друге вікно — грайте самі з собою',
    lang_toast:'Мова',
    rules_line1:'Правила',
    rules_line2:'дурня.',
    rules_body:'Кожному роздають по 6 карт, а нижня карта колоди стає козирем — він бʼє будь-яку карту іншої масті. Атакуючий кладе карту, а захисник має побити кожну старшою картою тієї ж масті або козирем. Підкидати можна карти того самого достоїнства, що вже лежать на столі. У перекладному дурні захисник може перевести атаку, поклавши карту того самого достоїнства. Якщо відбився — карти йдуть у відбій, якщо ні — забирає все. Мета проста: позбутися всіх карт першим.',
    tutorial_kicker:'Навчання за 30 секунд',
    tutorial_title:'Правила<br>«Дурня».',
    tutorial_sub:'Коротко і по суті. Прочитайте правила — і одразу потренуйтеся за столом.',
    tr1_t:'Мета гри',
    tr1_p:'Позбудьтеся всіх карт. Гравець, у якого карти залишилися останнім, — «дурень».',
    tr2_t:'Роздача і козир',
    tr2_p:'Кожному роздають по 6 карт. Нижня карта колоди відкривається — її масть стає козирем. Козир бʼє будь-яку карту іншої масті.',
    tr3_t:'Атака',
    tr3_p:'Атакуючий кладе карту на стіл. Підкидати можна карти того самого достоїнства, які вже є на столі.',
    tr4_t:'Захист',
    tr4_p:'Захисник має побити кожну карту: старшою картою тієї ж масті або будь-яким козирем. Козир бʼє лише старший козир.',
    tr5_t:'Перекладний',
    tr5_p:'У перекладному дурні захисник може перевести атаку: покласти карту того самого достоїнства і передати хід наступному гравцю.',
    tr6_t:'Кінець ходу',
    tr6_p:'Якщо захист відбитий — карти йдуть у відбій. Якщо ні — захисник забирає всі карти зі столу. Потім гравці добирають карти до 6.',
    training_start:'Тренування',
    training_note:'Тренування відкриє кімнату і другу вкладку — ви зможете грати самі з собою з двох сторін.'
  },
  no: {
    menu:'MENY', close:'LUKK', scroll_down:'Rull ned',
    scene_kicker:'Spillunivers', scene_title:'Velg ditt<br>neste trekk.', scene_sub:'Et korthus, butikken og språk — like ved. Klikk på en etikett for å gå videre.',
    sc_mode_k:'01 / Spill', sc_mode:'Hurtigspill', sc_mode_sub:'Kast, overføring, kortstokk',
    sc_table_k:'02 / Bord', sc_table:'Bordstil', sc_table_sub:'Filt, atmosfære, stil',
    sc_poker_k:'03 / Snart', sc_poker:'Poker', sc_poker_sub:'Egen modus, uten ekte innsatser',
    sc_acc_k:'02 / Butikk', sc_acc:'Butikk', sc_acc_sub:'Kortbakker, avatarer, detaljer',
    sc_lang_k:'03 / Språk', sc_lang:'Språk', sc_lang_sub:'English, Русский, Українська, Norsk, Español',
    choose_lang:'Velg språk', tryon_kicker:'Forhåndsvis kortbakside', back_to_shop:'Tilbake til butikk',
    quick_match:'Hurtigspill', create_room:'Opprett rom', join_room:'Bli med med kode',
    welcome_eyebrow:'Velkommen', welcome_title:'Klar for en runde,', welcome_sub:'Velg modus, sett opp bordet og nyt et vakkert parti klassisk Durak.',
    play:'Spill', home:'Hjem', friends:'Venner', tournaments:'Turneringer', shop:'Butikk', profile:'Profil', settings:'Innstillinger',
    logout:'Logg ut', login:'Logg inn og spill', register:'Opprett konto', demo1:'Testspiller 1', demo2:'Testspiller 2',
    guest:'Gjest', guest_sub:'Logg inn for å spille og lagre fremgang',
    menu_kicker:'Durak Online · Ruby Edition', menu_title:'Ta plass<br>ved bordet.', menu_desc:'Klassisk Durak med 24, 36 eller 52 kort. Logg inn for å spille med venner og klatre i rating.',
    menu_kicker_user:'Spillermeny', menu_title_user:'Bordet venter.<br>Ditt trekk.', menu_desc_user:'Hurtigspill, venner og turneringer — alt lett tilgjengelig. Velg en seksjon eller gå tilbake til 3D-kortet.',
    nav_home:'Bord', nav_friends:'Sosialt', nav_tournaments:'Tabell', nav_shop:'Stil', nav_profile:'Fremgang', nav_settings:'Lyd',
    hero_card:'3D-kort', deck:'Kortstokk', deck_sub:'Rubin-kortstokk · 52 kort', rating:'Rating', balance:'Saldo', shop_style:'Stilbutikk',
    tournaments_sub:'Tabeller, premier og live-bord', test_access:'Testtilgang', test_access_sub:'To demokontoer · test123',
    format:'Format', format_sub:'Kast og overføring', every_evening:'Hver kveld', prizes:'Tabeller og premier',
    login_sub:'Logg inn med navn og passord', register_sub:'Tar mindre enn ett minutt', demo_sub:'Ett-trykks innlogging · test123', demo2_sub:'Andre vindu — spill mot deg selv',
    lang_toast:'Språk',
    rules_line1:'Reglene i',
    rules_line2:'Durak.',
    rules_body:'Hver spiller får 6 kort, og det nederste kortet i stokken blir trumf — den slår enhver annen sort. Angriperen legger et kort, og forsvareren må slå hvert kort med et høyere kort i samme sort eller en trumf. Du kan kaste inn kort med samme verdi som allerede ligger på bordet. I overførings-Durak kan forsvareren sende angrepet videre ved å spille et kort med samme verdi. Hvis forsvaret lykkes, går kortene ut; hvis ikke, tar forsvareren alt. Målet er enkelt: bli kvitt alle kortene først.',
    tutorial_kicker:'Lær på 30 sekunder',
    tutorial_title:'Reglene i<br>Durak.',
    tutorial_sub:'Kort og tydelig. Les reglene — og øv ved bordet med en gang.',
    tr1_t:'Mål',
    tr1_p:'Bli kvitt alle kortene dine. Den siste spilleren med kort igjen er “durak” (taperen).',
    tr2_t:'Utdeling og trumf',
    tr2_p:'Hver spiller får 6 kort. Det nederste kortet i stokken snus — den sorten blir trumf. Trumf slår alle andre sorter.',
    tr3_t:'Angrep',
    tr3_p:'Angriperen legger et kort på bordet. Du kan kaste inn kort med samme verdi som allerede ligger på bordet.',
    tr4_t:'Forsvar',
    tr4_p:'Forsvareren må slå hvert kort: med et høyere kort i samme sort eller en trumf. Trumf kan bare slås av høyere trumf.',
    tr5_t:'Overføring',
    tr5_p:'I overførings-Durak kan forsvareren overføre angrepet ved å spille et kort med samme verdi og sende angrepet videre.',
    tr6_t:'Slutt på runden',
    tr6_p:'Hvis forsvaret lykkes, går kortene ut. Hvis ikke, tar forsvareren alle kortene på bordet. Deretter trekker spillerne opp til 6 kort.',
    training_start:'Trening',
    training_note:'Trening åpner et rom og en ny fane — du kan spille mot deg selv fra begge sider.'
  },
  es: {
    menu:'MENÚ', close:'CERRAR', scroll_down:'Desplázate hacia abajo',
    scene_kicker:'Universo de juego', scene_title:'Elige tu<br>siguiente jugada.', scene_sub:'Una torre de cartas, la tienda y el idioma — todo cerca. Pulsa una etiqueta para ir.',
    sc_mode_k:'01 / Jugar', sc_mode:'Partida rápida', sc_mode_sub:'Lanzamiento, traslado, baraja',
    sc_table_k:'02 / Mesa', sc_table:'Estilo de mesa', sc_table_sub:'Paño, ambiente, estilo',
    sc_poker_k:'03 / Pronto', sc_poker:'Póker', sc_poker_sub:'Modo separado, sin apuestas reales',
    sc_acc_k:'02 / Tienda', sc_acc:'Tienda', sc_acc_sub:'Reversos, avatares, detalles',
    sc_lang_k:'03 / Idioma', sc_lang:'Idioma', sc_lang_sub:'English, Русский, Українська, Norsk, Español',
    choose_lang:'Elige idioma', tryon_kicker:'Vista previa del reverso', back_to_shop:'Volver a la tienda',
    quick_match:'Partida rápida', create_room:'Crear sala', join_room:'Entrar con código',
    welcome_eyebrow:'Bienvenido', welcome_title:'¿Listo para jugar,', welcome_sub:'Elige un modo, prepara la mesa y disfruta de una hermosa partida de Durak clásico.',
    play:'Jugar', home:'Inicio', friends:'Amigos', tournaments:'Torneos', shop:'Tienda', profile:'Perfil', settings:'Ajustes',
    logout:'Cerrar sesión', login:'Entrar y jugar', register:'Crear cuenta', demo1:'Jugador de prueba 1', demo2:'Jugador de prueba 2',
    guest:'Invitado', guest_sub:'Inicia sesión para jugar y guardar tu progreso',
    menu_kicker:'Durak Online · Ruby Edition', menu_title:'Toma asiento<br>en la mesa.', menu_desc:'Durak clásico con 24, 36 o 52 cartas. Inicia sesión para jugar con amigos y subir de ranking.',
    menu_kicker_user:'Menú del jugador', menu_title_user:'La mesa espera.<br>Tu turno.', menu_desc_user:'Partida rápida, amigos y torneos — todo a mano. Elige una sección o vuelve a la carta 3D.',
    nav_home:'Mesa', nav_friends:'Social', nav_tournaments:'Cuadro', nav_shop:'Estilo', nav_profile:'Progreso', nav_settings:'Sonido',
    hero_card:'Carta 3D', deck:'Baraja', deck_sub:'Baraja rubí · 52 cartas', rating:'Clasificación', balance:'Saldo', shop_style:'Tienda de estilo',
    tournaments_sub:'Cuadros, premios y mesas en vivo', test_access:'Acceso de prueba', test_access_sub:'Dos cuentas demo · test123',
    format:'Formato', format_sub:'Lanzamiento y traslado', every_evening:'Cada noche', prizes:'Cuadros y premios',
    login_sub:'Entra con nombre y contraseña', register_sub:'Toma menos de un minuto', demo_sub:'Entrada con un toque · test123', demo2_sub:'Segunda ventana — juega contigo mismo',
    lang_toast:'Idioma',
    rules_line1:'Reglas de',
    rules_line2:'Durak.',
    rules_body:'Cada jugador recibe 6 cartas y la carta inferior del mazo se convierte en triunfo: vence a cualquier otro palo. El atacante juega una carta y el defensor debe batir cada una con una carta más alta del mismo palo o un triunfo. Se pueden añadir cartas del mismo valor que ya estén en la mesa. En Durak de traslado, el defensor puede pasar el ataque jugando una carta del mismo valor. Si la defensa tiene éxito, las cartas se descartan; si no, el defensor se las lleva todas. El objetivo es simple: deshacerte de todas tus cartas primero.',
    tutorial_kicker:'Aprende en 30 segundos',
    tutorial_title:'Reglas de<br>Durak.',
    tutorial_sub:'Corto y claro. Lee las reglas y practica en la mesa de inmediato.',
    tr1_t:'Objetivo',
    tr1_p:'Deshazte de todas tus cartas. El último jugador con cartas es el “durak”.',
    tr2_t:'Reparto y triunfo',
    tr2_p:'Cada jugador recibe 6 cartas. Se revela la carta inferior del mazo: su palo se convierte en triunfo. El triunfo vence a cualquier otro palo.',
    tr3_t:'Ataque',
    tr3_p:'El atacante pone una carta en la mesa. Se pueden añadir cartas del mismo valor que ya estén en la mesa.',
    tr4_t:'Defensa',
    tr4_p:'El defensor debe vencer cada carta: con una carta más alta del mismo palo o con un triunfo. Un triunfo solo lo vence otro triunfo mayor.',
    tr5_t:'Traslado',
    tr5_p:'En Durak de traslado, el defensor puede trasladar el ataque jugando una carta del mismo valor y pasando el ataque al siguiente jugador.',
    tr6_t:'Fin de la ronda',
    tr6_p:'Si la defensa tiene éxito, las cartas se descartan. Si no, el defensor toma todas las cartas de la mesa. Luego los jugadores roban hasta tener 6.',
    training_start:'Práctica',
    training_note:'La práctica abrirá una sala y una segunda pestaña: podrás jugar contra ti mismo desde ambos lados.'
  }
};
function getLang() {
  return localStorage.getItem('durak_lang') || state.settings?.language || 'ru';
}
function t(key) {
  const lang = getLang();
  return (I18N[lang] && I18N[lang][key]) || (I18N.ru && I18N.ru[key]) || key;
}
function applyLang(lang) {
  if (lang) localStorage.setItem('durak_lang', lang);
  const L = getLang();
  document.documentElement.lang = L;
  window.dispatchEvent(new CustomEvent('durak:lang', { detail: { lang: L } }));
  document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.dataset.i18n; if (I18N[L] && I18N[L][k]) el.textContent = I18N[L][k]; });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { const k = el.dataset.i18nHtml; if (I18N[L] && I18N[L][k]) el.innerHTML = I18N[L][k]; });
  renderLiquidMenu();
  if (typeof renderMenu === 'function') try { renderMenu(); } catch {}
  if (typeof renderTopbar === 'function') try { renderTopbar(); } catch {}
  // update topbar / nav labels where static
  const navMap = { home:'home', friends:'friends', tournaments:'tournaments', shop:'shop', profile:'profile', settings:'settings' };
  $$('.nav-item[data-screen]').forEach((btn) => { const key = navMap[btn.dataset.screen]; if (key) { const span = btn.querySelector('span'); if (span && I18N[L][key]) span.textContent = I18N[L][key]; } });
  const setText = (sel, val) => { const el = document.querySelector(sel); if (el && val) el.textContent = val; };
  setText('#nav-logout span', t('logout'));
  // scene widget subtitle stays bilingual? keep as chosen
  const choose = document.querySelector('.scene-lang-widget-sub');
  if (choose) choose.textContent = t('choose_lang');
  // update quick-match / join/create modal titles/buttons? minimal
  const titleMap = {
    '#quick-match-modal .modal-title': 'quick_match',
    '#create-room-modal .modal-title': 'create_room',
    '#join-room-modal .modal-title': 'join_room',
  };
  Object.entries(titleMap).forEach(([sel, key]) => setText(sel, t(key)));
}


// =====================
// API
// =====================
const APP_CFG = window.APP_CONFIG || {};
function apiBase() { return (APP_CFG.API_BASE || '').replace(/\/$/, ''); }
function wsBase() { return (APP_CFG.WS_BASE || '').replace(/\/$/, ''); }
function getSessionToken() { return sessionStorage.getItem('durak_token') || localStorage.getItem('durak_token') || ''; }
function setSessionToken(token) {
  if (token) sessionStorage.setItem('durak_token', token);
  else sessionStorage.removeItem('durak_token');
}
async function api(path, options = {}) {
  const token = getSessionToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const url = (path.startsWith('/') && apiBase()) ? apiBase() + path : path;
  const res = await fetch(url, {
    headers,
    credentials: 'same-origin',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Ошибка запроса');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const get = (path) => api(path, { method: 'GET' });
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

// =====================
// Utilities
// =====================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Sound (WebAudio) — see ./sfx.js
function playSound(type = 'play') { sfxPlay(type); }
function syncSoundButton() {
  const btn = document.getElementById('btn-game-sound');
  if (!btn) return;
  const off = isMuted() || (state.settings?.soundVolume ?? 70) <= 0;
  btn.classList.toggle('is-off', off);
  btn.title = off ? 'Включить звук' : 'Выключить звук';
  btn.setAttribute('aria-pressed', off ? 'true' : 'false');
}

function toast(message, type = '') {
  const root = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`.trim();
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function showFeedback(el, message, type = 'error') {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback visible ${type}`;
}

function clearFeedback(el) {
  if (!el) return;
  el.textContent = '';
  el.className = 'form-feedback';
}

function showFormError(el, message) {
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('visible', !!message);
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function fmtDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function modeLabel(mode) {
  return mode === 'perevodnoy' ? 'Переводной' : 'Подкидной';
}
function modeLabelShort(mode) {
  return mode === 'perevodnoy' ? 'Переводной' : 'Подкидной';
}
function suitSymbol(suit) {
  return ({ hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' })[suit] || '?';
}
function suitColorClass(suit) {
  return (suit === 'hearts' || suit === 'diamonds') ? 'card-red' : 'card-black';
}
function suitColorClassText(suit) {
  return (suit === 'hearts' || suit === 'diamonds') ? 'suit-red' : 'suit-black';
}
function rankLabel(rank) {
  const map = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  return map[rank] || String(rank);
}
function cardLabel(card) {
  if (!card) return '';
  return `${rankLabel(card.rank)}${suitSymbol(card.suit)}`;
}

function faceArtForCard(card) {
  if (!card) return '';
  const rank = card.rank;
  if (rank < 11 || rank > 13) return '';
  // Source grid: rows = suits (clubs, hearts, spades, diamonds), cols = ranks (J, Q, K).
  const suitRow = { clubs: 0, hearts: 1, spades: 2, diamonds: 3 };
  const row = suitRow[card.suit] ?? 0;
  return `./img/cards/court_${row * 3 + (rank - 11)}.jpg`;
}

function avatarInitial(name) {
  return (String(name || '?').trim()[0] || '?').toUpperCase();
}

function avatarNodeHTML(user, extraClass = '') {
  const frame = user.avatarFrame || user.avatar_frame || 'default';
  const frameClass = frame === 'frame_caramel' ? 'frame-caramel'
    : frame === 'frame_turquoise' ? 'frame-turquoise'
    : frame === 'frame_gold' ? 'frame-gold'
    : (frame === 'frame_none' || frame === 'default' ? '' : '');
  const cls = `avatar-circle ${extraClass} ${frameClass}`.trim();
  const avatar = user.avatar || '';
  if (avatar.startsWith('/uploads/')) {
    return `<div class="${cls}"><img src="${escapeHtml(avatar)}" alt=""></div>`;
  }
  if (avatar.startsWith('item:')) {
    const key = avatar.slice(5);
    const icon = avatarIcon(key);
    return `<div class="${cls}" title="${escapeHtml(user.username || '')}">${icon}</div>`;
  }
  return `<div class="${cls}">${escapeHtml(avatarInitial(user.username || user.name))}</div>`;
}

function avatarIcon(key) {
  const map = { fox: '🦊', cat: '🐱', bunny: '🐰', owl: '🦉', crown: '👑' };
  return map[key] || '🙂';
}

function isOnline(userId) {
  // approximation from friends list
  const f = state.friends.friends.find(x => x.id === userId);
  return !!(f && f.online);
}

// =====================
// WebSocket
// =====================
function wsSend(type, payload = {}) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify({ type, ...payload }));
    return true;
  }
  return false;
}

function connectWs() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = getSessionToken();
  const wsUrl = wsBase()
    ? `${wsBase()}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`
    : `${proto}//${location.host}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.addEventListener('open', () => {
    state.wsConnected = true;
    // sync if in room
    wsSend('sync');
  });

  ws.addEventListener('close', () => {
    state.wsConnected = false;
    if (state.user) {
      clearTimeout(state.wsReconnectTimer);
      state.wsReconnectTimer = setTimeout(connectWs, 1500);
    }
  });

  ws.addEventListener('error', () => {
    // close will handle reconnect
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handleWsMessage(msg);
  });
}

function disconnectWs() {
  clearTimeout(state.wsReconnectTimer);
  if (state.ws) {
    try { state.ws.close(); } catch {}
    state.ws = null;
  }
  state.wsConnected = false;
}

function handleWsMessage(msg) {
  switch (msg.type) {
    case 'hello':
      // ignore
      break;
    case 'room_state':
      handleRoomState(msg.state);
      break;
    case 'room_created':
      // handled by room_state too, but just in case
      break;
    case 'room_left':
      state.roomState = null;
      hideRoomModal();
      showGameScreen(false);
      renderAll();
      break;
    case 'error':
      toast(msg.message || 'Ошибка', 'error');
      break;
    case 'action_error':
      toast(msg.message || 'Недопустимый ход', 'error');
      state.pendingGameAction = false;
      break;
    case 'quick_match_queued':
      state.quickMatchPending = true;
      updateQuickMatchUI();
      break;
    case 'quick_match_cancelled':
      state.quickMatchPending = false;
      updateQuickMatchUI();
      break;
    case 'notification':
      // lightweight push
      toast(msg.notification?.title || 'Уведомление');
      loadNotificationsBadge();
      break;
    case 'presence':
      // update friend online status
      if (state.friends && state.friends.friends) {
        const f = state.friends.friends.find(x => x.id === msg.userId);
        if (f) { f.online = !!msg.online; renderFriends(); renderHomeFriends(); }
      }
      break;
    case 'invite_sent':
      toast('Приглашение отправлено', 'success');
      break;
    case 'pong':
      break;
    default:
      // ignore
      break;
  }
}

// =====================
// Room / Game state handling
// =====================
let lastFinishedMatchId = null;

function handleRoomState(roomState) {
  trackGameLog(roomState);
  // roomState can be null
  state.roomState = roomState;
  state.pendingGameAction = false;

  if (!roomState || !roomState.room) {
    hideRoomModal();
    // if we were in game screen but no room, go back
    if ($('#game-screen').style.display !== 'none') {
      showGameScreen(false);
      setScreen('home');
    }
    return;
  }

  const { room, game } = roomState;

  if (room.status === 'lobby') {
    showGameScreen(false);
    showRoomModal(room);
    renderRoomModal(room);
    return;
  }

  // playing or finished
  hideRoomModal();
  showGameScreen(true);
  renderGame(roomState);

  if (game && game.phase === 'finished') {
    const key = `${room.id}:${(game.winnerIds||[]).join(',')}:${game.loserId||''}`;
    if (lastFinishedMatchId !== key) {
      lastFinishedMatchId = key;
      showResultModal(roomState);
      // refresh profile/stats after a short delay
      setTimeout(() => { refreshMe(); loadHome(); loadProfile(); }, 600);
    }
  } else {
    lastFinishedMatchId = null;
  }
}

function showGameScreen(show) {
  const gameEl = $('#game-screen');
  const heroEl = $('#hero-screen');
  const authEl = $('#auth-screen');
  const mainEl = $('#main-app');
  const body = document.body;
  if (show) {
    gameEl.style.display = 'flex';
    mainEl.style.display = 'none';
    if (heroEl) heroEl.classList.remove('is-active');
    if (authEl) authEl.classList.remove('is-open');
    body.classList.remove('auth-open');
    body.classList.add('pill-hidden');
    body.classList.add('game-open');
    window.DurakHero?.closeMenu();
    syncSoundButton();
    return;
  }
  gameEl.style.display = 'none';
  body.classList.remove('game-open');
  if (state.view === 'game') state.view = state.user ? 'app' : 'hero';
  if (body.classList.contains('auth-open')) {
    // Auth sheet is still open on top of the hero — leave the chrome alone.
    return;
  }
  body.classList.remove('pill-hidden');
  if (state.view === 'hero') {
    if (heroEl) heroEl.classList.add('is-active');
    mainEl.style.display = 'none';
  } else if (state.view === 'auth') {
    if (heroEl) heroEl.classList.add('is-active');
    mainEl.style.display = 'none';
  } else if (state.user) {
    mainEl.style.display = 'flex';
  } else {
    mainEl.style.display = 'none';
  }
}

// =====================
// Navigation / layout
// =====================
function screenTitles() {
  const L = getLang();
  const map = {
    ru: {home:['Главная','Добро пожаловать за стол'],friends:['Друзья','Играйте вместе с близкими по духу'],tournaments:['Турниры','Соревнуйтесь и поднимайтесь выше'],shop:['Магазин','Стиль без преимущества в игре'],profile:['Профиль','Ваш прогресс и достижения'],settings:['Настройки','Настройте комфортную игру']},
    en: {home:['Home','Welcome to the table'],friends:['Friends','Play with people you like'],tournaments:['Tournaments','Compete and climb higher'],shop:['Shop','Style with no gameplay advantage'],profile:['Profile','Your progress and achievements'],settings:['Settings','Set up a comfortable game']},
    uk: {home:['Головна','Ласкаво просимо до столу'],friends:['Друзі','Грайте разом із близькими по духу'],tournaments:['Турніри','Змагайтеся та підіймайтеся вище'],shop:['Магазин','Стиль без переваги в грі'],profile:['Профіль','Ваш прогрес і досягнення'],settings:['Налаштування','Налаштуйте комфортну гру']},
    no: {home:['Hjem','Velkommen til bordet'],friends:['Venner','Spill med folk du liker'],tournaments:['Turneringer','Konkurrer og klatre høyere'],shop:['Butikk','Stil uten spillfordel'],profile:['Profil','Fremgang og prestasjoner'],settings:['Innstillinger','Sett opp et komfortabelt spill']},
    es: {home:['Inicio','Bienvenido a la mesa'],friends:['Amigos','Juega con gente afín'],tournaments:['Torneos','Compite y sube más alto'],shop:['Tienda','Estilo sin ventaja en el juego'],profile:['Perfil','Tu progreso y logros'],settings:['Ajustes','Configura una partida cómoda']},
  };
  return map[L] || map.ru;
}
const SCREEN_TITLES = screenTitles();

function setScreen(name) {
  state.screen = name;
  $$('.nav-item[data-screen]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.screen === name);
  });
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
  const titles = screenTitles();
  const [title, sub] = titles[name] || ['Durak Online', ''];
  $('#topbar-title').textContent = title;
  $('#topbar-subtitle').textContent = sub;
  closeSidebarMobile();

  // lazy load
  if (name === 'home') loadHome();
  if (name === 'friends') loadFriends();
  if (name === 'tournaments') loadTournaments();
  if (name === 'shop') loadShop();
  if (name === 'profile') loadProfile();
  if (name === 'settings') loadSettings();
}

function openSidebarMobile() {
  $('.sidebar').classList.add('open');
  let overlay = $('.sidebar-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay visible';
    overlay.addEventListener('click', closeSidebarMobile);
    document.body.appendChild(overlay);
  }
  overlay.classList.add('visible');
}
function closeSidebarMobile() {
  $('.sidebar').classList.remove('open');
  const overlay = $('.sidebar-overlay');
  if (overlay) overlay.classList.remove('visible');
}

// =====================
// Render: User / shell
// =====================
function renderUser() {
  const u = state.user;
  if (!u) return;
  $('#sidebar-username').textContent = u.username;
  $('#sidebar-rating').textContent = `Рейтинг: ${u.stats?.rating ?? 1000}`;
  $('#topbar-coins').textContent = u.coins ?? 0;

  const avatarHtml = avatarNodeHTML(u, 'small');
  $('#sidebar-avatar').outerHTML = avatarHtml.replace('class="avatar-circle', 'id="sidebar-avatar" class="avatar-circle');
  $('#topbar-avatar').outerHTML = avatarHtml.replace('class="avatar-circle', 'id="topbar-avatar" class="avatar-circle topbar-avatar');

  // notif dot
  $('#notif-dot').style.display = state.unreadNotifications > 0 ? 'block' : 'none';
  const fb = $('#friends-badge');
  const pending = (state.friends.incoming || []).length;
  fb.style.display = pending > 0 ? 'inline-flex' : 'none';
  fb.textContent = String(pending);
}

function renderAll() {
  renderUser();
  renderHome();
  renderFriends();
  renderTournaments();
  renderShop();
  renderProfile();
  renderSettings();
}

// =====================
// Home
// =====================
async function loadHome() {
  try {
    const data = await get('/api/home');
    if (data.profile) {
      // update local user stats/coins
      state.user = { ...state.user, ...data.profile };
      state.unreadNotifications = data.unreadNotifications || 0;
    }
    state.homeData = data;
    // also load rooms
    loadRooms().catch(() => {});
    renderUser();
    renderHome();
  } catch (e) {
    // ignore if not authed
  }
}

async function loadRooms() {
  try {
    const data = await get('/api/rooms');
    state.rooms = data.rooms || [];
    renderRooms();
  } catch (e) {
    $('#rooms-list').innerHTML = `<div class="empty-state small">Не удалось загрузить комнаты.</div>`;
  }
}

function renderHome() {
  const u = state.user;
  if (!u) return;
  $('#home-username').textContent = u.username;
  $('#home-rating').textContent = u.stats?.rating ?? 1000;
  $('#home-level').textContent = u.stats?.level ?? 1;
  $('#home-xp').textContent = `${u.stats?.xp ?? 0} XP`;
  $('#home-wins').textContent = u.stats?.wins ?? 0;
  $('#home-winrate').textContent = `${u.stats?.winRate ?? 0}% побед`;
  $('#home-coins').textContent = u.coins ?? 0;
  $('#home-rank').textContent = ratingTitle(u.stats?.rating ?? 1000);

  // recent matches
  const matches = state.homeData?.recentMatches || [];
  const matchesEl = $('#home-recent-matches');
  if (!matches.length) {
    matchesEl.innerHTML = `<div class="empty-state small">Пока нет сыгранных матчей. Сыграйте первую!</div>`;
  } else {
    matchesEl.innerHTML = matches.map(m => matchItemHTML(m)).join('');
  }

  // tournaments
  const tours = state.homeData?.featuredTournaments || [];
  const toursEl = $('#home-tournaments');
  if (!tours.length) {
    toursEl.innerHTML = `<div class="empty-state small">Скоро появятся новые турниры.</div>`;
  } else {
    toursEl.innerHTML = tours.map(t => `
      <div class="mini-tournament">
        <div class="mini-tournament-name">${escapeHtml(t.name)}</div>
        <div class="mini-tournament-meta">
          <span>${escapeHtml(modeLabel(t.mode))}</span>
          <span>${t.deck_size} карт</span>
          <span>${escapeHtml(fmtDate(t.start_at))}</span>
        </div>
      </div>
    `).join('');
  }

  renderHomeFriends();
  renderRooms();
}

function renderHomeFriends() {
  const friends = (state.homeData?.friends || state.friends.friends || []).slice(0, 5);
  const el = $('#home-friends');
  if (!friends.length) {
    el.innerHTML = `<div class="empty-state small">Добавьте друзей, чтобы играть вместе.</div>`;
    return;
  }
  el.innerHTML = friends.map(f => `
    <div class="mini-friend">
      ${avatarNodeHTML(f, 'small')}
      <div style="min-width:0;flex:1">
        <div class="mini-friend-name">${escapeHtml(f.username)}</div>
        <div class="mini-friend-sub"><span class="online-dot ${f.online ? 'on' : ''}" style="vertical-align:middle;margin-right:6px"></span>${f.online ? 'В сети' : 'Не в сети'} · ${f.rating ?? 1000}</div>
      </div>
    </div>
  `).join('');
}

function renderRooms() {
  const el = $('#rooms-list');
  const rooms = state.rooms || [];
  if (!rooms.length) {
    el.innerHTML = `<div class="empty-state small">Пока нет открытых комнат. Создайте свою!</div>`;
    return;
  }
  el.innerHTML = rooms.map(r => `
    <div class="room-item">
      <div class="room-item-main">
        <div class="room-item-icon">${escapeHtml((r.settings.mode === 'perevodnoy' ? 'П' : 'Д'))}</div>
        <div style="min-width:0">
          <div class="room-item-title">Комната ${escapeHtml(r.code)}</div>
          <div class="room-item-meta">
            <span>${escapeHtml(modeLabel(r.settings.mode))}</span>
            <span>${r.settings.deckSize} карт</span>
            <span>Хост: ${escapeHtml((r.players.find(p => p.id === r.hostId) || {}).name || '—')}</span>
          </div>
        </div>
      </div>
      <div class="room-item-right">
        <span class="room-occupancy">${r.players.length}/${r.settings.maxPlayers}</span>
        <button class="btn btn-secondary btn-sm" data-join-room="${escapeHtml(r.code)}">Войти</button>
      </div>
    </div>
  `).join('');
}

function matchItemHTML(m) {
  const result = m.result === 'win' ? 'win' : (m.result === 'loss' ? 'loss' : 'draw');
  const resultLabel = result === 'win' ? 'Победа' : (result === 'loss' ? 'Поражение' : 'Ничья');
  const delta = Number(m.rating_delta || 0);
  const deltaClass = delta > 0 ? 'positive' : (delta < 0 ? 'negative' : 'neutral');
  const deltaText = delta > 0 ? `+${delta}` : String(delta);
  return `
    <div class="match-item">
      <div class="match-item-left">
        <span class="match-result-badge ${result}">${resultLabel}</span>
        <div>
          <div class="match-item-title">${escapeHtml(modeLabel(m.mode))}, ${m.deck_size} карт</div>
          <div class="match-item-meta">${escapeHtml(fmtDate(m.started_at))}</div>
        </div>
      </div>
      <div class="match-delta ${deltaClass}">${deltaText}</div>
    </div>
  `;
}

function ratingTitle(rating) {
  if (rating >= 1800) return 'Легенда стола';
  if (rating >= 1500) return 'Мастер';
  if (rating >= 1300) return 'Уверенный игрок';
  if (rating >= 1100) return 'Любитель';
  return 'Новичок';
}

// =====================
// Friends
// =====================
async function loadFriends() {
  try {
    const data = await get('/api/friends');
    state.friends = data;
    renderFriends();
    renderUser();
  } catch (e) {
    // ignore
  }
}

function renderFriends() {
  const list = $('#friends-list');
  const inEl = $('#friend-requests-in');
  const outEl = $('#friend-requests-out');
  if (!list) return;

  const friends = state.friends.friends || [];
  if (!friends.length) {
    list.innerHTML = `<div class="empty-state small">У вас пока нет друзей. Добавьте кого-нибудь по имени или ID.</div>`;
  } else {
    list.innerHTML = friends.map(f => `
      <div class="friend-item">
        <div class="friend-main">
          ${avatarNodeHTML(f, 'small')}
          <div style="min-width:0">
            <div class="friend-name">${escapeHtml(f.username)}</div>
            <div class="friend-meta">
              <span><span class="online-dot ${f.online ? 'on' : ''}" style="vertical-align:middle;margin-right:6px"></span>${f.online ? 'В сети' : 'Не в сети'}</span>
              <span>ID: ${escapeHtml(f.player_id)}</span>
              <span>Рейтинг ${f.rating ?? 1000}</span>
            </div>
          </div>
        </div>
        <div class="friend-actions">
          <button class="btn btn-secondary btn-sm" data-invite-friend="${f.id}">Пригласить</button>
          <button class="btn btn-ghost btn-sm" data-remove-friend="${f.id}">Удалить</button>
        </div>
      </div>
    `).join('');
  }

  const incoming = state.friends.incoming || [];
  inEl.innerHTML = incoming.length ? incoming.map(r => `
    <div class="request-item">
      <div class="friend-main">
        ${avatarNodeHTML({ username: r.username, avatar: r.avatar, avatar_frame: r.avatar_frame }, 'small')}
        <div>
          <div class="request-name">${escapeHtml(r.username)}</div>
          <div class="request-meta">ID: ${escapeHtml(r.player_id)} · ${escapeHtml(fmtDate(r.created_at))}</div>
        </div>
      </div>
      <div class="request-actions">
        <button class="btn btn-primary btn-sm" data-accept-request="${r.id}">Принять</button>
        <button class="btn btn-ghost btn-sm" data-decline-request="${r.id}">Отклонить</button>
      </div>
    </div>
  `).join('') : `<div class="empty-state small">Нет входящих заявок.</div>`;

  const outgoing = state.friends.outgoing || [];
  outEl.innerHTML = outgoing.length ? outgoing.map(r => `
    <div class="request-item">
      <div class="friend-main">
        ${avatarNodeHTML({ username: r.username, avatar: r.avatar, avatar_frame: r.avatar_frame }, 'small')}
        <div>
          <div class="request-name">${escapeHtml(r.username)}</div>
          <div class="request-meta">ID: ${escapeHtml(r.player_id)} · Ожидает ответа</div>
        </div>
      </div>
      <div class="request-actions">
        <span class="pill">Отправлено</span>
      </div>
    </div>
  `).join('') : `<div class="empty-state small">Нет исходящих заявок.</div>`;

  // update badge
  renderUser();
}

// =====================
// Tournaments
// =====================
async function loadTournaments() {
  try {
    const data = await get('/api/tournaments');
    state.tournaments = data.tournaments || [];
    renderTournaments();
  } catch (e) {
    $('#tournaments-list').innerHTML = `<div class="empty-state small">Не удалось загрузить турниры.</div>`;
  }
}

function renderTournaments() {
  const el = $('#tournaments-list');
  if (!el) return;
  const filter = state.tournamentFilter;
  let items = state.tournaments || [];
  if (filter !== 'all') items = items.filter(t => t.status === filter);
  if (!items.length) {
    el.innerHTML = `<div class="empty-state small">Турниров в этой категории пока нет.</div>`;
    return;
  }
  el.innerHTML = items.map(t => {
    const statusLabel = t.status === 'active' ? 'Активный' : (t.status === 'completed' ? 'Завершён' : 'Скоро');
    const joined = !!t.joined;
    const canJoin = t.status === 'upcoming' && !joined && t.participantCount < t.max_players;
    const canLeave = t.status === 'upcoming' && joined;
    let actionHtml = '';
    if (canJoin) actionHtml = `<button class="btn btn-primary btn-sm" data-join-tournament="${t.id}">Участвовать</button>`;
    else if (canLeave) actionHtml = `<button class="btn btn-secondary btn-sm" data-leave-tournament="${t.id}">Покинуть</button>`;
    else if (joined) actionHtml = `<span class="pill pill-turquoise">Вы участвуете</span>`;
    else if (t.status === 'completed') actionHtml = `<span class="pill">Завершён</span>`;

    const winner = t.winner_id ? (t.participants.find(p => p.user_id === t.winner_id)?.username || '—') : null;
    return `
      <div class="tournament-card">
        <div class="tournament-card-top">
          <div>
            <div class="tournament-name">${escapeHtml(t.name)}</div>
            <div class="tournament-mode">${escapeHtml(modeLabel(t.mode))} · ${t.deck_size} карт</div>
          </div>
          <span class="tournament-status ${t.status}">${statusLabel}</span>
        </div>
        <div class="tournament-details">
          <div><div class="tournament-detail-label">Старт</div><div class="tournament-detail-value">${escapeHtml(fmtDate(t.start_at))}</div></div>
          <div><div class="tournament-detail-label">Участники</div><div class="tournament-detail-value">${t.participantCount}/${t.max_players}</div></div>
          <div><div class="tournament-detail-label">Приз</div><div class="tournament-detail-value">${t.prize_coins} ◈</div></div>
          <div><div class="tournament-detail-label">${t.status === 'completed' ? 'Победитель' : 'Формат'}</div><div class="tournament-detail-value">${escapeHtml(winner || (t.max_players <= 8 ? 'Сетка' : 'Лига'))}</div></div>
        </div>
        <div class="tournament-footer">
          <span class="tournament-prize">Награда: ${t.prize_coins} монет</span>
          ${actionHtml}
        </div>
      </div>
    `;
  }).join('');
}

// =====================
// Shop
// =====================
async function loadShop() {
  try {
    const data = await get('/api/shop');
    state.shop = data;
    renderShop();
    syncHeroBackSkin();
    refreshPreviewItems();
  } catch (e) {
    $('#shop-grid').innerHTML = `<div class="empty-state small">Не удалось загрузить магазин.</div>`;
  }
}

function renderShop() {
  const el = $('#shop-grid');
  if (!el) return;
  $('#shop-coins').textContent = state.shop.coins ?? state.user?.coins ?? 0;
  const cat = state.shopCategory;
  const items = (state.shop.items || []).filter(i => i.category === cat);
  if (!items.length) {
    el.innerHTML = `<div class="empty-state small">В этой категории пока пусто.</div>`;
    return;
  }
  el.innerHTML = items.map(item => {
    const preview = shopPreviewHTML(item);
    const owned = item.owned;
    const equipped = item.equipped;
    let action = '';
    if (equipped) action = `<span class="shop-owned">Используется</span>`;
    else if (owned) action = `<button class="btn btn-secondary btn-sm" data-equip-item="${escapeHtml(item.id)}">Выбрать</button>`;
    else action = `<button class="btn btn-primary btn-sm" data-buy-item="${escapeHtml(item.id)}">Купить</button>`;
    const price = item.price === 0 ? '<span class="shop-price free">Бесплатно</span>' : `<span class="shop-price">${item.price} ◈</span>`;
    const previewAttrs = item.category === 'card_back'
      ? ` data-preview-item="${escapeHtml(item.id)}" role="button" tabindex="0" title="Примерить на 3D-карте"`
      : '';
    const previewClass = item.category === 'card_back' ? ' shop-preview--tryon' : '';
    return `
      <div class="shop-item${item.category === 'card_back' ? ' shop-item--tryon' : ''}">
        <div class="shop-preview${previewClass}"${previewAttrs}>${preview}</div>
        <div>
          <div class="shop-item-name">${escapeHtml(item.name)}</div>
          <div class="shop-item-desc">${escapeHtml(item.description)}</div>
        </div>
        <div class="shop-item-bottom">
          ${price}
          ${action}
        </div>
      </div>
    `;
  }).join('');
}

function shopPreviewHTML(item) {
  if (item.category === 'avatar') {
    const icon = avatarIcon(item.asset);
    return `<div class="shop-preview-avatar">${icon}</div>`;
  }
  if (item.category === 'frame') {
    const cls = item.asset === 'none' ? 'frame-none' : `frame-${item.asset}`;
    return `<div class="shop-preview-frame ${cls}"></div>`;
  }
  if (item.category === 'table') {
    return `<div class="shop-preview-table table-${escapeHtml(item.asset)}"></div>`;
  }
  if (item.category === 'card_back') {
    return `<div class="shop-preview-back back-${escapeHtml(item.asset)}"></div>`;
  }
  return `<div class="shop-preview-avatar">?</div>`;
}

// =====================
// Profile
// =====================
async function loadProfile() {
  try {
    const data = await get('/api/profile');
    state.profileData = data;
    // sync user
    if (data.profile) {
      state.user = { ...state.user, ...data.profile };
      renderUser();
    }
    renderProfile();
  } catch (e) {
    // ignore
  }
}

function renderProfile() {
  const u = state.user;
  if (!u) return;
  const p = state.profileData?.profile || u;
  const stats = p.stats || u.stats || {};

  $('#profile-username').textContent = p.username;
  $('#profile-player-id').textContent = `ID: ${p.playerId || '—'}`;
  $('#profile-level-pill').textContent = `Уровень ${stats.level ?? 1}`;
  $('#profile-rating-pill').textContent = `Рейтинг ${stats.rating ?? 1000}`;
  $('#profile-games').textContent = stats.gamesPlayed ?? 0;
  $('#profile-wins').textContent = stats.wins ?? 0;
  $('#profile-losses').textContent = stats.losses ?? 0;
  $('#profile-winrate').textContent = `${stats.winRate ?? 0}%`;

  // avatar
  const avatarHtml = avatarNodeHTML(p, 'large');
  $('#profile-avatar').outerHTML = avatarHtml.replace('class="avatar-circle', 'id="profile-avatar" class="avatar-circle');

  // edit fields
  const nameInput = $('#profile-edit-username');
  const bioInput = $('#profile-edit-bio');
  if (nameInput && document.activeElement !== nameInput) nameInput.value = p.username || '';
  if (bioInput && document.activeElement !== bioInput) bioInput.value = p.bio || '';

  // achievements
  const ach = state.profileData?.achievements || [];
  const achEl = $('#profile-achievements');
  if (!ach.length) {
    achEl.innerHTML = `<div class="empty-state small">Достижения появятся по мере игры.</div>`;
  } else {
    achEl.innerHTML = ach.map(a => `
      <div class="achievement-item ${a.unlocked ? 'unlocked' : 'locked'}">
        <div class="achievement-icon">${a.unlocked ? '★' : '☆'}</div>
        <div>
          <div class="achievement-name">${escapeHtml(a.name)}</div>
          <div class="achievement-desc">${escapeHtml(a.desc)}</div>
        </div>
      </div>
    `).join('');
  }

  // history
  const hist = state.profileData?.matches || [];
  const histEl = $('#profile-history');
  if (!hist.length) {
    histEl.innerHTML = `<div class="empty-state small">Матчей пока нет.</div>`;
  } else {
    histEl.innerHTML = hist.slice(0, 10).map(m => matchItemHTML(m)).join('');
  }
}

// =====================
// Settings
// =====================
async function loadSettings() {
  try {
    const data = await get('/api/settings');
    state.settings = data.settings;
    renderSettings();
  } catch (e) {}
}

function renderSettings() {
  const s = state.settings;
  if (!s) return;
  $('#setting-sound').value = s.soundVolume;
  $('#setting-sound-val').textContent = s.soundVolume;
  $('#setting-music').value = s.musicVolume;
  $('#setting-music-val').textContent = s.musicVolume;
  $('#setting-animations').checked = !!s.animations;
  $('#setting-language').value = s.language || 'ru';
  $('#setting-notify-friends').checked = !!s.notifyFriendRequests;
  $('#setting-notify-invites').checked = !!s.notifyInvites;
  $('#setting-notify-tournaments').checked = !!s.notifyTournaments;
  $('#setting-table-theme').value = s.tableTheme || 'classic';
  syncSoundButton();
}

// =====================
// Notifications
// =====================
async function loadNotificationsBadge() {
  try {
    const data = await get('/api/me');
    if (data.user) {
      state.user = { ...state.user, ...data.user };
      state.unreadNotifications = data.unreadNotifications || 0;
      renderUser();
    }
  } catch {}
}

async function openNotifications() {
  const panel = $('#notif-panel');
  const isOpen = panel.style.display === 'block';
  if (isOpen) { panel.style.display = 'none'; return; }
  panel.style.display = 'block';
  await loadNotifications();
}

async function loadNotifications() {
  try {
    const data = await get('/api/notifications');
    state.notifications = data.notifications || [];
    state.unreadNotifications = data.unread || 0;
    renderNotifications();
    renderUser();
  } catch (e) {
    $('#notif-panel-list').innerHTML = `<div class="empty-state small">Не удалось загрузить уведомления.</div>`;
  }
}

function renderNotifications() {
  const el = $('#notif-panel-list');
  const items = state.notifications || [];
  if (!items.length) {
    el.innerHTML = `<div class="empty-state small">Нет уведомлений.</div>`;
    return;
  }
  el.innerHTML = items.map(n => `
    <div class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}">
      <div class="notif-item-title">${escapeHtml(n.title)}</div>
      <div class="notif-item-body">${escapeHtml(n.body)}</div>
      <div class="notif-item-time">${escapeHtml(fmtDate(n.created_at))}</div>
    </div>
  `).join('');
}

// =====================
// Room modal (lobby)
// =====================
function showRoomModal(room) {
  $('#room-modal').classList.add('visible');
  $('#room-modal').style.display = 'flex';
  renderRoomModal(room);
}
function hideRoomModal() {
  $('#room-modal').classList.remove('visible');
  $('#room-modal').style.display = 'none';
}

function renderRoomModal(room) {
  if (!room) return;
  $('#room-code-display').textContent = room.code || room.id;
  const s = room.settings;
  $('#room-settings-summary').innerHTML = `
    <span class="pill">${escapeHtml(modeLabel(s.mode))}</span>
    <span class="pill">${s.deckSize} карт</span>
    <span class="pill">${room.players.length}/${s.maxPlayers} игроков</span>
    ${s.private ? '<span class="pill pill-pink">Приватная</span>' : '<span class="pill pill-turquoise">Публичная</span>'}
  `;

  const players = room.players || [];
  $('#room-players-waiting').innerHTML = players.map(p => `
    <div class="waiting-player">
      <div class="waiting-player-main">
        ${avatarNodeHTML(p, 'small')}
        <div>
          <div class="waiting-player-name">${escapeHtml(p.name)} ${p.id === room.hostId ? '<span style="color:var(--text-muted);font-weight:500">(хост)</span>' : ''}</div>
          <div class="waiting-player-sub">${p.connected ? 'В комнате' : 'Отключён'}</div>
        </div>
      </div>
      <span class="ready-badge ${p.ready ? 'ready' : 'not-ready'}">${p.ready ? 'Готов' : 'Не готов'}</span>
    </div>
  `).join('') || `<div class="empty-state small">Пока никого нет.</div>`;

  const me = room.players.find(p => p.id === state.user?.id);
  const isHost = room.hostId === state.user?.id;
  $('#btn-room-ready').style.display = isHost ? 'none' : 'inline-flex';
  $('#btn-room-ready').textContent = me && me.ready ? 'Не готов' : 'Готов';
  $('#btn-room-ready').className = `btn ${me && me.ready ? 'btn-secondary' : 'btn-primary'}`;
  $('#btn-room-start').style.display = isHost ? 'inline-flex' : 'none';
  const allReady = players.length >= 2 && players.every(p => p.ready);
  $('#btn-room-start').disabled = !allReady;
  $('#btn-room-start').title = allReady ? '' : 'Нужно минимум 2 игрока и все должны быть готовы';
  $('#room-modal-sub').textContent = isHost ? 'Поделитесь кодом и начните игру, когда все будут готовы' : 'Ожидаем начала игры';
}

// =====================
// Game rendering
// =====================
function renderGame(roomState) {
  const { room, game } = roomState;
  if (!room || !game) return;

  // Capture the source position of a freshly played card before the DOM is rebuilt.
  const flight = prepareCardFlight(room, game);

  $('#game-room-code').textContent = room.code || room.id;
  $('#game-mode-badge').textContent = modeLabel(room.settings.mode);
  $('#info-mode').textContent = modeLabel(room.settings.mode);
  const ins = document.getElementById('inscription-text-path');
  if (ins) ins.textContent = room.settings.mode === 'perevodnoy' ? 'ПЕРЕВОДНОЙ ДУРАК' : 'ПОДКИДНОЙ ДУРАК';
  $('#info-deck').textContent = `${room.settings.deckSize} карт`;
  $('#info-players').textContent = `${room.players.length}/${room.settings.maxPlayers}`;

  // Trump
  const trumpSuit = game.trumpSuit;
  $('#trump-indicator-suit').textContent = trumpSuit ? suitSymbol(trumpSuit) : '—';
  $('#trump-indicator-suit').className = `trump-indicator-suit ${trumpSuit ? suitColorClassText(trumpSuit) : ''}`;
  $('#info-trump').textContent = trumpSuit ? suitSymbol(trumpSuit) : '—';

  // Deck visual
  const deckCount = game.deckCount || 0;
  $('#deck-count').textContent = deckCount;
  const deckVisual = $('#deck-visual');
  const trumpVisual = $('#trump-card-visual');
  if (deckCount > 0) {
    deckVisual.classList.remove('empty');
    trumpVisual.classList.remove('empty');
    trumpVisual.innerHTML = game.trumpCard
      ? `<div class="card-corner"><span class="${suitColorClass(game.trumpCard.suit)}">${escapeHtml(rankLabel(game.trumpCard.rank))}</span><span class="s ${suitColorClass(game.trumpCard.suit)}">${suitSymbol(game.trumpCard.suit)}</span></div>`
      : '';
  } else {
    deckVisual.classList.add('empty');
    if (game.trumpCard) {
      // show trump suit indicator only (last card drawn) - keep small visual
      trumpVisual.classList.remove('empty');
      trumpVisual.innerHTML = `<div class="card-corner"><span class="${suitColorClass(game.trumpCard.suit)}">${escapeHtml(rankLabel(game.trumpCard.rank))}</span><span class="s ${suitColorClass(game.trumpCard.suit)}">${suitSymbol(game.trumpCard.suit)}</span></div>`;
      trumpVisual.style.opacity = '0.55';
    } else {
      trumpVisual.classList.add('empty');
    }
  }
  // When deck is 1, the trump card is the deck itself (visual simplification)
  if (deckCount === 1) {
    deckVisual.classList.add('empty');
    trumpVisual.style.transform = 'rotate(-6deg)';
    trumpVisual.style.left = '12px';
    trumpVisual.style.top = '10px';
    trumpVisual.style.opacity = '1';
  } else if (deckCount > 1) {
    trumpVisual.style.transform = '';
    trumpVisual.style.left = '';
    trumpVisual.style.top = '';
    trumpVisual.style.opacity = '';
  }

  // Discard
  const discardCount = game.discardCount || 0;
  $('#discard-count').textContent = discardCount;
  $('#discard-visual').classList.toggle('empty', discardCount === 0);

  // Status / turn
  const meId = state.user?.id;
  const isMyTurnAttack = game.attackerId === meId;
  const isMyTurnDefend = game.defenderId === meId;
  const myPlayer = (game.players || []).find(p => p.id === meId);
  const attacker = (game.players || []).find(p => p.id === game.attackerId);
  const defender = (game.players || []).find(p => p.id === game.defenderId);

  let statusText = '';
  if (game.phase === 'finished') {
    if (game.loserId === meId) statusText = 'Игра окончена. Вы — дурак.';
    else if (game.loserId) statusText = `Игра окончена. Проиграл: ${(game.players.find(p=>p.id===game.loserId)||{}).name || 'игрок'}.`;
    else statusText = 'Игра окончена. Ничья!';
  } else if (isMyTurnDefend) {
    statusText = 'Вы защищаетесь. Побейте карты или возьмите.';
  } else if (isMyTurnAttack) {
    statusText = game.table.length === 0 ? 'Ваш ход. Подкиньте карту.' : 'Вы атакуете. Можно подкинуть ещё или сказать «Бито».';
  } else {
    statusText = `Атакует: ${attacker?.name || '—'} · Защищается: ${defender?.name || '—'}`;
  }
  $('#game-status-text').textContent = statusText;

  const turnIndicator = $('#turn-indicator');
  if (game.phase === 'finished') {
    turnIndicator.textContent = 'Матч завершён';
    turnIndicator.className = 'turn-indicator';
  } else if (isMyTurnDefend) {
    turnIndicator.textContent = 'Ваш ход: защита';
    turnIndicator.className = 'turn-indicator my-turn';
  } else if (isMyTurnAttack) {
    turnIndicator.textContent = 'Ваш ход: атака';
    turnIndicator.className = 'turn-indicator my-turn';
  } else {
    turnIndicator.textContent = `Ход: ${attacker?.name || '—'} → ${defender?.name || '—'}`;
    turnIndicator.className = 'turn-indicator';
  }

  const clearFx = prepareTableClearFx(room, game);
  const freshDeal = (flightPrevRoomId !== room.id) && game.phase === 'playing';
  renderOpponents(game);
  renderTable(game);
  renderHand(game);
  if (freshDeal) animateDeal();
  renderGameActions(game);
  renderGameSidePanel(room, game);
  renderTableTheme();
  runCardFlight(flight);
  runTableClearFx(clearFx);
  maybePlayTurnCue(game);
  // subtle draw cue when cards are taken from deck after a round
  if (flightPrevGame && game.phase === 'playing') {
    const prevDeck = flightPrevGame.deckCount || 0;
    const nowDeck = game.deckCount || 0;
    if (prevDeck > nowDeck && (game.lastAction?.type === 'round_success' || game.lastAction?.type === 'take')) {
      playSequence('draw', Math.min(6, prevDeck - nowDeck), 0.09);
    }
  }
  flightPrevGame = game.phase === 'playing' ? game : null;
  flightPrevRoomId = room.id;
}

// =====================
// Card flight animation
// =====================
let flightPrevGame = null;
let flightPrevRoomId = null;
let flightLastKey = null;

function prepareCardFlight(room, game) {
  if (flightPrevRoomId !== room.id) {
    flightPrevGame = null;
    flightLastKey = null;
    return null;
  }
  const prev = flightPrevGame;
  if (!prev || game.phase !== 'playing') return null;
  const a = game.lastAction;
  if (!a || !['attack', 'defend', 'transfer'].includes(a.type)) return null;
  const key = JSON.stringify(a);
  if (key === flightLastKey || JSON.stringify(prev.lastAction) === key) return null;

  const cardId = a.type === 'defend' ? a.defendCardId : a.cardId;
  if (!cardId) return null;
  const onTable = (game.table || []).some(pair =>
    pair.attack?.id === cardId || pair.defend?.id === cardId
  );
  if (!onTable) return null;

  const isMine = a.playerId === state.user?.id;
  let srcEl = null;
  if (isMine) {
    srcEl = document.querySelector(`[data-hand-card="${CSS.escape(cardId)}"]`);
  } else {
    const seat = document.querySelector(`.opponent-seat[data-player-id="${CSS.escape(a.playerId)}"]`);
    srcEl = seat ? (seat.querySelector('.opponent-card-back:last-child') || seat) : null;
  }
  if (!srcEl) return null;
  const r = srcEl.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  let rot = 0;
  try {
    const tr = getComputedStyle(srcEl).transform;
    if (tr && tr !== 'none') {
      const m = new DOMMatrixReadOnly(tr);
      rot = Math.atan2(m.b, m.a) * 180 / Math.PI;
    }
  } catch {}
  rot = Math.max(-22, Math.min(22, rot));
  flightLastKey = key;
  return {
    cardId,
    type: a.type,
    srcX: r.left + r.width / 2,
    srcY: r.top + r.height / 2,
    rot,
  };
}

function runCardFlight(flight) {
  if (!flight) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = document.querySelector(`#table-play-area [data-table-card="${CSS.escape(flight.cardId)}"]`);
  if (!target) return;
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const ghost = target.cloneNode(true);
  ghost.classList.add('card-flight-ghost');
  ghost.removeAttribute('data-table-card');
  ghost.removeAttribute('data-defend-target');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px !important;height:${rect.height}px !important;margin:0;z-index:900;pointer-events:none;transform-origin:center center;`;
  document.body.appendChild(ghost);

  target.classList.add('flight-target');
  const dx = flight.srcX - (rect.left + rect.width / 2);
  const dy = flight.srcY - (rect.top + rect.height / 2);
  const dur = flight.type === 'defend' ? 380 : 460;

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    ghost.remove();
    target.classList.remove('flight-target');
    target.classList.add('card-landed');
    setTimeout(() => target.classList.remove('card-landed'), 260);
  };

  const lift = Math.max(-34, Math.min(-16, -18 - Math.abs(dx) * 0.03));
  const anim = ghost.animate([
    { transform: `translate(${dx}px, ${dy}px) rotate(${flight.rot}deg) scale(1.08)`, opacity: 0.96, filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.25))' },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 + lift}px) rotate(${flight.rot * 0.35}deg) scale(1.04)`, offset: 0.45, opacity: 1, filter: 'drop-shadow(0 18px 18px rgba(0,0,0,0.32))' },
    { transform: `translate(${dx * 0.12}px, ${dy * 0.12 - 4}px) rotate(${flight.rot * 0.08}deg) scale(1.01)`, offset: 0.82, opacity: 1, filter: 'drop-shadow(0 8px 10px rgba(0,0,0,0.24))' },
    { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.18))' },
  ], { duration: dur, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)', fill: 'forwards' });
  anim.onfinish = finish;
  anim.oncancel = finish;
  setTimeout(finish, dur + 180);
}

let lastTurnCueKey = null;
function maybePlayTurnCue(game) {
  if (!game || game.phase !== 'playing' || !state.user?.id) return;
  const me = state.user.id;
  const myTurn = (game.defenderId === me || game.attackerId === me);
  const key = [game.attackerId, game.defenderId, game.table?.length || 0, (game.lastAction && JSON.stringify(game.lastAction))].join('|');
  if (myTurn && key !== lastTurnCueKey) {
    // avoid pinging on initial render for our own just-sent action
    if (lastTurnCueKey !== null) playSound('turn');
    lastTurnCueKey = key;
  } else if (!myTurn) {
    lastTurnCueKey = key;
  }
}

function prepareTableClearFx(room, game) {
  const prev = flightPrevGame;
  if (!prev || !game || flightPrevRoomId !== room.id) return null;
  const a = game.lastAction;
  if (!a || (a.type !== 'round_success' && a.type !== 'take')) return null;
  const key = JSON.stringify(a);
  if (key === flightLastKey) return null; // same action we already handled
  const prevCards = $$('#table-play-area .table-card:not(.defend-target)');
  if (!prevCards.length) return null;
  // Only animate when table actually cleared
  if ((game.table || []).length !== 0) return null;
  const cards = prevCards.map((el, i) => {
    const r = el.getBoundingClientRect();
    return { rect: { left: r.left, top: r.top, width: r.width, height: r.height }, html: el.outerHTML, i };
  }).filter(c => c.rect.width && c.rect.height);
  if (!cards.length) return null;
  flightLastKey = key;
  const defenderId = prev.defenderId;
  const toDiscard = a.type === 'round_success';
  let dest = null;
  if (toDiscard) {
    const pile = document.getElementById('discard-stack') || document.getElementById('discard-area');
    if (pile) {
      const r = pile.getBoundingClientRect();
      dest = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  } else {
    // take -> fly to defender (me => hand area, else => seat)
    if (defenderId === state.user?.id) {
      const hand = document.getElementById('hand-cards');
      if (hand) { const r = hand.getBoundingClientRect(); dest = { x: r.left + r.width / 2, y: r.top + 20 }; }
    } else {
      const seat = document.querySelector(`.opponent-seat[data-player-id="${CSS.escape(defenderId || '')}"]`);
      if (seat) { const r = seat.getBoundingClientRect(); dest = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    }
  }
  if (!dest) {
    const felt = document.getElementById('table-felt');
    const r = felt ? felt.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    dest = { x: r.left + r.width / 2, y: r.top + r.height * 0.7 };
  }
  return { type: a.type, cards, dest };
}

function animateDeal() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (state.settings && state.settings.animations === false) return;
  const cards = $$('#hand-cards .playing-card');
  cards.forEach((card, i) => {
    card.animate([
      { opacity: 0, filter: 'brightness(0.85)' },
      { opacity: 1, filter: 'brightness(1)' },
    ], { duration: 320, delay: i * 35, easing: 'ease-out', fill: 'both' });
  });
  // also pop opponents in
  $$('.opponent-seat').forEach((seat, i) => {
    seat.animate([
      { transform: 'translateY(-8px) scale(0.97)', opacity: 0 },
      { transform: 'translateY(0) scale(1)', opacity: 1 },
    ], { duration: 280, delay: 60 + i * 50, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' });
  });
}

function runTableClearFx(fx) {
  if (!fx || !fx.cards || !fx.cards.length) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  fx.cards.forEach((c, idx) => {
    const ghost = document.createElement('div');
    ghost.innerHTML = c.html;
    const card = ghost.firstElementChild;
    if (!card) return;
    card.classList.add('card-flight-ghost');
    card.classList.remove('flight-target', 'card-landed');
    card.style.cssText = `position:fixed;left:${c.rect.left}px;top:${c.rect.top}px;width:${c.rect.width}px !important;height:${c.rect.height}px !important;margin:0;z-index:880;pointer-events:none;transform-origin:center center;`;
    document.body.appendChild(card);
    const dx = fx.dest.x - (c.rect.left + c.rect.width / 2);
    const dy = fx.dest.y - (c.rect.top + c.rect.height / 2);
    const rot = (idx % 2 === 0 ? -1 : 1) * (8 + idx * 3);
    const delay = idx * 35;
    const dur = fx.type === 'round_success' ? 420 : 480;
    const anim = card.animate([
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 0.95 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 18}px) rotate(${rot * 0.4}deg) scale(0.9)`, opacity: 0.9, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(0.55)`, opacity: 0.0 },
    ], { duration: dur, delay, easing: 'cubic-bezier(0.35, 0.7, 0.3, 1)', fill: 'forwards' });
    const cleanup = () => card.remove();
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
    setTimeout(cleanup, dur + delay + 120);
  });
}

function renderOpponents(game) {
  const meId = state.user?.id;
  const opponents = (game.players || []).filter(p => p.id !== meId);
  const el = $('#opponents-area');
  if (!opponents.length) {
    el.innerHTML = '';
    return;
  }
  const narrow = window.innerWidth <= 640;
  const many = opponents.length >= 4;
  el.dataset.count = String(opponents.length);
  el.innerHTML = opponents.map(p => {
    const isAttacker = p.id === game.attackerId;
    const isDefender = p.id === game.defenderId;
    const isActive = isAttacker || isDefender;
    const role = p.out ? 'Вышел' : (isDefender ? 'Защищается' : (isAttacker ? 'Атакует' : 'В игре'));
    const roleCls = p.out ? 'out' : (isDefender ? 'defender' : (isAttacker ? 'attacker' : 'idle'));
    const count = Math.max(0, p.cardsCount || 0);
    const shown = Math.min(count, 12);
    // same card size as the player's hand cards; fan tightens for big hands / crowded tables
    const cardW = narrow ? 70 : 86;
    const maxFanW = narrow ? (many ? 98 : 150) : 280;
    const advance = shown <= 1 ? 0 : Math.max(narrow ? 4 : 8, Math.min(narrow ? 26 : 40, Math.floor((maxFanW - cardW) / (shown - 1))));
    const overlap = cardW - advance;
    const mid = (shown - 1) / 2;
    let backsHtml = '';
    if (shown > 0) {
      const backs = Array.from({ length: shown }).map((_, i) => {
        const off = i - mid;
        const rot = off * (shown > 7 ? 2.4 : 4.2);
        const lift = Math.abs(off) * (shown > 7 ? 1.4 : 2.4);
        return `<div class="opponent-card-back" style="transform: rotate(${rot.toFixed(2)}deg) translateY(${lift.toFixed(1)}px); z-index:${i + 1}"></div>`;
      }).join('');
      backsHtml = `<div class="opponent-fan" style="--fan-step:${overlap}px">${backs}</div>`;
    } else {
      backsHtml = `<div class="opponent-fan opponent-fan--empty"></div>`;
    }
    const roleLine = p.out ? 'вышел' : (isDefender ? 'защищается' : (isAttacker ? 'атакует' : `${count} карт`));
    return `
      <div class="opponent-seat ${isActive ? 'active' : ''} ${roleCls}" data-player-id="${escapeHtml(p.id)}">
        <div class="opponent-head">
          <div class="opponent-avatar">${p.avatar && p.avatar.startsWith('/uploads/') ? `<img src="${escapeHtml(p.avatar)}" alt="">` : escapeHtml(p.avatar && p.avatar.startsWith('item:') ? avatarIcon(p.avatar.slice(5)) : avatarInitial(p.name))}</div>
          <div class="opponent-meta">
            <div class="opponent-name">${escapeHtml(p.name)}</div>
            <div class="opponent-sub">${escapeHtml(roleLine)}</div>
          </div>
        </div>
        ${backsHtml}
      </div>
    `;
  }).join('');
}

function renderTable(game) {
  const el = $('#table-play-area');
  const table = game.table || [];
  if (!table.length) {
    el.innerHTML = `<div class="table-empty">Стол пуст</div>`;
    return;
  }
  const meId = state.user?.id;
  const isDefender = game.defenderId === meId;
  const selectedHand = state.selectedHandCardId;
  const legalDefenses = game.legalDefenses || {};

  el.innerHTML = table.map(pair => {
    const a = pair.attack;
    const d = pair.defend;
    const attackHtml = renderTableCard(a, 'attack-card');
    let defendHtml = '';
    if (d) {
      defendHtml = renderTableCard(d, 'defend-card');
    } else if (isDefender && selectedHand) {
      // highlight as target if selected hand card can beat this attack
      const can = (legalDefenses[a.id] || []).includes(selectedHand);
      if (can) {
        defendHtml = `<div class="table-card defend-card defend-target" data-defend-target="${escapeHtml(a.id)}" title="Положить сюда">
          <div class="card-corner" style="opacity:0.45"><span class="${suitColorClass(a.suit)}">+</span></div>
          <div style="margin:auto;color:#B7A99A;font-size:0.72rem;font-weight:700;text-align:center;">Побить</div>
        </div>`;
      }
    }
    return `<div class="table-pair">${attackHtml}${defendHtml}</div>`;
  }).join('');
}

function renderTableCard(card, extraClass = '') {
  if (!card) return '';
  const color = suitColorClass(card.suit);
  const isAce = card.rank === 14;
  const isFace = [11,12,13].includes(card.rank);
  const centerHtml = `<div class="card-suit ${color} ${isAce ? 'ace' : ''}">${suitSymbol(card.suit)}</div>`;
  return `
    <div class="table-card ${extraClass}" data-table-card="${escapeHtml(card.id)}">
      <div class="card-corner">
        <span class="card-rank ${color}">${escapeHtml(rankLabel(card.rank))}</span>
        <span class="s ${color}">${suitSymbol(card.suit)}</span>
      </div>
      ${centerHtml}
    </div>
  `;
}

function renderHand(game) {
  const el = $('#hand-cards');
  const cards = game.myCards || [];
  const meId = state.user?.id;
  const isDefender = game.defenderId === meId;
  const isAttacker = game.attackerId === meId;
  const phase = game.phase;
  const legalAttacks = new Set(game.legalAttacks || []);
  const legalTransfers = new Set(game.legalTransfers || []);
  const legalDefenseCards = new Set(Object.values(game.legalDefenses || {}).flat());
  const canDoAnything = phase === 'playing' && (isDefender || isAttacker || canThrowIn(game, meId));

  $('#hand-player-name').textContent = 'Ваши карты';

  let hint = '';
  if (phase === 'finished') hint = 'Матч завершён';
  else if (isDefender) hint = 'Выберите карту для защиты или перевода';
  else if (isAttacker) hint = game.table.length === 0 ? 'Выберите карту для атаки' : 'Можно подкинуть карту подходящего ранга';
  else if (canThrowIn(game, meId) && game.table.length > 0) hint = 'Можно подкинуть карту';
  else hint = 'Ожидайте хода';
  $('#hand-hint').textContent = hint;

  if (!cards.length) {
    el.innerHTML = `<div style="padding:28px;color:var(--text-muted);font-size:0.88rem;">У вас нет карт</div>`;
    return;
  }

  const total = cards.length;
  el.innerHTML = cards.map((card, i) => {
    const isTrump = card.suit === game.trumpSuit;
    const selected = state.selectedHandCardId === card.id;
    let playable = false;
    let dimmed = false;

    if (phase === 'playing') {
      if (isDefender) {
        playable = legalDefenseCards.has(card.id) || legalTransfers.has(card.id);
        dimmed = !playable;
      } else if (isAttacker) {
        playable = legalAttacks.has(card.id);
        dimmed = game.table.length === 0 ? false : !playable;
        if (game.table.length === 0 && !isAttacker) dimmed = true;
        if (game.table.length === 0 && isAttacker) { playable = true; dimmed = false; }
      } else {
        playable = legalAttacks.has(card.id);
        dimmed = !playable;
      }
    } else {
      dimmed = true;
    }

    // Fan layout (tighter overlap on narrow screens so the whole hand fits)
    const narrow = window.innerWidth <= 640;
    const mid = (total - 1) / 2;
    const offset = i - mid;
    const rot = offset * (total > 10 ? 2.4 : total > 6 ? 3.2 : 4.5);
    const lift = Math.abs(offset) * (total > 10 ? 2.4 : 3.4);
    const xOverlap = narrow
      ? (total > 8 ? -38 : total > 5 ? -28 : -14)
      : (total > 8 ? -24 : total > 5 ? -18 : -12);
    const fanStyle = `transform: translateY(${lift}px) rotate(${rot}deg); margin-left: ${i === 0 ? 0 : xOverlap}px; z-index: ${i + 1};`;

    const color = suitColorClass(card.suit);
    const isAce = card.rank === 14;
    const centerHtml = `<div class="card-suit-center ${color} ${isAce ? 'ace' : ''}">${suitSymbol(card.suit)}</div>`;
    return `
      <div class="playing-card ${selected ? 'selected' : ''} ${isTrump ? 'trump-card-hand' : ''}"
           data-hand-card="${escapeHtml(card.id)}"
           data-rank="${card.rank}"
           data-suit="${card.suit}"
           style="${fanStyle}">
        <div class="card-corner">
          <span class="card-rank ${color}">${escapeHtml(rankLabel(card.rank))}</span>
          <span class="card-suit-small ${color}">${suitSymbol(card.suit)}</span>
        </div>
        ${centerHtml}
        <div class="card-corner card-corner-bottom">
          <span class="card-rank ${color}">${escapeHtml(rankLabel(card.rank))}</span>
          <span class="card-suit-small ${color}">${suitSymbol(card.suit)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function canThrowIn(game, meId) {
  if (!game || game.phase !== 'playing') return false;
  if (meId === game.defenderId) return false;
  // if table not empty and I have matching rank card
  return (game.legalAttacks || []).length > 0;
}

function renderGameActions(game) {
  const meId = state.user?.id;
  const isDefender = game.defenderId === meId;
  const isAttacker = game.attackerId === meId;
  const phase = game.phase;
  const primary = $('#btn-action-primary');
  const secondary = $('#btn-action-secondary');

  primary.style.display = 'none';
  secondary.style.display = 'none';
  primary.onclick = null;
  secondary.onclick = null;

  if (phase !== 'playing') return;

  const table = game.table || [];
  const allDefended = table.length > 0 && table.every(p => p.attack && p.defend);
  const hasUndefended = table.some(p => p.attack && !p.defend);

  if (isDefender) {
    // Take button
    if (table.length > 0) {
      secondary.style.display = 'inline-flex';
      secondary.textContent = 'Взять';
      secondary.className = 'btn btn-secondary btn-sm';
      secondary.onclick = () => doAction({ type: 'take' });
    }
    // Transfer button appears when a transferable card is selected
    const selected = state.selectedHandCardId;
    const legalTransfers = new Set(game.legalTransfers || []);
    if (selected && legalTransfers.has(selected) && !table.some(p => p.defend)) {
      primary.style.display = 'inline-flex';
      primary.textContent = 'Перевести';
      primary.className = 'btn btn-primary btn-sm';
      primary.onclick = () => doAction({ type: 'transfer', cardId: selected });
    }
    return;
  }

  // attacker / thrower
  if ((isAttacker || canThrowIn(game, meId)) && allDefended) {
    primary.style.display = 'inline-flex';
    primary.textContent = 'Бито';
    primary.className = 'btn btn-primary btn-sm';
    primary.onclick = () => doAction({ type: 'pass' });
  }
}

function renderGameSidePanel(room, game) {
  const playersEl = $('#game-players-list');
  const meId = state.user?.id;
  playersEl.innerHTML = (game.players || []).map(p => {
    const isMe = p.id === meId;
    const isActive = p.id === game.attackerId || p.id === game.defenderId;
    const role = p.id === game.defenderId ? 'Защищается' : (p.id === game.attackerId ? 'Атакует' : (p.out ? 'Вышел' : 'В игре'));
    return `
      <div class="game-player-row ${isMe ? 'me' : ''} ${isActive ? 'active' : ''}">
        <div style="min-width:0">
          <div class="game-player-name">${escapeHtml(p.name)}${isMe ? ' (вы)' : ''}</div>
          <div class="game-player-sub">${escapeHtml(role)}</div>
        </div>
        <div class="game-player-cards">${p.cardsCount} карт</div>
      </div>
    `;
  }).join('');

  // Log
  const logEl = $('#game-log');
  const log = (gameLogLines(room, game));
  logEl.innerHTML = log.length ? log.map(l => `<div class="log-entry">${escapeHtml(l)}</div>`).join('') : '<div class="log-entry">Игра началась. Удачи!</div>';
  logEl.scrollTop = logEl.scrollHeight;
}

function gameLogLines(room, game) {
  // Build simple log from lastAction + state. We don't have full log from server state; use lastAction.
  // Keep a local log.
  return window.__durakLog || [];
}

function pushLog(line) {
  window.__durakLog = window.__durakLog || [];
  window.__durakLog.push(line);
  if (window.__durakLog.length > 60) window.__durakLog.shift();
}

function renderTableTheme() {
  const felt = $('#table-felt');
  const theme = (state.settings && state.settings.tableTheme) || 'classic';
  felt.className = `table-felt theme-${theme}`;
}

let lastActionKey = null;
let lastRoomId = null;

function trackGameLog(roomState) {
  if (!roomState || !roomState.room) return;
  const room = roomState.room;
  const game = roomState.game;
  if (room.id !== lastRoomId) {
    window.__durakLog = [];
    lastActionKey = null;
    lastRoomId = room.id;
    pushLog(`Комната ${room.code} создана. Режим: ${modeLabel(room.settings.mode)}.`);
    if (game && game.phase === 'playing') { try { playSound('start'); } catch {} }
  }
  if (!game) return;
  // first render of a playing game in this room (e.g. lobby -> playing)
  if (game.phase === 'playing' && !window.__durakLog.includes('__started__' + room.id)) {
    window.__durakLog.push('__started__' + room.id);
    if (lastActionKey !== null) { try { playSequence('deal', 4, 0.07); } catch {} }
  }
  if (game.lastAction) {
    const key = JSON.stringify(game.lastAction) + ':' + (game.table?.length || 0) + ':' + (game.deckCount || 0);
    if (key !== lastActionKey) {
      const isFirst = lastActionKey === null;
      lastActionKey = key;
      const a = game.lastAction;
      const name = (id) => (game.players || []).find(p => p.id === id)?.name || 'Игрок';
      if (a.type === 'attack') pushLog(`${name(a.playerId)} подкинул карту.`);
      else if (a.type === 'defend') pushLog(`${name(a.playerId)} отбился.`);
      else if (a.type === 'transfer') pushLog(`${name(a.playerId)} перевёл атаку.`);
      else if (a.type === 'take') pushLog(`${name(a.playerId)} взял карты.`);
      else if (a.type === 'pass') pushLog(`${name(a.playerId)}: бито.`);
      else if (a.type === 'round_success') pushLog('Раунд завершён. Карты ушли в бито.');

      // play sound for opponent actions (own actions already played)
      if (!isFirst && a.playerId && a.playerId !== state.user?.id) {
        if (a.type === 'attack' || a.type === 'transfer') playSound('play');
        else if (a.type === 'defend') playSound('defend');
        else if (a.type === 'take') playSound('take');
        else if (a.type === 'pass' || a.type === 'round_success') playSound('slide');
        else playSound('defend');
      } else if (!isFirst && a.type === 'round_success') {
        playSound('slide');
      } else if (isFirst && game.phase === 'playing') {
        try { playSound('start'); } catch {}
      }
    }
  }
  if (game.phase === 'finished') {
    if (!window.__durakLog.includes('__finished__' + room.id)) {
      pushLog(game.loserId ? `Игра окончена. Проиграл: ${ (game.players.find(p=>p.id===game.loserId)||{}).name || 'игрок' }.` : 'Игра окончена. Ничья.');
      window.__durakLog.push('__finished__' + room.id);
    }
  }
}


function showResultModal(roomState) {
  const { room, game } = roomState;
  const meId = state.user?.id;
  const isLoser = game.loserId === meId;
  const isDraw = !game.loserId;
  const isWinner = !isLoser && !isDraw;
  const icon = isWinner ? '🏆' : (isDraw ? '🤝' : '🃏');
  const title = isWinner ? 'Победа!' : (isDraw ? 'Ничья' : 'Поражение');
  const text = isWinner
    ? 'Отличная игра! Вы вышли победителем.'
    : (isDraw ? 'Все карты разошлись. На этот раз без проигравшего.' : 'В этот раз дураком стали вы. В следующий раз повезёт больше!');

  $('#result-icon').textContent = icon;
  $('#result-title').textContent = title;
  $('#result-text').textContent = text;

  // try to show delta from last known profile change is hard; show simple info
  const me = (game.players || []).find(p => p.id === meId);
  const oppCount = (game.players || []).length - 1;
  $('#result-stats').innerHTML = `
    <div class="result-stat"><span class="result-stat-value">${escapeHtml(modeLabel(room.settings.mode))}</span><span class="result-stat-label">Режим</span></div>
    <div class="result-stat"><span class="result-stat-value">${room.settings.deckSize}</span><span class="result-stat-label">Карт в колоде</span></div>
    <div class="result-stat"><span class="result-stat-value">${oppCount}</span><span class="result-stat-label">Соперников</span></div>
  `;

  if (isWinner) playSound('win');
  else if (isDraw) playSound('pass');
  else playSound('lose');

  $('#result-modal').classList.add('visible');
  $('#result-modal').style.display = 'flex';
}

function hideResultModal() {
  $('#result-modal').classList.remove('visible');
  $('#result-modal').style.display = 'none';
}

// =====================
// Game actions
// =====================
function doAction(action) {
  if (state.pendingGameAction) return;
  state.pendingGameAction = true;

  // sound (card flight is driven by the authoritative room_state update)
  if (action.type === 'attack') { playSound('play'); }
  else if (action.type === 'defend') { playSound('defend'); }
  else if (action.type === 'transfer') { playSound('slide'); }
  else if (action.type === 'take') { playSound('take'); }
  else if (action.type === 'pass') { playSound('pass'); }

  const ok = wsSend('game_action', { action });
  if (!ok) {
    state.pendingGameAction = false;
    toast('Нет соединения с сервером.', 'error');
  }
  // clear selection after action
  if (action.type === 'transfer' || action.type === 'take' || action.type === 'pass') {
    state.selectedHandCardId = null;
  }
}

function spawnParticles(x, y, count = 10) {
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'throw-particle';
    const angle = Math.random() * Math.PI * 2;
    const dist = 20 + Math.random() * 50;
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.setProperty('--px', Math.cos(angle) * dist + 'px');
    p.style.setProperty('--py', Math.sin(angle) * dist + 'px');
    p.style.width = (5 + Math.random() * 6) + 'px';
    p.style.height = p.style.width;
    if (Math.random() > 0.5) p.style.background = 'radial-gradient(circle at 30% 30%, #F6E7A8, #D4B06A)';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 750);
  }
}

function animateCardPlay(cardId) {
  if (!cardId) return;
  const el = document.querySelector(`[data-hand-card="${CSS.escape(cardId)}"]`);
  const table = document.getElementById('table-play-area');
  const target = table ? table.getBoundingClientRect() : null;
  const startRect = el ? el.getBoundingClientRect() : { left: window.innerWidth/2, top: window.innerHeight-120, width: 80, height: 120 };
  const ghost = el ? el.cloneNode(true) : document.createElement('div');
  if (!el) { ghost.className = 'playing-card'; ghost.style.background = '#fff'; }
  ghost.classList.add('drag-ghost');
  ghost.style.position = 'fixed';
  ghost.style.left = startRect.left + 'px';
  ghost.style.top = startRect.top + 'px';
  ghost.style.width = startRect.width + 'px';
  ghost.style.height = startRect.height + 'px';
  ghost.style.margin = '0';
  ghost.style.transform = 'translate(0,0) scale(1) rotate(0deg)';
  ghost.style.transition = 'transform 420ms cubic-bezier(0.22, 0.8, 0.2, 1), opacity 420ms ease';
  ghost.style.zIndex = '2000';
  ghost.style.pointerEvents = 'none';
  ghost.style.opacity = '1';
  document.body.appendChild(ghost);

  const tx = target ? (target.left + target.width / 2 - startRect.left - startRect.width / 2 + (Math.random()-0.5)*40) : 0;
  const ty = target ? (target.top + target.height / 2 - startRect.top - startRect.height / 2 + (Math.random()-0.5)*20) : -180;
  const rot = (Math.random() - 0.5) * 18;

  requestAnimationFrame(() => {
    ghost.style.transform = `translate(${tx}px, ${ty}px) scale(0.88) rotate(${rot}deg)`;
  });
  // landing slide
  setTimeout(() => {
    ghost.style.transition = 'transform 180ms ease-out, opacity 220ms ease';
    ghost.style.transform = `translate(${tx + (Math.random()-0.5)*18}px, ${ty + 10}px) scale(0.86) rotate(${rot * 0.7}deg)`;
    spawnParticles(startRect.left + startRect.width/2 + tx, startRect.top + startRect.height/2 + ty, 12);
  }, 380);
  setTimeout(() => { ghost.style.opacity = '0'; }, 520);
  setTimeout(() => ghost.remove(), 700);
}

function handleHandCardClick(cardId) {
  const roomState = state.roomState;
  if (!roomState || !roomState.game) return;
  const game = roomState.game;
  const meId = state.user?.id;
  if (game.phase !== 'playing') return;

  const isDefender = game.defenderId === meId;
  const isAttacker = game.attackerId === meId;
  const legalAttacks = new Set(game.legalAttacks || []);
  const legalTransfers = new Set(game.legalTransfers || []);
  const legalDefenseCards = new Set(Object.values(game.legalDefenses || {}).flat());

  if (isDefender) {
    const canDefend = legalDefenseCards.has(cardId);
    const canTransfer = legalTransfers.has(cardId);
    if (!canDefend && !canTransfer) {
      // just select/deselect for info
      state.selectedHandCardId = state.selectedHandCardId === cardId ? null : cardId;
      renderGame(roomState);
      return;
    }
    // toggle selection
    if (state.selectedHandCardId === cardId) {
      state.selectedHandCardId = null;
      renderGame(roomState);
      return;
    }
    state.selectedHandCardId = cardId;
    renderGame(roomState);

    // if it can only transfer and not defend, user can press transfer button (rendered)
    // if it can defend exactly one undefended card, auto-defend for convenience
    if (canDefend && !canTransfer) {
      const defendTargets = Object.entries(game.legalDefenses || {}).filter(([, ids]) => ids.includes(cardId)).map(([aid]) => aid);
      if (defendTargets.length === 1) {
        // auto defend
        doAction({ type: 'defend', attackCardId: defendTargets[0], defendCardId: cardId });
        state.selectedHandCardId = null;
      }
      // if multiple targets, wait for user to click target
    } else if (canDefend && canTransfer) {
      // ambiguous: could defend or transfer. Wait for user to click target or press transfer button.
      // If only one defend target and no defend-on-table ambiguity, still prefer waiting.
      const defendTargets = Object.entries(game.legalDefenses || {}).filter(([, ids]) => ids.includes(cardId)).map(([aid]) => aid);
      if (defendTargets.length === 1 && game.table.length === 1) {
        // prefer defend by clicking target; don't auto
      }
    }
    return;
  }

  // attacker or thrower
  const canAttack = legalAttacks.has(cardId);
  if (!canAttack) {
    // silently reject (no hint which cards are allowed)
    shakeCard(cardId);
    return;
  }
  doAction({ type: 'attack', cardId });
  state.selectedHandCardId = null;
}

function handleDefendTargetClick(attackCardId) {
  const roomState = state.roomState;
  if (!roomState || !roomState.game) return;
  const game = roomState.game;
  const meId = state.user?.id;
  if (game.defenderId !== meId) return;
  const selected = state.selectedHandCardId;
  if (!selected) {
    toast('Сначала выберите карту в руке.', 'error');
    return;
  }
  const legal = (game.legalDefenses || {})[attackCardId] || [];
  if (!legal.includes(selected)) {
    toast('Эта карта не может побить выбранную атаку.', 'error');
    return;
  }
  doAction({ type: 'defend', attackCardId, defendCardId: selected });
  state.selectedHandCardId = null;
}

// =====================
// Ruby Edition — hero, liquid menu, auth sheet
// =====================
const MENU_ICONS = {
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" stroke="none"/>',
  home: '<path d="M3.5 11 12 3.8 20.5 11"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>',
  friends: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.2 20c.5-3.4 2.8-5.3 5.8-5.3s5.3 1.9 5.8 5.3"/><path d="M16 5.6a3 3 0 0 1 0 5.8"/><path d="M17.6 14.9c1.9.6 3 2.3 3.3 4.6"/>',
  tournaments: '<path d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0V4Z"/><path d="M7.5 5.6H4.4v1.2a3 3 0 0 0 3.1 3"/><path d="M16.5 5.6h3.1v1.2a3 3 0 0 1-3.1 3"/><path d="M12 13.7V18"/><path d="M8 20.2h8"/><path d="M9.5 18h5"/>',
  shop: '<path d="M5.6 8h12.8l-1 11.5H6.6L5.6 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  profile: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20c.7-3.8 3.5-5.8 7.2-5.8s6.5 2 7.2 5.8"/>',
  settings: '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  card: '<rect x="6.2" y="3.5" width="11.6" height="17" rx="2.2"/><path d="M12 8.2l1.4 2.8 2.8.4-2 2 .5 2.9-2.7-1.5-2.7 1.5.5-2.9-2-2 2.8-.4L12 8.2Z"/>',
  login: '<path d="M13.5 4H19v16h-5.5"/><path d="M4 12h10.5"/><path d="M11 8.2 14.8 12 11 15.8"/>',
  register: '<circle cx="10" cy="8" r="3.5"/><path d="M3.8 20c.6-3.6 3-5.6 6.2-5.6 1.3 0 2.5.3 3.5.9"/><path d="M18.5 8.5v5"/><path d="M16 11h5"/>',
  logout: '<path d="M10.5 4H5v16h5.5"/><path d="M20 12H9.5"/><path d="M13 8.2 16.8 12 13 15.8"/>',
  bolt: '<path d="M13 3 5.5 13.5H11L10 21l8-11h-5.5L13 3Z"/>',
  hero: '<path d="M12 3.2 14 8.8l6 .3-4.7 3.8 1.6 5.8L12 15.4l-4.9 3.3 1.6-5.8L4 9.1l6-.3L12 3.2Z"/>',
};
function menuIcon(name) {
  const body = MENU_ICONS[name] || MENU_ICONS.card;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function lmAvatarHtml(u) {
  const avatar = u.avatar || '';
  if (avatar.startsWith('/uploads/')) return `<div class="lm-avatar"><img src="${escapeHtml(avatar)}" alt=""></div>`;
  if (avatar.startsWith('item:')) return `<div class="lm-avatar">${avatarIcon(avatar.slice(5))}</div>`;
  return `<div class="lm-avatar">${escapeHtml(avatarInitial(u.username))}</div>`;
}

const LM_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg>';

function menuLinkHtml({ action, label, meta = '', variant = '', current = false, index = 0 }) {
  const cls = `menu-link${variant ? ` menu-link--${variant}` : ''}${current ? ' is-current' : ''}`;
  const go = variant === 'primary' ? `<span class="menu-link-go" aria-hidden="true">${LM_ARROW}</span>` : '';
  return `
    <button type="button" class="${cls}" data-menu-action="${action}" style="--i:${index}">
      <span class="menu-link-dot" aria-hidden="true"></span>
      <span class="menu-link-label">${escapeHtml(label)}</span>
      ${meta ? `<span class="menu-link-meta">${escapeHtml(meta)}</span>` : ''}
      ${go}
    </button>`;
}

function lmCardsHtml() {
  return `
    <span class="lm-cards" aria-hidden="true">
      <span class="lm-card lm-card--1"><b>A</b><i>♥</i></span>
      <span class="lm-card lm-card--2"><b>K</b><i>♠</i></span>
      <span class="lm-card lm-card--3"></span>
    </span>`;
}

function lmFeatureWidgetHtml(wi = 0) {
  return `
    <button type="button" class="lm-widget lm-widget--feature" data-menu-action="hero" style="--wi:${wi}">
      <span class="lm-widget-top">
        <span class="lm-widget-kicker">Колода</span>
        <span class="lm-widget-go" aria-hidden="true">${LM_ARROW}</span>
      </span>
      <span class="lm-widget-title">3D-карта</span>
      <span class="lm-widget-sub">Рубиновая колода · 52 карты</span>
      ${lmCardsHtml()}
    </button>`;
}

function renderLiquidMenu() {
  const head = $('#liquid-menu-head');
  const list = $('#liquid-menu-list');
  const widgets = $('#liquid-menu-widgets');
  const titleEl = $('#liquid-menu-title');
  const descEl = $('#liquid-menu-desc');
  const kickerEl = $('#lm-kicker-text');
  if (!head || !list) return;
  const u = state.user;
  let i = 0;
  const link = (opts) => menuLinkHtml({ ...opts, index: i++ });
  let html = '';

  if (u) {
    const st = u.stats || {};
    const rating = st.rating ?? 1000;
    const wins = st.wins ?? 0;
    const games = st.gamesPlayed ?? 0;
    const coins = u.coins ?? 0;
    head.innerHTML = `
      ${lmAvatarHtml(u)}
      <div class="lm-head-text">
        <div class="lm-head-name">${escapeHtml(u.username)}</div>
        <div class="lm-head-sub">${escapeHtml(t('rating'))} ${rating} · ${wins} / ${games}</div>
      </div>
      <div class="lm-head-chip">${coins} ◈</div>
    `;
    if (kickerEl) kickerEl.textContent = t('menu_kicker_user');
    if (titleEl) titleEl.innerHTML = t('menu_title_user');
    if (descEl) descEl.textContent = t('menu_desc_user');

    html += link({ action: 'play', label: t('play'), variant: 'primary' });
    const screens = [
      ['home', t('home'), t('nav_home')],
      ['friends', t('friends'), t('nav_friends')],
      ['tournaments', t('tournaments'), t('nav_tournaments')],
      ['shop', t('shop'), t('nav_shop')],
      ['profile', t('profile'), t('nav_profile')],
      ['settings', t('settings'), t('nav_settings')],
    ];
    for (const [key, label, meta] of screens) {
      html += link({
        action: `screen:${key}`,
        label,
        meta,
        current: state.view === 'app' && state.screen === key,
      });
    }
    html += link({ action: 'hero', label: t('hero_card'), meta: t('deck'), current: state.view === 'hero' });
    html += link({ action: 'logout', label: t('logout'), variant: 'danger' });

    if (widgets) {
      widgets.innerHTML = `
        <button type="button" class="lm-widget lm-widget--feature" data-menu-action="hero" style="--wi:0">
          <span class="lm-widget-top">
            <span class="lm-widget-kicker">${escapeHtml(t('deck'))}</span>
            <span class="lm-widget-go" aria-hidden="true">${LM_ARROW}</span>
          </span>
          <span class="lm-widget-title">${escapeHtml(t('hero_card'))}</span>
          <span class="lm-widget-sub">${escapeHtml(t('deck_sub'))}</span>
          ${lmCardsHtml()}
        </button>
        <div class="lm-widget-row">
          <button type="button" class="lm-widget lm-widget--stat" data-menu-action="screen:profile" style="--wi:1">
            <span class="lm-widget-kicker">${escapeHtml(t('rating'))}</span>
            <span class="lm-widget-value">${rating}</span>
            <span class="lm-widget-sub">${wins} / ${games}</span>
          </button>
          <button type="button" class="lm-widget lm-widget--stat" data-menu-action="screen:shop" style="--wi:2">
            <span class="lm-widget-kicker">${escapeHtml(t('balance'))}</span>
            <span class="lm-widget-value">${coins} <em>◈</em></span>
            <span class="lm-widget-sub">${escapeHtml(t('shop_style'))}</span>
          </button>
        </div>
        <button type="button" class="lm-widget lm-widget--strip" data-menu-action="screen:tournaments" style="--wi:3">
          <span class="lm-widget-strip-icon" aria-hidden="true">${menuIcon('tournaments')}</span>
          <span class="lm-widget-strip-text"><b>${escapeHtml(t('tournaments'))}</b><i>${escapeHtml(t('tournaments_sub'))}</i></span>
          <span class="lm-widget-go" aria-hidden="true">${LM_ARROW}</span>
        </button>`;
    }
  } else {
    head.innerHTML = `
      <div class="lm-avatar lm-avatar--guest" aria-hidden="true">♠</div>
      <div class="lm-head-text">
        <div class="lm-head-name">${escapeHtml(t('guest'))}</div>
        <div class="lm-head-sub">${escapeHtml(t('guest_sub'))}</div>
      </div>
    `;
    if (kickerEl) kickerEl.textContent = t('menu_kicker');
    if (titleEl) titleEl.innerHTML = t('menu_title');
    if (descEl) descEl.textContent = t('menu_desc');

    html += link({ action: 'login', label: t('login'), variant: 'primary' });
    html += link({ action: 'register', label: t('register'), meta: '1 min' });
    html += link({ action: 'demo:1', label: t('demo1'), meta: 'test123' });
    html += link({ action: 'demo:2', label: t('demo2'), meta: '2' });

    if (widgets) {
      widgets.innerHTML = `
        <button type="button" class="lm-widget lm-widget--feature" data-menu-action="hero" style="--wi:0">
          <span class="lm-widget-top">
            <span class="lm-widget-kicker">${escapeHtml(t('deck'))}</span>
            <span class="lm-widget-go" aria-hidden="true">${LM_ARROW}</span>
          </span>
          <span class="lm-widget-title">${escapeHtml(t('hero_card'))}</span>
          <span class="lm-widget-sub">${escapeHtml(t('deck_sub'))}</span>
          ${lmCardsHtml()}
        </button>
        <div class="lm-widget-row">
          <button type="button" class="lm-widget lm-widget--stat" data-menu-action="register" style="--wi:1">
            <span class="lm-widget-kicker">${escapeHtml(t('format'))}</span>
            <span class="lm-widget-value lm-widget-value--sm">24 · 36 · 52</span>
            <span class="lm-widget-sub">${escapeHtml(t('format_sub'))}</span>
          </button>
          <button type="button" class="lm-widget lm-widget--stat" data-menu-action="screen:tournaments" style="--wi:2">
            <span class="lm-widget-kicker">${escapeHtml(t('tournaments'))}</span>
            <span class="lm-widget-value lm-widget-value--sm">${escapeHtml(t('every_evening'))}</span>
            <span class="lm-widget-sub">${escapeHtml(t('prizes'))}</span>
          </button>
        </div>
        <button type="button" class="lm-widget lm-widget--strip" data-menu-action="demo:1" style="--wi:3">
          <span class="lm-widget-strip-icon" aria-hidden="true">${menuIcon('bolt')}</span>
          <span class="lm-widget-strip-text"><b>${escapeHtml(t('test_access'))}</b><i>${escapeHtml(t('test_access_sub'))}</i></span>
          <span class="lm-widget-go" aria-hidden="true">${LM_ARROW}</span>
        </button>`;
    }
  }
  list.innerHTML = html;
}

function setAuthTab(which = 'login') {
  $$('.auth-tab').forEach((t) => t.classList.toggle('active', t.dataset.authTab === which));
  const loginForm = $('#login-form');
  const regForm = $('#register-form');
  if (loginForm) loginForm.style.display = which === 'login' ? 'flex' : 'none';
  if (regForm) regForm.style.display = which === 'register' ? 'flex' : 'none';
  showFormError($('#login-error'), '');
  showFormError($('#register-error'), '');
}

function openAuth(tab = 'login') {
  setAuthTab(tab);
  if (state.view === 'hero') state.view = 'auth';
  const auth = $('#auth-screen');
  if (!auth) return;
  auth.classList.add('is-open');
  document.body.classList.add('auth-open', 'pill-hidden');
  window.DurakHero?.closeMenu();
  setTimeout(() => {
    const input = tab === 'register' ? $('#reg-username') : $('#login-username');
    try { input?.focus({ preventScroll: true }); } catch {}
  }, 420);
}

function closeAuth() {
  const auth = $('#auth-screen');
  if (auth) auth.classList.remove('is-open');
  document.body.classList.remove('auth-open');
  if (state.view === 'auth') {
    state.view = 'hero';
    $('#hero-screen')?.classList.add('is-active');
    $('#main-app').style.display = 'none';
    document.body.classList.remove('pill-hidden');
  } else if (state.view !== 'game') {
    document.body.classList.remove('pill-hidden');
  }
}

function equippedCardBackAsset() {
  const item = (state.shop?.items || []).find((i) => i.category === 'card_back' && i.equipped);
  return item?.asset || 'classic';
}

function syncHeroBackSkin() {
  const preview = state.preview;
  if (preview?.type === 'card_back') {
    const item = preview.items[preview.index];
    if (item) window.DurakHero?.setBackSkin(item.asset);
    return;
  }
  window.DurakHero?.setBackSkin(equippedCardBackAsset());
}

function renderPreviewBar() {
  const bar = $('#hero-preview-bar');
  if (!bar) return;
  const preview = state.preview;
  const visible = !!(preview && preview.type === 'card_back' && state.view === 'hero');
  bar.classList.toggle('is-visible', visible);
  bar.setAttribute('aria-hidden', visible ? 'false' : 'true');
  document.body.classList.toggle('preview-open', visible);
  if (!visible) return;
  const item = preview.items[preview.index];
  if (!item) return;
  $('#preview-skin-name').textContent = item.name || 'Рубашка';
  const status = $('#preview-skin-status');
  const action = $('#preview-action-btn');
  status.className = 'hero-preview-status';
  if (item.equipped) {
    status.textContent = 'Используется';
    status.classList.add('is-equipped');
    action.textContent = 'Используется';
    action.disabled = true;
    action.dataset.previewAction = 'none';
  } else if (item.owned) {
    status.textContent = 'В коллекции';
    status.classList.add('is-owned');
    action.textContent = 'Выбрать';
    action.disabled = false;
    action.dataset.previewAction = 'equip';
  } else {
    status.textContent = item.price ? `${item.price} ◈` : 'Бесплатно';
    status.classList.add('is-price');
    action.textContent = item.price ? `Купить · ${item.price} ◈` : 'Получить';
    action.disabled = false;
    action.dataset.previewAction = 'buy';
  }
  action.dataset.itemId = item.id;
}

function openCardBackPreview(itemId) {
  const backs = (state.shop?.items || []).filter((i) => i.category === 'card_back');
  if (!backs.length) return;
  let index = backs.findIndex((i) => i.id === itemId);
  if (index < 0) index = 0;
  state.preview = { type: 'card_back', items: backs, index, returnScreen: state.screen || 'shop' };
  showHero({ keepPreview: true });
  syncHeroBackSkin();
  renderPreviewBar();
}

function closePreview(returnToShop = true) {
  const ret = state.preview?.returnScreen || 'shop';
  state.preview = null;
  syncHeroBackSkin();
  renderPreviewBar();
  if (returnToShop) openApp(ret);
}

function stepPreview(dir) {
  const preview = state.preview;
  if (!preview || preview.type !== 'card_back') return;
  const len = preview.items.length;
  if (!len) return;
  preview.index = (preview.index + dir + len) % len;
  syncHeroBackSkin();
  renderPreviewBar();
}

function refreshPreviewItems() {
  const preview = state.preview;
  if (!preview || preview.type !== 'card_back') return;
  const backs = (state.shop?.items || []).filter((i) => i.category === 'card_back');
  if (!backs.length) return;
  const currentId = preview.items[preview.index]?.id;
  preview.items = backs;
  const idx = backs.findIndex((i) => i.id === currentId);
  preview.index = idx >= 0 ? idx : Math.min(preview.index, backs.length - 1);
  syncHeroBackSkin();
  renderPreviewBar();
}

function showHero({ keepPreview = false } = {}) {
  closeAuth();
  state.view = 'hero';
  if (!keepPreview && state.preview) { state.preview = null; }
  window.DurakHero?.closeMenu();
  $('#game-screen').style.display = 'none';
  $('#main-app').style.display = 'none';
  const hero = $('#hero-screen');
  hero?.classList.add('is-active');
  if (!keepPreview) {
    try { hero?.scrollTo({ top: 0, behavior: 'instant' }); } catch { if (hero) hero.scrollTop = 0; }
  }
  closeSidebarMobile();
  document.body.classList.remove('pill-hidden', 'auth-open', 'menu-open');
  renderLiquidMenu();
  syncHeroBackSkin();
  renderPreviewBar();
}

function openApp(screen = 'home') {
  if (!state.user) {
    openAuth('login');
    return;
  }
  closeAuth();
  state.view = 'app';
  if (state.preview) { state.preview = null; renderPreviewBar(); }
  window.DurakHero?.closeMenu();
  $('#hero-screen')?.classList.remove('is-active');
  $('#game-screen').style.display = 'none';
  $('#main-app').style.display = 'flex';
  document.body.classList.remove('pill-hidden', 'auth-open', 'menu-open');
  renderLiquidMenu();
  syncHeroBackSkin();
  setScreen(screen);
}

async function demoLogin(which) {
  const username = which === 1 ? 'TestPlayer1' : 'TestPlayer2';
  const password = 'test123';
  try {
    let data;
    try {
      data = await post('/api/auth/login', { username, password });
    } catch (e) {
      data = await post('/api/auth/register', { username, password });
    }
    state.user = data.user;
    if (data.token) setSessionToken(data.token);
    await afterAuth();
    toast(`Вы вошли как ${username}`, 'success');
  } catch (err) {
    toast(err.message || 'Не удалось войти в тестовый аккаунт', 'error');
  }
}

async function doLogout() {
  try { await post('/api/auth/logout', {}); } catch {}
  setSessionToken('');
  disconnectWs();
  state.user = null;
  state.roomState = null;
  lastFinishedMatchId = null;
  hideRoomModal();
  hideResultModal?.();
  showGameScreen(false);
  $('#main-app').style.display = 'none';
  renderLiquidMenu();
  showHero();
}

// =====================
// Events
// =====================
function bindEvents() {
  // Auth tabs
  $$('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => setAuthTab(tab.dataset.authTab));
  });
  // Auth sheet close
  $('#auth-close-btn')?.addEventListener('click', closeAuth);
  $('#auth-screen')?.addEventListener('pointerdown', (e) => {
    if (e.target === $('#auth-screen')) closeAuth();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('auth-open')) closeAuth();
  });

  // Liquid menu actions
  window.addEventListener('durak:menu-action', (e) => {
    const action = e.detail?.action || '';
    if (action === 'login') openAuth('login');
    else if (action === 'register') openAuth('register');
    else if (action === 'demo:1') demoLogin(1);
    else if (action === 'demo:2') demoLogin(2);
    else if (action === 'play') openApp('home');
    else if (action.startsWith('screen:')) openApp(action.slice(7));
    else if (action === 'hero') showHero();
    else if (action === 'logout') doLogout();
  });
  window.addEventListener('durak:menu-opened', () => renderLiquidMenu());

  // Login
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError($('#login-error'), '');
    const username = $('#login-username').value.trim();
    const password = $('#login-password').value;
    const btn = $('#login-submit');
    btn.disabled = true;
    try {
      const data = await post('/api/auth/login', { username, password });
      state.user = data.user;
      if (data.token) setSessionToken(data.token);
      await afterAuth();
    } catch (err) {
      showFormError($('#login-error'), err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Register
  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError($('#register-error'), '');
    const username = $('#reg-username').value.trim();
    const password = $('#reg-password').value;
    const password2 = $('#reg-password2').value;
    if (password !== password2) {
      showFormError($('#register-error'), 'Пароли не совпадают.');
      return;
    }
    const btn = $('#register-submit');
    btn.disabled = true;
    try {
      const data = await post('/api/auth/register', { username, password });
      state.user = data.user;
      if (data.token) setSessionToken(data.token);
      await afterAuth();
    } catch (err) {
      showFormError($('#register-error'), err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Demo quick login (temporary)
  $('#demo-login-1')?.addEventListener('click', () => demoLogin(1));
  $('#demo-login-2')?.addEventListener('click', () => demoLogin(2));

  // Logout
  $('#btn-logout')?.addEventListener('click', doLogout);

  // Nav
  $$('.nav-item[data-screen]').forEach(btn => {
    btn.addEventListener('click', () => setScreen(btn.dataset.screen));
  });
  $$('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => setScreen(btn.dataset.goto));
  });

  // Mobile menu (legacy hamburger — the global pill now owns navigation)
  $('#mobile-menu-btn')?.addEventListener('click', openSidebarMobile);

  // Notifications
  $('#btn-notifications').addEventListener('click', async (e) => {
    e.stopPropagation();
    await openNotifications();
  });
  document.addEventListener('click', (e) => {
    const panel = $('#notif-panel');
    if (panel.style.display === 'block' && !panel.contains(e.target) && e.target !== $('#btn-notifications')) {
      panel.style.display = 'none';
    }
  });
  $('#btn-read-all-notifs').addEventListener('click', async () => {
    try {
      await post('/api/notifications/read', { all: true });
      await loadNotifications();
    } catch {}
  });
  $('#notif-panel-list').addEventListener('click', async (e) => {
    const item = e.target.closest('[data-notif-id]');
    if (!item) return;
    const id = Number(item.dataset.notifId);
    try { await post('/api/notifications/read', { id }); } catch {}
    // handle action
    const notif = state.notifications.find(n => n.id === id);
    if (notif && notif.data && notif.data.roomCode) {
      joinRoomByCode(notif.data.roomCode);
      $('#notif-panel').style.display = 'none';
    }
    loadNotifications();
  });

  // Home buttons
  $('#btn-quick-match').addEventListener('click', () => openModal('quick-match-modal'));
  $('#btn-create-room').addEventListener('click', () => openModal('create-room-modal'));
  $('#btn-join-room').addEventListener('click', () => openModal('join-room-modal'));
  $('#btn-refresh-rooms').addEventListener('click', loadRooms);

  // Rooms list join
  $('#rooms-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-join-room]');
    if (btn) joinRoomByCode(btn.dataset.joinRoom);
  });

  // Create room modal
  $('#create-room-close').addEventListener('click', () => closeModal('create-room-modal'));
  $('#create-room-cancel').addEventListener('click', () => closeModal('create-room-modal'));
  $('#create-room-submit').addEventListener('click', submitCreateRoom);
  setupOptionCards('#create-mode-options');
  setupSegmented('#create-deck-options');
  setupSegmented('#create-players-options');

  // Join room modal
  $('#join-room-close').addEventListener('click', () => closeModal('join-room-modal'));
  $('#join-room-cancel').addEventListener('click', () => closeModal('join-room-modal'));
  $('#join-room-submit').addEventListener('click', submitJoinRoom);
  $('#join-room-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitJoinRoom(); });

  // Quick match modal
  $('#quick-match-close').addEventListener('click', () => { cancelQuickMatch(); closeModal('quick-match-modal'); });
  $('#quick-match-cancel').addEventListener('click', () => { cancelQuickMatch(); closeModal('quick-match-modal'); });
  $('#quick-match-submit').addEventListener('click', submitQuickMatch);

  // Room modal
  $('#room-modal-close').addEventListener('click', () => { wsSend('room_leave'); hideRoomModal(); });
  $('#btn-room-leave').addEventListener('click', () => { wsSend('room_leave'); hideRoomModal(); });
  $('#btn-room-ready').addEventListener('click', () => {
    const room = state.roomState?.room;
    if (!room) return;
    const me = room.players.find(p => p.id === state.user?.id);
    wsSend('room_ready', { ready: !(me && me.ready) });
  });
  $('#btn-room-start').addEventListener('click', () => { wsSend('room_start'); });
  $('#btn-copy-room-code').addEventListener('click', async () => {
    const code = $('#room-code-display').textContent.trim();
    try { await navigator.clipboard.writeText(code); toast('Код скопирован', 'success'); }
    catch { toast('Не удалось скопировать', 'error'); }
  });

  // Sound toggle (game topbar)
  $('#btn-game-sound')?.addEventListener('click', () => {
    const off = toggleMuted();
    syncSoundButton();
    if (!off) playSound('click');
    toast(off ? 'Звук выключен' : 'Звук включён', 'success');
  });

  // Leave game
  $('#btn-leave-game').addEventListener('click', () => {
    hideResultModal();
    wsSend('room_leave');
    showGameScreen(false);
    setScreen('home');
    loadHome();
  });

  // Result modal
  $('#result-close').addEventListener('click', () => {
    hideResultModal();
    wsSend('room_leave');
    showGameScreen(false);
    setScreen('home');
    loadHome();
  });
  $('#result-again').addEventListener('click', () => {
    hideResultModal();
    wsSend('room_leave');
    showGameScreen(false);
    openModal('quick-match-modal');
    loadHome();
  });

  // Game table clicks (delegation)
  $('#hand-cards').addEventListener('click', (e) => {
    // ignore click if it was a drag
    if (e.target.closest('[data-hand-card]') && window.__lastDragAt && Date.now() - window.__lastDragAt < 400) return;
    const cardEl = e.target.closest('[data-hand-card]');
    if (!cardEl) return;
    handleHandCardClick(cardEl.dataset.handCard);
  });
  $('#table-play-area').addEventListener('click', (e) => {
    const target = e.target.closest('[data-defend-target]');
    if (target) {
      handleDefendTargetClick(target.dataset.defendTarget);
      return;
    }
  });

  // Friends
  $('#btn-add-friend').addEventListener('click', submitAddFriend);
  $('#friend-search-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitAddFriend(); });
  $('#friends-list').addEventListener('click', onFriendsListClick);
  $('#friend-requests-in').addEventListener('click', onFriendRequestsClick);

  // Tournaments
  $('#tournament-filter').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tfilter]');
    if (!btn) return;
    state.tournamentFilter = btn.dataset.tfilter;
    $$('#tournament-filter .segmented-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderTournaments();
  });
  $('#tournaments-list').addEventListener('click', async (e) => {
    const join = e.target.closest('[data-join-tournament]');
    const leave = e.target.closest('[data-leave-tournament]');
    try {
      if (join) { await post('/api/tournaments/join', { tournamentId: Number(join.dataset.joinTournament) }); toast('Вы записаны на турнир', 'success'); loadTournaments(); }
      if (leave) { await post('/api/tournaments/leave', { tournamentId: Number(leave.dataset.leaveTournament) }); toast('Вы покинули турнир'); loadTournaments(); }
    } catch (err) { toast(err.message, 'error'); }
  });

  // Shop
  $('#shop-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-shop-cat]');
    if (!btn) return;
    state.shopCategory = btn.dataset.shopCat;
    $$('.shop-tab').forEach(t => t.classList.toggle('active', t === btn));
    renderShop();
  });
  $('#shop-grid').addEventListener('click', async (e) => {
    const buy = e.target.closest('[data-buy-item]');
    const equip = e.target.closest('[data-equip-item]');
    const preview = e.target.closest('[data-preview-item]');
    try {
      if (buy) {
        const data = await post('/api/shop/buy', { itemId: buy.dataset.buyItem });
        toast('Покупка оформлена', 'success');
        state.user.coins = data.coins;
        await loadShop();
        renderUser();
        refreshPreviewItems();
      } else if (equip) {
        const data = await post('/api/shop/equip', { itemId: equip.dataset.equipItem });
        if (data.user) state.user = { ...state.user, ...data.user };
        if (data.settings) state.settings = data.settings;
        toast('Предмет применён', 'success');
        await loadShop();
        renderUser();
        renderTableTheme();
        refreshPreviewItems();
      } else if (preview) {
        openCardBackPreview(preview.dataset.previewItem);
      }
    } catch (err) { toast(err.message, 'error'); }
  });
  $('#shop-grid').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const preview = e.target.closest('[data-preview-item]');
    if (!preview) return;
    e.preventDefault();
    openCardBackPreview(preview.dataset.previewItem);
  });



  // Tutorial reveal + training
  function initTutorialScene() {
    const scene = $('#tutorial-scene');
    if (!scene) return;
    const root = $('#hero-screen');

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          scene.classList.add('is-visible');
          updateBodyReveal();
        } else {
          scene.classList.remove('is-visible');
          scene.classList.remove('show-body');
        }
      });
    }, { root: root || null, threshold: 0.12 });
    io.observe(scene);

    function updateBodyReveal() {
      if (!scene.classList.contains('is-visible')) return;
      const rect = scene.getBoundingClientRect();
      const rootRect = root ? root.getBoundingClientRect() : { top: 0, height: window.innerHeight };
      const total = Math.max(1, rect.height - rootRect.height);
      const scrolled = Math.min(total, Math.max(0, rootRect.top - rect.top));
      const progress = scrolled / total;
      // heading shows first; body crawls out as user scrolls into the section
      if (progress > 0.10) scene.classList.add('show-body');
      else scene.classList.remove('show-body');
    }

    root?.addEventListener('scroll', updateBodyReveal, { passive: true });
    window.addEventListener('resize', updateBodyReveal);
    updateBodyReveal();

    $('#btn-training-start')?.addEventListener('click', async () => {
      const btn = $('#btn-training-start');
      if (btn) btn.disabled = true;
      try {
        await startTraining();
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
  initTutorialScene();

  // Scroll table scene
  function initTableScene() {
    const scene = $('#table-scene');
    const stage = $('#scene-stage');
    if (!scene || !stage) return;

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Prepare arrow draw animation
    $$('.scene-arrow-path', scene).forEach((p) => {
      try {
        const len = p.getTotalLength();
        p.style.strokeDasharray = String(len);
        p.style.strokeDashoffset = String(len);
      } catch {}
    });

    function showScene() {
      if (scene.classList.contains('is-visible')) return;
      scene.classList.add('is-visible');
      $$('.scene-arrow-path', scene).forEach((p) => {
        p.style.transition = 'none';
        p.style.strokeDashoffset = p.style.strokeDasharray || '1';
      });
      // force reflow then animate
      void scene.offsetWidth;
      $$('.scene-arrow-path', scene).forEach((p) => {
        const key = p.dataset.sceneArrow;
        const delay = ({ mode: 0.35, accessories: 0.6, lang: 0.85, table: 0.52, poker: 0.68 })[key] || 0.4;
        p.style.transition = `stroke-dashoffset ${reduceMotion ? 0.01 : 1.1}s cubic-bezier(0.22, 1, 0.36, 1) ${reduceMotion ? 0 : delay}s, opacity 0.3s ease`;
        p.style.strokeDashoffset = '0';
      });
    }

    function hideScene() {
      if (!scene.classList.contains('is-visible')) return;
      scene.classList.remove('is-visible');
      closeLangWidget();
      $$('.scene-arrow-path', scene).forEach((p) => {
        p.style.transition = 'none';
        p.style.strokeDashoffset = p.style.strokeDasharray || '1';
      });
    }

    const root = $('#hero-screen');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) showScene();
        else hideScene();
      });
    }, { root: root || null, threshold: 0.18 });
    io.observe(stage);

    // If user scrolls fully above the scene, reset so it can replay.
    root?.addEventListener('scroll', () => {
      if (!scene.classList.contains('is-visible')) return;
      const r = stage.getBoundingClientRect();
      const rootRect = root.getBoundingClientRect();
      const above = r.bottom < rootRect.top + 40;
      const below = r.top > rootRect.bottom - 40;
      if (above || below) hideScene();
    }, { passive: true });

    function setHot(key, on) {
      if (!key) return;
      scene.querySelectorAll(`[data-scene-target="${CSS.escape(key)}"]`).forEach((el) => el.classList.toggle('is-hot', on));
      const arrow = scene.querySelector(`[data-scene-arrow="${CSS.escape(key)}"]`);
      if (arrow) arrow.classList.toggle('is-hot', on);
    }

    scene.querySelectorAll('[data-scene-target]').forEach((el) => {
      const key = el.getAttribute('data-scene-target');
      el.addEventListener('mouseenter', () => setHot(key, true));
      el.addEventListener('mouseleave', () => setHot(key, false));
      el.addEventListener('focus', () => setHot(key, true));
      el.addEventListener('blur', () => setHot(key, false));
    });

    const langWidget = $('#scene-lang-widget');
    function syncLangWidget() {
      const current = localStorage.getItem('durak_lang') || state.settings?.language || 'ru';
      $$('.scene-lang-option', langWidget || undefined).forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.lang === current);
      });
      const cur = document.getElementById('scene-lang-current');
      if (cur) cur.textContent = (current || 'ru').toUpperCase();
    }
    function openLangWidget() {
      if (!langWidget) { document.getElementById('scene-phone-wrap')?.scrollIntoView({block:'center',behavior:'smooth'}); return; }
      syncLangWidget();
      langWidget.classList.add('is-open');
      langWidget.setAttribute('aria-hidden', 'false');
    }
    function closeLangWidget() {
      if (!langWidget) return;
      langWidget.classList.remove('is-open');
      langWidget.setAttribute('aria-hidden', 'true');
    }
    function toggleLangWidget() {
      if (!langWidget) return;
      if (langWidget?.classList.contains('is-open')) closeLangWidget();
      else openLangWidget();
    }
    langWidget?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-lang]');
      if (!btn) return;
      const lang = btn.dataset.lang;
      if (state.settings) state.settings.language = lang;
      applyLang(lang);
      const sel = $('#setting-language');
      if (sel) sel.value = lang;
      syncLangWidget();
      closeLangWidget();
      try {
        if (state.user) await post('/api/settings', { ...(state.settings || {}), language: lang });
      } catch {}
      const names = { ru:'Русский', en:'English', uk:'Українська', no:'Norsk', es:'Español' };
      toast(`${t('lang_toast')}: ${names[lang] || lang}`, 'success');
    });
    document.addEventListener('click', (e) => {
      if (!langWidget?.classList.contains('is-open')) return;
      if (e.target.closest('#scene-lang-widget') || e.target.closest('[data-scene-action="lang"]')) return;
      closeLangWidget();
    });

    async function handleSceneAction(action) {
      if (action === 'mode') {
        if (!state.user) { openAuth('login'); return; }
        openApp('home');
        setTimeout(() => { openModal('quick-match-modal'); }, 220);
      } else if (action === 'table') {
        if (!state.user) { openAuth('login'); return; }
        state.shopCategory = 'table';
        openApp('shop');
        setTimeout(() => {
          $$('.shop-tab').forEach(t => t.classList.toggle('active', t.dataset.shopCat === 'table'));
          renderShop();
        }, 60);
      } else if (action === 'poker') {
        toast('Покер скоро появится. Без реальных ставок.', 'success');
      } else if (action === 'accessories') {
        if (!state.user) { openAuth('login'); return; }
        state.shopCategory = 'card_back';
        openApp('shop');
        setTimeout(() => {
          $$('.shop-tab').forEach(t => t.classList.toggle('active', t.dataset.shopCat === 'card_back'));
          renderShop();
        }, 60);
      } else if (action === 'lang') {
        toggleLangWidget();
      }
    }

    scene.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-scene-action]');
      if (!btn) return;
      handleSceneAction(btn.dataset.sceneAction);
    });
  }
  function initCardHouse3() {
    const H = 220;
    const stage = document.getElementById('ch3-stage');
    const scene = document.getElementById('ch3-scene');
    if (!stage || !scene) return;
    const rx = -18, ry = 65;
    const faces = {
      front: '<div class="ch3-side ch3-back"></div><div class="ch3-side ch3-ace ch3-flip">♥</div>',
      rear:  '<div class="ch3-side ch3-ace">♥</div><div class="ch3-side ch3-back ch3-flip"></div>',
      flat:  '<div class="ch3-side ch3-back"></div><div class="ch3-side ch3-back ch3-flip"></div>'
    };
    const cards = [];
    function add(type, level, i) {
      const el = document.createElement('div');
      el.className = 'ch3-card';
      el.innerHTML = faces[type];
      scene.appendChild(el);
      cards.push({el, type, level, i});
    }
    [3, 2, 1].forEach((n, level) => {
      for (let i = 0; i < n; i++) { add('front', level, i); add('rear', level, i); }
      for (let i = 0; i < n - 1; i++) add('flat', level, i);
    });

    function draw() {
      const a = 30, rad = a * Math.PI / 180;
      const h = H * Math.cos(rad);
      const w = 2 * H * Math.sin(rad);
      for (const {el, type, level, i} of cards) {
        const n = 3 - level;
        const top = 1.5 * h - (level + 1) * h;
        if (type === 'flat') {
          const z = (i - (n - 2) / 2) * w;
          el.style.height = w + 'px';
          el.style.top = -w / 2 + 'px';
          el.style.transformOrigin = '50% 50%';
          el.style.transform = `translate3d(0,${top}px,${z}px) rotateX(90deg)`;
        } else {
          const z = (i - (n - 1) / 2) * w;
          el.style.height = H + 'px';
          el.style.top = '0px';
          el.style.transformOrigin = '50% 0';
          el.style.transform = `translate3d(0,${top}px,${z}px) rotateX(${type === 'front' ? a : -a}deg)`;
        }
      }
      const floor = document.getElementById('ch3-floor');
      if (floor) floor.style.transform = `translateY(${1.5 * h}px) rotateX(90deg) scale(2.2)`;
      const s = Math.min(0.9, stage.clientWidth / 700);
      scene.style.transform = `scale3d(${s},${s},${s}) rotateX(${rx}deg) rotateY(${ry}deg)`;
    }

    function build() {
      let step = -1, prev = '';
      for (const {el, type, level, i} of cards) {
        const key = type === 'flat' ? `f${level}-${i}` : `h${level}-${i}`;
        if (key !== prev) { step++; prev = key; }
        el.getAnimations().forEach(x => x.cancel());
        const end = el.style.transform;
        el.animate(
          [{transform: `translateY(-350px) ${end}`, visibility: 'hidden'},
           {transform: end, visibility: 'visible'}],
          {duration: 600, delay: step * 450, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards'}
        );
      }
    }

    draw();
    // replay on scroll into view
    const section = document.getElementById('table-scene');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) build();
      });
    }, { root: document.getElementById('hero-screen') || null, threshold: 0.2 });
    if (section) io.observe(section);
    window.addEventListener('resize', () => { draw(); });
  }

  function initScenePhone(){
    const wrap = document.getElementById('scene-phone-wrap');
    if(!wrap) return;
    const phone = document.getElementById('scene-phone');
    if(phone && !phone.dataset.built){
      for (let z = 0; z > -18; z--) {
        const layer = document.createElement('div');
        layer.className = 'sp-layer';
        layer.style.transform = `translateZ(${z}px)`;
        phone.prepend(layer);
      }
      phone.dataset.built = '1';
    }
    const buttons = wrap.querySelectorAll('.sp-list button[data-lang]');
    function sync(){
      const lang = localStorage.getItem('durak_lang') || 'ru';
      buttons.forEach(b => b.setAttribute('aria-checked', b.dataset.lang === lang ? 'true' : 'false'));
    }
    buttons.forEach(btn => btn.addEventListener('click', () => {
      applyLang(btn.dataset.lang);
      sync();
    }));
    window.addEventListener('durak:lang', sync);
    sync();
  }

  initScenePhone();
  initCardHouse3();
  initTableScene();
  const heroScroll = $('#hero-screen');
  const scrollHint = document.querySelector('.hero-scroll-hint');
  heroScroll?.addEventListener('scroll', () => {
    if (!scrollHint) return;
    scrollHint.style.opacity = heroScroll.scrollTop > 40 ? '0' : '';
  }, { passive: true });


  applyLang(getLang());
  // Hero preview bar
  $('#preview-prev')?.addEventListener('click', () => stepPreview(-1));
  $('#preview-next')?.addEventListener('click', () => stepPreview(1));
  $('#preview-close-btn')?.addEventListener('click', () => closePreview(true));
  $('#preview-action-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const itemId = btn.dataset.itemId;
    const action = btn.dataset.previewAction;
    if (!itemId || !action || action === 'none') return;
    btn.disabled = true;
    try {
      if (action === 'buy') {
        const data = await post('/api/shop/buy', { itemId });
        state.user.coins = data.coins;
        toast('Покупка оформлена', 'success');
      } else if (action === 'equip') {
        const data = await post('/api/shop/equip', { itemId });
        if (data.user) state.user = { ...state.user, ...data.user };
        if (data.settings) state.settings = data.settings;
        toast('Рубашка выбрана', 'success');
        renderTableTheme();
      }
      await loadShop();
      renderUser();
      refreshPreviewItems();
    } catch (err) {
      toast(err.message, 'error');
      renderPreviewBar();
    }
  });

  // Profile
  $('#btn-save-profile').addEventListener('click', saveProfile);
  $('#avatar-file-input').addEventListener('change', uploadAvatar);

  // Settings
  $('#setting-sound').addEventListener('input', (e) => $('#setting-sound-val').textContent = e.target.value);
  $('#setting-music').addEventListener('input', (e) => $('#setting-music-val').textContent = e.target.value);
  $('#btn-save-settings').addEventListener('click', saveSettings);

  // Close modals on overlay click
  $$('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        // don't auto-close room modal or result modal by accident
        if (overlay.id === 'room-modal') return;
        if (overlay.id === 'result-modal') return;
        overlay.classList.remove('visible');
        overlay.style.display = 'none';
      }
    });
  });
}

// =====================
// Modal helpers
// =====================
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('visible');
  el.style.display = 'flex';
  // clear feedbacks
  el.querySelectorAll('.form-feedback').forEach(clearFeedback);
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('visible');
  el.style.display = 'none';
}

function setupOptionCards(containerSelector) {
  const container = $(containerSelector);
  if (!container) return;
  container.addEventListener('click', (e) => {
    const card = e.target.closest('.option-card');
    if (!card) return;
    container.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = true;
  });
}
function setupSegmented(containerSelector) {
  const container = $(containerSelector);
  if (!container) return;
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.segmented-btn');
    if (!btn) return;
    container.querySelectorAll('.segmented-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const radio = btn.querySelector('input[type="radio"]');
    if (radio) radio.checked = true;
  });
}

// =====================
// Room actions
// =====================
function submitCreateRoom() {
  const mode = document.querySelector('input[name="create-mode"]:checked')?.value || 'podkidnoy';
  const deckSize = Number(document.querySelector('input[name="create-deck"]:checked')?.value || 36);
  const maxPlayers = Number(document.querySelector('input[name="create-players"]:checked')?.value || 4);
  const isPrivate = $('#create-private').checked;
  clearFeedback($('#create-room-feedback'));
  wsSend('room_create', { settings: { mode, deckSize, maxPlayers, private: isPrivate } });
  closeModal('create-room-modal');
}

function joinRoomByCode(code) {
  if (!code) return;
  wsSend('room_join', { code: String(code).trim().toUpperCase() });
}

function submitJoinRoom() {
  const code = $('#join-room-code').value.trim().toUpperCase();
  const fb = $('#join-room-feedback');
  clearFeedback(fb);
  if (!code) { showFeedback(fb, 'Введите код комнаты.', 'error'); return; }
  joinRoomByCode(code);
  closeModal('join-room-modal');
  $('#join-room-code').value = '';
}

function submitQuickMatch() {
  const mode = $('#qm-mode').value;
  const deckSize = Number($('#qm-deck').value);
  const playersWanted = Number($('#qm-players').value);
  $('#quick-match-feedback').className = 'form-feedback';
  wsSend('quick_match', { prefs: { mode, deckSize, playersWanted } });
  $('#quick-match-status').style.display = 'flex';
  $('#quick-match-submit').disabled = true;
  $('#quick-match-submit').textContent = 'Поиск...';
}

function cancelQuickMatch() {
  if (state.quickMatchPending) wsSend('quick_match_cancel', {});
  state.quickMatchPending = false;
  updateQuickMatchUI();
}

function updateQuickMatchUI() {
  const pending = state.quickMatchPending;
  $('#quick-match-status').style.display = pending ? 'flex' : 'none';
  $('#quick-match-submit').disabled = pending;
  $('#quick-match-submit').textContent = pending ? 'Поиск...' : 'Найти игру';
}

// =====================
// Friend actions
// =====================
async function submitAddFriend() {
  const input = $('#friend-search-input');
  const fb = $('#friend-feedback');
  clearFeedback(fb);
  const query = input.value.trim();
  if (!query) { showFeedback(fb, 'Введите имя или ID.', 'error'); return; }
  try {
    const data = await post('/api/friends/request', { query });
    showFeedback(fb, data.accepted ? 'Заявка принята, вы теперь друзья!' : 'Заявка отправлена.', 'success');
    input.value = '';
    await loadFriends();
  } catch (err) {
    showFeedback(fb, err.message, 'error');
  }
}

async function onFriendsListClick(e) {
  const invite = e.target.closest('[data-invite-friend]');
  const remove = e.target.closest('[data-remove-friend]');
  try {
    if (invite) {
      const friendId = Number(invite.dataset.inviteFriend);
      const room = state.roomState?.room;
      if (!room) {
        // create a quick room then invite
        toast('Сначала создайте комнату, чтобы пригласить друга.', 'error');
        openModal('create-room-modal');
        return;
      }
      wsSend('invite_friend', { friendId });
    }
    if (remove) {
      const friendId = Number(remove.dataset.removeFriend);
      if (!confirm('Удалить из друзей?')) return;
      await post('/api/friends/remove', { friendId });
      await loadFriends();
      toast('Друг удалён');
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function onFriendRequestsClick(e) {
  const accept = e.target.closest('[data-accept-request]');
  const decline = e.target.closest('[data-decline-request]');
  try {
    if (accept) {
      await post('/api/friends/respond', { requestId: Number(accept.dataset.acceptRequest), accept: true });
      toast('Заявка принята', 'success');
      await loadFriends();
    }
    if (decline) {
      await post('/api/friends/respond', { requestId: Number(decline.dataset.declineRequest), accept: false });
      await loadFriends();
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

// =====================
// Profile / Settings
// =====================
async function saveProfile() {
  const fb = $('#profile-feedback');
  clearFeedback(fb);
  const username = $('#profile-edit-username').value.trim();
  const bio = $('#profile-edit-bio').value.trim();
  try {
    const data = await post('/api/profile/update', { username, bio });
    if (data.user) state.user = { ...state.user, ...data.user };
    showFeedback(fb, 'Профиль сохранён.', 'success');
    renderUser();
    renderProfile();
  } catch (err) {
    showFeedback(fb, err.message, 'error');
  }
}

async function uploadAvatar(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const fb = $('#profile-feedback');
  clearFeedback(fb);
  if (file.size > 1024 * 1024) {
    showFeedback(fb, 'Файл слишком большой (макс. 1 МБ).', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const dataUrl = String(reader.result);
      const data = await post('/api/profile/avatar-upload', { dataUrl });
      if (data.user) state.user = { ...state.user, ...data.user };
      showFeedback(fb, 'Аватар обновлён.', 'success');
      renderUser();
      renderProfile();
    } catch (err) {
      showFeedback(fb, err.message, 'error');
    }
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

async function saveSettings() {
  const fb = $('#settings-feedback');
  clearFeedback(fb);
  const payload = {
    soundVolume: Number($('#setting-sound').value),
    musicVolume: Number($('#setting-music').value),
    animations: $('#setting-animations').checked,
    language: $('#setting-language').value,
    notifyFriendRequests: $('#setting-notify-friends').checked,
    notifyInvites: $('#setting-notify-invites').checked,
    notifyTournaments: $('#setting-notify-tournaments').checked,
    tableTheme: $('#setting-table-theme').value,
  };
  try {
    const data = await post('/api/settings', payload);
    state.settings = data.settings;
    showFeedback(fb, 'Настройки сохранены.', 'success');
    renderTableTheme();
    syncSoundButton();
    onSettingsChanged();
  } catch (err) {
    showFeedback(fb, err.message, 'error');
  }
}

// =====================
// Init
// =====================
async function refreshMe() {
  try {
    const data = await get('/api/me');
    if (!data.user) return false;
    state.user = data.user;
    state.settings = data.settings;
    state.unreadNotifications = data.unreadNotifications || 0;
    return true;
  } catch {
    return false;
  }
}

async function afterAuth() {
  closeAuth();
  state.view = 'app';
  window.DurakHero?.closeMenu();
  $('#hero-screen')?.classList.remove('is-active');
  $('#game-screen').style.display = 'none';
  $('#auth-screen').classList.remove('is-open');
  document.body.classList.remove('pill-hidden', 'auth-open', 'menu-open');
  $('#main-app').style.display = 'flex';
  connectWs();
  renderUser();
  renderTableTheme();
  renderLiquidMenu();
  setScreen('home');
  await loadFriends();
}

let pendingTraining = null;

function waitForWsOpen(timeoutMs = 6000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (state.ws && state.ws.readyState === 1) return resolve(true);
      if (Date.now() - started > timeoutMs) return resolve(false);
      setTimeout(tick, 100);
    };
    tick();
  });
}

async function ensureDemoLogin(which) {
  const username = which === 2 ? 'TestPlayer2' : 'TestPlayer1';
  const password = 'test123';
  let data;
  try {
    data = await post('/api/auth/login', { username, password });
  } catch (e) {
    data = await post('/api/auth/register', { username, password });
  }
  state.user = data.user;
  if (data.token) {
    sessionStorage.setItem('durak_token', data.token);
  }
  renderUser();
  renderTableTheme();
  connectWs();
  await waitForWsOpen();
  return data.user;
}

async function startTraining() {
  if (!state.user) {
    await ensureDemoLogin(1);
  } else {
    connectWs();
    await waitForWsOpen();
  }
  pendingTraining = { role: 'host' };
  wsSend('room_create', { settings: { mode: 'podkidnoy', deckSize: 36, maxPlayers: 2, private: true } });
  toast(t('training_start') + '…', 'success');
}

async function handleTrainingJoinParam() {
  const params = new URLSearchParams(location.search);
  const code = (params.get('code') || '').trim().toUpperCase();
  const joinDemo = params.get('join_demo');
  if (!code || joinDemo !== '2') return false;
  pendingTraining = { role: 'join', code, readySent: false };
  await ensureDemoLogin(2);
  // small wait for hello/state
  setTimeout(() => {
    wsSend('room_join', { code });
    toast('TestPlayer2: ' + code, 'success');
  }, 500);
  // clean URL
  try {
    const url = new URL(location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('join_demo');
    history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {}
  return true;
}

async function init() {
  bindEvents();
  setupDragAndDrop();
  initSfx({ getSettings: () => state.settings || {} });
  // Telegram Mini App
  try {
    const tg = window.Telegram?.WebApp;
    if (tg) { tg.ready(); tg.expand(); }
  } catch {}
  syncSoundButton();
  window.DurakHero?.init?.();
  // The 3D card is always the landing screen; the session is restored quietly.
  showHero();
  const trainingJoin = await handleTrainingJoinParam();
  if (!trainingJoin) {
    const ok = await refreshMe();
    if (ok) {
      renderUser();
      renderTableTheme();
      connectWs();
    }
  }
  renderLiquidMenu();
}

// Close quick match modal when game starts
const _handleRoomState2 = handleRoomState;
handleRoomState = function(roomState) {
  _handleRoomState2(roomState);
  if (roomState && roomState.room && roomState.room.status !== 'lobby') {
    // match started
    state.quickMatchPending = false;
    updateQuickMatchUI();
    closeModal('quick-match-modal');
    closeModal('create-room-modal');
    closeModal('join-room-modal');
  }
  if (roomState && roomState.room && roomState.room.status === 'lobby') {
    // joined a room (possibly from quick match)
    if (state.quickMatchPending) {
      // still waiting for more players
    }
  }

  // Training: when host room is created, open second tab as demo2
  try {
    const room = roomState?.room;
    if (pendingTraining?.role === 'host' && room && room.status === 'lobby' && room.hostId === state.user?.id) {
      const me = room.players?.find(p => p.id === state.user?.id);
      if (me && !me.ready && !pendingTraining.hostReadySent) {
        pendingTraining.hostReadySent = true;
        wsSend('room_ready', { ready: true });
      }
    }
    if (pendingTraining?.role === 'host' && room && room.status === 'lobby' && room.hostId === state.user?.id && room.players?.length === 1) {
      pendingTraining.opened = true;
      pendingTraining.role = 'host-opened';
      const code = room.id;
      const url = new URL(location.href);
      url.searchParams.set('join_demo', '2');
      url.searchParams.set('code', code);
      window.open(url.toString(), '_blank');
      toast('Откройте вторую вкладку (TestPlayer2) и начните игру.', 'success');
    }
    // auto-ready for the second training tab
    if (pendingTraining?.role === 'join' && room && room.status === 'lobby' && !pendingTraining.readySent) {
      const me = room.players?.find(p => p.id === state.user?.id);
      if (me && !me.ready) {
        pendingTraining.readySent = true;
        wsSend('room_ready', { ready: true });
      }
    }
    // auto-start when host sees both ready
    if (pendingTraining?.role === 'host-opened' && room && room.status === 'lobby' && room.hostId === state.user?.id) {
      const allReady = room.players?.length >= 2 && room.players.every(p => p.ready);
      if (allReady && !pendingTraining.started) {
        pendingTraining.started = true;
        setTimeout(() => wsSend('room_start'), 400);
      }
    }
  } catch (e) {
    console.error('training open error', e);
  }
};

init();

// =====================
// Card shake / drag
// =====================
function shakeCard(cardId) {
  const el = document.querySelector(`[data-hand-card="${CSS.escape(cardId)}"]`);
  if (!el) return;
  el.classList.remove('card-shake');
  // force reflow
  void el.offsetWidth;
  el.classList.add('card-shake');
}

let dragState = null;

function setupDragAndDrop() {
  const hand = document.getElementById('hand-cards');
  if (!hand) return;

  hand.addEventListener('pointerdown', (e) => {
    const cardEl = e.target.closest('[data-hand-card]');
    if (!cardEl) return;
    if (e.button !== 0) return;
    const cardId = cardEl.dataset.handCard;
    dragState = {
      cardId,
      cardEl,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghost: null,
      pointerId: e.pointerId,
    };
    cardEl.setPointerCapture(e.pointerId);
  });

  hand.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.dragging) {
      if (Math.sqrt(dx*dx + dy*dy) < 10) return;
      dragState.dragging = true;
      dragState.cardEl.classList.add('dragging');
      // create ghost
      const rect = dragState.cardEl.getBoundingClientRect();
      const ghost = dragState.cardEl.cloneNode(true);
      ghost.className = 'playing-card drag-ghost';
      ghost.style.position = 'fixed';
      ghost.style.left = rect.left + 'px';
      ghost.style.top = rect.top + 'px';
      ghost.style.setProperty('width', rect.width + 'px', 'important');
      ghost.style.setProperty('height', rect.height + 'px', 'important');
      ghost.style.margin = '0';
      ghost.style.transform = 'scale(1.05) rotate(-2deg)';
      ghost.style.zIndex = '2000';
      ghost.style.pointerEvents = 'none';
      ghost.style.transition = 'transform 0.08s linear';
      document.body.appendChild(ghost);
      dragState.ghost = ghost;
      dragState.offsetX = e.clientX - rect.left;
      dragState.offsetY = e.clientY - rect.top;
    }
    if (dragState.ghost) {
      dragState.ghost.style.left = (e.clientX - dragState.offsetX) + 'px';
      dragState.ghost.style.top = (e.clientY - dragState.offsetY) + 'px';
    }
  });

  const endDrag = (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const wasDragging = dragState.dragging;
    const cardId = dragState.cardId;
    const ghost = dragState.ghost;
    const cardEl = dragState.cardEl;
    cardEl.classList.remove('dragging');
    if (ghost) ghost.remove();
    dragState = null;

    if (!wasDragging) {
      // treat as click (existing click handler will also fire sometimes; guard)
      return;
    }
    window.__lastDragAt = Date.now();

    // Determine drop target
    const elUnder = document.elementFromPoint(e.clientX, e.clientY);
    const defendTarget = elUnder?.closest?.('[data-defend-target]');
    const onTable = elUnder?.closest?.('#table-play-area') || elUnder?.closest?.('#table-felt') || elUnder?.closest?.('.table-center');

    if (defendTarget) {
      // try defend
      state.selectedHandCardId = cardId;
      handleDefendTargetClick(defendTarget.dataset.defendTarget);
      return;
    }

    if (onTable) {
      // try to play card (attack/defend/transfer depending on state)
      attemptPlayCard(cardId, e.clientX, e.clientY);
    } else {
      // dropped outside - snap back (do nothing)
    }
  };

  hand.addEventListener('pointerup', endDrag);
  hand.addEventListener('pointercancel', (e) => {
    if (!dragState) return;
    if (dragState.ghost) dragState.ghost.remove();
    if (dragState.cardEl) dragState.cardEl.classList.remove('dragging');
    dragState = null;
  });
}

function attemptPlayCard(cardId, clientX, clientY) {
  const roomState = state.roomState;
  if (!roomState || !roomState.game) return;
  const game = roomState.game;
  const meId = state.user?.id;
  if (game.phase !== 'playing') return;

  const isDefender = game.defenderId === meId;
  const legalAttacks = new Set(game.legalAttacks || []);
  const legalTransfers = new Set(game.legalTransfers || []);
  const legalDefenseCards = new Set(Object.values(game.legalDefenses || {}).flat());

  if (isDefender) {
    // if can transfer and no defense on table, and dropped generally -> transfer? prefer defend if target chosen.
    // try to defend: if dropped over a specific undefended pair area, pick best match
    // find closest undefended attack pair
    const undefended = (game.table || []).filter(p => p.attack && !p.defend);
    let bestTarget = null;
    let bestDist = Infinity;
    for (const pair of undefended) {
      const can = (game.legalDefenses[pair.attack.id] || []).includes(cardId);
      if (!can) continue;
      const el = document.querySelector(`[data-defend-target="${CSS.escape(pair.attack.id)}"]`) ||
                 document.querySelector(`[data-table-card="${CSS.escape(pair.attack.id)}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width/2, cy = r.top + r.height/2;
        const d = Math.hypot(cx - clientX, cy - clientY);
        if (d < bestDist) { bestDist = d; bestTarget = pair.attack.id; }
      } else {
        bestTarget = bestTarget || pair.attack.id;
      }
    }
    if (bestTarget) {
      doAction({ type: 'defend', attackCardId: bestTarget, defendCardId: cardId });
      state.selectedHandCardId = null;
      return;
    }
    if (legalTransfers.has(cardId) && !game.table.some(p => p.defend)) {
      doAction({ type: 'transfer', cardId });
      state.selectedHandCardId = null;
      return;
    }
    shakeCard(cardId);
    return;
  }

  // attacker / thrower
  if (legalAttacks.has(cardId)) {
    doAction({ type: 'attack', cardId });
    state.selectedHandCardId = null;
  } else {
    shakeCard(cardId);
  }
}

// Table parallax removed by design (felt must stay stable).
