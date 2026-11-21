// Written by `npm run i18n` from en.yaml: each message's arguments, `never` for none.
export interface MessageArgs {
	'diagrams.curved': never;
	'diagrams.direction': never;
	'diagrams.flowchart': { count: number; n: string | number };
	'diagrams.lineLabels': never;
	'diagrams.lines': never;
	'diagrams.mirrored': never;
	'diagrams.numbered': never;
	'diagrams.pie': never;
	'diagrams.quadrantChart': never;
	'diagrams.sequence': { count: number; n: string | number };
	'diagrams.series': { n: string | number };
	'diagrams.showCode': never;
	'diagrams.spacing': never;
	'diagrams.spacingOf': { spacing: 'compact' | 'normal' | 'roomy' };
	'diagrams.states': { count: number; n: string | number };
	'diagrams.straight': never;
	'diagrams.towards': { direction: 'BT' | 'LR' | 'RL' | 'TB' };
	'diagrams.xyChart': never;
}
