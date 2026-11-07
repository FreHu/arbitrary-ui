import { mount } from 'svelte';
import './panel.css';
import SidePanel from './SidePanel.svelte';
import '@arbitrary-ui/viewer/install-shipped';

mount(SidePanel, { target: document.getElementById('app')! });
