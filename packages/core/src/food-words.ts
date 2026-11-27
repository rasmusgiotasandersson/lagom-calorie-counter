/**
 * What food-match.ts needs to know about words in food names. Data only, per language but kept in one pool: the
 * languages do not collide, and a name may mix them.
 */

const words = (s: string): ReadonlySet<string> => new Set(s.trim().split(/\s+/));

/** How it is prepared, kept or coloured. Says little about which food it is, so it decides only between candidates. */
export const STATE = words(`
  rå rått råa färsk färskt färska kokt kokta stekt stekta ugnsstekt ugnsbakad ugnsbakat ugnsbakade ugnsrostad ugnsrostade bakad
  bakat bakade grillad grillat grillade tillagad tillagat tillagade okokt okokta torkad torkat torkade fryst frysta frysvara kylvara
  rostad rostade wokad fräst förvälld hemlagad hel hela malen malet malda skalad skalade riven rivna rökt rökta rimmat rimmad rimmade
  kallrökt varmrökt gravad inlagd inlagda inlagt saltad saltat saltade osaltad osaltat konserv konc ätf avrunnen avrunna pulver
  naturell gul gula gult grön gröna grönt röd röda rött vit vita vitt svart svarta mörk mörkt ljus ljust
  färskpressad odlad vild strimlad strimlat tunnskivad tunnskivat urkärnad soltorkad soltorkade passerad passerade krossad krossade
  raw fresh cooked boiled fried roasted baked grilled dried frozen canned smoked salted unsalted whole ground grated peeled
  pickled prepared homemade uncooked steamed stewed chilled powder plain green red white yellow black lean
`);

/** A part or cut of something. Never names a food on its own: "ansjovisfilé" is ansjovis, not any filé. */
export const PART = words(`
  kött filé frön färs rygg bröst lår lägg bog lägget stek kotlett karré grytbitar märgben blad frö ben skinn skiva vinge vingar sadel klyfta buketter bitar strimlor kind läpp noisette bringa skav kotletter filéer
  meat fillet breast thigh leg shoulder loin chop mince minced steak
`);

/** What a compound is, whatever it is made of: a rödlök is a lök, kycklingbuljong a buljong. */
export const BASE = words(`
  ost olja sås lök kål sallat svamp vinäger mjöl socker bröd korv buljong nötter bönor peppar sylt potatis grädde soppa ris nudlar deg
  fisk sill lax gryn mjölk saft juice linser schnitzel tomater tomat stärkelse musslor räkor räka mussla glass frukt
`);

/** First words in the database that only name the group of what follows: "Gris bacon", "Ost halloumi". */
export const GROUP = words('läsk öl kex bar frukostflingor småcitrus gryta matfettsblandning naturgodis parmiggiano reggiano grana padano fat gris nöt ren hjort korv ost bröd deg nudlar pasta ris lök kalv lamm hårdost påläggskorv mjölmålla fett typ olja fisk kräfta cheese pork beef veal sausage bread nuts färskost');

/** Too varied for one to stand for another: a chokladsås is not some other sås, so the first part must match too. */
export const VARIED = words('sås olja saft juice soppa deg peppar mjöl gryn frukt glass mjölk socker stärkelse');

/** Front of a cut's name: the animal. */
export const ANIMAL: Readonly<Record<string, string>> = { fläsk: 'gris', ox: 'nöt' };

/** Heated one way or another; which way matters little. */
export const HEATED = words(`kokt kokta stekt stekta ugnsstekt ugnsbakad ugnsbakat ugnsbakade ugnsrostad ugnsrostade bakad bakat bakade grillad grillat grillade tillagad
  tillagat tillagade wokad fräst cooked boiled fried roasted baked grilled steamed stewed`);

/** Kept in a way that changes it. */
export const CURED = words('rimmat rimmad rimmade rökt rökta kallrökt varmrökt gravad inlagd inlagda inlagt konserv smoked salted pickled canned');

/** Dry, concentrated or deep-fried crisp (rostad lök): several times the energy of the food as eaten. */
export const DRY = words('rostad okokt okokta torkad torkat torkade pulver konc uncooked dried powder');

/** A different food from the plain meat of the same animal. */
export const OTHER_FOOD = words('lever hjärta njure talg blod tunga oxtunga svans oxsvans saltkött ister hjärna liver heart kidney tallow blood tongue soja sojaprotein mykoprotein veg vegetarisk ersättningsprod glutenfri glutenfritt sötningsm äggfri smaksatt smaksatta panerad panerat lutfisk vegetarian flavoured');

/**
 * The database's words for what people and models call something else. Where it has no such food, the nearest one in
 * nutrition; for spices, whose amounts are small, one dried spice stands for all and one fresh herb for all.
 */
