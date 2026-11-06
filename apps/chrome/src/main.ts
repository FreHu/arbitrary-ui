import { mount } from 'svelte';
import './panel.css';
import SidePanel from './SidePanel.svelte';

mount(SidePanel, { target: document.getElementById('app')! });
