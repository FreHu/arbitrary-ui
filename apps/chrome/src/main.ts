import { mount } from 'svelte';
import './panel.css';
import SidePanel from './SidePanel.svelte';
import '@arbitrary-ui/shipped/install';

mount(SidePanel, { target: document.getElementById('app')! });
