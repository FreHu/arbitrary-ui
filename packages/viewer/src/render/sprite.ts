// Icons a table repeats in every row or column (a boolean's mark, each heading's sort and filter):
// defined once per page in IconSprite and drawn by SpriteIcon with <use>, instead of a copy of
// the same paths in each cell. A 25-row page carried 13 KB of them.
import IconCheck from '~icons/lucide/check';
import IconChevronRight from '~icons/lucide/chevron-right';
import IconChevronsUpDown from '~icons/lucide/chevrons-up-down';
import IconFunnel from '~icons/lucide/funnel';
import IconX from '~icons/lucide/x';

export const SPRITE = {
	check: IconCheck,
	x: IconX,
	'chevrons-up-down': IconChevronsUpDown,
	funnel: IconFunnel,
	'chevron-right': IconChevronRight
};

export type SpriteName = keyof typeof SPRITE;
