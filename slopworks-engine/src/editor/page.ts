// The page of the editor: one file, like the games that come out of it.
import { inside } from '../player/export';

/** A cube of the name on the start screen. */
const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="#f0b03c" d="M8 .8l6.6 3.5L8 7.8 1.4 4.3z"/><path fill="#cdd3db" d="M1.4 4.3L8 7.8v7.5l-6.6-3.5z"/><path fill="#7b8492" d="M14.6 4.3L8 7.8v7.5l6.6-3.5z"/><path fill="#23262b" d="M3.300 7.300l2.800 1.500v2.700L3.300 10z"/></svg>')}`;

export const editorPage = (script: string, style: string) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Slopworks Engine</title>
<link rel="icon" href="${ICON}">
<style>${style}</style>
<body><noscript>The editor needs JavaScript. Please switch it on for this page.</noscript>
<script>${inside(script)}</script>
</body>
</html>
`;
