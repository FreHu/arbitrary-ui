<!-- The chevron beside Export and the ways to export it lists: picking one exports that way and makes it the button's. -->
<script
	lang="ts"
	generics="Id extends string"
>
	import { DropdownMenu } from 'bits-ui';
	import IconChevronDown from '~icons/lucide/chevron-down';

	let {
		choices,
		value,
		onchoose,
		label,
		disabled = false,
		class: buttonClass = ''
	}: {
		choices: { id: Id; label: string; hint: string; disabled?: boolean }[];
		/** What Export does now. */
		value: Id;
		onchoose: (id: Id) => void;
		/** The button's and the menu's name. */
		label: string;
		disabled?: boolean;
		class?: string;
	} = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		{disabled}
		class={buttonClass}
		aria-label={label}
		title={label}
	>
		<IconChevronDown
			class="size-3.5"
			aria-hidden="true"
		/>
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		<!-- The page stays live: a click elsewhere closes the menu and still does what it does. -->
		<DropdownMenu.Content
			preventScroll={false}
			loop
			align="end"
			sideOffset={4}
			collisionPadding={8}
			aria-label={label}
			class="z-50 flex w-72 max-w-[calc(100vw-1rem)] flex-col rounded-lg border border-line bg-surface p-1 shadow-lg outline-none"
		>
			<DropdownMenu.RadioGroup {value}>
				{#each choices as c (c.id)}
					<DropdownMenu.RadioItem
						value={c.id}
						disabled={c.disabled}
						onSelect={() => onchoose(c.id)}
						class="flex cursor-default flex-col gap-0.5 rounded-md px-2.5 py-2 text-left outline-none data-disabled:opacity-50 data-highlighted:bg-tint data-[state=checked]:bg-accent-soft"
					>
						<span class="text-sm font-medium text-ink">{c.label}</span>
						<span class="text-xs text-muted">{c.hint}</span>
					</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
