// What the locales a file can be stated in write. Written by `node scripts/source-locales.ts`: change that, not this.

/** Holds what a locale writes; a region's entry holds only what differs from its language's, null for what it lacks. */
export interface LocaleFacts {
	/** Holds the mark before the decimals, then each that groups thousands. */
	marks: string;
	/** Says it groups by twos past the last three digits. */
	twos?: true | null;
	/** Lists the ways it writes a date: {y}, {m} and {d} are digits, {M} is the month's name. */
	dates: string[];
	/** Holds the months' names, a month after another, the forms of one apart by a slash; unset where it writes digits. */
	months?: string;
	/** Holds what it writes for the two halves of the day, on a 12-hour clock. */
	halves?: string | null;
	/** Says it writes a dot between the hour and the minute. */
	dotted?: true | null;
}

export const SOURCE_LOCALE_FACTS: Readonly<
	Record<string, Partial<LocaleFacts>>
> = {
	bg: {
		marks: ', ',
		dates: ['{d}.{m}.{y} г.', '{d} {M} {y} г.'],
		months:
			'януари февруари март април май юни юли август септември октомври ноември декември'
	},
	'bg-BG': {},
	cs: {
		marks: ', ',
		dates: ['{d}. {m}. {y}', '{d}. {M} {y}'],
		months:
			'ledna/leden/led února/únor/úno března/březen/bře dubna/duben/dub května/květen/kvě června/červen/čvn července/červenec/čvc srpna/srpen/srp září/zář října/říjen/říj listopadu/listopad/lis prosince/prosinec/pro'
	},
	'cs-CZ': {},
	da: {
		marks: ',.',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		dotted: true,
		months:
			'januar/jan februar/feb marts/mar april/apr maj juni/jun juli/jul august/aug september/sep oktober/okt november/nov december/dec'
	},
	'da-DK': {},
	de: {
		marks: ',.',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		months:
			'januar/jan/jänner/jän februar/feb märz/mär april/apr mai juni/jun juli/jul august/aug september/sept/sep oktober/okt november/nov dezember/dez'
	},
	'de-DE': {},
	'de-AT': {
		marks: ', .'
	},
	'de-BE': {},
	'de-CH': {
		marks: ".'"
	},
	'de-LI': {
		marks: ".'"
	},
	'de-LU': {},
	el: {
		marks: ',.',
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		halves: 'π.μ./μ.μ.',
		months:
			'ιανουαρίου/ιαν φεβρουαρίου/φεβ μαρτίου/μαρ απριλίου/απρ μαΐου/μαΐ ιουνίου/ιουν ιουλίου/ιουλ αυγούστου/αυγ σεπτεμβρίου/σεπ οκτωβρίου/οκτ νοεμβρίου/νοε δεκεμβρίου/δεκ'
	},
	'el-GR': {},
	'el-CY': {},
	en: {
		marks: '.,',
		dates: ['{m}/{d}/{y}', '{M} {d}, {y}'],
		halves: 'am/pm',
		months:
			'january/jan february/feb march/mar april/apr may june/jun july/jul august/aug september/sep/sept october/oct november/nov december/dec'
	},
	'en-US': {},
	'en-AU': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}']
	},
	'en-CA': {
		dates: ['{y}-{m}-{d}', '{M} {d}, {y}'],
		halves: 'a.m./p.m.'
	},
	'en-GB': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		halves: null
	},
	'en-HK': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}']
	},
	'en-IE': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		halves: null
	},
	'en-IN': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		twos: true
	},
	'en-NZ': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}']
	},
	'en-SG': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}']
	},
	'en-ZA': {
		marks: ', ',
		dates: ['{y}/{m}/{d}', '{d} {M} {y}'],
		halves: null
	},
	es: {
		marks: ',.',
		dates: ['{d}/{m}/{y}', '{d} de {M} de {y}', '{d} {M} {y}'],
		months:
			'enero/ene febrero/feb marzo/mar abril/abr mayo/may junio/jun julio/jul agosto/ago septiembre/sept/sep/setiembre/set octubre/oct noviembre/nov diciembre/dic'
	},
	'es-ES': {},
	'es-AR': {
		halves: 'a. m./p. m.'
	},
	'es-CL': {
		dates: ['{d}-{m}-{y}', '{d} de {M} de {y}', '{d} {M} {y}'],
		halves: 'a. m./p. m.'
	},
	'es-CO': {
		dates: ['{d}/{m}/{y}', '{d} de {M} de {y}'],
		halves: 'a. m./p. m.'
	},
	'es-MX': {
		marks: '.,',
		halves: 'a.m./p.m.'
	},
	'es-PE': {
		marks: '.,',
		halves: 'a. m./p. m.'
	},
	'es-US': {
		marks: '.,',
		halves: 'a.m./p.m.'
	},
	'es-UY': {
		halves: 'a. m./p. m.'
	},
	et: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		months:
			'jaanuar/jaan veebruar/veebr märts aprill/apr mai juuni juuli august/aug september/sept oktoober/okt november/nov detsember/dets'
	},
	'et-EE': {},
	fi: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		dotted: true,
		months:
			'tammikuuta/tammikuu/tammi helmikuuta/helmikuu/helmi maaliskuuta/maaliskuu/maalis huhtikuuta/huhtikuu/huhti toukokuuta/toukokuu/touko kesäkuuta/kesäkuu/kesä heinäkuuta/heinäkuu/heinä elokuuta/elokuu/elo syyskuuta/syyskuu/syys lokakuuta/lokakuu/loka marraskuuta/marraskuu/marras joulukuuta/joulukuu/joulu'
	},
	'fi-FI': {},
	fr: {
		marks: ', ',
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		months:
			'janvier/janv février/févr mars avril/avr mai juin juillet/juil/juill août septembre/sept octobre/oct novembre/nov décembre/déc'
	},
	'fr-FR': {},
	'fr-BE': {},
	'fr-CA': {
		dates: ['{y}-{m}-{d}', '{d} {M} {y}']
	},
	'fr-CH': {
		marks: ",'",
		dates: ['{d}.{m}.{y}', '{d} {M} {y}']
	},
	'fr-LU': {
		marks: ',.'
	},
	he: {
		marks: '.,',
		dates: ['{d}.{m}.{y}', '{d} ב{M} {y}'],
		months:
			'ינואר/ינו׳ פברואר/פבר׳ מרץ אפריל/אפר׳ מאי יוני יולי אוגוסט/אוג׳ ספטמבר/ספט׳ אוקטובר/אוק׳ נובמבר/נוב׳ דצמבר/דצמ׳'
	},
	'he-IL': {},
	hi: {
		marks: '.,',
		twos: true,
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		halves: 'am/pm',
		months:
			'जनवरी/जन॰ फ़रवरी/फ़र॰ मार्च अप्रैल मई जून जुलाई/जुल॰ अगस्त/अग॰ सितंबर/सित॰ अक्टूबर/अक्टू॰ नवंबर/नव॰ दिसंबर/दिस॰'
	},
	'hi-IN': {},
	hr: {
		marks: ',.',
		dates: ['{d}. {m}. {y}.', '{d}. {M} {y}.'],
		months:
			'siječnja/sij/siječanj veljače/velj/veljača ožujka/ožu/ožujak travnja/tra/travanj svibnja/svi/svibanj lipnja/lip/lipanj srpnja/srp/srpanj kolovoza/kol/kolovoz rujna/ruj/rujan listopada/lis/listopad studenoga/stu/studeni prosinca/pro/prosinac'
	},
	'hr-HR': {},
	'hr-BA': {},
	hu: {
		marks: ', ',
		dates: ['{y}. {m}. {d}.', '{y}. {M} {d}.'],
		months:
			'január/jan február/febr március/márc április/ápr május/máj június/jún július/júl augusztus/aug szeptember/szept október/okt november/nov december/dec'
	},
	'hu-HU': {},
	id: {
		marks: ',.',
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		dotted: true,
		months:
			'januari/jan februari/feb maret/mar april/apr mei juni/jun juli/jul agustus/agu september/sep oktober/okt november/nov desember/des'
	},
	'id-ID': {},
	it: {
		marks: ',.',
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		months:
			'gennaio/gen febbraio/feb marzo/mar aprile/apr maggio/mag giugno/giu luglio/lug agosto/ago settembre/set ottobre/ott novembre/nov dicembre/dic'
	},
	'it-IT': {},
	'it-CH': {
		marks: ".'"
	},
	ja: {
		marks: '.,',
		dates: ['{y}/{m}/{d}', '{y}年{m}月{d}日']
	},
	'ja-JP': {},
	ko: {
		marks: '.,',
		dates: ['{y}. {m}. {d}.', '{y}년 {m}월 {d}일'],
		halves: '오전/오후',
		months: '1월 2월 3월 4월 5월 6월 7월 8월 9월 10월 11월 12월'
	},
	'ko-KR': {},
	lt: {
		marks: ', ',
		dates: ['{y}-{m}-{d}', '{y} m. {M} {d} d.'],
		months:
			'sausio/sausis vasario/vasaris kovo/kovas balandžio/balandis gegužės/gegužė birželio/birželis liepos/liepa rugpjūčio/rugpjūtis rugsėjo/rugsėjis spalio/spalis lapkričio/lapkritis gruodžio/gruodis'
	},
	'lt-LT': {},
	lv: {
		marks: ', ',
		dates: ['{d}.{m}.{y}.', '{y}. gada {d}. {M}', '{y}. g. {d}. {M}'],
		months:
			'janvāris/janv februāris/febr marts aprīlis/apr maijs jūnijs/jūn jūlijs/jūl augusts/aug septembris/sept oktobris/okt novembris/nov decembris/dec'
	},
	'lv-LV': {},
	ms: {
		marks: '.,',
		dates: ['{d}/{m}/{y}', '{d} {M} {y}'],
		halves: 'pg/ptg',
		months:
			'januari/jan februari/feb mac april/apr mei jun julai/jul ogos/ogo september/sep oktober/okt november/nov disember/dis'
	},
	'ms-MY': {},
	nb: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		months:
			'januar/jan februar/feb mars/mar april/apr mai juni/jun juli/jul august/aug september/sep oktober/okt november/nov desember/des'
	},
	'nb-NO': {},
	nl: {
		marks: ',.',
		dates: ['{d}-{m}-{y}', '{d} {M} {y}'],
		months:
			'januari/jan februari/feb maart/mrt april/apr mei juni/jun juli/jul augustus/aug september/sep oktober/okt november/nov december/dec'
	},
	'nl-NL': {},
	'nl-BE': {
		dates: ['{d}/{m}/{y}', '{d} {M} {y}']
	},
	no: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d}. {M} {y}'],
		months:
			'januar/jan februar/feb mars/mar april/apr mai juni/jun juli/jul august/aug september/sep oktober/okt november/nov desember/des'
	},
	'no-NO': {},
	pl: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d} {M} {y}'],
		months:
			'stycznia/sty/styczeń lutego/lut/luty marca/mar/marzec kwietnia/kwi/kwiecień maja/maj czerwca/cze/czerwiec lipca/lip/lipiec sierpnia/sie/sierpień września/wrz/wrzesień października/paź/październik listopada/lis/listopad grudnia/gru/grudzień'
	},
	'pl-PL': {},
	pt: {
		marks: ',.',
		dates: ['{d}/{m}/{y}', '{d} de {M} de {y}'],
		months:
			'janeiro/jan fevereiro/fev março/mar abril/abr maio/mai junho/jun julho/jul agosto/ago setembro/set outubro/out novembro/nov dezembro/dez'
	},
	'pt-BR': {},
	'pt-PT': {
		marks: ', '
	},
	ro: {
		marks: ',.',
		dates: ['{d}.{m}.{y}', '{d} {M} {y}'],
		months:
			'ianuarie/ian februarie/feb martie/mar aprilie/apr mai iunie/iun iulie/iul august/aug septembrie/sept octombrie/oct noiembrie/nov decembrie/dec'
	},
	'ro-RO': {},
	'ro-MD': {},
	ru: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d} {M} {y} г.'],
		months:
			'января/янв/январь февраля/февр/февраль марта/мар/март апреля/апр/апрель мая/май июня/июн/июнь июля/июл/июль августа/авг/август сентября/сент/сентябрь октября/окт/октябрь ноября/нояб/ноябрь декабря/дек/декабрь'
	},
	'ru-RU': {},
	sk: {
		marks: ', ',
		dates: ['{d}. {m}. {y}', '{d}. {M} {y}'],
		months:
			'januára/január/jan februára/február/feb marca/marec/mar apríla/apríl/apr mája/máj júna/jún júla/júl augusta/august/aug septembra/september/sep októbra/október/okt novembra/november/nov decembra/december/dec'
	},
	'sk-SK': {},
	sl: {
		marks: ',.',
		dates: ['{d}. {m}. {y}', '{d}. {M} {y}'],
		months:
			'januar/jan februar/feb marec/mar april/apr maj junij/jun julij/jul avgust/avg september/sep oktober/okt november/nov december/dec'
	},
	'sl-SI': {},
	sr: {
		marks: ',.',
		dates: ['{d}. {m}. {y}.', '{d}. {M} {y}.'],
		months:
			'јануар/јан фебруар/феб март/мар април/апр мај јун јул август/авг септембар/сеп октобар/окт новембар/нов децембар/дец'
	},
	'sr-RS': {},
	sv: {
		marks: ', ',
		dates: ['{y}-{m}-{d}', '{d} {M} {y}'],
		months:
			'januari/jan februari/feb mars april/apr maj juni juli augusti/aug september/sep oktober/okt november/nov december/dec'
	},
	'sv-SE': {},
	'sv-FI': {
		dates: ['{d}.{m}.{y}', '{d} {M} {y}'],
		dotted: true
	},
	tr: {
		marks: ',.',
		dates: ['{d}.{m}.{y}', '{d} {M} {y}'],
		months:
			'ocak/oca şubat/şub mart/mar nisan/nis mayıs/may haziran/haz temmuz/tem ağustos/ağu eylül/eyl ekim/eki kasım/kas aralık/ara'
	},
	'tr-TR': {},
	uk: {
		marks: ', ',
		dates: ['{d}.{m}.{y}', '{d} {M} {y} р.'],
		months:
			'січня/січ/січень лютого/лют/лютий березня/бер/березень квітня/квіт/квітень травня/трав/травень червня/черв/червень липня/лип/липень серпня/серп/серпень вересня/вер/вересень жовтня/жовт/жовтень листопада/лист/листопад грудня/груд/грудень'
	},
	'uk-UA': {},
	zh: {
		marks: '.,',
		dates: ['{y}/{m}/{d}', '{y}年{m}月{d}日'],
		months:
			'一月/1月 二月/2月 三月/3月 四月/4月 五月/5月 六月/6月 七月/7月 八月/8月 九月/9月 十月/10月 十一月/11月 十二月/12月'
	},
	'zh-CN': {},
	'zh-HK': {
		dates: ['{d}/{m}/{y}', '{y}年{m}月{d}日'],
		halves: '上午/下午'
	},
	'zh-SG': {
		dates: ['{y}年{m}月{d}日'],
		halves: '上午/下午'
	},
	'zh-TW': {
		halves: '上午/下午'
	}
};
