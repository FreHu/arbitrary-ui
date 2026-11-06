import { mount } from 'svelte';
import './panel.css';
import DevtoolsPanel from './DevtoolsPanel.svelte';

mount(DevtoolsPanel, { target: document.getElementById('app')! });
