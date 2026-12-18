<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import type { Flowchart as Chart } from './flowchart';
	import Flowchart from './Flowchart.svelte';
	import { t } from './i18n/index';
	import { readMermaid } from './mermaid';
	import MermaidClasses from './MermaidClasses.svelte';
	import MermaidEntities from './MermaidEntities.svelte';
	import MermaidGantt from './MermaidGantt.svelte';
	import MermaidGitGraph from './MermaidGitGraph.svelte';
	import MermaidJourney from './MermaidJourney.svelte';
	import MermaidMindmap from './MermaidMindmap.svelte';
	import MermaidPie from './MermaidPie.svelte';
	import MermaidQuadrant from './MermaidQuadrant.svelte';
	import MermaidTimeline from './MermaidTimeline.svelte';
	import MermaidXyChart from './MermaidXyChart.svelte';
	import SequenceDiagram from './SequenceDiagram.svelte';

	/** Draws a ```mermaid block this plugin reads (mermaid.ts); the viewer shows any other as code. */
	let { code }: FenceProps = $props();

	const read = $derived(readMermaid(code));

	/** Lists a state diagram's states, composite ones too: not its start and end dots, bars or notes. */
	const states = (chart: Chart) =>
		chart.nodes.filter(
			(n) => !['start', 'end', 'fork', 'note'].includes(n.shape)
		).length + chart.clusters.length;
</script>

{#if read?.kind === 'flowchart'}
	<Flowchart
		chart={read.chart}
		described={read.described}
	/>
{:else if read?.kind === 'state'}
	<Flowchart
		chart={read.chart}
		label={t('diagrams.states', {
			count: states(read.chart),
			n: String(states(read.chart))
		})}
		file="states.svg"
		described={read.described}
	/>
{:else if read?.kind === 'pie'}
	<MermaidPie
		pie={read.pie}
		described={read.described}
	/>
{:else if read?.kind === 'quadrant'}
	<MermaidQuadrant
		chart={read.chart}
		described={read.described}
	/>
{:else if read?.kind === 'xychart'}
	<MermaidXyChart
		chart={read.chart}
		described={read.described}
	/>
{:else if read?.kind === 'journey'}
	<MermaidJourney
		journey={read.journey}
		described={read.described}
	/>
{:else if read?.kind === 'timeline'}
	<MermaidTimeline
		timeline={read.timeline}
		described={read.described}
	/>
{:else if read?.kind === 'gitgraph'}
	<MermaidGitGraph
		graph={read.graph}
		described={read.described}
	/>
{:else if read?.kind === 'mindmap'}
	<MermaidMindmap
		map={read.map}
		described={read.described}
	/>
{:else if read?.kind === 'class'}
	<MermaidClasses
		diagram={read.diagram}
		described={read.described}
	/>
{:else if read?.kind === 'er'}
	<MermaidEntities
		diagram={read.diagram}
		described={read.described}
	/>
{:else if read?.kind === 'gantt'}
	<MermaidGantt
		gantt={read.gantt}
		described={read.described}
	/>
{:else if read?.kind === 'sequence'}
	<SequenceDiagram
		diagram={read.diagram}
		described={read.described}
	/>
{/if}
