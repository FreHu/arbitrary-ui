// Defines the icons a table repeats in every row or column (a boolean's mark, each heading's sort and menu,
// the kind before each field's label) once per page in IconSprite, drawn by SpriteIcon
// with <use>, instead of a copy of the same paths in each cell. A 25-row page carried 13 KB of them.
import IconAtSign from '~icons/lucide/at-sign';
import IconBanknote from '~icons/lucide/banknote';
import IconBinary from '~icons/lucide/binary';
import IconBox from '~icons/lucide/box';
import IconBraces from '~icons/lucide/braces';
import IconCalendar from '~icons/lucide/calendar';
import IconCheck from '~icons/lucide/check';
import IconChevronRight from '~icons/lucide/chevron-right';
import IconChevronsUpDown from '~icons/lucide/chevrons-up-down';
import IconCode from '~icons/lucide/code';
import IconFileBraces from '~icons/lucide/file-braces';
import IconFingerprint from '~icons/lucide/fingerprint-pattern';
import IconEllipsisVertical from '~icons/lucide/ellipsis-vertical';
import IconFunnel from '~icons/lucide/funnel';
import IconImage from '~icons/lucide/image';
import IconLink from '~icons/lucide/link';
import IconLetterText from '~icons/lucide/letter-text';
import IconList from '~icons/lucide/list';
import IconPalette from '~icons/lucide/palette';
import IconSquareCheck from '~icons/lucide/square-check';
import IconTag from '~icons/lucide/tag';
import IconText from '~icons/lucide/text';
import IconTimer from '~icons/lucide/timer';
import IconX from '~icons/lucide/x';
import CutIcon from './CutIcon.svelte';

export const SPRITE = {
	check: IconCheck,
	x: IconX,
	'chevrons-up-down': IconChevronsUpDown,
	funnel: IconFunnel,
	'ellipsis-vertical': IconEllipsisVertical,
	'chevron-right': IconChevronRight,
	'kind-text': IconText,
	'kind-markdown': IconLetterText,
	'kind-number': IconBinary,
	'kind-money': IconBanknote,
	'kind-date': IconCalendar,
	'kind-duration': IconTimer,
	'kind-boolean': IconSquareCheck,
	'kind-chip': IconTag,
	'kind-email': IconAtSign,
	'kind-link': IconLink,
	'kind-id': IconFingerprint,
	'kind-code': IconCode,
	'kind-color': IconPalette,
	'kind-image': IconImage,
	'kind-object': IconBraces,
	'kind-list': IconList,
	'kind-json': IconFileBraces,
	'kind-cut': CutIcon,
	'kind-other': IconBox
};

export type SpriteName = keyof typeof SPRITE;
