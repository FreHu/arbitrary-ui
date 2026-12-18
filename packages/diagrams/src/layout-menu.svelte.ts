// Holds how the reader asked a diagram dagre lays out to be drawn, and the menu lines that ask:
// which way it runs, how roomy, lines curved or straight, labels on lines.
import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
import IconArrowDown from '~icons/lucide/arrow-down';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconArrowRight from '~icons/lucide/arrow-right';
import IconArrowUp from '~icons/lucide/arrow-up';
import type { Direction } from './flowchart';
import { t } from './i18n/index';
import type { Spacing } from './layout';

const DIRECTIONS: [Direction, typeof IconArrowDown][] = [
	['TB', IconArrowDown],
	['LR', IconArrowRight],
	['BT', IconArrowUp],
	['RL', IconArrowLeft]
];

/** Remembers the reader's layout choices for one diagram; `written` returns the direction its code gives. */
export class LayoutMenu {
	direction = $state<Direction>();
	spacing = $state<Spacing>('normal');
	curved = $state(true);
	labels = $state(true);

	private written: () => Direction;

	constructor(written: () => Direction) {
		this.written = written;
	}

	/** Lists the menu lines that change the choices. */
	items(): MenuItem[] {
		const now = this.direction ?? this.written();
		return [
			{
				label: t('diagrams.direction'),
				options: DIRECTIONS.map(([d, icon]) => ({
					label: t('diagrams.towards', { direction: d }),
					icon,
					checked: d === now,
					onclick: () => (this.direction = d)
				}))
			},
			{
				label: t('diagrams.spacing'),
				options: (['compact', 'normal', 'roomy'] as const).map((s) => ({
					label: t('diagrams.spacingOf', { spacing: s }),
					checked: s === this.spacing,
					onclick: () => (this.spacing = s)
				}))
			},
			{
				label: t('diagrams.lines'),
				options: [true, false].map((c) => ({
					label: c ? t('diagrams.curved') : t('diagrams.straight'),
					checked: c === this.curved,
					onclick: () => (this.curved = c)
				}))
			},
			{
				label: t('diagrams.lineLabels'),
				checked: this.labels,
				keepOpen: true,
				onclick: () => (this.labels = !this.labels)
			}
		];
	}
}
