// Registers <arbitrary-ui>, once, in the script an embedder's page loads. Tag names are the page's,
// and a second bundle defining the same one would throw.
import '@arbitrary-ui/shipped/install';
import { ArbitraryUiElement, TAG } from './element';

if (!customElements.get(TAG)) customElements.define(TAG, ArbitraryUiElement);
