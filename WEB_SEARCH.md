# Oxygen web search module

The first integrated search adapter uses the public MediaWiki search endpoint for Russian Wikipedia.

- It can retrieve up to five matching article titles, snippets, and source links.
- It is invoked when a user explicitly asks to search, find sources, or look something up online.
- Results are passed to the local Oxygen model as reference context; source links are shown in the answer.
- This is a real online search integration, but it is **not yet a general-purpose search of the whole web**. It searches Wikipedia only.
- No AI API key is used. Search requires an internet connection; local chat remains available without it.
- A future provider adapter can add broader web search when a suitable search endpoint or backend is selected.

Do not describe the current adapter as Google/Bing/whole-web search.
