# Lumark — Usage Guide

Lumark is a local-first desktop watermark studio. Your images stay on your
machine. The current build is a Windows preview-alpha; installers are unsigned.

## Open images

Use **Open images**, drag image files/folders into the window, or reopen a
recent file. Supported inputs are PNG, JPEG and WebP. Folder imports include
subfolders; unreadable files and import limits are reported.

The left rail shows imported images. Click to inspect one. Ctrl/Cmd-click
rows to choose an export subset; with no subset selected, export uses all
loaded images. Collapse the rail for more canvas space. Removing an image
also removes its selection and per-image edits. Clearing all images asks
for confirmation.

## Add visible text

Enter text in the inspector. Adjust size, color, opacity, rotation, margin,
outline, and position. Font sizes scale with the image's short edge so a
batch keeps a consistent proportion. Enable tiling for repeated text.

Use the 9-grid for anchored placement, or drag on the preview for custom
positioning. Arrow keys nudge the watermark; the canvas has alignment guides
and color sampling. The **Global / This image** control lets you edit a
single image without changing the shared text settings.

Latin and CJK fonts are embedded in the engine. An optional local
`Inter-Bold.ttf` can supply true Latin bold; otherwise the renderer uses a
synthetic bold treatment. Preview and native export share the Rust renderer,
but preview sources are resized, white-flattened JPEGs rather than original
pixels. Always inspect exported output for transparency-sensitive work.

## Add a logo

Expand **Image overlay**, select a local image, and enable it. Set its scale,
opacity, grid position and margin. Text renders above the logo. Large logos
use reduced preview pixels while preserving their original size for layout.

The preview displays a preparing indicator while a logo loads. Replacing a
logo repaints the editor and thumbnails. If the path is unavailable, choose
its new location using the same picker. Removing the logo clears its path;
turn off its switch when you want a text-only setup.

## Presets and profiles

Presets are ready-made text templates. Fill token values such as purpose,
platform, name, handle and date, then apply a preset. Applying returns to the
workspace. Custom presets stay in the app's local storage.

The inspector's **Save profile / Load profile** buttons write/read a
`.lumark` JSON file containing the global watermark settings, token values,
and a local logo path. Profiles do not embed the logo, source images,
per-image overrides, or output-folder settings. Relink a logo after moving
it or using the profile on another machine. Review local paths and text
before sharing a profile.

Invalid or unsupported profiles report an error and leave current settings
unchanged. Loading a valid profile replaces global watermark settings and
clears per-image overrides. Older unversioned profiles remain supported;
they do not inherit a logo from the previous setup. Profile files are
limited to 1 MiB.

## Hidden messages

Expand **Hidden mark**. Embed stores a UTF-8 message in RGB least-significant
bits and forces **PNG** output. Extract opens a local image and reports the
stored message or an error. Visible and hidden text are separate.

This is LSB steganography, not resilient ownership verification: JPEG
encoding, resizing, cropping or editing can destroy the message. Use the
capacity guidance and keep the resulting PNG intact.

## Export and recover

Choose an output folder from the action bar or **Output** page. Available
formats are PNG, JPG, lossless WebP, and one PDF per image. Quality affects
JPG; PNG and WebP are lossless. Embedding a hidden message overrides the
requested format to PNG, which is reflected in the output summary.

Four naming rules are available: original plus `_lumark`, original plus a
timestamp, custom prefix, and custom suffix. Proposed names use the selected
images. Existing files are kept: collisions receive ` (1)`, ` (2)`, and so on.
A concurrent export or timestamp change can change a proposal; completed
results show the actual paths. Path separators, Windows reserved names and
invalid filename characters are rejected.

The size estimate renders and encodes the **first selected image** with its
actual watermark settings. It is a sample, not a prediction of every image
or the total batch size.

Click **Export** to capture the current image list and settings. Changes made
while it runs apply to a later new run. **Cancel** allows the current image
to finish and leaves remaining images unfinished. Results retain successes
and errors. **Retry unfinished** retries only failed/cancelled images using
the original run settings. To use edited settings, start a new export.

**Show in folder** opens the original run's output folder. Results remain
available until cleared or the app is closed; jobs do not resume after quit.
Do not move or modify source/logo files while a run is in progress.

## Preferences and local data

Settings provides language, theme, default output preferences and cache
management. Preferences and recent paths persist locally; full-resolution
images are not stored in browser local storage. Reset preferences clears
saved settings, recent colors, recent paths and rail-collapse preference.
Read [PRIVACY.md](../PRIVACY.md) for storage and cleanup details.

## Current limits

EXIF preservation, lossy WebP, signed builds and automatic updates are not
implemented. Export re-encodes pixels and strips source metadata. PNG LSB
messages are fragile. macOS/Linux packaging is unverified. Imported folders
are bounded to 10,000 images, 20,000 directories and 50,000 queued/current
folder entries; split larger sets. Very large auxiliary watermark layers
are rejected with guidance to reduce their size.

For engineering setup and CLI examples, see [README](../README.md). For the
current validation state and required desktop acceptance checks, see the
[current snapshot](v0.1-preview-alpha-freeze.md).