export const SAME: Readonly<Record<string, string>> = Object.fromEntries(
  `
  fläsk gris sidfläsk; griskött gris kött; ox nöt; oxkött nöt kött; biff nöt kött biff; lövbiff nöt kött biff; högrev nöt högrev; entrecote nöt entrecôte; entrecôte nöt entrecôte;
  oxfilé nöt oxfilé; ryggbiff nöt ryggbiff; rostbiff nöt rostbiff; flankstek nöt flankstek; sidfläsk gris sidfläsk; stekfläsk gris sidfläsk; fläsksida gris sidfläsk; fläskkött gris kött;
  nötbringa nöt oxbringa; oxbringa nöt oxbringa; renskav ren kött; vilt rådjur; pancetta gris bacon; prosciutto gris skinka rökt; parmaskinka gris skinka rökt; revbensspjäll gris revbensspjäll;
  köttfärs nöt färs; scampi räka; jätteräkor räka; räkor räka; musslor blåmussla; musselkött blåmussla; ansjovis sill inlagd; ansjovisfilé sill inlagd; kräftstjärtar kräfta; quorn mykoprotein;
  zucchini squash; morötter morot; haricots bönor gröna; verts bönor gröna; oelek chilisås; citronsaft citronjuice; fett matolja; jasminris ris jasmin; böngroddar ärtskott; rucola ruccolasallat; ruccola ruccolasallat; salladslök purjolök; schalottenlök lök gul; sallad isbergssallat; isbergssallad isbergssallat; romansallad romansallat;
  spaghetti pasta; spagetti pasta; makaroner pasta; lasagneplattor pasta; pastaplattor pasta; penne pasta; tagliatelle pasta; arborioris ris; risottoris ris;
  gnocchi kroppkakor; tortilla bröd vetetortilla; tortillabröd bröd vetetortilla; naanbröd bröd vitt; pizzabotten pizzadeg; pajdeg smördeg; panko ströbröd; maizena majsstärkelse; knäckebröd hårt bröd; pannkakssmet pannkaka;
  fetaost salladsost; feta salladsost; parmesanost parmesan; cheddarost hårdost 31; cheddar hårdost 31; västerbottensost hårdost 31; prästost hårdost 31; gruyère hårdost 31; smetana crème fraiche; kesella kvarg; grädde grädde 40;
  ättika ättiksprit; edamame sojabönor färska; edamamebönor sojabönor färska; krabbstick surimi; brioche vetebröd; tomatkross tomat krossad; plättar pannkaka; raggmunk raggmunk potatisplätt; pyttipanna pytt i panna; bregott matfettsblandning 80 bregott; lättbregott matfettsblandning 40; cola läsk cola; fanta läsk; sprite läsk; pepsi läsk cola; max läsk cola light; zero läsk light; festis saft; lättöl öl lättöl; bubbel vin vitt 12; cava vin vitt 12; prosecco vin vitt 12; champagne vin vitt 12; mandlar sötmandel; lakrits lakritsgodis; lösgodis godis; proteinbar bar energibar; müslibar bar müslibar; clementin småcitrus; clementiner småcitrus; mandarin småcitrus; gulasch gulaschsoppa; burrito wrap; vårrullar vårrulle; majs majskorn; chili chilipeppar; strösocker socker; vaniljsocker socker; florsocker socker; shiitake shiitakesvamp; misopasta miso; currypasta chilisås; grekisk naturell 10; turkisk naturell 10; ost ost 28; hårdost hårdost 28; vin vin 14 12; rödvin vin rött 14; vitvin vin vitt 12; vatten vatten kranvatten; is vatten kranvatten; havremjölk havredryck; soja sojasås; standardmjölk mjölk 3; mjölk mjölk 3; milk milk 3; butter butter 80; cream whipping cream 40; water water tap; solroskärnor solrosfrö; pumpakärnor pumpafrö; farinsocker socker; råsocker socker; fond köttbuljong; kalvfond kalvbuljong; kycklingfond hönsbuljong; grönsaksfond grönsaksbuljong; oxbuljong köttbuljong; kycklingbuljong hönsbuljong; buljong köttbuljong; feta salladsost; regnbåge regnbågslax; rigatoni pasta; fusilli pasta; linguine pasta; farfalle pasta; vermicelli pasta; keso cottage cheese; mascarpone cream cheese 27;  jalapeño chilipeppar; vitlöksklyfta vitlök; öl öl folköl; balsamico vinäger; balsamvinäger vinäger; hoisinsås teriyakisås; ostronsås teriyakisås; worcestersås sojasås; sambal chilisås; srirachasås chilisås; sriracha chilisås;
  kikärter kikärtor; kapris oliver;
  svartpeppar spiskummin; vitpeppar spiskummin; kryddpeppar spiskummin; peppar spiskummin; kryddor spiskummin; krydda spiskummin; kryddblandning spiskummin; lagerblad spiskummin; timjan spiskummin; oregano spiskummin; rosmarin spiskummin;
  currypulver spiskummin; curry spiskummin; chilipulver spiskummin; paprikapulver spiskummin; saffran spiskummin; mynta grönmynta
  `
    .split(';')
    .map((s) => s.trim().split(/\s+/))
    .filter((s) => s.length > 1)
    .map(([k, ...v]) => [k!, v.join(' ')]),
);
