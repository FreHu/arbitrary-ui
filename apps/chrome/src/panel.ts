import { mount } from 'svelte';
import './panel.css';
import DevtoolsPanel from './DevtoolsPanel.svelte';
import '@arbitrary-ui/shipped/install';

mount(DevtoolsPanel, { target: document.getElementById('app')! });
