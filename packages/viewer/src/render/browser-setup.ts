// Runs before each rendering spec file: twinkleplop's grammars load on first use, and code rendered
// before they arrive renders again once they do. Loaded first, a spec sees code colored once, as a
// reader does after the first code on a page.
import { loadSyntax } from '@arbitrary-ui/core/infer/values/syntax';

await loadSyntax();
