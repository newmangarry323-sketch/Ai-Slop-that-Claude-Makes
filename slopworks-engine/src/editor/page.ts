// The page of the editor: one file, like the games that come out of it.
import { ICON, inside } from '../player/export';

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
