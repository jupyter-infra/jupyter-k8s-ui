# Logos

SVG logos shown in the web UI. There are two kinds:

- App-type logos: the icon of a workspace or template card, picked by `spec.appType` in `src/components/icons/appTypeLogo.tsx`.
- Editor logos: the logo on each "Open in" button, picked by editor in `src/components/icons/editorIcon.tsx`.

## Adding a logo

1. Place the SVG in `src/assets/logos/`, with a comment at the top naming its source and license.
2. Add an attribution row in `src/assets/logos/ATTRIBUTION.md`.
3. Register it:
   - App-type logo: one entry in `APP_TYPE_LOGOS`. Every card draws its own copy in the card's color, so the file uses `fill="currentColor"` and carries no element ids.
   - Editor logo: one entry in `EDITOR_LOGOS`. A file that carries element ids (masks, gradients, filters) is drawn once by `LogoDefinitions` and its copies refer to it through `sharedLogo`; add its id in `src/components/icons/sharedLogo.tsx`.

## Licenses

- Ensure each logo has an open license (CC0, MIT, Apache 2.0, etc), or ask the user to confirm.
- A product's own logo is a trademark. Use the vendor's own file without redrawing or restyling it, and only on the control that opens that product, never as the icon of a workspace, a template or anything else in this UI. An app type that several products can open gets a generic icon, as `vscode` does with `code-editor.svg`.
