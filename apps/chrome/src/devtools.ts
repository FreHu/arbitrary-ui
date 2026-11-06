// Runs, unseen, once per DevTools window: adds the Arbitrary UI tab beside Network and Console.
chrome.devtools.panels.create('Arbitrary UI', '', 'panel.html');
