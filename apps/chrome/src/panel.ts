import { mount } from 'svelte';
import './panel.css';
import DevtoolsPanel from './DevtoolsPanel.svelte';
import '@arbitrary-ui/viewer/install-shipped';

mount(DevtoolsPanel, { target: document.getElementById('app')! });
